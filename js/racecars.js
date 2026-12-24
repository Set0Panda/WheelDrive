// The two circuit cars. Bodywork is built in code like everything else; how each
// one drives is in js/specs.js.
import * as THREE from '../vendor/three.module.js';
import * as L from './looks.js';
import { makeHatch } from './townview.js';

const paint = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, ...o });
const flat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, ...o });
const none = () => new THREE.Object3D();
const picture = (w, h, draw) => L.texture(L.canvas(w, h, draw), { repeat: false });
const label = (w, h, draw) => new THREE.MeshStandardMaterial({ map: picture(w, h, draw), transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

// Rings of [z, half width, underside, top, centre x], joined into a smooth skin.
function loft(rings, { n = 2.6, cap = true, steps = 6 } = {}) {
  const R = [], N = 32, P = [], U = [], I = [], cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < steps; k++) { const g = (j) => rings[Math.max(0, Math.min(rings.length - 1, j))], t = k / steps; R.push([0, 1, 2, 3, 4].map((q) => (q === 0 ? g(i)[0] + (g(i + 1)[0] - g(i)[0]) * t : cr(g(i - 1)[q] || 0, g(i)[q] || 0, g(i + 1)[q] || 0, g(i + 2)[q] || 0, t)))); }
  R.push([...rings.at(-1), 0].slice(0, 5));
  R.forEach(([z, w, y0, y1, x], r) => { for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), f = (v) => Math.sign(v) * Math.abs(v) ** (2 / n); P.push((x || 0) + Math.max(0.004, w) * f(c), (y0 + y1) / 2 + (y1 - y0) / 2 * f(s), z); U.push(r / (R.length - 1), k / N); } });
  for (let r = 0; r < R.length - 1; r++) for (let k = 0; k < N; k++) { const a = r * (N + 1) + k, b = a + N + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  if (cap) for (const [r, e] of [[0, 1], [R.length - 1, -1]]) { const c = P.length / 3, [z, , y0, y1, x] = R[r]; P.push(x || 0, (y0 + y1) / 2, z); U.push(r ? 1 : 0, 0.5); const q = P.length / 3; for (let k = 0; k <= N; k++) { const o = (r * (N + 1) + k) * 3; P.push(P[o], P[o + 1], P[o + 2]); U.push(r ? 1 : 0, k / N); } for (let k = 0; k < N; k++) e > 0 ? I.push(c, q + k, q + k + 1) : I.push(c, q + k + 1, q + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const bar = (w, h, d, x, y, z, rx = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z);
function rod(a, b, r = 0.012, flatten = 1) { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(r, r, D.length(), 8).scale(1, 1, flatten); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize())); return g.translate(...A.addScaledVector(D, 0.5).toArray()); }
const shadow = (w, l) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), Object.assign(L.decal(L.blob), { color: new THREE.Color(0), opacity: 0.8 })); m.position.y = 0.016; return m; };

export function makeF1(gaugeTex) {
  const g = new THREE.Group(), shell = new THREE.Group(), u = g.userData; g.add(shell); u.shell = shell;
  const yellow = 0xf2b705, body = paint(yellow), carbon = flat(0x141517, { roughness: 0.42, metalness: 0.25 }), dark = flat(0x050506, { roughness: 0.95 });
  const add = (geo, m, cast = true, to = shell) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; to.add(o); return o; }, both = (fn) => L.merge([fn(1), fn(-1)]);
  // nose and tub, side pods, engine cover
  add(loft([[2.72, 0.07, 0.17, 0.24], [2.5, 0.11, 0.17, 0.32], [2.0, 0.155, 0.19, 0.45], [1.4, 0.21, 0.17, 0.57], [0.8, 0.28, 0.13, 0.655], [0.3, 0.345, 0.11, 0.69], [-0.4, 0.37, 0.11, 0.7], [-0.75, 0.33, 0.11, 0.66]]), body);
  add(both((k) => loft([[0.42, 0.2, 0.24, 0.585, 0.53 * k], [0.25, 0.23, 0.17, 0.62, 0.55 * k], [-0.3, 0.26, 0.09, 0.61, 0.53 * k], [-1.0, 0.24, 0.09, 0.5, 0.44 * k], [-1.6, 0.17, 0.09, 0.38, 0.3 * k], [-2.05, 0.08, 0.1, 0.27, 0.16 * k]], { n: 3.4 })), body);
  add(both((k) => loft([[0.432, 0.165, 0.3, 0.55, 0.53 * k], [0.427, 0.165, 0.3, 0.55, 0.53 * k]], { n: 3.6, steps: 1 })), dark, false);
  add(loft([[-0.4, 0.15, 0.6, 1.02], [-0.55, 0.19, 0.45, 1.045], [-0.95, 0.21, 0.3, 0.97], [-1.5, 0.17, 0.2, 0.76], [-2.0, 0.1, 0.2, 0.55], [-2.3, 0.06, 0.24, 0.42]]), body);
  add(loft([[-0.388, 0.095, 0.84, 0.99], [-0.392, 0.095, 0.84, 0.99]], { steps: 1 }), dark, false); // airbox mouth
  const fin = new THREE.Shape([[-0.75, 0.95], [-2.15, 0.86], [-2.2, 0.5], [-1.4, 0.7]].map((p) => new THREE.Vector2(...p))); add(new THREE.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false }).translate(0, 0, -0.006).rotateY(-Math.PI / 2), carbon);
  // cockpit opening, headrest, driver
  add(new THREE.CylinderGeometry(1, 1, 0.012, 32).scale(0.235, 1, 0.43).translate(0, 0.7, -0.02), dark, false);
  add(new THREE.TorusGeometry(1, 0.13, 10, 40).rotateX(Math.PI / 2).scale(0.25, 0.32, 0.44).translate(0, 0.695, -0.03), carbon);
  const driver = u.driver = new THREE.Group(); shell.add(driver);
  add(new THREE.SphereGeometry(0.135, 24, 18).scale(1, 1.05, 1.14).translate(0, 0.83, -0.16), paint(0xf4f2ec), true, driver); add(new THREE.SphereGeometry(0.137, 24, 10, 0.55, 2.04, 1.15, 0.55).scale(1, 1.05, 1.14).translate(0, 0.83, -0.16), flat(0x08090b, { roughness: 0.05 }), false, driver); add(new THREE.TorusGeometry(0.128, 0.014, 6, 30).rotateX(Math.PI / 2).translate(0, 0.905, -0.16).scale(0.82, 1, 0.9), flat(0x1c4fa0), false, driver);
  add(new THREE.SphereGeometry(1, 16, 10).scale(0.22, 0.1, 0.13).translate(0, 0.69, -0.2), flat(0x1c4fa0), true, driver);
  const V = (a) => new THREE.Vector3(...a); // halo
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.3, 0.72, -0.5], [-0.3, 0.86, -0.3], [-0.27, 0.95, 0.05], [-0.13, 0.965, 0.33], [0, 0.965, 0.38], [0.13, 0.965, 0.33], [0.27, 0.95, 0.05], [0.3, 0.86, -0.3], [0.3, 0.72, -0.5]].map(V)), 48, 0.024, 10), carbon); add(rod([0, 0.96, 0.38], [0, 0.67, 0.58], 0.018, 2), carbon);
  // floor and wings
  add(L.merge([bar(1.42, 0.03, 2.5, 0, 0.065, -0.65), bar(0.8, 0.03, 0.9, 0, 0.13, -2.15, 0.2), ...[1, -1].flatMap((k) => [bar(0.02, 0.12, 1.5, 0.7 * k, 0.12, -0.5), bar(0.015, 0.14, 0.5, 0.25 * k, 0.15, -2.25), bar(0.015, 0.3, 0.36, 0.66 * k, 0.28, 0.75)])]), carbon);
  add(L.merge([bar(1.86, 0.018, 0.3, 0, 0.105, 2.62, 0.05), ...[1, -1].flatMap((k) => [bar(0.72, 0.014, 0.17, 0.53 * k, 0.16, 2.47, 0.3), bar(0.7, 0.012, 0.15, 0.54 * k, 0.22, 2.35, 0.5)])]), carbon); add(L.merge([1, -1].map((k) => bar(0.018, 0.2, 0.52, 0.925 * k, 0.17, 2.52))), body); add(bar(1.4, 0.013, 0.07, 0, 0.123, 2.74, 0.05), body);
  add(L.merge([bar(1.0, 0.03, 0.3, 0, 0.86, -2.4, 0.14), bar(0.94, 0.02, 0.2, 0, 0.36, -2.4, 0.2), rod([0, 0.4, -2.2], [0, 0.86, -2.4], 0.02, 2)]), carbon); add(bar(1.0, 0.018, 0.17, 0, 0.96, -2.55, 0.62), body); add(L.merge([1, -1].map((k) => bar(0.018, 0.66, 0.5, 0.51 * k, 0.68, -2.42))), body);
  // suspension
  add(L.merge([1, -1].flatMap((k) => [rod([0.17 * k, 0.45, 1.75], [0.68 * k, 0.46, 1.66], 0.013, 2), rod([0.18 * k, 0.46, 1.45], [0.68 * k, 0.46, 1.62], 0.013, 2), rod([0.17 * k, 0.24, 1.8], [0.68 * k, 0.24, 1.66], 0.013, 2), rod([0.2 * k, 0.22, 1.42], [0.68 * k, 0.24, 1.62], 0.013, 2), rod([0.2 * k, 0.46, 1.6], [0.66 * k, 0.25, 1.64], 0.01), rod([0.12 * k, 0.45, -1.4], [0.65 * k, 0.46, -1.6], 0.014, 2), rod([0.1 * k, 0.44, -1.95], [0.65 * k, 0.45, -1.68], 0.014, 2), rod([0.12 * k, 0.24, -1.35], [0.65 * k, 0.24, -1.6], 0.014, 2), rod([0.1 * k, 0.36, -1.65], [0.65 * k, 0.36, -1.65], 0.025), rod([0.3 * k, 0.68, 0.45], [0.55 * k, 0.75, 0.5], 0.01)])), carbon);
  add(L.merge([1, -1].map((k) => bar(0.18, 0.08, 0.05, 0.61 * k, 0.76, 0.5))), body);
  // Mirrors, left then right: js/world.js puts the picture on them.
  u.glass = [1, -1].map((k) => { const q = new THREE.PlaneGeometry(0.165, 0.068), v = q.attributes.uv; for (let i = 0; i < 4; i++) v.setY(i, 0.5 + (v.getY(i) - 0.5) * 0.6); return add(q.rotateY(Math.PI).translate(0.61 * k, 0.76, 0.473), new THREE.MeshBasicMaterial({ color: 0xffffff }), false); });
  // lettering
  const text = (w, h, t, col) => label(w, h, (c) => { c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `bold ${h * 0.86}px Bahnschrift, sans-serif`; c.fillText(t, w / 2, h * 0.54, w * 0.96); });
  const seven = text(256, 256, '27', '#14171a'), name = text(1024, 200, 'WHEELDRIVE', '#14171a');
  add(new THREE.PlaneGeometry(0.2, 0.2).rotateX(-Math.PI / 2).rotateY(Math.PI).rotateX(0.21).translate(0, 0.522, 1.62), seven, false);
  for (const k of [1, -1]) { add(new THREE.PlaneGeometry(0.36, 0.36).rotateY(k * Math.PI / 2).translate(0.523 * k, 0.72, -2.42), seven, false); add(new THREE.PlaneGeometry(0.95, 0.17).rotateY(k * Math.PI / 2 ).translate(0.798 * k, 0.37, -0.28), name, false); }
  // lamps: only the rain light, lit here with the brakes
  add(bar(0.13, 0.16, 0.04, 0, 0.37, -2.4), flat(0x4a0a08)); u.brake = add(bar(0.135, 0.165, 0.042, 0, 0.37, -2.402), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.03, 0.01) }), false);
  u.stop = none(); u.reverse = none(); u.ind = [none(), none()];
  // wheels
  const side = picture(256, 256, (c) => { c.translate(128, 128); const d = (r, q) => { c.fillStyle = q; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }; d(128, '#161618'); c.strokeStyle = '#f2c200'; c.lineWidth = 9; for (const a of [0.35, 3.49]) { c.beginPath(); c.arc(0, 0, 103, a, a + 2.4); c.stroke(); } d(82, '#2a2c2f'); d(76, '#0e0f10'); for (let i = 0; i < 9; i++) { c.rotate(Math.PI * 2 / 9); c.fillStyle = '#3a3d41'; c.fillRect(-5, 16, 10, 58); } d(20, '#c21a1a'); d(10, '#5c5f62'); });
  const tyre = flat(0x151517, { roughness: 0.9 }), face = new THREE.MeshStandardMaterial({ map: side, roughness: 0.6 }), W = (w) => new THREE.CylinderGeometry(0.355, 0.355, w, 36).rotateZ(Math.PI / 2);
  u.wheels = [[0.8, 1.64, 0.3], [-0.8, 1.64, 0.3], [0.78, -1.64, 0.38], [-0.78, -1.64, 0.38]].map(([x, z, w]) => { const o = add(W(w), [tyre, face, face], true, g); o.position.set(x, 0.355, z); o.rotation.order = 'YXZ'; return o; });
  g.add(shadow(2.5, 6.4));
  // what the driver sees: a small wheel with the display on it
  const sw = u.swheel = new THREE.Group(), hold = new THREE.Group(); hold.position.set(0, 0.735, 0.27); hold.rotation.x = 0.3; hold.add(sw); shell.add(hold); u.hands = hold;
  add(L.merge([bar(0.2, 0.115, 0.022, 0, 0, 0), ...[1, -1].map((k) => new THREE.CapsuleGeometry(0.017, 0.085, 6, 12).translate(0.122 * k, 0, 0))]), carbon, false, sw); add(new THREE.PlaneGeometry(0.12, 0.06).rotateY(Math.PI).translate(0, 0.018, -0.0125), new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped: false }), false, sw);
  for (const [x, y, c] of [[0.082, 0.03, 0xe23b2e], [-0.082, 0.03, 0x2f8fe0], [0.082, -0.005, 0x4bd07a], [-0.082, -0.005, 0xf4c81d], [0.03, -0.035, 0xe58a22], [-0.03, -0.035, 0xffffff]]) add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.008, 12).rotateX(Math.PI / 2).translate(x, y, -0.014), flat(c), false, sw);
  u.eye = [0, 0.93, -0.16]; u.cams = { 2: [0, 1.17, -0.42], 4: [0, 0.42, 2.85], 7: [0, 1.15, -2.95] }; u.far = 0.9;
  return g;
}

export function makeRally() {
  const red = 0xc4161c, g = makeHatch(red, false, 'rally'), { shell, wheels } = g.userData, u = g.userData, B = L.carBody.last.rally;
  const add = (geo, m, cast = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; shell.add(o); return o; }, body = paint(red), white = paint(0xf4f2ec), black = flat(0x17181a);
  // wide arches, wing, roof scoop, lamp pod, mud flaps
  add(L.merge([1, -1].flatMap((k) => [1.24, -1.24].map((z) => new THREE.TorusGeometry(0.385, 0.055, 10, 28, Math.PI).rotateY(Math.PI / 2).scale(1.5, 1, 1).translate(0.865 * k, 0.32, z)))), body);
  const top = B.top; add(L.merge([bar(1.36, 0.03, 0.27, 0, top + 0.1, -1.78, 0.12), bar(1.3, 0.02, 0.13, 0, top - 0.02, -1.86, 0.3)]), white); add(L.merge([1, -1].flatMap((k) => [bar(0.025, 0.26, 0.36, 0.68 * k, top + 0.01, -1.79), bar(0.025, 0.22, 0.2, 0.36 * k, top - 0.02, -1.66, -0.35)])), black);
  add(loft([[-0.02, 0.15, top - 0.03, top + 0.075], [-0.25, 0.17, top - 0.03, top + 0.085], [-0.6, 0.1, top - 0.03, top + 0.02]], { n: 3.5 }), white); add(loft([[-0.008, 0.125, top + 0.005, top + 0.062], [-0.012, 0.125, top + 0.005, top + 0.062]], { steps: 1, n: 3.5 }), black, false);
  add(L.merge([bar(1.0, 0.1, 0.05, 0, 0.7, 2.08), ...[1, -1].flatMap((k) => [bar(0.03, 0.2, 0.03, 0.4 * k, 0.62, 2.03), bar(0.02, 0.24, 0.24, 0.8 * k, 0.17, -1.66), bar(0.02, 0.22, 0.24, 0.8 * k, 0.17, 0.84)].slice(0, 1)), ...[1, -1].flatMap((k) => [bar(0.26, 0.24, 0.012, 0.8 * k, 0.2, -1.66), bar(0.24, 0.2, 0.012, 0.8 * k, 0.2, 0.82)])]), black);
  const pods = [-0.39, -0.13, 0.13, 0.39]; add(L.merge(pods.map((x) => new THREE.CylinderGeometry(0.105, 0.085, 0.09, 24).rotateX(Math.PI / 2).translate(x, 0.74, 2.12))), black); add(L.merge(pods.map((x) => new THREE.CircleGeometry(0.093, 24).translate(x, 0.74, 2.167))), new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0xfff1c8, emissiveIntensity: 0.55, roughness: 0.1, clearcoat: 1 }), false);
  // livery: stripes and number on the bonnet, roof and doors
  const plate = (c, x, y, s) => { c.fillStyle = '#f4f2ec'; c.fillRect(x, y, s, s); c.fillStyle = '#14171a'; c.textAlign = 'center'; c.font = `bold ${s * 0.86}px Bahnschrift, sans-serif`; c.fillText('27', x + s / 2, y + s * 0.8); };
  const door = label(1024, 192, (c) => { c.fillStyle = '#f4f2ec'; c.beginPath(); c.moveTo(0, 120); c.lineTo(1024, 70); c.lineTo(1024, 118); c.lineTo(0, 168); c.fill(); c.fillStyle = '#f4c81d'; c.beginPath(); c.moveTo(0, 174); c.lineTo(1024, 124); c.lineTo(1024, 136); c.lineTo(0, 186); c.fill(); plate(c, 410, 8, 176); c.fillStyle = '#f4f2ec'; c.font = 'bold 54px Bahnschrift, sans-serif'; c.fillText('WHEELDRIVE', 800, 58, 330); c.fillText('RALLY', 210, 92, 260); }); B.flanks.forEach((f) => add(f, door, false).receiveShadow = true);
  const lid = (t) => label(512, 512, (c) => { c.fillStyle = '#f4f2ec'; c.fillRect(120, 0, 82, 512); c.fillRect(310, 0, 82, 512); c.fillStyle = '#f4c81d'; c.fillRect(208, 0, 12, 512); c.fillRect(292, 0, 12, 512); if (t) { plate(c, 156, 170, 200); } });
  add(B.lid(1.8, 1.0, 0.62), lid(false), false).receiveShadow = true; add(B.lid(-0.62, -1.34, 0.5), lid(true), false).receiveShadow = true;
  const gold = wheels[0].material.map((m, i) => (i ? Object.assign(m.clone(), { color: new THREE.Color(0xe2b13c) }) : m)); wheels.forEach((w, i) => { w.material = gold; w.position.x = (i % 2 ? -1 : 1) * 0.84; w.scale.x = 1.15; });
  u.eye = null; u.cams = { 2: [0, 1.16, 0.98], 4: [0, 0.5, 2.35] }; u.far = 0; return g;
}
