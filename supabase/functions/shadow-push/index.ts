// Supabase Edge Function: shadow-push
// Device-specific Web Push subscription management & delivery endpoint for STRYVEN — SHADOW.
// Requires VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT secrets in Supabase Edge Function env.
// Returns honest 503 PUSH_UNCONFIGURED if VAPID secrets are absent.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import webpush from 'npm:web-push@3.6.7';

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

const ALLOWED_CATEGORIES = new Set([
  'achievements',
  'quests',
  'training',
  'study',
  'rules',
  'ranks',
  'daily_briefing',
  'weekly_review',
  'alerts',
]);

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

function isSafeTargetView(value: unknown): string {
  const v = typeof value === 'string' ? value.trim() : 'dashboard';
  return ALLOWED_VIEWS.has(v) ? `/?view=${encodeURIComponent(v)}` : '/?view=dashboard';
}

function isQuietHoursNow(start = '22:30', end = '07:00', now = new Date()): boolean {
  const [sh, sm] = start.split(':').map((n) => Number(n) || 0);
  const [eh, em] = end.split(':').map((n) => Number(n) || 0);
  const currentMins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  if (startMins === endMins) return false;
  if (startMins < endMins) return currentMins >= startMins && currentMins < endMins;
  return currentMins >= startMins || currentMins < endMins;
}

function isValidVapidSubject(subject: string): boolean {
  return subject.startsWith('mailto:') || subject.startsWith('https://');
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(origin) });
  }

  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')?.trim() ?? '';
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')?.trim() ?? '';
  const vapidSubject = Deno.env.get('VAPID_SUBJECT')?.trim() ?? '';
  const vapidConfigured = Boolean(
    vapidPublic.length >= 80 &&
      vapidPrivate.length >= 40 &&
      isValidVapidSubject(vapidSubject),
  );

  const url = new URL(req.url);
  if (req.method === 'GET' && url.searchParams.get('health') === '1') {
    return jsonResponse(
      {
        configured: vapidConfigured,
        vapidPublicKey: vapidConfigured ? vapidPublic : null,
        detail: vapidConfigured
          ? 'Web Push VAPID credentials configured.'
          : 'VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT must be configured in Edge Function secrets.',
      },
      200,
      origin,
    );
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, 405, origin);
  }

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

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.', code: 'INVALID_JSON' }, 400, origin);
  }

  const action = String(body.action ?? '').trim();

  if (action === 'register') {
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const p256dh = typeof body.p256dh === 'string' ? body.p256dh.trim() : '';
    const authKey = typeof body.auth === 'string' ? body.auth.trim() : '';
    const deviceLabel = typeof body.deviceLabel === 'string' ? body.deviceLabel.trim().slice(0, 80) : 'STRYVEN Device';
    const platform = ['android', 'ios', 'desktop', 'unknown'].includes(String(body.platform))
      ? String(body.platform)
      : 'unknown';

    if (!endpoint.startsWith('https://') || !p256dh || !authKey) {
      return jsonResponse({ error: 'Valid HTTPS push subscription keys are required.', code: 'INVALID_SUBSCRIPTION' }, 400, origin);
    }

    const { error } = await userClient.from('shadow_push_subscriptions').upsert(
      {
        user_id: userData.user.id,
        endpoint,
        p256dh_key: p256dh,
        auth_key: authKey,
        device_label: deviceLabel,
        platform,
        categories: body.categories ?? undefined,
        enabled: true,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,endpoint' },
    );

    if (error) {
      return jsonResponse({ error: 'Failed to store device subscription.', code: 'DB_ERROR' }, 500, origin);
    }
    return jsonResponse({ ok: true, registered: true }, 200, origin);
  }

  if (action === 'unregister') {
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    if (!endpoint) {
      return jsonResponse({ error: 'Subscription endpoint is required.', code: 'INVALID_ENDPOINT' }, 400, origin);
    }
    await userClient
      .from('shadow_push_subscriptions')
      .delete()
      .eq('user_id', userData.user.id)
      .eq('endpoint', endpoint);
    return jsonResponse({ ok: true, removed: true }, 200, origin);
  }

  if (action === 'dispatch') {
    if (!vapidConfigured) {
      return jsonResponse(
        {
          error: 'Web Push VAPID secrets are not configured on the server.',
          code: 'PUSH_UNCONFIGURED',
        },
        503,
        origin,
      );
    }

    const category = String(body.category ?? 'alerts');
    if (!ALLOWED_CATEGORIES.has(category)) {
      return jsonResponse({ error: 'Invalid notification category.', code: 'INVALID_CATEGORY' }, 400, origin);
    }

    const { data: prefs } = await userClient
      .from('shadow_preferences')
      .select('proactive')
      .eq('user_id', userData.user.id)
      .maybeSingle();

    const proactive = (prefs?.proactive ?? {}) as { quietHoursStart?: string; quietHoursEnd?: string };
    if (body.ignoreQuietHours !== true && isQuietHoursNow(proactive.quietHoursStart, proactive.quietHoursEnd)) {
      return jsonResponse({ ok: true, delivered: 0, skipped: 'quiet_hours' }, 200, origin);
    }

    const { data: subs } = await userClient
      .from('shadow_push_subscriptions')
      .select('id, endpoint, p256dh_key, auth_key, categories, enabled')
      .eq('user_id', userData.user.id)
      .eq('enabled', true);

    const eligible = (subs ?? []).filter((s) => {
      const cats = (s.categories ?? {}) as Record<string, boolean>;
      return cats[category] !== false;
    });

    const targetUrl = isSafeTargetView(body.targetView);
    const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 80) : 'SHADOW';
    const messageBody =
      typeof body.body === 'string' && body.body.trim()
        ? body.body.trim().slice(0, 240)
        : 'You have an update waiting in STRYVEN.';
    const tag = typeof body.tag === 'string' && body.tag.trim() ? body.tag.trim().slice(0, 64) : `stryven-${category}`;

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    const payloadJson = JSON.stringify({
      title,
      body: messageBody,
      url: targetUrl,
      tag,
    });

    let delivered = 0;
    let failed = 0;
    const expiredIds: string[] = [];

    for (const sub of eligible) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh_key, auth: sub.auth_key },
          },
          payloadJson,
          { TTL: 3600 },
        );
        delivered += 1;
      } catch (err) {
        failed += 1;
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    }

    if (expiredIds.length > 0) {
      await userClient
        .from('shadow_push_subscriptions')
        .delete()
        .eq('user_id', userData.user.id)
        .in('id', expiredIds);
    }

    return jsonResponse(
      {
        ok: true,
        eligibleDevices: eligible.length,
        delivered,
        failed,
        removedExpired: expiredIds.length,
        targetUrl,
      },
      200,
      origin,
    );
  }

  return jsonResponse({ error: 'Unknown push action.', code: 'INVALID_ACTION' }, 400, origin);
});
