// Things that surprise you in a street: cyclists and e-scooters in the lane, children
// running after a ball or a dog, and doors that open on parked cars. No drawing here.
import { wrap } from './town.js';

const KINDS = ['bike', 'scooter', 'bike', 'scooter', 'kidbike', 'bike'], HOW_MANY = [0, 3, 6], EVERY = [[1e9, 0], [28, 26], [13, 12]]; // off, some, lots
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Hazards {
  constructor(town, traffic) { this.town = town; this.traffic = traffic; this.riders = []; this.now = null; this.log = []; this.wait = 9; }

  reset() {
    const TR = this.traffic, n = HOW_MANY[TR.risk] || 0; this.clear(); this.log.length = 0; this.riders = [];
    for (let i = 0; i < n; i++) {
      const kind = KINDS[i], c = { id: i, kind, rider: true, side: 0.8, top: kind === 'scooter' ? 5.6 + Math.random() * 0.9 : kind === 'kidbike' ? 3.4 : 4.2 + Math.random(), x: 0, z: 0, psi: 0, v: 0, a: 0, roll: 0 };
      this.riders.push(c); TR.spawn(c);
    }
  }
  clear() { this.now = null; this.wait = this.gap() * 0.5; for (const r of this.riders) { r.near = null; r.follow = 0; } }
  gap() { const [a, b] = EVERY[this.traffic.risk] || EVERY[0]; return a + Math.random() * b; }
  get kids() { return this.now?.kid ? [this.now.kid] : []; }
  get busy() { return !!this.now && !this.now.past && this.now.step !== 4; } // something is happening ahead of the player

  // ---- where along the player's street could it happen?
  kerb(e, sense, side) { return e.hw ?? (sense * side > 0 ? e.wr : e.wl); }
  spot(P) { // far enough ahead to stop: reaction time, braking distance on this road, and some more
    const T = this.town, w = P.w, v = P.speed; if (!w?.edge || w.edge.rural || w.edge.ring || v < 3.5 || P.parking || P.vx < 0 || w.lat < 0 && !w.edge.oneway) return null;
    const d = v * 2.7 + v * v / (11 * (this.traffic.grip || 1)) + 5; return { e: w.edge, sense: w.sense, s: w.s + d, end: w.s + w.rem - 7, mid: T.laneLat(w.edge, w.lane) };
  }
  local(q, x, z) { const dx = x - q.x, dz = z - q.z, s = Math.sin(q.psi), c = Math.cos(q.psi); return [dx * s + dz * c, dz * s - dx * c]; } // forwards, right
  startKid(P) {
    const q = this.spot(P), T = this.town; if (!q) return false; const side = Math.random() < 0.72 ? 1 : -1, from = this.kerb(q.e, q.sense, side) + 0.8; if (from > 9) return false;
    for (let s = q.s; s < Math.min(q.end, q.s + 14); s += 0.35) {
      const a = T.point(q.e, q.sense, s, side * from), b = T.point(q.e, q.sense, s, q.mid + side * 0.3);
      if (T.zebras.some((z) => z.edge === q.e && Math.hypot(z.x - a.x, z.z - a.z) < 11) || T.parked.some((p) => { const [f, r] = this.local(a, p.x, p.z); return Math.abs(f) < 2.6 && Math.abs(r) < 5; }) || (this.traffic.crash?.room(a.x, a.z) ?? 9) < 0.4 || T.isRoad(a.x, a.z)) continue;
      const len = Math.hypot(b.x - a.x, b.z - a.z), psi = Math.atan2(b.x - a.x, b.z - a.z);
      this.now = { type: 'kid', e: q.e, sense: q.sense, s, t: 0, len, a, b, psi, step: 0, lead: { kind: Math.random() < 0.65 ? 'ball' : 'dog', x: a.x, z: a.z, psi, d: 0.5, v: 0 }, kid: { x: a.x, z: a.z, psi, q: 0, d: 0, t: 0, on: false, wait: false, kid: true, run: true, speed: 0 } };
      return true;
    }
    return false;
  }
  startDoor(P) {
    const q = this.spot(P), T = this.town; if (!q) return false; const o = T.point(q.e, q.sense, q.s, 0);
    const list = T.parked.filter((p) => { if (p.body) return false; const [f, r] = this.local(o, p.x, p.z); if (f < 0 || f > Math.min(18, q.end - q.s) || Math.abs(wrap(p.psi - o.psi)) > 0.25 && Math.abs(Math.sin(p.psi - o.psi)) > 0.25) return false; const lat = r - 1.79 - q.mid; return r > 0 && lat > 0.93 && lat < 1.7; }); // a car in the middle of its lane just gets past
    if (!list.length) return false; const p = pick(list), [f] = this.local(o, p.x, p.z), right = Math.cos(p.psi - o.psi) > 0 ? -1 : 1; // which of its sides faces the road
    this.now = { type: 'door', e: q.e, sense: q.sense, s: q.s + f, t: 0, car: p, right, open: 0 }; return true;
  }
  get doors() { // solid while open, for js/crash.js
    const n = this.now; if (n?.type !== 'door' || n.open < 0.1) return []; const { car: p, right } = n, a = n.open * 1.13, sn = Math.sin(p.psi), cs = Math.cos(p.psi), hx = p.x + sn * 0.6 - cs * 0.86 * right, hz = p.z + cs * 0.6 + sn * 0.86 * right;
    const vx = -sn * Math.cos(a) - cs * right * Math.sin(a), vz = -cs * Math.cos(a) + sn * right * Math.sin(a); return [{ x: hx + vx * 0.5, z: hz + vz * 0.5, psi: Math.atan2(vx, vz), hl: 0.5, hw: 0.04, im: 0, ii: 0, vX: 0, vZ: 0, r: 0 }];
  }

  runKid(n, P, dt) {
    const { kid: k, lead: l } = n, at = (o, d) => { o.x = n.a.x + (n.b.x - n.a.x) * d / n.len; o.z = n.a.z + (n.b.z - n.a.z) * d / n.len; }; k.t += dt;
    const go = (to, v) => { // stops rather than running through a car
      const sg = Math.sign(to - k.d), d = k.d + sg * Math.min(Math.abs(to - k.d), v * dt), x = n.a.x + (n.b.x - n.a.x) * (d + sg * 0.5) / n.len, z = n.a.z + (n.b.z - n.a.z) * (d + sg * 0.5) / n.len, [f, r] = this.local(P, x, z);
      if (Math.abs(f) < 2.4 && Math.abs(r) < 1.15) return false; k.psi = n.psi + (sg < 0 ? Math.PI : 0); k.q += Math.abs(d - k.d); k.d = d; return Math.abs(to - d) < 0.01;
    };
    if (n.step < 2) { const u = Math.min(1, n.t / 1.7), d = 0.5 + (n.len - 0.5) * (1 - (1 - u) ** 1.7); l.v = (d - l.d) / Math.max(dt, 1e-4); l.d = d; l.psi = n.psi; }
    if (n.step === 0 && n.t > 0.8) n.step = 1;
    if (n.step === 1 && go(n.len - 0.45, 2.9)) { n.step = 2; n.held = 0; }
    if (n.step === 2 && (n.held += dt) > 1.5 && (P.speed < 1.5 || n.past || n.held > 7)) n.step = 3; // picks it up, and stays there while a car is still coming
    if (n.step === 3) { if (go(0, 2.2)) n.step = 4; l.d = Math.max(0, k.d - (l.kind === 'dog' ? 0.6 : 0)); l.psi = k.psi; l.v = 2.2; l.carried = l.kind === 'ball'; if (n.step === 4) l.v = 0; }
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
    for (const r of this.riders) {
      TR.drive(r, dt); if (Math.hypot(r.x - P.x, r.z - P.z) > 210) { TR.spawn(r); r.near = null; } r.roll += r.v * dt; this.passed(r, P);
    }
    const f = this.ahead(P.w, 16); if (f && P.speed > 1.5 && (f.r.follow = (f.r.follow || 0) + dt) > 9) { f.r.follow = -30; this.log.push({ type: 'rider', kind: f.r.kind, gap: 9 }); } // staying behind is fine too
    const n = this.now; if (!n) { if ((this.wait -= dt) <= 0 && !(Math.random() < 0.55 ? this.startKid(P) || this.startDoor(P) : this.startDoor(P) || this.startKid(P))) this.wait = 0.4; return; }
    n.t += dt; const w = P.w, away = Math.hypot(P.x - (n.a || n.car).x, P.z - (n.a || n.car).z);
    if (!n.past && (w?.edge !== n.e || w.sense !== n.sense || w.s > n.s + 3.2)) { n.past = true; n.pastT = n.t; if (w?.edge === n.e) this.log.push({ type: n.type }); }
    if (n.type === 'kid') { this.runKid(n, P, dt); if (n.past && (n.step === 4 || away > 60) && away > 32 || n.t > 90 && away > 20) this.end(); }
    else { const shut = n.past && n.t > n.pastT + 1.5 || n.t > 14; n.open = Math.max(0, Math.min(1, n.open + (shut ? -dt : dt) / 0.7)); if (shut) n.past = true; if (shut && !n.open) this.end(); }
  }
  end() { this.now = null; this.wait = this.gap(); }
}
