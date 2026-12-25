const CACHE_VERSION = 'v4.4.0-offline-first';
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

async function loadBuildPrecacheList() {
  try {
    const res = await fetch('/precache-manifest.json', { cache: 'no-store' });
    if (!res.ok) return { ok: false, urls: [] };
    const data = await res.json();
    const urls = Array.isArray(data?.urls)
      ? data.urls.filter((u) => typeof u === 'string' && u.startsWith('/'))
      : [];
    return { ok: urls.length > 0, urls };
  } catch {
    return { ok: false, urls: [] };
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

      // Precache every built JS chunk, CSS bundle, and bundled media asset so
      // every route (Dashboard, Quests, THE RULES, Training, Study, Leaderboard, Profile, Settings) opens offline.
      const manifest = await loadBuildPrecacheList();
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

      const verified = shellVerified && (!manifest.ok || (criticalBuildUrls.length > 0 && !failedCriticalBuild));
      if (verified) {
        await staticCache.put(
          VERIFIED_MARKER_URL,
          new Response(JSON.stringify({ version: CACHE_VERSION, verifiedAt: Date.now(), assetCount: manifest.urls.length }), {
            headers: { 'Content-Type': 'application/json' },
          }),
        );
        // Only promote immediately once this version's critical assets are verified complete
        await self.skipWaiting();
      } else {
        // Keep previous working offline version intact if download was incomplete
        throw new Error(`STRYVEN SW precache verification incomplete for ${CACHE_VERSION}`);
      }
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
