const CACHE_VERSION = 'v4.3.0-offline-first';
const STATIC_CACHE = `stryven-static-${CACHE_VERSION}`;
const ASSETS_CACHE = `stryven-assets-${CACHE_VERSION}`;
const IMAGE_CACHE = `stryven-images-${CACHE_VERSION}`;
const FONT_CACHE = `stryven-fonts-${CACHE_VERSION}`;

const CORE_PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/manifest.json?v=2',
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
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.urls) ? data.urls.filter((u) => typeof u === 'string' && u.startsWith('/')) : [];
  } catch {
    return [];
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    (async () => {
      const staticCache = await caches.open(STATIC_CACHE);
      const assetsCache = await caches.open(ASSETS_CACHE);

      await Promise.allSettled(
        CORE_PRECACHE_URLS.map((url) =>
          fetch(url, { cache: 'reload' })
            .then((res) => (res.ok ? staticCache.put(url, res) : null))
            .catch(() => null),
        ),
      );

      // Precache every built JS chunk, CSS bundle, and bundled media asset so
      // every route (including THE RULES, Study, Training, Quests, Profile) opens offline!
      const buildUrls = await loadBuildPrecacheList();
      await Promise.allSettled(
        buildUrls.map((url) =>
          fetch(url)
            .then((res) => {
              if (!res.ok) return null;
              const target = /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(url) ? IMAGE_CACHE : ASSETS_CACHE;
              return caches.open(target).then((c) => c.put(url, res));
            })
            .catch(() => null),
        ),
      );
      void assetsCache;
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !k.endsWith(CACHE_VERSION)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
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
