// Many kinds of wheel, each taken through guided setup and then driven; and random input.
// await import('/tools/check-devices.js'); checkDevices(); fuzz(1)
await import('/tools/simulate.js');
const W = window.wheeldrive, I = W.input, S = I.settings, f = sim.fake, $ = (i) => document.getElementById(i);
const btns = (n) => Array.from({ length: n }, () => ({ pressed: false, value: 0 }));
// turn: degrees stop to stop. steer/gas/brake: [device, axis, rest, full] or { b: button }. dev 1.. are extra USB devices.
const FLEET = {
  'Thrustmaster, pedals in the wheel': { id: 'Thrustmaster T300RS Racing wheel (Vendor: 044f Product: b66e)', axes: [0, 1, 1, 0, 0, 1, 0, 0, 0, 3.286], n: 13, turn: 1080, steer: [0, 0, 0, 1], gas: [0, 5, 1, -1], brake: [0, 1, 1, -1], press: [1, 0, 2, 3, 4, 5, 6, 7] },
  'cheap 270 degree wheel, both pedals on one axis': { id: 'USB Vibration Wheel (Vendor: 0079 Product: 1864)', axes: [0.02, 0, 0, 0], n: 12, turn: 270, steer: [0, 0, 0.02, 1], gas: [0, 1, 0, -1], brake: [0, 1, 0, 1], press: [5, 4, 6, 7, 0, 1, 9, 3] },
  'Fanatec base with USB pedals and shifter': { id: 'FANATEC CSL DD (Vendor: 0eb7 Product: 0020)', axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.286], n: 32, turn: 900, steer: [0, 0, 0, 1], gas: [1, 0, -1, 1], brake: [1, 1, -1, 0.35], press: [100 + 100, 100 + 101, 2, 3, 4, 5, 6, 7], more: [{ id: 'Heusinkveld Sim Pedals Sprint (Vendor: 30b7 Product: 1001)', axes: [-1, -1, -1], n: 0 }, { id: 'USB Sequential Shifter (Vendor: 16c0 Product: 27dd)', axes: [], n: 8 }] },
  '1440 degree wheel': { id: 'Direct Drive Base (Vendor: 1234 Product: 0001)', axes: [0, 1, 1], n: 24, turn: 1440, steer: [0, 0, 0, 1], gas: [0, 1, 1, -1], brake: [0, 2, 1, -1], press: [1, 0, 2, 3, 4, 5, 6, 7] },
  'Xbox-mode wheel': { id: 'Xbox 360 Controller (XInput STANDARD WHEEL)', mapping: 'standard', axes: [0, 0, 0, 0], n: 17, turn: 900, ready: true, steer: [0, 0, 0, 1], gas: { b: 7 }, brake: { b: 6 } },
  'inverted wheel with a load-cell brake': { id: 'SIMAGIC Alpha (Vendor: 0483 Product: 0522)', axes: [-0.03, 0.2, 1, -1], n: 20, turn: 540, steer: [0, 0, -0.03, -1], gas: [0, 2, 1, -1], brake: [0, 3, -1, -0.3], press: [10, 11, 12, 13, 0, 1, 2, 3] },
  'ordinary gamepad': { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', mapping: 'standard', axes: [0, 0, 0, 0], n: 17, turn: 90, ready: true, steer: [0, 0, 0, 1], gas: { b: 7 }, brake: { b: 6 } },
};
const only = ['shiftUp', 'shiftDown', 'indLeft', 'indRight', 'handbrake', 'reset', 'pause', 'camera'];
window.checkDevices = (names = Object.keys(FLEET)) => {
  const out = {}, g29 = { id: f.id, mapping: f.mapping, axes: f.axes, buttons: f.buttons };
  for (const name of names) {
    const d = FLEET[name], bad = []; const ok = (n, v, x) => { if (!v) bad.push(`${n} ${JSON.stringify(x) ?? ''}`); };
    if (W.mode === 'setup') W.setup.cancel(); for (const b of ['sDone', 'rDone', 'bHome']) if (W.mode !== 'home') $(b).click(); if (W.mode !== 'home') $('bHome').click();
    Object.assign(f, { id: d.id, mapping: d.mapping || '', axes: [...d.axes], buttons: btns(d.n) }); sim.more = (d.more || []).map((m, i) => ({ mapping: '', connected: true, index: i + 1, timestamp: 0, id: m.id, axes: [...m.axes], buttons: btns(m.n) }));
    const extra = [...sim.more], dev = (k) => (k ? extra[k - 1] : f), set = (c, v) => { if (c.b != null) f.buttons[c.b] = { pressed: v > 0.1, value: v }; else dev(c[0]).axes[c[1]] = c[2] + (c[3] - c[2]) * v; };
    const ramp = (c, a, b, n = 20) => { for (let q = 1; q <= n; q++) { set(c, a + (b - a) * q / n); sim.tick(); } }, press = (i) => { const l = dev(Math.floor(i / 100)).buttons, k = i % 100; l[k] = { pressed: true, value: 1 }; sim.tick(3); l[k] = { pressed: false, value: 0 }; sim.tick(3); };
    const left = (deg) => -deg / (d.turn / 2); // share of the axis for this many degrees to the left
    delete S.profiles[d.id]; I.chooseDevice(null); Object.assign(S, { gearbox: 'auto', citySteer: 'light', city: 'town', traffic: '0', creep: true }); sim.tick(3);
    ok('found', I.pad?.id === d.id, I.pad?.id); ok('ready at once', I.ready === !!d.ready);
    $('bSetup').click(); sim.tick(3);
    if (!d.ready) {
      ok('guided setup starts by itself', W.setup.job === 'centre', W.setup.job); $('gSkip').click(); sim.tick(30);
      ramp(d.steer, 0, left(80)); sim.tick(5); ramp(d.steer, left(80), left(93), 5); ok('asks for a quarter turn', W.setup.job === 'quarter', W.setup.job); press(d.press[0] % 100 < 4 && d.press[0] < 100 ? d.press[0] : 0); ramp(d.steer, left(93), 0); sim.tick(30);
      for (const c of [d.gas, d.brake]) { ramp(c, 0, 1); sim.tick(20); ramp(c, 1, 0); sim.tick(60); }
      for (const [k, i] of only.entries()) { ok(`asks for ${i}`, W.setup.job === i, W.setup.job); press(d.press[k]); sim.tick(30); }
      ok('finished', I.ready && !W.setup.job, $('gText').textContent);
    }
    ok('rotation', d.turn === 90 || I.profile.tuning.range === d.turn, I.profile.tuning.range);
    set(d.steer, left(90)); let s = sim.tick(); ok('90 degrees left', Math.abs(s.wheelDeg + (d.turn === 90 ? 45 : 90)) < 6, s.wheelDeg); set(d.steer, 0); s = sim.tick(d.turn === 90 ? 60 : 1); ok('straight', Math.abs(s.steer) < 0.02 && s.throttle + s.brake === 0, [s.steer, s.throttle, s.brake]);
    set(d.gas, 1); s = sim.tick(12); ok('full throttle', s.throttle > 0.97 && s.brake === 0, [s.throttle, s.brake]); set(d.gas, 0); set(d.brake, 1); s = sim.tick(12); ok('full brake', s.brake > 0.97 && s.throttle === 0, [s.throttle, s.brake]); set(d.brake, 0); sim.tick(3);
    $('raw').parentElement.open = true; sim.tick(2); ok('raw list', $('raw').children.length === f.axes.length + sim.more.reduce((a, m) => a + m.axes.length, 0) + 1, $('raw').children.length); $('raw').parentElement.open = false;
    $('sDone').click(); sim.autoP = false; W.startFree(); sim.tick(10); const b = I.profile.buttons;
    ramp(d.brake, 0, 0.6); press(b.shiftUp); ramp(d.brake, 0.6, 0); ramp(d.gas, 0, 0.6); sim.tick(120); ok('drives', W.car.vx > 2, [W.hold, W.car.vx, $('msg').textContent]);
    press(b.indLeft); ok('indicator', W.exam.ind === -1); set(d.steer, left(60)); sim.tick(20); ok('steers left', I.state.steer < -0.1); set(d.steer, 0); ramp(d.gas, 0.6, 0);
    if (d.more) { // pull the pedals out while driving
      const all = sim.more; sim.more = all.slice(1); sim.tick(10); ok('short pedal gap ignored', W.mode === 'drive'); sim.tick(60); ok('pedals unplugged: paused and named', W.mode === 'menu' && /Heusinkveld/.test($('menu').textContent), W.mode); ok('no phantom pedals', I.state.throttle === 0);
      sim.more = [all[1], all[0]]; sim.tick(400); ok('pedals back, in another order: carries on', W.mode === 'drive' && I.ready, [W.mode, $('menuNote').textContent]); sim.tick(200); ramp(d.gas, 0, 0.5); ok('throttle works again', I.state.throttle > 0.4, I.state.throttle); ramp(d.gas, 0.5, 0);
    }
    sim.autoP = true; out[name] = bad.length ? bad : 'ok';
  }
  sim.more = []; Object.assign(f, g29); I.chooseDevice(null); sim.rest(); sim.tick(3); return out;
};
// Broken or old saved settings, and a G29 in a browser that numbers its axes differently.
window.checkDamage = () => {
  const out = {}, ok = (n, v) => { out[n] = v ? 'ok' : 'FAILED'; };
  for (const [n, p] of Object.entries({ 'empty profile': {}, 'null axes': { axes: null, buttons: {}, tuning: {} }, 'bad numbers': { axes: { steer: { kind: 'axis', i: 'x' }, throttle: { kind: 'axis', i: 2, rest: null, full: -1 }, brake: { kind: 'axis', i: 5, rest: 1, full: -1 } }, buttons: { shiftUp: 'a' }, tuning: { range: 'wide' } }, 'very old profile': { axes: { steer: { kind: 'axis', i: 0, center: 0, invert: false }, throttle: { kind: 'axis', i: 2, rest: 1, full: -1 }, brake: { kind: 'axis', i: 5, rest: 1, full: -1 } }, buttons: { shiftUp: 4, shiftDown: 5 }, tuning: { range: 900, linearity: 1, steerDz: 0, pedalDz: 0.03 } } })) {
    S.profiles = { [f.id]: p }; I.chooseDevice(null); sim.rest(); let e = null; try { $('bSetup').click(); sim.tick(5); W.setup.cancel(); $('sDone').click(); const s = sim.tick(5); ok(n, Number.isFinite(s.steer) && Number.isFinite(s.throttle) && Number.isFinite(s.brake)); } catch (x) { e = x; out[n] = `FAILED: ${x.message}`; }
  }
  S.profiles = {}; const ax = f.axes; f.axes = [0, 1, 1, 1]; I.chooseDevice(null); sim.tick(3); ok('G29 with too few axes asks for setup', I.pad && !I.ready); f.axes = ax; S.profiles = {}; I.chooseDevice(null); sim.rest(); sim.tick(3); ok('back to normal', I.ready); return out;
};
// Random but plausible chaos on the G29: every button, pedals jumping, unplugging, menus. Reports errors and impossible values.
window.fuzz = (seed = 1, secs = 25) => {
  let r = seed * 7919 % 2147483647; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, errs = {}, modes = {}, t0 = performance.now(); let n = 0, plugged = true;
  I.guard = true; sim.autoP = false; sim.rest(); S.traffic = '15'; const c = W.car, note = (k) => { errs[k] = (errs[k] || 0) + 1; }, skip = /^(bFull|bApp|fConnect|spOff|spOn|fCity)$/;
  while (performance.now() - t0 < secs * 1000) {
    n++; try {
      if (rnd() < 0.03) f.axes[0] = rnd() * 2 - 1; if (rnd() < 0.04) f.axes[2] = rnd() < 0.3 ? -1 : rnd() * 2 - 1; if (rnd() < 0.03) f.axes[5] = rnd() < 0.5 ? 1 : rnd() * 2 - 1; if (rnd() < 0.01) f.axes[1] = rnd() * 2 - 1;
      if (rnd() < 0.05) { const i = Math.floor(rnd() * 25), v = rnd() < 0.5; f.buttons[i] = { pressed: v, value: +v }; } if (rnd() < 0.02) f.axes[9] = [-1, -3 / 7, 1 / 7, 5 / 7, 1.286][Math.floor(rnd() * 5)];
      if (rnd() < 0.002) plugged = !plugged; if (!plugged && rnd() < 0.02) plugged = true;
      if (rnd() < 0.004 && W.mode !== 'drive') { const l = [...document.querySelectorAll(`#${W.mode} button`)].filter((b) => !b.disabled && b.offsetParent && !skip.test(b.id)); l[Math.floor(rnd() * l.length)]?.click(); }
      if (W.mode === 'home' && rnd() < 0.01) { if (rnd() < 0.5) W.startFree(); else W.startTest(); }
      localStorage.fuzzTrail = JSON.stringify([seed, n, W.mode, W.game, S.city, S.car, W.hold, c.x, c.z, c.psi, c.vx, c.gear, W.traffic.cars.length, W.traffic.peds.length, W.exam?.mode]); /* read this after a reload if a run never ends */ const s = sim.plug(plugged) || I.state; modes[W.mode] = (modes[W.mode] || 0) + 1;
      if (![s.steer, s.throttle, s.brake, s.clutch, c.x, c.z, c.psi, c.speed].every(Number.isFinite)) { note(`not a number in ${W.mode}`); break; }
      if (Math.abs(s.steer) > 1 || s.throttle < 0 || s.throttle > 1 || s.brake < 0 || s.brake > 1) note('control out of range'); if (c.speed > 75) note('impossible speed');
      if (W.hold && S.gearbox === 'auto' && W.mode === 'drive' && c.speed > 3) note('moving in P');
      if (['home', 'menu', 'settings', 'setup', 'test', 'ride', 'report', 'learn', 'brief', 'who', 'checks', 'yard'].filter((m) => !$(m).hidden).length !== +(W.mode !== 'drive')) note('two screens at once');
    } catch (e) { note(`${e.message} @ ${(e.stack || '').split('\n')[1]?.trim().replace(/http:\/\/[^/]+/, '')}`); }
  }
  I.guard = false; sim.autoP = true; sim.plug(true); for (let i = 0; i < 25; i++) f.buttons[i] = { pressed: false, value: 0 }; return { frames: n, minutes: +(n / 3600).toFixed(1), modes, errs };
};
