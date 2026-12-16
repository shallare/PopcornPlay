/* PopcornPlay PWA shell cache. API responses/auth/session data are intentionally never cached. */
const CACHE_NAME = 'popcornplay-shell-v1';
const SHELL = ['/', '/manifest.json', '/popcornplay-icon.svg', '/popcornplay-lockup.svg', '/pwa-192.png', '/pwa-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)).catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => (key.startsWith('popcornplay-shell-') || key.startsWith('hive-shell-')) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (/\/(rest|auth|functions|realtime|storage)\/v1\//.test(url.pathname) || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => undefined);
        }
        return response;
      }).catch(async () => (await caches.match(request)) || (await caches.match('/')) || Response.error()),
    );
    return;
  }

  // Les fichiers statiques versionnés sont mis en cache après une réponse réseau réussie.
  if (url.pathname.startsWith('/assets/') || /\.(?:js|css|woff2?|ttf|png|jpe?g|webp|svg|ico)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone())).catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached || Response.error());
        return cached || network;
      }),
    );
  }
});
