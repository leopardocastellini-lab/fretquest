// Service worker: makes FretQuest installable and usable offline after the first visit.
// App files: served from the cache straight away and refreshed in the background
// (so a new version shows up on the next launch). Hand/body-tracking libraries and models from
// the CDNs: cached on first use, since they're versioned and never change.
const APP = 'fretquest-app-v1';
const LIBS = 'fretquest-libs-v1';
const LIB_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(APP).then((c) => c.addAll(['./', 'index.html', 'css/style.css', 'js/main.js', 'manifest.webmanifest'])));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== APP && key !== LIBS) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) e.respondWith(staleWhileRevalidate(req));
  else if (LIB_HOSTS.includes(url.host)) e.respondWith(cacheFirst(req));
});

async function staleWhileRevalidate(req) {
  const cache = await caches.open(APP);
  const cached = await cache.match(req, { ignoreSearch: true });
  const fresh = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  return cached || (await fresh) || new Response('Offline', { status: 503 });
}

async function cacheFirst(req) {
  const cache = await caches.open(LIBS);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}
