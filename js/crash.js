// Collisions in the town. Cars are boxes with mass and spin; buildings, trees and
// posts do not move. Parked and moving cars get shoved, spin and slide to a stop.
// Headings and spin follow physics.js: positive to the left.
import { fence } from './yard.js';
const HL = 2.13, HW = 0.9, MASS = 1250, IM = 1 / MASS, II = 1 / (MASS * 1.7), CELL = 12;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// How two boxes overlap: normal from b to a, depth and contact point; or null.
export function overlap(a, b) {
  const dx = a.x - b.x, dz = a.z - b.z, ax = (o) => [[Math.sin(o.psi), Math.cos(o.psi)], [Math.cos(o.psi), -Math.sin(o.psi)]], A = ax(a), B = ax(b); let best = null;
  for (const [nx, nz] of [...A, ...B]) {
    const ext = (o, X) => o.hl * Math.abs(X[0][0] * nx + X[0][1] * nz) + o.hw * Math.abs(X[1][0] * nx + X[1][1] * nz), d = dx * nx + dz * nz, depth = ext(a, A) + ext(b, B) - Math.abs(d);
    if (depth <= 0) return null; if (!best || depth < best.depth) { const s = d < 0 ? -1 : 1; best = { nx: nx * s, nz: nz * s, depth }; }
  }
  let px = 0, pz = 0, n = 0; const inside = (o, X, x, z) => { const u = x - o.x, v = z - o.z; return Math.abs(u * X[0][0] + v * X[0][1]) <= o.hl + 0.02 && Math.abs(u * X[1][0] + v * X[1][1]) <= o.hw + 0.02; };
  for (const [o, X, q, Y] of [[a, A, b, B], [b, B, a, A]]) for (const f of [1, -1]) for (const s of [1, -1]) { const x = o.x + X[0][0] * o.hl * f + X[1][0] * o.hw * s, z = o.z + X[0][1] * o.hl * f + X[1][1] * o.hw * s; if (inside(q, Y, x, z)) { px += x; pz += z; n++; } }
  if (n) { best.x = px / n; best.z = pz / n; } else { const small = a.hl < b.hl ? a : b; best.x = small.x; best.z = small.z; }
  return best;
}

export class Crash {
  constructor(town, traffic) {
    this.town = town; this.traffic = traffic; traffic.crash = this; this.events = []; this.struck = null; this.scraped = 0; this.rubT = 0; this.touch = null; this.solids = new Map(); this.shoved = new Set();
    this.walls = town.buildings.map((b) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, psi: 0, hl: (b.z1 - b.z0) / 2, hw: (b.x1 - b.x0) / 2, im: 0, ii: 0, vX: 0, vZ: 0, r: 0 }));
    if (town.yard) for (const p of fence()) this.wall(...p);
  }
  wall(x, z, psi, hl, hw) { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; if (!this.solids.has(k)) this.solids.set(k, []); this.solids.get(k).push({ x, z, psi, hl, hw, im: 0, ii: 0, vX: 0, vZ: 0, r: 0 }); }
  posts(list) { for (const [x, z, r] of list) { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; if (!this.solids.has(k)) this.solids.set(k, []); this.solids.get(k).push({ x, z, psi: 0, hl: r, hw: r, im: 0, ii: 0, vX: 0, vZ: 0, r: 0 }); } }

  reset() { // everything back where it was
    for (const q of this.shoved) { Object.assign(q, q.home); q.body = null; } this.shoved.clear(); this.events.length = 0; this.scraped = this.rubT = 0;
    const H = this.traffic.hz; if (H.out) { H.goHome(); if (H.now?.type === 'out') H.end(); } if (H.now?.torn) H.end();
    for (const c of this.traffic.cars) if (c.loose) { c.loose = null; c.hazard = false; this.traffic.spawn(c); }
  }

  around(x, z) { const out = [], i = Math.floor(x / CELL), j = Math.floor(z / CELL); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = this.solids.get(`${i + a},${j + b}`); if (l) out.push(...l); } return out; }

  // How far a camera can go from (x, z) towards (dx, dz), a unit vector, before it is `pad` metres from a wall.
  sight(x, z, dx, dz, far, pad) {
    if (!Number.isFinite(x + z + dx + dz + far)) return 0; let best = far; const seen = new Set();
    const test = (o) => {
      if (seen.has(o)) return; seen.add(o); const sn = Math.sin(o.psi), cs = Math.cos(o.psi), ex = x - o.x, ez = z - o.z, p = [ex * sn + ez * cs, ex * cs - ez * sn], v = [dx * sn + dz * cs, dx * cs - dz * sn], h = [o.hl, o.hw];
      let m = pad; const gap = Math.max(Math.abs(p[0]) - h[0], Math.abs(p[1]) - h[1]); if (gap < 0) return; if (gap < pad) m = gap * 0.8; // already close to this one: only keep out of it
      let a = 0, b = best; for (let i = 0; i < 2; i++) { const H = h[i] + m; if (Math.abs(v[i]) < 1e-6) { if (Math.abs(p[i]) > H) return; continue; } const t = [(-H - p[i]) / v[i], (H - p[i]) / v[i]].sort((q, w) => q - w); a = Math.max(a, t[0]); b = Math.min(b, t[1]); if (a > b) return; }
      best = a;
    };
    for (const w of this.walls) if (Math.abs(w.x - x) < w.hw + far + pad && Math.abs(w.z - z) < w.hl + far + pad) test(w);
    for (let s = 0; s <= far + CELL / 2; s += CELL / 2) for (const o of this.around(x + dx * s, z + dz * s)) if (o.hl > 0.6 || o.hw > 0.6) test(o); // posts and trunks are too thin to matter
    return best;
  }

  // Balconies and awnings stick out up to 1.05 m from the walls, from 2.3 m up: how high a camera may be here.
  lid(x, z) { return 1.9 + Math.max(0, this.room(x, z) - 1.45) * 8; }
  room(x, z) { // metres to the nearest wall
    let room = 9; const test = (o) => { const sn = Math.sin(o.psi), cs = Math.cos(o.psi), ex = x - o.x, ez = z - o.z; room = Math.min(room, Math.hypot(Math.max(0, Math.abs(ex * sn + ez * cs) - o.hl), Math.max(0, Math.abs(ex * cs - ez * sn) - o.hw))); };
    for (const w of this.walls) if (Math.abs(w.x - x) < w.hw + 3 && Math.abs(w.z - z) < w.hl + 3) test(w);
    for (const o of this.around(x, z)) if (o.hl > 0.6 || o.hw > 0.6) test(o);
    return room;
  }

  hit(a, b) { // push two bodies apart and pass on the blow; returns how hard they met, in m/s
    const o = overlap(a, b); if (!o) return 0; if (!b.im && !b.who && b.hl > 0.6) this.touch = o; const { nx, nz } = o, sum = a.im + b.im; if (!sum) return 0;
    a.x += nx * o.depth * a.im / sum; a.z += nz * o.depth * a.im / sum; b.x -= nx * o.depth * b.im / sum; b.z -= nz * o.depth * b.im / sum;
    const ax = o.x - a.x, az = o.z - a.z, bx = o.x - b.x, bz = o.z - b.z, rel = () => [a.vX + a.r * az - b.vX - b.r * bz, a.vZ - a.r * ax - b.vZ + b.r * bx];
    const mass = (x, z) => sum + (az * x - ax * z) ** 2 * a.ii + (bz * x - bx * z) ** 2 * b.ii, push = (x, z, j) => { a.vX += x * j * a.im; a.vZ += z * j * a.im; a.r += (az * x - ax * z) * j * a.ii; b.vX -= x * j * b.im; b.vZ -= z * j * b.im; b.r -= (bz * x - bx * z) * j * b.ii; };
    let [vx, vz] = rel(); const vn = vx * nx + vz * nz; if (vn >= 0) return 0;
    const j = -(1 + (vn < -1 ? 0.14 : 0)) * vn / mass(nx, nz); push(nx, nz, j);
    [vx, vz] = rel(); const tx = -nz, tz = nx, vt = vx * tx + vz * tz, f = Math.max(-0.35 * j, Math.min(0.35 * j, -vt / mass(tx, tz))); push(tx, tz, f);
    if (-vn > 0.4) this.events.push({ a: a.who, b: b.who, x: o.x, z: o.z, nx, nz, v: -vn });
    return -vn;
  }

  // Parking sensors: metres from the front and rear bumpers to the nearest solid thing, up to 2.5.
  sensors(car, more = []) {
    const sn = Math.sin(car.psi), cs = Math.cos(car.psi), out = { front: 2.5, back: 2.5 }, near = (o, d) => Math.abs(o.x - car.x) < d && Math.abs(o.z - car.z) < d, T = this.town, TR = this.traffic;
    const list = [...more, ...this.walls.filter((w) => Math.abs(w.x - car.x) < w.hw + 6 && Math.abs(w.z - car.z) < w.hl + 6), ...this.around(car.x, car.z), ...[...T.parked.filter((q) => !q.out), ...TR.hz.vans, ...TR.movers].filter((q) => near(q, 11)).map((q) => ({ x: q.x, z: q.z, psi: q.psi, hl: q.rider ? 0.8 : q.hl || HL, hw: q.rider ? 0.3 : q.hw || HW })), ...TR.peds.filter((p) => near(p, 6)).map((p) => ({ x: p.x, z: p.z, psi: 0, hl: 0.25, hw: 0.25 }))];
    for (const [k, f] of [['front', HL], ['back', -HL]]) for (const r of [-0.8, -0.4, 0, 0.4, 0.8]) {
      const x = car.x + sn * f + cs * r, z = car.z + cs * f - sn * r;
      for (const o of list) { const s = Math.sin(o.psi), c = Math.cos(o.psi), ex = x - o.x, ez = z - o.z, a = Math.max(-o.hl, Math.min(o.hl, ex * s + ez * c)), b = Math.max(-o.hw, Math.min(o.hw, ex * c - ez * s)), nx = o.x + s * a + c * b - x, nz = o.z + c * a - s * b - z, d = Math.hypot(nx, nz); if (d < out[k] && (nx * sn + nz * cs) * Math.sign(f) >= d * 0.5) out[k] = d; } // only what is beyond the bumper, not beside it
    }
    return out;
  }

  // Returns 'ped', 'crash' or null for the player's car.
  step(dt, car) {
    const T = this.town, TR = this.traffic, M = car.spec.mass || MASS, speed = car.speed, speed0 = car.vx; this.events.length = 0;
    const sn = Math.sin(car.psi), cs = Math.cos(car.psi), me = { who: car, x: car.x, z: car.z, psi: car.psi, hl: HL, hw: HW, im: 1 / M, ii: 1 / (M * 1.7), vX: sn * car.vx + cs * car.vy, vZ: cs * car.vx - sn * car.vy, r: car.r };
    const wrapCar = (c, v) => ({ who: c, x: c.x, z: c.z, psi: c.psi, hl: c.hl || HL, hw: c.hw || HW, im: c.lorry ? IM / 16 : c.bus ? IM / 7 : c.van ? IM / 1.7 : IM, ii: c.lorry ? II / 200 : c.bus ? II / 40 : c.van ? II / 2 : II, vX: 0, vZ: 0, r: 0, ...v });
    const autos = TR.hz.out ? [...TR.cars, TR.hz.out] : TR.cars, loose = autos.filter((c) => c.loose), movers = [me, ...loose.map((c) => wrapCar(c, c.loose)), ...[...this.shoved].map((q) => wrapCar(q, q.body))], out = new Map(movers.map((m) => [m.who, m]));
    let worst = 0, mine = false, rear = false; let rub = null; this.struck = null; this.rammed = false; const D = TR.hz.doors[0];
    if (D && speed > 1.5 && Math.hypot(D.x - me.x, D.z - me.z) < 5) { const o = overlap(me, D); if (o) { TR.hz.tear(D, car); this.events.push({ a: car, b: null, x: o.x, z: o.z, nx: o.nx, nz: o.nz, v: speed }); me.vX *= 0.82; me.vZ *= 0.82; worst = speed; this.struck = { kind: 'door', v: speed }; } }
    movers.forEach((m, i) => {
      if (m !== me && !(Math.abs(m.vX) + Math.abs(m.vZ) + Math.abs(m.r) > 0.02)) return;
      const close = (o, d) => Math.abs(o.x - m.x) < d && Math.abs(o.z - m.z) < d, list = [];
      for (const w of this.walls) if (Math.abs(w.x - m.x) < w.hw + 3 && Math.abs(w.z - m.z) < w.hl + 3) list.push(w);
      list.push(...this.around(m.x, m.z).filter((o) => close(o, 3 + o.hl)));
      for (const o of movers) if (o !== m && (o.im && close(o, 3 + o.hl)) && (m === me || movers.indexOf(o) > i || !(Math.abs(o.vX) + Math.abs(o.vZ) > 0.02))) list.push(o);
      if (m === me) list.push(...TR.hz.doors);
      for (const q of T.parked) if (!q.body && !q.out && close(q, 5)) list.push(wrapCar(q)); for (const q of TR.hz.vans) if (!q.body && close(q, 6)) list.push(wrapCar(q));
      for (const c of autos) if (!c.loose && close(c, c.hl > 6 ? 12 : c.hl ? 8 : 5)) list.push(wrapCar(c, { vX: Math.sin(c.psi) * c.v, vZ: Math.cos(c.psi) * c.v }));
      for (let pass = 0; pass < 2; pass++) for (const o of list) { this.touch = null; const v = this.hit(m, o); if (m === me && this.touch) rub = this.touch; if (!v) continue; if (m === me || o === me) { worst = Math.max(worst, v); const q = m === me ? o : m, w = q.who, f = (q.x - me.x) * sn + (q.z - me.z) * cs; if (w?.path && f < -1.5 && speed0 >= -0.2 && (w.v || 0) * Math.cos(w.psi - car.psi) > speed0) rear = true; else mine = true; } if (o.im) out.set(o.who, o); }
    });
    this.rammed = rear && !mine; // somebody drove into the back of us
    if (worst) { // hand the result back to the driving model
      car.x = me.x; car.z = me.z; car.vx = me.vX * sn + me.vZ * cs; car.vy = me.vX * cs - me.vZ * sn; car.r = Math.max(-5, Math.min(5, me.r)); car.impact = Math.max(car.impact, Math.min(1, worst / 14));
    } else if (me.x !== car.x || me.z !== car.z) { car.x = me.x; car.z = me.z; }
    this.scrape(dt, car, rub);
    for (const [who, m] of out) {
      if (m === me) continue; const v = Math.hypot(m.vX, m.vZ), slow = Math.max(0, 1 - 6.5 * dt / Math.max(v, 1e-6)), b = { vX: m.vX * slow, vZ: m.vZ * slow, r: Math.sign(m.r) * Math.max(0, Math.abs(m.r) - 5 * dt) }; // tyres scrubbing sideways
      if (who.path && !who.loose && Math.hypot(m.vX - Math.sin(who.psi) * who.v, m.vZ - Math.cos(who.psi) * who.v) < 0.35) continue; // a touch: they carry on
      if (!who.path) who.home ??= { x: who.x, z: who.z, psi: who.psi };
      who.x = m.x + b.vX * dt; who.z = m.z + b.vZ * dt;
      if (who.path) { who.psi = wrap(m.psi + b.r * dt); who.loose = { ...b, t: who.loose?.t || 0, rest: who.loose?.rest || 0 }; who.v = v < 0.05 ? 0 : v; who.hazard = true; }
      else { who.psi = m.psi + b.r * dt; who.v = 0; who.body = b; this.shoved.add(who); }
    }
    // the edge of the world
    const [X0, X1, Z0, Z1] = T.bounds, ex = Math.max(X0, Math.min(X1, car.x)), ez = Math.max(Z0, Math.min(Z1, car.z)); if (ex !== car.x || ez !== car.z) { car.x = ex; car.z = ez; car.vx *= 0.8; }
    if (speed > 0.4 && this.person(car)) { return 'ped'; }
    if (speed > 0.4 && this.rider(car)) { return 'rider'; }
    return worst > 0.12 && speed > 0.25 ? 'crash' : null;
  }

  // Sliding along a wall or a barrier: metal on metal takes the speed off and wears the side of the car away.
  scrape(dt, car, rub) {
    if (rub && car.speed > 2) { this.rubT = 0.2; this.rub = rub; } const v = car.speed;
    if (this.rubT > 0 && v > 0.5) { this.rubT -= dt; this.free = 0; this.scraped += v * dt; const k = Math.max(0, 1 - 4.5 * dt / v); car.vx *= k; car.vy *= k; car.scrape = Math.min(1, 0.2 + v / 18); }
    else { car.scrape = 0; if ((this.free = (this.free || 0) + dt) > 1.5) this.scraped = 0; }
  }

  rider(c) { // only while the car is moving into them
    const t = this.traffic.time, me = { x: c.x, z: c.z, psi: c.psi, hl: HL, hw: HW }, r = this.traffic.hz.riders.find((q) => !(q.hurt > t) && !q.fall && Math.hypot(q.x - c.x, q.z - c.z) < 4 && ((q.x - c.x) * (Math.sin(c.psi) * c.vx - Math.sin(q.psi) * q.v) + (q.z - c.z) * (Math.cos(c.psi) * c.vx - Math.cos(q.psi) * q.v)) > 0 && overlap(me, { x: q.x, z: q.z, psi: q.psi, hl: 0.8, hw: 0.24 }));
    if (r) { r.hurt = t + 4; r.near = null; this.floor(r, r.kind === 'scooter' ? 'scooter' : 'cyclist', c); } return !!r;
  }
  // At more than a crawl the car knocks them down and slows; js/main.js then stops everything. Slower, they step away.
  floor(who, kind, c) {
    const v = c.speed; if (v < 1.4) { c.vx = c.vy = c.r = 0; if (!who.rider && !who.dog) who.speed = 2.6; return; }
    this.struck = { kind, v, who }; const s = Math.sin(c.psi), k = Math.cos(c.psi); this.events.push({ a: c, b: null, x: c.x + s * 2.1, z: c.z + k * 2.1, nx: -s, nz: -k, v: Math.min(v, 5), soft: true }); if (!who.dog) this.traffic.hz.knock(who, c, v); else this.traffic.hz.knock(who, c, v * 0.7); c.vx *= 0.85; c.vy *= 0.5;
  }
  person(c) {
    const s = Math.sin(c.psi), k = Math.cos(c.psi), l = this.traffic.hz.now?.lead, under = (q) => { const dx = q.x - c.x, dz = q.z - c.z, f = dx * s + dz * k; return f < 2.3 && f > -1.9 && Math.abs(dx * k - dz * s) < 0.95; };
    if (l && !l.fall && !l.burst && !l.carried && this.town.isRoad(l.x, l.z) && under(l)) { if (l.kind === 'ball') { l.burst = true; this.events.push({ a: null, b: null, x: l.x, z: l.z, nx: s, nz: k, v: 2.3 }); } else if (c.speed > 1.4) { l.dog = true; this.floor(l, 'dog', c); return true; } }
    const p = this.traffic.peds.find((q) => { if (q.fall || !q.on && c.speed < 1.4) return false; const dx = q.x - c.x, dz = q.z - c.z, f = dx * s + dz * k, r = Math.abs(dx * k - dz * s); return f < 2.3 && f > -2 && r < (q.on ? 1.05 : 0.95); }); // on the pavement too
    if (p) this.floor(p, p.kid ? 'child' : 'person', c); return !!p;
  }
}
