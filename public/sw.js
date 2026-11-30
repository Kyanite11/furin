// Fūrin service worker: works offline after the first visit.
// App shell and hashed assets are cached as they are fetched (cache-first);
// the page itself is network-first so updates arrive. Audio range requests
// are answered from the cached full file.
const VERSION = 'furin-v2';
const SHELL = ['./', './index.html', './manifest.webmanifest', './audio/goldberg-var1.mp3', './audio/gymnopedie-1.mp3', './icons/icon.svg', './icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function rangeResponse(req, full) {
  const range = req.headers.get('range');
  if (!range || !full) return full;
  const buf = await full.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const start = m && m[1] ? +m[1] : 0;
  const end = m && m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: { 'Content-Type': full.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' },
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // the page: network first, so a new version is picked up
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const c = r.clone(); caches.open(VERSION).then((x) => x.put('./index.html', c)); return r; }).catch(() => caches.match('./index.html')));
    return;
  }
  // audio: serve ranges from the cached whole file
  if (/\.(mp3|m4a|ogg|wav)$/.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      let full = await cache.match(url.pathname.replace(/^.*\/audio\//, './audio/')) || await cache.match(req.url);
      if (!full) {
        const r = await fetch(req.url);
        if (r.ok && r.status === 200) { await cache.put(req.url, r.clone()); full = r; } else return r;
      }
      return rangeResponse(req, full.clone());
    })());
    return;
  }
  // everything else: cache first, then network (and remember it)
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && r.status === 200) { const c = r.clone(); caches.open(VERSION).then((x) => x.put(req, c)); }
    return r;
  })));
});
