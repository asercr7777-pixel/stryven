import { supabase, isSupabaseConfigured } from './supabase';

const BUCKET = 'backgrounds';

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

export async function uploadBackground(
  userId: string,
  file: File,
  kind: 'image' | 'video',
): Promise<{ url: string; path: string; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { url: '', path: '', error: 'Cloud storage is not configured.' };
  }
  if (!userId.trim()) {
    return { url: '', path: '', error: 'Sign in required to upload backgrounds.' };
  }

  const check = validateMediaUpload(file, kind);
  if (!check.ok) {
    return { url: '', path: '', error: check.error };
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
    return { url: '', path: '', error: sanitizeError(upErr.message) };
  }

  const { data: signedData, error: signedErr } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 31536000);

  if (signedErr || !signedData?.signedUrl) {
    return { url: '', path: '', error: 'File uploaded but could not generate URL.' };
  }

  return { url: signedData.signedUrl, path, error: null };
}

export async function getBackgroundUrl(path: string): Promise<string | null> {
  if (!isSupabaseConfigured() || !path) return null;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 31536000);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
