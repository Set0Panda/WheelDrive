// Things that surprise you in a street: cyclists and e-scooters in the lane, children
// running after a ball or a dog, doors that open on parked cars, parked cars that pull out
// and vans left in the lane. Also what happens to someone who is hit. No drawing here.
import { wrap } from './town.js';

const KINDS = ['bike', 'scooter', 'bike', 'scooter', 'bike', 'scooter'], HOW_MANY = [0, 2, 6], VANS = [0, 1, 4], EVERY = [[1e9, 0], [170, 160], [22, 18]]; // seconds between surprises: off, some (about what a normal drive brings), lots (to practise)
const USUAL = ['startOut', 'startOut', 'startOut', 'startOut', 'sitDoor', 'sitDoor', 'sitDoor', 'playKid']; // on "some", children by the road are the exception
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Hazards {
  constructor(town, traffic) { this.town = town; this.traffic = traffic; this.riders = []; this.vans = []; this.out = null; this.fallen = []; this.now = null; this.log = []; this.wait = 9; this.vanT = 0; }

  reset() {
    const TR = this.traffic, n = HOW_MANY[TR.risk] || 0; this.clear(); this.goHome(); this.log.length = 0; this.riders = []; this.fallen = []; this.vans = []; this.vanT = 0;
    for (let i = 0; i < (TR.count ? VANS[TR.risk] || 0 : 0); i++) this.leaveVan({ id: i, van: true, hl: 2.45, hw: 0.98, v: 0 });
    for (let i = 0; i < n; i++) {
      const kind = KINDS[i], c = { id: i, kind, rider: true, side: 0.8, top: kind === 'scooter' ? 5.8 + Math.random() * 0.9 : kind === 'kidbike' ? 3.4 : 4.3 + Math.random() * 1.3, x: 0, z: 0, psi: 0, v: 0, a: 0, roll: 0 };
      this.riders.push(c); TR.spawn(c);
    }
  }
  clear() { this.now = null; this.wait = this.gap() * 0.5; for (const r of this.riders) { r.near = null; r.follow = 0; } }
  gap() { const [a, b] = EVERY[this.traffic.risk] || EVERY[0]; return a + Math.random() * b; }
  get kids() { const n = this.now; return n?.kid ? [n.kid] : n?.driver ? [n.driver] : []; } // everyone on foot who belongs to a surprise
  get busy() { const n = this.now; return !!n && !n.past && n.step !== 4 && !(n.step === -1 && (n.type === 'door' || this.traffic.player.w?.s < n.s - 45)); } // something is happening ahead of the player

  // ---- a delivery van left in the lane, always where there is room to go round it
  leaveVan(V) {
    const TR = this.traffic, T = this.town, P = TR.player, L = this.long ??= T.edges.filter((e) => !e.rural && !e.ring && e.ok !== false && e.len > 74 && !(e.oneway && (T.real ? T.count(e, e.oneway) : 1) < 2)), near = L.filter((e) => { const m = T.point(e, 1, e.len / 2, 0), d = Math.hypot(m.x - P.x, m.z - P.z); return d < 270 + e.len / 2 && d > 105 - e.len / 2; }); TR.crash?.shoved.delete(V); this.vans = this.vans.filter((q) => q !== V); if (V.home) V.home = null; V.body = null;
    for (let k = 0; k < 160; k++) {
      const e = pick(near); if (!e) return false; const sense = e.oneway || pick([1, -1]), lanes = T.real ? T.count(e, sense) : e.oneway ? 1 : e.lanes, s = 34 + Math.random() * (e.len - 70), mid = T.laneLat(e, 0), p = T.point(e, sense, s, mid + 0.55), far = Math.hypot(p.x - P.x, p.z - P.z);
      if (far < 105 || far > 270 || e === P.w?.edge || lanes < 2 && e.oneway || this.vans.some((q) => q.e === e)) continue;
      const at = sense > 0 ? s : e.len - s; if (T.zebras.some((z) => z.edge === e && Math.abs(z.s - at) < 19) || TR.halts.some((h) => h.e === e && h.sense === sense && Math.abs(h.s - s) < 24)) continue;
      let ok = true; for (let d = -14; d <= 14 && ok; d += 2) for (const l of [-1.05, 0, 1.05]) { const q = T.point(e, sense, s + d, mid - 2.05 + l); if (!T.isRoad(q.x, q.z)) ok = false; } if (!ok) continue;
      const q = T.point(e, sense, s, mid - 2.05); if (T.parked.some((o) => { const [f, r] = this.local(q, o.x, o.z); return Math.abs(f) < 14 && Math.abs(r) < 1.95; }) || TR.movers.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 26)) continue;
      Object.assign(V, { e, sense, s, x: p.x, z: p.z, psi: p.psi, across: lanes < 2, by: null, seen: false }); this.vans.push(V); return true;
    }
    return false;
  }
  watchVans(dt) {
    const TR = this.traffic, P = TR.player, w = P.w, n = TR.count ? VANS[TR.risk] || 0 : 0;
    for (const V of this.vans) {
      const d = w?.edge === V.e && w.sense === V.sense ? V.s - w.s : null, mine = d != null && Math.abs(d) < 15 && w.lat < this.town.laneLat(V.e, 0) - 0.75;
      V.by = mine ? P : TR.movers.find((c) => c.pass === V && Math.abs(V.s - c.path.s0 - c.s) < 14) || null; if (d != null && d < -5 && d > -12 && !V.seen) { V.seen = true; this.log.push({ type: 'van' }); }
    }
    if ((this.vanT -= dt) > 0) return; this.vanT = 1.5; const V = this.vans.find((q) => Math.hypot(q.x - P.x, q.z - P.z) > 290); if (V) this.leaveVan(V); else if (this.vans.length < n) this.leaveVan({ id: this.vans.length, van: true, hl: 2.45, hw: 0.98, v: 0 });
  }
  // What blocks the player's own lane between `back` metres behind and `far` ahead: a van, or a bus at its stop.
  block(w, far = 32, back = 0) {
    if (!w?.edge || w.lane > 0) return null; const on = (q, s) => { const d = s - w.s; return d > -back && d < far ? { d, q } : null; };
    for (const V of this.vans) if (V.e === w.edge && V.sense === w.sense) { const r = on(V, V.s); if (r) return r; }
    for (const c of this.traffic.cars) if (c.bus && c.dwell > 0 && c.w?.edge === w.edge && c.w.sense === w.sense) { const r = on(c, c.w.s); if (r) return r; } return null;
  }
  tow(P) { for (const V of [...this.vans]) if (Math.hypot(V.x - P.x, V.z - P.z) < 16) this.leaveVan(V); } // the player is put down here

  // ---- a parked car that pulls out: it indicates first, and never when you are already beside it
  startOut(P) {
    const q = this.spot(P), T = this.town; if (!q || this.out || P.w.lane > 0) return false; const lat0 = T.laneLat(q.e, 0), path = T.lanePath(q.e, q.sense, 0), o = T.point(q.e, q.sense, q.s, lat0);
    for (const p of T.parked) {
      if (p.body || Math.hypot(p.x - o.x, p.z - o.z) > 24) continue; const [f0] = this.local(o, p.x, p.z); if (f0 < 0 || f0 > Math.min(18, q.end - q.s - 14)) continue; const s = q.s + f0, a = T.point(q.e, q.sense, s, lat0), [f, r] = this.local(a, p.x, p.z);
      if (Math.abs(f) > 0.8 || r < 1.9 || r > 3.7 || Math.abs(wrap(p.psi - a.psi)) > 0.25 || path.len - (s - path.s0) < 18 || T.parked.some((k) => { if (k === p) return false; const [g, h] = this.local(a, k.x, k.z); return g > 1 && g < 9.6 && Math.abs(h - r) < 1.6; }) || this.vans.some((V) => V.e === q.e && V.sense === q.sense && Math.abs(V.s - s) < 30)) continue;
      const c = this.out = { id: 97, src: p, path, s: s - path.s0, out: { path, s: s - path.s0, S: r }, x: p.x, z: p.z, psi: p.psi, v: 0, a: 0, ind: -1, stuck: 0, waited: 0, next: null, q: null, pass: null, back: null, t: 0, going: false, w: null }; p.home0 = { x: p.x, z: p.z, psi: p.psi }; p.out = true; this.traffic.plan(c);
      this.now = { type: 'out', e: q.e, sense: q.sense, s, t: 0, car: p }; return true;
    }
    return false;
  }
  pullOut(dt) {
    const c = this.out, TR = this.traffic, P = TR.player; if (!c) return; c.t += dt; const p = c.src;
    if (!c.going) { const mine = c.path.s0 + c.s; c.ind = -1; if (c.t > 1.5) c.going = TR.bodies().every((b) => { if (b === c || b.w?.edge !== c.path.edge || b.w.sense !== c.path.sense) return true; const d = mine - b.w.s; return d < -7 || d > Math.max(6, b.v * 1.2 + 4.5) || b.v < 0.3 && d > 5; }) && !TR.peds.some((q) => q.on && Math.hypot(q.x - c.x, q.z - c.z) < 7); }
    else if (!c.gone && c.path === c.out.path && c.s - c.out.s < 2 && P.speed > 0.4 && P.w?.edge === c.path.edge && P.w.sense === c.path.sense && c.path.s0 + c.s - P.w.s > -4.5 && c.path.s0 + c.s - P.w.s < 5.5 + P.speed * 1.2) { c.v = 0; c.a = -1; c.ind = -1; } // you set off as well: it waits
    else if (!c.gone) { TR.drive(c, dt); if (c.path === c.out.path && c.s - c.out.s < 8) c.ind = -1; }
    if (!c.loose) c.hazard = false; p.x = c.x; p.z = c.z; p.psi = c.psi; const h = p.home0;
    if (c.going && c.t > 8 && Math.hypot(c.x - P.x, c.z - P.z) > 90 && Math.hypot(h.x - P.x, h.z - P.z) > 90) this.goHome();
  }
  goHome() { const c = this.out; if (!c) return; Object.assign(c.src, c.src.home0); c.src.out = false; this.out = null; }

  // ---- someone is hit: they are knocked down and slide to a stop
  knock(who, P, v) { const s = Math.sin(P.psi), c = Math.cos(P.psi), k = Math.min(11, 1.5 + v * 0.8); const side = -1, l = side * k * 0.52; /* towards the open middle of the road, not under the parked cars */ who.fall = { t: 0, vx: s * k - c * l, vz: c * k + s * l, psi: P.psi, v, side }; who.v = 0; this.fallen.push(who); }
  slide(dt) { for (const q of this.fallen) { const f = q.fall; f.t += dt; const v = Math.hypot(f.vx, f.vz), k = Math.max(0, v - (f.t < 0.35 ? 1 : 5) * dt) / (v || 1); f.vx *= k; f.vz *= k; const x = q.x + f.vx * dt, z = q.z + f.vz * dt; if ((this.traffic.crash?.room(x, z) ?? 9) > 0.5) { q.x = x; q.z = z; } } }
  tidy() { // after an accident: nobody is left lying in the road
    for (const q of this.fallen) { q.fall = null; if (q.rider) this.traffic.spawn(q); else { q.t = 999; q.gone = true; } } this.fallen = []; this.traffic.people.list = this.traffic.people.list.filter((p) => !p.gone && !p.lead?.gone); for (const z of this.town.zebras) z.peds = z.peds.filter((p) => p.t < 900); if (this.traffic.busy) this.traffic.busy = this.traffic.busy.filter((p) => p.t < 900); this.clear();
  }

  // ---- where along the player's street could it happen?
  kerb(e, sense, side) { return e.hw ?? (sense * side > 0 ? e.wr : e.wl); }
  // `early` metres more, for what the driver can see coming: a child playing, somebody sitting in a parked car.
  spot(P, early = 0) { // far enough ahead to stop: reaction time, braking distance on this road, and some more
    const T = this.town, w = P.w, v = P.speed; if (!w?.edge || w.edge.rural || w.edge.ring || v < 3.5 || P.parking || P.vx < 0 || w.lat < 0 && !w.edge.oneway) return null;
    const d = this.need(v) + early; return { e: w.edge, sense: w.sense, s: w.s + d, end: w.s + w.rem - 7, mid: T.laneLat(w.edge, w.lane) };
  }
  need(v) { return v * 2.7 + v * v / (11 * (this.traffic.grip || 1)) + 5; }
  local(q, x, z) { const dx = x - q.x, dz = z - q.z, s = Math.sin(q.psi), c = Math.cos(q.psi); return [dx * s + dz * c, dz * s - dx * c]; } // forwards, right
  playKid(P) { // a child already playing on the pavement, a good way off; it does not always run out
    if (P.w?.edge && P.w.edge.limit > 30 && Math.random() < 0.8) return false; const far = Math.max(24, 60 - this.need(P.speed)); if (![[far, 13], [20, 13], [far, 8], [20, 8], [far], [20]].some((a) => this.startKid(P, ...a))) return false;
    const n = this.now; Object.assign(n, { step: -1, runs: Math.random() < (this.traffic.risk > 1 ? 0.65 : 0.3), stops: Math.random() < 0.35, deep: 0 }); const w = this.town.point(n.e, n.sense, n.s, 0); n.along = [Math.sin(w.psi), Math.cos(w.psi)];
    const L = Math.hypot(n.b.x - n.a.x, n.b.z - n.a.z), out = [(n.a.x - n.b.x) / L, (n.a.z - n.b.z) / L]; for (const d of [1.3, 0.8, 0.4]) if ([-1.2, 0, 1.2].every((k) => (this.traffic.crash?.room(n.a.x + out[0] * d + n.along[0] * k, n.a.z + out[1] * d + n.along[1] * k) ?? 9) > 0.35)) { n.deep = d; break; } n.out = out; this.play(n, 0); return true;
  }
  play(n, dt) { // kicking a ball or following the dog up and down the pavement
    n.pt = (n.pt ?? Math.random() * 6) + dt; const put = (o, u, d) => { const x = n.a.x + n.along[0] * u + n.out[0] * d, z = n.a.z + n.along[1] * u + n.out[1] * d, m = Math.hypot(x - o.x, z - o.z); if (dt && m > 0.002) { o.psi = Math.atan2(x - o.x, z - o.z); if (o === n.kid) o.q += m; } if (o === n.lead) o.v = dt ? m / dt : 0; o.x = x; o.z = z; };
    n.lead.carried = false; n.kid.t += dt; put(n.lead, Math.sin(n.pt * 0.9) * 1.25, n.deep - 0.35); put(n.kid, Math.sin(n.pt * 0.9 - 0.75) * 1.05, n.deep + 0.15); n.kid.on = false;
  }
  runOut(n) { // off it goes: from wherever the ball is now, straight across the street
    const l = n.lead, k = n.kid; n.off = [k.x - l.x, k.z - l.z]; n.a = { x: l.x, z: l.z }; n.len = Math.hypot(n.b.x - n.a.x, n.b.z - n.a.z); n.psi = l.psi = Math.atan2(n.b.x - n.a.x, n.b.z - n.a.z); l.d = 0; k.d = 0; n.step = 0; n.t = 0;
  }
  startKid(P, early = 0, open = 2.6) { // open: metres of kerb without parked cars in front of it, so that it can be seen
    const q = this.spot(P, early), T = this.town; if (!q) return false; const side = Math.random() < 0.72 ? 1 : -1, from = this.kerb(q.e, q.sense, side) + 0.8; if (from > 9) return false;
    for (let s = q.s; s < Math.min(q.end, q.s + (open > 3 ? 26 : 14)); s += 0.35) {
      const a = T.point(q.e, q.sense, s, side * from), b = T.point(q.e, q.sense, s, q.mid + side * 0.3);
      if (T.zebras.some((z) => z.edge === q.e && Math.hypot(z.x - a.x, z.z - a.z) < 11) || T.parked.some((p) => { const [f, r] = this.local(a, p.x, p.z); return f > -open && f < 2.6 && Math.abs(r) < 5; }) || (this.traffic.crash?.room(a.x, a.z) ?? 9) < 0.4 || T.isRoad(a.x, a.z) || T.isle?.(a.x, a.z) || T.inHouse?.(a.x, a.z) || this.vanNear(q, s)) continue;
      const len = Math.hypot(b.x - a.x, b.z - a.z), psi = Math.atan2(b.x - a.x, b.z - a.z);
      this.now = { type: 'kid', e: q.e, sense: q.sense, s, t: 0, len, a, b, psi, step: 0, lead: { kind: Math.random() < 0.65 ? 'ball' : 'dog', x: a.x, z: a.z, psi, d: 0.5, v: 0 }, kid: { x: a.x, z: a.z, psi, q: 0, d: 0, t: 0, on: false, wait: false, kid: true, run: true, speed: 0 } };
      return true;
    }
    return false;
  }
  vanNear(q, s) { return this.vans.some((V) => V.e === q.e && Math.abs((V.sense === q.sense ? V.s : V.e.len - V.s) - s) < 20); }
  sitDoor(P) { if (!this.startDoor(P, 24) && !this.startDoor(P, 12)) return false; this.now.step = -1; return true; } // somebody has just parked: the brake lights are still on
  startDoor(P, early = 0) {
    const q = this.spot(P, early), T = this.town; if (!q) return false; const o = T.point(q.e, q.sense, q.s, 0);
    if (this.vanNear(q, q.s + 9)) return false; const list = T.parked.filter((p) => { if (p.body || p.out) return false; const [f, r] = this.local(o, p.x, p.z); if (f < 0 || f > Math.min(18, q.end - q.s) || Math.abs(wrap(p.psi - o.psi)) > 0.25 && Math.abs(Math.sin(p.psi - o.psi)) > 0.25) return false; const lat = r - 1.79 - q.mid; return r > 0 && lat > 0.93 && lat < 1.7; }); // a car in the middle of its lane just gets past
    if (!list.length) return false; const p = pick(list), [f] = this.local(o, p.x, p.z), right = Math.cos(p.psi - o.psi) > 0 ? -1 : 1; // which of its sides faces the road
    this.now = { type: 'door', e: q.e, sense: q.sense, s: q.s + f, t: 0, car: p, right, open: 0 }; return true;
  }
  get doors() { // solid while open, for js/crash.js
    const n = this.now; if (n?.type !== 'door' || n.open < 0.1 || n.torn) return []; const { car: p, right } = n, a = n.open * 1.13, sn = Math.sin(p.psi), cs = Math.cos(p.psi), hx = p.x + sn * 0.6 - cs * 0.86 * right, hz = p.z + cs * 0.6 + sn * 0.86 * right;
    const vx = -sn * Math.cos(a) - cs * right * Math.sin(a), vz = -cs * Math.cos(a) + sn * right * Math.sin(a); return [{ x: hx + vx * 0.5, z: hz + vz * 0.5, psi: Math.atan2(vx, vz), hl: 0.5, hw: 0.04, im: 0, ii: 0, vX: 0, vZ: 0, r: 0 }];
  }

  // The driver gets out once nobody is passing, shuts the door and walks round the back to the pavement.
  getOut(n, P, dt) {
    const p = n.car, at = (f, r) => [p.x + Math.sin(p.psi) * f + Math.cos(p.psi) * r * -1, p.z + Math.cos(p.psi) * f + Math.sin(p.psi) * r], o = -n.right; // o: the side the door is on, 1 is its right
    if (!n.driver) { if (n.torn || n.open < 0.95 || Math.hypot(P.x - p.x, P.z - p.z) < (P.speed > 1 ? 9 : 5) || this.traffic.bodies().some((b) => b !== P && b.v > 1 && Math.hypot(b.x - p.x, b.z - p.z) < 13)) return; const [x, z] = at(-0.1, o * 1.0); n.driver = { x, z, psi: p.psi + Math.PI, q: 0, t: 0, on: true, wait: false, pace: 1.25, speed: 1.25, kid: false, lap: 0 }; }
    const d = n.driver; if (d.fall) return; d.t += dt; const way = [at(-0.5, o * 1.25), at(-2.95, o * 1.25), at(-2.95, -o * 1.1), at(-2.95, -o * 2.35)], to = way[d.lap]; if (d.t < 1) return; if (!to) { this.join(d, n); n.driver = null; n.left = true; return; }
    const dx = to[0] - d.x, dz = to[1] - d.z, l = Math.hypot(dx, dz), k = Math.min(l, 1.25 * dt); if (l < 0.03) { d.lap++; return; } d.x += dx / l * k; d.z += dz / l * k; d.q += k; d.psi = Math.atan2(dx, dz); d.on = this.town.isRoad(d.x, d.z);
  }
  join(p, n) { // from here on js/walkers.js looks after them
    const e = n.e, T = this.town, u = T.where(p.x, p.z, n.car.psi).u ?? (n.sense > 0 ? n.s : e.len - n.s), side = (() => { const a = T.point(e, 1, u, 3), b = T.point(e, 1, u, -3); return Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? 1 : -1; })();
    Object.assign(p, { e, u, side, way: 1, deep: 0.95, walk: true, on: false, wait: false, t: 0, rest: 0, tired: 30, lookT: 0, turn: null, aim: null, slow: 0 }); this.traffic.people.list.push(p);
  }
  tear(d, P) { this.now.torn = { x: d.x, z: d.z, psi: d.psi, y: 0, vy: 2.2, vx: Math.sin(P.psi) * P.vx * 0.75, vz: Math.cos(P.psi) * P.vx * 0.75, spin: 7, roll: 0 }; }
  fling(o, dt) { o.vy -= 9.8 * dt; o.y = Math.max(0, o.y + o.vy * dt); const down = o.y === 0; if (down) { o.vy = 0; const v = Math.hypot(o.vx, o.vz), k = Math.max(0, v - 7 * dt) / (v || 1); o.vx *= k; o.vz *= k; o.spin *= k; } o.x += o.vx * dt; o.z += o.vz * dt; o.psi += o.spin * dt; o.roll = Math.min(1, o.roll + dt * 2.6); }

  runKid(n, P, dt) {
    if (n.kid.fall || n.lead.fall) { n.lead.v = 0; return; } const { kid: k, lead: l } = n;
    if (n.step === -1 || n.step === 4 && n.along) { this.play(n, dt); if (n.step === 4 || n.past) return; if (this.busy && P.speed < 1 && (n.calm = (n.calm || 0) + dt) > 3) { n.past = true; return; } /* you stopped to wait: the child stays on the pavement */ if (!n.runs) return; const w = P.w; if (w?.edge === n.e && w.sense === n.sense && P.speed > 2.5) { const d = n.s - w.s, need = this.need(P.speed); if (d <= need && d > need - 6) this.runOut(n); } return; }
    const at = (o, d) => { const r = o === k && n.off ? Math.max(0, 1 - d / 1.5) : 0; o.x = n.a.x + (n.b.x - n.a.x) * d / n.len + r * (n.off?.[0] || 0); o.z = n.a.z + (n.b.z - n.a.z) * d / n.len + r * (n.off?.[1] || 0); }, curb = Math.max(0.1, 0.45 + (n.deep || 0)); k.t += dt;
    const go = (to, v) => { // stops rather than running through a car
      const sg = Math.sign(to - k.d), d = k.d + sg * Math.min(Math.abs(to - k.d), v * dt), x = n.a.x + (n.b.x - n.a.x) * (d + sg * 0.5) / n.len, z = n.a.z + (n.b.z - n.a.z) * (d + sg * 0.5) / n.len, [f, r] = this.local(P, x, z);
      if (Math.abs(f) < 2.4 && Math.abs(r) < 1.15) return false; k.psi = n.psi + (sg < 0 ? Math.PI : 0); k.q += Math.abs(d - k.d); k.d = d; return Math.abs(to - d) < 0.01;
    };
    if (n.step < 2) { const u = Math.min(1, n.t / 1.7), d = 0.5 + (n.len - 0.5) * (1 - (1 - u) ** 1.7); l.v = (d - l.d) / Math.max(dt, 1e-4); l.d = d; l.psi = n.psi; }
    if (n.step === 0 && n.t > 0.8) n.step = 1;
    k.wait = n.step === 1 && !!n.stops && !n.past && P.speed > 1.2; // some children do stop at the kerb and look first
    if (n.step === 1 && k.wait) go(curb, 2.6); else if (n.step === 1 && go(n.len - 0.45, 2.9)) { n.step = 2; n.held = 0; }
    if (n.step === 2 && (n.held += dt) > 1.5 && (P.speed < 1.5 || n.past || n.held > 7)) n.step = 3; // picks it up, and stays there while a car is still coming
    if (n.step === 3) { if (go(0, n.along ? 1.7 : 2.2)) n.step = 4; l.d = Math.max(0, k.d - (l.kind === 'dog' ? 0.6 : 0)); l.psi = k.psi; l.v = 1.7; l.carried = l.kind === 'ball'; if (n.step === 4) l.v = 0; }
    at(k, k.d); at(l, l.d); k.on = this.town.isRoad(k.x, k.z);
  }

  passed(r, P) { // the space left beside a cyclist, judged once the whole car has gone by
    const [f, right] = this.local(r, P.x, P.z), v = P.speed; if (Math.cos(P.psi - r.psi) < 0.7 || Math.abs(right) > 5 || Math.abs(f) > 12) { r.near = null; return; }
    if (Math.abs(f) < 2.95) { if (v > r.v + 0.4 && v > 2 && P.vx > 0) r.near = Math.min(r.near ?? 9, Math.abs(right) - 1.22); } else if (f < 0) r.near = null; else if (r.near != null) { this.log.push({ type: 'rider', kind: r.kind, gap: r.near }); r.near = null; r.follow = -30; }
  }
  // The cyclist in front of the player in the same street, and how far off, or null.
  ahead(w, far = 26, back = 0) { let b = null; if (w?.edge) for (const r of this.riders) if (r.w?.edge === w.edge && r.w.sense === w.sense) { const d = r.w.s - w.s; if (d > -back && d < far && (!b || d < b.d)) b = { r, d }; } return b; }

  update(dt) {
    const TR = this.traffic, P = TR.player; if (!TR.risk) return;
    this.slide(dt); this.watchVans(dt); this.pullOut(dt);
    for (const r of this.riders) {
      if (r.fall) continue; TR.drive(r, dt); r.wob = (r.wob ?? r.id * 2) + dt * Math.min(1, r.v / 3); r.side = 0.8 + 0.09 * Math.sin(r.wob * 1.1) + 0.05 * Math.sin(r.wob * 2.7); if (Math.hypot(r.x - P.x, r.z - P.z) > 210) { TR.spawn(r); r.near = null; } r.roll += r.v * dt; this.passed(r, P);
    }
    const f = this.ahead(P.w, 16); if (f && P.speed > 1.5 && (f.r.follow = (f.r.follow || 0) + dt) > 9) { f.r.follow = -30; this.log.push({ type: 'rider', kind: f.r.kind, gap: 9 }); } // staying behind is fine too
    const n = this.now; if (!n) { if ((this.wait -= dt) <= 0 && !this.surprise(P)) this.wait = 0.4; return; }
    n.t += dt; const w = P.w, away = Math.hypot(P.x - (n.a || n.car).x, P.z - (n.a || n.car).z);
    if (!n.past && (w?.edge !== n.e || w.sense !== n.sense || w.s > n.s + 3.2)) { n.past = true; n.pastT = n.t; if (w?.edge === n.e && n.step !== -1) this.log.push({ type: n.type }); }
    if (n.type === 'kid') { this.runKid(n, P, dt); if (n.past && (n.along ? TR.people.hidden(n.kid.x, n.kid.z) : (n.step === 4 || away > 60) && away > 32) || n.t > 120 && away > 62) this.end(); }
    else if (n.type === 'out') { if (n.t > 9 && !this.out?.going || n.past || !this.out) { if (!n.past) this.log.push({ type: 'out' }); this.end(); } else if (this.out.going && this.out.s - this.out.out.s > 24) { this.log.push({ type: 'out' }); this.end(); } }
    else if (n.step === -1) { const d = n.s - (w?.s ?? 0), need = this.need(P.speed); if (n.past || w?.edge === n.e && w.sense === n.sense && d <= need && d > need - 6 || n.t > 25) { n.step = 0; n.t = 0; if (n.past) this.end(); } }
    else { if (n.torn) this.fling(n.torn, dt); if (!n.left && (n.past || P.speed < 1.2 && n.t > 3 || n.driver)) this.getOut(n, P, dt); const shut = n.torn ? n.past && n.t > n.pastT + 1.5 || n.t > 14 : n.left || n.driver?.lap > 0 || n.t > 40 && !n.driver; n.open = Math.max(0, Math.min(1, n.open + (shut ? -dt : dt) / 0.7)); if (shut && !n.driver) n.past = true; if (shut && !n.open && !n.driver) this.end(); }
  }
  surprise(P) { // on "some" it waits for a place where the chosen one fits, so that the mix stays as it should
    if (this.traffic.risk > 1) return ['playKid', 'playKid', 'sitDoor', 'startOut'].sort(() => Math.random() - 0.5).some((k) => this[k](P));
    if (!this.like || ++this.tries > 60) { this.like = pick(USUAL); this.tries = 0; } if (!this[this.like](P)) return false; this.like = null; return true;
  }
  end() { this.now = null; this.wait = this.gap(); }
}
