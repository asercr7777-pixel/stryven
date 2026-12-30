import { isSupabaseConfigured, supabase } from '../supabase';
import type { ShadowDeviceSubscription } from './types';

function resolvePushEndpointBase(): string | null {
  if (!isSupabaseConfigured()) return null;
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '');
  if (!rawUrl || !rawUrl.startsWith('https://')) return null;
  return `${rawUrl}/functions/v1/shadow-push`;
}

async function getPushAccessToken(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

export async function checkShadowPushHealth(): Promise<{ configured: boolean; detail: string }> {
  const endpoint = resolvePushEndpointBase();
  if (!endpoint) {
    return { configured: false, detail: 'Supabase is not configured for this session.' };
  }
  try {
    const res = await fetch(`${endpoint}?health=1`, { method: 'GET' });
    if (!res.ok) return { configured: false, detail: `shadow-push returned HTTP ${res.status}.` };
    const data = (await res.json()) as { configured?: boolean; detail?: string };
    return { configured: Boolean(data.configured), detail: data.detail ?? 'Checked.' };
  } catch {
    return { configured: false, detail: 'shadow-push Edge Function is not deployed or reachable yet.' };
  }
}

export async function syncPushSubscriptionToServer(
  subscription: ShadowDeviceSubscription,
): Promise<{ synced: boolean; reason?: string }> {
  if (!subscription.keys?.p256dh || !subscription.keys?.auth) {
    return { synced: false, reason: 'Subscription keys missing.' };
  }
  const endpoint = resolvePushEndpointBase();
  const token = await getPushAccessToken();
  if (!endpoint || !token) {
    return { synced: false, reason: 'Saved locally. Connect Supabase and deploy shadow-push to enable background delivery.' };
  }
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: 'register',
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        deviceLabel: subscription.deviceLabel,
        platform: subscription.platform,
        categories: subscription.categories,
      }),
    });
    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      return { synced: false, reason: payload.error ?? `Push server returned HTTP ${res.status}.` };
    }
    return { synced: true };
  } catch {
    return { synced: false, reason: 'Could not reach shadow-push Edge Function yet.' };
  }
}

export async function removePushSubscriptionFromServer(subscriptionEndpoint: string): Promise<boolean> {
  const endpoint = resolvePushEndpointBase();
  const token = await getPushAccessToken();
  if (!endpoint || !token || !subscriptionEndpoint) return false;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'unregister', endpoint: subscriptionEndpoint }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
