// The spoken languages, unfinished tests that are kept, and how often the street surprises you.
//   await import('/tools/check-review.js'); await checkReview(); rates('town', 1, 25)   (on localhost only)
await import('/tools/check-towns.js');
window.checkReview = async () => {
  const W = wheeldrive, S = W.input.settings, $ = (i) => document.getElementById(i), out = {}, ok = (n, c, x) => { out[n] = c ? 'ok' : `FAILED ${x ?? ''}`; }, V = await import('/js/voice.js');
  const said = [], real = speechSynthesis.speak; Object.defineProperty(speechSynthesis, 'speak', { configurable: true, value: (u) => said.push([u.lang.slice(0, 2), u.text]) });
  const langs = (which) => { said.length = 0; V.speak(which, 'Siga recto.', 'Straight on.', 0.5); return said.map((q) => q[0]).join(); };
  ok('Spanish', langs('es') === 'es', langs('es')); ok('English', langs('en') === 'en', langs('en')); ok('both, Spanish first', langs('both') === 'es,en', langs('both')); ok('off', langs('') === '', langs(''));
  const mem = {}, get = Storage.prototype.getItem, set = Storage.prototype.setItem, del = Storage.prototype.removeItem; Storage.prototype.getItem = (k) => mem[k] ?? null; Storage.prototype.setItem = (k, v) => { mem[k] = v; }; Storage.prototype.removeItem = (k) => { delete mem[k]; };
  await openPlace('town'); W.goHome?.(); $('bHome').click(); const rows = () => $('tRows').children.length; localStorage.removeItem('wheeldrive.tests.v1'); const kept = () => JSON.parse(localStorage.getItem('wheeldrive.tests.v1') || '[]');
  const start = (mode) => { S.test.mode = mode; $('bTest').click(); $('tGo').click(); sim.tick(20); };
  start('practice'); W.exam.time = 20; $('bHome').click(); $('bHome').click(); ok('20 seconds are not kept', kept().length === 0, JSON.stringify(kept()));
  start('practice'); W.exam.time = 200; $('bHome').click(); $('bHome').click(); ok('an unfinished test is kept', kept().length === 1, JSON.stringify(kept()));
  $('bTest').click(); ok('and listed', rows() === 1, rows()); $('bHome').click();
  start('park'); W.exam.time = 200; $('bHome').click(); $('bHome').click(); ok('a lesson is not', kept().length === 1, JSON.stringify(kept()));
  localStorage.removeItem('wheeldrive.tests.v1'); Object.defineProperty(speechSynthesis, 'speak', { configurable: true, value: real }); Object.assign(Storage.prototype, { getItem: get, setItem: set, removeItem: del }); return out;
};
// A car that simply follows the lanes at the limit: how many surprises start in so many minutes?
window.rates = async (id, risk, mins, budget = 38000) => {
  await openPlace(id); const W = wheeldrive, TR = W.traffic, H = TR.hz, n = { minutes: 0, startOut: 0, sitDoor: 0, playKid: 0, ranOut: 0, passedOrFollowed: 0 }, t0 = performance.now();
  TR.risk = risk; TR.count = 15; TR.reset(W.car); for (const k of ['startOut', 'sitDoor', 'playKid']) { const f = H[k]; H[k] = function (P) { const r = f.call(this, P); if (r) n[k]++; return r; }; } const run = H.runOut; H.runOut = function (q) { n.ranOut++; return run.call(this, q); };
  const c = TR.cars.find((q) => !q.bus), keep = TR.player; const P = { x: c.x, z: c.z, psi: c.psi, speed: c.v, vx: c.v, v: c.v, w: c.w }, AWAY = { x: 9e4, z: 9e4, psi: 0, speed: 0, vx: 0, v: 0, w: {} }; n.km = 0; TR.player = P; TR.cars = TR.cars.filter((q) => q !== c); let f = 0;
  while (f < mins * 1800 && performance.now() - t0 < budget) { TR.player = AWAY; TR.drive(c, 1 / 30); TR.player = P; P.x = c.x; P.z = c.z; P.psi = c.psi; P.speed = P.vx = P.v = c.v; P.w = W.town.where(c.x, c.z, c.psi); TR.update(1 / 30); n.km += c.v / 30000; for (const q of H.log.splice(0)) if (q.type === 'rider') n.passedOrFollowed++; f++; }
  for (const k of ['startOut', 'sitDoor', 'playKid', 'runOut']) delete H[k]; TR.player = keep; n.minutes = +(f / 1800).toFixed(1); return n;
};
