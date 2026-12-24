// Puts the car all over a place, looks left, right and ahead in every camera, and counts cameras inside or against a building.
// await import('/tools/check-camera.js'); await openPlace('castellon'); checkCamera()
await import('/tools/simulate.js');
const W = window.wheeldrive, f = sim.fake, NEAR = 0.2;
window.openPlace = async (id) => { const S = W.input.settings; Object.assign(S, { city: id, dest: 'none', traffic: '0', gearbox: 'auto' }); sim.rest(); sim.tick(); if (W.mode !== 'home') document.getElementById('bHome').click(); document.getElementById('bFree').click(); S.city = id; await W.startFree(); sim.tick(5); if (W.mode !== 'drive' || (W.town.id || 'town') !== id) throw new Error(`not driving in ${id}`); return id; };
const gap = (p, x, z) => { // metres to a building outline; negative when inside it
  let ins = false, best = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[i], [bx, bz] = p[j]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins; const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t)); } return ins ? -best : best;
};
window.checkCamera = ({ secs = 32, sweep = false, seed = 1, off = false } = {}) => { // off: without wall avoidance, to prove that this check finds the problem
  if (W.mode !== 'drive') throw new Error('not driving'); const real = W.crash.sight; if (off) W.crash.sight = (x, z, dx, dz, far) => far;
  const out0 = {}, T = W.town, w = W.world, c = W.car, t0 = performance.now(), polys = T.houses ? T.houses.map((h) => h.p) : T.buildings.map((b) => [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]]);
  const bins = new Map(), B = 25; for (const p of polys) { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); for (let i = Math.floor((Math.min(...xs) - 1) / B); i <= (Math.max(...xs) + 1) / B; i++) for (let j = Math.floor((Math.min(...zs) - 1) / B); j <= (Math.max(...zs) + 1) / B; j++) { const k = i * 9999 + j; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(p); } }
  const close = (x, z) => Math.min(9, ...(bins.get(Math.floor(x / B) * 9999 + Math.floor(z / B)) || []).map((p) => gap(p, x, z)));
  // Balconies and awnings, and the leaves of trees: metres from the camera to the nearest one.
  const V = w.town, jb = new Map(), key = (x, z) => Math.floor(x / 6) * 9999 + Math.floor(z / 6), put = (o) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const k = key(o.x + i * 6, o.z + j * 6); if (!jb.has(k)) jb.set(k, []); jb.get(k).push(o); } }; V.juts.forEach(put); V.crowns.forEach(([x, z, k]) => put({ x, z, k }));
  V.tree.crown.computeBoundingBox(); const cb = V.tree.crown.boundingBox, cr = (cb.max.x - cb.min.x) / 2 * 0.85, cy = (cb.max.y + cb.min.y) / 2, ch = (cb.max.y - cb.min.y) / 2 * 0.85; out0.crown = [cr, cy, ch].map((q) => +q.toFixed(2));
  const near = (q) => { let jut = 9, leaf = 9; for (const o of jb.get(key(q.x, q.z)) || []) { const dx = q.x - o.x, dz = q.z - o.z; if (o.k) { const d = Math.hypot(dx / cr, (q.y - cy * o.k) / ch / o.k, dz / cr); leaf = Math.min(leaf, d); continue; } const s = Math.sin(o.a), k = Math.cos(o.a), f = dx * s + dz * k, l = Math.abs(dx * k - dz * s), y = q.y - o.y; jut = Math.min(jut, Math.hypot(Math.max(0, f - o.d, -f), Math.max(0, l - o.w), Math.max(0, o.lo - y, y - o.hi))); } return [jut, leaf]; };
  let r = seed * 48271; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, out = { ...out0, balcony: {}, leaves: {}, worst: 9, views: 0, spots: 0, carInside: 0, bad: {}, where: [], short: 0 };
  const edges = T.edges.filter((e) => e.len > 12 && e.ok !== false);
  while (performance.now() - t0 < secs * 1000) {
    const e = edges[Math.floor(rnd() * edges.length)], s = rnd() < 0.5 || e.oneway > 0 ? 1 : -1, p = T.point(e, e.oneway < 0 ? -1 : s, 5 + rnd() * (e.len - 10), T.real ? T.laneLat(e, 0) : 1.6 + rnd() * 1.4); out.spots++;
    for (const m of [0, 3, 6, 5, 1, 2, 4, 7]) for (const l of [-1, 0, 1]) {
      Object.assign(c, { x: p.x, z: p.z, psi: p.psi + (rnd() - 0.5) * 0.3, vx: 0, vy: 0, r: 0 }); w.mode = m; w.camPsi = null; w.arm = null; w.glance = sweep ? 0 : l;
      f.buttons[11] = { pressed: l < 0, value: +(l < 0) }; f.buttons[10] = { pressed: l > 0, value: +(l > 0) };
      for (let i = 0; i < (sweep ? 24 : 2); i++) {
        sim.tick(); const q = w.camera.position, g = close(q.x, q.z), at = close(c.x, c.z); out.views++; if (at < 1.1) { out.carInside++; continue; } if ((m === 0 || m === 3) && Math.hypot(q.x - c.x, q.z - c.z) < 3) out.short++;
        const [jut, leaf] = near(q), kk = `cam ${m} look ${l}`; if (m !== 5) { out.worst = Math.min(out.worst, +jut.toFixed(2)); if (jut < 0.4) out.balcony[kk] = (out.balcony[kk] || 0) + 1; if (leaf < 1) out.leaves[kk] = (out.leaves[kk] || 0) + 1; }
        if (m !== 5 && g < NEAR) { const k = `cam ${m} look ${l}`; out.bad[k] = (out.bad[k] || 0) + 1; if (out.where.length < 6) out.where.push([k, +c.x.toFixed(1), +c.z.toFixed(1), +c.psi.toFixed(2), +g.toFixed(2), +at.toFixed(1), w.arm && +w.arm.toFixed(1)]); }
      }
    }
  }
  f.buttons[10] = { pressed: false, value: 0 }; f.buttons[11] = { pressed: false, value: 0 }; W.crash.sight = real; if (W.mode !== 'drive') out.stopped = W.mode; return out;
};
