// Keeps a copy of the whole game, so the installed app starts without internet or the local server.
// The network always goes first, so an update shows the next time the game is opened online.
// When you add a file to the game, add it here too: tools/check-app.js finds any that are missing.
const CACHE = 'wheeldrive-v1', FILES = ['./',
  'cities/alboraya.json',
  'cities/borriana.json',
  'cities/castellon.json',
  'cities/motorway.json',
  'cities/pobla.json',
  'cities/pucol.json',
  'cities/sagunto.json',
  'cities/valencia.json',
  'cities/vallduixo.json',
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
  'js/basics.js',
  'js/tutorial.js', 'js/checks.js', 'js/diagram.js', 'js/dash.js',
  'js/tips.js',
  'js/cruise.js',
  'js/free.js',
  'js/gps.js',
  'js/hazards.js',
  'js/input.js',
  'js/looks.js',
  'js/lorry.js',
  'js/main.js',
  'js/motorway.js',
  'js/motorwayview.js',
  'js/people.js',
  'js/destinations.js', 'js/drivers.js',
  'js/places.js',
  'js/refuge.js',
  'js/physics.js',
  'js/riders.js', 'js/roadshape.js', 'js/bus.js',
  'js/setup.js',
  'js/specs.js',
  'js/town.js',
  'js/townview.js',
  'js/traffic.js',
  'js/voice.js', 'js/walkers.js',
  'js/weather.js',
  'js/world.js', 'js/yard.js', 'js/yardview.js',
  'manifest.webmanifest',
  'style.css',
  'vendor/three.core.js',
  'vendor/three.module.js',
];

// A download that brings nothing for 6 seconds has stalled: drop it and ask again. The same code is in index.html, for the first visit.
async function whole(url, tries = 5) {
  for (let n = 1; ; n++) {
    const stop = new AbortController(); let timer; const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), 6000); };
    try {
      alive(); const r = await fetch(url, { signal: stop.signal, cache: n > 1 ? 'reload' : 'no-cache', credentials: 'same-origin' }), parts = [], from = r.body?.getReader(); if (!r.ok) throw Object.assign(new Error(`${url}: ${r.status}`), { answer: r.status });
      for (let p; from && !(p = await from.read()).done;) { alive(); parts.push(p.value); }
      return new Response(new Blob(parts), { status: r.status, headers: r.headers });
    } catch (e) { stop.abort(); if (n >= tries || e.answer) throw e; await nap(200 * n); } finally { clearTimeout(timer); }
  }
}
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => { // all of them or none
    const got = [], todo = [...FILES], more = async () => { for (let f; (f = todo.shift());) got.push([f, await whole(f)]); };
    await Promise.all(Array.from({ length: 6 }, more)); const c = await caches.open(CACHE); await Promise.all(got.map(([f, r]) => c.put(f, r))); await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('wheeldrive-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// A page must never get some files from the network and others from an older copy: they would not fit together.
// So a page that starts from the copy stays on it, and a page from the network tries again before giving up on a file.
let offline = 0; const fresh = new Set(), coming = new Map(); // files this page load has already fetched: index.html asks for each one before the browser does
// Asking again for a file that is still on its way joins that download instead of starting a second one.
const join = (url, tries) => { if (!coming.has(url)) coming.set(url, whole(url, tries).finally(() => coming.delete(url))); return coming.get(url).then((r) => r.clone()); };
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), page = r.mode === 'navigate', url = r.url.split('?')[0]; if (page) fresh.clear();
    if (fresh.has(url)) { const kept = await c.match(url); if (kept) return kept; }
    if (!page && Date.now() < offline) { const kept = await c.match(r.url, { ignoreSearch: true }); if (kept) return kept; }
    try {
      const got = await join(r.url, page ? 2 : 5); if (page) offline = 0;
      if (!url.includes('/tools/')) { try { await c.put(url, got.clone()); if (!page) fresh.add(url); } catch { /* no room for a copy: play on */ } } return got;
    } catch (err) { if (err.answer) return new Response('', { status: err.answer }); if (page) offline = Date.now() + 20000; const kept = await c.match(r.url, { ignoreSearch: true }); if (kept) return kept; throw err; }
  })());
});
