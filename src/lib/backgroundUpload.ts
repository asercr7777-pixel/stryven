import { supabase, isSupabaseConfigured } from './supabase';

const BUCKET = 'backgrounds';
const SIGNED_URL_TTL_SECONDS = 24 * 60 * 60;

export const MAX_UPLOAD_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_VIDEO_BYTES = 50 * 1024 * 1024;

const IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const VIDEO_MIME_TO_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/ogg': 'ogg',
};

export function validateMediaUpload(
  file: Pick<File, 'type' | 'size'>,
  kind: 'image' | 'video',
): { ok: true; extension: string } | { ok: false; error: string } {
  const mime = (file.type || '').toLowerCase().trim();
  const map = kind === 'image' ? IMAGE_MIME_TO_EXT : VIDEO_MIME_TO_EXT;
  const extension = map[mime];
  if (!extension) {
    return {
      ok: false,
      error: `Invalid file type. Allowed: ${Object.keys(map).join(', ')}`,
    };
  }
  const maxBytes = kind === 'image' ? MAX_UPLOAD_IMAGE_BYTES : MAX_UPLOAD_VIDEO_BYTES;
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }
  if (file.size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `File exceeds the ${limitMb}MB ${kind} upload limit.` };
  }
  return { ok: true, extension };
}

function sanitizeError(message: string): string {
  if (/network|fetch|timeout/i.test(message)) return 'Network error. Please check your connection and try again.';
  if (/policy|rls|row.level/i.test(message)) return 'Permission denied. Please sign in and try again.';
  if (/bucket/i.test(message)) return 'Storage is not available. Please try again later.';
  return 'Upload failed. Please try again.';
}

/** Extract a stable object key from a stored path or a legacy Supabase object URL. */
export function getBackgroundObjectPath(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const candidate = new URL(trimmed);
      const configuredHost = new URL(import.meta.env.VITE_SUPABASE_URL as string).hostname;
      if (candidate.hostname !== configuredHost) return null;
      const match = candidate.pathname.match(/\/storage\/v1\/object\/(?:sign|public|authenticated)\/backgrounds\/(.+)$/i);
      if (!match?.[1]) return null;
      const decoded = match[1].split('/').map((part) => decodeURIComponent(part)).join('/');
      return isSafeObjectPath(decoded) ? decoded : null;
    } catch {
      return null;
    }
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.startsWith('/') || trimmed.includes('\\')) return null;
  return isSafeObjectPath(trimmed) ? trimmed : null;
}

function containsControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function isSafeObjectPath(path: string): boolean {
  const parts = path.split('/');
  return parts.length >= 2 && parts.every((part) =>
    part.length > 0 &&
    part !== '.' &&
    part !== '..' &&
    !containsControlCharacters(part)
  );
}

/** Upload a public profile avatar (intentionally public, unlike personal backgrounds). */
export async function uploadProfileAvatar(
  userId: string,
  file: File,
): Promise<{ url: string; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { url: '', error: 'Cloud storage is not configured.' };
  }
  if (!userId.trim()) {
    return { url: '', error: 'Sign in required to upload a profile image.' };
  }

  const extension = IMAGE_MIME_TO_EXT[(file.type || '').toLowerCase().trim()];
  if (!extension) {
    return { url: '', error: 'Use JPG, PNG, WebP, or GIF for your profile image.' };
  }
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 2 * 1024 * 1024) {
    return { url: '', error: 'Profile images must be between 1 byte and 2MB.' };
  }

  const path = `${userId}/avatar-${Date.now()}.${extension}`;
  const { error } = await supabase.storage
    .from('avatars')
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });

  if (error) {
    console.error('[profileAvatar] upload error:', error.message);
    return { url: '', error: sanitizeError(error.message) };
  }

  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  return { url: data.publicUrl, error: null };
}

export async function uploadBackground(
  userId: string,
  file: File,
  kind: 'image' | 'video',
): Promise<{ path: string; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { path: '', error: 'Cloud storage is not configured.' };
  }
  if (!userId.trim()) {
    return { path: '', error: 'Sign in required to upload backgrounds.' };
  }

  const check = validateMediaUpload(file, kind);
  if (!check.ok) {
    return { path: '', error: check.error };
  }

  const path = `${userId}/${kind}-${Date.now()}.${check.extension}`;

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: true,
      contentType: file.type || undefined,
    });

  if (upErr) {
    console.error('[backgroundUpload] upload error:', upErr.message);
    return { path: '', error: sanitizeError(upErr.message) };
  }

  return { path, error: null };
}

/** Issue a fresh one-day signed URL for a private background object. */
export async function getBackgroundUrl(value: string): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const path = getBackgroundObjectPath(value);
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
