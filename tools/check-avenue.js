// Drives the car along one street among the traffic, obeying the lights, and adds up what it waits for.
//   await import('/tools/check-avenue.js'); await avenue('castellon', 'Avinguda del Rei en Jaume')
await import('/tools/check-camera.js'); await import('/tools/check-city.js');
const W = window.wheeldrive, c = W.car, DT = 1 / 30;
window.avenue = async (id, name, { runs = 3, traffic = 15, budget = 45000 } = {}) => {
  await openPlace(id); const T = W.town, TR = W.traffic, on = T.edges.filter((e) => e.ok && e.name === name), t0 = performance.now(), out = [];
  const nexts = (e, k) => { const n = T.dest(e, k), psi = T.point(e, k, e.len, 0).psi; return n.ends.map((x) => (x.edge ? x : { edge: x[0], sense: x[1] })).filter((x) => x.edge !== e && x.edge.name === name).map((x) => { const s = T.nodes && x.edge.a === n ? 1 : x.edge.b === n ? -1 : x.sense; return { e: x.edge, k: s, d: Math.abs(Math.atan2(Math.sin(T.point(x.edge, s, 0, 0).psi - psi), Math.cos(T.point(x.edge, s, 0, 0).psi - psi))) }; }).filter((x) => x.d < 1 && (!x.e.oneway || x.k === 1)).sort((a, b) => a.d - b.d)[0]; };
  const starts = on.flatMap((e) => (e.oneway ? [1] : [1, -1]).map((k) => ({ e, k }))).filter(({ e, k }) => !on.some((o) => o !== e && (o.oneway ? [1] : [1, -1]).some((q) => { const n = nexts(o, q); return n?.e === e && n.k === k; })));
  TR.setCount(traffic);
  for (const st of starts) for (let r = 0; r < runs && performance.now() - t0 < budget; r++) {
    let { e, k } = st, s = 4, v = 0, t = 0, red = 0, queue = 0, held = 0, lights = 0, worst = 0, where = '', way = 0, blocker = null; const passed = new Set(); let p = T.point(e, k, s, T.laneLat(e, 0)); Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: 0, vy: 0, r: 0 }); TR.reset(c); TR.time = Math.random() * 46;
    while (t < 900) {
      const stop = e.stops[k].find((q) => q.kind === 3 && q.s > s + 1.5), gap = stop && T.light(stop, TR.time) !== 'g' ? stop.s - s - 2.6 : 99; let near = 99, who = null;
      const sx = Math.sin(p.psi), sz = Math.cos(p.psi); for (const b of TR.cars) { const f = (b.x - p.x) * sx + (b.z - p.z) * sz, l = Math.abs((b.x - p.x) * sz - (b.z - p.z) * sx); if (f > 0 && f < 40 && l < 1.7 && f - 4.6 < near) { near = f - 4.6; who = b; } }
      const room = Math.min(gap, near - 1.5), want = Math.min(8.3, Math.sqrt(Math.max(0, room) * 4)); v += Math.max(-6 * DT, Math.min(1.8 * DT, want - v)); if (v < 0.02) v = 0; s += v * DT; way += v * DT;
      if (s >= e.len) { const n = nexts(e, k); if (!n) break; s -= e.len; e = n.e; k = n.k; }
      p = T.point(e, k, Math.max(0.1, s), T.laneLat(e, 0)); Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: v, vy: 0, r: 0 }); TR.player.v = v; TR.player.x = p.x; TR.player.z = p.z; TR.player.psi = p.psi; TR.update(DT); t += DT;
      if (v < 0.3) { held += DT; if (gap < near) red += DT; else queue += DT; if (held > worst) { worst = held; const q = who?.w?.edge?.stops[who.w.sense]?.find((o) => o.kind === 3 && o.s > who.w.s - 1); where = `${e.i}/${k} s${s | 0} of ${e.len | 0}, light ${stop ? T.light(stop, TR.time) + ((stop.s - s) | 0) : '-'}, in front ${who ? `${near.toFixed(1)}m v${who.v.toFixed(1)} stuck ${who.stuck.toFixed(0)} edge ${who.w?.edge?.i} its light ${q ? T.light(q, TR.time) + ((q.s - who.w.s) | 0) : '-'} at ${who.x | 0},${who.z | 0}` : '-'}`; } } else if (v > 2) { if (held > 2) lights++; held = 0; }
      if (performance.now() - t0 > budget) break;
    }
    out.push({ from: `${st.e.i}/${st.k}`, m: way | 0, t: t | 0, red: red | 0, queue: queue | 0, stops: lights, worst: worst | 0, where });
  }
  return out;
};
