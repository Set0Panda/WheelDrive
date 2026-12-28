// A robot does every exercise of the practice yard through the real controls, following its plan.
//   await import('/tools/check-yard.js'); await checkYard()
await import('./simulate.js');
const Y = await import('/js/yard.js'), W = wheeldrive, f = sim.fake, $ = (id) => document.getElementById(id), S = W.input.settings, RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pedals = (g, b) => { f.axes[2] = 1 - 2 * g; f.axes[5] = 1 - 2 * b; };
const gear = (back) => { pedals(0, 1); for (let i = 0; i < 200 && W.car.speed > 0.05; i++) sim.tick(); if (W.hold) { sim.press(back ? 5 : 4); } else if (back !== W.car.gear < 0) { if (back) { f.buttons[5] = { pressed: true, value: 1 }; sim.tick(60); f.buttons[5] = { pressed: false, value: 0 }; sim.tick(3); } else sim.press(4); } sim.tick(3); return (W.car.gear < 0) === back && !W.hold; };
// off: how many metres to the side of the plan the robot drives, to see mistakes being noticed.
window.drive = (id, { off = 0 } = {}) => {
  S.gearbox = 'auto'; S.paddles = 'stalks'; sim.autoP = false; sim.rest(); W.startDrill(id); sim.tick(3); const d = W.basics.drill, c = W.car, legs = Y.route(d), axle = (p) => [p[0] - 1.36 * Math.sin((p[2] || 0) * RAD), p[1] - 1.36 * Math.cos((p[2] || 0) * RAD)]; let ok = true, axis = 0, worst = 0; const said = []; const hear = () => { const t = $('xEn').textContent; if (t !== said.at(-1)) said.push(t); };
  for (const { back, pts } of legs) {
    if (!gear(back)) { ok = false; break; } const L = d.weave ? pts.map(([r, z]) => [r + off, z - 1.36]) : pts.map(axle).map(([r, z]) => [r + off, z]); let at = 0;
    for (let i = 0; i < 60 * 90 && W.mode === 'drive' && W.basics?.drill === d && !W.basics.over && !W.basics.lost; i++) {
      const [r, z, h] = Y.local(d, c), a = h * RAD, x = r - 1.36 * Math.sin(a), y = z - 1.36 * Math.cos(a); while (at < L.length - 1 && Math.hypot(L[at + 1][0] - x, L[at + 1][1] - y) <= Math.hypot(L[at][0] - x, L[at][1] - y)) at++;
      let left = 0; for (let k = at; k < L.length - 1; k++) left += Math.hypot(L[k + 1][0] - L[k][0], L[k + 1][1] - L[k][1]); worst = Math.max(worst, Math.hypot(L[at][0] - x, L[at][1] - y)); if (left < 0.12) break;
      let k = at, run = 0; while (k < L.length - 1 && run < 0.9) { run += Math.hypot(L[k + 1][0] - L[k][0], L[k + 1][1] - L[k][1]); k++; } let gx = L[k][0] - x, gy = L[k][1] - y; if (run < 0.9 && k) { const e = L[k], q = L[Math.max(0, k - 3)], n = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1; gx += (e[0] - q[0]) / n * (0.9 - run); gy += (e[1] - q[1]) / n * (0.9 - run); }
      const side = gx * Math.cos(a) - gy * Math.sin(a), want = clamp(Math.atan(2 * 2.56 * side / (gx * gx + gy * gy)), -30 * RAD, 30 * RAD); // to the right positive, forwards and back alike
      axis = clamp(axis + clamp((want + c.steer) * 0.5, -0.05, 0.05), -1, 1); f.axes[0] = axis; const v = left < 1 ? 0.5 : 1; pedals(c.speed < v * 0.8 ? 0.08 : 0, c.speed > v ? 0.18 : 0); sim.tick(); hear();
    }
    pedals(0, 0.6); for (let i = 0; i < 40; i++) { sim.tick(); hear(); }
  }
  const b = W.basics; pedals(0, 1); for (let i = 0; i < 100 && b && !b.over && !b.lost; i++) sim.tick(); const out = { ok, stars: b?.done, lost: b?.lost, cones: b?.cones, kerbs: b?.kerbs, hits: b?.hits, turns: b?.turns, t: Math.round(b?.t), hint: b?.hint, said, off: +worst.toFixed(2), at: b && Y.local(b.drill, c).map((v) => +v.toFixed(2)), run: b };
  return out;
};
const lean = ({ run, ...o }) => o;
window.checkYard = async (cars = ['petrol'], only = null) => { const out = {}; for (const c of cars) { W.realms.town; $('mCar').value = c; for (const d of Y.DRILLS) { if (only && !only.includes(d.id)) continue; S.car = c; const r = drive(d.id); out[`${c} ${d.id}`] = r.stars === 3 ? `3 stars, ${r.turns} changes, ${r.t} s` : lean(r); for (let i = 0; i < 120 && W.mode === 'drive'; i++) sim.tick(); if (W.mode !== 'brief') out[`${c} ${d.id} page`] = W.mode; } } return out; };
window.lean = lean;
// Everything the step-by-step help says on a clean go.
window.leg = (id, back, n) => { W.startDrill(id); sim.tick(3); gear(back); pedals(0.08, 0); sim.tick(n); };
window.heard = (id) => drive(id).said;
// How close the suggested way comes to cars, cones and kerbs, in metres. Below 0.15 it is too tight to teach.
window.room = (d) => {
  const far = (p, o) => { const s = Math.sin(p.psi), c = Math.cos(p.psi); let best = 9; for (const [a, A, b, B] of [[p, [2.13, 0.9], o, [o.hl, o.hw]], [o, [o.hl, o.hw], p, [2.13, 0.9]]]) for (let i = -1; i <= 1; i += 0.25) for (const k of [-1, 1]) for (const [l, w] of [[A[0] * i, A[1] * k], [A[0] * k, A[1] * i]]) { const S = Math.sin(a.psi), C = Math.cos(a.psi), x = a.x + S * l + C * w - b.x, z = a.z + C * l - S * w - b.z, u = Math.abs(x * Math.sin(b.psi) + z * Math.cos(b.psi)) - B[0], v = Math.abs(x * Math.cos(b.psi) - z * Math.sin(b.psi)) - B[1]; best = Math.min(best, u < 0 && v < 0 ? Math.max(u, v) : Math.hypot(Math.max(u, 0), Math.max(v, 0))); } return best; };
  const things = [...(d.cars || []).map((c) => ({ ...Y.place(d, ...c), hl: 2.13, hw: 0.9 })), ...(d.cones || []).map((c) => ({ ...Y.place(d, ...c), hl: 0.17, hw: 0.17 }))]; let m = 9, at; for (const { pts } of Y.route(d)) pts.forEach((p, i) => { if (d.weave) { const q = pts[Math.max(0, i - 1)], n = pts[Math.min(pts.length - 1, i + 1)]; p = [p[0], p[1], Math.atan2(n[0] - q[0], n[1] - q[1]) / RAD]; } for (const o of things) { const v = far(Y.place(d, ...p), o); if (v < m) { m = v; at = p.map((x) => +x.toFixed(1)); } } }); return [+m.toFixed(2), at];
};
window.rooms = () => Object.fromEntries(Y.DRILLS.map((d) => [d.id, room(d)]));
window.search = () => { const d = Y.DRILLS.at(-1), out = []; for (const lane of [2.7, 2.9, 3.1]) for (const R of [5, 5.4, 5.8]) for (let a = 32; a <= 46; a += 2) { const s = Math.sin(a * RAD), c = Math.cos(a * RAD), L = (lane - 2 * R * (1 - c)) / s; if (L < 0) continue; const arc = R * a * RAD, fwd = 2 * R * s + L * c - 1.36 + 14.36; const m = room({ ...d, from: [-lane, -13, 0], steps: [[fwd, 0], [-arc, R], [-L, 0], [-arc, -R]] }); out.push([m[0], lane, R, a, +L.toFixed(2), +fwd.toFixed(2), m[1]]); } return out.sort((p, q) => q[0] - p[0]).slice(0, 6); };
// The menus, the instant retry, the stars that are kept, and leaving the yard again.
window.yardMenus = async () => {
  const out = {}, ok = (k, v, more = '') => { out[k] = v ? 'ok' : `FAILED ${more}`; }, act = () => document.activeElement, store = {}, get = localStorage.getItem.bind(localStorage); const list = () => [...$('yList').querySelectorAll('button')];
  sim.autoP = false; sim.rest(); sim.tick(30); sim.press(6); if (W.mode !== 'home') $('bHome').click(); $('bYard').focus(); sim.press(0); ok('opens with Cross', W.mode === 'yard'); ok('seven cards', list().length === 7); ok('starts on Start', act() === $('yGo'), act().id);
  list()[3].focus(); sim.press(0); ok('card opens', W.mode === 'brief' && $('cTitle').textContent === 'Drive into a parking bay'); sim.press(2); ok('Circle goes back to the card', W.mode === 'yard' && act() === list()[3], act().textContent);
  sim.press(0); ok('Drive is chosen', act() === $('cGo'), act().id); sim.press(0); ok('drives', W.mode === 'drive' && W.basics?.drill.id === 'bayin'); sim.tick(5); ok('plan and panel', !$('mapBox').hidden && $('xEs').textContent === 'Drive into a parking bay' && $('wStreet').textContent === 'Practice yard'); ok('no traffic', W.traffic.cars.length === 0, W.traffic.cars.length); ok('starts in P', W.hold);
  const at = () => Y.local(W.basics.drill, W.car).map((v) => +v.toFixed(1)).join(), start = at(); gear(false); pedals(0.3, 0); sim.tick(120); const moved = at(); W.car.x += 1; sim.key?.('KeyT'); if (at() === moved || !sim.key) { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', key: 't' })); sim.tick(2); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyT', key: 't' })); } sim.tick(3); ok('T starts again', at() === start && W.basics.t === 0, `${start} ${at()} t ${W.basics.t} v ${W.car.speed} hold ${W.hold}`);
  sim.press(9); ok('pause', W.mode === 'menu' && $('bSkip').textContent === 'Choose another exercise'); $('bRestart')?.click(); sim.tick(3); if (W.mode === 'drive') ok('restart', at() === start); if (W.mode !== 'menu') sim.press(9); $('bSkip').click(); ok('other exercise', W.mode === 'yard'); sim.press(2); ok('back to somewhere sensible', ['menu', 'home'].includes(W.mode), W.mode);
  // The step-by-step help: only once you are out of P, honest when you leave the plan, and it can be switched off.
  W.startDrill('back'); sim.tick(3); const goal = W.basics.drill.goal, says = () => $('xEn').textContent; ok('help waits in P', says() === goal, says()); gear(true); sim.tick(3); ok('help says reverse', /^Reverse slowly/.test(says()), says());
  gear(false); sim.tick(3); ok('help notices the wrong gear', /^Stop, then .* for R/.test(says()), says()); W.car.x += 4; sim.tick(3); ok('help notices you left the plan', /^You are off the plan/.test(says()), says()); W.car.x -= 4; sim.tick(3); ok('and that you are back', /^Stop, then/.test(says()), says());
  $('yCoach').value = ''; $('yCoach').dispatchEvent(new Event('change')); sim.tick(3); ok('help can be switched off', says() === goal && S.coach === false, says()); $('yCoach').value = '1'; $('yCoach').dispatchEvent(new Event('change'));
  // Into a parked car at speed: it says so and there is a way on.
  W.startDrill('bayin'); sim.tick(3); const p = Y.place(W.basics.drill, -2.8, -2, 0); Object.assign(W.car, { x: p.x, z: p.z, psi: p.psi }); gear(false); pedals(1, 0); sim.tick(260); pedals(0, 1); sim.tick(200); ok('hit counted', W.basics?.hits > 0 || W.basics?.t < 3, JSON.stringify([W.basics?.hits, W.mode]));
  W.startDrill('back'); sim.tick(5); ok('parked cars are back', W.town.parked.every((q) => !q.shoved)); gear(true); pedals(1, 0); sim.tick(700); ok('the fence holds', W.car.z > Y.YARD.z0 - 1 && W.car.z < Y.YARD.z1 + 1, W.car.z); pedals(0, 1); sim.tick(60);
  // The result page.
  const r = drive('bayin'); for (let i = 0; i < 150 && W.mode === 'drive'; i++) sim.tick(); ok('result page', W.mode === 'brief' && $('cStars').textContent === '★★★' && !$('cStars').hidden, `${W.mode} ${r.stars}`); ok('next exercise offered', $('cGo').textContent === 'Next exercise' && !$('cAgain').hidden); $('cAgain').click(); ok('try again', W.mode === 'drive' && W.basics.t === 0); sim.press(9); $('bHome').click(); ok('home', W.mode === 'home');
  $('bLearn').click(); $('lGo').click(); ok('tutorial card is clean', $('cStars').hidden && $('cAgain').hidden && $('cGo').textContent === 'Drive'); $('cBack').click(); $('lBack').click();
  // What you did last, the car, your way on the plan, the sensors and the way here from a test report.
  ok('home remembers the yard', $('gName').textContent === 'Carry on in the yard', $('gName').textContent); $('bGo').click(); ok('and goes back to it', W.mode === 'drive' && W.basics?.drill.id === 'bayin'); sim.press(9); $('bSkip').click();
  $('yCar').value = 'diesel'; $('yCar').dispatchEvent(new Event('change')); W.startDrill('back'); ok('another car', W.car.spec.name === 'Diesel SUV' && !W.swap); const m = drive('back', { off: 0.9 }); W.car.x = Y.place(W.basics.drill, 0, -12).x; pedals(0, 1); for (let i = 0; i < 400 && W.mode === 'drive'; i++) sim.tick();
  ok('your way is drawn', W.mode === 'brief' && $('cPic').innerHTML.includes('#6aa7ee') && $('cPic').innerHTML.includes('#ff5a42'), `${W.mode} ${m.cones}`); $('cBack').click(); $('yCar').value = 'petrol'; $('yCar').dispatchEvent(new Event('change')); $('yBack').click(); if (W.mode === 'menu') $('bHome').click(); ok('home in the chosen car', W.mode === 'home' && W.car.spec.name === 'Petrol hatchback', W.car.spec.name);
  W.startDrill('corner'); sim.tick(3); const q = Y.place(W.basics.drill, 0, -8.6); Object.assign(W.car, { x: q.x + 0, z: q.z, psi: q.psi }); W.car.z += 1.3; ok('sensors notice cones', W.crash.sensors(W.car, W.basics.standing).back < 1.5 && W.crash.sensors(W.car).back === 2.5, JSON.stringify(W.crash.sensors(W.car, W.basics.standing))); sim.press(9); $('bHome').click();
  W.startBasics(); sim.tick(5); ok('first lesson still works', !!W.basics.step); sim.press(9); $('bHome').click(); sim.rest(); return out;
};
