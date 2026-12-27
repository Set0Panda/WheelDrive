// Two buses (or a bus and a car) meet on every two-way main street. Do they get past each other?
// await import('/tools/check-meeting.js'); await meeting('borriana')      kinds: 'bb' two buses, 'bc' bus and car
import { overlap } from '../js/crash.js';
await import('/tools/check-camera.js'); const W = window.wheeldrive;
window.meeting = async (id, { kinds = 'bb', secs = 30, each = 24, from = 0 } = {}) => {
  await window.openPlace(id); const TR = W.traffic, T = W.town, you = TR.player, t0 = performance.now(), bad = [], jam = TR.jammed, risk = TR.risk; TR.jammed = () => false; let n = 0, met = 0, worst = 0, slow = 0, i = from;
  const box = (b) => TR.body(b, b, -0.05), put = (c, e, sense) => { const path = T.lanePath(e, sense, 0); Object.assign(c, { loose: null, hazard: false, ease: 0, repaired: true, path, s: Math.min(6, path.len / 3), v: 5, a: 0, stuck: 0, waited: 0, ind: 0, next: null, q: null, pass: null, back: null, served: null, dwell: 0, side: 0, give: 0, squeeze: null }); TR.plan(c); TR.place(c); c.w = TR.on ? TR.on(c) : T.where(c.x, c.z, c.psi); };
  const list = T.edges.filter((e) => e.ok !== false && !e.oneway && !e.rural && !e.ring && (e.c ?? 1) >= 1 && !(e.wl + e.wr < 5.8) && e.len > 14 && e.len < 450); TR.hz.reset(); TR.risk = 0; TR.hz.vans.length = 0;
  for (; i < list.length && performance.now() - t0 < secs * 1000; i++) {
    const mid = T.point(list[i], 1, list[i].len / 2, 0); TR.player = { x: mid.x + 200, z: mid.z, psi: 0, v: 0, hl: 2.1, hw: 0.9, w: null }; // near enough for traffic to exist, too far to be in the way
    TR.cars.length = 0; const a = { id: 0, tint: 0, x: 0, z: 0, psi: 0, bus: true, hl: 5, hw: 1.25, top: 11 }, b = kinds === 'bb' ? { ...a, id: 1 } : { id: 1, tint: 1, x: 0, z: 0, psi: 0 }; put(a, list[i], 1); put(b, list[i], -1); TR.cars.push(a, b); n++; let close = 0, held = 0, deep = 0;
    for (let f = 0; f < each * 60; f++) { for (const c of [a, b]) if (c.path && Number.isFinite(c.x)) TR.drive(c, 1 / 60); const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 13) { close = 1; const o = overlap(box(a), box(b)); if (o) deep = Math.max(deep, o.depth); if (a.v < 0.1 && b.v < 0.1 && !a.dwell && !b.dwell) held += 1 / 60; } else if (close && d > 25) break; }
    met += close; worst = Math.max(worst, deep); slow = Math.max(slow, held); if (held > 6 || deep > 0.15) bad.push(`${list[i].name || i}: held ${held.toFixed(0)} s, overlap ${deep.toFixed(2)} m @${Math.round(a.x)},${Math.round(a.z)}`);
  }
  TR.player = you; TR.jammed = jam; TR.risk = risk; return { id, kinds, streets: `${n} of ${list.length - from}`, next: i, met, stuckOrOverlapping: bad.length, longestStop: +slow.toFixed(1), worst: +worst.toFixed(2), bad: bad.slice(0, 12) };
};
