// Keeps a copy of the whole game, so the installed app starts without internet or the local server.
// The network always goes first, so an update shows the next time the game is opened online.
// When you add a file to the game, add it here too: tools/check-app.js finds any that are missing.
const CACHE = 'wheeldrive-v1', FILES = ['./',
  'cities/castellon.json',
  'cities/valencia.json',
  'icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'index.html',
  'js/audio.js',
  'js/city.js',
  'js/cityview.js',
  'js/crash.js',
  'js/damage.js',
  'js/exam.js',
  'js/ffb.js',
  'js/free.js',
  'js/gps.js',
  'js/input.js',
  'js/looks.js',
  'js/main.js',
  'js/physics.js',
  'js/setup.js',
  'js/specs.js',
  'js/town.js',
  'js/townview.js',
  'js/traffic.js',
  'js/voice.js',
  'js/weather.js',
  'js/world.js',
  'manifest.webmanifest',
  'style.css',
  'vendor/three.core.js',
  'vendor/three.module.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('wheeldrive-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const got = await fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' });
      if (got.ok && !r.url.includes('/tools/')) e.waitUntil(c.put(r.url, got.clone())); return got;
    } catch (err) { const kept = await c.match(r.url, { ignoreSearch: true }); if (kept) return kept; throw err; }
  })());
});
