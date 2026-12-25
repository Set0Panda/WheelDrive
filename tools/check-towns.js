// Every real town: does it load, can the satnav lead from the start to the motorway and from the
// motorway to the centre, and is nothing solid in the road? await import('/tools/check-towns.js'); await town1('borriana')
await import('/tools/check-camera.js'); await import('/tools/check-city.js');
const W = window.wheeldrive;
window.town1 = async (id, facts = true) => {
  const t0 = performance.now(); await openPlace(id); const T = W.town, G = W.gps, o = { id, ms: Math.round(performance.now() - t0), streets: T.edges.length, trees: T.trees.length, start: T.start.edge.name }, bad = (r) => r.steps.filter((s) => s.edge.oneway && s.sense < 0).length;
  const go = (key, dest, e, s, at) => { G.go(dest, W.car); const r = G.plan({ edge: e, sense: s, s: at }); o[key] = r ? `${Math.round(r.cost)} m, ${bad(r)} wrong way` : 'NO ROUTE'; };
  const far = Object.keys(T.places).find((k) => k.startsWith('to_')); go('out', far, T.start.edge, T.start.sense, T.start.s); go('in', T.way.mid, T.way.into, T.way.is, 12); o.mid = T.places[T.way.mid][1]; o.gate = [T.way.edge.name, T.way.edge.limit, T.way.into.name]; G.go('none');
  const p = T.entry; o.entryOnRoad = T.isRoad(p.x, p.z); o.entryClear = T.clear(p.x, p.z, 3) || 'lane'; if (facts) { const f = cityFacts(); o.facts = Object.entries(f).filter(([k, v]) => v && !['walls', 'routes'].includes(k)); } return JSON.stringify(o);
};
// Trips by jumping along the way: tripTo('castellon','borriana') leaves town, takes that exit, and arrives.
await import('/tools/check-trip.js');
const c = W.car, S = W.input.settings, $ = (i) => document.getElementById(i), place = (p, v) => { W.free.w = null; Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: v, vy: 0, r: 0 }); W.traffic.reset(c); };
const now = () => [W.town.id, S.dest, W.gps.dest?.es || '', c.w?.edge?.name || '', $('msg').textContent.slice(0, 40), S.tour ? JSON.stringify(S.tour) : ''].join(' | ');
const dark = async () => { const o = [$('awayTitle').textContent, $('awayText').textContent]; for (let i = 0; i < 1500 && !$('away').hidden; i++) { sim.tick(4); await new Promise((r) => setTimeout(r, 12)); } sim.tick(3); return o.join(': '); };
window.leaveTown = async () => { const G = W.town.way, e = G.edge; place(W.town.point(e, G.sense, e.len - 16, W.town.laneLat(e, 0)), 6); for (let i = 0; i < 300 && $('away').hidden; i++) sim.tick(); return [await dark(), now()]; };
window.takeExit = async (id) => { const T = W.town, e = T.edges[T.side], q = e.slips.find((o) => o.kind === 'x' && T.townOf(o) === id), s = q.s + 178, r = T.ramp(e, s), p = T.point(e, 1, s, r.lat); place(p, 14); for (let i = 0; i < 200 && $('away').hidden; i++) sim.tick(); return [await dark(), now()]; };
window.toEnd = async () => { const T = W.town, e = T.edges[T.side]; place(T.point(e, 1, e.to - 60, T.laneLat(e, 0)), 25); for (let i = 0; i < 300 && $('away').hidden; i++) sim.tick(); return [await dark(), now()]; };
window.arriveNow = () => { const G = W.gps, D = G.dest; place(W.town.point(D.edge, D.edge.oneway ? 1 : 1, D.s - 12, W.town.laneLat(D.edge, 0)), 4); for (let i = 0; i < 900 && G.dest === D; i++) { c.vx = 4; sim.tick(); } return now(); };
window.choose = async (id, dest) => { await openPlace(id); $('mDest').value = dest; $('mDest').onchange({ target: $('mDest') }); sim.tick(5); return now(); };
window.standAt = (e, sense, s, mode = 0) => { sim.rest(); place(W.town.point(e, sense, s, W.town.laneLat(e, 0)), 0); W.world.mode = mode; for (const k of ['nearT', 'tileT']) W.world.town[k] = 0; W.world.snapCamera(); sim.tick(25); $('msg').textContent = ''; W.world.render(); return c.w?.edge?.name; };
window.ms = () => { const g = W.world.renderer.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < 60; i++) { sim.tick(); W.world.render(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); } return +((performance.now() - t) / 60).toFixed(1); };
// A quiet drive in short stretches: await quiet('castellon'); then stretch('p1') again and again until it has arrived.
window.quiet = async (id, traffic = 0) => { await openPlace(id); S.risk = '0'; W.traffic.risk = 0; W.traffic.hz?.reset(); W.traffic.setCount(traffic); W.world.render = () => {}; return now(); };
window.stretch = (id) => { const [o] = cityDrive([id], 600); return JSON.stringify([o.arrived, o.start, o.left, o.secs, o.offRoad, o.hits, o.where, o.trail?.slice(-60)]); };
// Is a wall in the lane anywhere? Samples every 4 m: metres of street where the car's body would touch a building.
window.tight = async (id) => {
  const ins = (p, x, z) => { let k = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [q, d] = p[j]; if ((b > z) !== (d > z) && x < (q - a) * (z - b) / (d - b) + a) k = !k; } return k; };
  await openPlace(id); const T = W.town, C = 40, grid = new Map(); for (const h of T.houses) { const X = h.p.map((q) => q[0]), Z = h.p.map((q) => q[1]); for (let i = Math.floor(Math.min(...X) / C); i <= Math.max(...X) / C; i++) for (let j = Math.floor(Math.min(...Z) / C); j <= Math.max(...Z) / C; j++) { const k = i + ',' + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(h.p); } }
  const at = (x, z) => (grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []).some((p) => ins(p, x, z)); let all = 0, bad = 0; const where = new Map();
  for (const e of T.edges) if (e.ok) for (let s = 3; s < e.len - 3; s += 4) for (const k of e.oneway ? [e.oneway] : [1, -1]) { all += 4; const l = T.laneLat(e, 0), a = T.point(e, k, s, l + 0.9), b = T.point(e, k, s, l - 0.9); if (at(a.x, a.z) || at(b.x, b.z)) { bad += 4; where.set(e.i, [e.name, a.x | 0, a.z | 0]); } }
  return [id, `${bad} of ${all} m`, where.size, [...where.values()].slice(0, 3)];
};
