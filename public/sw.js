/* Koyil Kalam Service Worker — offline shell & lightweight schedule caching.
 * Explicitly skips private/auth/dashboard/CSRF-sensitive routes. */
const CACHE_NAME = 'koyil-kalam-v1';
const STATIC_ASSETS = [
  '/',
  '/styles.css',
  '/app.js',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache private, secret feeds, auth, moderation, or organiser routes
  if (
    url.pathname.startsWith('/dashboard') ||
    url.pathname.startsWith('/auth') ||
    url.pathname.startsWith('/moderation') ||
    url.pathname.startsWith('/feeds/personal/') ||
    url.pathname.startsWith('/following') ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // Network-first for HTML pages so changes propagate immediately; fall back to cache offline
  if (req.headers.get('accept') && req.headers.get('accept').includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Cache-first for static assets
  event.respondWith(
    caches.match(req).then((cached) =>
      cached ||
      fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
    )
  );
});

self.addEventListener('push', (event) => {
  let payload = { title: 'Koyil Kalam', body: 'Schedule update available.', url: '/' };
  try {
    if (event.data) payload = Object.assign(payload, event.data.json());
  } catch (_) {}
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192.png',
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(clients.openWindow(targetUrl));
});
