// The report: "Try this again" must bring back the same turn from the same street, and going back must
// show the first report. Also the seat, text size, automatic graphics and where free drive starts.
//   await import('/tools/check-report.js'); checkRetry(1); await checkComfort()
await import('/tools/check-test.js');
const W = window.wheeldrive, X = W.exam, $ = (i) => document.getElementById(i);
// Drives a practice test, noting a mistake every few seconds wherever the car is, then tries each place again.
window.checkRetry = (part = 0, parts = 3, secs = 200) => {
  testBot(1, { mode: 'practice' }); const note = [];
  for (let t = 0; t < secs && W.mode === 'drive'; t += 4) {
    testBot(4, { keep: true }); if (X.phase !== 'drive') continue;
    const before = X.faults.length; X.cool = {}; X.fault(X.w.edge ? 'speedL' : 'giveWay', 0); const f = X.faults[before]; if (f) note.push(f);
  }
  const first = X.faults.length; if (W.mode === 'drive') X.finish('quit');
  const o = { planted: note.length, withRetry: note.filter((f) => f.spot).length, buttons: document.querySelectorAll('#rList button').length, first, map: !$('rMap').hidden, title: $('rTitle').textContent, tried: 0, clean: 0, wrongTurn: 0, bad: [] };
  const seen = new Set(), list = note.filter((f) => { const s = f.spot, k = s && s.edge.id + s.sense + s.out; return s && !seen.has(k) && seen.add(k); });
  o.places = list.length; const t0 = performance.now();
  for (let i = part; i < list.length && performance.now() - t0 < 32000; i += parts) {
    const s = list[i].spot; sim.rest(); W.startTest(s); sim.tick(); window.bot = new checkKit.Bot();
    const w = W.town.where(W.car.x, W.car.z, W.car.psi); let r, turn = null, n = 0; o.tried++;
    if (w.edge !== s.edge || w.sense !== s.sense) o.bad.push(['wrong street', s.edge.id]);
    while (W.mode === 'drive' && n++ < 200) { r = testBot(1, { keep: true }); if (!turn && X.plan) turn = [X.plan.node === s.node, X.plan.outDir]; }
    if (s.out != null && (!turn?.[0] || turn[1] !== s.out)) o.wrongTurn++;
    if (X.lesson.ok) o.clean++; else o.bad.push([s.edge.id + s.sense, s.out, W.mode, X.faults.map((f) => f.id).join()]);
  }
  o.endTitle = $('rTitle').textContent; $('rBack').click(); o.backShows = document.querySelectorAll('#rList article').length === first && $('rBack').hidden; $('rDone').click(); return o;
};
// Pausing, opening Settings or Wheel setup and resuming must not move the picture at all, in any camera.
window.checkStill = async () => {
  const S = W.input.settings, out = {}, C = W.world.camera, b = W.input.profile.buttons.pause, press = () => { sim.fake.buttons[b] = { pressed: true, value: 1 }; sim.tick(1); sim.fake.buttons[b] = { pressed: false, value: 0 }; };
  const see = () => { C.updateMatrixWorld(true); return [...C.matrixWorld.elements, ...C.projectionMatrix.elements]; }, gap = (a, c) => Math.max(...a.map((v, i) => Math.abs(v - c[i])));
  S.city = 'town'; S.traffic = '0'; S.dest = 'none';
  for (const m of [0, 1, 2, 3, 5]) {
    $('bHome').click(); await W.startFree(true); W.world.mode = m; sim.rest(); sim.fake.axes[2] = -0.2; sim.tick(150); sim.fake.axes[0] = -0.12; sim.tick(25);
    const v = W.car.speed, a = see(); let worst = 0; const look = (n = 20) => { sim.tick(n); worst = Math.max(worst, gap(a, see())); };
    press(); if (W.mode !== 'menu') { out[m] = 'did not pause'; continue; } look(); sim.fake.axes[0] = 0.4; look(); // turning the wheel while paused
    $('bOpts2').click(); look(); $('oDone').click(); look(); $('bSetup2').click(); look(); $('sDone').click(); look(); $('bDrive').click(); look(60); // and the countdown
    out[m] = v > 2 && worst < 1e-6 ? 'ok' : `moved ${worst.toFixed(4)} at ${v.toFixed(1)} m/s`;
  }
  sim.rest(); $('bHome').click(); return out;
};
window.checkComfort = async () => {
  const S = W.input.settings, r = {}, ok = (n, v) => { r[n] = v ? 'ok' : 'FAILED'; }, set = (id, v, e = 'change') => { $(id).value = v; $(id).dispatchEvent(new Event(e)); };
  S.city = 'town'; S.dest = 'none'; S.spots = {}; set('fStart', 'last'); $('bHome').click(); $('bFree').click(); ok('no choice of start before the first drive', $('fStartRow').hidden);
  await W.startFree(); sim.rest(); const T = W.town, e = T.edges.find((q) => q.id === 'B1C1'), p = T.point(e, 1, 50, T.laneLat(e, 0)), a = { ...W.free.safe }; Object.assign(W.car, { x: p.x, z: p.z, psi: p.psi }); W.free.safe = { x: p.x, z: p.z, psi: p.psi };
  $('bHome').click(); $('bFree').click(); ok('offers to carry on', !$('fStartRow').hidden); await W.startFree(); const near = (q) => Math.hypot(W.car.x - q.x, W.car.z - q.z) < 1; ok('carries on where it stopped', near(p));
  $('bRestart').click(); ok('restart goes to the usual place', near(a)); W.free.safe = { ...p }; $('bHome').click(); $('bFree').click(); set('fStart', 'usual'); await W.startFree(); ok('the usual place can be chosen', near(a));
  S.spots.town = { x: 9999, z: 9999, psi: 0 }; set('fStart', 'last'); await W.startFree(); ok('a place off the map is ignored', near(a)); S.spots.town = { x: 'a' }; await W.startFree(); ok('a damaged place is ignored', near(a));
  $('oSeat0').click(); W.world.mode = 1; sim.tick(120); const cam = () => W.world.camera, y = cam().position.y, f = cam().fov; W.input.pressed.add('pause'); sim.fake.buttons[W.input.profile.buttons.pause] = { pressed: true, value: 1 }; sim.tick(2); sim.fake.buttons[W.input.profile.buttons.pause] = { pressed: false, value: 0 }; sim.tick(2); ok('paused', W.mode === 'menu');
  const y0 = cam().position.y, f0 = cam().fov; sim.tick(60); ok('the camera stays still in the menu', cam().position.y === y0 && cam().fov === f0);
  set('oSeatH', 0.05, 'input'); set('oView', 75, 'input'); sim.tick(1); ok('the seat moves at once while paused', Math.abs(cam().position.y - y - 0.05) < 0.02 && Math.abs(cam().fov - f - 11) < 1.5); $('oSeat0').click(); sim.tick(1); ok('the seat resets', Math.abs(cam().fov - f) < 1 && +$('oView').value === 64);
  set('oText', 'large'); ok('large text', document.body.classList.contains('bigtext')); const fits = {}; for (const m of ['home', 'test', 'ride', 'settings', 'setup', 'report', 'menu']) { const p = $(m), h = p.hidden; p.hidden = false; const b = p.getBoundingClientRect(); fits[m] = b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1; p.hidden = h; } ok('large text fits: ' + Object.keys(fits).filter((k) => !fits[k]).join(), Object.values(fits).every(Boolean)); set('oText', 'normal');
  set('oGfx', 'auto'); set('fStart', 'usual'); await W.startFree(); sim.tick(5); const run = (ms, secs) => { for (let t = 0; t < secs; t += ms / 1000) W.pace(ms / 1000); };
  run(17, 20); ok('smooth: graphics stay high', W.world.high); run(40, 3); run(17, 5); ok('a short stutter changes nothing', W.world.high); run(1000, 20); ok('a tab in the background changes nothing', W.world.high); run(40, 12); ok('a long stutter turns them down', !W.world.high && S.gfx === 'auto');
  set('oGfx', 'high'); run(40, 12); ok('High stays high', W.world.high); set('oGfx', 'auto');
  set('fStart', 'usual'); S.spots = {}; $('bHome').click(); return r;
};
