/* 블루시티 업무앱 PWA 서비스워커 — 셸 오프라인 캐시 */
const CACHE = 'bluecity-pwa-202612021912';
const BASE = self.registration.scope;
const ASSETS = ['./', './index.html', './app.js', './boot.js', './manifest.json',
                './data.enc.json', './icons/icon-192.png', './icons/icon-512.png',
                './icons/icon-180.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((p) => c.add(new Request(new URL(p, BASE).href, { cache: 'reload' })))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* 암호문은 항상 최신본 우선(온라인) — 오프라인일 때만 캐시 */
  if (url.pathname.endsWith('/data.enc.json')) {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          const cp = res.clone();
          caches.open(CACHE).then((c) => c.put(new URL('./data.enc.json', BASE).href, cp));
          return res;
        })
        .catch(() => caches.match(new URL('./data.enc.json', BASE).href))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const cp = res.clone();
            caches.open(CACHE).then((c) => c.put(req, cp)).catch(() => {});
          }
          return res;
        })
        .catch(() => (req.mode === 'navigate' ? caches.match(new URL('./index.html', BASE).href) : undefined));
    })
  );
});
