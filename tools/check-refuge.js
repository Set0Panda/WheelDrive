// After a crash: is there a safe space near every street, is it really clear, and can a car pull out of it?
//   await import('/tools/check-refuge.js'); await refuges('valencia')      await pullOuts('valencia')
import { refuge } from '../js/refuge.js';
import { overlap } from '../js/crash.js';
await import('/tools/check-camera.js'); const W = window.wheeldrive, c = W.car;
window.refuges = async (id, n = 150) => {
  await window.openPlace(id); const T = W.town, o = { id, tried: 0, none: 0, blocked: 0, wall: 0, ms: 0, far: [] }, l = T.edges.filter((e) => e.ok !== false && e.len > 20);
  for (let i = 0; i < n; i++) { const e = l[Math.floor(Math.random() * l.length)], a = T.point(e, 1, e.len / 2, T.laneLat(e, 0)), t = performance.now(), p = refuge(T, W.crash, a); o.ms = Math.max(o.ms, performance.now() - t); o.tried++; if (!p) { o.none++; continue; } o.far.push(Math.hypot(p.x - a.x, p.z - a.z));
    const me = { x: p.x, z: p.z, psi: p.psi, hl: 2.13, hw: 0.9 }; if (T.parked.some((q) => overlap(me, { x: q.x, z: q.z, psi: q.psi, hl: 2.13, hw: 0.9 }))) o.blocked++; if (W.crash.around(p.x, p.z).some((q) => overlap(me, q)) || W.crash.walls.some((q) => overlap(me, q))) o.wall++; }
  o.far.sort((a, b) => a - b); const f = o.far; o.far = f.length ? [0.5, 0.9, 1].map((k) => Math.round(f[Math.min(f.length - 1, Math.floor(f.length * k))])) : []; o.ms = Math.round(o.ms); return o;
};
// Crash into something at speed in many places, then steer out of the space with the simulated wheel.
window.pullOuts = async (id, n = 8) => {
  await window.openPlace(id); const T = W.town, S = window.sim, F = S.fake, out = [], l = T.edges.filter((e) => e.ok !== false && !e.rural && e.len > 40), was = W.input.settings.creep;
  for (let i = 0; i < n; i++) {
    W.traffic.setCount(0); S.rest(); const e = l[Math.floor(Math.random() * l.length)], a = T.point(e, 1, e.len / 2, T.laneLat(e, 0)); Object.assign(c, { x: a.x, z: a.z, psi: a.psi, vx: 0, vy: 0, r: 0 }); S.tick(5); W.free.safe = { x: a.x, z: a.z, psi: a.psi };
    const box = document.getElementById('accident'); for (let k = 0; k < 900 && !box.hidden; k++) S.tick(1); Object.assign(c, { x: a.x, z: a.z }); /* the last one is over */ c.vx = 14; c.psi = a.psi + 1.2; let t = 0; box.className = ''; while (t++ < 200 && box.hidden) S.tick(1); if (box.hidden) { i -= 0.8; continue; } // hit nothing hard enough
    while (t++ < 900 && !document.getElementById('accident').className.includes('clear') && W.mode === 'drive') S.tick(1); const p = { x: c.x, z: c.z, psi: c.psi }, moved = Math.hypot(p.x - a.x, p.z - a.z), w0 = T.where(c.x, c.z, c.psi), parked = w0.edge && w0.lat - T.laneLat(w0.edge, w0.lane ?? 0) > 1.5; if (!parked) { out.push([Math.round(moved), 'not parked', JSON.stringify({ hold: W.hold, t, box: [box.hidden, box.className, box.textContent.slice(0, 60)], mode: W.mode, v: +c.speed.toFixed(1), gear: c.gear, at: [c.x | 0, c.z | 0], from: [a.x | 0, a.z | 0], road: T.isRoad(c.x, c.z), edge: w0.edge?.i, lat: w0.lat, safe: W.free.safe })]); document.getElementById('accident').className = ''; continue; }
    let hit = 0; const g = c.gear; W.traffic.setCount(0); // foot on the brake, right paddle for D, then left lock and back
    F.axes[2] = 1; F.axes[5] = 0; S.tick(5); S.press(4); S.tick(5); F.axes[5] = 1; let worst = 0, lat = w0.lat, steps = 0; while (steps++ < 700) { const w = T.where(c.x, c.z, c.psi, w0.edge), aim = T.laneLat(w0.edge, 0), dpsi = Math.atan2(Math.sin(c.psi - p.psi), Math.cos(c.psi - p.psi)); lat = w.lat; if (w.edge !== w0.edge) break; F.axes[0] = Math.max(-1, Math.min(1, ((aim - lat) * 0.35 + dpsi * 1.6) * 0.5)); F.axes[2] = c.vx < 2.2 ? 0.5 : 1; S.tick(1); if (W.crash.events.length) hit++; if (Math.abs(lat - aim) < 0.35) break; }
    out.push([Math.round(moved), hit ? `hit ${hit}` : 'clean', steps, +lat.toFixed(1), W.hold, g]); document.getElementById('accident').className = '';
  }
  S.rest(); W.input.settings.creep = was; return out;
};
