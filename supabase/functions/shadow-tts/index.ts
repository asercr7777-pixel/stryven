// Supabase Edge Function: shadow-tts
// Server-side ElevenLabs Text-to-Speech proxy for STRYVEN — SHADOW (Official Voice: Omar).
// Keeps ELEVENLABS_API_KEY strictly server-side in Deno.env; NEVER exposes it to the client.
// Never logs full user conversation text.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const DEFAULT_VOICE_ID = 'erFJevGCT0rMZPhBbaep';
const DEFAULT_VOICE_NAME = 'Omar';
const DEFAULT_MODEL_ID = 'eleven_multilingual_v2';
const MAX_TEXT_CHARS = 800;
const UPSTREAM_TIMEOUT_MS = 15_000;
const VOICE_ID_PATTERN = /^[A-Za-z0-9]{10,40}$/;

const ALLOWED_ORIGINS = new Set([
  'https://stryven.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:5173',
]);

// Lightweight in-memory per-instance rate limiter (12 req / min per user)
const rateBuckets = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 12;

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(userId) ?? [];
  const active = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (active.length >= RATE_LIMIT_MAX) {
    rateBuckets.set(userId, active);
    return false;
  }
  active.push(now);
  rateBuckets.set(userId, active);
  return true;
}

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://stryven.vercel.app';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, x-client-info, apikey',
    'Access-Control-Expose-Headers': 'X-Shadow-Voice, X-Shadow-Voice-Id',
    'Vary': 'Origin',
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...buildCorsHeaders(origin),
    },
  });
}

function resolveConfiguredVoiceId(): string {
  const raw = (Deno.env.get('SHADOW_TTS_VOICE_ID') ?? DEFAULT_VOICE_ID).trim();
  return VOICE_ID_PATTERN.test(raw) ? raw : DEFAULT_VOICE_ID;
}

async function authenticateUser(req: Request): Promise<
  | { ok: true; userId: string }
  | { ok: false; status: number; code: string; error: string }
> {
  const authHeader = req.headers.get('Authorization') ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!authHeader.startsWith('Bearer ') || !supabaseUrl || !supabaseAnonKey) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', error: 'Authentication required.' };
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data, error } = await userClient.auth.getUser();
  if (error || !data?.user?.id) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', error: 'Invalid or expired session.' };
  }
  return { ok: true, userId: data.user.id };
}

async function checkVoiceAvailability(
  apiKey: string,
  voiceId: string,
): Promise<{ accessible: boolean; status: number; detail: string; code?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}`, {
      method: 'GET',
      headers: { 'xi-api-key': apiKey },
      signal: controller.signal,
    });
    if (res.ok) {
      return {
        accessible: true,
        status: res.status,
        detail: `Omar voice (${voiceId}) is accessible on the configured ElevenLabs account.`,
      };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        accessible: false,
        status: res.status,
        code: 'VOICE_ACCESS_DENIED',
        detail: 'ElevenLabs rejected access to Omar voice. Check API key TTS permissions or Voice Library plan access.',
      };
    }
    if (res.status === 404) {
      return {
        accessible: false,
        status: res.status,
        code: 'VOICE_NOT_FOUND',
        detail: 'Omar voice ID was not found in the configured ElevenLabs account.',
      };
    }
    return {
      accessible: false,
      status: res.status,
      code: 'PROVIDER_ERROR',
      detail: `ElevenLabs voice check returned HTTP ${res.status}.`,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      accessible: false,
      status: isAbort ? 504 : 502,
      code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      detail: isAbort ? 'ElevenLabs voice check timed out.' : 'Could not reach ElevenLabs API.',
    };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(origin) });
  }

  const apiKey = Deno.env.get('ELEVENLABS_API_KEY')?.trim() ?? '';
  const voiceId = resolveConfiguredVoiceId();
  const modelId = (Deno.env.get('SHADOW_TTS_MODEL') ?? DEFAULT_MODEL_ID).trim() || DEFAULT_MODEL_ID;
  const url = new URL(req.url);

  if (req.method === 'GET' && url.searchParams.get('health') === '1') {
    const shouldVerify = url.searchParams.get('verify') === '1';
    if (!apiKey) {
      return jsonResponse(
        {
          configured: false,
          provider: 'elevenlabs',
          voiceName: DEFAULT_VOICE_NAME,
          voiceId,
          model: modelId,
          voiceAccessible: false,
          code: 'TTS_UNCONFIGURED',
          detail: 'ELEVENLABS_API_KEY secret is not configured in Supabase Edge Function secrets.',
        },
        200,
        origin,
      );
    }

    if (shouldVerify) {
      const auth = await authenticateUser(req);
      if (!auth.ok) {
        return jsonResponse({ error: auth.error, code: auth.code }, auth.status, origin);
      }
      if (!checkRateLimit(auth.userId)) {
        return jsonResponse({ error: 'Too many requests. Please wait a minute.', code: 'RATE_LIMITED' }, 429, origin);
      }
      const check = await checkVoiceAvailability(apiKey, voiceId);
      return jsonResponse(
        {
          configured: true,
          provider: 'elevenlabs',
          voiceName: DEFAULT_VOICE_NAME,
          voiceId,
          model: modelId,
          voiceAccessible: check.accessible,
          code: check.code ?? null,
          detail: check.detail,
        },
        200,
        origin,
      );
    }

    return jsonResponse(
      {
        configured: true,
        provider: 'elevenlabs',
        voiceName: DEFAULT_VOICE_NAME,
        voiceId,
        model: modelId,
        voiceAccessible: null,
        detail: 'ElevenLabs server secret is present. Run an authenticated voice check to verify Omar access.',
      },
      200,
      origin,
    );
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, 405, origin);
  }

  if (!apiKey) {
    return jsonResponse(
      {
        error: 'Omar voice (ElevenLabs) is not configured on the server yet.',
        code: 'TTS_UNCONFIGURED',
      },
      503,
      origin,
    );
  }

  const auth = await authenticateUser(req);
  if (!auth.ok) {
    return jsonResponse({ error: auth.error, code: auth.code }, auth.status, origin);
  }

  if (!checkRateLimit(auth.userId)) {
    return jsonResponse(
      { error: 'Voice rate limit reached. Please wait a minute.', code: 'RATE_LIMITED' },
      429,
      origin,
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.', code: 'INVALID_JSON' }, 400, origin);
  }

  if (body.consent !== true) {
    return jsonResponse(
      {
        error: 'Explicit consent is required before sending text to ElevenLabs.',
        code: 'CONSENT_REQUIRED',
      },
      403,
      origin,
    );
  }

  const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
  if (!text) {
    return jsonResponse({ error: 'Text is required.', code: 'EMPTY_TEXT' }, 400, origin);
  }
  if (text.length > MAX_TEXT_CHARS) {
    return jsonResponse(
      { error: `Text exceeds maximum allowed length of ${MAX_TEXT_CHARS} characters.`, code: 'TEXT_TOO_LONG' },
      400,
      origin,
    );
  }

  const rawSpeed = typeof body.speed === 'number' && Number.isFinite(body.speed) ? body.speed : 0.98;
  const speed = Number(Math.max(0.7, Math.min(1.2, rawSpeed)).toFixed(2));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const ttsRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text,
          model_id: modelId,
          voice_settings: {
            stability: 0.55,
            similarity_boost: 0.8,
            style: 0,
            speed,
            use_speaker_boost: true,
          },
        }),
        signal: controller.signal,
      },
    );

    if (!ttsRes.ok) {
      if (ttsRes.status === 401 || ttsRes.status === 403) {
        return jsonResponse(
          {
            error: 'ElevenLabs denied access to Omar voice. Check API key permissions or subscription plan.',
            code: 'VOICE_ACCESS_DENIED',
          },
          403,
          origin,
        );
      }
      if (ttsRes.status === 404) {
        return jsonResponse(
          { error: 'Configured Omar voice ID was not found in ElevenLabs.', code: 'VOICE_NOT_FOUND' },
          404,
          origin,
        );
      }
      if (ttsRes.status === 429) {
        return jsonResponse(
          { error: 'ElevenLabs rate limit or quota reached.', code: 'PROVIDER_RATE_LIMITED' },
          429,
          origin,
        );
      }
      return jsonResponse(
        { error: `Voice provider returned HTTP ${ttsRes.status}.`, code: 'PROVIDER_ERROR' },
        502,
        origin,
      );
    }

    const audioBytes = await ttsRes.arrayBuffer();
    if (!audioBytes.byteLength) {
      return jsonResponse({ error: 'Voice provider returned empty audio.', code: 'EMPTY_AUDIO' }, 502, origin);
    }

    return new Response(audioBytes, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
        'X-Shadow-Voice': DEFAULT_VOICE_NAME,
        'X-Shadow-Voice-Id': voiceId,
        ...buildCorsHeaders(origin),
      },
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return jsonResponse(
      {
        error: isAbort ? 'Omar voice request timed out.' : 'Could not reach the ElevenLabs voice service.',
        code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      },
      isAbort ? 504 : 502,
      origin,
    );
  } finally {
    clearTimeout(timeout);
  }
});
