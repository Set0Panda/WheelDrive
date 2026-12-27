// The motorway between Castellón and Valencia (AP-7, A-7 and V-21), from OpenStreetMap through
// tools/build-motorway.py. Two long one-way roads. Everything on them is measured as `s`, metres
// along, and `lat`, metres to the right of the line between the two right-hand lanes. It answers
// the same questions as js/town.js and js/city.js, so the rest of the game does not care.
import { wrap } from './town.js';
import { Traffic } from './traffic.js';
import { Hazards } from './hazards.js';
import { Crash } from './crash.js';
import { Gps, near, units } from './gps.js';
import { FreeDrive } from './free.js';
import { clamp } from './input.js';
import { TOWNS, townAt } from './places.js';

const LANE = 3.6, CELL = 40, REACH = 75, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const RAMP = 270, AUX = 5.4; // length of a slip road; where the extra lane beside it runs
const bend = (u) => AUX + 30 * (u / 260) ** 2; // how far a slip road has moved away after u metres
const NAMES = { 'AP-7': 'Autopista AP-7', 'A-7': 'Autovía A-7', 'V-21': 'Autovía V-21' };
export const SIDES = { apv: 0, apc: 1 }; // the two choices in the menu
const ENDS = [['valencia', 'Valencia'], ['castellon', 'Castellón']];

export class Motorway {
  constructor(d) {
    this.id = 'motorway'; this.real = true; this.source = d.source; this.nodes = []; this.zebras = []; this.parked = []; this.gaps = []; this.buildings = []; this.side = 0; this.grid = new Map();
    const spread = (l) => { const o = []; for (let i = 0; i < l.length; i += 2) for (let k = 0; k < l[i + 1]; k++) o.push(l[i]); return o; };
    this.edges = d.roads.map((r, i) => {
      const P = []; let x = 0, z = 0; for (let k = 0; k < r.pts.length; k += 2) { x += r.pts[k]; z += r.pts[k + 1]; P.push([x / 100, z / 100]); }
      const S = [0], H = []; for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
      for (let k = 0; k < P.length; k++) { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)]; H.push(Math.atan2(b[0] - a[0], b[1] - a[1])); }
      const n = spread(r.n), sum = [0]; for (const v of n) sum.push(sum.at(-1) + v); const wide = n.map((_, k) => { const a = Math.max(0, k - 6), b = Math.min(n.length, k + 7); return (sum[b] - sum[a]) / (b - a); }); // a lane opens or closes over 130 m
      const limit = spread(r.limit), slips = r.slips.map(([kind, s, ref, name]) => ({ kind, s, ref, name, edge: null })), e = { id: i, i, name: ENDS[i][1], pts: P, cum: S, H, wide, limit, ref: spread(r.ref), gap: r.gap, slips, land: r.land, bridges: r.bridges, from: r.from, to: r.to, len: S.at(-1), oneway: 1, half: 6, hw: 6, lw: LANE, trim: [0, 0], stops: { 1: [], '-1': [] }, zebras: [], c: 5, ok: true };
      for (const q of slips) q.edge = e; e.a = { id: `a${i}`, x: P[0][0], z: P[0][1], ends: [] }; e.b = { id: `b${i}`, x: P.at(-1)[0], z: P.at(-1)[1], ends: [] };
      for (let k = 1; k < P.length; k++) { const [a, b] = [P[k - 1], P[k]]; for (let X = Math.floor((Math.min(a[0], b[0]) - REACH) / CELL); X <= (Math.max(a[0], b[0]) + REACH) / CELL; X++) for (let Z = Math.floor((Math.min(a[1], b[1]) - REACH) / CELL); Z <= (Math.max(a[1], b[1]) + REACH) / CELL; Z++) { const key = X * 65536 + Z; let l = this.grid.get(key); if (!l) this.grid.set(key, l = []); l.push(i, k); } }
      return e;
    });
    const all = this.edges.flatMap((e) => e.pts), xs = all.map((p) => p[0]), zs = all.map((p) => p[1]), lo = (l) => l.reduce((a, b) => Math.min(a, b)), hi = (l) => l.reduce((a, b) => Math.max(a, b)); this.bounds = [lo(xs) - 200, hi(xs) + 200, lo(zs) - 200, hi(zs) + 200];
  }

  face(id) { this.side = SIDES[id] ?? 0; } // which way this drive goes
  get start() { const e = this.edges[this.side]; return { edge: e, sense: 1, s: e.slips[0].s - 200 }; } // on a slip road, so that you begin by joining
  get places() { const e = this.edges[this.side], o = {}; e.slips.forEach((q, i) => { if (q.kind === 'x' && q.ref) o[`x${i}`] = [`la salida ${q.ref}, ${q.name}`, `Exit ${q.ref}: ${this.townOf(q) ? TOWNS[this.townOf(q)].name : q.name}`, e, q.s]; }); o.end = [e.name, `${e.name}, the end of the motorway`, e, e.to]; return o; }

  // ---- along the road
  seg(e, s) { let k = clamp(Math.floor(s / 10), 1, e.cum.length - 1); while (k > 1 && e.cum[k - 1] > s) k--; while (k < e.cum.length - 1 && e.cum[k] < s) k++; return k; }
  along(e, s) { const k = this.seg(e, s), t = (s - e.cum[k - 1]) / (e.cum[k] - e.cum[k - 1]), a = e.pts[k - 1], b = e.pts[k]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, e.H[k - 1] + wrap(e.H[k] - e.H[k - 1]) * clamp(t, 0, 1)]; }
  point(e, sense, s, lat) { const [x, z, psi] = this.along(e, s); return { x: x - Math.cos(psi) * lat, z: z + Math.sin(psi) * lat, psi }; }
  wide(e, s) { const k = clamp(s / 10, 0, e.wide.length - 1.001), i = Math.floor(k); return e.wide[i] + (e.wide[i + 1] - e.wide[i]) * (k - i); }
  lanes(e, s) { return Math.floor(this.wide(e, s) + 0.03); }
  count(e) { return 2; }
  laneLat(e, k) { return LANE / 2 - LANE * k; }
  aux(e, s) { let a = 0; for (const q of e.slips) { const d = s - q.s; if (q.kind === 'x' ? d > -330 && d <= 0 : d >= 0 && d < 370) a = Math.max(a, q.kind === 'x' ? clamp((d + 330) / 70, 0, 1) : clamp((370 - d) / 70, 0, 1)); } return a; } // the extra lane before an exit and after an entry: 0 to 1
  ramp(e, s) { for (const q of e.slips) { const u = q.kind === 'x' ? s - q.s : q.s - s; if (u > 0 && u <= RAMP) return { q, u, lat: bend(u) }; } return null; }
  left(e, s) { return LANE - LANE * this.wide(e, s); } // where the left-hand lane ends
  inner(e, s) { return this.left(e, s) - 1; }
  outer(e, s) { return 6.1 + 2.3 * this.aux(e, s); }
  rails(e, s) { // where the barriers stand: the central reservation, the right-hand side, both sides of a slip road
    const o = this.outer(e, s), r = this.ramp(e, s), out = [['mid', this.inner(e, s) - 0.35]]; if (!r) return [...out, ['main', o + 0.5]]; if (r.lat - 3.8 > o + 0.9) out.push(['main', o + 0.5], ['gore', r.lat - 3.8]); out.push(['ramp', r.lat + 3.8]); return out;
  }
  limitAt(e, s, w) { return w?.slip ? w.slip.q.kind === 'x' ? (w.slip.u > 60 ? 60 : 80) : 80 : e.limit[clamp(Math.floor(s / 10), 0, e.limit.length - 1)]; }
  street(e, s) { return NAMES[e.ref[clamp(Math.floor(s / 10), 0, e.ref.length - 1)]] || 'Autopista'; }
  dir(e) { return e.H.at(-1); }
  dest(e) { return e.b; }
  exits() { return []; }
  clear() { return true; }

  // ---- where is a point?
  locate(e, x, z) { // nearest place on one of the two roads
    const l = this.grid.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)); let best = null, D = Infinity; if (!l) return null;
    for (let j = 0; j < l.length; j += 2) { if (l[j] !== e.i) continue; const k = l[j + 1], a = e.pts[k - 1], b = e.pts[k], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez), t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / L / L, 0, 1), dx = x - a[0] - ex * t, dz = z - a[1] - ez * t, d = Math.hypot(dx, dz); if (d < D) { D = d; best = [k, t, L, (ez * dx - ex * dz) / L]; } }
    if (!best) return null; const [k, t, L, w] = best; return { s: e.cum[k - 1] + L * t, lat: -w, psi: e.H[k - 1] + wrap(e.H[k] - e.H[k - 1]) * t };
  }
  out(e, q) { // metres outside the asphalt, 0 on it
    const r = this.ramp(e, q.s), main = Math.max(this.inner(e, q.s) - q.lat, q.lat - this.outer(e, q.s), 0); return r ? Math.min(main, Math.max(0, Math.abs(q.lat - r.lat) - 3.4)) : main;
  }
  where(x, z, psi) {
    let best = null, score = 30; for (const e of this.edges) { const q = this.locate(e, x, z); if (!q) continue; const o = this.out(e, q) + (Math.cos(psi - q.psi) < 0 ? 0.6 : 0); if (o < score) { score = o; best = [e, q]; } }
    if (!best) return {}; const [e, q] = best, r = this.ramp(e, q.s), slip = r && q.lat > this.outer(e, q.s) - 1.2 && Math.abs(q.lat - r.lat) < 6 ? r : null;
    return { edge: e, sense: 1, dir: q.psi, psi: q.psi, s: q.s, u: q.s, lat: q.lat, rem: e.len - q.s, dest: e.b, slip, lane: clamp(Math.floor((LANE - q.lat) / LANE), 0, Math.max(0, this.lanes(e, q.s) - 1)) };
  }
  isRoad(x, z, more = 0) { return this.edges.some((e) => { const q = this.locate(e, x, z); return q && this.out(e, q) <= more; }); }

  over(w) { // has this drive left the motorway? { exit } or { city }
    if (!w?.edge) return null; if (w.slip?.q.kind === 'x' && w.slip.u > 185) return { exit: w.slip.q, w }; if (w.s > w.edge.to - 40) return { city: ENDS[w.edge.i][0], name: ENDS[w.edge.i][1], w }; return null;
  }
  next(q) { const e = q.edge, i = e.slips.find((o) => o.kind === 'i' && o.s > q.s) || e.slips[0], s = i.s - 200, r = this.ramp(e, s), p = this.point(e, 1, s, r.lat); return { ...p, psi: p.psi + Math.atan(60 * 200 / 67600) }; } // back on at the junction after exit q
  ahead(w, goal) { // "Skip ahead": to the last junction before the satnav's exit, or the hard shoulder about 2 km before it when there is none nearby
    const e = w?.edge; if (!e || goal?.edge !== e || w.slip?.q.kind === 'x' || goal.s - w.s < 6000) return null;
    const i = e.slips.filter((o) => o.kind === 'i' && o.s < goal.s - 1800).at(-1); if (i && goal.s - i.s < 3800) return this.next({ edge: e, s: i.s - 1 });
    const clear = (s) => { for (let d = -60; d <= 480; d += 20) if (this.aux(e, s + d) || this.ramp(e, s + d)) return false; return true; };
    for (let s = goal.s - 2300; s > goal.s - 4300; s -= 50) if (clear(s)) return this.point(e, 1, s, this.outer(e, s) - 1.2); return null;
  }
  get way() { return this.side ? 'apc' : 'apv'; }
  townOf(q) { return townAt(q.edge.i ? 'apc' : 'apv', q.ref); } // the real town behind an exit, if the game has it
  placeOf(id) { const i = this.edges[this.side].slips.findIndex((q) => q.kind === 'x' && this.townOf(q) === id); return i < 0 ? 'end' : `x${i}`; } // the satnav's name for the way to a town
  entryFrom(id, goal) { // on the slip road by that town, and before the exit you are going to
    const l = this.edges[this.side].slips, at = l.find((q) => q.kind === 'x' && this.townOf(q) === id); if (!at) return this.entry; const to = l.find((q) => q.kind === 'x' && q.s > at.s && this.townOf(q) === goal), on = l.filter((q) => q.kind === 'i' && (!to || q.s < to.s - 1200)), i = on.find((q) => q.s > at.s) || on.at(-1); return this.next({ edge: at.edge, s: i.s - 1 });
  }
  // A car that rolls in from a town: already on the motorway where the town's own map has it, else on the slip road.
  enter(id, goal, main, lane, off) {
    const e = this.edges[this.side], l = e.slips; if (!main) { const p = this.entryFrom(id, goal), k = clamp(off, -1, 1); return { x: p.x - Math.cos(p.psi) * k, z: p.z + Math.sin(p.psi) * k, psi: p.psi }; }
    const at = l.find((q) => q.kind === 'x' && this.townOf(q) === id), i = at && l.find((q) => q.kind === 'i' && q.s > at.s), s = i ? i.s + 400 : e.from + 60; return this.point(e, 1, s, this.laneLat(e, Math.min(lane, this.lanes(e, s) - 1)) + clamp(off, -1, 1));
  }
  get entry() { const g = this.start, r = this.ramp(g.edge, g.s), p = this.point(g.edge, 1, g.s, r.lat); return { ...p, psi: p.psi + Math.atan(60 * r.u / 67600) }; }
  asTrack() { return { halfWidth: 1e6, barrier: 1e9, length: 1, slopeAlong: () => 0, at: () => ({ x: 0, y: 0, z: 0, psi: 0 }), locate: () => ({ i: 0, s: 0, lat: 0, psi: 0, grade: 0, kerb: false, y: 0 }) }; }
}

// ---- other vehicles: they follow, overtake, move back to the right, join and leave
const NOBODY = { list: [], update() {}, reset() {}, hidden: () => true, call: () => false, take() {} };
const len = (c) => c.hl || 2.13;
export class MotorwayTraffic extends Traffic {
  constructor(town) { super(town); this.hz = new RoadEvents(town, this); this.people = NOBODY; }
  setCount(n) {
    this.count = n; const want = Math.min(40, n * 2); this.cars.length = Math.min(this.cars.length, want);
    while (this.cars.length < want) { const i = this.cars.length, lorry = i % 6 === 2; const c = { id: i, tint: i % 7, x: 0, z: 0, psi: 0, v: 0, a: 0, own: i % 5 < 3, want: lorry ? 23.6 + Math.random() * 1.6 : i % 9 === 4 ? 36.5 : 29.5 + Math.random() * 4.6, ...(lorry && { lorry: true, hl: 8.1, hw: 1.27 }) }; this.cars.push(c); this.spawn(c); }
  }
  reset(player) { this.time = 0; this.player = player; this.cars = []; player.w = this.town.where(player.x, player.z, player.psi); this.hz.reset(); this.fresh = true; this.scan(); this.setCount(this.count); this.fresh = false; }

  // How far along each road the player is.
  beside(e) { const P = this.player; if (P.w?.edge === e) return P.w.s; return this.town.locate(e, P.x, P.z)?.s ?? this.last?.[e.i] ?? e.from; }
  spawn(c) {
    const T = this.town, P = this.player, mine = P.w?.edge || T.edges[T.side], e = c.own ? mine : T.edges[1 - mine.i], at = this.beside(e), R = Math.random, near = (s, lane) => this.cars.some((o) => o !== c && o.path === e && !(o.s < -1) && Math.abs(o.s - s) < 16 + len(o) + len(c) + 0.7 * c.want && (o.lane === lane || o.move?.to === lane));
    let s = 0, lane = 0, ok = false; for (let i = 0; i < 40 && !ok; i++) {
      if (this.fresh) { s = at + (c.own ? -330 + R() * 1050 : -760 + R() * 1000); if (c.own && s - at > -70 && s - at < 90) continue; }
      else if (!c.own) s = at - 690 - R() * 90; else if (c.want > P.v + 2.5) s = at - 330 - R() * 90; else s = at + 660 + R() * 120;
      s = clamp(s, 20, e.len - 60); const n = T.lanes(e, s); lane = c.lorry ? 0 : Math.min(n - 1, Math.floor(R() ** 1.6 * n)); ok = !near(s, lane);
      const slip = !this.fresh && c.own && i === 0 && R() < 0.3 && e.slips.find((q) => q.kind === 'i' && q.s > at + 300 && q.s < at + 850); if (slip && !near(slip.s - 200, -1)) { s = slip.s - 210; lane = -1; ok = true; }
    }
    if (!ok) { s = clamp(at + (c.own ? 1700 : -1700) + c.id * 25, 20, e.len - 60); lane = 0; } // no room: out of sight, and try again
    Object.assign(c, { path: e, s, lane, lat: this.laneAt(e, lane, s), v: lane < 0 ? 19 : Math.min(c.want, T.limitAt(e, s) / 3.6) * 0.96, a: 0, ind: 0, hazard: false, loose: null, repaired: true, move: null, think: R() * 2, rate: 0, exit: null });
    if (lane >= 0 && R() < 0.3) c.exit = e.slips.find((q) => q.kind === 'x' && q.s > s + 450) || null; this.put(c);
  }
  laneAt(e, lane, s) { return lane >= 0 ? this.town.laneLat(e, lane) : this.town.ramp(e, s)?.lat ?? AUX; }
  put(c) { const e = c.path, [x, z, psi] = this.town.along(e, c.s), k = Math.cos(psi), q = Math.sin(psi); c.x = x - k * c.lat; c.z = z + q * c.lat; c.psi = psi - Math.atan2(c.rate || 0, Math.max(6, c.v)); c.w = { edge: e, sense: 1, s: c.s, u: c.s, lat: c.lat, lane: Math.max(0, c.lane), rem: e.len - c.s, dest: e.b, dir: psi, psi }; }

  scan() { // everything on each road, once per step
    const P = this.player, l = this.on = this.town.edges.map(() => []); for (const o of this.cars) if (o.path) l[o.path.i].push(o);
    if (P.w?.edge) l[P.w.edge.i].push({ me: true, s: P.w.s, lat: P.w.lat, v: P.vx || 0, hw: 0.95 });
    for (const V of this.hz.vans) l[V.e.i].push(V);
  }
  gap(c, lat, seen) { // the next thing in the way at that place across the road
    let D = Infinity, L = null; for (const o of seen) { if (o === c) continue; const d = o.s - c.s; if (d <= 0 && !(d > -3 && o.me) || d > 260 || Math.abs(o.lat - lat) > (o.hw || 0.9) + (c.hw || 0.9) + 0.3) continue; const g = d - len(o) - len(c); if (g < D) { D = g; L = o; } } return [D, L];
  }
  free(c, lane, seen, ease = 1) { // is there room beside us, and does nobody faster come from behind?
    const lat = this.laneAt(c.path, lane, c.s); return seen.every((o) => {
      if (o === c || Math.abs(o.lat - lat) > 2.5 && o.move?.to !== lane) return true; const d = o.s - c.s, g = Math.abs(d) - len(o) - len(c); return d > 0 ? g > 5 + c.v * 0.35 * ease + Math.max(0, c.v - o.v) * 3 : g > 5 + c.v * 0.3 * ease + Math.max(0, o.v - c.v) * 4.5;
    });
  }
  decide(c, seen) {
    const T = this.town, e = c.path, n = T.lanes(e, c.s), k = c.lane, go = (to, ease) => this.free(c, to, seen, ease) && (c.move = { from: c.lat, to, t: -1.4 });
    if (k < 0) { const r = T.ramp(e, c.s); if (!c.exit && (!r || r.q.kind === 'i' && r.u < 15) && T.aux(e, c.s) > 0.3) go(0, 0.6); return; }
    if (k > 0 && (k >= T.lanes(e, c.s + 480) || k >= n)) { go(k - 1, k >= T.lanes(e, c.s + 220) ? 0.2 : 0.8); return; }
    if (c.exit) { const d = c.exit.s - c.s; if (d < 25) c.exit = null; else if (d < 1300 && k > 0) { go(k - 1); return; } else if (d < 262 && k === 0) { go(-1); return; } else if (d < 500) return; }
    const [g, o] = this.gap(c, T.laneLat(e, k), seen), join = k === 0 && this.joining(c, seen);
    if (k + 1 < n && !(c.lorry && k > 0) && k + 1 < T.lanes(e, c.s + 400)) { if (join || o && o.v < c.want - 1.5 && g < 14 + c.v * 1.9) { if (go(k + 1)) return; } }
    if (k > 0 && !join) { const [G, O] = this.gap(c, T.laneLat(e, k - 1), seen); if (G > 60 + c.v * 2.2 || O && O.v > c.want - 0.5 && G > 40) go(k - 1, 1.6); } // keep right unless overtaking
  }
  joining(c, seen) { const T = this.town; return seen.find((o) => o !== c && o.lat > 3.5 && (o.me ? !this.player.w.slip || this.player.w.slip.q.kind === 'i' && this.player.w.slip.u < 70 : o.lane === -1 && !o.exit) && o.v > 8 && T.aux(c.path, o.s + 60) > 0 && o.s > c.s - 12 && o.s - c.s < 85); }

  drive(c, dt) {
    const T = this.town, e = c.path, P = this.player; if (c.loose) { this.wreck(c, dt); return; }
    const seen = this.on[e.i]; if ((c.think -= dt) <= 0 && !c.move && !c.hazard) { c.think = 0.5 + Math.random() * 0.4; this.decide(c, seen); }
    const M = c.move; let to = null; if (M) {
      if (M.t < 0 && M.t + dt >= 0 && !this.free(c, M.to, seen, 0.5)) c.move = null; else { M.t += dt; to = this.laneAt(e, M.to, c.s); if (M.t > 0 && M.from0 == null) M.from0 = c.lat; if (M.t >= 4.2) { c.lane = M.to; c.move = null; } } }
    const base = c.move && c.move.t > 0 ? c.move.from0 + (to - c.move.from0) * smooth(c.move.t / 4.2) : this.laneAt(e, c.lane, c.s), was = c.lat; c.lat = base; c.rate += ((c.lat - was) / dt - c.rate) * Math.min(1, dt * 6);
    // speed: what the driver wants, the limit, and whoever is in front
    let v0 = Math.min(c.want, T.limitAt(e, c.s + 40) / 3.6 * c.want / 33); const r = c.lane < 0 && T.ramp(e, c.s), Q = this.hz.slow; if (r && r.q.kind === 'x') v0 = Math.min(v0, 21 - r.u * 0.03); if (Q && Q.e === e && c.s > Q.s && c.s < Q.s + Q.len) v0 = Math.min(v0, Q.v);
    const brake = c.lorry ? 1.7 : 2.4, power = c.lorry ? 0.5 : 1.5, follow = (g, v, T0 = 1.35) => { const want = 3 + Math.max(0, c.v * T0 + c.v * (c.v - v) / (2 * Math.sqrt(power * brake))); return -power * (want / Math.max(0.6, g)) ** 2; };
    let a = c.v < v0 ? power * (1 - (c.v / v0) ** 4) : -Math.min(brake, 0.6 * (c.v - v0) + 0.1), pull = 0; const [g, o] = this.gap(c, c.lat, seen); if (o) pull = follow(g, o.v); if (to != null && M?.t > 0) { const [h, q] = this.gap(c, to, seen); if (q) pull = Math.min(pull, follow(h, q.v, 0.9)); }
    if (c.lane === 0 && !c.move) { const j = this.joining(c, seen); if (j && j.s > c.s + 2) pull = Math.min(pull, Math.max(-1.6, follow(Math.max(2, j.s - c.s - len(c) - len(j)), Math.max(j.v, c.v - 4), 0.8))); } // leave room for someone who is joining
    if (c.lane < 0 && !c.exit && !c.move) { const q = e.slips.find((i) => i.kind === 'i' && c.s > i.s - RAMP - 5 && c.s < i.s + 340); if (q) pull = Math.min(pull, follow(q.s + 325 - c.s, 0, 0.3)); }
    if (c.lane > 0 && !c.move && T.lanes(e, c.s + 300) <= c.lane) { let d = 0; while (d < 300 && T.lanes(e, c.s + d) > c.lane) d += 10; pull = Math.min(pull, follow(d + 6, c.v * 0.5, 0.4)); c.squeeze = d < 200; } else c.squeeze = false; // the lane ends: slow down until there is a gap
    for (const q of seen) if (q.squeeze && q.lane === c.lane + 1 && q.s > c.s + 2 && q.s - c.s < 70) pull = Math.min(pull, Math.max(-1.8, follow(Math.max(2, q.s - c.s - len(c) - len(q)), q.v, 0.8))); // and the next lane lets one in
    a = Math.max(-8.5, a + pull); c.a += (a - c.a) * Math.min(1, dt * 8); c.v = Math.max(0, c.v + c.a * dt); c.s += c.v * dt;
    const turn = M ? Math.sign(to - (M.from0 ?? M.from)) : 0; c.ind = c.move ? turn : c.lane < 0 && c.exit && r ? 1 : c.lane < 0 && !c.exit && T.aux(e, c.s) > 0 ? -1 : 0;
    c.hazard = c.hazard ? c.v < 17 && c.a < 0.6 : c.a < -2.6 && c.v < 24 && c.v > 3; // hazard lights warn those behind when traffic suddenly slows
    this.put(c); const d = c.s - this.beside(e), gone = c.lane < 0 && r && r.q.kind === 'x' && r.u > 262 || c.s > e.len - 40; if (gone || (c.own ? d < -470 || d > 860 : d > 330 || d < -880)) this.spawn(c);
  }
  wreck(c, dt) { const L = c.loose, w = this.town.locate(c.path, c.x, c.z); L.t += dt; c.ind = 0; c.a = -1; c.hazard = true; if (w) { c.s = w.s; c.lat = w.lat; } const d = Math.hypot(c.x - this.player.x, c.z - this.player.z); if (L.t > 12 && d > 160) this.spawn(c); }
  update(dt) {
    this.time += dt; const P = this.player; P.w = this.town.where(P.x, P.z, P.psi); P.v = P.speed ?? P.v; if (P.w.edge) { const o = this.town.edges[1 - P.w.edge.i], q = this.town.locate(o, P.x, P.z); this.last = []; this.last[P.w.edge.i] = P.w.s; if (q) this.last[o.i] = q.s; }
    this.scan(); for (const c of this.cars) this.drive(c, dt); this.hz.update(dt);
  }
}

// ---- things that happen on a motorway: somebody broken down on the hard shoulder, and traffic that suddenly slows
class RoadEvents extends Hazards {
  reset() { this.riders = []; this.vans = []; this.fallen = []; this.out = this.now = this.slow = null; this.log.length = 0; const lots = this.traffic.risk > 1; this.jamT = lots ? 45 + Math.random() * 40 : 150 + Math.random() * 200; this.vanT = lots ? 4 : 30 + Math.random() * 150; }
  clear() { this.now = null; }
  block() { return null; }
  ahead() { return null; }
  tow(P) { this.vans = this.vans.filter((V) => Math.hypot(V.x - P.x, V.z - P.z) > 60); }
  update(dt) {
    const TR = this.traffic, T = this.town, P = TR.player, w = P.w; this.slide(dt); if (!TR.risk || !w?.edge) { if (!TR.risk) { this.vans = []; this.slow = null; } return; } const e = w.edge;
    this.vans = this.vans.filter((V) => V.e === e && V.s > w.s - 380);
    if ((this.vanT -= dt) <= 0) { this.vanT = TR.risk > 1 ? 25 : 260; const s = w.s + 900 + Math.random() * 900; if (this.vans.length < TR.risk && s < e.to - 500 && [-60, 0, 60, 200].every((d) => !T.aux(e, s + d) && !T.ramp(e, s + d)) && !this.vans.some((V) => Math.abs(V.s - s) < 300)) { const p = T.point(e, 1, s, 4.98); this.vans.push({ id: this.vanId = (this.vanId || 0) + 1, van: true, hl: 2.45, hw: 0.98, v: 0, e, sense: 1, s, lat: 4.98, x: p.x, z: p.z, psi: p.psi }); } }
    if (this.slow) { const Q = this.slow; Q.t += dt; if (Q.t > Q.last || w.s > Q.s + Q.len + 60) this.slow = null; } // the queue dissolves by itself
    else if (TR.count && P.speed > 19 && (this.jamT -= dt) <= 0) { this.jamT = (TR.risk > 1 ? 50 : 330) + Math.random() * (TR.risk > 1 ? 60 : 240); if (w.s + 1500 < e.to) this.slow = { e, s: w.s + 480, len: 420, v: 9 + Math.random() * 5, t: 0, last: 24 }; }
  }
}

// ---- free drive on a motorway, with the advice an instructor would give
export class MotorwayFree extends FreeDrive {
  start(car) { const g = this.town.start, r = this.town.ramp(g.edge, g.s), p = this.town.point(g.edge, 1, g.s, r.lat); this.w = null; this.car = car; this.exam.car = car; this.exam.ind = 0; this.safe = { ...p, psi: p.psi + Math.atan(60 * r.u / 67600) }; this.t = {}; this.tips = {}; this.tip = null; }
  update(dt, ctl) {
    const c = this.car, T = this.town, w = T.where(c.x, c.z, c.psi), was = this.w, TR = this.traffic; this.w = w; this.exam.cancelInd(ctl.steer); if (!w.edge) return; const e = w.edge, kmh = c.speed * 3.6;
    const s = w.s, ok = c.vx > 1 && T.out(e, w) < 0.5 && Math.abs(wrap(c.psi - w.psi)) < 0.35; if (ok) this.safe = w.slip ? { ...T.point(e, 1, s, w.slip.lat), psi: w.psi + Math.atan(60 * w.slip.u / 67600) * (w.slip.q.kind === 'x' ? -1 : 1) } : T.point(e, 1, s, T.outer(e, s) - 1.2); // on the hard shoulder, out of everybody's way
    const lane = !w.slip && w.lat < LANE, seen = TR.on?.[e.i] || [], near = (k, secs, on) => { this.t[k] = on ? (this.t[k] || 0) + dt : 0; return this.t[k] > secs; }, say = (k, text, again = 90) => { if (TR.time > (this.tips[k] ?? -1)) { this.tips[k] = TR.time + again; this.tip = text; this.t[k] = 0; } };
    let g = Infinity, L = null; for (const o of seen) if (!o.me && o.s > s && Math.abs(o.lat - w.lat) < 1.9) { const d = o.s - s - len(o) - 2.1; if (d < g) { g = d; L = o; } }
    const clearRight = w.lane > 0 && seen.every((o) => o.me || Math.abs(o.lat - T.laneLat(e, w.lane - 1)) > 1.9 || o.s < s - 45 || o.s > s + 150);
    if (w.slip?.q.kind === 'i' && w.slip.u < 150) say('join', 'Speed up on the slip road, indicate left, and join when there is a gap.', 400);
    if (near('right', 9, lane && kmh > 70 && clearRight)) say('right', 'Keep right: the left lanes are for overtaking.');
    if (near('close', 2, lane && kmh > 60 && g < c.speed * 0.95 && L && L.v > c.speed - 6)) say('close', 'Too close. Leave at least two seconds to the vehicle in front.', 45);
    if (near('slow', 7, lane && kmh > 8 && kmh < 58 && g > 90 && s - e.from > 1200)) say('slow', 'The minimum on a motorway is 60 km/h, unless traffic is slow.');
    if (this.exam.ind && lane && was?.edge === e && kmh > 40) { if (was.lane !== w.lane || was.lat >= LANE) this.moved = true; if (this.moved && Math.abs(w.lat - T.laneLat(e, w.lane)) < 0.6) { this.moved = false; this.exam.ind = 0; this.exam.indT = 0; } } else this.moved = false; // the arrow goes off by itself once you are in the new lane
    const Q = TR.hz.slow; if (Q && Q.e === e && Q.s - s < 330 && Q.s - s > 40 && Q.t > 2 && kmh > 60) say('queue', 'Traffic is slowing ahead. Ease off, and switch on your hazard lights to warn others.', 60);
    if (was?.edge === e && !w.slip && lane && was.lane !== w.lane && was.lat < LANE && kmh > 40) { const side = Math.sign(was.lane - w.lane); if (this.exam.ind !== side && TR.time > (this.said || 0)) { this.said = TR.time + 20; this.tip = 'Indicate before you change lane.'; } }
  }
  safeAt(p) { this.safe = p; }
}

// ---- the satnav: exits instead of turns
const far = (d) => near(d, 50);
export class MotorwayGps extends Gps {
  get places() { return this.town.places; }
  street(e) { return this.town.street(e, this.s || 0); }
  spot(id) { const [es, en, edge, s] = this.places[id], q = edge.slips.find((o) => o.s === s), p = this.town.point(edge, 1, q ? s + 60 : s, q ? bend(60) : 1.8); return { id, es, en: en.replace(', the end of the motorway', ''), edge, s, slip: q, x: p.x, z: p.z }; }
  go(id, car) { this.told = {}; this.roam = id === 'random'; this.pause = 0; this.next = null; if (this.roam) { const w = car && this.town.where(car.x, car.z, car.psi), ids = Object.keys(this.places).filter((k) => this.places[k][3] > (w?.s || 0) + 2500); id = ids[Math.floor(Math.random() * ids.length)] || 'end'; } this.dest = this.places[id] ? this.spot(id) : null; this.fresh = !!this.dest; }
  update(dt, car, w) {
    if (w?.edge) this.s = w.s; if (this.pause > 0) { if ((this.pause -= dt) <= 0) { if (this.roam) this.go('random', car); else this.dest = null; } return; }
    const D = this.dest; if (!D) { this.next = null; return; } if (!w.edge || w.edge !== D.edge) return; const d = this.left = D.s - w.s, name = this.town.street(w.edge, w.s);
    if (this.fresh) { this.fresh = false; this.onSay(`Vamos a ${D.es}.`, this.going); }
    const tell = (k, es, en) => { if (!this.told[k]) { this.told[k] = true; this.onSay(es, en); } }, set = (icon, es, en, m) => { this.next = { icon, es, en, d: m }; };
    if (!D.slip) { set('up', `Siga por la ${name} hasta ${D.es}.`, `Stay on the motorway to ${D.en}, ${far(Math.max(0, d))}`, d); if (d < 2000) tell('end', `En dos kilómetros, la autopista termina en ${D.es}.`, `The motorway ends in about ${units.mph ? 'a mile' : 'two kilometres'}, at ${D.en}.`); return; }
    const mine = w.slip?.q === D.slip; if (mine) { tell('there', 'Ha tomado la salida correcta.', 'That is the right exit.'); set('pin', 'Ha llegado a su salida.', `You have arrived: ${D.en}`, 0); return; }
    if (d < -25) { this.onSay('Se ha pasado la salida. No dé marcha atrás.', 'You missed the exit. Do not reverse. Carry on to the next one.'); set('up', 'Se ha pasado la salida.', 'You missed the exit. Never stop or reverse: carry on to the next one', null); this.pause = 7; return; }
    if (d > 2100) { set('up', `Siga por la ${name}.`, `Stay on the ${name.split(' ').pop()} for ${far(d)}, then exit ${D.slip.ref}`, d); return; }
    if (d > 520) tell('far', `En dos kilómetros, tome la salida ${D.slip.ref}, ${D.slip.name}. Colóquese en el carril derecho.`, `In about ${units.mph ? 'a mile' : 'two kilometres'}, take exit ${D.slip.ref}. Move into the right lane.`); else if (d > 60) tell('near', `En quinientos metros, tome la salida ${D.slip.ref}.`, `In 500 ${units.mph ? 'yards' : 'metres'}, take exit ${D.slip.ref}.`);
    set('keepRight', `Tome la salida ${D.slip.ref}, ${D.slip.name}.`, d < 330 ? `Take exit ${D.slip.ref} now: indicate and move into the extra lane` : `In ${far(d)}, take exit ${D.slip.ref}: ${D.slip.name}. Get into the right lane`, Math.max(0, d));
  }
  line(car) {
    const D = this.dest, w = this.town.where(car.x, car.z, car.psi); if (!D || w.edge !== D.edge || !w.edge) return null; const T = this.town, e = w.edge, P = [[car.x, car.z]], add = (s, lat) => { const p = T.point(e, 1, s, lat); P.push([p.x, p.z]); };
    for (let s = w.s + 30; s < Math.min(D.s, w.s + 1500); s += 30) add(s, 0); if (D.slip && D.s < w.s + 1500) for (let u = 0; u <= RAMP; u += 30) if (D.s + u > w.s) add(D.s + u, bend(u)); return P;
  }
  mark() { const D = this.dest, d = this.left; if (!D?.slip || !(d > -20 && d < 1300)) return null; const p = this.town.point(D.edge, 1, D.s + 30, bend(30)); return { x: p.x, z: p.z, more: 1.6 }; }
  draw(g, car, cars, o) { super.draw(g, car, cars, { ...o, k: o.k * 0.36 }); }
  streets(g, car, at, k, dark) {
    const T = this.town, stroke = (P, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const p of P) g.lineTo(...at(p[0], p[1])); g.stroke(); };
    for (const e of T.edges) { const q = T.locate(e, car.x, car.z); if (!q) continue; const main = [], a = Math.max(0, q.s - 900), b = Math.min(e.len, q.s + 1100); for (let s = a; s <= b; s += 25) { const p = T.point(e, 1, s, 0); main.push([p.x, p.z]); }
      for (const l of e.slips) if (l.s > a - RAMP && l.s < b) stroke(Array.from({ length: 10 }, (_, i) => { const u = i * 30, p = T.point(e, 1, clamp(l.kind === 'x' ? l.s + u : l.s - u, 0, e.len), bend(u)); return [p.x, p.z]; }), Math.max(4, 7 * k), dark ? '#51636f' : '#82919c'); stroke(main, Math.max(7, 12 * k), dark ? '#7c8f9b' : '#c9b26a'); }
  }
  names(g, car, at, S, H = S) {
    super.names(g, car, at, S, H); g.font = 'bold 24px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const e of this.town.edges) { const q = this.town.locate(e, car.x, car.z); if (!q || Math.cos(car.psi - q.psi) < 0) continue; for (const l of e.slips) if (l.kind === 'x' && l.ref && Math.abs(l.s - q.s) < 1200) { const p = this.town.point(e, 1, l.s + 200, 75), [x, y] = at(p.x, p.z); if (x < 50 || x > S - 50 || y < 40 || y > H - 60) continue; const w = g.measureText(l.ref).width + 18; g.fillStyle = '#0b4ea2'; g.beginPath(); g.roundRect(x - w / 2, y - 17, w, 34, 5); g.fill(); g.fillStyle = '#fff'; g.fillText(l.ref, x, y + 1); } }
    g.textBaseline = 'alphabetic';
  }
}

// ---- barriers: worked out from the road wherever they are needed instead of being stored for 60 km
export class MotorwayCrash extends Crash {
  around(x, z) {
    const T = this.town, out = super.around(x, z);
    for (const e of T.edges) { const q = T.locate(e, x, z); if (!q || Math.abs(q.lat) > 60) continue; for (let j = -2; j <= 2; j++) { const s0 = (Math.round(q.s / 4) + j) * 4 - 2, s1 = s0 + 4; if (s0 < 0 || s1 > e.len) continue; const A = T.rails(e, s0), B = T.rails(e, s1);
      for (const [k, a] of A) { const b = B.find((r) => r[0] === k)?.[1]; if (b == null || Math.abs((a + b) / 2 - q.lat) > 14) continue; const p = T.point(e, 1, s0, a), r = T.point(e, 1, s1, b); out.push({ x: (p.x + r.x) / 2, z: (p.z + r.z) / 2, psi: Math.atan2(r.x - p.x, r.z - p.z), hl: Math.hypot(r.x - p.x, r.z - p.z) / 2 + 0.05, hw: 0.17, im: 0, ii: 0, vX: 0, vZ: 0, r: 0 }); } } }
    return out;
  }
  sight(x, z, dx, dz, far) { return Number.isFinite(x + z + dx + dz + far) ? far : 0; } // nothing here is tall enough to hide the car
}
