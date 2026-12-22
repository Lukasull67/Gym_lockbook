// Offline support: cache the app shell, serve cached files first and
// refresh them in the background so updates arrive on the next launch.

const CACHE = 'gym-logbook-v10';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/core.js', './js/db.js', './js/store.js', './js/data.js', './js/cloud.js',
  './js/analytics.js', './js/recommend.js', './js/ui.js', './js/util.js',
  './js/views/workout.js', './js/views/progress.js', './js/views/settings.js', './js/views/plan.js',
  './js/views/muscles.js', './js/views/demo.js', './js/body3d.js', './js/figure.js', './js/iron.js', './js/plates.js',
  './js/training.js', './js/deload.js', './js/views/deload.js', './js/views/recap.js', './js/views/bodyweight.js',
  './js/3d/stage.js', './js/3d/skeleton.js', './js/3d/moves.js', './js/3d/gear.js', './models/body.bin',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // `reload` bypasses the HTTP cache so a new version never installs stale files
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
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
  if (new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    })
  );
});
