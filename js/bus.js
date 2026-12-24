// A town bus, 10 metres long: same handles as the cars in js/townview.js (shell, wheels, lamps).
import * as THREE from '../vendor/three.module.js';
import * as L from './looks.js';

export const BUS = { hl: 5, hw: 1.25, top: 3.05, axles: [2.95, -2.75] };
const RED = '#c4161c', WHITE = '#f1f1ec', GLASS = '#1a242b', made = {};
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// One side, 10 m by 2.75 m. `right` is the side with the doors. Drawn once for the paint and once for what glows at night.
function side(right, glow) {
  const W = 2048, H = 564, k = W / 10, Y = (y) => (3.05 - y) / 2.75 * H, X = (z) => (right ? z + 5 : 5 - z) * k;
  return canvas(W, H, (g) => {
    const box = (z0, z1, y0, y1, c, r = 0) => { const a = Math.min(X(z0), X(z1)), b = Math.max(X(z0), X(z1)); g.fillStyle = c; g.beginPath(); g.roundRect(a, Y(y1), b - a, Y(y0) - Y(y1), r); g.fill(); };
    const doors = right ? [[4.5, 3.55], [0.75, -0.65]] : [], bays = right ? [[3.45, 2.2], [2.1, 0.85], [-0.75, -2.0], [-2.1, -3.35], [-3.45, -4.7]] : [[4.6, 3.6], [3.5, 2.2], [2.1, 0.8], [0.7, -0.6], [-0.7, -2.0], [-2.1, -3.4], [-3.5, -4.7]];
    if (glow) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); for (const [a, b] of [...bays, ...doors]) box(a - 0.04, b + 0.04, 1.35, 2.5, '#5d5238', 8); return; }
    g.fillStyle = WHITE; g.fillRect(0, 0, W, H); box(5, -5, 0.3, 1.18, RED); box(5, -5, 1.18, 1.22, '#8e0f14'); box(5, -5, 0.3, 0.42, '#1b1c1e');
    box(4.75, -4.8, 1.3, 2.58, '#0d1114', 14); for (const [a, b] of bays) { const s = g.createLinearGradient(0, Y(2.5), 0, Y(1.38)); s.addColorStop(0, '#33454f'); s.addColorStop(0.5, GLASS); s.addColorStop(1, '#26333a'); box(a, b, 1.38, 2.5, s, 10); box(a - 0.05, b + 0.05, 2.18, 2.2, '#0d1114'); }
    for (const [a, b] of doors) { box(a + 0.05, b - 0.05, 0.38, 2.6, '#0c0e10', 8); const m = (a + b) / 2; box(a, m + 0.02, 0.5, 2.5, '#27353d', 8); box(m - 0.02, b, 0.5, 2.5, '#27353d', 8); for (const z of [m + 0.09, m - 0.09]) box(z + 0.012, z - 0.012, 1.0, 1.7, '#e6c229'); }
    for (const z of BUS.axles) { g.fillStyle = '#08090a'; g.beginPath(); g.arc(X(z), Y(0.47), 0.6 * k, 0, 7); g.fill(); g.fillRect(X(z) - 0.6 * k, Y(0.47), 1.2 * k, H); }
    g.fillStyle = WHITE; g.font = 'bold 66px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillText('BUS URBANO', X(right ? -1.35 + 2.9 : 0), Y(0.72)); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; for (const z of [4, 1.9, -0.8, -3.9]) { g.beginPath(); g.moveTo(X(z), Y(1.18)); g.lineTo(X(z), Y(0.42)); g.stroke(); }
  });
}
function end(front, glow) { // 2.5 m by 2.75 m, seen from outside
  const W = 560, H = 616, k = W / 2.5, Y = (y) => (3.05 - y) / 2.75 * H, X = (x) => (x + 1.25) * k;
  return canvas(W, H, (g) => {
    const box = (x0, x1, y0, y1, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(X(x0), Y(y1), (x1 - x0) * k, (y1 - y0) / 2.75 * H, r); g.fill(); }, both = (x0, x1, ...a) => { box(x0, x1, ...a); box(-x1, -x0, ...a); };
    if (glow) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); } else { g.fillStyle = WHITE; g.fillRect(0, 0, W, H); box(-1.25, 1.25, 0.3, 1.18, RED); box(-1.25, 1.25, 0.3, 0.45, '#1b1c1e'); }
    if (front) {
      if (!glow) { box(-1.14, 1.14, 1.12, 2.95, '#0d1114', 26); const s = g.createLinearGradient(0, Y(2.5), 0, Y(1.2)); s.addColorStop(0, '#3a4d58'); s.addColorStop(1, '#1a242b'); box(-1.08, 1.08, 1.2, 2.5, s, 18); g.strokeStyle = '#0a0b0c'; g.lineWidth = 7; for (const x of [-0.75, 0.15]) { g.beginPath(); g.moveTo(X(x), Y(1.2)); g.lineTo(X(x + 0.62), Y(1.42)); g.stroke(); } both(0.68, 1.16, 0.64, 0.92, '#20262a', 14); }
      both(0.74, 0.92, 0.7, 0.87, glow ? '#fff3d8' : '#eef2f4', 18); both(0.96, 1.1, 0.7, 0.87, glow ? '#fff3d8' : '#dfe6ea', 14);
      g.fillStyle = '#ffa61a'; g.font = 'bold 62px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillText('3  CENTRO', X(0), Y(2.62), 440);
    } else {
      if (!glow) { box(-1.0, 1.0, 1.55, 2.6, '#0d1114', 18); box(-0.94, 0.94, 1.61, 2.54, '#22303a', 14); box(-0.8, 0.8, 0.62, 1.1, '#2a1012', 8); for (let i = 0; i < 7; i++) box(-0.76, 0.76, 0.67 + i * 0.06, 0.69 + i * 0.06, '#5a1a1d'); both(0.93, 1.17, 0.78, 1.5, '#5b0d0c', 12); both(0.96, 1.14, 1.27, 1.45, '#9a5a16', 8); }
      both(0.96, 1.14, 1.02, 1.22, glow ? '#7a0d08' : '#8c1512', 8); if (!glow) { g.fillStyle = WHITE; g.font = 'bold 60px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillText('3', X(0), Y(2.72)); }
    }
    if (!glow) { box(-0.27, 0.27, 0.47, 0.59, '#f7f7f4', 5); g.fillStyle = '#111'; g.font = 'bold 24px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillText('5073 MPT', X(0), Y(0.495)); }
  });
}
export const busLamps = () => (made.lamps ??= [side(false, true), side(true, true), end(true, true), end(false, true)].map((map, i) => new THREE.MeshPhysicalMaterial({ map: i < 2 ? side(!!i, false) : end(i === 2, false), emissive: 0xffffff, emissiveMap: map, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.1 }))); // js/weather.js turns these up in the dark

export function makeBus() {
  const g = new THREE.Group(), shell = new THREE.Group(), u = g.userData, { hl, hw, top } = BUS, H = top - 0.3, my = 0.3 + H / 2, M = busLamps(); g.add(shell); u.shell = shell; u.bus = true;
  const add = (geo, m, cast = false, to = shell) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = true; to.add(o); return o; };
  made.geo ??= {
    sides: [1, -1].map((k) => new THREE.PlaneGeometry(2 * hl, H, 40, 10).rotateY(k * Math.PI / 2).translate(k * hw, my, 0)), ends: [1, -1].map((k) => new THREE.PlaneGeometry(2 * hw, H, 12, 10).rotateY(k > 0 ? 0 : Math.PI).translate(0, my, k * hl)),
    roof: L.merge([new THREE.BoxGeometry(2 * hw - 0.04, 0.09, 2 * hl - 0.04).translate(0, top + 0.03, 0), new THREE.BoxGeometry(1.7, 0.2, 2.4).translate(0, top + 0.16, 0.6), new THREE.BoxGeometry(1.5, 0.14, 1.5).translate(0, top + 0.13, -2.9)]),
    dark: L.merge([new THREE.BoxGeometry(2 * hw - 0.1, 0.12, 2 * hl - 0.1).translate(0, 0.3, 0), ...[1, -1].flatMap((k) => [new THREE.BoxGeometry(0.1, 0.42, 0.2).translate(k * (hw + 0.17), 2.05, hl + 0.12), new THREE.BoxGeometry(0.3, 0.05, 0.06).translate(k * (hw + 0.02), 2.3, hl + 0.06)])]),
  };
  const { sides, ends, roof, dark } = made.geo; add(sides[0], M[0], true); add(sides[1], M[1], true); add(ends[0], M[2], true); add(ends[1], M[3], true);
  add(roof, (made.white ??= new THREE.MeshStandardMaterial({ color: 0xe6e6e1, roughness: 0.6 })), true); add(dark, (made.black ??= new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.7 })));
  const under = add((made.shadeG ??= new THREE.PlaneGeometry(3.3, 11.2).rotateX(-Math.PI / 2)), (made.shade ??= Object.assign(L.decal(L.blob), { color: new THREE.Color(0), opacity: 0.75 })), false, g); under.position.y = 0.016;
  const lamp = (c, list) => { const o = new THREE.Group(), m = made[`l${c}`] ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) }); for (const [x, y, z, w, h, d = 0.02] of list) o.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)).children.at(-1).position.set(x, y, z); shell.add(o); return o; }, z = -hl - 0.012;
  u.brake = lamp([4, 0.3, 0.12], [[1.05, 1.12, z, 0.18, 0.2], [-1.05, 1.12, z, 0.18, 0.2]]); u.stop = lamp([4, 0.35, 0.15], [[0, 2.98, z, 0.6, 0.04]]); u.reverse = lamp([3, 3, 3], [[1.05, 0.86, z, 0.16, 0.1], [-1.05, 0.86, z, 0.16, 0.1]]);
  u.ind = [1, -1].map((k) => {
    const o = lamp([6, 1.5, 0.05], [[k * 1.05, 1.36, z, 0.18, 0.18], [k * 1.03, 0.785, hl + 0.012, 0.14, 0.17], [k * (hw + 0.01), 1.24, 2.1, 0.02, 0.08, 0.2], [k * (hw + 0.01), 1.24, -2.2, 0.02, 0.08, 0.2]]);
    for (const [x, y, q, s] of [[k * 1.05, 1.36, z - 0.05, 0.95], [k * 1.05, 0.785, hl + 0.06, 0.8], [k * (hw + 0.05), 1.24, 2.1, 0.45]]) { const f = new THREE.Sprite((made.flare ??= new THREE.SpriteMaterial({ map: L.flare(), color: new THREE.Color(1.6, 0.52, 0.04), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))); f.position.set(x, y, q); f.scale.setScalar(s); o.add(f); } return o;
  });
  const W = made.wheel ??= L.wheel('steel', 0.48); u.wheels = BUS.axles.flatMap((a) => [1, -1].map((k) => { const o = add(W.g, W.m, true, g); o.position.set(k * (hw - 0.075), 0.48, a); o.rotation.order = 'YXZ'; return o; }));
  u.brake.visible = u.stop.visible = u.reverse.visible = u.ind[0].visible = u.ind[1].visible = false; return g;
}
