// What a crash leaves behind: dents in the bodywork and a shower of bits.
import * as THREE from '../vendor/three.module.js';

// Push the panels in around a point. px, pz: where (metres left and forward of the
// car's middle); dx, dz: which way the metal goes; depth in metres.
export function dent(shell, px, pz, dx, dz, depth) {
  if (depth < 0.01) return; const R = 0.55 + depth * 1.6;
  shell.traverse((m) => {
    if (!m.isMesh || m.position.lengthSq() > 1e-6) return;
    if (!m.userData.whole) { m.userData.whole = m.geometry; m.geometry = m.geometry.clone(); }
    const P = m.geometry.attributes.position, O = m.userData.whole.attributes.position, N = m.geometry.attributes.normal; let hit = false;
    for (let i = 0; i < P.count; i++) {
      const x = O.getX(i), y = O.getY(i), z = O.getZ(i), ux = x - px, uz = z - pz, d = Math.hypot(ux, (y - 0.62) * 0.75, uz) / R; if (d >= 1) continue; hit = true;
      const w = (1 - d * d) ** 2 * depth * (0.72 + 0.28 * Math.sin(x * 23 + y * 31 + z * 19)); let nx = P.getX(i) + dx * w, nz = P.getZ(i) + dz * w; const far = Math.hypot(nx - x, nz - z), cap = 0.3; if (far > cap) { nx = x + (nx - x) * cap / far; nz = z + (nz - z) * cap / far; }
      P.setXYZ(i, nx, P.getY(i) - w * 0.12, nz);
      if (N) { const t = w * 3.2 * Math.sin(x * 17 + z * 13 + y * 29), a = N.getX(i) - ux * w * 4, b = N.getY(i) + t * 0.5, c = N.getZ(i) - uz * w * 4, l = Math.hypot(a, b, c) || 1; N.setXYZ(i, a / l, b / l, c / l); }
    }
    if (hit) { P.needsUpdate = true; if (N) N.needsUpdate = true; }
  });
}
export function repair(shell) { shell.traverse((m) => { if (m.userData.whole) { m.geometry.dispose(); m.geometry = m.userData.whole; m.userData.whole = null; } }); }

export class Debris {
  constructor(scene, sparks = false) {
    this.n = 70; this.last = sparks ? 0.45 : 6; this.bits = []; this.at = 0; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3();
    const o = this.o = new THREE.InstancedMesh(sparks ? new THREE.BoxGeometry(0.16, 0.035, 0.035) : new THREE.BoxGeometry(0.05, 0.012, 0.035), sparks ? new THREE.MeshBasicMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.3 }), this.n); o.frustumCulled = false; o.visible = false; const c = new THREE.Color();
    for (let i = 0; i < this.n; i++) { this.bits.push({ life: 0 }); o.setColorAt(i, c.setHex(sparks ? [0xffd27a, 0xffa030, 0xfff0c0][i % 3] : [0xdfe6ea, 0x1b1c1e, 0xb3140f, 0xcfd6db, 0xff8a1c][i % 5])); } scene.add(o);
  }
  burst(x, z, nx, nz, v, count, [cx, cz] = [0, 0]) { for (let i = 0; i < count; i++) { const b = this.bits[this.at = (this.at + 1) % this.n], a = (Math.random() - 0.5) * 2.4, k = (0.4 + Math.random()) * Math.min(5, v * 0.45), c = Math.cos(a), s = Math.sin(a), side = Math.random() < 0.5 ? 1 : -1; Object.assign(b, { life: this.last, x, y: 0.35 + Math.random() * 0.4, z, vx: (nx * c - nz * s) * k * side + cx, vz: (nz * c + nx * s) * k * side + cz, vy: 1 + Math.random() * 2.2, a: Math.random() * 6, w: Math.random() * 16 }); } this.o.visible = true; }
  clear() { for (const b of this.bits) b.life = 0; this.o.visible = false; }
  update(dt) {
    if (!this.o.visible) return; let any = false;
    this.bits.forEach((b, i) => { if (b.life > 0) { any = true; b.life -= dt; if (b.y > 0.02 || b.vy > 0) { b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; if (b.y < 0.02) { b.y = 0.02; b.vy = b.vy < -1.5 ? -b.vy * 0.25 : 0; b.vx *= 0.5; b.vz *= 0.5; } } }
      const s = b.life > 0 ? Math.min(1, b.life) : 0; this.o.setMatrixAt(i, this.M.compose(this.V.set(b.x || 0, b.y || 0, b.z || 0), this.Q.setFromEuler(this.E.set(b.a || 0, (b.a || 0) * 0.7, 0)), this.S.setScalar(s))); });
    this.o.instanceMatrix.needsUpdate = true; if (!any) this.o.visible = false;
  }
}
