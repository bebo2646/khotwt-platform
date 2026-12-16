const BUILD_VERSION = '__SW_BUILD_VERSION__';
const CACHE_NAME = `khotwatok-cache-${BUILD_VERSION}`;

// Pre-cache static brand icons & manifest only (HTML is fetched Network-First and refreshed dynamically)
const PRECACHE_ASSETS = [
  '/favicon.ico',
  '/favicon-32x32.png',
  '/favicon-16x16.png',
  '/logo.png',
  '/manifest.json',
  '/site.webmanifest',
  '/icons/icon-72x72.png',
  '/icons/icon-96x96.png',
  '/icons/icon-128x128.png',
  '/icons/icon-144x144.png',
  '/icons/icon-192x192.png',
  '/icons/icon-384x384.png',
  '/icons/icon-512x512.png',
  '/icons/apple-touch-icon.png',
];

// Install Event: precache core icons and activate immediately so deployments replace stale caches automatically
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch((err) => {
        console.warn('[Service Worker] Pre-cache partial failure:', err);
      })
      .then(() => self.skipWaiting())
  );
});

// Activate Event: delete all caches from previous builds and immediately claim open clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME) {
              return caches.delete(cacheName);
            }
            return Promise.resolve(false);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// Message Event (kept for explicit update triggers from PWAManager)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isHtmlResponse(response) {
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

// Fetch Event
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const pathLower = url.pathname.toLowerCase();
  const hostLower = url.hostname.toLowerCase();

  // ALWAYS BYPASS cache for:
  // - local dev / Vite HMR / SW script itself
  // - cross-origin requests (includes external APIs, Bunny CDN/Stream/iframe, fonts, etc.)
  // - API, Auth, Authorization-header, Range, or Bunny/Video/Stream requests
  // - non-GET requests
  if (
    url.origin !== self.location.origin ||
    hostLower === 'localhost' ||
    hostLower === '127.0.0.1' ||
    hostLower.includes('bunny') ||
    hostLower.includes('b-cdn.net') ||
    hostLower.includes('mediadelivery.net') ||
    pathLower === '/sw.js' ||
    pathLower.startsWith('/src/') ||
    pathLower.startsWith('/@') ||
    pathLower.includes('node_modules') ||
    pathLower.includes('/api/') ||
    pathLower === '/api' ||
    pathLower.includes('/auth/') ||
    pathLower.includes('/login') ||
    pathLower.includes('/video') ||
    pathLower.includes('/stream') ||
    pathLower.includes('/bunny') ||
    pathLower.endsWith('.m3u8') ||
    pathLower.endsWith('.ts') ||
    pathLower.endsWith('.mp4') ||
    pathLower.endsWith('.webm') ||
    pathLower.endsWith('.mkv') ||
    event.request.destination === 'video' ||
    event.request.destination === 'audio' ||
    event.request.headers.has('authorization') ||
    event.request.headers.has('range') ||
    event.request.method !== 'GET'
  ) {
    return;
  }

  // 1. Network-First for HTML entry points & SPA navigations (always serves fresh build, refreshes offline fallback)
  if (
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname === '/index.html'
  ) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok && isHtmlResponse(networkResponse)) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('/index.html', copy);
            });
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(event.request).then((hit) => hit || caches.match('/index.html') || caches.match('/'))
        )
    );
    return;
  }

  // 2. Hashed Vite JS/CSS bundles (/assets/*): Cache-First for immutable hashed assets,
  //    strictly refusing to cache SPA HTML fallbacks (e.g. when a deleted old chunk rewrites to index.html)
  if (
    url.pathname.startsWith('/assets/') &&
    (url.pathname.endsWith('.js') || url.pathname.endsWith('.css'))
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(event.request).then((cachedResponse) => {
          if (cachedResponse && !isHtmlResponse(cachedResponse)) {
            return cachedResponse;
          }
          return fetch(event.request).then((networkResponse) => {
            if (networkResponse && networkResponse.ok && !isHtmlResponse(networkResponse)) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          });
        })
      )
    );
    return;
  }

  // 3. Unhashed JS/CSS/JSON/manifest: Network-First so updates are visible immediately
  if (
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.json') ||
    url.pathname.endsWith('.webmanifest')
  ) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok && !isHtmlResponse(networkResponse)) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // 4. Static media/icons/fonts: Stale-While-Revalidate (never caching HTML error/fallback pages)
  if (
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.jpeg') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.gif') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.woff') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.ttf')
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(event.request).then((cachedResponse) => {
          const fetchPromise = fetch(event.request)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.ok && !isHtmlResponse(networkResponse)) {
                cache.put(event.request, networkResponse.clone());
              }
              return networkResponse;
            })
            .catch(() => cachedResponse);

          return cachedResponse || fetchPromise;
        })
      )
    );
  }
});
