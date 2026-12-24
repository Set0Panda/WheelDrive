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
  'js/engine.js',
  'js/exam.js',
  'js/ffb.js',
  'js/free.js',
  'js/gps.js',
  'js/hazards.js',
  'js/input.js',
  'js/looks.js',
  'js/main.js',
  'js/people.js',
  'js/physics.js',
  'js/riders.js', 'js/bus.js',
  'js/setup.js',
  'js/specs.js',
  'js/town.js',
  'js/townview.js',
  'js/traffic.js',
  'js/voice.js', 'js/walkers.js',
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
// A page must never get some files from the network and others from an older copy: they would not fit together.
// So a page that starts from the copy stays on it, and a page from the network tries again before giving up on a file.
let offline = 0; const nap = (ms) => new Promise((r) => setTimeout(r, ms));
async function online(r) {
  for (const ms of r.mode === 'navigate' ? [0] : [200, 600, 1500, 0]) {
    try { return await fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }); } catch (e) { if (!ms) throw e; await nap(ms); }
  }
}
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), page = r.mode === 'navigate';
    if (!page && Date.now() < offline) { const kept = await c.match(r.url, { ignoreSearch: true }); if (kept) return kept; }
    try {
      const got = await online(r); if (page) offline = 0;
      if (got.ok && !r.url.includes('/tools/')) e.waitUntil(c.put(r.url, got.clone())); return got;
    } catch (err) { if (page) offline = Date.now() + 20000; const kept = await c.match(r.url, { ignoreSearch: true }); if (kept) return kept; throw err; }
  })());
});
