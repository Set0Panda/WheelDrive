// An articulated lorry, 16 metres long, with the same handles as the cars in js/townview.js.
import * as THREE from '../vendor/three.module.js';
import * as L from './looks.js';

const made = {}, HL = 8.1, HW = 1.27, box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const BRANDS = [['TRANSPORTES LEVANTE', '#f2f2ee', '#0d5c9e'], ['CÍTRICOS DEL MAR', '#f4efe2', '#e07712'], ['AZULEJOS PLANA', '#e8ecef', '#1c7a55'], ['FRÍO EXPRÉS', '#f4f4f2', '#b3202a'], ['LOGÍSTICA NORTE', '#25425f', '#f0f2f4']], CABS = [0xe9e9e6, 0xb3202a, 0x24508c, 0xe9e9e6, 0x2f3438];
const std = (o) => new THREE.MeshStandardMaterial(o);
function paints(i) {
  const [name, base, ink] = BRANDS[i]; return (made[i] ??= {
    side: std({ roughness: 0.55, map: L.texture(L.canvas(2048, 512, (g) => { g.fillStyle = base; g.fillRect(0, 0, 2048, 512); g.fillStyle = ink; g.fillRect(0, 440, 2048, 26); g.font = 'bold italic 190px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillText(name, 1024, 310, 1800); g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 3; for (let x = 64; x < 2048; x += 80) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); } g.fillStyle = 'rgba(70,60,45,.14)'; g.fillRect(0, 466, 2048, 46); }), { repeat: false }) }),
    back: std({ roughness: 0.5, map: L.texture(L.canvas(512, 560, (g) => { g.fillStyle = base; g.fillRect(0, 0, 512, 560); g.strokeStyle = '#8b9094'; g.lineWidth = 7; g.strokeRect(5, 5, 502, 550); g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 560); g.stroke(); g.lineWidth = 9; g.strokeStyle = '#a9aeb2'; for (const x of [90, 210, 302, 422]) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x, 546); g.stroke(); } g.fillStyle = '#c1121f'; g.fillRect(0, 520, 512, 14); g.fillStyle = '#f4c81d'; g.fillRect(24, 486, 130, 26); g.fillRect(358, 486, 130, 26); }), { repeat: false }) }),
    cab: new THREE.MeshPhysicalMaterial({ color: CABS[i], roughness: 0.35, clearcoat: 1 }),
  });
}
export function makeLorry(n = 0) {
  const g = new THREE.Group(), shell = new THREE.Group(), u = g.userData, P = paints(n % BRANDS.length), add = (geo, m, cast = false, to = shell) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = true; to.add(o); return o; }; g.add(shell); u.shell = shell; u.lorry = true;
  const S = made.shape ??= (() => { // trailer from -8.1 to 5.3, then the cab
    const cab = new THREE.Shape([[5.72, 0.62], [8.02, 0.62], [8.1, 0.9], [8.1, 1.75], [7.86, 2.95], [7.5, 3.45], [5.72, 3.72]].map(([z, y]) => new THREE.Vector2(z, y)));
    return { box: box(2 * HW, 2.75, 13.4, 0, 2.6, -1.4), cab: new THREE.ExtrudeGeometry(cab, { depth: 2.44, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }).translate(0, 0, -1.22).rotateY(-Math.PI / 2),
      sides: [1, -1].map((k) => new THREE.PlaneGeometry(13.36, 2.7).rotateY(k * Math.PI / 2).translate(k * (HW + 0.006), 2.6, -1.4)), back: new THREE.PlaneGeometry(2.5, 2.7).rotateY(Math.PI).translate(0, 2.6, -HL - 0.008),
      dark: L.merge([box(1.1, 0.3, 13, 0, 1.0, -1.4), box(2.3, 0.25, 3.4, 0, 0.8, 6.0), box(2.44, 0.12, 0.12, 0, 0.6, -HL + 0.1), box(2.4, 0.34, 0.2, 0, 0.52, HL - 0.02), box(1.9, 0.62, 0.03, 0, 1.18, HL + 0.055), ...[1, -1].flatMap((k) => [box(0.05, 0.55, 5.2, k * 1.2, 0.72, -0.6), box(0.22, 0.75, 0.2, k * 1.48, 2.35, 7.66), box(0.5, 0.5, 1.5, k * 0.95, 0.75, 4.6)])]),
      glass: L.merge([new THREE.PlaneGeometry(2.2, 1.12).rotateX(-0.197).translate(0, 2.36, HL - 0.035), ...[1, -1].map((k) => new THREE.PlaneGeometry(1.15, 0.8).rotateY(k * Math.PI / 2).translate(k * 1.277, 2.35, 7.0))]), head: L.merge([1, -1].map((k) => box(0.42, 0.2, 0.04, k * 0.92, 0.86, HL + 0.06))), tail: L.merge([1, -1].map((k) => box(0.5, 0.16, 0.04, k * 0.92, 0.92, -HL - 0.01))) };
  })(), M = made.mats ??= { dark: std({ color: 0x191b1d, roughness: 0.7 }), glass: new THREE.MeshPhysicalMaterial({ color: 0x0d1418, roughness: 0.08, clearcoat: 1, polygonOffset: true, polygonOffsetFactor: -2 }), roof: std({ color: 0xd9dad6, roughness: 0.7 }), head: std({ color: 0xeef2f4, emissive: 0xfff3d8, emissiveIntensity: 0.7, roughness: 0.2 }), tail: std({ color: 0x7a1210, emissive: 0xff1c10, emissiveIntensity: 0.28, roughness: 0.3 }) };
  add(S.box, M.roof, true); add(S.cab, P.cab, true); for (const s of S.sides) add(s, P.side); add(S.back, P.back); add(S.dark, M.dark, true); add(S.glass, M.glass); add(S.head, M.head); add(S.tail, M.tail);
  const under = add((made.shadeG ??= new THREE.PlaneGeometry(3.4, 17.6).rotateX(-Math.PI / 2)), (made.shade ??= Object.assign(L.decal(L.blob), { color: new THREE.Color(0), opacity: 0.75 })), false, g); under.position.y = 0.016;
  const lamp = (c, l) => { const o = new THREE.Group(), m = made[`l${c}`] ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) }); for (const [x, y, z, w, h, d = 0.02] of l) o.add(new THREE.Mesh(box(w, h, d, x, y, z), m)); shell.add(o); return o; }, z = -HL - 0.04;
  u.brake = lamp([4, 0.3, 0.12], [[1.02, 0.92, z, 0.26, 0.15], [-1.02, 0.92, z, 0.26, 0.15]]); u.stop = lamp([4, 0.35, 0.15], [[0, 3.92, z, 0.5, 0.04]]); u.reverse = lamp([3, 3, 3], [[0.66, 0.92, z, 0.1, 0.1], [-0.66, 0.92, z, 0.1, 0.1]]);
  u.ind = [1, -1].map((k) => { const o = lamp([6, 1.5, 0.05], [[k * 0.8, 0.92, z, 0.14, 0.15], [k * 1.14, 0.86, HL + 0.09, 0.1, 0.18], [k * 1.29, 1.2, 3.0, 0.02, 0.08, 0.16], [k * 1.29, 1.2, -4.6, 0.02, 0.08, 0.16]]);
    for (const [x, y, q, s] of [[k * 0.8, 0.92, z - 0.05, 1], [k * 1.14, 0.86, HL + 0.12, 0.85], [k * 1.33, 1.2, 3, 0.45]]) { const f = new THREE.Sprite((made.flare ??= new THREE.SpriteMaterial({ map: L.flare(), color: new THREE.Color(1.6, 0.52, 0.04), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))); f.position.set(x, y, q); f.scale.setScalar(s); o.add(f); } return o; });
  const W = made.wheel ??= L.wheel('steel', 0.5); u.wheels = [6.7, 3.6, -3.6, -4.9, -6.2].flatMap((a) => [1, -1].map((k) => { const o = add(W.g, W.m, true, g); o.position.set(k * 1.12, 0.5, a); o.rotation.order = 'YXZ'; return o; }));
  u.brake.visible = u.stop.visible = u.reverse.visible = u.ind[0].visible = u.ind[1].visible = false; return g;
}
