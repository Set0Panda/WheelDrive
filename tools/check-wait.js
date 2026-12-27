// Stands at every light near one place, as a player would, and compares what the lamps on screen show with the light itself.
//   await import('/tools/check-wait.js'); await standAt('castellon', 151.6, 119.5)
await import('/tools/check-camera.js'); await import('/tools/check-city.js');
const W = window.wheeldrive, c = W.car;
window.standAt = async (id, x, z, { far = 60, traffic = 15, back = [2.6, 9, 20], secs = 100, budget = 45000 } = {}) => {
  await openPlace(id); const T = W.town, TR = W.traffic, V = W.world.town, t0 = performance.now(), out = [];
  const lamp = (q) => { const s = V.near.find((n) => n.P[0]?.k && n.P[0].q); if (!s) return '?'; const o = s.list[0][0], P = s.P, list = P.filter((h) => h.q === q); return { heads: list.length / 3, o, s }; };
  const spots = T.edges.filter((e) => e.ok).flatMap((e) => (e.oneway ? [1] : [1, -1]).flatMap((k) => e.stops[k].filter((q) => q.kind === 3).map((q) => ({ e, k, q, p: T.point(e, k, q.s, 0) })))).filter((o) => Math.hypot(o.p.x - x, o.p.z - z) < far);
  for (const { e, k, q } of spots) for (const b of back) { if (performance.now() - t0 > budget) break;
    const s = Math.max(1, q.s - b), p = T.point(e, k, s, T.laneLat(e, 0)); Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: 0, vy: 0, r: 0 }); TR.setCount(traffic); TR.reset(c);
    let red = 0, most = 0, reds = 0, was = '', front = 0; for (let i = 0; i < secs * 20; i++) { TR.player.v = 0; TR.update(1 / 20); const l = T.light(q, TR.time); if (l === 'r') { red += 0.05; most = Math.max(most, red); reds += 0.05; } else red = 0; was = l; }
    const w = TR.player.w; out.push({ street: `${e.name} ${e.i}`, line: +q.s.toFixed(1), back: +(q.s - s).toFixed(1), taken: `${w?.edge?.name} ${w?.edge?.i}`, longestRed: +most.toFixed(1), redShare: +(reds / secs).toFixed(2), heads: lamp(q).heads });
  }
  return out;
};

// The lamps on screen while you stand still at a light: they must follow it. 'late' is how many steps of 0.1 s showed something else.
window.lampsFollow = async (id, { spots = 12, secs = 60 } = {}) => {
  await openPlace(id); const T = W.town, TR = W.traffic, V = W.world.town, all = T.edges.filter((e) => e.ok).flatMap((e) => (e.oneway ? [1] : [1, -1]).flatMap((k) => e.stops[k].filter((q) => q.kind === 3 && q.s > 6).map((q) => ({ e, k, q })))), out = { id, lights: all.length, seen: 0, late: 0, steps: 0, changes: 0 };
  const near = V.near.find((n) => n.P[0]?.k && n.P[0].q), o = near.list[0][0], step = Math.max(1, Math.floor(all.length / spots)); V.traffic = TR;
  for (let j = 0; j < all.length; j += step) { const { e, k, q } = all[j], p = T.point(e, k, q.s - 2.6, T.laneLat(e, 0)); Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: 0, vy: 0, r: 0 }); TR.reset(c); W.world.camera.position.set(p.x, 1.2, p.z); let was = '', had = false;
    for (let i = 0; i < secs * 10; i++) { TR.player.v = 0; TR.update(0.1); V.update(0.1); const l = T.light(q, TR.time), L = o.userData.last || [], a = o.instanceColor.array; let on = ''; L.forEach((h, n) => { if (h.q === q && Math.max(a[n * 3], a[n * 3 + 1]) > 0.5 && !on.includes(h.k)) on += h.k; }); if (on) had = true; out.steps++; if (on !== l) out.late++; if (l !== was) out.changes++; was = l; }
    if (had) out.seen++; }
  return out;
};
