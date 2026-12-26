export type AuthMode = 'cloud' | 'offline-cached' | 'local-only' | 'none';

export const OFFLINE_ACCESS_STORAGE_KEY = 'stryven-offline-access-v1';
export const LOCAL_ONLY_USER_STORAGE_KEY = 'stryven-offline-user';

/**
 * Non-token offline workspace access record.
 * NEVER stores access tokens, refresh tokens, passwords, or Supabase secrets.
 */
export interface OfflineAccessRecord {
  userId: string;
  email: string;
  username: string;
  lastOnlineAuthAt: number;
  mode: 'cached-offline-access';
}

export function deriveOfflineUserId(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return 'local-default';
  // Deterministic non-cryptographic FNV-1a 32-bit hash for local namespace isolation
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `local-${hex}`;
}

export function isLocalOnlySession(
  session: { user?: { id?: string; app_metadata?: Record<string, unknown> | null } | null } | null,
): boolean {
  if (!session?.user) return false;
  return session.user.app_metadata?.mode === 'local-only' || Boolean(session.user.id?.startsWith('local-'));
}

export function isOfflineCachedSession(
  session: { user?: { app_metadata?: Record<string, unknown> | null } | null } | null,
): boolean {
  return Boolean(session?.user && session.user.app_metadata?.mode === 'offline-cached');
}

export function buildOfflineAccessRecord(params: {
  userId: string;
  email: string;
  username?: string;
  lastOnlineAuthAt?: number;
}): OfflineAccessRecord {
  return {
    userId: params.userId.trim(),
    email: params.email.trim().toLowerCase(),
    username: (params.username?.trim() || params.email.split('@')[0] || 'Hunter').slice(0, 20),
    lastOnlineAuthAt:
      typeof params.lastOnlineAuthAt === 'number' && Number.isFinite(params.lastOnlineAuthAt)
        ? params.lastOnlineAuthAt
        : Date.now(),
    mode: 'cached-offline-access',
  };
}

const FORBIDDEN_OFFLINE_RECORD_KEYS = [
  'access_token',
  'refresh_token',
  'id_token',
  'password',
  'passwd',
  'secret',
  'api_key',
  'apikey',
  'service_role_key',
  'authorization',
  'jwt',
  'session',
  'token',
];

export function parseOfflineAccessRecord(raw: string | null): OfflineAccessRecord | null {
  if (!raw || raw.length > 8192) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      typeof parsed.userId !== 'string' ||
      !parsed.userId.trim() ||
      parsed.userId.trim().length > 128 ||
      parsed.mode !== 'cached-offline-access' ||
      typeof parsed.email !== 'string' ||
      !parsed.email.includes('@') ||
      parsed.email.trim().length > 254
    ) {
      return null;
    }
    // Reject records if any credential/token-like field was injected
    const lowerKeys = Object.keys(parsed).map((k) => k.toLowerCase());
    if (lowerKeys.some((k) => FORBIDDEN_OFFLINE_RECORD_KEYS.includes(k) || k.endsWith('_token') || k.endsWith('_secret') || k.includes('service_role'))) {
      return null;
    }
    const maxFutureMs = Date.now() + 60_000;
    const rawTs = typeof parsed.lastOnlineAuthAt === 'number' && Number.isFinite(parsed.lastOnlineAuthAt)
      ? Math.min(parsed.lastOnlineAuthAt, maxFutureMs)
      : Date.now();
    return buildOfflineAccessRecord({
      userId: parsed.userId,
      email: parsed.email,
      username: typeof parsed.username === 'string' ? parsed.username : undefined,
      lastOnlineAuthAt: rawTs > 0 ? rawTs : Date.now(),
    });
  } catch {
    return null;
  }
}

export function readOfflineAccessRecord(): OfflineAccessRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseOfflineAccessRecord(window.localStorage.getItem(OFFLINE_ACCESS_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeOfflineAccessRecord(record: OfflineAccessRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_ACCESS_STORAGE_KEY, JSON.stringify(record));
  } catch {
    /* ignore quota errors */
  }
}

export function clearOfflineAccessRecord(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OFFLINE_ACCESS_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
}
