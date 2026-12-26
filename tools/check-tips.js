// Free drive's tips, the long lists on the wheel, and changing cars while paused.
// await import('/tools/check-tips.js'); JSON.stringify([await checkTips(), await checkPick(), await checkAgain()])
await import('/tools/check-camera.js');
const W = window.wheeldrive, $ = (i) => document.getElementById(i), S = W.input.settings;
const put = (p, v) => { Object.assign(W.car, { x: p.x, z: p.z, psi: p.psi, vx: v, vy: 0, r: 0 }); };
// Slides the car along a street at a steady speed and collects the tips.
const slide = (e, sense, from, to, v, opt = {}) => {
  const T = W.town, F = W.free, tips = [], dt = 1 / 60; W.hold; let s = from; F.watch.reset(); W.exam.ind = opt.ind || 0;
  const real = W.car.speed; let hold = opt.wait || 0;
  while (s < to) { const go = hold > 0 && s >= opt.at ? (hold -= dt, 0) : v; s += go * dt; const p = T.point(e, sense, s, opt.lat ?? T.laneLat(e, 0)); put({ ...p, psi: p.psi + (opt.back ? Math.PI : 0) }, go); W.traffic.time += dt; const w = T.where(W.car.x, W.car.z, W.car.psi, e), k = F.watch.update(dt, W.car, w); if (k) tips.push(k); }
  return tips.join(',');
};
window.checkTips = async () => {
  const out = {}, ok = (n, got, want) => { out[n] = got === want ? 'ok' : `FAILED wanted "${want}", got "${got}"`; };
  for (const id of ['town', 'valencia', 'castellon', 'sagunto']) {
    await openPlace(id); const T = W.town, small = id === 'town'; W.traffic.risk = 0; W.traffic.hz.reset(); W.traffic.people.list = [];
    const all = T.edges.filter((e) => e.len > 60 && !e.ring), line = (e, s, kind) => { const F = W.free.watch, q = small ? T.dest(e, s) : e.stops[s].filter((o) => o.kind === kind).at(-1); if (!q) return 0; if (small) return (kind === 3 ? q.type === 'lights' : q.type === 'stop' && q.minor.includes(T.dir(e, s))) ? e.len - q.S[e.axis] : 0; return q.s; };
    const find = (kind) => { for (const e of all) for (const s of e.oneway ? [e.oneway] : [1, -1]) { const at = line(e, s, kind); if (at > 42 && e.len - at < 30) return [e, s, at]; } return null; };
    const stop = find(1), lit = find(3); out[id] = `STOP ${stop ? 'yes' : 'none on a long enough street'}, lights ${lit ? 'yes' : 'none'}`;
    if (stop) { const [e, s, at] = stop; ok(`${id}: through a STOP`, slide(e, s, at - 40, at - 1, 6), 'stop'); W.free.watch.last = {}; ok(`${id}: a full stop`, slide(e, s, at - 40, at - 1, 6, { at: at - 3.5, wait: 1 }), ''); }
    if (lit) { const [e, s, at] = lit, q = small ? null : e.stops[s].filter((o) => o.kind === 3).at(-1), T0 = () => (small ? T.signal(T.dest(e, s), T.dir(e, s), W.traffic.time) : T.light(q, W.traffic.time));
      const until = (c) => { let n = 0; while (T0() !== c && n++ < 9999) W.traffic.time += 0.1; W.traffic.time += 0.5; }; W.traffic.player = { ...W.traffic.player };
      until('g'); until('r'); W.traffic.time += 1; ok(`${id}: through red`, slide(e, s, at - 8, at + (small ? 2 : 1.5), 6), 'red'); W.free.watch.last = {}; until('r'); until('g'); ok(`${id}: through green`, slide(e, s, at - 8, at + (small ? 2 : 1.5), 6), ''); }
    { const e = all.find((q) => q.oneway && q.len > 70); if (e) ok(`${id}: against a one-way street`, slide(e, e.oneway > 0 ? -1 : 1, 15, 45, 6, { lat: 0 }).split(',').includes('oneway') + '', 'true'); }
    { const e = all.find((q) => !q.oneway && q.len > 90 && !W.traffic.hz.vans.some((V) => V.e === q)); W.free.watch.last = {}; ok(`${id}: on the wrong side`, slide(e, 1, 16, 50, 7, { lat: -2 }), 'side'); W.free.watch.last = {}; ok(`${id}: in the lane`, slide(e, 1, 16, 50, 7), ''); }
  }
  // Somebody on the crossing, and a car too close in front.
  { await openPlace('town'); const T = W.town, TR = W.traffic, e = T.edges.find((q) => q.len > 90 && !q.oneway), F = W.free.watch, p = T.point(e, 1, 45, T.laneLat(e, 0)), man = { on: true, zebra: {}, x: p.x, z: p.z }; const with_ = (k, get, fn) => { Object.defineProperty(TR, k, { get, configurable: true }); const r = fn(); delete TR[k]; return r; };
    F.last = {}; ok('somebody on the crossing', with_('peds', () => [man], () => slide(e, 1, 20, 55, 6)), 'ped'); F.last = {}; man.on = false; ok('somebody waiting beside it', with_('peds', () => [man], () => slide(e, 1, 20, 55, 6)), '');
    const lead = (g) => () => [{ w: { edge: e, sense: 1, lane: 0, s: T.where(W.car.x, W.car.z, W.car.psi, e).s + 4.4 + g }, x: 0, z: 0 }]; F.last = {}; ok('too close', with_('movers', lead(4), () => slide(e, 1, 16, 70, 9)), 'close'); F.last = {}; ok('two seconds behind', with_('movers', lead(18), () => slide(e, 1, 16, 70, 9)), ''); }
  // The town's junctions: turning with and without an indicator.
  await openPlace('town'); const T = W.town, F = W.free.watch, turn = (ind) => { F.reset(); const e = T.edges.find((q) => { const n = T.dest(q, 1); return n.type !== 'round' && n.type !== 'bend' && n.arms[T.dir(q, 1)] && n.arms[(T.dir(q, 1) + 1) % 4]; }), n = T.dest(e, 1), d = T.dir(e, 1), b = n.arms[(d + 1) % 4]; F.sig[1] = ind ? W.traffic.time : -99; return F.turned({ edge: e, sense: 1, dest: n, dir: d, town: true }, { edge: b, dir: (d + 1) % 4 }); };
  ok('a right turn needs the right indicator', turn(false), 1); return out;
};
window.checkAgain = async () => {
  const out = {}, ok = (n, v, x) => { out[n] = v ? 'ok' : `FAILED ${x ?? ''}`; }, c = W.car, F = () => W.free; S.recent = {};
  await openPlace('valencia'); W.traffic.setCount(0); sim.press(9); ok('nothing to repeat at first', $('bAgain').hidden); $('bDrive').click(); sim.tick(3);
  const T = W.town, e = T.edges.find((q) => q.len > 220 && !q.ring && q.pts.length < 6), run = (from, to) => { for (let s = from; s < to; s += 0.15) { const p = T.point(e, 1, s, T.laneLat(e, 0)); put(p, 9); F().update(1 / 60, { steer: 0 }); } };
  F().trail = []; F().w = null; run(20, 170); F().goBack('red light'); const at = [c.x, c.z]; put(T.point(e, 1, 170, T.laneLat(e, 0)), 0); sim.press(9); ok('offered in the pause menu', !$('bAgain').hidden && /red light/.test($('bAgain').textContent)); $('bAgain').click(); sim.tick(3);
  const d = Math.hypot(c.x - at[0], c.z - at[1]); ok('about 60 m back, in P, facing the same way', W.mode === 'drive' && W.hold && d > 55 && d < 80 && Math.abs(c.psi - T.point(e, 1, 100, 0).psi) < 0.4, [W.mode, W.hold, d]); sim.press(9); ok('once', $('bAgain').hidden);
  const n = $('mDest').options.length, id = [...$('mDest').options].at(-1).value, id2 = [...$('mDest').options].at(-3).value; for (const k of [id, id2]) { $('mDest').value = k; $('mDest').dispatchEvent(new Event('change')); }
  $('bDrive').click(); for (let i = 0; i < 1500; i++) { put(T.point(e, 1, 60, T.laneLat(e, 0)), 9); sim.tick(1); } W.free.slip = 'red light'; W.free.tip = 'x'; sim.tick(1); sim.press(9); $('bHome').click(); if (W.mode !== 'home') $('bHome').click(); ok('the home screen offers the lesson', !$('bWork').hidden && /lights/i.test($('bWork').textContent), $('bWork').textContent); $('bFree').click(); $('fCity').value = 'valencia'; $('fCity').dispatchEvent(new Event('change'));
  const g = $('fDest').querySelector('optgroup'); ok('recent places first', g.label === 'Recent' && [...g.children].map((o) => o.value).join() === `${id2},${id}`, g.label); ok('none twice, none lost', new Set([...$('fDest').options].map((o) => o.value)).size === n && $('fDest').options.length === n, $('fDest').options.length); $('fBack').click(); $('bWork').click(); sim.tick(3); ok('the lesson starts', W.game === 'test' && W.exam.lesson?.id === 'lights'); $('bHome').click(); return out;
};
window.checkPick = async () => {
  const out = {}, ok = (n, v, x) => { out[n] = v ? 'ok' : `FAILED ${x ?? ''}`; }; if (W.mode !== 'home') $('bHome').click(); sim.rest(); sim.tick(3); $('bFree').click(); $('fCity').value = 'valencia'; $('fCity').dispatchEvent(new Event('change')); $('fDest').value = 'none'; $('fDest').focus(); sim.press(0);
  const names = () => [...$('pickBody').querySelectorAll('button')]; ok('Cross opens the list', !$('pick').hidden && names().length === $('fDest').options.length, names().length); ok('grouped', $('pickBody').querySelectorAll('h2').length > 1); ok('starts at the current one', document.activeElement.className === 'now');
  sim.press(21); sim.press(21); ok('the dial moves', names().indexOf(document.activeElement) === 2); sim.press(6); ok('R2 jumps', names().indexOf(document.activeElement) === 8, names().indexOf(document.activeElement)); const want = document.activeElement.textContent; sim.press(23); ok('the dial chooses', $('pick').hidden && $('fDest').selectedOptions[0].textContent === want && S.dest === $('fDest').value, S.dest); ok('back where you were', document.activeElement.id === 'fDest' && W.mode === 'ride');
  sim.press(0); sim.press(21); sim.press(2); ok('Circle changes nothing', $('pick').hidden && W.mode === 'ride' && $('fDest').selectedOptions[0].textContent === want); const v = $('fDest').selectedIndex; $('fTime').focus(); sim.press(0); ok('four or more open it', !$('pick').hidden); sim.press(2);
  $('fBack').click(); await openPlace('town'); sim.tick(30); const c = W.car, at = [c.x, c.z], cam = () => W.world.camera.position.toArray().concat(W.world.camera.quaternion.toArray()).map((q) => q.toFixed(4)).join(); W.world.render(); sim.press(9); const still = cam(), old = S.car, other = old === 'ev' ? 'petrol' : [...$('mCar').options].map((o) => o.value).find((k) => k !== old);
  $('mCar').value = other; $('mCar').dispatchEvent(new Event('change')); sim.tick(30); ok('the view stays still while paused', cam() === still); $('bDrive').click(); sim.tick(3); ok('another car, same place, in P', S.car === other && c.spec !== undefined && W.hold && Math.hypot(c.x - at[0], c.z - at[1]) < 0.5, [S.car, W.hold, c.x - at[0]]); ok('and it says so', /in P/.test($('msg').textContent), $('msg').textContent);
  sim.press(9); $('mCar').value = old; $('mCar').dispatchEvent(new Event('change')); $('bHome').click(); if (W.mode !== 'home') $('bHome').click(); ok('home with the right car', W.mode === 'home' && S.car === old && $('fCar').value === old); return out;
};
