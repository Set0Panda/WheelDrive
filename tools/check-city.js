// Checks a real city: geometry, routes, traffic, and a robot that follows the satnav
// through the simulated G29. On the game page's console:
//   await import('/tools/check-city.js'); await openCity('castellon'); cityFacts(); cityTraffic(60); cityDrive(['p1'], 120)
await import('/tools/simulate.js');
const W = window.wheeldrive, f = sim.fake, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pedal = (gas, brake) => { f.axes[2] = 1 - 2 * Math.max(0, Math.min(0.8, gas)); f.axes[5] = 1 - 2 * Math.max(0, Math.min(1, brake)); };

window.openCity = async (id, { traffic = '15', sky = 'clear', time = 'day', dest = 'none' } = {}) => { const S = W.input.settings; Object.assign(S, { city: id, dest, traffic, gearbox: 'auto', citySteer: 'light' }); Object.assign(S.scene, { time, sky, lamps: 'auto' }); sim.rest(); sim.tick(); document.getElementById('bHome').click(); document.getElementById('bFree').click(); await W.startFree(); sim.rest(); sim.tick(10); return W.mode; };

window.cityFacts = () => {
  const T = W.town, o = { wallsOnRoad: 0, walls: 0, parkedOnLane: 0, treesOnRoad: 0, routes: 0, noRoute: 0, wrongWay: 0, banned: 0, deadEnds: 0 };
  const box = (b) => { o.walls++; if (T.isRoad(b[0], b[1], -0.3)) o.wallsOnRoad++; }; for (const b of W.world.town.walls) box(b);
  for (const p of T.parked) { const l = T.near(p.x, p.z); for (let j = 0; j < l.length; j += 2) { const e = l[j], a = e.pts[l[j + 1] - 1], b = e.pts[l[j + 1]], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1, t = Math.max(0, Math.min(1, ((p.x - a[0]) * ex + (p.z - a[1]) * ez) / L / L)); if (Math.hypot(p.x - a[0] - ex * t, p.z - a[1] - ez * t) < e.half + 0.6) { o.parkedOnLane++; break; } } }
  o.inTheWay = W.world.town.solid.filter(([x, z, r]) => !T.clear(x, z, 0.92 + r)).length;
  o.polesOnRoad = W.world.town.poles.filter(([x, z]) => T.isRoad(x, z)).length;
  for (const e of T.edges) for (const s of e.oneway ? [1] : [1, -1]) if (e.ok && !T.exits(T.dest(e, s), 0, e).length) o.deadEnds++;
  const ids = Object.keys(T.places), from = T.edges.filter((e, i) => e.ok && i % 23 === 0), t0 = performance.now(); let worst = 0;
  for (const id of ids) { W.gps.go(id, W.car); for (const e of from) { const t = performance.now(), r = W.gps.plan({ edge: e, sense: 1, s: Math.min(5, e.len / 2) }); worst = Math.max(worst, performance.now() - t); o.routes++; if (!r) { o.noRoute++; continue; } let prev = e; for (const q of r.steps) { if (q.edge.oneway && q.sense < 0) o.wrongWay++; if (q.node.ban.some((b) => b[0] === prev && b[1] === q.edge && !b[2])) o.banned++; prev = q.edge; } } }
  W.gps.go('none'); o.msPerRoute = +((performance.now() - t0) / o.routes).toFixed(2); o.slowestMs = +worst.toFixed(1); return o;
};

window.cityTraffic = (secs) => { // stand still and watch
  const TR = W.traffic, o = { overlaps: 0, onRed: 0, metres: 0, stuck: 0, respawns: 0 }; pedal(0, 0.5); const was = new Map();
  for (let i = 0; i < secs * 30; i++) {
    TR.update(1 / 30); for (const c of TR.cars) { const q = was.get(c); if (q) { const d = Math.hypot(c.x - q.x, c.z - q.z); if (d > 6) o.respawns++; else o.metres += d; } if (c.path.turn && q && !q.turn) { const p = c.path.from, l = p.edge.stops[p.sense].at(-1); if (l?.kind === 3 && W.town.light(l, TR.time) === 'r' && l.s > p.edge.len - p.edge.trim[p.sense > 0 ? 1 : 0] - 6) o.onRed++; } was.set(c, { x: c.x, z: c.z, turn: !!c.path.turn }); }
    if (i % 15 === 0) for (const a of TR.cars) for (const b of TR.cars) if (a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 1.7) o.overlaps++;
  }
  o.stuck = TR.cars.filter((c) => c.stuck > 20).length; o.avgKmh = +(o.metres / secs / TR.cars.length * 3.6).toFixed(1); o.metres |= 0; return o;
};

window.cityDrive = (ids, secs) => { // follow the satnav, keeping to the lane, the lights and the car in front
  const c = W.car, T = W.town, G = W.gps, TR = W.traffic, out = [], t0 = performance.now();
  for (const id of ids) {
    if (performance.now() - t0 > 26000) break; G.go(id, c); const o = { id, to: G.dest?.es, start: 0, hits: [], offRoad: 0, said: [], secs: 0, arrived: false }; const say = G.onSay; G.onSay = (t) => { o.said.push(t); if (/llegado/.test(t)) o.arrived = true; };
    for (let i = 0; i < secs * 60 && W.mode === 'drive' && !o.arrived && performance.now() - t0 < 26000; i++) {
      let w = c.w?.edge ? c.w : T.where(c.x, c.z, c.psi); const p0 = G.planned; if (p0 && w.edge && p0.edge !== w.edge) w = { ...w, edge: p0.edge, sense: p0.sense, s: p0.edge.len }; /* mid-junction, facing another street: keep to the route */ const S = G.route?.steps || [], v = c.speed; if (!o.start) o.start = Math.round(G.left); let vt = 6.5;
      const lane = (e, s, rel) => { const n = T.count(e, s); return n > 1 && rel > 0.6 ? n - 1 : n > 1 && Math.abs(rel || 0) < 0.6 ? Math.min(w.lane || 0, n - 1) : 0; };
      const at = (d) => { if (!w.edge) return null; let s = w.s + d, e = w.edge, k = w.sense, j = 0; while (s > e.len - 0.1 && S[j]) { s -= e.len; e = S[j].edge; k = S[j].sense; j++; } return T.point(e, k, Math.min(Math.max(s, 0), e.len), T.laneLat(e, lane(e, k, S[j]?.rel))); };
      const t = at(2.6 + v * 0.42); if (t) { const rx = c.x - Math.sin(c.psi) * 1.36, rz = c.z - Math.cos(c.psi) * 1.36, a = wrap(Math.atan2(t.x - rx, t.z - rz) - c.psi), d = Math.hypot(t.x - rx, t.z - rz); f.axes[0] = Math.max(-1, Math.min(1, -Math.atan(5.12 * Math.sin(a) / d) / (Math.PI / 6) * W.input.cityLock(v, 900) / 900)); if (Math.abs(a) > 0.35) vt = 3; }
      for (const d of [6, 10, 15]) { const p = at(d), q = at(d + 3); if (p && q) { const a = Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - c.psi)); if (a > 0.5) vt = Math.min(vt, 3 + (d - 6) * 0.22); } }
      let stop = 99; if (w.edge) { for (const q of w.edge.stops[w.sense]) { const d = q.s - w.s - 2.6; if (d > -1 && q.kind === 3 && T.light(q, TR.time) !== 'g') stop = Math.min(stop, d); } for (const z of w.edge.zebras) if (z.peds.some((p) => p.on || p.wait && z.mid)) { const d = (w.sense > 0 ? z.s : w.edge.len - z.s) - w.s - 5; if (d > -1.5) stop = Math.min(stop, d); } }
      for (let d = 2; d < 14; d += 1.5) { const p = at(d); if (p) for (const b of [...TR.movers, ...TR.peds.filter((q) => q.on)]) if (Math.hypot(b.x - p.x, b.z - p.z) < 2.6) stop = Math.min(stop, d - 5.5); }
      vt = Math.min(vt, Math.sqrt(4 * Math.max(0, stop))); const e = vt - v; if (vt < 0.05) pedal(0, 0.4); else if (vt < 1.8 && e < 0.15) pedal(0, 0.09 - Math.min(0, e) * 0.3); else pedal(e > 0 ? 0.12 + e * 0.35 : 0, e < -0.4 ? -e * 0.16 : 0);
      sim.tick(); o.secs += 1 / 60; if (w.edge && w.edge.i + ',' + w.sense !== o.k) { o.k = w.edge.i + ',' + w.sense; (o.trail ??= []).push(`${w.edge.i}${w.sense < 0 ? '-' : ''}>${S[0] ? S[0].edge.i : '.'}:${S[0]?.rel.toFixed(1)}`); } if (!T.isRoad(c.x, c.z)) o.offRoad++; for (const q of W.crash.events) if (o.hits.length < 4) o.hits.push(`${q.v.toFixed(1)}m/s ${q.b?.path || q.a?.path ? `traffic(${(() => { const b = q.a?.path ? q.a : q.b, dx = b.x - c.x, dz = b.z - c.z, s = Math.sin(c.psi), k = Math.cos(c.psi); return `ahead ${(dx * s + dz * k).toFixed(1)} left ${(dx * k - dz * s).toFixed(1)} it ${b.v.toFixed(1)}m/s me ${v.toFixed(1)}${b.path.turn ? ' turning' : ''} stuck ${b.stuck | 0}`; })()})` : q.b?.tint != null || q.a?.tint != null ? 'parked' : 'solid'} at ${c.x | 0},${c.z | 0} ${w.edge?.name}`);
    }
    G.onSay = say; o.left = Math.round(G.left); o.secs |= 0; o.where = [c.x | 0, c.z | 0, c.w?.edge?.name]; o.said = o.said.length; if (o.arrived) delete o.trail; else o.trail = o.trail?.slice(-40).join(' '); out.push(o); if (!o.arrived) break; sim.tick(330);
  }
  return out;
};
window.frameMs = () => { const g = W.world.renderer.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < 40; i++) { sim.tick(); W.world.render(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); } return +((performance.now() - t) / 40).toFixed(1); };
window.cityTrips = (id, list, secs = 170) => (async () => { const r = []; for (const d of list) { await openCity(id); r.push(...cityDrive([d], secs).map((o) => [o.to, o.arrived || `${o.start}>${o.left}m`, o.secs, o.offRoad, o.hits, o.arrived ? '' : o.where])); } return JSON.stringify(r); })();
