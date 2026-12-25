// How long do you stand at a red light? Puts the car at every light in turn, a moment after it turned red.
//   await import('/tools/check-lights.js'); await waits('town'); await waits('valencia')
await import('/tools/check-camera.js'); await import('/tools/check-city.js');
const W = window.wheeldrive, c = W.car, DT = 1 / 30;
window.waits = async (id, { most = 40, plain = false, budget = 35000 } = {}) => {
  await openPlace(id); const T = W.town, TR = W.traffic, all = [], t0 = performance.now(), bad = [];
  if (T.real) { for (const e of T.edges) if (e.ok) for (const k of [1, -1]) for (const q of e.stops[k]) if (q.kind === 3 && q.s > 6) all.push([e, k, q.s - 2.6, () => T.light(q, TR.time)]); }
  else for (const e of T.edges) for (const k of [1, -1]) { const n = T.dest(e, k); if (n.type !== 'lights') continue; let s = e.len, w = null; while (s > 5 && !w?.edge) { s -= 1; const p = T.point(e, k, s, T.laneLat(e, 0)); w = T.where(p.x, p.z, p.psi); } all.push([e, k, s - 2.6, () => T.signal(n, T.dir(e, k), TR.time)]); }
  const list = all.sort((a, b) => (a[0].i ?? 0) * 7919 % 101 - (b[0].i ?? 0) * 7919 % 101).slice(0, most), secs = []; if (plain) TR.hurry = () => {};
  for (const [e, k, s, light] of list) {
    if (performance.now() - t0 > budget) break; const p = T.point(e, k, s, T.laneLat(e, 0)); Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: 0, vy: 0, r: 0 }); TR.reset(c); TR.player.v = 0;
    let n = 0, was = light(); for (let i = 0; i < 3000; i++) { TR.update(DT); const l = light(); if (l === 'r' && was !== 'r') break; was = l; }
    while (n < 90 && light() === 'r') { TR.update(DT); n += DT; } secs.push(n); if (n > 27) bad.push([e.name || e.id, Math.round(n)]);
  }
  delete TR.hurry; secs.sort((a, b) => a - b); const at = (f) => +secs[Math.floor((secs.length - 1) * f)]?.toFixed(1); return { id, lights: `${secs.length} of ${all.length}`, middle: at(0.5), long: at(0.9), longest: at(1), bad };
};
// Both streets must never have green or amber together, whatever is cut short, and every change goes green, amber, red.
window.safeLights = async (id, secs = 400) => {
  await openPlace(id); const T = W.town, TR = W.traffic, bad = []; let cuts = 0; const st = new Map();
  const groups = T.real ? [...new Map(T.edges.flatMap((e) => [1, -1].flatMap((k) => e.stops[k])).filter((q) => q.kind === 3).map((q) => [q.group, q])).values()] : Object.values(T.nodes).filter((n) => n.type === 'lights'), sig = (g, p) => (T.real ? T.light({ group: g.group, phase: p }, TR.time) : T.signal(g, p, TR.time));
  const real = TR.redAhead.bind(TR); let k = 0; TR.redAhead = () => { const g = groups[Math.floor(k++ / 20) % groups.length], p = Math.floor(TR.time / 60) % 2; if (sig(g, p) !== 'r') return null; const top = T.real ? 17.5 : 14, age = T.real ? T.clock(g, TR.time, 1 - p) : T.clock(g, 1 - p, TR.time); return age < top && { age, needed: false, walking: false, cut: () => { cuts++; if (T.real) T.skip[g.group] = (T.skip[g.group] || 0) + top - age; else g.offset += top - age; } }; };
  c.vx = 0; for (let i = 0; i < secs * 30; i++) { TR.player.v = 0; TR.time += DT; TR.hurry(DT); for (const g of groups) { const now = [sig(g, 0), sig(g, 1)], w = st.get(g); if (now[0] !== 'r' && now[1] !== 'r') bad.push('both ' + now); if (w) for (const p of [0, 1]) if (w[p] !== now[p] && !['ga', 'ar', 'rg'].includes(w[p] + now[p])) bad.push(w[p] + now[p]); st.set(g, now); } }
  delete TR.redAhead; return { id, junctions: groups.length, cuts, bad: bad.slice(0, 5) };
};
