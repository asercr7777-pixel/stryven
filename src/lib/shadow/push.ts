import type { ViewId } from '../navigation';
import type { ShadowDeviceSubscription, ShadowNotificationCategory } from './types';

export interface PushCapabilityReport {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  platform: 'android' | 'ios' | 'desktop' | 'unknown';
  isStandalone: boolean;
  iosNeedsHomeScreen: boolean;
  vapidConfigured: boolean;
  note: string;
}

export function detectDevicePlatform(): 'android' | 'ios' | 'desktop' | 'unknown' {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return 'desktop';
  return 'unknown';
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(display-mode: standalone)').matches : false;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return mq || iosStandalone;
}

export function isValidVapidPublicKey(key: string | null | undefined): boolean {
  if (!key || typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (!/^[A-Za-z0-9_-]{80,96}$/.test(trimmed)) return false;
  try {
    const decoded = base64UrlToUint8Array(trimmed);
    return decoded.length === 65 && decoded[0] === 0x04;
  } catch {
    return false;
  }
}

export function getPublicVapidKey(): string | null {
  const key = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();
  if (!isValidVapidPublicKey(key)) return null;
  return key!;
}

export function detectPushCapabilities(): PushCapabilityReport {
  const platform = detectDevicePlatform();
  const isStandalone = isStandalonePwa();
  const hasApis =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
  const permission: NotificationPermission | 'unsupported' =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  const iosNeedsHomeScreen = platform === 'ios' && !isStandalone;
  const vapidConfigured = Boolean(getPublicVapidKey());

  let note = 'VAPID public key configured. Enable push to register this device (server delivery requires shadow-push Edge Function + server secrets).';
  if (!hasApis) {
    note = iosNeedsHomeScreen
      ? 'On iPhone/iPad, install STRYVEN via Share → Add to Home Screen (iOS 16.4+) to enable Web Push notifications.'
      : 'This browser does not expose full Web Push APIs.';
  } else if (iosNeedsHomeScreen) {
    note = 'On iOS, Web Push requires opening STRYVEN from your Home Screen icon after Add to Home Screen.';
  } else if (!vapidConfigured) {
    note = 'Browser supports Web Push, awaiting valid VAPID public key (VITE_VAPID_PUBLIC_KEY).';
  }

  return {
    supported: hasApis && !iosNeedsHomeScreen,
    permission,
    platform,
    isStandalone,
    iosNeedsHomeScreen,
    vapidConfigured,
    note,
  };
}

export function base64UrlToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = typeof atob === 'function' ? atob(base64) : Buffer.from(base64, 'base64').toString('binary');
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function buildSafeNotificationUrl(targetView: string | undefined): string {
  const allowed = new Set<ViewId>([
    'dashboard',
    'quests',
    'rules',
    'workout',
    'study',
    'leaderboard',
    'profile',
    'settings',
  ]);
  const view = targetView && allowed.has(targetView as ViewId) ? targetView : 'dashboard';
  return `/?view=${encodeURIComponent(view)}`;
}

export function buildDefaultDeviceLabel(): string {
  const platform = detectDevicePlatform();
  if (platform === 'android') return 'Android Phone';
  if (platform === 'ios') return 'iPhone / iPad';
  if (platform === 'desktop') return 'Desktop Browser';
  return 'STRYVEN Device';
}

export async function subscribeCurrentDeviceForPush(params: {
  userId: string;
  deviceLabel: string;
  categories: Record<ShadowNotificationCategory, boolean>;
}): Promise<{ ok: true; subscription: ShadowDeviceSubscription } | { ok: false; error: string }> {
  const caps = detectPushCapabilities();
  if (!caps.supported) return { ok: false, error: caps.note };
  const vapidKey = getPublicVapidKey();
  if (!vapidKey) {
    return { ok: false, error: 'Push server VAPID public key is not configured yet.' };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { ok: false, error: 'Notification permission was not granted.' };
    }
    const reg = await navigator.serviceWorker.ready;
    const rawSub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToUint8Array(vapidKey) as unknown as BufferSource,
    });
    const json = rawSub.toJSON();
    if (!json.endpoint) return { ok: false, error: 'Browser did not return a push endpoint.' };
    const now = Date.now();
    return {
      ok: true,
      subscription: {
        id: `dev-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        userId: params.userId,
        deviceLabel: params.deviceLabel.trim().slice(0, 48) || buildDefaultDeviceLabel(),
        platform: caps.platform,
        endpoint: json.endpoint,
        keys: json.keys?.p256dh && json.keys?.auth ? { p256dh: json.keys.p256dh, auth: json.keys.auth } : undefined,
        enabled: true,
        categories: { ...params.categories },
        createdAt: now,
        lastSeenAt: now,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Push subscription failed.' };
  }
}

export async function unsubscribeCurrentDeviceFromPush(): Promise<{ unsubscribed: boolean; endpoint: string | null }> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { unsubscribed: false, endpoint: null };
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return { unsubscribed: true, endpoint: null };
    const endpoint = sub.endpoint || null;
    const unsubscribed = await sub.unsubscribe();
    return { unsubscribed, endpoint };
  } catch {
    return { unsubscribed: false, endpoint: null };
  }
}
