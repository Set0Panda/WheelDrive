// Draws the practice yard of js/yard.js: its paint, kerbs, cones and fence.
import * as THREE from '../vendor/three.module.js';
import * as L from './looks.js';
import { DRILLS, fence, place } from './yard.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
const picture = (w, h, draw) => { const t = L.texture(L.canvas(w, h, draw)); t.colorSpace = THREE.SRGBColorSpace; return t; };

export function drawYard(group, Y) {
  const G = new THREE.Group(); group.add(G);
  // Paint: each strip is a thin rectangle, all in one mesh.
  const pos = [], idx = [], strip = (d, r0, f0, r1, f1, w = 0.1, y = 0.012) => {
    const l = Math.hypot(r1 - r0, f1 - f0) || 1, nr = (f1 - f0) / l * w / 2, nf = -(r1 - r0) / l * w / 2, n = pos.length / 3;
    for (const [r, f] of [[r0 + nr, f0 + nf], [r1 + nr, f1 + nf], [r1 - nr, f1 - nf], [r0 - nr, f0 - nf]]) { const p = place(d, r, f); pos.push(p.x, y, p.z); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const kerbs = [], cones = [], done = new Set();
  for (const d of DRILLS) {
    if (d.stalls && !done.has(d.at.join())) { const q = d.stalls; done.add(d.at.join()); for (let r = q.r0; r < q.r1 + 0.1; r += q.gap) strip(d, r, q.f0, r, q.f1, 0.12); strip(d, q.r0, q.f1, q.r1, q.f1, 0.12); }
    for (const k of d.kerbs || []) kerbs.push([d, k]);
    d.cones?.forEach(([r, f], i) => cones.push({ d, i, ...place(d, r, f) }));
  }
  const paint = new THREE.BufferGeometry(); paint.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); paint.setIndex(idx); paint.computeVertexNormals();
  const white = new THREE.Mesh(paint, new THREE.MeshStandardMaterial({ color: 0xeeece4, roughness: 0.75, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); white.receiveShadow = true; G.add(white);

  const stone = L.grime(new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.9 }), { scale: 1.5, lo: 0.62, hi: 1.05 });
  for (const [d, [r0, f0, r1, f1]] of kerbs) { const p = place(d, (r0 + r1) / 2, (f0 + f1) / 2), o = new THREE.Mesh(new THREE.BoxGeometry(r1 - r0, 0.13, f1 - f0), stone); o.position.set(p.x, 0.065, p.z); o.rotation.y = p.psi; o.receiveShadow = o.castShadow = true; G.add(o); }

  // Traffic cones: orange with a white band, on a square foot.
  const skin = picture(16, 128, (g) => { g.fillStyle = '#ff5a12'; g.fillRect(0, 0, 16, 128); g.fillStyle = '#f6f5f0'; g.fillRect(0, 34, 16, 34); }), n = cones.length;
  const body = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.028, 0.135, 0.68, 24, 1).translate(0, 0.37, 0), new THREE.MeshStandardMaterial({ map: skin, roughness: 0.55 }), n), foot = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.035, 0.36).translate(0, 0.02, 0), new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.8 }), n);
  for (const o of [body, foot]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; G.add(o); }
  const stand = (c, i) => { M.compose(V.set(c.x, 0, c.z), Q.identity(), ONE); body.setMatrixAt(i, M); foot.setMatrixAt(i, M); };
  const lie = (p, i) => { Q.setFromAxisAngle(UP, p.psi).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.13)); M.compose(V.set(p.x, 0.17, p.z), Q, ONE); body.setMatrixAt(i, M); foot.setMatrixAt(i, M); };
  cones.forEach(stand);

  // Fence: posts, a rail at the top and wire between them.
  const { x0, x1, z0, z1 } = Y, steel = new THREE.MeshStandardMaterial({ color: 0x8d9498, roughness: 0.5, metalness: 0.5 }), wire = picture(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.strokeStyle = '#b4babd'; g.lineWidth = 3; g.beginPath(); for (const k of [-64, 0, 64]) { g.moveTo(k, 0); g.lineTo(k + 64, 64); g.moveTo(k + 64, 0); g.lineTo(k, 64); } g.stroke(); });
  wire.wrapS = wire.wrapT = THREE.RepeatWrapping; const net = new THREE.MeshStandardMaterial({ map: wire, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 });
  const posts = fence().filter((_, i) => i % 4 < 2), P = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8).translate(0, 0.75, 0), steel, posts.length); posts.forEach(([x, z], i) => P.setMatrixAt(i, M.makeTranslation(x, 0, z))); P.castShadow = true; G.add(P);
  for (const [x, z, w, a] of [[(x0 + x1) / 2, z0, x1 - x0, 0], [(x0 + x1) / 2, z1, x1 - x0, 0], [x0, (z0 + z1) / 2, z1 - z0, Math.PI / 2], [x1, (z0 + z1) / 2, z1 - z0, Math.PI / 2]]) {
    const g = new THREE.PlaneGeometry(w, 1.35), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 4, uv.getY(i) * 5.4); const o = new THREE.Mesh(g, net); o.position.set(x, 0.76, z); o.rotation.y = a; G.add(o);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.05), steel); rail.position.set(x, 1.45, z); rail.rotation.y = a; rail.castShadow = true; G.add(rail);
  }
  const face = (w, h, draw, x, z, a, W, H) => { const o = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.04), new THREE.MeshStandardMaterial({ map: picture(w, h, draw), roughness: 0.5 })); o.position.set(x, 1.9, z); o.rotation.y = a; o.castShadow = true; G.add(o); };
  const board = (g) => { g.fillStyle = '#0b4ea2'; g.fillRect(0, 0, 1024, 192); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(12, 12, 1000, 168); g.fillStyle = '#fff'; g.font = 'bold 92px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillText('PISTA DE PRÁCTICAS', 512, 128, 940); };
  face(1024, 192, board, 486, z1, Math.PI, 6.4, 1.2); face(1024, 192, board, x1, 160, -Math.PI / 2, 6.4, 1.2); face(1024, 192, board, 530, z0, 0, 6.4, 1.2);

  // The box to stop in glows on the ground during an exercise.
  const goal = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: 0x2fd873, transparent: true, opacity: 0.2, depthWrite: false }), edge = new THREE.MeshBasicMaterial({ color: 0x3be07a, transparent: true, opacity: 0.9, depthWrite: false }); goal.visible = false; G.add(goal);
  const quad = (w, l, m, x = 0, z = 0) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), m); o.position.set(x, 0.03, z); goal.add(o); };
  return {
    show(run) { // run: the exercise that is on, or nothing
      goal.visible = !!run; cones.forEach((c, i) => { const p = run?.drill === c.d && run.down.get(c.i); if (p) lie(p, i); else stand(c, i); }); body.instanceMatrix.needsUpdate = foot.instanceMatrix.needsUpdate = true; if (!run) return;
      goal.position.set(run.goal.x, 0, run.goal.z); goal.rotation.y = run.goal.psi; if (goal.of === run.drill.id) return; goal.of = run.drill.id; for (const o of [...goal.children]) { goal.remove(o); o.geometry.dispose(); }
      const [w, l] = run.drill.box; quad(w * 2, l * 2, glow); for (const s of [1, -1]) { quad(0.09, l * 2, edge, s * w); quad(w * 2, 0.09, edge, 0, s * l); }
    },
  };
}
