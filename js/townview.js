// Draws the practice town: ground, markings, signs, lights, houses, cars, people.
import * as THREE from '../vendor/three.module.js';
import * as L from './looks.js';
import { Surprises } from './riders.js';
import { dent, repair } from './damage.js';
import { Crowd } from './people.js';
import { busLamps, makeBus } from './bus.js';
import { makeLorry } from './lorry.js';
import { drawYard } from './yardview.js';
import { BEND, DIR, PSI, RING, mod4, mouth } from './town.js';

let seed = 99; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// Colours in about the proportions you see on a Spanish street: mostly white, grey and black.
const CAR_TINTS = [0xe9e9e6, 0xe4e5e3, 0x9aa0a5, 0xc9ccd0, 0x6c7175, 0x2c3035, 0x1a1c1f, 0x8e2323, 0x274b7a, 0xb5bcc2, 0x3f5f86, 0x55604f, 0xb8452a, 0xd8cdb6, 0x84898d, 0x2f6f73, 0xc9a227];
const STYLES = ['hatch', 'suv', 'van', 'city', 'saloon', 'estate', 'ev', 'hatch', 'suv', 'city', 'hatch', 'saloon', 'suv', 'estate', 'city', 'ev', 'van', 'hatch', 'suv'];
const FUEL = { hatch: 0, city: 0, saloon: 0, suv: 1, van: 1, estate: 1, ev: null }, styleOf = (i) => STYLES[(i * 7 + 3) % STYLES.length], tintOf = (i, kind) => (kind === 'van' && i % 3 ? 0xe9e9e6 : CAR_TINTS[(i * 11 + 5 + (i / 17 | 0) * 3) % CAR_TINTS.length]);
export const WALLS = [0xf3ead8, 0xe8c98f, 0xd98f62, 0xf5f1e8, 0xe3b7a0, 0xefdcb4, 0xc9705a, 0xe9e3d6];

export function tex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export class Quads { // collects coloured faces into one mesh
  constructor() { this.p = []; this.c = []; this.u = []; this.i = []; }
  face(pts, col, uv) { const n = this.p.length / 3, k = new THREE.Color(col); pts.forEach((q, j) => { this.p.push(...q); this.c.push(k.r, k.g, k.b); this.u.push(...(uv ? uv[j] : [0, 0])); }); for (let j = 2; j < pts.length; j++) this.i.push(n, n + j - 1, n + j); }
  // Flat rectangle: centre, half length along direction d, half width.
  flat(x, z, d, hl, hw, col, y) { const [a, b] = DIR[d], P = (l, w) => [x + a * l - b * w, y, z + b * l + a * w]; this.face([P(-hl, -hw), P(-hl, hw), P(hl, hw), P(hl, -hw)], col); }
  box(x0, x1, y0, y1, z0, z1, col, tile) {
    const n = (d) => (tile ? Math.max(1, Math.round(d / tile)) : 1), W = n(x1 - x0), D = n(z1 - z0), a = 0, b = tile ? Math.round((y1 - y0) / 3.1) : 1, k = tile ? this.i.length / 6 % 8 : 0;
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col, [[k, a], [k + W, a], [k + W, b], [k, b]]);
    this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], col, [[k, a], [k + W, a], [k + W, b], [k, b]]);
    this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], col, [[k, a], [k + D, a], [k + D, b], [k, b]]);
    this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], col, [[k, a], [k + D, a], [k + D, b], [k, b]]);
  }
  mesh(o) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, o.isMaterial ? Object.assign(o, { vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o })); m.receiveShadow = true; return m;
  }
}

// ---- family cars, used for traffic, parked cars and the test car
const KINDS = ['hatch', 'suv', 'saloon', 'ev', 'city', 'estate', 'van'], RIMS = { hatch: 'spokes', suv: 'five', saloon: 'twin', ev: 'aero', city: 'steel', estate: 'five', van: 'steel' }, wheelsOf = (kind) => { const z = L.wheelBase(kind), x = bodyOf(kind).track; return [[x, z], [-x, z], [x, -z], [-x, -z]]; };
const made = {}, bodyOf = (kind) => (made[kind] ??= L.carBody(kind)), wheelOf = (kind) => (made[`rim ${kind}`] ??= L.wheel(RIMS[kind], L.wheelSize(kind))), wellM = () => (made.well ??= new THREE.MeshBasicMaterial({ color: 0x050506, side: THREE.DoubleSide }));
const paint = (color, tex) => L.gloss(new THREE.MeshPhysicalMaterial({ color, ...tex, emissive: 0xffffff, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.03 }));
const shadeM = () => (made.shade ??= Object.assign(L.decal(L.blob), { color: new THREE.Color(0), opacity: 0.75 })), shadeG = new THREE.PlaneGeometry(2.5, 4.9).rotateX(-Math.PI / 2);
const trimM = () => (made.trim ??= new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.6 }));
// Lamps are hidden until lit: `lights(car, { brake, reverse, left, right })`.
export function lights(car, on) { const u = car.userData; u.brake.visible = u.stop.visible = !!on.brake; u.reverse.visible = !!on.reverse; u.ind[0].visible = !!on.left; u.ind[1].visible = !!on.right; }
export function makeHatch(color, learner = false, kind = 'hatch', num = null) {
  const g = new THREE.Group(), shell = new THREE.Group(), B = bodyOf(kind), W = wheelOf(kind), P = B.paint, u = g.userData; g.add(shell); u.shell = shell; u.style = kind;
  const add = (geo, m, cast = false, to = shell) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; to.add(o); return o; };
  const plain = L.gloss(new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 1 }));
  u.body = add(B.body, paint(color, B.tex), true); u.small = [add(B.mirrors, plain, true), add(B.handles, plain), add(B.black, trimM()), add(B.wells, wellM())]; if (B.spoiler) u.small.push(add(B.spoiler, plain, true)); if (num !== null) { const q = B.plates.clone(); q.setAttribute('num', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count).fill(num), 1)); u.small.push(add(q, L.plateM())); }
  const [tail, nose] = learner ? B.sharp() : [B.tail, B.nose]; const lampT = learner ? P.tail.clone() : P.tail, lampN = learner ? P.nose.clone() : P.nose; if (learner) u.own = [lampT, lampN]; // the player's lights have their own switch
  add(tail, lampT).receiveShadow = true; add(nose, lampN).receiveShadow = true;
  add(B.stopBar, (made.stopOff ??= new THREE.MeshStandardMaterial({ color: 0x5c0b0a, roughness: 0.2 })));
  const under = add(shadeG, shadeM(), false, g); under.position.y = 0.016; under.scale.z = (B.ends[0] - B.ends[1]) / 4.22;
  u.brake = add(B.glow.tail, P.brake); u.stop = add(B.stopBar, (made.stopOn ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.35, 0.15) }))); u.stop.scale.setScalar(1.004); u.reverse = add(B.glow.tail, P.reverse);
  const mb = B.mirBox, [ri, fi] = P.mid; // indicators: the lamps, a repeater on each mirror, and a flare so they read in daylight
  u.ind = B.glow.ind.map(([r, f], i) => {
    const o = new THREE.Group(), side = i ? -1 : 1; o.add(new THREE.Mesh(r, P.rearInd), new THREE.Mesh(f, P.frontInd));
    const rep = new THREE.Mesh((made.repG ??= new THREE.BoxGeometry(0.03, 0.022, 0.1)), (made.repM ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1.5, 0.05) }))); rep.position.set(side * (mb.max.x - 0.004), (mb.min.y + mb.max.y) / 2, (mb.min.z + mb.max.z) / 2); o.add(rep);
    for (const [x, y, z, s] of [[ri[0], ri[1] + B.dy, B.ends[1] - 0.07, 0.85], [fi[0], fi[1] + B.dy, B.ends[0] + 0.05, 0.75], [mb.max.x + 0.03, rep.position.y, rep.position.z, 0.26]]) { const q = new THREE.Sprite((made.flare ??= new THREE.SpriteMaterial({ map: L.flare(), color: new THREE.Color(1.6, 0.52, 0.04), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))); q.position.set(side * x, y, z); q.scale.setScalar(s); o.add(q); }
    shell.add(o); return o;
  });
  u.wheels = wheelsOf(kind).map(([x, z]) => { const o = add(W.g, W.m, true, g); o.position.set(x, L.wheelSize(kind), z); o.rotation.order = 'YXZ'; return o; });
  if (learner) school(shell, B, new THREE.Color(color).getHSL({}).l < 0.3); u.hood = B.hood;
  lights(g, {}); return g;
}
// A simpler model for a car far from the player. A dented one keeps its shape.
const NEAR = 48;
function detail(g, far) {
  const u = g.userData; if (!u.small || u.far === far) return; u.far = far; const B = bodyOf(u.style), W = wheelOf(u.style);
  if (!u.body.userData.whole) u.body.geometry = far ? B.far : B.body; for (const o of u.small) o.visible = !far; for (const w of u.wheels) w.geometry = far ? W.far : W.g;
}
// A driving school car: roof sign, green L plate and lettering on the doors.
function taxi(car) { // a Spanish town taxi: white, with a lit sign on the roof
  const to = car.userData.shell, m = made.taxi ??= (() => { const t = tex(256, 80, (c) => { c.fillStyle = '#f4f4ef'; c.fillRect(0, 0, 256, 80); c.fillStyle = '#15171a'; c.font = 'bold 58px Bahnschrift, sans-serif'; c.textAlign = 'center'; c.fillText('TAXI', 104, 61); c.fillStyle = '#1fd06a'; c.fillRect(196, 14, 46, 52); }); return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.5 }); })(), side = made.taxiSide ??= new THREE.MeshStandardMaterial({ color: 0xf4f4ef, roughness: 0.5 });
  const o = new THREE.Mesh(made.taxiG ??= new THREE.BoxGeometry(0.42, 0.14, 0.12), [side, side, side, side, m, m]); o.position.set(0, bodyOf('saloon').top + 0.075, -0.3); o.castShadow = true; to.add(o); return car;
}
function courier(car) { // a delivery van: a little bigger than the family one, with a name on its sides
  car.scale.set(1.08, 1.15, 1.15); const m = made.courier ??= new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: tex(1024, 192, (c) => { c.fillStyle = '#0a5f9e'; c.fillRect(0, 128, 1024, 22); c.font = 'bold italic 104px Bahnschrift, sans-serif'; c.textAlign = 'center'; c.fillText('ENVÍOS YA', 512, 106); }) });
  for (const f of bodyOf('van').flanks) car.userData.shell.add(new THREE.Mesh(f, m)); return car;
}
function school(to, B, dark) {
  const T = (w, h, draw) => tex(w, h, draw), L_ = (c, x, y, s) => { c.fillStyle = '#0a7a3b'; c.fillRect(x, y, s, s); c.strokeStyle = '#fff'; c.lineWidth = s * 0.04; c.strokeRect(x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9); c.fillStyle = '#fff'; c.font = `bold ${s * 0.82}px Bahnschrift, sans-serif`; c.textAlign = 'center'; c.fillText('L', x + s * 0.5, y + s * 0.8); };
  const sign = new THREE.MeshStandardMaterial({ roughness: 0.4, map: T(1024, 256, (c) => { c.fillStyle = '#f6f6f2'; c.fillRect(0, 0, 1024, 256); c.fillStyle = '#0a7a3b'; c.fillRect(0, 214, 1024, 42); L_(c, 26, 22, 176); c.fillStyle = '#14171a'; c.textAlign = 'left'; c.font = 'bold 116px Bahnschrift, sans-serif'; c.fillText('AUTOESCUELA', 232, 152, 760); }) }), side = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.4 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.2, 0.13), [side, side, side, side, sign, sign]); box.position.set(0, B.top + 0.125, -0.42); box.castShadow = true; to.add(box);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.1), trimM()); foot.position.set(0, B.top + 0.01, -0.42); to.add(foot);
  const door = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: T(1024, 192, (c) => { L_(c, 40, 14, 150); c.textAlign = 'left'; c.fillStyle = dark ? '#fff' : '#0a7a3b'; c.font = 'bold 96px Bahnschrift, sans-serif'; c.fillText('AUTOESCUELA', 224, 96, 700); c.fillStyle = dark ? '#dfe5ea' : '#25282b'; c.font = '62px Bahnschrift, sans-serif'; c.fillText('Villar del Toro', 226, 160); }) });
  for (const f of B.flanks) { const o = new THREE.Mesh(f, door); o.receiveShadow = true; to.add(o); }
}

// ---- signs
export const SIGN = {
  stop: (g) => { oct(g, 126, '#fff'); oct(g, 116, '#c1121f'); g.fillStyle = '#fff'; g.font = 'bold 82px Bahnschrift, sans-serif'; g.fillText('STOP', 128, 156); },
  yield: (g) => { tri(g, 0, '#c1121f', true); tri(g, 34, '#fff', true); },
  noentry: (g) => { disc(g, 126, '#fff'); disc(g, 120, '#c1121f'); g.fillStyle = '#fff'; g.fillRect(40, 106, 176, 44); },
  oneway: (g) => { g.fillStyle = '#0b4ea2'; g.fillRect(4, 4, 248, 248); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(128, 34); g.lineTo(196, 112); g.lineTo(150, 112); g.lineTo(150, 222); g.lineTo(106, 222); g.lineTo(106, 112); g.lineTo(60, 112); g.fill(); },
  zebra: (g) => { g.fillStyle = '#0b4ea2'; g.fillRect(4, 4, 248, 248); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(128, 26); g.lineTo(228, 212); g.lineTo(28, 212); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(128, 88, 13, 0, 7); g.fill(); g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 104); g.lineTo(126, 146); g.lineTo(104, 184); g.moveTo(126, 146); g.lineTo(150, 184); g.moveTo(104, 132); g.lineTo(128, 112); g.lineTo(152, 134); g.stroke(); g.fillRect(56, 192, 144, 10); },
  bus: (g) => { g.fillStyle = '#0b4ea2'; g.fillRect(4, 4, 248, 248); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(62, 44, 132, 146, 18); g.fill(); g.fillStyle = '#0b4ea2'; g.fillRect(76, 66, 104, 58); g.beginPath(); g.arc(88, 158, 11, 0, 7); g.arc(168, 158, 11, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(74, 184, 24, 24); g.fillRect(158, 184, 24, 24); },
  round: (g) => { disc(g, 126, '#fff'); disc(g, 120, '#0b4ea2'); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 22; for (let k = 0; k < 3; k++) { const a = k * 2.094; g.beginPath(); g.arc(128, 128, 62, a, a + 1.35); g.stroke(); const e = a; g.save(); g.translate(128 + 62 * Math.cos(e), 128 + 62 * Math.sin(e)); g.rotate(e); g.beginPath(); g.moveTo(-28, 4); g.lineTo(28, 4); g.lineTo(0, -34); g.fill(); g.restore(); } },
  town: (g) => { g.fillStyle = '#fff'; g.fillRect(0, 40, 256, 176); g.strokeStyle = '#c1121f'; g.lineWidth = 12; g.strokeRect(8, 48, 240, 160); g.fillStyle = '#111'; g.font = 'bold 44px Bahnschrift, sans-serif'; g.fillText('VILLAR', 128, 120); g.fillText('DEL TORO', 128, 172); },
};
for (const v of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120]) SIGN[v] = (g) => { disc(g, 126, '#c1121f'); disc(g, 98, '#fff'); g.fillStyle = '#111'; g.font = `bold ${v > 99 ? 96 : 116}px Bahnschrift, sans-serif`; g.fillText(v, 128, v > 99 ? 162 : 170); };
function disc(g, r, c) { g.fillStyle = c; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); }
function oct(g, r, c) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 8; i++) g.lineTo(128 + r * Math.cos((i + 0.5) * Math.PI / 4), 128 + r * Math.sin((i + 0.5) * Math.PI / 4)); g.fill(); }
function tri(g, m, c) { g.fillStyle = c; g.beginPath(); g.moveTo(6 + m, 20 + m * 0.6); g.lineTo(250 - m, 20 + m * 0.6); g.lineTo(128, 236 - m * 1.25); g.fill(); }

export class TownView {
  constructor(town, traffic, base) { // base: a view already built, to share materials with
    this.base = base; this.kerbH = 0.13; this.town = town; this.traffic = traffic; this.group = new THREE.Group(); this.lamps = {}; this.signs = {}; this.mats = { signs: [] };
    this.tree = base?.tree || L.tree(); this.ground(); this.wear(); this.marks(); this.houses(); this.furniture(); this.movers(); if (town.yard) this.yard = drawYard(this.group, town.yard);
  }

  mouth(h) { const m = mouth(h), E = RING.ease, a = Math.atan2(h + E, m); return Array.from({ length: 9 }, (_, i) => { const t = -Math.PI / 2 - (Math.PI / 2 - a) * i / 8; return [m + E * Math.cos(t), h + E + E * Math.sin(t)]; }); } // the kerb from a street into the ring, as [along, to the side]
  corner(n, sx, sz) { // kerb line round one corner of a block, from the z-side to the x-side
    const pts = [];
    if (n.type === 'round') { const A = this.mouth(n.hz), B = this.mouth(n.hx), a0 = Math.atan2(A.at(-1)[1], A.at(-1)[0]), a1 = Math.PI / 2 - Math.atan2(B.at(-1)[1], B.at(-1)[0]); for (const [l, w] of A) pts.push([n.x + sx * l, n.z + sz * w]); for (let i = 1; i < 12; i++) { const a = a0 + (a1 - a0) * i / 12; pts.push([n.x + sx * RING.outer * Math.cos(a), n.z + sz * RING.outer * Math.sin(a)]); } for (const [l, w] of B.reverse()) pts.push([n.x + sx * w, n.z + sz * l]); }
    else { const r = 4.5; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push([n.x + sx * (n.hx + r - r * Math.sin(a)), n.z + sz * (n.hz + r - r * Math.cos(a))]); } }
    return pts;
  }

  ground() {
    const G = this.group, T = this.town, N = T.nodes;
    const plane = (x0, x1, z0, z1, y, m, tile) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / tile, uv.getY(i) * (z1 - z0) / tile); const o = new THREE.Mesh(g, m); o.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); o.receiveShadow = true; G.add(o); };
    plane(-60, 820, -60, 410, 0, this.mats.asphalt = L.asphalt(), 3.2);
    const grass = L.lawn(), paving = this.mats.paving = L.paving(); grass.map = grass.map.clone(); paving.map = paving.map.clone(); paving.normalMap = paving.normalMap.clone(); /* the pictures are shared with the real towns, the scale is not */ paving.map.repeat.set(0.3, 0.3); paving.normalMap.repeat.set(0.3, 0.3); grass.map.repeat.set(0.25, 0.25);
    const kerb = L.grime(new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.9 }), { scale: 1.5, lo: 0.62, hi: 1.05 });
    const slab = (outline, top, holes = []) => {
      const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))); s.holes = holes.map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: false }).rotateX(-Math.PI / 2), [top, kerb]); m.receiveShadow = true; G.add(m);
    };
    const ring = (a, b, c, d) => [...this.corner(a, 1, 1).reverse(), ...this.corner(b, -1, 1), ...this.corner(c, -1, -1).reverse(), ...this.corner(d, 1, -1)];
    for (const b of T.blocks) slab(ring(...b.nodes), paving);
    const wide = N.D0.hz, slim = N.E0.hz; // town streets are a little wider than the rural road
    slab([...this.corner(N.D0, 1, 1).reverse(), [366, wide], [372, slim], ...this.corner(N.E0, -1, 1), ...this.corner(N.E3, -1, -1).reverse(), [372, 350 - slim], [366, 350 - wide], ...this.corner(N.D3, 1, -1)], grass, T.yard ? [[[T.yard.x0, T.yard.z0], [T.yard.x1, T.yard.z0], [T.yard.x1, T.yard.z1], [T.yard.x0, T.yard.z1]]] : []);
    // Everything outside the outer streets is one slab with a hole.
    const out = (n, sx, sz) => {
      const p = []; if (n.type !== 'round') { for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; p.push([n.x + sx * (n.hx - BEND + BEND * Math.cos(a)), n.z + sz * (n.hz - BEND + BEND * Math.sin(a))]); } return n.id === 'A0' ? p : p.reverse(); }
      const K = this.mouth(n.hz), J = this.mouth(n.hx), A = Math.atan2(K.at(-1)[1], -K.at(-1)[0]), B = Math.atan2(-J.at(-1)[0], J.at(-1)[1]); for (const [l, w] of K) p.push([n.x - sx * l, n.z + sz * w]); for (let i = 1; i < 24; i++) { const a = A + (B - A) * i / 24; p.push([n.x + sx * RING.outer * Math.cos(a), n.z + sz * RING.outer * Math.sin(a)]); } for (const [l, w] of J.reverse()) p.push([n.x + sx * w, n.z - sz * l]); return p;
    };
    const hole = [...out(N.A0, -1, -1), [366, -wide], [372, -slim], ...out(N.E0, 1, -1), ...out(N.E3, 1, 1).reverse(), [372, 350 + slim], [366, 350 + wide], ...out(N.A3, -1, 1)];
    slab([[-1200, -1100], [2000, -1100], [2000, 1500], [-1200, 1500]], grass, [hole]);
    const w = N.A0.hx, n = N.B0.hz; // pavement along the edge of town
    const strip = (x0, x1, z0, z1) => plane(x0, x1, z0, z1, 0.135, paving, 1.7);
    strip(-w - 3.6, 366, -n - 3.6, -n); strip(-w - 3.6, 366, 350 + n, 353.6 + n); strip(-w - 3.6, -w, -n, 350 + n);
    const flat = (l) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(l.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), paving), u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 1.7, u.getY(i) / 1.7); m.position.y = 0.135; m.receiveShadow = true; G.add(m); };
    for (const [m, k] of [[N.A0, -1], [N.A3, 1]]) { const p = [[m.x - m.hx, m.z + k * m.hz]]; for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; p.push([m.x - m.hx + BEND - BEND * Math.cos(a), m.z + k * (m.hz - BEND + BEND * Math.sin(a))]); } flat(p); } // outside of the two bends
    strip(355 + N.D0.hx, 355 + N.D0.hx + 3.4, N.D0.hz + 4.5, 350 - N.D3.hz - 4.5);
    for (const [m, k] of [[N.D0, 1], [N.D3, -1]]) { const a = this.corner(m, 1, k), q = this.corner({ ...m, hx: m.hx + 3.4, hz: m.hz + 3.4, type: '' }, 1, k).reverse(), [x1, z1] = a[0], [x0, z0] = a.at(-1); flat([...a, [x0 + 3.4, z0], ...q, [366, z1 + k * 3.4], [366, z1]]); void x1; } // round the corner on to the road out of town
    for (const id of ['B2', 'E0', 'E3']) {
      const m = N[id], isl = new THREE.Mesh(new THREE.CylinderGeometry(RING.island, RING.island, 0.24, 48), [kerb, grass, grass]); isl.position.set(m.x, 0.06, m.z); isl.receiveShadow = true; G.add(isl);
      const f = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.8, 24), kerb); f.position.set(m.x, 0.5, m.z); f.castShadow = true; G.add(f);
      for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(this.tree.crown, this.bush(i % 2 ? 0xffffff : 0xffa0b8)); b.scale.setScalar(0.62); b.rotation.y = i * 1.7; b.position.set(m.x + 5 * Math.cos(i * 0.7), -1.5, m.z + 5 * Math.sin(i * 0.7)); b.castShadow = true; G.add(b); }
    }
  }

  bush(c) { const m = this.tree.leaf.clone(); m.color.set(c); return m; }

  wear() { // patches, cracks and manhole covers
    const T = this.town, sets = [[L.decal(L.patch), 1.5, 3.4, 0.004, 26, 0.55], [L.decal(L.crack), 1.8, 4.5, 0.006, 24, 0.75], [L.decal(L.manhole), 0.68, 0.68, 0.008, 34, 0.3]], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    for (const [m, w, l, y, gap, wob] of sets) {
      const at = []; for (const e of T.edges) for (let s = 14 + rnd() * gap; s < e.len - 14; s += gap * (0.6 + rnd() * 0.9)) { const half = e.oneway ? e.lw / 2 : e.lw * e.lanes, p = T.point(e, 1, s, (rnd() * 2 - 1) * Math.max(0, half - w / 2 - 0.2)); at.push([p, 1 + (rnd() - 0.5) * wob]); }
      const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), m, at.length); at.forEach(([p, k], i) => o.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, y, p.z), Q.setFromAxisAngle(Y, p.psi), new THREE.Vector3(k, 1, k)))); o.receiveShadow = true; this.group.add(o);
    }
  }

  marks() {
    const Q = new Quads(), T = this.town, W = 0xeeece4, y = 0.012;
    const seg = (e, sense, s0, s1, lat, hw = 0.06, dash = 0, gap = 0) => { const d = T.dir(e, sense); for (let s = s0; s < s1 - 0.2; s += dash ? dash + gap : s1 - s0) { const l = Math.min(dash || s1 - s0, s1 - s), p = T.point(e, sense, s + l / 2, lat); Q.flat(p.x, p.z, d, l / 2, hw, W, y); } };
    for (const e of T.edges) {
      const a = e.a.S[e.axis], b = e.len - e.b.S[e.axis];
      if (!e.oneway) { if (e.solid) { seg(e, 1, a, b, 0.12); seg(e, 1, a, b, -0.12); } else seg(e, 1, a, b, 0, 0.05, e.rural ? 3.5 : 2, e.rural ? 6 : 3); }
      if (e.lanes === 2) for (const s of [1, -1]) seg(e, s, s > 0 ? a : e.len - b, s > 0 ? b : e.len - a, e.lw, 0.05, 2, 4);
      const edge = e.oneway ? e.lw / 2 : e.lanes * e.lw;
      if (e.park) for (const s of [1, -1]) seg(e, s, (s > 0 ? a : e.len - b) + 5, (s > 0 ? b : e.len - a) - 5, edge, 0.05, 1, 1); else if (e.rural) for (const s of [1, -1]) seg(e, s, s > 0 ? a : e.len - b, s > 0 ? b : e.len - a, edge, 0.08);
      for (const sense of e.oneway ? [e.oneway] : [1, -1]) {
        const n = T.dest(e, sense), d = T.dir(e, sense), end = e.len - n.S[e.axis], mid = e.oneway ? 0 : e.lanes * e.lw / 2, hw = e.oneway ? e.lw / 2 : mid;
        const minor = n.minor.includes(d), p = T.point(e, sense, end + 0.35, mid);
        if (n.type === 'lights' || (n.type === 'stop' && minor)) Q.flat(p.x, p.z, d, 0.22, hw - 0.1, W, y);
        else if (n.type === 'round' || (n.type === 'yield' && minor)) for (let l = -hw + 0.5; l < hw; l += 1) { const q = T.point(e, sense, end + 0.35, mid + l); Q.flat(q.x, q.z, d, 0.2, 0.3, W, y); }
        if (n.type === 'stop' && minor) this.word(e, sense, end - 5, mid, 'STOP');
        if (n.type === 'round' || (n.type === 'yield' && minor)) this.word(e, sense, end - 5, mid, '▽');
        if (e.lanes === 2) for (const s of [end - 9, end - 30]) { this.word(e, sense, s, T.laneLat(e, 0), '↱'); this.word(e, sense, s, T.laneLat(e, 1), '↰'); }
      }
    }
    for (const z of T.zebras) { const e = z.edge, d = e.axis; for (let l = -e.hw + 0.55; l < e.hw - 0.2; l += 1) { const x = z.x + (e.axis ? l : 0), zz = z.z + (e.axis ? 0 : l); Q.flat(x, zz, d, 2, 0.25, W, y); } }
    this.group.add(Q.mesh(this.mats.marks = L.grime(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.75 }), { scale: 2.6, lo: 0.55, hi: 1.02 })));
  }

  word(e, sense, s, lat, txt) { // painted on the road, stretched so the driver can read it
    this.words ??= {};
    const arrow = '↱↰'.includes(txt), m = this.words[txt] ??= new THREE.MeshStandardMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, map: this.lettering(txt) });
    const p = this.town.point(e, sense, s, lat), o = new THREE.Mesh(new THREE.PlaneGeometry(arrow ? 2.6 : 2.4, arrow ? 4.5 : 3.6).rotateX(-Math.PI / 2), m); o.position.set(p.x, 0.02, p.z); o.rotation.y = p.psi + Math.PI; o.receiveShadow = true; this.group.add(o);
  }
  lettering(txt) {
    return tex(256, 256, (g) => {
      g.fillStyle = g.strokeStyle = '#eeece4'; g.textAlign = 'center';
      if (txt === 'STOP') { g.font = 'bold 100px Bahnschrift, sans-serif'; g.save(); g.scale(1, 2); g.fillText('STOP', 128, 100); g.restore(); }
      else if (txt === '▽') { g.lineWidth = 16; g.beginPath(); g.moveTo(70, 20); g.lineTo(186, 20); g.lineTo(128, 236); g.closePath(); g.stroke(); }
      else { if (txt === '↰') { g.translate(256, 0); g.scale(-1, 1); } g.fillRect(104, 60, 20, 190); g.beginPath(); g.moveTo(114, 0); g.lineTo(82, 70); g.lineTo(146, 70); g.fill(); g.lineWidth = 20; g.beginPath(); g.moveTo(114, 190); g.quadraticCurveTo(118, 130, 170, 124); g.stroke(); g.beginPath(); g.moveTo(222, 124); g.lineTo(166, 88); g.lineTo(166, 160); g.fill(); }
    });
  }

  houses() {
    const Q = new Quads(), S = new Quads(), R = new Quads(), tile = 3.1;
    for (const b of this.town.buildings) {
      const c = WALLS[b.tint]; S.box(b.x0, b.x1, 0.1, 3.6, b.z0, b.z1, c, 3.6); Q.box(b.x0, b.x1, 3.6, b.h, b.z0, b.z1, c, tile);
      const o = 0.35, y = b.h; R.box(b.x0 - o, b.x1 + o, y, y + 0.35, b.z0 - o, b.z1 + o, 0xa9593c);
      R.face([[b.x0 - o, y + 0.35, b.z1 + o], [b.x1 + o, y + 0.35, b.z1 + o], [b.x1 + o, y + 0.35, b.z0 - o], [b.x0 - o, y + 0.35, b.z0 - o]], 0xb5654a);
    }
    const flat = this.mats.flat = L.facade(), shop = this.mats.shop = L.shopfront(); for (const t of [flat.map, flat.normalMap, flat.roughnessMap, flat.emissiveMap]) t.repeat.set(0.25, 0.25); for (const t of [shop.map, shop.normalMap, shop.roughnessMap, shop.emissiveMap]) t.repeat.set(0.125, 1);
    for (const [q, m] of [[Q, flat], [S, shop], [R, L.grime(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { scale: 0.9, lo: 0.7, hi: 1.05 })]]) { const o = q.mesh(m); o.castShadow = true; this.group.add(o); }
    this.fronts();
  }

  fronts() { // balconies, railings and awnings on the walls that face a street
    const T = this.town, slabs = [], rails = [], awn = [], M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), One = new THREE.Vector3(1, 1, 1);
    for (const b of T.buildings) for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
      const len = ax ? b.z1 - b.z0 : b.x1 - b.x0, wall = ax ? (sg > 0 ? b.x1 : b.x0) : (sg > 0 ? b.z1 : b.z0), at = (s, o) => (ax ? [wall + sg * o, b.z0 + s] : [b.x0 + s, wall + sg * o]), psi = ax ? sg * Math.PI / 2 : sg > 0 ? 0 : Math.PI;
      const m = at(len / 2, 5); if (!T.isRoad(...m) && !T.isRoad(...at(len / 2, 7))) continue;
      const n = Math.max(1, Math.round(len / 3.1)), full = rnd() < 0.6, floors = Math.round((b.h - 3.6) / 3.1);
      for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) { const [x, z] = at((i + 0.5) * len / n, 0), y = 3.6 + f * 3.1, deep = full && i % 2 === 0; (deep ? slabs : rails).push([x, y, z, psi, len / n / 3.1]); }
      const k = Math.max(1, Math.round(len / 3.6)); for (let i = 0; i < k; i++) if (rnd() < 0.42) { const [x, z] = at((i + ((ax ? sg > 0 : sg < 0) ? 0.385 : 0.615)) * len / k, 0); awn.push([x, 2.62, z, psi, len / k / 3.6]); }
    }
    this.juts = [...slabs.map(([x, y, z, a, w]) => ({ x, y, z, a, w: w * 1.0, d: 0.8, lo: -0.2, hi: 1.08 })), ...awn.map(([x, y, z, a, w]) => ({ x, y, z, a, w: w * 1.2, d: 1.05, lo: -0.24, hi: 0.24 }))]; // what sticks out of the walls, for tools/check-camera.js
    const inst = (geo, m, list, col) => { const o = new THREE.InstancedMesh(geo, m, list.length); list.forEach(([x, y, z, a, w], i) => { o.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromAxisAngle(Y, a), One.set(w, 1, 1))); if (col) o.setColorAt(i, col()); }); o.castShadow = o.receiveShadow = true; this.group.add(o); };
    const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), bar = new THREE.MeshStandardMaterial({ map: tex(256, 128, L.bars), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 }), stone = L.grime(new THREE.MeshStandardMaterial({ color: 0xd2ccbe, roughness: 0.9 }), { scale: 0.9, lo: 0.65, hi: 1.02 });
    const face = (w, z) => new THREE.PlaneGeometry(w, 0.95).translate(0, 0.6, z), side = (x) => new THREE.PlaneGeometry(0.72, 0.95).rotateY(Math.PI / 2).translate(x, 0.6, 0.38);
    inst(L.merge([box(2.0, 0.13, 0.8, 0, 0.06, 0.4), box(0.12, 0.2, 0.55, -0.7, -0.08, 0.28), box(0.12, 0.2, 0.55, 0.7, -0.08, 0.28)]), stone, slabs); inst(L.merge([face(1.92, 0.75), side(0.95), side(-0.95)]), bar, slabs); inst(face(1.5, 0.09), bar, rails);
    const tint = new THREE.Color(), cloth = tex(64, 64, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(0,0,0,.42)'; for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 8, 64); }, true); cloth.repeat.set(3, 1);
    inst(new THREE.PlaneGeometry(2.4, 1.15).rotateX(-Math.PI / 2 + 0.42).translate(0, 0, 0.52), new THREE.MeshStandardMaterial({ map: cloth, side: THREE.DoubleSide, roughness: 0.95 }), awn, () => tint.set([0x9c3b32, 0x2f6a4d, 0x355a86, 0xd9c79a][Math.floor(rnd() * 4)]));
  }

  sign(kind, e, sense, s, lat, h = 2.3, size = 0.75) { (this.want ??= []).push({ kind, e, sense, s, lat, h, size }); }
  stands() { return true; } // whether a post may stand here (js/cityview.js knows better)
  // Puts up the signs asked for, the most important first. Each face hangs in front of its post. Two for the same traffic
  // share a post, one above the other, or stand well apart; back to back they share one too. `fixed`: other posts, [x, z].
  hangSigns(fixed, reach = [0]) {
    const WAYS = { noentry: [0, 1.5, 3, 5, 7.5, 10, 13], stop: [0, -1.4, 1.4, -3, -5, -7], yield: [0, -1.4, 1.4, -3, -5, -7], bus: [0, 1.4, -1.4, 3] }; /* how far along the street each may move to find room */
    const RANK = ['stop', 'yield', 'noentry', 'round', 'bus', 'zebra', 'town', 'oneway'], rank = (q) => (RANK.indexOf(q.kind) + 1 || 9), G = new Map(), key = (x, z) => Math.floor(x / 6) * 8192 + Math.floor(z / 6), T = this.town, turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const put = (o) => { const k = key(o.x, o.z); if (!G.has(k)) G.set(k, []); G.get(k).push(o); return o; }, near = (x, z) => { const l = []; for (const i of [-6, 0, 6]) for (const j of [-6, 0, 6]) { const c = G.get(key(x + i, z + j)); if (c) l.push(...c); } return l; };
    for (const [x, z, r = 0.2] of fixed) put({ x, z, r });
    const hang = (o, q, h, psi) => { o.on.push({ h, psi, size: q.size, kind: q.kind }); o.h = Math.max(o.h, h + q.size * 0.3); (this.signs[q.kind] ??= []).push([o.x - Math.sin(psi) * 0.05, h, o.z - Math.cos(psi) * 0.05, psi + Math.PI, q.size, q.e, q.sense]); }; /* the last two are for tools/check-signs.js */
    const share = (o, q, psi) => { // the height at which it fits on a post that is already there
      if (!o.on || o.on.some((b) => turn(b.psi, psi) > 0.35 && turn(b.psi, psi) < 3.04)) return null; const mine = o.on.filter((b) => turn(b.psi, psi) <= 0.35); if (!mine.length) return q.h; if (mine.length > 1) return null;
      const b = mine[0], gap = (b.size + q.size) / 2 + 0.05; if (Math.abs(b.h - q.h) >= gap) return q.h; return b.h - gap - q.size / 2 > 1 ? b.h - gap : null; };
    const all = this.want.sort((a, b) => rank(a) - rank(b)), first = all.filter((q) => rank(q) < 3); for (const q of [...first, ...first.map((o) => ({ ...o, of: o, must: true })), ...first.map((o) => ({ ...o, of: o, must: true, lat: -o.lat })), ...all.slice(first.length)]) { if (q.of?.up) continue;
      let done = false; for (const ds of WAYS[q.kind] || (rank(q) < 5 ? [0, -1.4, 1.4] : [0, -1.4, 1.4, -5, 5, 8])) { if (done || ds && (q.s + ds < 1 || q.s + ds > q.e.len - 1)) continue;
        for (const k of reach) { const p = T.point(q.e, q.sense, q.s + ds, q.lat + Math.sign(q.lat) * k); if (!this.stands(p.x, p.z, q)) continue; let bad = false, on = null, best = 0.5;
          for (const o of near(p.x, p.z)) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (o.on && d < best) { best = d; on = o; } else if (o.on ? d < 0.45 + (o.on[0].size + q.size) / 2 || d < 4 && o.on.some((b) => turn(b.psi, p.psi) < 0.35) : d < o.r + q.size / 2 + 0.12) { bad = true; if (o.on && d < 4 && !on && ds === 0) on = o; } }
          if (on?.on.some((b) => b.kind === q.kind && turn(b.psi, p.psi) < 0.6)) { done = true; break; } /* the same sign is there already */
          const h = on ? share(on, q, p.psi) : null; if (h !== null) { hang(on, q, h, p.psi); done = true; break; } if (bad || on) continue;
          hang(put({ x: p.x, z: p.z, h: 0, on: [] }), q, q.h, p.psi); done = true; break; } } q.up = done; if (q.of) q.of.up = done;
    }
    for (const q of this.want) if (!q.up) (this.left ??= {})[q.kind] = (this.left[q.kind] || 0) + 1;
    for (const l of G.values()) for (const o of l) if (o.on?.length) this.poles.push([o.x, o.z, o.h]); this.want = null;
  }

  furniture() {
    const T = this.town, G = this.group; this.poles = [];
    const seen = {};
    for (const e of T.edges) for (const sense of [1, -1]) {
      const d = T.dir(e, sense), n = T.dest(e, sense), o = T.origin(e, sense), end = e.len - n.S[e.axis], st = o.S[e.axis], lat = e.hw + 0.55, minor = n.minor.includes(d);
      if (e.oneway && sense !== e.oneway) { for (const k of [1, -1]) this.sign('noentry', e, sense, st - 0.48, k * lat); continue; /* back to back with the STOP, never in front of it */ }
      if (n.type === 'stop' && minor) this.sign('stop', e, sense, end + 0.4, lat, 2.3, 0.85);
      if (n.type === 'yield' && minor) this.sign('yield', e, sense, end + 0.4, lat, 2.3, 0.85);
      if (n.type === 'round') { this.sign('yield', e, sense, end + 0.2, lat, 2.75, 0.85); this.sign('round', e, sense, end + 0.2, lat, 1.85, 0.75); }
      if (e.oneway) this.sign('oneway', e, sense, st + 3, lat, 2.5);
      const lim = T.limitAt(e, sense > 0 ? st : e.len - st);
      this.sign(lim, e, sense, st + 12, lat, 2.4, 0.8);
      if (e.rural && e.a.id[0] === 'D') { if (sense > 0) this.sign(90, e, sense, 70, lat, 2.4, 0.9); else { this.sign('town', e, sense, e.len - 70, lat + 0.5, 2.4, 1.5); this.sign(50, e, sense, e.len - 71, lat, 1.5, 0.8); } }
    }
    for (const h of this.traffic.halts) this.sign('bus', h.e, h.sense, h.s, h.lat, 2.5, 0.6);
    for (const z of T.zebras) if (z.mid) for (const sense of z.edge.oneway ? [1] : [1, -1]) this.sign('zebra', z.edge, sense, (sense > 0 ? z.s : z.edge.len - z.s) - 2.3, z.edge.hw + 0.5, 2.4, 0.75);
    const cross = []; for (const id in T.nodes) { const n = T.nodes[id]; if (n.type === 'lights') for (const d of [0, 1, 2, 3]) { const e = n.arms[mod4(d + 2)]; if (!e) continue; const far = d % 2 ? n.hz : n.hx, a = d < 2 ? 1 : -1; for (const [s, lat] of [[e.len - n.S[e.axis] + 0.6, e.hw + 0.45], [e.len + far + 1.6, e.hw + 0.7]]) { const p = T.point(e, a, s, lat); cross.push([p.x, p.z]); } } }
    this.hangSigns(cross); const wide = (x, z, r) => !this.poles.some((p) => Math.hypot(p[0] - x, p[1] - z) < r); // the traffic lights stay where they are
    const M = new THREE.Matrix4(), QQ = new THREE.Quaternion(), V = new THREE.Vector3(), C = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const inst = (geo, m, list, put, shadow = true) => { const o = new THREE.InstancedMesh(geo, m, list.length); list.forEach((q, i) => put(q, i, o)); o.castShadow = shadow; G.add(o); return o; };
    const pg = new THREE.PlaneGeometry(1, 1);
    for (const k in this.signs) {
      const map = tex(256, 256, (g) => { g.textAlign = 'center'; SIGN[k](g); }), rear = tex(256, 256, (g) => { g.textAlign = 'center'; SIGN[k](g); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#8d9296'; g.fillRect(0, 0, 256, 256); });
      const put = (q, i, o) => o.setMatrixAt(i, M.compose(V.set(q[0], q[1], q[2]), QQ.setFromAxisAngle(UP, q[3]), C.set(q[4], q[4], q[4])));
      const face = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.18 }); this.mats.signs.push(face); inst(pg, face, this.signs[k], put); inst(pg, new THREE.MeshStandardMaterial({ map: rear, metalness: 0.3, roughness: 0.6, alphaTest: 0.5, side: THREE.BackSide }), this.signs[k], put, false);
    }
    const steel = new THREE.MeshStandardMaterial({ color: 0x9ba1a5, roughness: 0.5, metalness: 0.5 });
    inst(new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0), steel, this.poles, ([x, z, h], i, o) => o.setMatrixAt(i, M.compose(V.set(x, 0, z), QQ.identity(), C.set(1, h, 1))));

    // Traffic lights: one at the line and one across the junction.
    const caseM = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.7 }), heads = [], lampG = new THREE.CircleGeometry(0.105, 16), sticks = [];
    for (const id in T.nodes) {
      const n = T.nodes[id]; if (n.type !== 'lights') continue;
      this.lamps[id] = [0, 1].map(() => [0xff2a1a, 0xffa400, 0x24e07a].map((c) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: 0 })));
      for (let d = 0; d < 4; d++) {
        const e = n.arms[mod4(d + 2)]; if (!e || (e.oneway && (d < 2 ? 1 : -1) !== e.oneway)) continue;
        const sense = d < 2 ? 1 : -1, end = e.len - n.S[e.axis], far = d % 2 ? n.hz : n.hx;
        for (const [s, lat, h] of [[end + 0.6, e.hw + 0.45, 2.7], [e.len + far + 1.6, e.hw + 0.7, 3.1]]) {
          const p = T.point(e, sense, s, lat); heads.push([p.x, h, p.z, p.psi]); sticks.push([p.x, p.z, h - 0.4]);
          [0.28, 0, -0.28].forEach((dy, i) => { const o = new THREE.Mesh(lampG, this.lamps[id][d % 2][i]); o.position.set(p.x - DIR[d][0] * 0.135, h + dy, p.z - DIR[d][1] * 0.135); o.rotation.y = p.psi + Math.PI; G.add(o); });
        }
      }
    }
    inst(new THREE.BoxGeometry(0.32, 0.95, 0.25), caseM, heads, ([x, h, z, a], i, o) => o.setMatrixAt(i, M.compose(V.set(x, h, z), QQ.setFromAxisAngle(UP, a), C.set(1, 1, 1))));
    inst(new THREE.CylinderGeometry(0.06, 0.06, 1, 8).translate(0, 0.5, 0), caseM, sticks, ([x, z, h], i, o) => o.setMatrixAt(i, M.compose(V.set(x, 0, z), QQ.identity(), C.set(1, h, 1))));

    // Street trees and lamp posts on the pavement, clear of junctions and signs.
    const trees = [], posts = [];
    for (const e of T.edges) if (!e.rural) for (const s of [1, -1]) for (let q = 27, i = 0; q < e.len - 27; q += 9, i++) { if (T.zebras.some((z) => z.edge === e && Math.abs((s > 0 ? z.s : e.len - z.s) - q) < 7)) continue; const p = T.point(e, s, q, e.hw + 1); const size = 0.8 + rnd() * 0.35; if (wide(p.x, p.z, 1.3)) (i % 3 === 1 ? posts : trees).push([p.x, p.z, size, p.psi]); }
    for (let i = 0; i < 700; i++) { const x = -260 + rnd() * 1200, z = -230 + rnd() * 810; if ((x > -30 && x < 374 && z > -30 && z < 380) || T.edges.some((e) => e.rural && x > e.a.x - 14 && x < e.b.x + 14 && z > e.a.z - 14 && z < e.b.z + 14) || T.yard && x > T.yard.x0 - 5 && x < T.yard.x1 + 5 && z > T.yard.z0 - 5 && z < T.yard.z1 + 5 || Math.hypot(x - 760, z) < 24 || Math.hypot(x - 760, z - 350) < 24) continue; trees.push([x, z, 1.3 + rnd(), rnd() * 6]); }
    const put = ([x, z, s, a], i, o) => o.setMatrixAt(i, M.compose(V.set(x, 0.1, z), QQ.setFromAxisAngle(UP, a), C.set(s, s, s)));
    this.crowns = trees.map(([x, z, k]) => [x, z, k]); inst(this.tree.trunk, this.tree.bark, trees, put);
    const tint = new THREE.Color(), leaves = inst(this.tree.crown, this.tree.leaf, trees, (q, i, o) => { put(q, i, o); o.setColorAt(i, tint.setHSL(0.21 + rnd() * 0.05, 0.3 + rnd() * 0.15, 0.6 + rnd() * 0.18)); }); leaves.receiveShadow = true;
    inst(new THREE.CylinderGeometry(0.05, 0.08, 5.4, 8).translate(0, 2.7, 0), caseM, posts, ([x, z], i, o) => o.setMatrixAt(i, M.makeTranslation(x, 0.1, z)));
    inst(new THREE.CylinderGeometry(0.28, 0.16, 0.4, 8).translate(0, 5.6, 0), this.mats.head = new THREE.MeshStandardMaterial({ color: 0xf6eed8, emissive: 0xffc98a, emissiveIntensity: 0 }), posts, ([x, z], i, o) => o.setMatrixAt(i, M.makeTranslation(x, 0.1, z)));

    this.posts = posts; this.near = []; this.still = []; this.parking();
    this.solid = [...trees.filter(([x, z]) => x > -30 && x < 374 && z > -30 && z < 380).map(([x, z]) => [x, z, 0.13]), ...posts.map(([x, z]) => [x, z, 0.08]), ...sticks.map(([x, z]) => [x, z, 0.07]), ...this.poles.map(([x, z]) => [x, z, 0.04])]; // what a car can run into
    this.marker();
  }

  parking(big = false) { // the parked cars; in a big city only those nearby are drawn at all
    const T = this.town, G = this.group, M = new THREE.Matrix4(), QQ = new THREE.Quaternion(), V = new THREE.Vector3(), C = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();
    const inst = (geo, m, list, put, shadow = true) => { const o = new THREE.InstancedMesh(geo, m, big ? Math.min(list.length, 260) : list.length); if (!big) list.forEach((q, i) => put(q, i, o)); else { o.count = 0; o.frustumCulled = false; } o.castShadow = shadow; G.add(o); return o; };
    this.mats.carLamps = KINDS.flatMap((k) => [bodyOf(k).paint.tail, bodyOf(k).paint.nose]).concat(busLamps()); const off = (m) => Object.assign(m.clone(), { emissiveIntensity: 0 }); // nobody is in a parked car
    const at = (q, i, o) => { o.setMatrixAt(i, M.compose(V.set(q.x, 0, q.z), QQ.setFromAxisAngle(UP, q.psi), C.set(1, 1, 1))); };
    const col = (q, i, o) => { at(q, i, o); o.setColorAt(i, tint.setHex(q.color)); }, all = this.parked = T.parked.map((q, i) => { const n = i * 5 + q.tint, kind = styleOf(n); return { ...q, src: q, i, kind, color: tintOf(n, kind) }; });
    const still = this.still, near = this.near, keep = (o, P, put) => { if (big) near.push({ P, r: 170, list: [[o, put]] }); else still.push({ o, P, put }); return o; }; this.woken = new Map();
    // Full models close to you, simpler ones further away; lamps and plates a little further than the small parts.
    const FAR = big ? 170 : 600, see = (P, r, r0, parts) => near.push({ P, r, r0, list: parts.map(([g, m, put, shadow = false]) => { const o = inst(g, m, P, put, shadow); o.frustumCulled = false; return [o, put]; }) });
    for (const k of KINDS) {
      const P = all.filter((q) => q.kind === k), B = bodyOf(k), body = paint(0xffffff, B.tex), plain = L.gloss(new THREE.MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 1 })); if (!P.length) continue;
      see(P, NEAR, 0, [[B.body, body, col, true], [B.mirrors, plain, col, true], ...(B.spoiler ? [[B.spoiler, plain, col, true]] : []), [B.handles, plain, col], [B.black, trimM(), at], [B.wells, wellM(), at], [B.plates, L.plateM(), at]]);
      see(P, FAR, NEAR, [[B.far, body, col, true]]); see(P, 95, 0, [[B.tail, off(B.paint.tail), at], [B.nose, off(B.paint.nose), at]]);
    }
    const flat = (q, i, o) => o.setMatrixAt(i, M.compose(V.set(q.x, 0.016, q.z), QQ.setFromAxisAngle(UP, q.psi), C.set(1, 1, 1))); keep(inst(shadeG, shadeM(), all, flat, false), all, flat);
    for (const k of KINDS) { const W = wheelOf(k), ws = all.filter((q) => q.kind === k).flatMap((q) => wheelsOf(k).map(([x, z]) => { const s = Math.sin(q.psi), c = Math.cos(q.psi); const a = [q.x + c * x + s * z, q.z - s * x + c * z, q.psi]; a.src = q.src; a.x = a[0]; a.z = a[1]; return a; }));
    const roll = ([x, z, a], i, o) => o.setMatrixAt(i, M.compose(V.set(x, L.wheelSize(k), z), QQ.setFromAxisAngle(UP, a), C.set(1, 1, 1))); if (ws.length) { see(ws, NEAR, 0, [[W.g, W.m, roll]]); see(ws, FAR, NEAR, [[W.far, W.m, roll]]); } }
  }

  marker() {
    const G = this.group;
    const pin = this.pin = new THREE.Group(), glow = (o) => new THREE.MeshBasicMaterial({ color: 0x2f8dff, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false }); pin.add(new THREE.Mesh(new THREE.RingGeometry(1.9, 2.4, 40).rotateX(-Math.PI / 2).translate(0, 0.06, 0), glow(0.85)), new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 5, 40, 1, true).translate(0, 2.5, 0), glow(0.16))); pin.visible = false; G.add(pin); // where the satnav is going
  }

  movers() {
    this.cars = []; this.crowd = new Crowd(this.group); this.surprises = new Surprises(this.group); this.surprises.tint = (car) => this.parked.find((q) => q.src === car)?.color;
  }

  // A parked car that gets hit stops being part of the scenery and becomes a model of its own.
  wake(src) {
    let g = this.woken.get(src); if (g) return g; const q = this.parked.find((p) => p.src === src); g = makeHatch(q.color, false, q.kind, L.plateOf(q.x, q.z)); g.traverse((o) => { if (o.material && (o.material === bodyOf(q.kind).paint.tail || o.material === bodyOf(q.kind).paint.nose)) o.material = Object.assign(o.material.clone(), { emissiveIntensity: 0 }); });
    this.group.add(g); this.woken.set(src, g); this.nearT = 0; const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { o, P } of this.still) { P.forEach((p, i) => { if (p.src === src) o.setMatrixAt(i, zero); }); o.instanceMatrix.needsUpdate = true; } return g;
  }
  settle() { // undo every crash
    for (const [src, g] of this.woken) { repair(g.userData.shell); this.group.remove(g); for (const { o, P, put } of this.still) { P.forEach((p, i) => { if (p.src === src) put(p, i, o); }); o.instanceMatrix.needsUpdate = true; } } this.woken.clear(); this.nearT = 0;
    for (const g of this.cars) repair(g.userData.shell); for (const g of this.vans?.values() || []) repair(g.userData.shell); this.outSrc = null;
  }
  // Dent whichever car this is. (nx, nz) points out of the metal.
  damage(who, e, nx, nz) {
    const g = who.src ? this.wake(who.src) : who.van ? this.vans?.get(who) : who.path ? this.cars[this.traffic.cars.indexOf(who)] : this.wake(who); if (!g) return; const dx = e.x - who.x, dz = e.z - who.z, s = Math.sin(who.psi), c = Math.cos(who.psi);
    dent(g.userData.shell, dx * c - dz * s, dx * s + dz * c, -(nx * c - nz * s), -(nx * s + nz * c), Math.min(0.26, (e.v - 1.2) * 0.03));
  }

  // Vans in the lane, and the parked car that is pulling out.
  extras(blink, dt) {
    const H = this.traffic.hz, V = this.vans ??= new Map(), o = H.out;
    for (const [q, g] of V) if (!H.vans.includes(q)) { this.group.remove(g); V.delete(q); }
    for (const q of H.vans) { let g = V.get(q); if (!g) { g = courier(makeHatch(0xf0f0ec, false, 'van', V.size * 5 + 3 & 31)); this.group.add(g); V.set(q, g); } g.position.set(q.x, 0, q.z); g.rotation.y = q.psi; lights(g, { left: blink, right: blink }); }
    const D = H.now?.type === 'door' && !H.now.car.body ? H.now.car : null; if (this.doorCar && this.doorCar !== D) { if (!this.doorCar.body && this.doorCar !== o?.src) { lights(this.wake(this.doorCar), {}); this.rest(this.doorCar); } this.doorCar = null; } if (D) { this.doorCar = D; lights(this.wake(D), { brake: H.now.step === -1 }); }
    if (this.outSrc && this.outSrc !== o?.src) { this.rest(this.outSrc); this.outSrc = null; }
    if (o) { this.outSrc = o.src; const g = this.wake(o.src); lights(g, { brake: o.going && (o.a < -0.6 || o.v < 0.1), left: (o.ind < 0 || o.hazard) && blink, right: (o.ind > 0 || o.hazard) && blink }); for (const w of g.userData.wheels) w.rotation.x += o.v * dt / 0.31; }
  }
  rest(src) { // back among the scenery
    const g = this.woken.get(src); if (!g || src.body) return; repair(g.userData.shell); this.group.remove(g); this.woken.delete(src); this.nearT = 0;
    for (const { o, P, put } of this.still) { P.forEach((p, i) => { if (p.src === src) put(p, i, o); }); o.instanceMatrix.needsUpdate = true; }
  }

  update(dt) {
    this.extras(this.traffic.time % 0.75 < 0.4, dt); for (const [q, g] of this.woken) { g.position.set(q.x, 0, q.z); g.rotation.y = q.psi; }
    const T = this.town, TR = this.traffic, blink = TR.time % 0.75 < 0.4;
    if ((this.nearT = (this.nearT ?? 0) - dt) <= 0 && TR.player) {
      this.nearT = 0.4; const c = TR.player;
      for (const { P, list, r = 95, r0 = 0, live } of this.near) { const N = list[0][0].userData; if (!N.some || Math.hypot(N.x - c.x, N.z - c.z) > 60) { N.x = c.x; N.z = c.z; N.some = P.filter((q) => Math.abs(q.x - c.x) < r + 62 && Math.abs(q.z - c.z) < r + 62); } const dist = (q) => Math.hypot(q.x - c.x, q.z - c.z); let Q_ = N.some.filter((q) => Math.abs(q.x - c.x) < r && Math.abs(q.z - c.z) < r && !this.woken.has(q.src) && dist(q) < r && dist(q) >= r0); const cap = list[0][0].instanceMatrix.count; if (Q_.length > cap) Q_ = Q_.map((q) => [dist(q), q]).sort((a, b) => a[0] - b[0]).slice(0, cap).map((q) => q[1]); const look = live ? live(Q_) : ''; if (N.last && N.last.length === Q_.length && N.look === look && Q_.every((q, i) => q === N.last[i])) continue; N.last = Q_; N.look = look; /* live: things that change while you stand still, like traffic lights */ for (const [o, put] of list) { Q_.forEach((q, i) => put(q, i, o)); o.count = Q_.length; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; } }
    }
    for (const id in this.lamps) for (const a of [0, 1]) { const s = T.signal(T.nodes[id], a, TR.time), m = this.lamps[id][a]; m[0].emissiveIntensity = s === 'r' ? 2.4 : 0; m[1].emissiveIntensity = s === 'a' ? 2.2 : 0; m[2].emissiveIntensity = s === 'g' ? 1.8 : 0; }
    TR.cars.forEach((c, i) => {
      c.fuel = c.bus || c.lorry ? 1 : i % 7 === 4 ? 0 : FUEL[styleOf(i)]; // which engine js/audio.js plays: 0 petrol, 1 diesel, none for electric
      if (this.cars[i] && (!!this.cars[i].userData.bus !== !!c.bus || !!this.cars[i].userData.lorry !== !!c.lorry)) { this.group.remove(this.cars[i]); this.cars[i] = null; }
      const g = this.cars[i] ??= (() => { if (c.bus) { const b = makeBus(); this.group.add(b); return b; } if (c.lorry) { const b = makeLorry(i); this.group.add(b); return b; } const kind = i % 7 === 4 ? 'saloon' : styleOf(i), h = makeHatch(i % 7 === 4 ? 0xefefec : tintOf(i, kind), false, kind, i * 9 % L.PLATES); if (i % 7 === 4) taxi(h); this.group.add(h); return h; })(), u = g.userData;
      g.position.set(c.x, 0, c.z); g.rotation.y = c.psi; lights(g, { brake: c.a < -0.6 || c.v < 0.1, left: (c.ind < 0 || c.hazard) && blink, right: (c.ind > 0 || c.hazard) && blink }); if (c.repaired) { c.repaired = false; repair(u.shell); } detail(g, !!TR.player && Math.hypot(c.x - TR.player.x, c.z - TR.player.z) > NEAR + (u.far ? 0 : 4)); for (const w of u.wheels) w.rotation.x += c.v * dt / (c.bus || c.lorry ? 0.49 : 0.31); u.pitch = (u.pitch || 0) + (-c.a * (c.bus || c.lorry ? 0.002 : 0.006) - (u.pitch || 0)) * Math.min(1, dt * 6); u.shell.rotation.x = u.pitch; const turn = Math.sin(c.psi - (u.psi ?? c.psi)) / Math.max(dt, 1e-3); u.psi = c.psi; if (dt > 0 && !c.bus && !c.lorry) u.shell.rotation.z += (Math.max(-0.045, Math.min(0.045, c.v * turn * 0.009)) - u.shell.rotation.z) * Math.min(1, dt * 5); // leans a little in bends
    });
    this.cars.forEach((g, i) => { g.visible = i < TR.cars.length; });
    this.crowd.update(TR.peds, dt, this.kerbH); this.surprises.update(TR.hz, dt, this.kerbH);
  }
}
