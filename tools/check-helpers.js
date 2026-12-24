// Parking sensors, the speed chime and the summary of a free drive.
// await import('/tools/check-camera.js'); await import('/tools/check-helpers.js'); await openPlace('town'); checkHelpers()
await import('/tools/simulate.js'); const W = window.wheeldrive;
window.checkHelpers = () => {
  const $ = (id) => document.getElementById(id), S = W.input.settings, c = W.car, T = W.town, F = sim.fake, ok = {}, heard = { beep: 0, chime: 0 }, snd = W.sound, b0 = snd.beep, c0 = snd.chime; snd.beep = () => heard.beep++; snd.chime = () => heard.chime++;
  const at = (q, d) => { Object.assign(c, { x: q.x + Math.sin(q.psi) * d, z: q.z + Math.cos(q.psi) * d, psi: q.psi, vx: 0, vy: 0, r: 0 }); }; S.sensors = S.chime = true; W.traffic.hz.reset(); sim.rest(); sim.autoP = false;
  const p = T.parked.find((q) => !T.parked.some((o) => o !== q && Math.hypot(o.x - q.x, o.z - q.z) < 14)) || T.parked[0], row = T.parked; T.parked = [p]; W.traffic.setCount(0); at(p, 8); F.axes[2] = 1; F.axes[5] = 0; // hold the brake
  const r = [0.2, 0.5, 1].map((g) => { at(p, 4.26 + g); return +(W.crash.sensors(c).back - g).toFixed(3); }); ok.distance = r.every((v) => Math.abs(v) < 0.02) || r;
  at(p, 4.26 + 1); { const b = F.buttons[5]; b.pressed = true; sim.tick(55); b.pressed = false; } F.axes = [0, 1, -1, 0, 0, -1, 0, 0, 0, 3.28]; ok.reverse = c.gear < 0 || 'did not pick R'; heard.beep = 0; for (const [k, v] of [['near', 1], ['stop', 0.2]]) { at(p, 4.26 + v); heard.beep = 0; for (let i = 0; i < 60; i++) { at(p, 4.26 + v); sim.tick(); } ok[k] = `${$('gap').hidden ? 'hidden' : $('gap').textContent}, ${heard.beep} beeps a second`; }
  S.sensors = false; heard.beep = 0; for (let i = 0; i < 30; i++) { at(p, 4.5); sim.tick(); } ok.off = $('gap').hidden && !heard.beep; S.sensors = true; T.parked = row;
  sim.rest(); $('bHome').click(); S.dest = 'none'; W.startFree(true); sim.autoP = true; const e = T.edges.find((q) => q.id === 'A1B1'), go = (kmh, secs) => { for (let i = 0; i < secs * 60; i++) { const q = T.point(e, 1, 20 + (i * kmh / 216) % 70, T.laneLat(e, 0)); Object.assign(c, { x: q.x, z: q.z, psi: q.psi, vx: kmh / 3.6, vy: 0, r: 0 }); sim.tick(); } };
  heard.chime = 0; go(45, 5); ok.quietBelow = heard.chime === 0; go(70, 10); ok.chimeOnce = heard.chime === 1 || heard.chime; W.pause?.(); if (W.mode === 'drive') { sim.press(9); } ok.pauseNote = $('menuNote').textContent; $('bHome').click(); if (W.mode !== 'home') $('bHome').click(); ok.homeNote = $('homeNote').textContent;
  snd.beep = b0; snd.chime = c0; sim.rest(); return ok;
};
// Being hit from behind is not marked; driving into the back of somebody is.  await import('/tools/check-test.js'); checkRammed()
window.checkRammed = () => {
  const X = W.exam, out = {}; for (const [k, back] of [['hit from behind', true], ['ran into the car in front', false]]) {
    checkKit.begin(); const TR = W.traffic, T = W.town, c = W.car, e = T.edges.find((q) => q.id === 'D1D2'), at = T.point(e, 1, 45, 1.7), p = T.lanePath(e, 1, 0), o = { id: 0, tint: 0, path: p, s: (back ? 41 : 49) - p.s0, v: back ? 4 : 0, a: 0, stuck: 0, waited: 0, psi: at.psi, x: 0, z: 0 };
    TR.risk = 0; TR.hz.reset(); TR.cars = [o]; TR.place(o); TR.plan(o); X.phase = 'drive'; X.time = 5; X.faults.length = 0; Object.assign(c, { x: at.x, z: at.z, psi: at.psi, vx: back ? 2 : 4, vy: 0, r: 0 }); X.w = null; const real = TR.drive; TR.drive = (q) => { q.s += q.v / 60; TR.place(q); }; sim.tick(60); TR.drive = real; const f = X.faults.map((q) => q.id); out[k] = back === !f.includes('crash') ? 'ok' : `FAILED: ${f}`;
  } return out;
};
