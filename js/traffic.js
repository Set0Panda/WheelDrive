// Other road users: cars that follow the lanes and give way, and pedestrians.
import { DIR, PSI, RING, mod4, wrap } from './town.js';
import { clamp } from './input.js';
import { Hazards } from './hazards.js';

const COUNT = 15, TAU = Math.PI * 2;
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const NORMAL = COUNT;
export class Traffic {
  setCount(n) { // more or fewer cars without starting again
    this.count = n; this.cars.length = Math.min(this.cars.length, n);
    while (this.cars.length < n) { const i = this.cars.length, c = { id: i, tint: i % 7, x: 0, z: 0, psi: 0, v: 0, a: 0 }; this.cars.push(c); this.spawn(c); }
  }
  constructor(town) { this.town = town; this.time = 0; this.cars = []; this.player = null; this.count = COUNT; this.risk = 0; this.hz = new Hazards(town, this); }
  get movers() { return [...this.cars, ...this.hz.riders]; } // everything on wheels that moves by itself

  reset(player) {
    this.time = Math.random() * 38; this.player = player; this.cars = [];
    for (const z of this.town.zebras) z.peds = [];
    player.w = this.town.where(player.x, player.z, player.psi);
    this.setCount(this.count); this.hz.reset();
  }

  spawn(c) {
    const T = this.town, P = this.player;
    for (let tries = 0; tries < 60; tries++) {
      const e = pick(T.edges); if (c.rider && e.rural) continue; const sense = e.oneway || pick([1, -1]), path = T.lanePath(e, sense, e.lanes === 2 && !c.rider ? pick([0, 1]) : 0), s = 4 + Math.random() * Math.max(1, path.len - 20);
      Object.assign(c, { loose: null, hazard: false, ease: 0, repaired: true, path, s, v: 5, a: 0, stuck: 0, waited: 0, ind: 0, next: null }); this.place(c);
      if (Math.hypot(c.x - P.x, c.z - P.z) > 70 && this.movers.every((o) => o === c || Math.hypot(o.x - c.x, o.z - c.z) > 14)) break;
    }
    this.plan(c); c.w = T.where(c.x, c.z, c.psi);
  }

  sample(path, s) {
    const { pts, cum } = path; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]), a = pts[i - 1], b = pts[i];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])];
  }
  ahead(c, d) { const s = c.s + d; if (s <= c.path.len) return this.sample(c.path, s); return this.sample(c.next, Math.min(s - c.path.len, c.next.len)); }
  place(c) { const [x, z, psi] = this.sample(c.path, c.s); c.x = x; c.z = z; c.psi = c.psi + wrap(psi - c.psi) * (c.ease ? 0.06 : c.path.turn ? 0.35 : 1); if (c.ease) { c.x += c.from.x * c.ease; c.z += c.from.z * c.ease; } if (c.side) { c.x -= Math.cos(psi) * c.side; c.z += Math.sin(psi) * c.side; } } // cyclists keep to the right of the lane

  plan(c) { // choose what comes after the current path
    const T = this.town, p = c.path;
    if (p.turn) { const e = p.node.arms[p.outDir]; c.next = T.lanePath(e, p.outDir < 2 ? 1 : -1, p.outLane ?? 0); return; }
    const inDir = T.dir(p.edge, p.sense), n = T.dest(p.edge, p.sense);
    const ok = T.exits(n, inDir).filter(([d, o]) => { if (c.rider && o.rural) return false; const r = mod4(d - inDir); return p.edge.lanes === 1 || !(r === 1 && p.lane === 1) && !(r === 3 && p.lane === 0); });
    const [d, e] = pick(ok.length ? ok : T.exits(n, inDir)), r = mod4(d - inDir), lane = e.lanes === 2 ? (r === 3 ? 1 : r === 0 ? Math.min(p.lane, 1) : 0) : 0;
    c.next = { ...T.turnPath(n, inDir, p.lane, d, lane), outLane: lane }; c.rel = r;
  }

  bodies() { return [this.player, ...this.movers, ...this.town.parked.filter((q) => q.body)]; } // parked cars count once they have been pushed out of their space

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
    if (sig === 'r' || (sig === 'a' && need > c.v * c.v / 6)) return false;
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
    for (const b of this.bodies()) { if (b === c || b.v > 2.5) continue; const dx = b.x - end[0], dz = b.z - end[1], f = dx * w[0] + dz * w[1]; if (f > -2 && f < 6 && Math.abs(dx * w[1]) + Math.abs(dz * w[0]) < 1.6) return false; }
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
    if (c.loose) { this.knocked(c, dt); return; }
    const T = this.town; let vt, stop = Infinity;
    if (c.path.turn) vt = c.path.node.type === 'round' ? 6.2 : c.path.inDir === c.path.outDir ? 9 : 5;
    else {
      const e = c.path.edge, u = c.path.sense > 0 ? c.path.s0 + c.s : e.len - c.path.s0 - c.s, n = T.dest(e, c.path.sense), left = c.path.len - c.s - 2.3;
      vt = T.limitAt(e, u) / 3.6 * (0.86 + (c.id % 4) * 0.03);
      const vc = n.type === 'round' ? 6 : c.rel === 0 ? (n.minor.includes(T.dir(e, c.path.sense)) || n.type === 'right' ? 5 : 9) : 4.8;
      vt = Math.min(vt, Math.sqrt(vc * vc + 2 * 1.7 * Math.max(0, left)));
      if (left < c.v * c.v / 4 + 6) {
        if (left < 2.5 && c.v < 0.4) c.waited += dt;
        if (left > -1.5 && !this.mayEnter(c, n, T.dir(e, c.path.sense))) stop = left - 0.6;
      }
      for (const z of T.zebras) if (z.mid && z.edge === e && z.peds.some((p) => p.on || p.wait)) { const d = (c.path.sense > 0 ? z.s : e.len - z.s) - c.path.s0 - c.s - 4.8; if (d > -1.5) stop = Math.min(stop, d); }
    }
    if (c.top) vt = Math.min(vt, c.top);
    // Anything in the way on the path ahead?
    const look = (this.player.parking ? 15 : 7) + c.v * 2.3; let gap = Infinity, lead = 0, who = null;
    const near = this.bodies().filter((b) => b !== c && Math.hypot(b.x - c.x, b.z - c.z) < look + 6);
    const peds = this.peds.filter((p) => p.on && Math.hypot(p.x - c.x, p.z - c.z) < look + 3);
    if (near.length || peds.length) for (let d = 2.6; d < look && gap === Infinity; d += 1.2) {
      const [x, z] = this.ahead(c, d);
      for (const b of near) for (const o of [-1.4, 0, 1.4]) if (Math.hypot(b.x + Math.sin(b.psi) * o - x, b.z + Math.cos(b.psi) * o - z) < 1.7) { if (d < gap) { gap = d; lead = Math.max(0, b.v * Math.cos(b.psi - c.psi)); who = b; } }
      for (const p of peds) if (Math.hypot(p.x - x, p.z - z) < 2) { if (d < gap) { gap = d; lead = 0; who = p; } }
    }
    if (c.stuck > 12 && who && who !== this.player && who.path) gap = Infinity; // two cars waiting for each other
    if (gap < Infinity) vt = Math.min(vt, Math.sqrt(lead * lead + 2 * 2.6 * Math.max(0, gap - (who === this.player && who.parking ? 12 : 4.4) - lead * 0.5)));
    if (stop < Infinity) vt = Math.min(vt, Math.sqrt(2 * 2 * Math.max(0, stop)));
    c.a = clamp((vt - c.v) * 2.2, -8, 1.9); c.blockedBy = who;
    c.v = Math.max(0, c.v + c.a * dt); if (c.v < 0.05 && vt < 0.05) c.v = 0;
    c.stuck = c.v < 0.2 ? c.stuck + dt : 0;
    c.s += c.v * dt; if (c.ease) c.ease = Math.max(0, c.ease - c.v * dt / 9);
    if (c.s >= c.path.len) { c.s -= c.path.len; c.path = c.next; c.waited = 0; this.plan(c); }
    this.place(c);
    const conn = c.path.turn ? c.path : c.next, d = c.path.turn ? 0 : c.path.len - c.s, r = mod4(conn.outDir - conn.inDir), type = conn.node.type;
    c.ind = type === 'bend' ? 0 : type === 'round' ? (c.path.turn && c.path.len - c.s < 15 ? 1 : 0) : d < 32 ? (r === 1 ? 1 : r === 3 ? -1 : 0) : 0;
    c.w = T.where(c.x, c.z, c.psi);
    if ((c.stuck > 30 || !Number.isFinite(c.x)) && Math.hypot(c.x - this.player.x, c.z - this.player.z) > 75) this.spawn(c);
  }

  addPed(z, side) {
    const e = z.edge, p = { zebra: z, side, q: -(e.hw + 1), wait: true, on: false, t: 0, speed: 1.15 + Math.random() * 0.4, look: Math.floor(Math.random() * 6), off: (Math.random() - 0.5) * 1.6 };
    z.peds.push(p); this.placePed(p); return p;
  }
  placePed(p) { const { edge: e, x, z } = p.zebra, l = p.q * p.side; p.x = x + (e.axis ? l : p.off); p.z = z + (e.axis ? p.off : l); p.psi = e.axis ? (p.side > 0 ? Math.PI / 2 : -Math.PI / 2) : (p.side > 0 ? 0 : Math.PI); }

  get peds() { return [...this.town.zebras.flatMap((z) => z.peds), ...this.hz.kids]; }
  arrive(z, side) { const p = this.addPed(z, side); if (Math.random() < 0.3) { const k = this.addPed(z, side); k.kid = true; k.off = p.off + (p.off > 0 ? -0.65 : 0.65); k.speed = p.speed; } return p; } // now and then with a child beside them

  // Even with a green man, nobody steps out in front of a car that is already at the crossing.
  lookFirst(z) { return this.bodies().every((b) => { const d = Math.hypot(b.x - z.x, b.z - z.z); return d > 11 || d > 3.5 && b.v < 0.4 || (z.x - b.x) * Math.sin(b.psi) + (z.z - b.z) * Math.cos(b.psi) < -3; }); }
  walk(dt) {
    const T = this.town, P = this.player; if (!this.count) return; // an empty town
    for (const z of T.zebras) {
      const e = z.edge, coming = z.mid && P.w?.edge === e ? (P.w.sense > 0 ? z.s - P.w.u : P.w.u - z.s) : -1;
      if (z.mid && coming > 30 && coming < 62 && !z.peds.length && !(z.cool > this.time)) { z.cool = this.time + 25; if (Math.random() < 0.6) this.arrive(z, Math.random() < 0.6 ? 1 : -1); }
      if (!z.mid && !z.peds.length && Math.random() < dt * 0.05 && Math.hypot(z.x - P.x, z.z - P.z) < 120) this.arrive(z, pick([1, -1]));
      for (const p of z.peds) {
        p.t += dt;
        if (p.wait && p.t > 0.8) {
          let go;
          if (z.mid) { // they step out as soon as it looks safe
            const eta = (b) => { if (b.w?.edge !== e) return 99; const d = b.w.sense > 0 ? z.s - b.w.u : b.w.u - z.s; return d < -3 ? 99 : d < 3 ? 0 : b.v < 1.2 ? 99 : d / b.v; };
            go = this.bodies().every((b) => eta(b) > 3);
          } else { const c = (this.time + z.node.offset) % 38, k = z.dir % 2 ? (c + 19) % 38 : c; go = k > 19 && k < 26 && this.lookFirst(z); } // this arm is held on red
          if (go) { p.wait = false; p.on = true; }
        }
        if (p.on || p.done) { p.q += p.speed * dt; if (p.q > e.hw + 0.4) { p.on = false; p.done = true; } }
        this.placePed(p);
      }
      z.peds = z.peds.filter((p) => p.q < e.hw + 3.5 && p.t < 60);
    }
  }

  update(dt) { this.time += dt; this.player.w = this.town.where(this.player.x, this.player.z, this.player.psi); this.walk(dt); for (const c of this.cars) this.drive(c, dt); this.hz.update(dt); }
}
