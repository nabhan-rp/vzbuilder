/* VZ Ecosystem Multi-Portal PWA Service Worker */
const CACHE_NAME = 'vz-ecosystem-pwa-v2';
const CORE_SHELL_ASSETS = [
  '/',
  '/brand/logo-builder.jpg',
  '/brand/logo-business.jpg',
  '/brand/logo-goblog.jpg',
  '/brand/pwa/builder-192.png',
  '/brand/pwa/builder-512.png',
  '/brand/pwa/builder-maskable-512.png',
  '/brand/pwa/business-192.png',
  '/brand/pwa/business-512.png',
  '/brand/pwa/business-maskable-512.png',
  '/brand/pwa/blog-192.png',
  '/brand/pwa/blog-512.png',
  '/brand/pwa/blog-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          CORE_SHELL_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept dynamic API endpoints or Auth callbacks (except site icons / pwa-manifest)
  if (
    url.pathname.startsWith('/api/') &&
    !url.pathname.startsWith('/api/site-icon') &&
    !url.pathname.startsWith('/api/pwa-manifest')
  ) {
    return;
  }

  // Network-first for HTML navigations so users always get fresh SSR state, falling back to cache offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Stale-while-revalidate for static brand assets, Next static chunks, and PWA icons
  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/brand/') ||
    url.pathname.startsWith('/api/site-icon') ||
    url.pathname.startsWith('/api/pwa-manifest');

  if (isStaticAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
