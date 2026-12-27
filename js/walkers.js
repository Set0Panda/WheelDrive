// People on the pavements. They stroll along the streets around the player, turn the corners,
// stop now and then, and cross when js/traffic.js asks for somebody. Whoever crosses comes from
// here and walks on from the other side. A traffic island is only somewhere to wait halfway over
// (js/city.js: landings). They only come and go where the player cannot see it.
// No drawing here: js/people.js does that.
import { PSI } from './town.js';

const TAU = Math.PI * 2, mod = (a) => ((a % TAU) + TAU) % TAU, pick = (a) => a[Math.floor(Math.random() * a.length)];
const DEEP = [0.95, 1.25, 0.7, 1.6, 2, 2.5]; // metres from the kerb, best first
export const FAR = 95;

export class Walkers {
  constructor(town, traffic) { this.town = town; this.traffic = traffic; this.list = []; }
  get wanted() { return Math.min(16, Math.round(this.traffic.count * 0.75)); }

  reset() { this.list = []; this.time = 0; this.streets = null; this.look(); for (let i = 0; i < 80 && this.list.length < this.wanted; i++) this.seat(true); }

  // ---- the shape of the pavements: side is 1 to the right of the street's own direction and -1 to the left
  half(e, side) { return this.town.real ? (side > 0 ? e.wr : e.wl) : e.hw; }
  foot(e, u, side, deep) { return this.town.point(e, 1, u, side * (this.half(e, side) + deep)); }
  ends(n) { return this.town.real ? n.ends : n.arms.map((e, d) => e && [e, d < 2 ? 1 : -1]).filter(Boolean); }
  leave(e, s) { return this.town.real ? this.town.leave(e, s) : PSI[e.axis + (s > 0 ? 0 : 2)]; }
  free(x, z) {
    const T = this.town; if (T.isRoad(x, z, 0.12) || T.isle?.(x, z) || T.inHouse?.(x, z)) return false; const C = this.traffic.crash; if (!C) return true;
    if (C.room(x, z) < 0.32) return false;
    return !C.around(x, z).some((o) => o.hl <= 0.6 && o.hw <= 0.6 && Math.hypot(o.x - x, o.z - z) < o.hl + 0.3);
  }
  // What comes at the end of this pavement: where to turn, and into which street; or just where to turn back.
  corner(p) {
    const { e, side, way } = p, n = way > 0 ? e.b : e.a, back = this.leave(e, -way), hand = side * way; let best = null, turn = 9;
    for (const [o, s] of this.ends(n)) { if (o === e && s === -way) continue; const a = this.leave(o, s), t = hand > 0 ? mod(a - back) : mod(back - a); if (t > 0.05 && t < turn) { turn = t; best = [o, s]; } }
    const wide = Math.max(0, ...this.ends(n).filter(([o]) => o !== e).map(([o]) => o.hw)), stop = Math.min(e.len * 0.45, n.type === 'round' ? 24 : wide + 2);
    const home = { at: way > 0 ? e.len - stop : stop }; if (!best || best[0].rural || n.type === 'round') return home;
    for (const deep of [0.95, 1.6, 2.2]) { const t = this.round(p, best, turn, deep); if (t) return t; } return home; // some kerbs are rounded: further in
  }
  round({ e, side, way }, [o, s], turn, deep) {
    const hand = side * way, h1 = this.half(e, side) + deep, os = hand * s, h2 = this.half(o, os) + deep, sn = Math.sin(turn), cs = Math.cos(turn), flat = Math.abs(sn) < 0.3;
    if (flat && turn < 1 || turn > 5.6) return null; // too sharp a corner to have a pavement
    const t1 = flat ? 0 : (h2 + h1 * cs) / sn, t2 = flat ? 0 : (h1 + h2 * cs) / sn; if (Math.abs(t1) > 22 || Math.abs(t2) > 22 || t1 > e.len * 0.6 || t2 > o.len * 0.6) return null;
    const at = way > 0 ? e.len - t1 : t1, u = s > 0 ? t2 : o.len - t2, a = this.foot(e, at, side, deep), b = this.foot(o, u, os, deep);
    for (const k of [0, 0.25, 0.5, 0.75, 1]) if (!this.free(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k)) return null;
    return { at, next: { e: o, side: os, way: s, u, deep } };
  }

  // ---- coming and going
  away(x, z) { const P = this.traffic.player; return Math.hypot(x - P.x, z - P.z); }
  hidden(x, z, more = 0) { // too far to notice, or well behind the car
    const P = this.traffic.player, d = this.away(x, z); return d > FAR + more || d > 62 + more && (x - P.x) * Math.sin(P.psi) + (z - P.z) * Math.cos(P.psi) < -20;
  }
  look() { // which streets and crossings are around the player now
    const T = this.town, P = this.traffic.player; this.lookT = 1.5; this.streets = T.edges.filter((e) => { if (e.rural || e.len < 12) return false; const m = T.point(e, 1, e.len / 2, 0); return Math.hypot(m.x - P.x, m.z - P.z) < 135 + e.len / 2; });
    this.zebras = T.zebras.filter((z) => { const d = this.away(z.x, z.z); return d < 150 && !z.edge.rural && z.open !== false; });
  }
  make(e, u, side, extra) {
    const pace = 1.1 + Math.random() * 0.4, p = { e, u, side, way: pick([1, -1]), deep: DEEP[0], walk: true, on: false, wait: false, t: 0, q: 0, pace, speed: pace, rest: 0, tired: 0, ...extra };
    if (p.kid === undefined && Math.random() < 0.25) p.child = this.make(e, u, side, { kid: true, lead: p }); return p;
  }
  put(e, u, side, first, extra) {
    if (u < (e.a.type === 'round' ? 24 : 3) || u > e.len - (e.b.type === 'round' ? 24 : 3)) return false; let deep = 0, at = null; for (const d of DEEP) { const q = this.foot(e, u, side, d); if (this.free(q.x, q.z)) { at = q; deep = d; break; } }
    if (!at) return false; const d = this.away(at.x, at.z); if (d > 135 || (first ? d < 9 : !this.hidden(at.x, at.z)) || this.list.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < 1.2)) return false;
    const p = this.make(e, u, side, extra); for (const q of [p, p.child]) if (q) { Object.assign(q, { deep, x: at.x, z: at.z, psi: at.psi + (p.way > 0 ? 0 : Math.PI) }); if (q.lead) { q.x -= Math.sin(q.psi) * 0.7; q.z -= Math.cos(q.psi) * 0.7; } this.list.push(q); } return p;
  }
  seat(first) { // one more person, half of the time close to a crossing that has nobody near it
    const z = Math.random() < 0.6 && pick(this.zebras); if (z && !z.peds.length && !this.list.some((p) => p.e === z.edge && Math.abs(p.u - z.s) < 7)) { const p = this.put(z.edge, z.s + (1.5 + Math.random() * 4) * pick([1, -1]), pick([1, -1]), first, { rest: 30 + Math.random() * 30 }); if (p) return p; }
    const e = pick(this.streets); return e ? this.put(e, 4 + Math.random() * (e.len - 8), pick([1, -1]), first) : false;
  }

  // ---- crossing the road
  call(z, reach = 14) { // the nearest person sets off for this crossing
    const l = this.list.filter((p) => p.e === z.edge && !p.lead && !p.aim && !p.hopTo && !p.fall && !z.land?.[p.side].isle && !(p.tired > 0) && Math.abs(p.u - z.s) < reach).sort((a, b) => Math.abs(a.u - z.s) - Math.abs(b.u - z.s)); if (!l.length) return false;
    l[0].aim = z; l[0].off = (Math.random() - 0.5) * 1.6; l[0].rest = 0; l[0].slow = 0; return true;
  }
  sign(e) { return !this.town.real && e.axis ? -1 : 1; } // js/traffic.js measures across the road from the other side in these streets
  gap(z, side) { return z.land ? z.land[side].d : this.half(z.edge, side); } // from the middle of the crossing to the kerb
  start(p) { const q = { zebra: p.aim, side: -p.side * this.sign(p.e), q: -(this.gap(p.aim, p.side) + p.deep), off: p.off }; this.traffic.placePed(q); return q; } // where js/traffic.js will have them wait
  hand(p) { // at the kerb: from here on js/traffic.js moves them across
    const z = p.aim, half = this.gap(z, p.side), other = this.gap(z, -p.side); this.list = this.list.filter((o) => o !== p);
    Object.assign(p, { zebra: z, side: -p.side * this.sign(p.e), q: -(half + p.deep), end: other, aim: null, hopTo: null, walk: false, wait: true, on: false, done: false, t: 0, speed: p.pace }); z.peds.push(p); this.traffic.busy?.push(p);
  }
  ashore(p) { // left on a traffic island, after getting out of a car for instance: over the nearest crossing
    const clear = (l) => [0.2, 0.4, 0.6, 0.8].every((t) => !this.town.isRoad(p.x + (l.x - p.x) * t, p.z + (l.z - p.z) * t)); let best = null, near = 40;
    for (const z of this.zebras) if (z.open) for (const s of [1, -1]) { const l = z.land[s], d = Math.hypot(l.x - p.x, l.z - p.z); if (l.isle && d < near && clear(l)) { near = d; best = [z, s]; } }
    if (best) { this.list = this.list.filter((o) => o !== p); p.off = 0; this.hop(p, best); }
  }
  hop(p, [z, side]) { // halfway over, on an island: walk to where the next crossing starts
    Object.assign(p, { zebra: null, on: false, done: false, wait: false, e: z.edge, u: z.s, side, aim: z, hopTo: z, deep: Math.min(0.7, z.land[side].wide / 2), off: Math.max(-0.8, Math.min(0.8, p.off)), slow: 0, turn: null, rest: 0 }); this.list.push(p);
  }
  take(p, crossed) { // and here they come back, on the far side or, if they gave up, on their own
    const z = p.zebra, e = z.edge, side = p.side * this.sign(e) * (crossed ? 1 : -1), deep = Math.abs(p.q) - this.gap(z, side);
    Object.assign(p, { e, u: z.s + p.off, side, way: pick([1, -1]), deep: Math.max(0.7, Math.min(2.5, deep)), walk: true, on: false, wait: false, done: false, zebra: null, aim: null, rest: 0, tired: 40, lookT: 0, turn: null, pace: p.pace || p.speed, slow: 0 }); p.speed = p.pace; this.list.push(p);
  }

  // ---- walking
  step(p, dt) {
    p.t += dt; if (p.fall) return; if (p.lead) { this.follow(p, dt); return; }
    if (p.hopTo) { const to = this.start(p); if (Math.hypot(to.x - p.x, to.z - p.z) < 0.06) this.hand(p); else this.move(p, to, p.speed * dt); return; }
    if (p.aim) { const q = this.start(p); if (this.bad(q.x, q.z)) { p.aim = null; p.tired = 20; } }
    if (this.bad(p.x, p.z)) { this.off(p, dt); return; }
    if (!p.aim && this.town.isle?.(p.x, p.z)) { if ((p.lookT = (p.lookT || 0) - dt) <= 0) { p.lookT = 1; this.ashore(p); } return; }
    p.tired -= dt; if (p.rest > 0) { p.rest -= dt; return; }
    if (!p.aim && Math.random() < dt * 0.012) { p.rest = 3 + Math.random() * 9; return; }
    let to;
    if (p.aim) { // to the kerb at the crossing
      const u = p.aim.s + p.off, d = u - p.u; if (Math.abs(d) < 0.05) { to = this.start(p); if (Math.hypot(to.x - p.x, to.z - p.z) < 0.06) { this.hand(p); return; } if ((p.slow += dt) > 8) { p.aim = null; p.tired = 20; } } else p.way = Math.sign(d);
      p.u += Math.sign(d) * Math.min(Math.abs(d), p.speed * 1.25 * dt); to = Math.abs(d) < 0.05 ? this.start(p) : this.foot(p.e, p.u, p.side, p.deep); p.turn = null;
    } else {
      p.turn ??= this.corner(p); if ((p.turn.at - p.u) * p.way <= 0) { if (p.turn.next) { Object.assign(p, p.turn.next); p.lookT = 0.8; } else if (this.over(p)) return; else { p.way = -p.way; if (Math.abs(p.turn.at - p.e.len / 2) < 1) p.rest = 20; } p.turn = this.corner(p); }
      if ((p.lookT = (p.lookT || 0) - dt) <= 0) { // trees, posts and walls: step round them, or turn back
        p.lookT = 0.25; const ok = (d) => [0.5, 1.3].every((k) => { const q = this.foot(p.e, p.u + p.way * k, p.side, d); return this.free(q.x, q.z); });
        const want = p.way * p.side > 0 ? 0.95 : 1.6; if (p.deep !== want && ok(want)) p.deep = want; /* those coming the other way keep to the house side */
        if (!ok(p.deep)) { const d = DEEP.find(ok); if (d) p.deep = d; else { p.way = -p.way; p.turn = this.corner(p); if ((p.back = (p.back || 0) + 1) > 4) { p.back = 0; p.rest = 25; } } }
      }
      to = this.foot(p.e, p.u + p.way * 0.9, p.side, p.deep); if (Math.hypot(to.x - p.x, to.z - p.z) < 2) p.u += p.way * p.speed * dt;
    }
    const x = p.x, z = p.z; this.move(p, to, p.speed * (p.aim ? 1.25 : 1) * dt);
    if (this.bad(p.x, p.z) && !this.bad(x, z)) { p.x = x; p.z = z; p.lookT = 0; if (p.aim) { p.aim = null; p.tired = 20; } else { p.way = -p.way; p.turn = null; } } // never off the kerb, except over a crossing
  }
  // The pavement ends here. Rather than turning back, some cross over at this end of the street.
  over(p) {
    if (p.tired > 0) return false; const z = this.zebras.filter((q) => q.edge === p.e && !q.peds.length && !q.land?.[p.side].isle && Math.abs(q.s - p.u) < 16).sort((a, b) => Math.abs(a.s - p.u) - Math.abs(b.s - p.u))[0]; if (!z || Math.random() < 0.5) { p.tired = 10; return false; }
    p.aim = z; p.off = (Math.random() - 0.5) * 1.6; p.slow = 0; return true;
  }
  bad(x, z) { return this.town.isRoad(x, z) || !!this.town.inHouse?.(x, z); }
  off(p, dt) { // somehow in the road: straight to the nearest pavement
    if (!p.out || Math.hypot(p.out.x - p.x, p.out.z - p.z) < 0.1) { p.out = null; for (let r = 0.5; r < 14 && !p.out; r += 0.5) for (let i = 0; i < 16; i++) { const x = p.x + Math.sin(i * TAU / 16) * r, z = p.z + Math.cos(i * TAU / 16) * r; if (this.free(x, z)) { p.out = { x, z }; break; } } }
    if (p.out) this.move(p, p.out, 1.8 * dt); else p.left = true;
  }
  move(p, to, far) { const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), k = Math.min(d, far); if (d < 1e-4) return; p.x += dx / d * k; p.z += dz / d * k; p.q += k; if (k > 1e-4) p.psi = Math.atan2(dx, dz); }
  follow(p, dt) { // a child: behind on the pavement, side by side over the crossing
    const l = p.lead, over = !!l.zebra; if (!over && !l.hopTo && !l.fall) { const x = l.x - Math.sin(l.psi) * 0.7, z = l.z - Math.cos(l.psi) * 0.7; if (this.bad(p.x, p.z)) { this.off(p, dt); p.on = this.town.isRoad(p.x, p.z); p.wait = false; return; } if (this.bad(x, z)) { const d = Math.hypot(l.x - p.x, l.z - p.z); if (d > 0.45) this.move(p, l, Math.min(2.2, d * 3) * dt); p.on = this.town.isRoad(p.x, p.z); p.wait = false; return; } } /* never left standing in the road round a corner */
    const s = Math.sin(l.psi), c = Math.cos(l.psi), to = over ? { x: l.x + c * 0.6, z: l.z - s * 0.6 } : { x: l.x - s * 0.7, z: l.z - c * 0.7 }, d = Math.hypot(to.x - p.x, to.z - p.z);
    if (d > (over ? 0.05 : 0.25)) this.move(p, to, Math.min(2.6, l.speed * (d > 0.5 ? 1.5 : 1)) * dt); else if (over) p.psi = l.psi; p.on = this.town.isRoad(p.x, p.z); p.wait = l.wait;
  }

  update(dt) {
    if (!this.traffic.count) this.list = this.list.filter((p) => !this.hidden(p.x, p.z)); this.time += dt; if ((this.lookT -= dt) <= 0) this.look();
    for (const p of [...this.list]) this.step(p, dt);
    this.list = this.list.filter((p) => { if (this.away(p.x, p.z) > 145) p.left = true; return !p.left && !p.lead?.left; });
    if ((this.seatT = (this.seatT || 0) - dt) <= 0) { this.seatT = 0.25; if (this.list.filter((p) => !p.lead).length < this.wanted) this.seat(false); }
  }
}
