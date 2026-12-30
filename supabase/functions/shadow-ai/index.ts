// Supabase Edge Function: shadow-ai
// Server-side configurable AI companion engine for STRYVEN — SHADOW.
// Uses Gemini Interactions API (store: false) with GEMINI_API_KEY from Deno.env.
// NEVER exposes API keys to the client bundle.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const ALLOWED_ORIGINS = new Set([
  'https://stryven.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:5173',
]);

const ALLOWED_VIEWS = new Set([
  'dashboard',
  'quests',
  'rules',
  'workout',
  'study',
  'leaderboard',
  'profile',
  'settings',
]);

const ALLOWED_ACTION_TYPES = new Set([
  'navigate',
  'save_goal_memory',
  'review_daily_plan',
]);

const ALLOWED_LANGUAGES = new Set(['en', 'ar']);
const ALLOWED_DIALECTS = new Set(['standard', 'egyptian']);
const ALLOWED_TONES = new Set(['calm', 'strategic', 'direct', 'encouraging', 'supportive', 'analytical']);
const ALLOWED_INTENSITIES = new Set(['light', 'balanced', 'focused', 'minimal', 'proactive']);

const UPSTREAM_TIMEOUT_MS = 15_000;

// Lightweight in-memory per-instance rate limiter (20 req / min per user)
const rateBuckets = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;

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
    'Vary': 'Origin',
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...buildCorsHeaders(origin),
    },
  });
}

function buildSystemInstruction(rawPrefs: {
  language?: unknown;
  arabicDialect?: unknown;
  tone?: unknown;
  intensity?: unknown;
}): string {
  const language = ALLOWED_LANGUAGES.has(String(rawPrefs.language)) ? String(rawPrefs.language) : 'en';
  const dialect = ALLOWED_DIALECTS.has(String(rawPrefs.arabicDialect)) ? String(rawPrefs.arabicDialect) : 'egyptian';
  const tone = ALLOWED_TONES.has(String(rawPrefs.tone)) ? String(rawPrefs.tone) : 'calm';
  const intensity = ALLOWED_INTENSITIES.has(String(rawPrefs.intensity)) ? String(rawPrefs.intensity) : 'balanced';

  const langRule =
    language === 'ar'
      ? dialect === 'standard'
        ? 'Respond in crisp Modern Standard Arabic (الفصحى البسيطة).'
        : 'Respond in natural, respectful Egyptian Arabic (اللهجة المصرية الطبيعية).'
      : 'Respond in crisp, natural English.';

  return [
    'You are SHADOW, the private personal coach, discipline strategist, and accountability companion inside STRYVEN.',
    langRule,
    `Coaching tone: ${tone}. Coaching intensity: ${intensity}.`,
    'Strict boundaries:',
    '- Never fabricate XP, streaks, workout logs, study hours, rank names, or completed rules.',
    '- Base every quantitative statement strictly on the verified context JSON provided.',
    '- Never claim you modified XP, ranks, quests, SQL, or database records directly.',
    '- Never offer medical diagnosis or dangerous health advice.',
    '- Keep replies concise, concrete, calm, and actionable (2 to 5 sentences unless asked for depth).',
  ].join('\n');
}

function extractInteractionText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const data = payload as Record<string, unknown>;
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (Array.isArray(data.outputs)) {
    const parts: string[] = [];
    for (const item of data.outputs) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        if (typeof rec.text === 'string') parts.push(rec.text);
        if (Array.isArray(rec.content)) {
          for (const c of rec.content) {
            if (c && typeof c === 'object' && typeof (c as Record<string, unknown>).text === 'string') {
              parts.push(String((c as Record<string, unknown>).text));
            }
          }
        }
      }
    }
    const joined = parts.join('\n').trim();
    if (joined) return joined;
  }
  if (Array.isArray(data.candidates)) {
    const first = data.candidates[0] as Record<string, unknown> | undefined;
    const content = first?.content as Record<string, unknown> | undefined;
    const parts = Array.isArray(content?.parts) ? content.parts : [];
    const text = parts
      .map((p) => (p && typeof p === 'object' ? String((p as Record<string, unknown>).text ?? '') : ''))
      .join('\n')
      .trim();
    if (text) return text;
  }
  return '';
}

function sanitizeProposedActions(raw: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(raw)) return [];
  const valid: Array<Record<string, unknown>> = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const type = String(rec.type ?? '');
    if (!ALLOWED_ACTION_TYPES.has(type)) continue;
    if (type === 'navigate' && !ALLOWED_VIEWS.has(String(rec.targetView ?? ''))) continue;
    valid.push(rec);
    if (valid.length >= 3) break;
  }
  return valid;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(origin) });
  }

  const provider = (Deno.env.get('SHADOW_AI_PROVIDER') ?? 'gemini').toLowerCase();
  const model = (Deno.env.get('SHADOW_AI_MODEL') ?? 'gemini-2.5-flash').trim() || 'gemini-2.5-flash';
  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? '';

  const url = new URL(req.url);
  if (req.method === 'GET' && url.searchParams.get('health') === '1') {
    return jsonResponse(
      {
        configured: Boolean(apiKey),
        provider,
        model: apiKey ? model : null,
        detail: apiKey
          ? 'Live AI provider configured.'
          : 'GEMINI_API_KEY secret is not configured in Supabase Edge Function environment.',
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
        error: 'Live AI credentials are not configured on the server yet.',
        code: 'AI_UNCONFIGURED',
      },
      503,
      origin,
    );
  }

  // Authenticate caller strictly via Supabase JWT
  const authHeader = req.headers.get('Authorization') ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!authHeader.startsWith('Bearer ') || !supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ error: 'Authentication required.', code: 'UNAUTHORIZED' }, 401, origin);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user?.id) {
    return jsonResponse({ error: 'Invalid or expired session.', code: 'UNAUTHORIZED' }, 401, origin);
  }

  if (!checkRateLimit(userData.user.id)) {
    return jsonResponse({ error: 'Too many requests. Please wait a minute.', code: 'RATE_LIMITED' }, 429, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.', code: 'INVALID_JSON' }, 400, origin);
  }

  const userMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
  if (!userMessage) {
    return jsonResponse({ error: 'Message is required.', code: 'EMPTY_MESSAGE' }, 400, origin);
  }

  const preferences = (body.preferences && typeof body.preferences === 'object' ? body.preferences : {}) as {
    language?: unknown;
    arabicDialect?: unknown;
    tone?: unknown;
    intensity?: unknown;
  };

  const contextJson = JSON.stringify(body.context ?? {}).slice(0, 4000);
  const memoriesJson = JSON.stringify(Array.isArray(body.memories) ? body.memories.slice(0, 8) : []).slice(0, 2000);
  const history = Array.isArray(body.history)
    ? body.history
        .slice(-10)
        .map((m) => {
          const rec = m as Record<string, unknown>;
          const role = rec.role === 'shadow' ? 'SHADOW' : 'USER';
          const text = typeof rec.text === 'string' ? rec.text.slice(0, 800) : '';
          return text ? `${role}: ${text}` : '';
        })
        .filter(Boolean)
        .join('\n')
    : '';

  const systemInstruction = buildSystemInstruction(preferences);
  const composedPrompt = [
    'Verified STRYVEN context:',
    contextJson,
    '',
    'Relevant user memories:',
    memoriesJson,
    history ? `\nRecent conversation:\n${history}` : '',
    '',
    `User: ${userMessage}`,
  ]
    .filter(Boolean)
    .join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const aiRes = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        model,
        system_instruction: systemInstruction,
        input: composedPrompt,
        store: false,
      }),
      signal: controller.signal,
    });

    if (!aiRes.ok) {
      if (aiRes.status === 401 || aiRes.status === 403) {
        return jsonResponse(
          { error: 'AI provider rejected the configured API key.', code: 'PROVIDER_AUTH_FAILED' },
          502,
          origin,
        );
      }
      if (aiRes.status === 404) {
        return jsonResponse(
          { error: `Configured AI model (${model}) was not found.`, code: 'MODEL_NOT_FOUND' },
          502,
          origin,
        );
      }
      if (aiRes.status === 429) {
        return jsonResponse(
          { error: 'AI provider rate limit or quota reached.', code: 'PROVIDER_RATE_LIMITED' },
          429,
          origin,
        );
      }
      return jsonResponse(
        {
          error: `AI provider returned HTTP ${aiRes.status}.`,
          code: 'PROVIDER_ERROR',
        },
        502,
        origin,
      );
    }

    const aiPayload = await aiRes.json();
    const reply = extractInteractionText(aiPayload);
    if (!reply) {
      return jsonResponse({ error: 'AI provider returned an empty response.', code: 'EMPTY_REPLY' }, 502, origin);
    }

    return jsonResponse(
      {
        reply,
        provider,
        model,
        proposedActions: sanitizeProposedActions([]),
      },
      200,
      origin,
    );
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return jsonResponse(
      {
        error: isAbort ? 'AI provider request timed out.' : 'Could not reach the configured AI provider.',
        code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      },
      isAbort ? 504 : 502,
      origin,
    );
  } finally {
    clearTimeout(timeout);
  }
});
