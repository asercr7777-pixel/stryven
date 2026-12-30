import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured, setAuthPersistence } from './supabase';
import { clearUserOfflineData } from './offlineDb';
import { isNetworkSyncError } from './sync';
import { clearAllShadowLocalData } from './shadow/storage';
import {
  buildOfflineAccessRecord,
  clearOfflineAccessRecord,
  deriveOfflineUserId,
  isLocalOnlySession,
  isOfflineCachedSession,
  LOCAL_ONLY_USER_STORAGE_KEY,
  readOfflineAccessRecord,
  writeOfflineAccessRecord,
  type AuthMode,
} from './localIdentity';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  authMode: AuthMode;
  isOfflineAccess: boolean;
  signIn: (email: string, password: string, remember?: boolean) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, username: string) => Promise<{ error: string | null; needsEmailConfirmation?: boolean; assignedUsername?: string }>;
  signOut: () => Promise<void>;
  removeLocalAccountData: (targetUserId?: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function authErrorMessage(message: string, mode: 'login' | 'signup'): string {
  const value = message.toLowerCase();
  if (value.includes('invalid login credentials') || value.includes('invalid credentials')) return 'Incorrect email or password.';
  if (value.includes('user already registered') || value.includes('already registered')) return 'An account with this email already exists. Sign in instead.';
  if (value.includes('email not confirmed')) return 'Your email has not been confirmed yet. Check your inbox.';
  if (value.includes('failed to fetch') || value.includes('networkerror') || value.includes('network request failed')) {
    return 'Internet connection is required to reach STRYVEN authentication.';
  }
  if (value.includes('password')) return mode === 'signup' ? 'This password cannot be used. Try a stronger password.' : 'Incorrect password.';
  if (value.includes('email')) return 'Please check your email address and try again.';
  return message;
}

function buildLocalOnlySession(params: { id: string; email: string; username: string }): Session {
  const localUser = {
    id: params.id,
    app_metadata: { mode: 'local-only' },
    user_metadata: { username: params.username },
    aud: 'local-only',
    created_at: new Date().toISOString(),
    email: params.email,
    role: 'local',
  } as unknown as User;
  // Never manufacture fake access or refresh tokens.
  return {
    access_token: '',
    token_type: 'bearer',
    expires_in: 0,
    refresh_token: '',
    user: localUser,
  } as Session;
}

function buildOfflineCachedSession(params: {
  userId: string;
  email: string;
  username: string;
  lastOnlineAuthAt: number;
}): Session {
  const cachedUser = {
    id: params.userId,
    app_metadata: { mode: 'offline-cached', lastOnlineAuthAt: params.lastOnlineAuthAt },
    user_metadata: { username: params.username },
    aud: 'offline-cached',
    created_at: new Date(params.lastOnlineAuthAt).toISOString(),
    email: params.email,
    role: 'offline-cached',
  } as unknown as User;
  // Non-token marker identity ONLY — never sent to Supabase as a credential.
  return {
    access_token: '',
    token_type: 'bearer',
    expires_in: 0,
    refresh_token: '',
    user: cachedUser,
  } as Session;
}

function clearScopedLocalStorageForUser(targetUserId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && (key.endsWith(`:${targetUserId}`) || key.includes(targetUserId))) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    /* ignore storage cleanup failures */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let authEventSeen = false;

    if (!isSupabaseConfigured()) {
      try {
        const saved = localStorage.getItem(LOCAL_ONLY_USER_STORAGE_KEY) || sessionStorage.getItem(LOCAL_ONLY_USER_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as { id?: string; email?: string; username?: string };
          const normalizedEmail = (parsed.email || '').trim().toLowerCase();
          const resolvedId =
            parsed.id && parsed.id !== 'offline-hunter' ? parsed.id : deriveOfflineUserId(normalizedEmail);
          setSession(
            buildLocalOnlySession({
              id: resolvedId,
              email: normalizedEmail || 'local@device',
              username: parsed.username || normalizedEmail.split('@')[0] || 'Hunter',
            }),
          );
        }
      } catch {
        setSession(null);
      }
      setLoading(false);
      return;
    }

    const restoreOfflineCachedIfAllowed = () => {
      const offlineRecord = readOfflineAccessRecord();
      if (!offlineRecord) {
        setSession(null);
        return;
      }
      setSession(buildOfflineCachedSession(offlineRecord));
    };

    const { data: sub } = supabase.auth.onAuthStateChange((event, sess) => {
      authEventSeen = true;
      if (!mounted) return;
      if (sess?.user && sess.access_token) {
        const metaName =
          typeof sess.user.user_metadata?.username === 'string'
            ? sess.user.user_metadata.username
            : typeof sess.user.user_metadata?.name === 'string'
              ? sess.user.user_metadata.name
              : undefined;
        writeOfflineAccessRecord(
          buildOfflineAccessRecord({
            userId: sess.user.id,
            email: sess.user.email ?? '',
            username: metaName,
          }),
        );
        setSession(sess);
        setLoading(false);
        return;
      }
      if (event === 'SIGNED_OUT') {
        clearOfflineAccessRecord();
        setSession(null);
        setLoading(false);
        return;
      }
      // Offline reconnect or token refresh failure while disconnected: preserve verified offline workspace access
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        restoreOfflineCachedIfAllowed();
      } else {
        setSession(null);
      }
      setLoading(false);
    });

    void supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        if (!mounted || authEventSeen) return;
        if (data.session?.user && data.session.access_token) {
          const metaName =
            typeof data.session.user.user_metadata?.username === 'string'
              ? data.session.user.user_metadata.username
              : undefined;
          writeOfflineAccessRecord(
            buildOfflineAccessRecord({
              userId: data.session.user.id,
              email: data.session.user.email ?? '',
              username: metaName,
            }),
          );
          setSession(data.session);
        } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          restoreOfflineCachedIfAllowed();
        } else {
          setSession(null);
        }
      })
      .catch((error: unknown) => {
        console.error('[auth] initial session lookup failed:', error);
        if (!mounted || authEventSeen) return;
        if (isNetworkSyncError(error) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
          restoreOfflineCachedIfAllowed();
        } else {
          setSession(null);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    // When coming back online from offline-cached mode, verify real server session cleanly
    const onOnline = () => {
      if (!mounted) return;
      void supabase.auth.getSession().then(({ data }) => {
        if (!mounted) return;
        if (data.session?.user && data.session.access_token) {
          setSession(data.session);
        }
      }).catch(() => undefined);
    };
    window.addEventListener('online', onOnline);

    return () => {
      mounted = false;
      window.removeEventListener('online', onOnline);
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string, remember = true) => {
    if (!isSupabaseConfigured()) {
      const normalizedEmail = email.trim().toLowerCase();
      const username = normalizedEmail.split('@')[0] || 'Hunter';
      const resolvedId = deriveOfflineUserId(normalizedEmail);
      const serialized = JSON.stringify({ id: resolvedId, email: normalizedEmail, username });
      if (remember) {
        localStorage.setItem(LOCAL_ONLY_USER_STORAGE_KEY, serialized);
        sessionStorage.removeItem(LOCAL_ONLY_USER_STORAGE_KEY);
      } else {
        sessionStorage.setItem(LOCAL_ONLY_USER_STORAGE_KEY, serialized);
        localStorage.removeItem(LOCAL_ONLY_USER_STORAGE_KEY);
      }
      setSession(buildLocalOnlySession({ id: resolvedId, email: normalizedEmail, username }));
      return { error: null };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { error: 'Internet connection is required to sign in for the first time on this device.' };
    }
    if (!setAuthPersistence(remember)) {
      return { error: 'Your browser could not enable the selected session storage mode. Check site storage permissions and try again.' };
    }
    let signInResult;
    try {
      signInResult = await supabase.auth.signInWithPassword({ email, password });
    } catch (error) {
      setAuthPersistence(true);
      throw error;
    }
    const { data, error } = signInResult;
    if (error) {
      setAuthPersistence(true);
      return { error: authErrorMessage(error.message, 'login') };
    }
    if (data.session?.user) {
      const metaName =
        typeof data.session.user.user_metadata?.username === 'string'
          ? data.session.user.user_metadata.username
          : undefined;
      writeOfflineAccessRecord(
        buildOfflineAccessRecord({
          userId: data.session.user.id,
          email: data.session.user.email ?? email,
          username: metaName,
        }),
      );
    }
    return { error: null };
  };

  const signUp = async (email: string, password: string, username: string) => {
    if (!isSupabaseConfigured()) {
      const normalizedEmail = email.trim().toLowerCase();
      const resolvedName = username || normalizedEmail.split('@')[0] || 'Hunter';
      const resolvedId = deriveOfflineUserId(normalizedEmail);
      localStorage.setItem(
        LOCAL_ONLY_USER_STORAGE_KEY,
        JSON.stringify({ id: resolvedId, email: normalizedEmail, username: resolvedName }),
      );
      setSession(buildLocalOnlySession({ id: resolvedId, email: normalizedEmail, username: resolvedName }));
      return { error: null, needsEmailConfirmation: false };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { error: 'Internet connection is required to create a new STRYVEN account.' };
    }
    // New registrations use the normal remembered-session default.
    setAuthPersistence(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username } },
    });
    if (error) return { error: authErrorMessage(error.message, 'signup') };

    // Supabase can intentionally return a user with no identities for an
    // already-registered email when email enumeration protection is enabled.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { error: 'An account with this email already exists. Sign in instead.' };
    }

    let assignedUsername: string | undefined;
    if (data.user && data.session) {
      writeOfflineAccessRecord(
        buildOfflineAccessRecord({
          userId: data.user.id,
          email: data.user.email ?? email,
          username: username || undefined,
        }),
      );
      const { data: profileRow, error: profileError } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', data.user.id)
        .maybeSingle();
      if (profileError) {
        console.warn('[auth] profile username lookup skipped:', profileError);
      } else if (profileRow && typeof profileRow.username === 'string' && profileRow.username.trim()) {
        assignedUsername = profileRow.username.trim();
      }
    }
    return { error: null, needsEmailConfirmation: Boolean(data.user && !data.session), assignedUsername };
  };

  const signOut = async () => {
    // Always invalidate local offline-access state so the account cannot be reopened offline without signing in again.
    // Do NOT delete saved IndexedDB snapshots or pending offline queues on ordinary sign-out.
    clearOfflineAccessRecord();
    localStorage.removeItem(LOCAL_ONLY_USER_STORAGE_KEY);
    sessionStorage.removeItem(LOCAL_ONLY_USER_STORAGE_KEY);
    if (isSupabaseConfigured() && !isOfflineCachedSession(session)) {
      try {
        const { error } = await supabase.auth.signOut();
        if (error && !isNetworkSyncError(error)) throw error;
      } catch (err) {
        setAuthPersistence(true);
        if (!isNetworkSyncError(err)) throw err;
      }
    }
    setAuthPersistence(true);
    setSession(null);
  };

  const removeLocalAccountData = useCallback(
    async (targetUserId?: string): Promise<boolean> => {
      const uid = targetUserId ?? session?.user?.id ?? null;
      if (!uid) return false;
      clearScopedLocalStorageForUser(uid);
      clearAllShadowLocalData(uid);
      return clearUserOfflineData(uid, { includePendingQueue: true });
    },
    [session?.user?.id],
  );

  const authMode: AuthMode = !session?.user
    ? 'none'
    : isLocalOnlySession(session)
      ? 'local-only'
      : isOfflineCachedSession(session)
        ? 'offline-cached'
        : 'cloud';

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        loading,
        authMode,
        isOfflineAccess: authMode === 'offline-cached' || authMode === 'local-only',
        signIn,
        signUp,
        signOut,
        removeLocalAccountData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}