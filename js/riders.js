// How the surprises in js/hazards.js look: bicycles, e-scooters and their riders, the ball, the dog and the open door.
import * as THREE from '../vendor/three.module.js';
import { merge } from './looks.js';
import { Person, BODY } from './people.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
const tube = (a, b, r = 0.016) => { const p = new V3(...a), q = new V3(...b), d = q.clone().sub(p); return new THREE.CylinderGeometry(r, r, d.length(), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())).translate(...p.add(q).multiplyScalar(0.5).toArray()); };
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), wheel = (r, t, spokes) => ({ tyre: new THREE.TorusGeometry(r - t, t, 8, 28).rotateY(Math.PI / 2), spokes: merge([new THREE.CylinderGeometry(0.025, 0.025, 0.09, 8).rotateZ(Math.PI / 2), ...Array.from({ length: spokes }, (_, i) => { const a = i / spokes * Math.PI * 2; return tube([0, 0, 0], [0, Math.cos(a) * (r - t), Math.sin(a) * (r - t)], spokes > 6 ? 0.003 : 0.012); })]) });
const lamp = (c, x, y, z) => new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6).translate(x, y, z), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6 }));
const PAINT = [0x2c6e9e, 0x1d1f22, 0xb23a2e, 0x2f7d5b, 0xe0a22a, 0x8a8f94], VEST = 0xd6e233, CRANK = [0.28, -0.02];

class Rider {
  constructor(r) {
    const bike = this.bike = r.kind !== 'scooter', kid = r.kind === 'kidbike', g = this.g = new THREE.Group(), black = std(0x17181a, { roughness: 0.8 }), metal = std(0xb7bcc0, { metalness: 0.7, roughness: 0.35 }), paint = std(PAINT[r.id % PAINT.length], { metalness: 0.3 });
    const add = (geo, m, to = g) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; to.add(o); return o; }, P = this.p = new Person({ ride: true }), T = this.T = P.tall; this.wheels = [];
    const put = (R, t, n, z) => { const w = new THREE.Group(), q = wheel(R, t, n); w.position.set(0, R, z); add(q.tyre, black, w); add(q.spokes, metal, w); g.add(w); this.wheels.push([w, R]); };
    if (bike) {
      const seat = this.seat = 0.21 + 0.775 * T, bb = [0, ...CRANK], st = [0, seat - 0.12, -0.2]; put(0.34, 0.021, 16, -0.45); put(0.34, 0.021, 16, 0.6);
      add(merge([tube(bb, st, 0.017), tube([0, 0.82, -0.155], [0, 0.88, 0.36], 0.017), tube(bb, [0, 0.76, 0.4], 0.021), ...[-1, 1].flatMap((s) => [tube([s * 0.03, 0.28, -0.05], [s * 0.05, 0.34, -0.45], 0.01), tube([s * 0.02, 0.8, -0.16], [s * 0.05, 0.34, -0.45], 0.009), tube([s * 0.045, 0.7, 0.42], [s * 0.045, 0.34, 0.6], 0.012)]), tube([0, 0.7, 0.42], [0, 0.96, 0.345], 0.02)]), paint);
      add(merge([tube([0, 0.96, 0.345], [0, 1.03, 0.33], 0.014), tube([-0.25, 1.04, 0.3], [0.25, 1.04, 0.3], 0.012)]), metal); add(merge([tube([0, seat - 0.12, -0.2], [0, seat - 0.05, -0.215], 0.014), new THREE.SphereGeometry(1, 12, 8).scale(0.075, 0.03, 0.13).translate(0, seat - 0.05, -0.21), ...[-1, 1].map((s) => tube([s * 0.25, 1.04, 0.3], [s * 0.15, 1.04, 0.3], 0.018))]), black);
      this.crank = new THREE.Group(); this.crank.position.set(0, ...CRANK); g.add(this.crank); add(merge([new THREE.CylinderGeometry(0.09, 0.09, 0.008, 20).rotateZ(Math.PI / 2).translate(0.05, 0, 0), tube([0.07, 0, 0], [0.07, -0.17, 0], 0.01), tube([-0.07, 0, 0], [-0.07, 0.17, 0], 0.01)]), metal, this.crank); this.pedals = [-1, 1].map(() => add(box(0.09, 0.02, 0.07, 0, 0, 0), black));
      g.add(lamp(0xfff3d0, 0, 0.98, 0.4), lamp(0xff2a1c, 0, seat - 0.2, -0.24)); if (kid) g.scale.setScalar(0.7);
    } else {
      put(0.115, 0.03, 5, -0.5); put(0.115, 0.03, 5, 0.46);
      add(merge([box(0.15, 0.05, 0.72, 0, 0.12, -0.1), tube([0, 0.12, 0.24], [0, 0.26, 0.41], 0.026), tube([0, 0.2, 0.44], [0, 1.1, 0.31], 0.021), ...[-1, 1].map((s) => tube([s * 0.05, 0.115, 0.46], [s * 0.03, 0.27, 0.42], 0.012)), box(0.09, 0.012, 0.26, 0, 0.245, -0.5)]), std(r.id % 4 === 1 ? 0x222427 : 0x6d7478, { metalness: 0.4 })); add(tube([-0.23, 1.11, 0.3], [0.23, 1.11, 0.3], 0.015), black);
      g.add(lamp(0xfff3d0, 0, 0.98, 0.36), lamp(0xff2a1c, 0, 0.27, -0.63));
    }
    // the rider: the crossbar, seat and pedals say where the hips, hands and feet go
    g.add(P.g); P.g.visible = true; this.lean = bike ? 0.5 : 0.07; const L = this.lean, hipY = this.hipY = bike ? this.seat : 0.145 + (0.085 + 0.8) * T, hipZ = this.hipZ = bike ? -0.2 : -0.17, h = BODY.HIP * T; P.body.rotation.x = L; P.body.position.set(0, hipY - h * Math.cos(L), hipZ - h * Math.sin(L)); P.head.rotation.x = -L * 0.85;
    if (r.id % 3 !== 2 || !bike) { P.hair?.forEach((o) => (o.visible = false)); const c = std(pickOf([0xe9e9e6, 0x1f2326, 0xc8412f, 0x2c6e9e], r.id), { roughness: 0.4 }); add(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.096, 0.095, 0.122).translate(0, 0.158, -0.008), c, P.head); add(new THREE.TorusGeometry(0.078, 0.005, 6, 20, Math.PI).rotateZ(Math.PI).scale(1, 1.25, 1).translate(0, 0.13, 0.02), black, P.head); }
    if (r.id % 2 === 0) P.top.color.set(VEST); this.arm(P, hipY, hipZ, L, bike ? [1.05, 0.28] : [1.12, 0.28]); this.legs(0);
  }
  // Two-bone reach from (y, z) to the target; bend is +1 for knees, -1 for elbows. Returns world angles of both bones.
  reach(y, z, ty, tz, a, b, bend) { const dy = y - ty, dz = tz - z, d = Math.min(Math.hypot(dy, dz), (a + b) * 0.998), to = Math.atan2(dz, dy), up = to + bend * Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))), ky = y - a * Math.cos(up), kz = z + a * Math.sin(up); return [up, Math.atan2(tz - kz, ky - ty)]; }
  arm(P, hy, hz, L, [gy, gz]) { const T = this.T, u = (BODY.SHOULDER - BODY.HIP) * T, [a, b] = this.reach(hy + u * Math.cos(L), hz + u * Math.sin(L), gy, gz, (BODY.SHOULDER - BODY.ELBOW) * T, (BODY.ELBOW - 0.86) * T, -1); for (const [s, e] of P.arms) { s.rotation.x = -a - L; e.rotation.x = a - b; } }
  legs(turn) {
    const P = this.p, T = this.T, L = this.lean; P.legs.forEach(([hip, knee, foot], i) => {
      const s = i ? 1 : -1, at = turn + (i ? 0 : Math.PI), py = this.bike ? CRANK[0] - 0.17 * Math.cos(at) : 0.145, pz = this.bike ? CRANK[1] - 0.17 * Math.sin(at) : i ? 0.02 : -0.3; if (this.bike) this.pedals[i].position.set(s * 0.115, py, pz);
      const [a, b] = this.reach(this.hipY, this.hipZ, py + BODY.ANKLE * T + 0.01, pz - 0.05, (BODY.HIP - BODY.KNEE) * T, (BODY.KNEE - BODY.ANKLE) * T, 1); hip.rotation.x = -a - L; knee.rotation.x = a - b; foot.rotation.x = b;
    });
  }
  signal(ind, dt) { // an arm out before turning
    this.out ??= [0, 0]; this.p.arms.forEach(([a, b], i) => { const base = (this.arm0 ??= this.p.arms.map(([p, q]) => [p.rotation.x, p.rotation.z, q.rotation.x]))[i], s = i ? 1 : -1, on = ind === -s ? 1 : 0, k = this.out[i] += (on - this.out[i]) * Math.min(1, dt * 7); a.rotation.x = base[0] * (1 - k) - this.lean * 0.4 * k; a.rotation.z = base[1] + s * 1.35 * k; b.rotation.x = base[2] * (1 - k); });
  }
  wreck(r, dt) { // the bike goes over and loses a wheel; its rider is thrown clear
    const f = r.fall, g = this.g, u = Math.min(1, f.t / 0.4), P = this.p; if (!this.broken) { this.broken = true; this.at = { x: r.x, z: r.z, psi: r.psi }; g.parent.add(P.g); P.g.scale.setScalar(1); this.free = { x: 0, v: 1.4 + f.v * 0.1 }; }
    g.position.set(this.at.x + (r.x - this.at.x) * 0.55 + Math.cos(f.psi) * f.side * 0.5 * u, 0.06 * u, this.at.z + (r.z - this.at.z) * 0.55 - Math.sin(f.psi) * f.side * 0.5 * u); g.rotation.set(0, this.at.psi + f.side * 0.7 * u, f.side * 1.48 * u, 'YXZ');
    this.free.v = Math.max(0, this.free.v - dt * 1.1); this.free.x += this.free.v * dt; const w = this.wheels[1][0]; w.position.z = (this.z0 ??= w.position.z) + this.free.x * 0.7; w.rotation.y = 0.9 * u; P.g.position.set(r.x + Math.sin(f.psi) * 0.7 * u, 0, r.z + Math.cos(f.psi) * 0.7 * u); P.lie(f);
  }
  update(r, dt) {
    if (r.fall) { this.wreck(r, dt); return; }
    const g = this.g, turn = dt > 0 ? Math.atan2(Math.sin(r.psi - (this.psi ?? r.psi)), Math.cos(r.psi - (this.psi ?? r.psi))) / dt : 0; this.psi = r.psi; g.position.set(r.x, 0, r.z); g.rotation.set(0, r.psi, 0); this.tilt = (this.tilt || 0) + (Math.max(-0.22, Math.min(0.22, -turn * r.v * 0.09)) - (this.tilt || 0)) * Math.min(1, dt * 5); this.foot = (this.foot || 0) + ((r.v < 0.25 && this.bike ? 1 : 0) - (this.foot || 0)) * Math.min(1, dt * 6); g.rotateZ(this.tilt + 0.1 * this.foot); this.signal(r.v > 0.6 && !r.path?.turn ? r.ind || 0 : 0, dt);
    const k = g.scale.x; for (const [w, R] of this.wheels) w.rotation.x = r.roll / R / k; if (this.bike) { const c = r.roll / k / 0.34 * 0.42; this.crank.rotation.x = c; this.legs(c); if (this.foot > 0.02) { const [hip, knee] = this.p.legs[0], [a, b] = this.reach(this.hipY, this.hipZ, BODY.ANKLE * this.T - 0.03, 0.02, (BODY.HIP - BODY.KNEE) * this.T, (BODY.KNEE - BODY.ANKLE) * this.T, 1), f = this.foot; hip.rotation.x += (-a - this.lean - hip.rotation.x) * f; knee.rotation.x += (a - b - knee.rotation.x) * f; hip.rotation.z = -0.16 * f; } else this.p.legs[0][0].rotation.z = 0; } // a foot on the ground while waiting
  }
}
const pickOf = (a, i) => a[i % a.length];

function dog() {
  const g = new THREE.Group(), coat = std(0x9a6a3c, { roughness: 0.95 }), dark = std(0x4a3020, { roughness: 0.95 }), ball = (x, y, z, a, b, c) => new THREE.SphereGeometry(1, 14, 10).scale(x, y, z).translate(a, b, c), add = (geo, m, to = g) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; to.add(o); return o; };
  add(merge([ball(0.095, 0.11, 0.25, 0, 0.36, 0), ball(0.07, 0.1, 0.1, 0, 0.44, 0.22), ball(0.07, 0.072, 0.085, 0, 0.53, 0.3), ball(0.036, 0.034, 0.07, 0, 0.505, 0.39)]), coat); add(merge([...[-1, 1].map((s) => ball(0.018, 0.055, 0.032, s * 0.068, 0.535, 0.28)), ball(0.016, 0.014, 0.014, 0, 0.515, 0.458), ...[-1, 1].map((s) => ball(0.009, 0.01, 0.008, s * 0.034, 0.553, 0.368))]), dark);
  const tail = add(tube([0, 0, 0], [0, 0.17, -0.12], 0.017), coat); tail.position.set(0, 0.42, -0.23); const legs = [[-0.06, 0.16], [0.06, 0.16], [-0.06, -0.17], [0.06, -0.17]].map(([x, z]) => { const o = add(merge([new THREE.CylinderGeometry(0.028, 0.018, 0.3, 8).translate(0, -0.15, 0), ball(0.024, 0.016, 0.036, 0, -0.3, 0.012)]), coat); o.position.set(x, 0.316, z); return o; }); return { g, tail, legs };
}

export class Surprises {
  constructor(group) { this.group = group; this.models = []; }
  update(H, dt, kerb) {
    const n = H.now, G = this.group; H.riders.forEach((r, i) => { let m = this.models[i]; if (m?.broken && !r.fall) { G.remove(m.g, m.p.g); m = null; } if (!m) { m = this.models[i] = new Rider(r); G.add(m.g); } m.g.visible = true; m.update(r, dt); }); for (let i = H.riders.length; i < this.models.length; i++) { this.models[i].g.visible = false; if (this.models[i].broken) this.models[i].p.g.visible = false; }
    const l = n?.lead; for (const k of ['ball', 'dog']) if (this[k] && l?.kind !== k) this[k].g.visible = false;
    if (l) {
      const m = this[l.kind] ??= (() => { const q = l.kind === 'dog' ? dog() : { g: new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 14), new THREE.MeshStandardMaterial({ map: ballTex(), roughness: 0.5 })) }; q.g.castShadow = true; G.add(q.g); return q; })(), floor = H.town.isRoad(l.x, l.z) ? 0 : kerb; m.g.visible = !l.burst; this.run = (this.run || 0) + (l.fall ? 0 : l.v) * dt;
      if (l.kind === 'ball') { const hop = n.t < 1.7 ? Math.abs(Math.sin(n.t * 5.2)) * 0.5 * Math.exp(-n.t * 1.7) : 0; m.g.position.set(l.x + (l.carried ? Math.sin(l.psi) * 0.2 : 0), l.carried ? 0.72 + floor : floor + 0.115 + hop, l.z + (l.carried ? Math.cos(l.psi) * 0.2 : 0)); if (!l.carried) m.g.rotation.set(this.run / 0.115, l.psi, 0, 'YXZ'); }
      else { m.g.position.set(l.x, floor + (l.v > 0.3 ? Math.abs(Math.sin(this.run * 4)) * 0.05 : 0), l.z); m.g.rotation.y = l.psi; m.g.rotation.z = l.fall ? 1.5 * Math.min(1, l.fall.t / 0.35) * l.fall.side : 0; if (l.fall) m.g.position.y = 0.1; m.tail.rotation.z = l.fall ? 0 : Math.sin(n.t * 14) * 0.5; m.legs.forEach((o, i) => { o.rotation.x = l.v > 0.3 ? 0.65 * Math.sin(this.run * 8 + (i % 3 ? Math.PI : 0)) : 0; }); }
    }
    const d = n?.torn || H.doors[0]; if (this.door) this.door.visible = !!d;
    if (d) { if (!this.door) { const o = this.door = new THREE.Group(), add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; o.add(q); }; this.skin = std(0xffffff, { roughness: 0.32 }); add(box(0.055, 0.55, 1, 0, 0.61, 0), this.skin); add(merge([box(0.03, 0.42, 0.035, 0, 1.09, 0.46), box(0.03, 0.035, 0.8, 0, 1.3, 0.09), box(0.03, 0.42, 0.035, 0, 1.09, -0.3), box(0.062, 0.4, 0.86, 0, 0.6, 0.02)]), std(0x1a1b1d, { roughness: 0.8 })); G.add(o); } this.skin.color.setHex(this.tint?.(n.car) ?? 0xdddddd); this.door.position.set(d.x, 0, d.z); this.door.rotation.set(0, d.psi, (d.roll || 0) * 1.5, 'YXZ'); this.door.position.y = (d.y || 0) + (d.roll || 0) * 0.03; }
  }
}
function ballTex() { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); ['#e5322d', '#f6f3ea', '#2f6fd0', '#f6f3ea', '#f4c81d', '#f6f3ea'].forEach((k, i) => { g.fillStyle = k; g.fillRect(i * 128 / 6, 0, 22, 64); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
