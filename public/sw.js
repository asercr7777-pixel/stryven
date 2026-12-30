const CACHE_VERSION = 'v4.6.0-shadow';
const STATIC_CACHE = `stryven-static-${CACHE_VERSION}`;
const ASSETS_CACHE = `stryven-assets-${CACHE_VERSION}`;
const IMAGE_CACHE = `stryven-images-${CACHE_VERSION}`;
const FONT_CACHE = `stryven-fonts-${CACHE_VERSION}`;
const VERIFIED_MARKER_URL = '/__stryven_cache_verified__';

const CRITICAL_SHELL_URLS = ['/', '/index.html', '/manifest.json'];

const CORE_PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/manifest.json?v=2',
  '/icon.svg',
  '/icons/favicon-32x32.png?v=2',
  '/icons/icon-72x72.png?v=2',
  '/icons/icon-96x96.png?v=2',
  '/icons/icon-128x128.png?v=2',
  '/icons/icon-144x144.png?v=2',
  '/icons/icon-152x152.png?v=2',
  '/icons/icon-192x192.png?v=2',
  '/icons/icon-384x384.png?v=2',
  '/icons/icon-512x512.png?v=2',
  '/icons/icon-192x192-maskable.png?v=2',
  '/icons/icon-512x512-maskable.png?v=2',
  '/icons/apple-touch-icon.png?v=2',
];

function isSafePrecachePath(url) {
  if (typeof url !== 'string') return false;
  if (!url.startsWith('/') || url.startsWith('//')) return false;
  if (url.includes('..') || url.includes('\\')) return false;
  if (url.startsWith('/api/') || url === '/api') return false;
  return true;
}

async function loadBuildPrecacheList() {
  try {
    const res = await fetch('/precache-manifest.json', { cache: 'no-store' });
    if (!res.ok) return { ok: false, urls: [], reason: `manifest-http-${res.status}` };
    const data = await res.json();
    if (!data || !Array.isArray(data.urls) || data.urls.length === 0) {
      return { ok: false, urls: [], reason: 'manifest-empty-or-invalid' };
    }
    const rawUrls = data.urls;
    const urls = Array.from(new Set(rawUrls.filter(isSafePrecachePath)));
    if (urls.length === 0) {
      return { ok: false, urls: [], reason: 'manifest-no-valid-urls' };
    }
    const hasJs = urls.some((u) => /\.js$/i.test(u));
    const hasCss = urls.some((u) => /\.css$/i.test(u));
    if (!hasJs || !hasCss) {
      return { ok: false, urls, reason: 'manifest-missing-critical-js-or-css' };
    }
    return { ok: true, urls, reason: null };
  } catch {
    return { ok: false, urls: [], reason: 'manifest-fetch-or-parse-error' };
  }
}

async function notifyUpdateFailure(reason) {
  try {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage({ type: 'STRYVEN_SW_UPDATE_FAILED', version: CACHE_VERSION, reason });
    }
  } catch {
    /* ignore client notification failures */
  }
}

async function cleanupUnverifiedVersionCaches() {
  try {
    await Promise.all([
      caches.delete(STATIC_CACHE),
      caches.delete(ASSETS_CACHE),
      caches.delete(IMAGE_CACHE),
    ]);
  } catch {
    /* never throw while preserving previous working caches */
  }
}

async function isCacheVersionVerified() {
  try {
    const staticCache = await caches.open(STATIC_CACHE);
    const marker = await staticCache.match(VERIFIED_MARKER_URL);
    return Boolean(marker);
  } catch {
    return false;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const staticCache = await caches.open(STATIC_CACHE);
      const assetsCache = await caches.open(ASSETS_CACHE);
      const imageCache = await caches.open(IMAGE_CACHE);

      const coreResults = await Promise.allSettled(
        CORE_PRECACHE_URLS.map(async (url) => {
          const res = await fetch(url, { cache: 'reload' });
          if (!res.ok) return { url, ok: false };
          await staticCache.put(url, res);
          return { url, ok: true };
        }),
      );

      const coreOkMap = new Map();
      for (const item of coreResults) {
        if (item.status === 'fulfilled') {
          coreOkMap.set(item.value.url, item.value.ok);
        }
      }
      const shellVerified = CRITICAL_SHELL_URLS.every((url) => coreOkMap.get(url) === true);

      // Fail-closed: a missing, invalid, or empty build precache manifest MUST NOT verify a release
      const manifest = await loadBuildPrecacheList();
      if (!shellVerified || !manifest.ok) {
        const reason = !shellVerified ? 'critical-shell-incomplete' : manifest.reason || 'manifest-invalid';
        await cleanupUnverifiedVersionCaches();
        await notifyUpdateFailure(reason);
        throw new Error(`STRYVEN SW precache verification failed (${reason}) for ${CACHE_VERSION}`);
      }

      // Precache every built JS chunk, CSS bundle, and bundled media asset so
      // every route (Dashboard, Quests, THE RULES, Training, Study, Leaderboard, Profile, Settings) opens offline.
      const buildResults = await Promise.allSettled(
        manifest.urls.map(async (url) => {
          const res = await fetch(url);
          if (!res.ok) return { url, ok: false };
          const targetCache = /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(url) ? imageCache : assetsCache;
          await targetCache.put(url, res);
          return { url, ok: true };
        }),
      );

      const criticalBuildUrls = manifest.urls.filter((u) => /\.(js|css)$/i.test(u));
      const failedCriticalBuild = buildResults.some((item, idx) => {
        const url = manifest.urls[idx];
        if (!/\.(js|css)$/i.test(url)) return false;
        return item.status !== 'fulfilled' || !item.value.ok;
      });

      const verified = shellVerified && manifest.ok && criticalBuildUrls.length > 0 && !failedCriticalBuild;
      if (!verified) {
        await cleanupUnverifiedVersionCaches();
        await notifyUpdateFailure('critical-build-assets-incomplete');
        throw new Error(`STRYVEN SW precache verification incomplete for ${CACHE_VERSION}`);
      }

      // Write verification marker ONLY after every critical verification step succeeds
      await staticCache.put(
        VERIFIED_MARKER_URL,
        new Response(
          JSON.stringify({
            version: CACHE_VERSION,
            verifiedAt: Date.now(),
            assetCount: manifest.urls.length,
            criticalAssetCount: criticalBuildUrls.length,
          }),
          {
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const verified = await isCacheVersionVerified();
      if (verified) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith('stryven-') && !k.endsWith(CACHE_VERSION) && k !== FONT_CACHE)
            .map((k) => caches.delete(k)),
        );
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data?.type === 'CLEAR_CACHE') {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))));
  }
});

// Background Sync fallback trigger — replays durable offline queue when connectivity returns
self.addEventListener('sync', (event) => {
  if (event.tag === 'stryven-sync') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: 'STRYVEN_BACKGROUND_SYNC' });
        }
      }),
    );
  }
});

// Device-specific Web Push notifications for STRYVEN — SHADOW (safe same-origin deep links only)
const ALLOWED_NOTIFICATION_VIEWS = new Set([
  'dashboard',
  'quests',
  'rules',
  'workout',
  'study',
  'leaderboard',
  'profile',
  'settings',
]);

function resolveSafeNotificationUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '/?view=dashboard';
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin !== self.location.origin) return '/?view=dashboard';
    const requestedView = parsed.searchParams.get('view') || 'dashboard';
    const safeView = ALLOWED_NOTIFICATION_VIEWS.has(requestedView) ? requestedView : 'dashboard';
    return `/?view=${encodeURIComponent(safeView)}`;
  } catch {
    return '/?view=dashboard';
  }
}

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }
  const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim().slice(0, 80) : 'SHADOW';
  const body =
    typeof payload.body === 'string' && payload.body.trim()
      ? payload.body.trim().slice(0, 240)
      : 'New update ready in STRYVEN.';
  const targetUrl = resolveSafeNotificationUrl(payload.url);

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192x192.png?v=2',
      badge: '/icons/icon-96x96.png?v=2',
      tag: typeof payload.tag === 'string' ? payload.tag.slice(0, 64) : 'stryven-shadow',
      data: { url: targetUrl },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = resolveSafeNotificationUrl(event.notification?.data?.url);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cache public Google Fonts cleanly for crisp offline typography (zero personal data)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(request, FONT_CACHE));
    return;
  }

  // NEVER cache cross-origin APIs, Supabase auth/REST/Realtime, or /api/* endpoints
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api') || url.hostname.includes('supabase')) return;

  // Skip Vite dev internals
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/__') ||
    url.pathname.startsWith('/_aistudio') ||
    /\.(ts|tsx|jsx|mts|cts|map)$/i.test(url.pathname) ||
    url.searchParams.has('t') ||
    url.searchParams.has('import') ||
    url.searchParams.has('direct') ||
    url.searchParams.has('html-proxy')
  ) {
    return;
  }

  // Offline-safe SPA navigation shell (handles /?view=rules, /?view=study, /?view=workout, etc.)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put('/index.html', clone));
          }
          return res;
        })
        .catch(async () => {
          const cached =
            (await caches.match('/index.html', { ignoreSearch: true })) ||
            (await caches.match('/', { ignoreSearch: true }));
          return cached || Response.error();
        }),
    );
    return;
  }

  // Hashed Vite production bundles are immutable -> Cache First for instant offline boot
  if (url.pathname.startsWith('/assets/') && /\.(js|css|woff2?|webp|png|jpg|jpeg|svg)$/i.test(url.pathname)) {
    event.respondWith(cacheFirst(request, ASSETS_CACHE));
    return;
  }

  // Icons & local images -> Cache First with fallback update
  if (request.destination === 'image' || /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    return;
  }

  if (/\.(js|css|woff2?|json)$/i.test(url.pathname)) {
    event.respondWith(networkFirst(request, ASSETS_CACHE));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, STATIC_CACHE));
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (res && (res.ok || res.type === 'opaque')) {
      cache.put(request, res.clone());
    }
    return res;
  } catch {
    return Response.error();
  }
}

async function networkFirst(request, cacheName) {
  try {
    const res = await fetch(request);
    if (res && res.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, res.clone());
    }
    return res;
  } catch {
    const cached = await caches.match(request);
    return cached || Response.error();
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then((res) => {
      if (res && res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => null);
  return cached || (await fetchPromise) || Response.error();
}
