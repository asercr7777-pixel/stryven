import { createClient } from '@supabase/supabase-js';
import { cleanSupabaseUrl } from './progression';
import { isSessionOnlyAccess, setOfflineAccessPersistence } from './localIdentity';

const rawUrl = cleanSupabaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const isConfigured = Boolean(
  rawUrl &&
  rawKey &&
  rawUrl !== '' &&
  rawKey !== '' &&
  !rawUrl.includes('YOUR_PROJECT') &&
  !rawUrl.includes('placeholder') &&
  rawUrl.startsWith('https://')
);

export function isSupabaseConfigured(): boolean {
  return isConfigured;
}

if (!isConfigured) {
  console.info(
    '[supabase] Running in local offline Hunter mode. Multi-device cloud sync will activate when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured.'
  );
}

const authStorageKey = (() => {
  try {
    return rawUrl ? `sb-${new URL(rawUrl).hostname.split('.')[0]}-auth-token` : null;
  } catch {
    return null;
  }
})();

/**
 * Supabase normally uses localStorage in browser apps. This adapter selects
 * sessionStorage for users who untick Remember Me, and localStorage otherwise.
 * Removal always clears both stores so a stale token cannot survive sign-out.
 */
const authStorage = {
  getItem(key: string): string | null {
    if (typeof window === 'undefined') return null;
    try {
      const storage = isSessionOnlyAccess() ? window.sessionStorage : window.localStorage;
      return storage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    if (typeof window === 'undefined') return;
    try {
      const storage = isSessionOnlyAccess() ? window.sessionStorage : window.localStorage;
      storage.setItem(key, value);
    } catch {
      /* Supabase will surface authentication failures if browser storage is unavailable. */
    }
  },
  removeItem(key: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      /* ignore storage cleanup failures */
    }
  },
};

/** Configure token and offline-cache persistence before a new cloud sign-in. */
export function setAuthPersistence(remember: boolean): boolean {
  const storageReady = setOfflineAccessPersistence(remember);
  if (!storageReady) return false;
  if (typeof window !== 'undefined' && authStorageKey) {
    try {
      window.localStorage.removeItem(authStorageKey);
      window.sessionStorage.removeItem(authStorageKey);
    } catch {
      return false;
    }
  }
  return true;
}

export const supabase = createClient(
  isConfigured ? rawUrl! : 'https://placeholder.supabase.co',
  isConfigured ? rawKey! : 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: authStorage,
    },
  },
);
