// Worship Stand offline support.
// Pages and data: try the network first, fall back to what was saved on this device.
// App code and the PDF reader: saved copy first.
const CACHE = 'ws-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/auth') || url.pathname.startsWith('/auth') || url.pathname.startsWith('/api/live') || url.pathname.startsWith('/api/report') || url.pathname.startsWith('/api/members') || url.pathname.startsWith('/api/settings')) return;

  if (url.pathname.startsWith('/_next/static') || url.pathname === '/pdf.worker.min.mjs' || url.pathname.startsWith('/pdfjs/')) {
    e.respondWith(cacheFirst(req));
  } else if (req.mode === 'navigate') {
    e.respondWith(networkFirst(req, '/'));
  } else if (url.pathname.startsWith('/api/')) {
    e.respondWith(networkFirst(req));
  }
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
  return res;
}

async function networkFirst(req, fallbackPath) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    // Don't keep sign-in redirects or errors as the offline copy.
    if (res.ok && !res.redirected) cache.put(fallbackPath && req.mode === 'navigate' && new URL(req.url).pathname === '/' ? '/' : req, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req)) || (fallbackPath && (await cache.match(fallbackPath)));
    if (hit) return hit;
    return new Response(JSON.stringify({ error: 'You’re offline and this hasn’t been saved on this device' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
}
