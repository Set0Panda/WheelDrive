// Pedestrians: jointed figures with their own build, face, hair and clothes. Metres, standing on y = 0, facing +z.
import * as THREE from '../vendor/three.module.js';
import { merge } from './looks.js';

const TAU = Math.PI * 2, HIP = 0.92, KNEE = 0.49, ANKLE = 0.085, SHOULDER = 1.365, ELBOW = 1.11;
export const BODY = { HIP, KNEE, ANKLE, SHOULDER, ELBOW };
const pick = (a) => a[Math.floor(Math.random() * a.length)], made = {}, once = (k, f) => (made[k] ??= f());
// A smooth tube through ovals: [y, half width, half depth, forward offset, sideways offset]
function loft(rings, seg = 14, close = true) {
  const p = [], u = [], id = [], fine = []; // two extra rings between each pair, on a curve
  for (let i = 0; i < rings.length - 1; i++) { const a = rings[Math.max(0, i - 1)], b = rings[i], c = rings[i + 1], d = rings[Math.min(rings.length - 1, i + 2)]; for (const t of [0, 1 / 3, 2 / 3]) fine.push([0, 1, 2, 3, 4].map((k) => { const [A, B, C, D] = [a, b, c, d].map((q) => q[k] || 0); return k ? B + 0.5 * t * (C - A + t * (2 * A - 5 * B + 4 * C - D + t * (3 * (B - C) + D - A))) : B + (C - B) * t; })); } fine.push([0, 1, 2, 3, 4].map((k) => rings.at(-1)[k] || 0));
  const y0 = fine[0][0], y1 = fine.at(-1)[0];
  for (const [y, w, d, f, s] of fine) for (let j = 0; j <= seg; j++) { const a = j / seg * TAU - Math.PI, sq = (v) => Math.sign(v) * Math.abs(v) ** 0.96; p.push(s + sq(Math.sin(a)) * w, y, f + sq(Math.cos(a)) * d); u.push(j / seg, (y - y0) / (y1 - y0)); }
  const n = fine.length, R = seg + 1, up = y1 > y0; for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * R + j, b = a + R; up ? id.push(a, a + 1, b, a + 1, b + 1, b) : id.push(a, b, a + 1, a + 1, b, b + 1); }
  if (close) for (const [i, top] of [[0, !up], [n - 1, up]]) { const [y, , , f, s] = fine[i], k = p.length / 3; p.push(s, y, f); u.push(0.5, i ? 1 : 0); for (let j = 0; j < seg; j++) top ? id.push(k, i * R + j, i * R + j + 1) : id.push(k, i * R + j + 1, i * R + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(id); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i < n; i++) { const a = i * R, b = a + seg, v = [0, 1, 2].map((k) => N.array[a * 3 + k] + N.array[b * 3 + k]), l = Math.hypot(...v) || 1; for (const q of [a, b]) N.setXYZ(q, v[0] / l, v[1] / l, v[2] / l); } return g; // no seam down the back
}
const down = (g, y) => g.translate(0, -y, 0);
const PARTS = { // every shape is made once and shared
  chestM: () => loft([[0.9, 0.172, 0.124], [0.96, 0.168, 0.12], [1.1, 0.162, 0.116], [1.24, 0.18, 0.124, 0.006], [1.33, 0.186, 0.114], [1.385, 0.168, 0.096, -0.006], [1.425, 0.115, 0.078, -0.01], [1.455, 0.07, 0.064, -0.01], [1.478, 0.058, 0.057, -0.008]], 18),
  chestF: () => loft([[0.91, 0.176, 0.124], [0.98, 0.158, 0.112], [1.08, 0.136, 0.098], [1.21, 0.15, 0.122, 0.018], [1.31, 0.157, 0.11, 0.01], [1.375, 0.142, 0.088, -0.002], [1.42, 0.096, 0.07, -0.01], [1.45, 0.06, 0.056, -0.01], [1.47, 0.05, 0.05, -0.008]], 18),
  coat: () => loft([[0.6, 0.205, 0.158], [0.75, 0.196, 0.15], [0.95, 0.178, 0.13], [1.1, 0.172, 0.124], [1.25, 0.186, 0.132, 0.004], [1.34, 0.19, 0.122], [1.395, 0.168, 0.104, -0.006], [1.435, 0.118, 0.09, -0.01], [1.47, 0.082, 0.078, -0.012], [1.505, 0.075, 0.072, -0.012]], 18),
  hips: () => loft([[0.8, 0.12, 0.09], [0.86, 0.158, 0.112], [0.92, 0.16, 0.112], [0.97, 0.13, 0.085]], 16),
  skirt: () => loft([[0.52, 0.205, 0.165], [0.7, 0.19, 0.15], [0.86, 0.17, 0.125], [0.95, 0.15, 0.106], [0.99, 0.12, 0.08]], 18),
  neck: () => loft([[1.42, 0.052, 0.052, -0.012], [1.5, 0.047, 0.05, -0.004], [1.55, 0.047, 0.052, 0]], 12),
  head: () => { const g = loft([[1.492, 0.02, 0.026, 0.04], [1.503, 0.038, 0.045, 0.032], [1.53, 0.055, 0.066, 0.02], [1.565, 0.066, 0.08, 0.01], [1.605, 0.072, 0.088, 0.003], [1.645, 0.074, 0.092, -0.002], [1.68, 0.069, 0.087, -0.005], [1.712, 0.05, 0.064, -0.008], [1.727, 0.02, 0.028, -0.008]], 24); return down(g, 1.5); },
  nose: () => { const g = merge([new THREE.SphereGeometry(1, 8, 6).scale(0.012, 0.024, 0.016).rotateX(-0.25).translate(0, 1.592, 0.092), ...[-1, 1].map((s) => new THREE.SphereGeometry(1, 8, 6).scale(0.009, 0.026, 0.016).translate(s * 0.074, 1.6, -0.004))]); return down(g, 1.5); }, // and ears
  short: () => down(loft([[1.585, 0.077, 0.066, -0.032], [1.62, 0.081, 0.078, -0.024], [1.66, 0.082, 0.09, -0.012], [1.695, 0.074, 0.091, -0.004], [1.728, 0.054, 0.072, -0.006], [1.744, 0.022, 0.032, -0.008]], 18), 1.5),
  long: () => down(loft([[1.4, 0.07, 0.03, -0.085], [1.47, 0.084, 0.042, -0.07], [1.55, 0.086, 0.062, -0.045], [1.62, 0.086, 0.078, -0.027], [1.66, 0.085, 0.093, -0.012], [1.698, 0.076, 0.095, -0.004], [1.732, 0.056, 0.074, -0.006], [1.75, 0.022, 0.032, -0.008]], 18), 1.5),
  bun: () => merge([once('short', PARTS.short).clone(), new THREE.SphereGeometry(0.042, 12, 9).translate(0, 0.17, -0.115)]),
  cap: () => merge([down(loft([[1.655, 0.082, 0.094, -0.006], [1.69, 0.08, 0.093, -0.006], [1.73, 0.06, 0.074, -0.006], [1.75, 0.02, 0.028, -0.006]], 18), 1.5), new THREE.CylinderGeometry(0.068, 0.072, 0.009, 16, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.15).rotateX(0.12).translate(0, 0.158, 0.07)]),
  armU: () => down(loft([[SHOULDER + 0.044, 0.012, 0.016, -0.004], [SHOULDER + 0.036, 0.032, 0.036, -0.004], [SHOULDER + 0.01, 0.049, 0.054], [1.31, 0.05, 0.054], [1.21, 0.044, 0.047], [ELBOW - 0.02, 0.038, 0.041]], 12), SHOULDER),
  armL: () => down(loft([[ELBOW + 0.025, 0.036, 0.038], [1.06, 0.037, 0.04], [0.96, 0.03, 0.033], [0.9, 0.028, 0.03]], 12), ELBOW),
  armB: () => down(loft([[ELBOW + 0.02, 0.031, 0.034], [1.06, 0.034, 0.036], [0.95, 0.026, 0.028], [0.89, 0.02, 0.026]], 12), ELBOW),
  hand: () => down(merge([new THREE.SphereGeometry(1, 10, 8).scale(0.018, 0.05, 0.032).translate(0, 0.845, 0.004), new THREE.SphereGeometry(1, 8, 6).scale(0.01, 0.028, 0.011).rotateX(-0.5).translate(0, 0.86, 0.032)]), ELBOW),
  thigh: () => down(loft([[HIP + 0.02, 0.07, 0.078], [0.84, 0.082, 0.092], [0.7, 0.071, 0.08], [0.56, 0.057, 0.062], [KNEE - 0.02, 0.052, 0.056]], 14), HIP),
  shin: () => down(loft([[KNEE + 0.03, 0.052, 0.056], [0.42, 0.053, 0.058, -0.004], [0.3, 0.051, 0.056, -0.006], [0.16, 0.049, 0.054, -0.004], [0.075, 0.05, 0.058]], 14), KNEE),
  bareT: () => down(loft([[HIP, 0.066, 0.072], [0.8, 0.07, 0.078], [0.66, 0.058, 0.064], [0.55, 0.046, 0.051], [KNEE - 0.02, 0.043, 0.048]], 14), HIP),
  bareS: () => down(loft([[KNEE + 0.03, 0.043, 0.048], [0.4, 0.045, 0.053, -0.01], [0.32, 0.044, 0.052, -0.012], [0.18, 0.031, 0.036, -0.004], [0.08, 0.03, 0.036]], 14), KNEE),
  shoe: () => down(merge([loft([[0.0, 0.043, 0.128, 0.05], [0.025, 0.045, 0.13, 0.05], [0.05, 0.041, 0.118, 0.044], [0.075, 0.036, 0.075, 0.012], [0.1, 0.034, 0.045, -0.006]], 16)]), ANKLE),
  pack: () => new THREE.BoxGeometry(0.27, 0.38, 0.13, 3, 4, 3).translate(0, 1.23, -0.18), bag: () => merge([new THREE.BoxGeometry(0.07, 0.2, 0.26).translate(0.235, 0.86, 0), new THREE.BoxGeometry(0.014, 0.5, 0.025).rotateZ(0.27).translate(0.155, 1.18, 0.0)]),
};
const part = (k) => once(k, () => { const g = PARTS[k](); if (k === 'pack') { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = (P.getY(i) - 1.23) / 0.19, x = P.getX(i) / 0.135, r = 1 - 0.12 * (x * x + y * y); P.setZ(i, -0.115 + (P.getZ(i) + 0.115) * r); P.setX(i, P.getX(i) * (1 - 0.1 * y * y)); } g.computeVertexNormals(); } return g; });

function face(skin, hair, old) { // painted round the head; the middle of the picture is the front
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), S = new THREE.Color(skin), mix = (k, a = 1) => `rgba(${[S.r, S.g, S.b].map((v) => Math.round(255 * Math.min(1, v ** (1 / 2.2) * k))).join(',')},${a})`, Y = (y) => 256 * (1 - (y - 1.492) / 0.235), dot = (x, y, w, h, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fill(); };
  g.fillStyle = mix(1); g.fillRect(0, 0, 512, 256); const soft = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  for (const s of [-1, 1]) {
    soft(256 + s * 44, Y(1.575), 34, 'rgba(190,70,50,.16)'); soft(256 + s * 31, Y(1.612), 26, mix(0.62, 0.5)); // cheeks, eye sockets
    dot(256 + s * 31, Y(1.61), 9, 4.4, '#ddd6cc'); dot(256 + s * 30.5, Y(1.61), 4.8, 4.8, pick(['#3a2616', '#4a3118', '#33506a', '#46603c'])); dot(256 + s * 30.5, Y(1.61), 2.4, 2.6, '#0a0908');
    g.strokeStyle = 'rgba(30,18,12,.85)'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(256 + s * 31, Y(1.61) + 1, 10.5, 6.2, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); g.strokeStyle = hair; g.globalAlpha = 0.85; g.lineWidth = 5; g.beginPath(); g.moveTo(256 + s * 17, Y(1.629)); g.quadraticCurveTo(256 + s * 32, Y(1.638), 256 + s * 46, Y(1.627)); g.stroke(); g.globalAlpha = 1;
    if (old) { g.strokeStyle = mix(0.6, 0.55); g.lineWidth = 2; g.beginPath(); g.moveTo(256 + s * 16, Y(1.578)); g.quadraticCurveTo(256 + s * 28, Y(1.56), 256 + s * 30, Y(1.545)); g.stroke(); }
  }
  soft(256, Y(1.575), 14, mix(0.55, 0.4)); g.fillStyle = 'rgba(150,62,58,.8)'; g.beginPath(); g.moveTo(234, Y(1.55)); g.quadraticCurveTo(256, Y(1.557), 278, Y(1.55)); g.quadraticCurveTo(256, Y(1.538), 234, Y(1.55)); g.fill(); g.strokeStyle = 'rgba(70,24,22,.7)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(234, Y(1.55)); g.quadraticCurveTo(256, Y(1.547), 278, Y(1.55)); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Cloth, tinted by its material: folds and shade on everything, then what is sewn or printed on it. The front is in the middle.
const cloth = (k) => once(`cloth ${k}`, () => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 512, 256); const R = (s, x, y, w, h) => { g.fillStyle = s; g.fillRect(x, y, w, h); };
  if (k === 'stripes') for (let y = 34; y < 256; y += 26) R('rgba(255,255,255,1)', 0, y, 512, 12), R('rgba(0,0,0,.45)', 0, y + 12, 512, 14); if (k === 'check') for (let i = 0; i < 512; i += 24) { R('rgba(0,0,0,.2)', i, 0, 11, 256); if (i < 256) R('rgba(0,0,0,.2)', 0, i, 512, 11); }
  for (let i = 0; i < 46; i++) { const x = Math.random() * 512, y = 40 + Math.random() * 216, l = 30 + Math.random() * 70, d = Math.random() < 0.6; g.strokeStyle = d ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.35)'; g.lineWidth = 3 + Math.random() * 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (Math.random() - 0.5) * 40, y + l / 2, x + (Math.random() - 0.5) * 50, y + l); g.stroke(); }
  for (const x of [0, 128, 384]) { const q = g.createLinearGradient(x - 46, 0, x + 46, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, 'rgba(0,0,0,.2)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - 46, 50, 92, 206); } // under the arms
  if (k === 'shirt') { R('rgba(0,0,0,.2)', 243, 0, 2, 256); R('rgba(0,0,0,.12)', 268, 0, 2, 256); for (let y = 30; y < 250; y += 34) { g.fillStyle = '#fff'; g.beginPath(); g.arc(256, y, 3, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.stroke(); } R('rgba(0,0,0,.16)', 292, 78, 34, 2); }
  if (k === 'jacket') { R('rgba(0,0,0,.55)', 253, 0, 6, 256); R('rgba(255,255,255,.5)', 255, 0, 1.5, 256); for (const x of [196, 296]) { g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 172); g.lineTo(x + (x < 256 ? -10 : 26), 206); g.stroke(); } R('rgba(0,0,0,.25)', 0, 238, 512, 18); }
  if (k === 'print') { g.fillStyle = 'rgba(255,255,255,.95)'; g.font = 'bold 34px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillText('MEDI', 256, 118); g.fillRect(222, 126, 68, 5); }
  R('rgba(0,0,0,.22)', 0, 0, 512, 9); R('rgba(0,0,0,.18)', 0, 249, 512, 7); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
});

const SKIN = [0xe6b594, 0xdca37e, 0xe0ac88, 0xc98f68, 0xcf9a74, 0x9b6a47, 0x6b452d], HAIR = ['#1b1310', '#2c1d14', '#3d2817', '#5a3a20', '#7a5432', '#15110f'], TOP = [0x26384f, 0x7d2f34, 0x3c5a45, 0xb9b2a2, 0xe4e0d6, 0x4b4f57, 0x8c6a3f, 0x5c4a68, 0x9fb3c4, 0xc77d4a, 0x22252a, 0xa7485a], LEG = [0x26303f, 0x33425a, 0x1d1f23, 0x6d6352, 0x4a4d52, 0x8a7c63], BRIGHT = [0xd8432f, 0x2f73c9, 0xf0b428, 0x3f9c57, 0xe8e4da, 0xd9628c, 0x37a3b0], SHOE = [0x1b1a1a, 0x4b3220, 0xdedcd6, 0x2a2f3a];
export class Person {
  constructor({ kid = false, ride = false } = {}) {
    this.kid = kid; const g = this.g = new THREE.Group(), body = this.body = new THREE.Group(); g.add(body); const F = Math.random() < 0.5, old = !kid && !ride && Math.random() < 0.28, mat = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...o });
    const skinC = pick(SKIN), hairC = old ? pick(['#a5a29d', '#d6d3cd', '#77726c']) : pick(HAIR), skin = mat(skinC, { roughness: 0.62 }), top = this.top = mat(pick(kid ? BRIGHT : TOP)), legs = mat(pick(LEG)), shoe = mat(pick(SHOE), { roughness: 0.6 }), hair = mat(hairC, { roughness: 0.75 });
    const add = (k, m, to = body) => { const o = new THREE.Mesh(part(k), m); o.castShadow = true; to.add(o); return o; }, joint = (x, y, to) => { const o = new THREE.Group(); o.position.set(x, y, 0); to.add(o); return o; };
    const coat = !kid && !ride && Math.random() < 0.25, skirt = F && !coat && !ride && Math.random() < 0.35, bare = !coat && Math.random() < 0.45, shorts = !skirt && !coat && !old && Math.random() < (kid ? 0.5 : 0.15);
    add('neck', skin); add(coat ? 'coat' : F ? 'chestF' : 'chestM', ride ? top : Object.assign(top.clone(), { map: cloth(coat ? 'jacket' : pick(['plain', 'shirt', 'stripes', 'jacket', 'print', 'check', 'plain'])) })); add(skirt ? 'skirt' : 'hips', skirt && Math.random() < 0.5 ? top : legs);
    const H = this.head = joint(0, 1.5, body); add('head', mat(0xffffff, { roughness: 0.6, map: face(skinC, hairC, old) }), H); add('nose', skin, H); const cut = F ? pick(['long', 'long', 'bun', 'short']) : 'short'; this.hair = []; if (F || !old || Math.random() < 0.6) this.hair.push(add(cut, hair, H)); if (!old && !ride && Math.random() < 0.14 && cut !== 'bun') add('cap', mat(pick(TOP)), H).scale.setScalar(1.04);
    this.arms = [-1, 1].map((s) => { const a = joint(s * (coat ? 0.168 : F ? 0.134 : 0.16), SHOULDER, body); add('armU', top, a); const b = joint(0, ELBOW - SHOULDER, a); add(bare ? 'armB' : 'armL', bare ? skin : top, b); add('hand', skin, b); a.rotation.z = s * 0.11; b.rotation.z = s * -0.07; b.rotation.y = s * -0.2; return [a, b]; });
    this.legs = [-1, 1].map((s) => { const a = joint(s * 0.083, HIP, body), no = skirt || shorts; add(skirt ? 'bareT' : 'thigh', skirt ? skin : legs, a); const b = joint(0, KNEE - HIP, a); add(no ? 'bareS' : 'shin', no ? skin : legs, b); const f = joint(0, ANKLE - KNEE, b); add('shoe', shoe, f); return [a, b, f]; });
    if (Math.random() < (kid ? 0.45 : 0.2)) add('pack', mat(pick(kid ? BRIGHT : TOP))); else if (F && !kid && !ride && Math.random() < 0.45) add('bag', mat(pick(SHOE), { roughness: 0.5 }));
    for (const m of [top, legs]) m.map = cloth('plain'); this.tall = (F ? 0.945 : 1.02) * (0.95 + Math.random() * 0.1) * (old ? 0.97 : 1) * (kid ? 0.68 : 1); const w = (kid ? 1 : 0.94) + Math.random() * 0.17; body.scale.set(this.tall * w, this.tall, this.tall * (w + 1) / 2); { const k = kid ? 1.3 : 1; this.head.scale.set(k / w, k, 2 * k / (w + 1)); } this.stoop = old ? 0.09 : 0.02; this.seed = Math.random() * 100; this.free();
  }
  lie(f) { // knocked over backwards, away from the car, then still
    const g = this.g, u = Math.min(1, f.t / 0.5), e = u * u * (3 - 2 * u); g.rotation.order = 'YXZ'; g.rotation.set(-e * Math.PI / 2, f.psi + Math.PI + f.side * 0.35 * e, 0); g.position.y = 0.13 * e + 0.32 * Math.sin(Math.PI * u);
    this.body.position.set(0, 0, 0); this.body.rotation.set(0, 0, 0); this.head.rotation.set(0, f.side * 0.6 * e, 0); this.arms.forEach(([a, b], i) => { a.rotation.x = -0.25 * e; a.rotation.z = (i ? 1 : -1) * (0.11 + 0.8 * e); b.rotation.x = -0.5 * e; }); this.legs.forEach(([a, b, q], i) => { a.rotation.x = i ? -0.35 * e : 0; b.rotation.x = i ? 0.8 * e : 0.1 * e; q.rotation.x = 0; });
  }
  free() { this.arms.forEach(([a], i) => { a.rotation.z = (i ? 1 : -1) * 0.11; }); this.who = null; this.g.visible = false; this.pace = 0; }
  // Feet follow the distance really walked, so they do not skate over the road.
  pose(p, floor, dt) {
    if (this.who !== p) { this.who = p; this.y = floor; this.was = p.q; this.pace = 0; this.ph = Math.random() * TAU; this.a = p.psi; }
    const g = this.g, step = Math.max(0, p.q - this.was); this.was = p.q; g.visible = true; this.y += (floor - this.y) * Math.min(1, dt * 10); g.position.set(p.x, this.y, p.z); this.a += Math.atan2(Math.sin(p.psi - this.a), Math.cos(p.psi - this.a)) * Math.min(1, dt * 7); g.rotation.set(0, this.a, 0); if (p.fall) { this.lie(p.fall); return; }
    const going = dt > 0 ? Math.min(1, step / dt) : this.pace > 0.5 ? 1 : 0; this.pace += (going - this.pace) * Math.min(1, dt * 7); this.ph += step / (1.32 * this.tall) * TAU; const k = this.pace, leg = HIP - ANKLE, A = (p.run ? 0.62 : 0.38) * k, T = p.t + this.seed;
    let drop = 1; this.legs.forEach(([a, b, f], i) => { const q = this.ph + i * Math.PI, th = A * Math.sin(q), kn = k * (0.06 + 0.95 * Math.max(0, Math.cos(q + 0.35)) ** 1.6); a.rotation.x = -th; b.rotation.x = kn; f.rotation.x = Math.max(-0.35, Math.min(0.55, th - kn * 0.75)); const reach = (HIP - KNEE) * Math.cos(th) + (KNEE - ANKLE) * Math.cos(th - kn); drop = Math.min(drop, leg - reach); });
    this.arms.forEach(([a, b], i) => { const s = Math.sin(this.ph + (1 - i) * Math.PI); a.rotation.x = -s * 0.42 * k - 0.02; b.rotation.x = -(0.16 + k * (0.18 + 0.22 * Math.max(0, s))); });
    this.body.position.y = -drop * this.tall; this.body.rotation.set(this.stoop + 0.035 * k, 0.05 * k * Math.sin(this.ph), (1 - k) * 0.012 * Math.sin(T * 0.9)); this.head.rotation.set(-this.stoop, p.wait ? 0.75 * Math.sin(T * 1.1) : 0, 0); // looking both ways before crossing
  }
}
export class Crowd { // hands each pedestrian one figure, and leaves it alone until that pedestrian has gone
  constructor(group) { this.group = group; this.all = []; this.of = new Map(); for (let i = 0; i < 8; i++) this.make(); }
  make(kid) { const p = new Person({ kid }); this.group.add(p.g); this.all.push(p); return p; }
  update(peds, dt, kerb) {
    const now = new Set(peds); for (const [p, f] of this.of) if (!now.has(p)) { f.free(); this.of.delete(p); }
    for (const p of peds) { let f = this.of.get(p); if (!f) { const idle = this.all.filter((q) => !q.who && q.kid === !!p.kid); f = idle.length > 2 || this.all.length > 30 && idle.length ? pick(idle) : this.make(!!p.kid); this.of.set(p, f); } f.pose(p, p.on ? 0 : kerb, dt); }
  }
}
