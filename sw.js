// SHMUP service worker: keeps the app working offline AND picks up new versions by itself.
// Keep VERSION in sync with APP_VERSION in index.html (bump both on every update).
const VERSION = 'v15';
const CACHE = 'shmup-' + VERSION;
const FILES = ['./index.html', './icon.png', './icon-512.png', './manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' skips the browser's own HTTP cache, so a stale copy can never get locked in
    await Promise.all(FILES.map(async f => {
      const res = await fetch(new Request(f, { cache: 'reload' }));
      if (!res.ok) throw new Error('could not fetch ' + f);
      if (f === './index.html') await cache.put('./', res.clone());   // the bare address opens the same page
      await cache.put(f, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Network first: when online you always get the newest version (a quick check, nothing is
// re-downloaded if it hasn't changed). Offline, or on a very slow connection, the saved copy is used.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;        // the browser handles the worker file itself
  e.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const net = fetch(req.url, { cache: 'no-cache' }).then(res => {
    if (!res.ok) throw new Error('bad response');
    cache.put(req.url, res.clone());                  // keep the saved copy fresh, even if we stopped waiting
    return res;
  });
  net.catch(() => {});
  try {
    return await Promise.race([net, new Promise((_, reject) => setTimeout(reject, 3000))]);
  } catch (err) {
    const hit = (await cache.match(req.url, { ignoreSearch: true })) ||
                (req.mode === 'navigate' ? await cache.match('./index.html') : undefined);
    return hit || Response.error();
  }
}
