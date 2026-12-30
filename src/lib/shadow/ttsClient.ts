import { isSupabaseConfigured, supabase } from '../supabase';
import { SHADOW_OFFICIAL_VOICE } from './voice';

export interface ShadowVoiceHealth {
  status: 'configured' | 'unconfigured' | 'offline' | 'error' | 'unknown';
  provider: 'elevenlabs';
  voiceName: string;
  voiceId: string;
  model: string;
  voiceAccessible: boolean | null;
  checkedAt: number | null;
  code: string | null;
  detail: string;
}

export interface ShadowTtsSynthesisResult {
  ok: boolean;
  audioBlob?: Blob;
  code?: string;
  error?: string;
}

const HEALTH_TIMEOUT_MS = 8_000;
const SYNTH_TIMEOUT_MS = 18_000;
export const MAX_SHADOW_TTS_CHARS = 800;

async function getAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

function resolveTtsEndpoint(): string | null {
  if (!isSupabaseConfigured()) return null;
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '');
  if (!rawUrl || !rawUrl.startsWith('https://')) return null;
  return `${rawUrl}/functions/v1/shadow-tts`;
}

export function createInitialVoiceHealth(): ShadowVoiceHealth {
  return {
    status: 'unknown',
    provider: 'elevenlabs',
    voiceName: SHADOW_OFFICIAL_VOICE.name,
    voiceId: SHADOW_OFFICIAL_VOICE.voiceId,
    model: SHADOW_OFFICIAL_VOICE.modelId,
    voiceAccessible: null,
    checkedAt: null,
    code: null,
    detail: 'Checking Omar voice (ElevenLabs) availability…',
  };
}

export async function checkShadowTtsHealth(verifyAccess = false): Promise<ShadowVoiceHealth> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      provider: 'elevenlabs',
      voiceName: SHADOW_OFFICIAL_VOICE.name,
      voiceId: SHADOW_OFFICIAL_VOICE.voiceId,
      model: SHADOW_OFFICIAL_VOICE.modelId,
      voiceAccessible: null,
      checkedAt: Date.now(),
      code: 'OFFLINE',
      detail: 'Device is offline. Omar voice requires an internet connection; text chat stays available.',
    };
  }

  const endpoint = resolveTtsEndpoint();
  if (!endpoint) {
    return {
      status: 'unconfigured',
      provider: 'elevenlabs',
      voiceName: SHADOW_OFFICIAL_VOICE.name,
      voiceId: SHADOW_OFFICIAL_VOICE.voiceId,
      model: SHADOW_OFFICIAL_VOICE.modelId,
      voiceAccessible: false,
      checkedAt: Date.now(),
      code: 'TTS_UNCONFIGURED',
      detail: 'Local mode active. Deploy shadow-tts and set ELEVENLABS_API_KEY in Supabase Edge Function secrets to enable Omar voice.',
    };
  }

  const headers: Record<string, string> = {};
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (anonKey) headers.apikey = anonKey;
  const token = await getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const query = verifyAccess && token ? '?health=1&verify=1' : '?health=1';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
  try {
    const res = await fetch(`${endpoint}${query}`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        status: 'unconfigured',
        provider: 'elevenlabs',
        voiceName: SHADOW_OFFICIAL_VOICE.name,
        voiceId: SHADOW_OFFICIAL_VOICE.voiceId,
        model: SHADOW_OFFICIAL_VOICE.modelId,
        voiceAccessible: false,
        checkedAt: Date.now(),
        code: `HTTP_${res.status}`,
        detail: `shadow-tts returned HTTP ${res.status}. Deploy the function and configure ELEVENLABS_API_KEY in Supabase secrets.`,
      };
    }

    const data = (await res.json()) as {
      configured?: boolean;
      voiceName?: string;
      voiceId?: string;
      model?: string;
      voiceAccessible?: boolean | null;
      code?: string | null;
      detail?: string;
    };

    const configured = Boolean(data.configured);
    const accessible = typeof data.voiceAccessible === 'boolean' ? data.voiceAccessible : null;
    const status: ShadowVoiceHealth['status'] =
      !configured
        ? 'unconfigured'
        : accessible === false
          ? 'error'
          : 'configured';

    return {
      status,
      provider: 'elevenlabs',
      voiceName: data.voiceName ?? SHADOW_OFFICIAL_VOICE.name,
      voiceId: data.voiceId ?? SHADOW_OFFICIAL_VOICE.voiceId,
      model: data.model ?? SHADOW_OFFICIAL_VOICE.modelId,
      voiceAccessible: accessible,
      checkedAt: Date.now(),
      code: data.code ?? null,
      detail:
        data.detail ??
        (configured
          ? 'ElevenLabs Omar voice is configured on the server.'
          : 'ELEVENLABS_API_KEY is not configured in Supabase Edge Function secrets.'),
    };
  } catch {
    return {
      status: 'unconfigured',
      provider: 'elevenlabs',
      voiceName: SHADOW_OFFICIAL_VOICE.name,
      voiceId: SHADOW_OFFICIAL_VOICE.voiceId,
      model: SHADOW_OFFICIAL_VOICE.modelId,
      voiceAccessible: false,
      checkedAt: Date.now(),
      code: 'UNREACHABLE',
      detail: 'shadow-tts Edge Function is not deployed or unreachable yet. Text chat remains fully available.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function synthesizeOmarSpeech(params: {
  text: string;
  speed: number;
  consent: boolean;
  signal?: AbortSignal;
}): Promise<ShadowTtsSynthesisResult> {
  if (!params.consent) {
    return {
      ok: false,
      code: 'CONSENT_REQUIRED',
      error: 'Enable ElevenLabs voice consent in Settings > Shadow before playing Omar voice.',
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      code: 'OFFLINE',
      error: 'Omar voice requires an internet connection. Text responses remain available.',
    };
  }

  const endpoint = resolveTtsEndpoint();
  const token = await getAccessToken();
  if (!endpoint || !token) {
    return {
      ok: false,
      code: 'TTS_UNCONFIGURED',
      error: 'Sign in with Supabase configured and deploy shadow-tts to enable Omar voice.',
    };
  }

  const cleanText = params.text.replace(/\s+/g, ' ').trim().slice(0, MAX_SHADOW_TTS_CHARS);
  if (!cleanText) {
    return { ok: false, code: 'EMPTY_TEXT', error: 'No text available to speak.' };
  }

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  params.signal?.addEventListener('abort', onExternalAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), SYNTH_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        text: cleanText,
        speed: Math.max(0.7, Math.min(1.2, params.speed)),
        consent: true,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      return {
        ok: false,
        code: payload.code ?? `HTTP_${res.status}`,
        error: payload.error ?? 'Omar voice is currently unavailable.',
      };
    }

    const contentType = res.headers.get('Content-Type') ?? '';
    if (!contentType.toLowerCase().includes('audio')) {
      return {
        ok: false,
        code: 'INVALID_AUDIO',
        error: 'Voice service did not return playable audio.',
      };
    }

    const audioBlob = await res.blob();
    if (audioBlob.size === 0) {
      return {
        ok: false,
        code: 'EMPTY_AUDIO',
        error: 'Voice service returned an empty audio clip.',
      };
    }

    return { ok: true, audioBlob };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      error: isAbort
        ? 'Omar voice request timed out or was cancelled.'
        : 'Could not reach the Omar voice backend.',
    };
  } finally {
    clearTimeout(timer);
    params.signal?.removeEventListener('abort', onExternalAbort);
  }
}
