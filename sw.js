/* Wherever service worker, generated at build */
const VERSION = "0.5.1-7";
const SHELL_CACHE = 'wherever-shell-' + VERSION;
const TILE_CACHE = 'wherever-tiles';
const TILE_CAP = 300;
const PHOTO_CACHE = 'wherever-photos';
const PHOTO_CAP = 150;
const SHELL = ["./assets/index-dkgCuWD8.js","./assets/index-Ce9xjKJL.css","./","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./fonts/inter-latin-400-normal.woff2","./fonts/inter-latin-500-normal.woff2","./fonts/inter-latin-600-normal.woff2","./fonts/instrument-serif-latin-400-normal.woff2","./fonts/instrument-serif-latin-400-italic.woff2"];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELL_CACHE).then((c) =>
      Promise.all(SHELL.map((p) => c.add(new URL(p, self.registration.scope).href).catch(() => {})))
    )
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('wherever-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function trim(cache, cap = TILE_CAP) {
  const keys = await cache.keys();
  if (keys.length > cap) {
    for (const k of keys.slice(0, keys.length - cap)) await cache.delete(k);
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if ((url.hostname.endsWith('basemaps.cartocdn.com') || url.hostname === 'tile.openstreetmap.org')) {
    e.respondWith(
      caches.open(TILE_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const net = fetch(req).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) { cache.put(req, res.clone()).then(() => trim(cache)); }
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }
  if (url.hostname === 'upload.wikimedia.org') {
    // City photos: cache-first, CORS responses only (opaque ones would bloat the storage quota), capped.
    e.respondWith(
      caches.open(PHOTO_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.ok && res.type !== 'opaque') { cache.put(req, res.clone()).then(() => trim(cache, PHOTO_CAP)); }
        return res;
      })
    );
    return;
  }
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  e.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch (err) {
        if (req.mode === 'navigate') {
          const idx = await cache.match(new URL('./index.html', self.registration.scope).href);
          if (idx) return idx;
        }
        throw err;
      }
    })
  );
});
