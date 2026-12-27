// The whole round trip between the two cities, without a menu: await import('/tools/check-trip.js');
// await tripLeg() again and again (each takes under 40 s); it says where the car is and what is next.
await import('/tools/check-motorway.js'); await import('/tools/check-city.js');
const W = window.wheeldrive, c = W.car, $ = (id) => document.getElementById(id), away = () => !$('away').hidden;
window.tripStart = async (home = 'castellon', dest = 'round') => { await openPlace(home); $('mDest').value = dest; $('mDest').onchange({ target: $('mDest') }); sim.tick(5); return state(); };
const state = () => ({ in: W.town.id || 'motorway', street: c.w?.edge?.name, dest: W.input.settings.dest, tour: JSON.stringify(W.input.settings.tour), left: Math.round(W.gps.left), hold: $('prnd').textContent, kmh: Math.round(c.speed * 3.6), says: $('msg').textContent, away: away(), cam: W.world.mode });
const dark = async () => { const o = []; let last; for (let i = 0; i < 1500 && away(); i++) { sim.tick(4); if ($('awayText').textContent !== last) o.push($('awayTitle').textContent, last = $('awayText').textContent); await new Promise((r) => setTimeout(r, 15)); } return o; };
window.tripLeg = async (secs = 170) => { // one stage by robot, then the dark screen if there is one
  const from = W.town.id || 'motorway', T = W.town; let r; sim.rest();
  if (from === 'motorway') { const w = c.w, e = w.edge; if (w.s < e.to - 2500 && w.s > e.from + 1200) { const p = T.point(e, 1, e.to - 1800, T.laneLat(e, 0)); W.free.w = null; Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: 25, vy: 0, r: 0 }); W.traffic.reset(c); } r = JSON.parse(wayBot(20, { keep: true })); r = { joined: r.joined, s: r.s, hits: r.hits, off: r.off, min: r.min }; } else r = tripRobot(secs);
  const seen = away() ? await dark() : []; sim.tick(3); return JSON.stringify({ from, r, seen, now: state() });
};
// Moves the car along the satnav's own route to just before its end, checking every street on the way, then lets it roll.
window.tripRobot = () => {
  const G = W.gps, T = W.town, o = { wrongWay: 0, streets: 0 }, S = G.route?.steps || []; for (const s of S) { o.streets++; if (s.edge.oneway && s.sense < 0) o.wrongWay++; } o.metres = Math.round(G.left); const L = S.at(-1); if (!L) return o;
  const d = G.dest, at = Math.max(1, (L.sense > 0 ? d.s : L.edge.len - d.s) - 45), p = T.point(L.edge, L.sense, at, T.laneLat(L.edge, 0)); W.free.w = null; Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: 8, vy: 0, r: 0 }); W.traffic.reset(c);
  for (let i = 0; i < 900 && !away() && W.town === T && G.dest === d; i++) { const w = c.w; c.vx = 8; if (w?.edge) { const q = T.point(w.edge, w.sense, w.s, T.laneLat(w.edge, 0)); Object.assign(c, { x: q.x, z: q.z, psi: q.psi }); } sim.tick(); } o.arrived = G.dest !== d; return o;
};
// The robot really drives to the edge of the city, from step k of the route on empty roads: await fromStep('castellon', -1, 30000)
window.fromStep = async (id, k, ms) => {
  await openPlace(id); const T = W.town, G = W.gps; W.traffic.setCount(0); G.go(Object.keys(T.places).find((q) => q.startsWith('to_')), c); sim.tick(3); const S = G.route.steps, s = S[k];
  if (s) { const p = T.point(s.edge, s.sense, Math.min(4, s.edge.len / 2), T.laneLat(s.edge, 0)); Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: 3, vy: 0, r: 0 }); W.free.w = null; sim.tick(2); }
  const tk = sim.tick, st = performance.now(), ev = new Map(), go = G.go; let n = 0, still = 0, why = '', r = '';
  sim.tick = (q = 1) => { if (away() || W.town !== T) why = 'reached the motorway'; else if (performance.now() - st > ms) why = 'time'; else if ((still = Math.abs(c.speed) < 0.05 ? still + 1 : 0) > 4000) why = 'stuck'; if (why) throw new Error(why); n++; tk(q); for (const e of W.crash.events) { const b = e.b === c ? e.a : e.b, l = b ? `${b.x | 0},${b.z | 0} ${b.path ? 'car' : ''}` : 'wall'; ev.set(l, (ev.get(l) || 0) + 1); } };
  G.go = () => {}; try { r = cityDrive([Object.keys(W.town.places).find((q) => q.startsWith('to_'))], 900); } catch (e) { r = e.message; } G.go = go; sim.tick = tk; sim.rest();
  return JSON.stringify([id, `${k}/${S.length}`, r, `${Math.round(n / 60)} s`, `${Math.round(G.left)} m left`, [c.x | 0, c.z | 0], c.w?.edge?.name, [...ev]]);
};
// From how many streets does the satnav find the motorway, and from where you come back in, the town hall?  await wayOut('castellon')
window.wayOut = async (id) => {
  await openPlace(id); const T = W.town, G = W.gps, o = { id, streets: 0, lost: [], longest: 0, big: 0 }; G.go('to_valencia' in T.places ? 'to_valencia' : 'to_castellon', c); o.way = [G.dest.edge.name, G.dest.edge.c, G.dest.edge.limit];
  T.edges.filter((e) => e.ok && e !== T.way.into && e !== T.way.edge).forEach((e, i) => { if (i % 6 || e.c > 6 && e.oneway) return; for (const s of e.oneway ? [1] : [1, -1]) { o.streets++; const r = G.plan({ edge: e, sense: s, s: 1, rem: e.len }); if (!r) o.lost.push([e.name, e.a.x | 0, e.a.z | 0]); else o.longest = Math.max(o.longest, r.cost | 0); } });
  const n = T.entry, w = T.where(n.x, n.z, n.psi); o.entry = [w.edge?.name, w.sense, T.isRoad(n.x, n.z)]; G.go(T.way.mid, c); const r = w.edge && G.plan({ edge: w.edge, sense: w.sense, s: w.s, rem: w.rem }); o.back = r ? Math.round(r.cost) : 'NO ROUTE'; o.lost = [o.lost.length, ...o.lost.slice(0, 5)]; o.other = T.way.more.map((e) => e.name); return JSON.stringify(o);
};
