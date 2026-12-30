import { isSupabaseConfigured, supabase } from '../supabase';
import type {
  ShadowContextSnapshot,
  ShadowMemoryItem,
  ShadowPreferences,
  ShadowProposedAction,
  ShadowProviderHealth,
} from './types';
import { validateProposedAction } from './coaching';

export interface ShadowAiChatResponse {
  ok: boolean;
  source: 'ai' | 'unconfigured' | 'offline' | 'error';
  text?: string;
  model?: string;
  proposedActions?: ShadowProposedAction[];
  errorCode?: string;
  error?: string;
}

const REQUEST_TIMEOUT_MS = 18_000;

async function getAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

function resolveEndpointBase(): string | null {
  if (!isSupabaseConfigured()) return null;
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '');
  if (!rawUrl || !rawUrl.startsWith('https://')) return null;
  return `${rawUrl}/functions/v1/shadow-ai`;
}

export async function checkShadowAiHealth(): Promise<ShadowProviderHealth> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      provider: 'gemini',
      model: null,
      checkedAt: Date.now(),
      detail: 'Device is offline. Local context coaching remains available.',
    };
  }
  const endpoint = resolveEndpointBase();
  if (!endpoint) {
    return {
      status: 'unconfigured',
      provider: 'none',
      model: null,
      checkedAt: Date.now(),
      detail: 'Local mode active. Configure Supabase + shadow-ai Edge Function secret (GEMINI_API_KEY) for live AI.',
    };
  }

  const headers: Record<string, string> = {};
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (anonKey) headers.apikey = anonKey;
  const token = await getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${endpoint}?health=1`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (res.status === 401) {
      return {
        status: 'unconfigured',
        provider: 'gemini',
        model: null,
        checkedAt: Date.now(),
        detail: 'shadow-ai requires an authenticated session (HTTP 401). Sign in or check Supabase JWT verification settings.',
      };
    }
    if (!res.ok) {
      return {
        status: 'unconfigured',
        provider: 'gemini',
        model: null,
        checkedAt: Date.now(),
        detail: `AI service returned HTTP ${res.status}. Deploy shadow-ai Edge Function and set GEMINI_API_KEY.`,
      };
    }
    const data = (await res.json()) as { configured?: boolean; provider?: string; model?: string; detail?: string };
    return {
      status: data.configured ? 'configured' : 'unconfigured',
      provider: data.provider ?? 'gemini',
      model: data.model ?? null,
      checkedAt: Date.now(),
      detail: data.detail ?? (data.configured ? 'Live AI provider ready.' : 'GEMINI_API_KEY not configured on server.'),
    };
  } catch {
    return {
      status: 'unconfigured',
      provider: 'gemini',
      model: null,
      checkedAt: Date.now(),
      detail: 'shadow-ai Edge Function is not reachable yet. Honest local coaching remains available.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function requestShadowAiChat(params: {
  message: string;
  history: ReadonlyArray<{ role: 'user' | 'shadow'; text: string }>;
  context: ShadowContextSnapshot;
  memories: ReadonlyArray<ShadowMemoryItem>;
  preferences: Pick<ShadowPreferences, 'language' | 'arabicDialect' | 'tone' | 'intensity'>;
}): Promise<ShadowAiChatResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, source: 'offline', errorCode: 'OFFLINE', error: 'You are currently offline.' };
  }

  const endpoint = resolveEndpointBase();
  const token = await getAccessToken();
  if (!endpoint || !token) {
    return {
      ok: false,
      source: 'unconfigured',
      errorCode: 'AI_UNCONFIGURED',
      error: 'Live AI backend is not configured for this session.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: 'chat',
        message: params.message.slice(0, 2000),
        history: params.history.slice(-10).map((m) => ({
          role: m.role,
          text: m.text.slice(0, 1000),
        })),
        context: params.context,
        memories: params.memories.slice(0, 8).map((m) => ({
          category: m.category,
          content: m.content.slice(0, 400),
        })),
        preferences: params.preferences,
      }),
      signal: controller.signal,
    });

    if (res.status === 503) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      return {
        ok: false,
        source: 'unconfigured',
        errorCode: payload.code ?? 'AI_UNCONFIGURED',
        error: payload.error ?? 'AI provider credentials are not configured on the server.',
      };
    }

    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      return {
        ok: false,
        source: 'error',
        errorCode: payload.code ?? `HTTP_${res.status}`,
        error: payload.error ?? 'AI request failed.',
      };
    }

    const data = (await res.json()) as {
      reply?: string;
      model?: string;
      proposedActions?: ShadowProposedAction[];
    };
    const reply = typeof data.reply === 'string' ? data.reply.trim() : '';
    if (!reply) {
      return { ok: false, source: 'error', errorCode: 'EMPTY_REPLY', error: 'Received an empty AI response.' };
    }

    const safeActions = Array.isArray(data.proposedActions)
      ? data.proposedActions.filter((a) => validateProposedAction(a).valid).slice(0, 3)
      : [];

    return {
      ok: true,
      source: 'ai',
      text: reply,
      model: typeof data.model === 'string' ? data.model : undefined,
      proposedActions: safeActions,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      source: 'error',
      errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      error: isAbort ? 'Shadow AI timed out.' : 'Could not reach the Shadow AI backend.',
    };
  } finally {
    clearTimeout(timer);
  }
}
