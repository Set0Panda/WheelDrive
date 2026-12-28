// Other road users: cars that follow the lanes and give way, and pedestrians.
import { DIR, PSI, RING, mod4, wrap } from './town.js';
import { clamp } from './input.js';
import { Hazards } from './hazards.js';
import { Walkers } from './walkers.js';
import { overlap } from './crash.js';

const COUNT = 15, TAU = Math.PI * 2;
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const NORMAL = COUNT;
export const extra = (b) => (b.hl || 2.13) - 2.13; // how much further than a car it reaches, to the front and to the back
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, CAR = [-1.4, 0, 1.4], LONG = [-4.2, -2.8, -1.4, 0, 1.4, 2.8, 4.2], VAN = [-1.7, 0, 1.7];
export const spots = (b) => (!b.hl ? CAR : b.hl > 3 ? LONG : VAN); // points along its middle, for seeing what is in the way
const SIDE = (c) => (c.rider ? 2.4 : c.bus ? 2.35 : 2.05); // how far over they go to pass something blocking the lane
export class Traffic {
  setCount(n) { // more or fewer cars without starting again
    this.count = n; this.cars.length = Math.min(this.cars.length, n);
    while (this.cars.length < n) { const i = this.cars.length, c = { id: i, tint: i % 7, x: 0, z: 0, psi: 0, v: 0, a: 0, ...(i % 9 === 3 && { bus: true, hl: 5, hw: 1.25, top: 11 }) }; this.cars.push(c); this.spawn(c); }
  }
  constructor(town) { this.town = town; this.time = 0; this.cars = []; this.player = null; this.count = COUNT; this.risk = 0; this.hz = new Hazards(town, this); this.people = new Walkers(town, this); }
  get movers() { return [...this.cars, ...this.hz.riders, ...(this.hz.out ? [this.hz.out] : [])]; } // everything on wheels that moves by itself

  reset(player) {
    this.time = Math.random() * 38; this.player = player; this.cars = [];
    for (const z of this.town.zebras) z.peds = [];
    player.w = this.town.where(player.x, player.z, player.psi);
    this.setCount(this.count); this.hz.reset(); this.people.reset();
  }

  spawn(c) {
    if (c.src) { c.gone = true; return; } // a car that pulled out of a parking space goes home instead
    const T = this.town, P = this.player;
    for (let tries = 0; tries < 60; tries++) {
      const e = pick(T.edges); if ((c.rider || c.bus) && e.rural || c.bus && e.oneway) continue; const sense = e.oneway || pick([1, -1]), path = T.lanePath(e, sense, e.lanes === 2 && !c.rider ? pick([0, 1]) : 0), s = 4 + Math.random() * Math.max(1, path.len - 20);
      Object.assign(c, { loose: null, hazard: false, ease: 0, repaired: true, path, s, v: 5, a: 0, stuck: 0, waited: 0, ind: 0, next: null, pass: null, back: null, served: null, dwell: 0, side: 0, nx: 0, nz: 0 }); this.place(c);
      if (Math.hypot(c.x - P.x, c.z - P.z) > 70 && this.movers.every((o) => o === c || Math.hypot(o.x - c.x, o.z - c.z) > 14 + extra(o) + extra(c)) && !this.hz.vans.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 26 + extra(c))) break;
    }
    this.plan(c); c.w = T.where(c.x, c.z, c.psi);
  }

  sample(path, s) {
    const { pts, cum } = path; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]), a = pts[i - 1], b = pts[i];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])];
  }
  ahead(c, d) { const s = c.s + d; if (s <= c.path.len) return this.sample(c.path, s); return this.sample(c.next, Math.min(s - c.path.len, c.next.len)); }
  // ---- where in the lane: metres to the right of its middle, s metres along the path
  swing(c, s, now) { // now: where it is, pulling out over a few metres; otherwise the line it is heading for
    const p = c.path, o = c.out, V = c.pass; let r = 0; if (p.turn) return 0;
    if (o && o.path === p) r += o.S * (1 - smooth((s - o.s) / 8)); // coming out of a parking space
    if (V && V.e === p.edge && V.sense === p.sense) r -= SIDE(c) * (now ? clamp((c.s + (this.lead || 0) - c.over) / 5, 0, 1) : 1) * (1 - smooth((Math.abs(p.s0 + s - V.s) - 5.2 - extra(c)) / 8)); // round a van
    return r;
  }
  see(c, d, now) { const [x, z, psi] = this.ahead(c, d), r = c.pass || c.out ? (c.s + d <= c.path.len ? this.swing(c, c.s + d, now) : 0) : 0; return r ? [x - Math.cos(psi) * r, z + Math.sin(psi) * r, psi] : [x, z, psi]; }
  spot(c, d) { // a point of the car itself, also where it has just come from
    if (c.s + d >= 0) return c.s + d > c.path.len && !c.next ? this.sample(c.path, c.path.len) : this.see(c, d, true); let s = c.s + d;
    for (const B of c.back || []) { if (B.len + s >= 0) return this.sample(B, B.len + s); s += B.len; }
    const B = c.back?.at(-1) || c.path, [x, z, psi] = this.sample(B, 0); return [x + Math.sin(psi) * s, z + Math.cos(psi) * s, psi];
  }
  moved(c) { c.back = [c.path, ...(c.back || [])]; let l = 0; c.back = c.back.filter((p) => { const keep = l < 14; l += p.len; return keep; }); c.path = c.next; c.waited = 0; this.plan(c); } // on to the next piece of road
  // A corner is taken in one wide curve: each axle follows the average of the lane a few metres before and after it.
  axle(c, d, w) { let x = 0, z = 0, n = 0; for (let i = -3; i <= 3; i++) { const k = 4 - Math.abs(i), p = this.spot(c, d + w * i / 3); x += p[0] * k; z += p[1] * k; n += k; } return [x / n, z / n]; }
  pose(c, d = 0) { // where it is, or will be d metres further on
    const f = c.bus ? 2.95 : c.rider ? 0.55 : 1.35, b = c.bus ? -2.75 : -f, w = c.bus ? 4 : c.rider ? 2.6 : 4.2; this.lead = d; const [ax, az] = this.axle(c, f + d, w), [bx, bz] = this.axle(c, b + d, w), psi = Math.atan2(ax - bx, az - bz), r = c.side || 0;
    this.lead = 0; return { x: (ax + bx) / 2 - Math.cos(psi) * r + (c.nx || 0), z: (az + bz) / 2 + Math.sin(psi) * r + (c.nz || 0), psi };
  }
  place(c) {
    const { x, z, psi } = this.pose(c); c.x = x; c.z = z; c.psi = c.ease ? c.psi + wrap(psi - c.psi) * 0.06 : psi; if (c.ease) { c.x += c.from.x * c.ease; c.z += c.from.z * c.ease; } // cyclists keep to the right of the lane
  }

  // ---- never through each other: the last word on how fast a car may go, from the real outlines
  body(b, p = b, m = 0) { return { x: p.x, z: p.z, psi: p.psi, hl: (b.rider ? 0.8 : b.hl || 2.13) + m, hw: (b.rider ? 0.3 : b.hw || 0.9) + m * 0.6 }; }
  guard(c, near) {
    let free = Infinity; const reach = c.v * c.v / 8 + 1.2, ahead = {}; let m = 0.12; const at = (d) => (ahead[`${m},${d}`] ??= this.body(c, this.pose(c, d), m)), mine = c.hl || 2.13;
    for (const b of near) {
      if (c.eased === b || c.stuck > 5 && b.stuck > 5 && b.path && !b.loose && (c.stuck > 14 && Math.cos(b.psi - c.psi) < 0.7 || b.eased !== c && !this.yields(c, b))) { if (overlap(this.body(c, c, 0.12), this.body(b))) { c.eased = b; continue; } c.eased = null; } // wedged side by side: the one in front goes, the other waits until it is clear
      const L = mine + (b.hl || 2.13), away = Math.hypot(b.x - c.x, b.z - c.z); if (away > L + 1 + reach + (b.v + c.v) * 1.5) continue;
      m = c.stuck > 6 && b.path && !b.loose && Math.cos(b.psi - c.psi) < -0.3 ? Math.max(-0.2, 0.12 - (c.stuck - 6) * 0.06) : 0.12; // stood here for a while: they inch past with less to spare
      if (away < L + 1 + reach) { const o = this.body(b), now = overlap(this.body(c, c, m), o); let low = now?.depth || 0; for (let d = 0.4, was = 0; was < reach; was = d, d += 0.8) { const q = overlap(at(+d.toFixed(1)), o); if (!q) { low = 0; continue; } if (q.depth <= low) { low = q.depth; continue; } /* coming apart */ free = Math.min(free, was); break; } }
      if (!b.path || b.loose || b.fall || !(c.v + b.v > 0.8) || !b.next) continue; // where both will be in a moment: the one behind lets the other go first
      for (const t of [0.5, 1, 1.5]) if (overlap(at(+(Math.max(c.v, 1) * t).toFixed(1)), this.body(b, this.pose(b, b.v * t)))) { if (this.yields(c, b)) free = Math.min(free, Math.max(0, c.v * t - 1.2)); break; }
    }
    return free === Infinity ? Infinity : Math.sqrt(7 * Math.max(0, free - 0.1));
  }
  // Amber: stop if there is room, or if it would still be short of the line when the light turns red (it slows down for a turn).
  late(far, c, left) { return far > c.v * c.v / 6 || far > c.v * c.v / 15 && far + 3.4 > left * Math.min(c.v, Math.abs(c.rel || 0) > 0.35 ? 4.2 : 9); }
  // The last word: a step that would take it into another vehicle, or deeper into one, is not taken.
  step(c, near, back) {
    if (c.loose || c.path !== back.path || !(c.s > back.s)) return; const me = this.body(c), was = this.body(c, back);
    for (const b of near) { if (b.loose || b === c.eased || b.eased === c && c.stuck > 5) continue; const L = (c.hl || 2.13) + (b.hl || 2.13) + 0.5; if (Math.abs(b.x - c.x) > L || Math.abs(b.z - c.z) > L) continue; const o = overlap(me, this.body(b)); if (!o) continue; const p = overlap(was, this.body(b)); if (p && p.depth >= o.depth) continue; c.s = back.s; c.v = 0; this.place(c); return; }
  }
  yields(c, b) { const dx = b.x - c.x, dz = b.z - c.z, f = dx * Math.sin(c.psi) + dz * Math.cos(c.psi), g = -dx * Math.sin(b.psi) - dz * Math.cos(b.psi); return f > g + 0.3 || Math.abs(f - g) <= 0.3 && c.id > b.id; }
  // Two big vehicles meeting where it is tight each move over towards their own kerb, and further if they are already standing nose to nose.
  squeeze(c, near, dt) {
    if (c.rider || c.src || c.out) return; let want = 0; const s = Math.sin(c.psi), k = Math.cos(c.psi);
    if (!c.pass) for (const b of near) {
      if (!b.path || b.rider || b.loose || b.pass || !(c.bus || b.bus || c.stuck > 2) || Math.cos(b.psi - c.psi) > -0.3) continue; const dx = b.x - c.x, dz = b.z - c.z, f = dx * s + dz * k, l = Math.abs(dx * k - dz * s), L = (c.hl || 2.13) + (b.hl || 2.13);
      if (f < -L || f > L + 12 || f < L && l > (c.hw || 0.9) + (b.hw || 0.9) + 0.6 + (c.side || 0)) continue; want = Math.max(want, 0.4 + clamp((c.stuck - 2) * 0.15, 0, 0.8));
    }
    if (want) for (const d of [(c.hl || 2.13) + 7, (c.hl || 2.13) + 3.5, c.hl || 2.13, 0, -(c.hl || 2.13)]) for (const e of [0.3, 0.6, 0.9, 1.2]) { if (e > want + 0.29) break; const r = (c.hw || 0.9) + e, x = c.x + s * d - k * r, z = c.z + k * d + s * r; if ((this.crash?.room?.(x, z) ?? 9) < 0.25 || this.town.parked.some((q) => Math.hypot(q.x - x, q.z - z) < 2.4)) { want = Math.max(0, e - 0.3); break; } }
    const by = (0.15 + c.v * 0.12) * dt; c.side = (c.side || 0) + clamp(want - (c.side || 0), c.v > 0.3 ? -by : 0, by); this.shy(c, near, dt);
  }
  // Two that have come to touch while inching past each other lean apart, both a little, and straighten up afterwards.
  shy(c, near, dt) {
    let x = 0, z = 0, held = false, v = c.v; for (const b of near) {
      if (b === c || b === this.player || b.loose || Math.abs(b.x - c.x) > 9 || Math.abs(b.z - c.z) > 9) continue; if (Math.cos(b.psi - c.psi) > 0.9 && Math.abs((b.x - c.x) * Math.sin(c.psi) + (b.z - c.z) * Math.cos(c.psi)) > 3) continue; /* in a queue */ const o = overlap(this.body(c, c, 0.14), this.body(b)); if (!o) continue; held = true; v = Math.max(v, b.v || 0);
      if (o.depth > 0.08) { const d = (o.depth - 0.04) * (b.path ? 0.6 : 1); x += o.nx * d; z += o.nz * d; }
    }
    if (!held && !c.nx && !c.nz) return; const by = (held ? 0.1 + v * 0.25 : 0.05 + c.v * 0.05) * dt; if (!held) { x = -c.nx; z = -c.nz; }
    const l = Math.hypot(x, z); if (l < 1e-3) { if (!held) c.nx = c.nz = 0; return; } const k = Math.min(1, by / l); c.nx = clamp((c.nx || 0) + x * k, -0.5, 0.5); c.nz = clamp((c.nz || 0) + z * k, -0.5, 0.5);
  }
  jammed(c) { return c.stuck > 9 && c.blockedBy?.path && !c.src && Math.hypot(c.x - this.player.x, c.z - this.player.z) > 40 && this.people.hidden(c.x, c.z); } // cars waiting for each other, out of your sight

  // ---- vans parked in the lane, and bus stops
  // How far this car may go before it must wait for a van, or Infinity. Sets c.pass once there is room to go round.
  round(c) {
    const p = c.path, x = extra(c); if (c.pass && (p.edge !== c.pass.e || c.pass.s - p.s0 - c.s < -20 - x)) c.pass = null; if (p.turn) return Infinity; let stop = Infinity;
    for (const V of this.hz.vans) {
      if (V.e !== p.edge || c.pass === V) continue; const mine = p.s0 + c.s;
      if (V.sense === p.sense) {
        const d = V.s - mine; if (p.lane > 0 || d < -1 || d > 45) continue; const queue = this.bodies().some((b) => b !== c && b !== V && b.w?.edge === p.edge && b.w.sense === p.sense && !(b.w.lane > 0) && b.w.s > mine && b.w.s < V.s + 9 && b.pass !== V);
        if (d < 32 + x && !queue && this.clearPast(c, V, d)) { c.pass = V; c.over = c.s; } else stop = Math.min(stop, Math.max(0, d - 13.6 - x));
      } else if (V.across && V.by && V.by !== c) { const d = p.edge.len - V.s - mine - 18 - x; if (d > -3) { stop = Math.min(stop, Math.max(0, d)); if (V.by === this.player) c.yield = this.time; } } // someone is coming round it on our side
    }
    return stop;
  }
  clearPast(c, V, d) {
    const mine = V.s - d, x = extra(c), T = (d + 11 + x) / 4.5;
    return this.bodies().every((b) => {
      if (b === c || b === V || b.w?.edge !== V.e) return true; const v = Math.max(0, b.v);
      if (b.w.sense === V.sense) return V.across || !(b.w.lane > 0) || b.w.s < mine - 8 - x - Math.max(0, v - c.v) * 4 || b.w.s > V.s + 9; // the lane beside us
      if (!V.across) return true; const s = V.e.len - b.w.s; return s < mine - 3 || s - extra(b) > V.s + 17 + (v < 0.5 ? 0 : v * (T + 1));
    });
  }
  // Bus stops: on longer streets with no parked cars at the kerb.
  get halts() {
    if (this._halts) return this._halts; const T = this.town, out = this._halts = [];
    T.edges.forEach((e, i) => { if (e.rural || e.ring || e.ok === false || e.c < 1 || e.len < (T.real ? 62 : 80) || !T.real && (e.park || e.oneway) || T.real && i % 2) return;
      for (const sense of e.oneway ? [e.oneway] : [1, -1]) { const s = e.len * 0.52, lat = this.hz.kerb(e, sense, 1) + 0.6, p = T.point(e, sense, s, lat); if (T.isRoad(p.x, p.z) || (this.crash?.room(p.x, p.z) ?? 9) < 0.45 || T.clear && !T.clear(p.x, p.z, 0.5) || T.zebras.some((z) => Math.hypot(z.x - p.x, z.z - p.z) < 16) || T.parked.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 9)) continue; out.push({ e, sense, s, lat }); } });
    return out;
  }
  halt(c, dt) { // for the bus: metres to its stop, where it waits a few seconds
    const p = c.path; if (!c.bus || p.turn || p.lane > 0) return Infinity; const h = this.halts.find((q) => q.e === p.edge && q.sense === p.sense); if (!h || c.served === h) return Infinity;
    const d = h.s - p.s0 - c.s - 3.7; if (d < -1.5) return Infinity; c.calling = d < 20 ? (c.dwell > 5 ? -1 : 1) : 0;
    if (d < 0.9 && c.v < 0.5) { c.dwell += dt; c.stuck = 0; if (c.dwell > 7) { const mine = p.s0 + c.s; if (c.dwell > 14 || this.bodies().every((b) => b === c || b.w?.edge !== p.edge || b.w.sense !== p.sense || b.v < 1 || b.w.s < mine - 12 || b.w.s > mine + 9)) { c.served = h; c.dwell = 0; c.calling = 0; return Infinity; } } }
    return Math.max(0, d - 0.3);
  }

  plan(c) { // choose what comes after the current path
    const T = this.town, p = c.path;
    if (p.turn) { const e = p.node.arms[p.outDir]; c.next = T.lanePath(e, p.outDir < 2 ? 1 : -1, p.outLane ?? 0); return; }
    const inDir = T.dir(p.edge, p.sense), n = T.dest(p.edge, p.sense);
    const ok = T.exits(n, inDir).filter(([d, o]) => { if ((c.rider || c.bus) && o.rural || c.bus && o.oneway) return false; const r = mod4(d - inDir); if (c.bus && r === 1 && n.type !== 'round') return false; return p.edge.lanes === 1 || !(r === 1 && p.lane === 1) && !(r === 3 && p.lane === 0); });
    const [d, e] = pick(ok.length ? ok : T.exits(n, inDir)), r = mod4(d - inDir), lane = e.lanes === 2 ? (r === 3 ? 1 : r === 0 ? Math.min(p.lane, 1) : 0) : 0;
    c.next = { ...T.turnPath(n, inDir, p.lane, d, lane), outLane: lane }; c.rel = r;
  }

  bodies() { return [this.player, ...this.movers, ...this.hz.vans, ...this.town.parked.filter((q) => q.body)]; } // parked cars count once they have been pushed out of their space

  // Would going in now get in the way of someone with priority? `horizon` is in seconds.
  conflicts(n, inDir, rel, self, horizon) {
    const hit = [];
    if (n.type === 'round') {
      const merge = mod4(inDir + 2) * Math.PI / 2 - 0.35;
      for (const b of this.bodies()) {
        if (b === self) continue; const dx = b.x - n.x, dz = b.z - n.z, r = Math.hypot(dx, dz);
        if (r > RING.outer + 0.5) continue;
        const up = ((Math.atan2(dz, dx) - merge) % TAU + TAU) % TAU; // how far it still has to come round to us
        if (up < 0.35 + horizon * 0.42 && Math.abs(wrap(up)) > 0.02) hit.push(b);
      }
      return hit;
    }
    const minor = n.minor.includes(inDir);
    for (const b of this.bodies()) {
      if (b === self || !b.w) continue;
      let from = -1, dist = 0;
      if (b.w.edge && b.w.dest === n) { from = b.w.dir; dist = b.w.rem - 2; } else continue;
      if (from === inDir) continue;
      const oncoming = from === mod4(inDir + 2);
      let prior = false;
      if (minor) prior = !n.minor.includes(from);
      else if (n.type === 'right') prior = from === mod4(inDir + 3);
      if (rel === 3 && oncoming && (n.type !== 'lights' || this.town.signal(n, from, this.time) !== 'r')) prior = true;
      if (!prior || b.v < 0.8) continue;
      if (b !== this.player && b.next?.turn && oncoming && b.rel === 3) continue;
      if ((dist + 4) / b.v < horizon) hit.push(b);
    }
    return hit;
  }

  mayEnter(c, n, inDir) {
    const T = this.town, sig = n.type === 'lights' ? T.signal(n, inDir, this.time) : null, need = c.path.len - c.s;
    if (sig === 'r' || sig === 'a' && this.late(need, c, 3 - T.amberAge(n, inDir, this.time))) return false;
    if (n.type === 'stop' && n.minor.includes(inDir) && c.waited < 1) return false;
    if (n.type !== 'bend' && this.conflicts(n, inDir, c.rel, c, n.type === 'round' ? 2.4 : 5).length) return false;
    // Never share a small junction with a car from another arm, and never block it.
    for (const b of this.movers) {
      if (b === c || b.path.node !== n) continue;
      if (n.type === 'round') continue;
      if (b.path.inDir !== inDir && !(b.path.inDir === mod4(inDir + 2) && b.path.outDir === b.path.inDir && c.rel === 0)) return false;
    }
    if (n.type !== 'lights' && n.type !== 'round' && n.type !== 'bend' && this.player.w?.node === n && c.rel !== undefined && this.player.v > 0.5) return false;
    const end = c.next.pts.at(-1), w = DIR[c.next.outDir];
    for (const b of this.bodies()) { if (b === c || b.v > 2.5) continue; const dx = b.x - end[0], dz = b.z - end[1], f = dx * w[0] + dz * w[1]; if (f > -2 && f < 6 + extra(b) + extra(c) * 2 && Math.abs(dx * w[1]) + Math.abs(dz * w[0]) < 1.6) return false; }
    return true;
  }

  // After a crash js/crash.js moves the car. Once it has stood still it drives on, or
  // waits with its hazard lights on if it ended up too far out of its lane.
  knocked(c, dt) {
    const L = c.loose; L.t += dt; c.a = -1; c.ind = 0; c.w = this.town.where(c.x, c.z, c.psi);
    c.s = Math.max(0, Math.min(c.path.len - 0.01, c.s + (Math.sin(c.psi) * L.vX + Math.cos(c.psi) * L.vZ) * dt)); L.rest = c.v < 0.1 ? L.rest + dt : 0;
    if (L.rest > 3) { const [x, z, psi] = this.sample(c.path, c.s); if (Math.hypot(x - c.x, z - c.z) < 1.5 && Math.abs(wrap(psi - c.psi)) < 0.6) { c.loose = null; c.hazard = false; c.v = 0; c.ease = 1; c.from = { x: c.x - x, z: c.z - z }; return; } }
    if (L.t > 25 && Math.hypot(c.x - this.player.x, c.z - this.player.z) > 50) this.spawn(c);
  }

  drive(c, dt) {
    if (c.fall) return; if (c.loose) { this.knocked(c, dt); return; }
    const T = this.town; let vt, stop = Infinity;
    if (c.path.turn) vt = c.path.node.type === 'round' ? 6.2 : c.path.inDir === c.path.outDir ? 9 : 5;
    else {
      const e = c.path.edge, u = c.path.sense > 0 ? c.path.s0 + c.s : e.len - c.path.s0 - c.s, n = T.dest(e, c.path.sense), left = c.path.len - c.s - 2.3 - extra(c);
      vt = T.limitAt(e, u) / 3.6 * (0.86 + (c.id % 4) * 0.03);
      const vc = n.type === 'round' ? 6 : c.rel === 0 ? (n.minor.includes(T.dir(e, c.path.sense)) || n.type === 'right' ? 5 : 9) : 4.8;
      vt = Math.min(vt, Math.sqrt((c.bus ? vc * vc * 0.6 : vc * vc) + 2 * 1.7 * Math.max(0, left)));
      if (left < c.v * c.v / 4 + 6) {
        if (left < 2.5 && c.v < 0.4) c.waited += dt;
        if (left > -1.5 && !this.mayEnter(c, n, T.dir(e, c.path.sense))) stop = left - 0.6;
      }
      for (const z of T.zebras) if (z.mid && z.edge === e && z.peds.some((p) => p.on || p.wait)) { const d = (c.path.sense > 0 ? z.s : e.len - z.s) - c.path.s0 - c.s - 4.8 - extra(c); if (d > -1.5) stop = Math.min(stop, d); }
    }
    if (c.bus && c.path.turn) vt = Math.min(vt, 4); if (c.top) vt = Math.min(vt, c.top); stop = Math.min(stop, this.round(c), this.halt(c, dt));
    // Anything in the way on the path ahead?
    const look = (this.player.parking ? 15 : 7) + c.v * 2.3 + extra(c), x0 = extra(c); let gap = Infinity, lead = 0, who = null;
    const near = this.bodies().filter((b) => b !== c && Math.hypot(b.x - c.x, b.z - c.z) < look + 6 + extra(b));
    const peds = this.peds.filter((p) => p.on && Math.hypot(p.x - c.x, p.z - c.z) < look + 3);
    if (near.length || peds.length) for (let d = 2.6 + x0; d < look && gap === Infinity; d += 1.2) {
      let [x, z, h] = this.see(c, d); if (c.side && !c.rider) { x -= Math.cos(h) * c.side; z += Math.sin(h) * c.side; }
      for (const b of near) for (const o of spots(b)) if (Math.hypot(b.x + Math.sin(b.psi) * o - x, b.z + Math.cos(b.psi) * o - z) < 1.7) { if (d < gap) { gap = d; lead = Math.max(0, b.v * Math.cos(b.psi - c.psi)); who = b; } }
      for (const p of peds) if (Math.hypot(p.x - x, p.z - z) < 2) { if (d < gap) { gap = d; lead = 0; who = p; } }
    }
    if (c.stuck > 12 && who && who !== this.player && who.path) gap = Infinity; // two cars waiting for each other
    this.squeeze(c, near, dt); vt = Math.min(vt, this.guard(c, near)); if (this.jammed(c)) { this.spawn(c); return; }
    if (gap < Infinity) vt = Math.min(vt, Math.sqrt(lead * lead + 2 * 2.6 * Math.max(0, gap - (who === this.player && who.parking ? 12 : 4.4) - x0 - lead * 0.5)));
    if (stop < Infinity) vt = Math.min(vt, Math.sqrt(2 * 2 * Math.max(0, stop)));
    c.a = clamp((vt - c.v) * 2.2, -8, 1.9); c.blockedBy = who;
    c.v = Math.max(0, c.v + c.a * dt); if (c.v < 0.05 && vt < 0.05) c.v = 0;
    c.stuck = c.v < 0.2 ? c.stuck + dt : 0;
    c.s += c.v * dt; if (c.ease) c.ease = Math.max(0, c.ease - c.v * dt / 9);
    if (c.s >= c.path.len) { c.s -= c.path.len; this.moved(c); }
    this.place(c);
    const conn = c.path.turn ? c.path : c.next, d = c.path.turn ? 0 : c.path.len - c.s, r = mod4(conn.outDir - conn.inDir), type = conn.node.type;
    c.ind = type === 'bend' ? 0 : type === 'round' ? (c.path.turn && c.path.len - c.s < 15 ? 1 : 0) : d < 32 ? (r === 1 ? 1 : r === 3 ? -1 : 0) : 0; this.arrows(c);
    c.w = T.where(c.x, c.z, c.psi);
    if ((c.stuck > 30 || !Number.isFinite(c.x)) && Math.hypot(c.x - this.player.x, c.z - this.player.z) > 75) this.spawn(c);
  }

  arrows(c) { if (c.pass) { const d = c.pass.s - c.path.s0 - c.s; c.ind = d > 2 ? -1 : d < -2 && d > -14 ? 1 : 0; } if (c.calling) c.ind = c.calling; if (c.calling && c.served) c.calling = 0; }

  addPed(z, side) {
    const e = z.edge, p = { zebra: z, side, q: -(e.hw + 1), wait: true, on: false, t: 0, speed: 1.15 + Math.random() * 0.4, look: Math.floor(Math.random() * 6), off: (Math.random() - 0.5) * 1.6 };
    z.peds.push(p); this.placePed(p); return p;
  }
  placePed(p) { const { edge: e, x, z } = p.zebra, l = p.q * p.side; p.x = x + (e.axis ? l : p.off); p.z = z + (e.axis ? p.off : l); p.psi = e.axis ? (p.side > 0 ? Math.PI / 2 : -Math.PI / 2) : (p.side > 0 ? 0 : Math.PI); }

  get peds() { return [...this.town.zebras.flatMap((z) => z.peds), ...this.people.list, ...this.hz.kids]; }
  // Someone from the pavement wants to cross. Only if nobody is about, and too far away to see, does a new person appear at the kerb.
  arrive(z, side) { if (z.open === false) return false; if (this.people.call(z)) return true; const p = this.people.hidden(z.x, z.z, 10) && this.addPed(z, side); if (p) p.pace = p.speed; return !!p; }
  crossed(z, end) { // off the crossing: they walk on along the pavement
    for (const p of z.peds) if (!p.fall && p.t < 900) { const l = z.land; if (p.q > end(p) + (l?.[p.side].isle ? 0.5 : 0.95)) { if (l?.[p.side].isle) this.people.hop(p, l[p.side].next); else this.people.take(p, true); } else if (p.wait && p.t > 45 && !l?.[-p.side].isle) this.people.take(p, false); } /* nobody gives up halfway, on an island */
    z.peds = z.peds.filter((p) => p.zebra === z && p.t < 900);
  }

  // Even with a green man, nobody steps out in front of a car that is already at the crossing.
  lookFirst(z) { return this.bodies().every((b) => { const d = Math.hypot(b.x - z.x, b.z - z.z); return d > 11 || d > 3.5 && b.v < 0.4 || (z.x - b.x) * Math.sin(b.psi) + (z.z - b.z) * Math.cos(b.psi) < -3; }); }
  walk(dt) {
    const T = this.town, P = this.player; if (!this.count) return; // an empty town
    for (const z of T.zebras) {
      const e = z.edge, coming = z.mid && P.w?.edge === e ? (P.w.sense > 0 ? z.s - P.w.u : P.w.u - z.s) : -1;
      if (z.mid && coming > 34 && coming < 74 && !z.peds.length && !(z.cool > this.time)) { z.cool = this.time + 25; if (Math.random() < 0.65 && !this.arrive(z, Math.random() < 0.6 ? 1 : -1)) z.cool = this.time + 1; }
      if (!z.mid && !z.peds.length && Math.random() < dt * 0.05 && Math.hypot(z.x - P.x, z.z - P.z) < 120) this.arrive(z, pick([1, -1]));
      for (const p of z.peds) {
        p.t += dt;
        if (p.fall) continue;
        if (p.wait && p.t > 0.8) {
          let go;
          if (z.mid) { // they step out as soon as it looks safe
            const eta = (b) => { if (b.w?.edge !== e) return 99; const d = b.w.sense > 0 ? z.s - b.w.u : b.w.u - z.s; return d < -3 ? 99 : d < 3 ? 0 : b.v < 1.2 ? 99 : d / b.v; };
            go = this.bodies().every((b) => eta(b) > 3);
          } else { const k = T.clock(z.node, z.dir, this.time); go = k > 19 && k < 26 && this.lookFirst(z); } // this arm is held on red
          if (go) { p.wait = false; p.on = true; }
        }
        if (p.on || p.done) { p.q += p.speed * dt; if (p.q > e.hw + 0.4) { p.on = false; p.done = true; } }
        this.placePed(p);
      }
      if (z.peds.length) this.crossed(z, () => e.hw);
    }
  }

  redAhead() {
    const T = this.town, w = this.player.w, n = w?.dest; if (!w?.edge || n?.type !== 'lights' || w.rem > 45 || T.signal(n, w.dir, this.time) !== 'r') return null;
    const age = T.clock(n, w.dir + 1, this.time); return age < 14 && {
      age, cut: () => { n.offset += 14 - age; }, walking: T.zebras.some((z) => z.node === n && !z.mid && z.peds.some((p) => p.on)),
      needed: this.bodies().some((b) => b !== this.player && b.w?.edge && b.w.dest === n && (b.w.dir - w.dir) % 2 && b.w.rem < 35) };
  }
  // Real lights notice who is waiting. If you stand at red and nobody is using the other street's green, it ends early; with
  // traffic there, it still ends once you have waited a while. It always goes through amber, and never while somebody is crossing.
  hurry(dt) {
    const r = this.player.v < 1.5 ? this.redAhead() : null; if (r === null) { this.held = 0; return; } this.held = (this.held || 0) + dt;
    if (r && r.age > 6 && !r.walking && (!r.needed || this.held > 11)) r.cut();
  }

  update(dt) { this.time += dt; this.player.w = this.town.where(this.player.x, this.player.z, this.player.psi); this.hurry(dt); this.walk(dt); this.people.update(dt); for (const c of this.cars) this.drive(c, dt); this.hz.update(dt); }
}
