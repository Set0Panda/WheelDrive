// Draws the motorway in js/motorway.js: 500 m at a time around the player, with everything
// beside it. Each piece has its own origin, because the whole road is 60 km long and
// graphics cards count in short numbers.
import * as THREE from '../vendor/three.module.js';
import * as L from './looks.js';
import { AUX, RAMP } from './motorway.js';
import { Flat } from './cityview.js';
import { Quads, SIGN, TownView, WALLS, tex } from './townview.js';

const SIZE = 500, AHEAD = 1500, BEHIND = 800, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), C = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), BLUE = '#0b4ea2';
const mix = (i, j = 0) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }; // the same place always looks the same

export class MotorwayView extends TownView {
  constructor(town, traffic, base) { super(town, traffic, base); this.kerbH = 0; }

  ground() {
    const B = this.base.mats, G = this.group; Object.assign(this.mats, { flat: B.flat, shop: B.shop, head: B.head, carLamps: B.carLamps, asphalt: L.asphalt(), paving: L.paving() });
    const plane = new THREE.PlaneGeometry(7200, 7200).rotateX(-Math.PI / 2), uv = plane.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1800, uv.getY(i) * 1800);
    this.lawn = L.lawn(); this.land = new THREE.Mesh(plane, this.lawn); this.land.renderOrder = -30; this.land.receiveShadow = true; this.land.frustumCulled = false; G.add(this.land); // the only layer that writes depth
    const crumbs = L.texture(L.canvas(256, 256, (g) => { g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 256, 256); L.speckle(g, 256, 256, 9000, 0.4, 3, '90,86,78', '255,255,250'); })), earth = (color, lo = 0.78) => L.grime(new THREE.MeshStandardMaterial({ color, roughness: 1, map: crumbs }), { scale: 0.12, lo, hi: 1.1 });
    this.soil = { verge: earth(0xa8997a), grove: earth(0xa8784f), wheat: earth(0xc2aa67), ploughed: earth(0x86654a), green: earth(0x71854a), pond: new THREE.MeshStandardMaterial({ color: 0x4c6a70, roughness: 0.12 }), yard: earth(0xaaa79f) };
    this.metal = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.65, side: THREE.DoubleSide }); this.stone = L.grime(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { scale: 0.5, lo: 0.72, hi: 1.06 }); this.leaf = L.grime(new THREE.MeshStandardMaterial({ roughness: 1 }), { scale: 1.2, lo: 0.55, hi: 1.2 });
    this.pieces = new Map(); this.orange = []; this.pines = []; this.oleander = []; this.posts = []; this.solid = [];
    // Hills inland, on the horizon, which move along with you.
    const P = [], I = [], n = 90; for (let i = 0; i <= n; i++) { const a = -2.7 + i / n * 3.5, x = Math.sin(a) * -2700, z = Math.cos(a) * 2700, edge = Math.min(1, i / 14, (n - i) / 14), h = 20 + edge * (70 + 95 * Math.abs(Math.sin(i * 0.21 + 1)) + 60 * Math.abs(Math.sin(i * 0.083)) + 22 * mix(i)); P.push(x, -30, z, x, h, z); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); this.hills = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide, depthWrite: false, depthTest: false })); this.hills.renderOrder = -31; this.hills.frustumCulled = false; G.add(this.hills);
  }
  wear() {}
  marks() { this.mats.marks = L.grime(new THREE.MeshStandardMaterial({ color: 0xeeece4, roughness: 0.75 }), { scale: 1.4, lo: 0.7, hi: 1.02 }); }
  houses() {}

  furniture() {
    const G = this.group, T = this.town; this.near = []; this.still = []; this.parking(true); this.marker(); this.juts = []; this.crowns = [];
    for (const e of T.edges) for (const q of e.slips) for (let i = 0; i < 6; i++) { const s = q.kind === 'x' ? q.s + 20 + i * 48 : q.s + 60 - i * 52, r = T.ramp(e, s), p = T.point(e, 1, s, (r?.lat ?? AUX) + (r ? 4.6 : 4.3)); this.posts.push([p.x, p.z, 1, p.psi, e.i, s]); } // the junctions are lit at night
    const put = (q, i, o) => o.setMatrixAt(i, M.compose(V.set(q.x, 0, q.z), Q.setFromAxisAngle(UP, q.a), C.setScalar(q.w))), some = (list, r, cap, parts, shadow) => this.near.push({ P: list, r, list: parts.map(([g, m, p = put]) => { const o = new THREE.InstancedMesh(g, m, cap); o.castShadow = shadow; o.receiveShadow = true; o.frustumCulled = false; o.count = 0; G.add(o); return [o, p]; }) });
    const lump = (r, h, detail, bump) => { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const k = 1 + bump * (mix(Math.round(V.x * 50), Math.round(V.y * 50 + V.z * 90)) - 0.5); p.setXYZ(i, V.x * r * k, h + V.y * h * 0.96 * k, V.z * r * k); } g.computeVertexNormals(); return g; };
    const leafy = (base, dots) => L.texture(L.canvas(256, 256, (g) => { g.fillStyle = base; g.fillRect(0, 0, 256, 256); L.speckle(g, 256, 256, 9000, 0.5, 5, '10,24,8', '120,150,70'); for (const [c, n, r] of dots) for (let i = 0; i < n; i++) { g.fillStyle = c; g.beginPath(); g.arc(mix(i, r) * 256, mix(i, r + 9) * 256, r, 0, 7); g.fill(); } }));
    const tint = new THREE.Color(), shaded = (q, i, o) => { put(q, i, o); o.setColorAt(i, tint.setScalar(0.72 + (q.x * 7.3 % 1 + 1) % 1 * 0.4)); };
    some(this.orange, 300, 1900, [[lump(1.75, 1.35, 2, 0.34), new THREE.MeshStandardMaterial({ map: leafy('#35521f', [['#ef8a1c', 46, 4]]), roughness: 0.95 }), shaded]], true);
    some(this.oleander, 330, 420, [[lump(1.0, 0.75, 1, 0.4), new THREE.MeshStandardMaterial({ map: leafy('#48642c', [['#e58ab0', 60, 5], ['#f6eef0', 30, 5]]), roughness: 0.95 }), shaded]], false);
    const pine = L.tree('pine'); some(this.pines, 420, 520, [[pine.trunk, pine.bark], [pine.crown, pine.leaf, shaded]], true); this.pine = pine;
    this.boards = []; for (const v of [60, 80, 90, 100, 120]) { const map = tex(256, 256, (g) => { g.textAlign = 'center'; SIGN[v](g); }); this.boards[v] = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.18, side: THREE.DoubleSide }); this.mats.signs.push(this.boards[v]); }
    this.grey = new THREE.MeshStandardMaterial({ color: 0x8b9195, roughness: 0.6, metalness: 0.3 });
  }

  // One piece of one road: from s0 to s0 + SIZE.
  build(e, k) {
    const T = this.town, s0 = Math.max(0, k * SIZE), s1 = Math.min(e.len - 1, s0 + SIZE), g = new THREE.Group(), own = [], mid = T.point(e, 1, (s0 + s1) / 2, 0), O = [Math.round(mid.x / 16) * 16, Math.round(mid.z / 16) * 16]; g.position.set(O[0], 0, O[1]);
    const at = (s, lat) => { const p = T.point(e, 1, s, lat); return [p.x - O[0], p.z - O[1]]; }, flat = (tile) => new Flat(tile), metal = new Quads(), stone = new Quads(), hedge = new Quads(), marks = flat(1), road = flat(3.2), verge = flat(1.7), step = 10;
    const strip = (F, a, b, l, r, d = step) => { let p = null; const n = Math.max(1, Math.ceil((b - a) / d - 1e-6)); for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n, x = F.v(...at(s, l(s))), y = F.v(...at(s, r(s))); if (p) { F.tri(p[0], p[1], y); F.tri(p[0], y, x); } p = [x, y]; } }, line = (a, b, f, hw = 0.075) => strip(marks, a, b, (s) => f(s) - hw, (s) => f(s) + hw);
    const dash = (f, on, gap, hw, when) => { for (let s = Math.ceil(s0 / (on + gap)) * (on + gap); s < s1; s += on + gap) if (when(s) && when(s + on)) line(s, s + on, f, hw); };
    // ---- the ground, in layers
    const land = {}; for (let s = Math.ceil(s0 / 50) * 50; s < s1; s += 50) for (const [j, a, b] of [[0, 14, 78], [1, 78, 230]]) this.field(e, s, j, a, b, { at, O, strip, land, stone, hedge, flat });
    strip(verge, s0, s1, (s) => T.inner(e, s) - Math.max(2, this.half(e, s)), (s) => T.outer(e, s) + 3.5); strip(road, s0, s1, (s) => T.inner(e, s), (s) => T.outer(e, s), 5);
    for (const q of e.slips) { // the slip roads, and the road they lead to
      const f = q.kind === 'x' ? 1 : -1, a = Math.max(s0, f > 0 ? q.s : q.s - RAMP), b = Math.min(s1, f > 0 ? q.s + RAMP : q.s); if (b - a < 0.5) continue; const c = (s) => AUX + 30 * ((s - q.s) / 260) ** 2; strip(verge, a, b, (s) => c(s) - 5.5, (s) => c(s) + 6); strip(road, a, b, (s) => c(s) - 3.3, (s) => c(s) + 3.3, 5); line(a, b, (s) => c(s) + 2.1); line(a, b, (s) => Math.max(c(s) - 2.1, 3.6), 0.09);
      const end = q.s + f * RAMP; if (end >= s0 && end < s1) { const [x, z] = at(end, c(end)), psi = T.along(e, end)[2] - Math.PI / 2, n = [Math.sin(psi), Math.cos(psi)]; road.rect(x + n[0] * 45, z + n[1] * 45, psi, 50, 4); marks.rect(x + n[0] * 48, z + n[1] * 48, psi, 44, 0.06); }
      // the painted wedge where the two roads part
      for (let d = 8; d < 74; d += 4) { const s = q.s + f * d; if (s < a || s > b) continue; const l = 3.75, r = c(s) - 2.2, w = r - l; if (w < 0.4) continue; const [x, z] = at(s, (l + r) / 2); marks.rect(x, z, T.along(e, s)[2] + Math.PI / 2 - f * 0.75, w / 2 / Math.cos(0.75), 0.2); }
    }
    // ---- markings
    line(s0, s1, (s) => T.left(e, s)); dash(() => 0, 5, 12, 0.06, () => true); for (const j of [2, 3]) dash(() => 3.6 - 3.6 * j, 5, 12, 0.06, (s) => T.wide(e, s) > j + 0.75);
    for (let s = s0; s < s1; s += step) { const b = Math.min(s1, s + step), m = (s + b) / 2, a = T.aux(e, m), r = T.ramp(e, m); if (r && r.u < 90) continue; if (a > 0) { line(s, b, (v) => 3.6 + 3.6 * T.aux(e, v)); } else line(s, b, () => 3.6); }
    dash(() => 3.6, 5, 5, 0.11, (s) => T.aux(e, s) > 0.05);
    // ---- barriers: rails with posts, or a concrete wall where the two roads are close together
    const rail = (kind) => { let was = null; for (let s = s0; s <= s1 + 0.01; s += 4) { const l = T.rails(e, Math.min(s, s1)).find((r) => r[0] === kind)?.[1]; if (l == null) { was = null; continue; } const wall = kind === 'mid' && this.half(e, s) < 1.7, f = kind === 'mid' || kind === 'gore' ? 1 : -1, p = at(Math.min(s, s1), l), n = at(Math.min(s, s1), l + f * 0.06), o = at(Math.min(s, s1), l - f * 0.28);
      if (was && was.wall === wall) { const a = was; if (wall) { for (const [y0, y1, A, B] of [[0, 0.32, 0.12, 0], [0.32, 0.95, 0, -0.12]]) { const q = (s_, d) => at(s_, l + d); stone.face([[...ins(q(a.s, A), y0)], [...ins(q(s, A), y0)], [...ins(q(s, B), y1)], [...ins(q(a.s, B), y1)]], 0xc2beb4); } stone.face([ins(at(a.s, l - 0.12), 0.95), ins(at(s, l - 0.12), 0.95), ins(at(s, l - 0.3), 0.95), ins(at(a.s, l - 0.3), 0.95)], 0xcac6bc); }
        else for (const [y0, y1, A, B] of [[0.44, 0.52, 'p', 'n'], [0.52, 0.6, 'n', 'p'], [0.6, 0.68, 'p', 'n'], [0.68, 0.76, 'n', 'p']]) metal.face([ins(a[A], y0), ins({ p, n }[A], y0), ins({ p, n }[B], y1), ins(a[B], y1)], 0xc3c8cb); }
      if (!wall) post(o, 0.72, 0.05); was = { p, n, s: Math.min(s, s1), wall }; } };
    const ins = ([x, z], y) => [x, y, z], post = ([x, z], h, r, col = 0x9aa0a4, Q_ = metal) => Q_.box(x - r, x + r, 0, h, z - r, z + r, col); for (const k_ of ['mid', 'main', 'ramp', 'gore']) rail(k_);
    // ---- plants in the middle, where there is room
    const plants = { orange: [], pines: [], oleander: [] }; for (let s = s0; s < s1; s += 3.4) { const h = this.half(e, s); if (h > 2.6 && mix(Math.round(s), e.i) > 0.12) { const p = T.point(e, 1, s, T.inner(e, s) - h - 0.35 + 1.3); plants.oleander.push({ x: p.x, z: p.z, a: s, w: 0.75 + mix(s | 0) * 0.5 }); } }
    for (let s = Math.ceil(s0 / 50) * 50; s < s1; s += 50) for (const [j, a, b] of [[0, 20, 76], [1, 84, 190]]) this.plant(e, s, j, a, b, plants);
    this.signsFor(e, s0, s1, g, own, metal, at);
    if (e.i === 0) for (const b of e.bridges) if (b[0] >= s0 && b[0] < s1) this.bridge(e, b, stone, metal, O);
    // ---- junction lamps
    for (const p of this.posts) if (p[4] === e.i && p[5] >= s0 && p[5] < s1) { const x = p[0] - O[0], z = p[1] - O[1]; metal.box(x - 0.07, x + 0.07, 0, 9, z - 0.07, z + 0.07, 0x7d8387); const h = new THREE.Mesh(this.lampG ??= new THREE.BoxGeometry(0.9, 0.12, 0.35), this.mats.head); h.position.set(x + Math.cos(p[3]) * 0.6, 9, z - Math.sin(p[3]) * 0.6); h.rotation.y = p[3]; g.add(h); }
    for (const id in land) land[id].mesh(this.soil[id], -28, g); verge.mesh(this.soil.verge, -27, g); road.mesh(this.mats.asphalt, -24, g); marks.mesh(this.mats.marks, -23, g);
    for (const [q, m] of [[metal, this.metal], [stone, this.stone], [hedge, this.leaf]]) if (q.i.length) { const o = q.mesh(m); o.castShadow = true; g.add(o); }
    g.traverse((o) => { if (o.isMesh && o.geometry !== this.lampG) own.push(o.geometry); }); this.group.add(g); return { g, own, plants };
  }
  half(e, s) { // half of the ground between the two roads, from the asphalt to the middle
    const T = this.town, o = T.edges[1 - e.i], k = Math.min(e.gap.length - 1, s / 50), i = Math.floor(k), gap = (e.gap[i] + ((e.gap[i + 1] ?? e.gap[i]) - e.gap[i]) * (k - i)) / 10; return (gap - -T.inner(e, s) - -T.inner(o, Math.max(0, Math.min(o.len, o.len - s)))) / 2;
  }
  letter(e, s, j) { return e.land[Math.max(0, Math.min(e.land.length - 2, Math.floor((s - e.from) / 50) * 2)) + j]; }
  slip(e, s, a) { const T = this.town; for (const d of [-20, 0, 25, 50, 70]) { const r = T.ramp(e, s + d); if (r) return r.lat + 9 > a; } return false; }

  // What grows or stands beside the road, from the land use on the map.
  field(e, s, j, a, b, { at, strip, land, stone, hedge, flat }) {
    const T = this.town, k = this.letter(e, s, j), n = Math.floor(s / 150), h = mix(n, e.i * 5 + j), s1 = Math.min(e.len - 1, s + 50), id = k === 'o' ? 'grove' : k === 'w' ? 'pond' : k === 'i' || k === 'r' ? 'yard' : k === 'f' ? ['wheat', 'ploughed', 'green', 'green'][Math.floor(h * 4)] : null; if (id) strip(land[id] ??= flat(id === 'pond' ? 1 : 1.7), s, s1, () => a, () => b, 25);
    const block = (l0, w, d, y, col, roof) => { const m = s + 25, P = [[m - d / 2, l0], [m + d / 2, l0], [m + d / 2, l0 + w], [m - d / 2, l0 + w]].map(([u, l]) => at(u, l)); for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4]; stone.face([[p[0], 0, p[1]], [p[0], y, p[1]], [q[0], y, q[1]], [q[0], 0, q[1]]].reverse(), col); if (y < 9) for (let v = 1; v * 3 < y; v++) { const t = 0.5; const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, nx = (q[1] - p[1]), nz = -(q[0] - p[0]), L_ = Math.hypot(nx, nz), ux = (q[0] - p[0]) / L_ * 0.6, uz = (q[1] - p[1]) / L_ * 0.6, ox = nx / L_ * 0.03, oz = nz / L_ * 0.03; for (const f of [1, -1]) stone.face([[x - ux + f * ox, v * 3 - 1.9, z - uz + f * oz], [x + ux + f * ox, v * 3 - 1.9, z + uz + f * oz], [x + ux + f * ox, v * 3 - 0.6, z + uz + f * oz], [x - ux + f * ox, v * 3 - 0.6, z - uz + f * oz]], 0x39434a); } } stone.face(P.map(([x, z]) => [x, y, z]).reverse(), roof); };
    if (this.slip(e, s, a) || this.under(e, s)) return; const r = mix(Math.floor(s / 50), e.i * 7 + j + 3);
    if (k === 'o' && j === 1) { const f = (u, l, y) => { const [x, z] = at(u, l); return [x, y, z]; }; hedge.face([f(s, a + 8, 0), f(s1, a + 8, 0), f(s1, a + 9, 2.3), f(s, a + 9, 2.3)], 0x3d5a25); hedge.face([f(s, a + 9, 2.3), f(s1, a + 9, 2.3), f(s1, b, 2.5), f(s, b, 2.5)], 0x45632b); } // far rows read as one surface
    if (k === 'i' && (j ? r < 0.8 : r < 0.5)) block(a + 10 + r * 12, 28 + r * 14, 40, 8 + r * 5, [0xd9dbd8, 0xbfc8cd, 0xe5dfd0, 0x9fb0b8][Math.floor(r * 37) % 4], 0x9c9e9b);
    if (k === 'r') block(a + 12 + r * 14, 11 + r * 5, 13 + r * 16, 6.4 + Math.floor(r * 3) * 3, WALLS[Math.floor(r * 91) % WALLS.length], 0xb5654a);
    if (k === 'f' && r > 0.93) block(a + 14 + r * 10, 9, 14, 4.2, 0xf3ead8, 0xb5654a); // a farmhouse now and then
  }
  under(e, s) { const f = e.i === 0 ? s : this.town.edges[0].len - s; return this.town.edges[0].bridges.some((b) => Math.abs(b[0] - f) < 75); }
  plant(e, s, j, a, b, P) {
    const T = this.town, k = this.letter(e, s, j); if (this.slip(e, s, a) || this.under(e, s + 25)) return; const add = (list, u, l, w) => { const p = T.point(e, 1, Math.min(e.len - 1, u), l); list.push({ x: p.x, z: p.z, a: mix(u | 0, l | 0) * 6.28, w }); };
    if (k === 'o' && j === 0) for (let l = a; l < b; l += 5.6) for (let u = 0; u < 50; u += 5) add(P.orange, s + u, l, 0.85 + mix(s + u, l | 0) * 0.35);
    const n = { s: j ? 7 : 9, f: j ? 1.4 : 0.7, r: 2, i: 1, w: 1, g: 3 }[k] || 0; for (let i = 0; i < n; i++) if (n >= 1 || mix(s, 41 + i) < n) add(P.pines, s + mix(s + i, 3) * 50, a + 2 + mix(s + i, 4) * (b - a - 4), 0.6 + mix(s + i, 5) * 0.75);
  }

  // A road over the motorway, with a bank of earth at both ends.
  bridge(e, [s, ang, width], stone, metal, O) {
    const T = this.town, o = T.edges[1], [x, z, psi] = T.along(e, s), q = T.locate(o, x, z), gap = q ? Math.abs(q.lat) : 14, a = psi + ang, d = [Math.sin(a), Math.cos(a)], n = [Math.cos(a), -Math.sin(a)], k = Math.abs(Math.sin(ang)), r0 = T.ramp(e, s), r1 = q && T.ramp(o, q.s);
    const cx = x + Math.cos(psi) * gap / 2 - O[0], cz = z - Math.sin(psi) * gap / 2 - O[1], right = -d[0] * Math.cos(psi) + d[1] * Math.sin(psi) > 0 ? 1 : -1, need = (r) => (gap / 2 + 9.5 + (r ? Math.max(0, r.lat) : 0)) / k + width * 0.6, H = 5.9, hw = width / 2;
    const at = (l, w, y) => [cx + d[0] * l + n[0] * w, y, cz + d[1] * l + n[1] * w], A = -need(right > 0 ? r1 : r0), B = need(right > 0 ? r0 : r1), quad = (F, p, c) => F.face(p, c), slab = (l0, l1, w0, w1, y0, y1, c) => { const P = (l, w, y) => at(l, w, y); quad(stone, [P(l0, w0, y0), P(l1, w0, y0), P(l1, w0, y1), P(l0, w0, y1)], c); quad(stone, [P(l1, w1, y0), P(l0, w1, y0), P(l0, w1, y1), P(l1, w1, y1)], c); quad(stone, [P(l0, w0, y1), P(l1, w0, y1), P(l1, w1, y1), P(l0, w1, y1)], c); quad(stone, [P(l0, w1, y0), P(l1, w1, y0), P(l1, w0, y0), P(l0, w0, y0)], c); quad(stone, [P(l0, w1, y0), P(l0, w0, y0), P(l0, w0, y1), P(l0, w1, y1)], c); quad(stone, [P(l1, w0, y0), P(l1, w1, y0), P(l1, w1, y1), P(l1, w0, y1)], c); };
    slab(A, B, -hw, hw, H, H + 1.05, 0xc6c1b6); for (const f of [1, -1]) slab(A, B, f * hw - 0.15, f * hw + 0.15, H + 1.05, H + 1.75, 0xb9b4a8);
    for (const w of [-hw * 0.55, hw * 0.55]) slab(-0.45, 0.45, w - 0.45, w + 0.45, 0, H, 0xbab5a9); // a pier in the middle
    for (const [l, f] of [[A, -1], [B, 1]]) { const top = H + 1, run = 46, foot = 9, C1 = 0x9a9468; const p = (u, w, y) => at(l + f * u, w, y), F = (q) => stone.face(f > 0 ? q : q.reverse(), C1); F([p(0, -hw - 0.6, top), p(0, hw + 0.6, top), p(run, hw + 0.6, 0), p(run, -hw - 0.6, 0)].reverse()); for (const g of [1, -1]) { const t = [p(0, g * (hw + 0.6), top), p(run, g * (hw + 0.6), 0), p(-1, g * (hw + foot), 0)]; F(g > 0 ? t : t.reverse()); } F([p(0, -hw - 0.6, top), p(0, hw + 0.6, top), p(-1, hw + foot, 0), p(-1, -hw - foot, 0)]); F([p(0, -hw - 0.6, top), p(0, hw + 0.6, top), p(-3, hw, 0), p(-3, -hw, 0)]); }
  }

  // Blue boards with the real exits, distances, and the speed limits.
  signsFor(e, s0, s1, g, own, metal, at) {
    const T = this.town, inside = (s) => s >= s0 && s < s1, up = [];
    /* the nearest place outwards with every leg clear of the asphalt, slip roads and the other carriageway included */
    const room = (s, lat, half, side = 1) => { for (let k = 0; k < 14; k += 0.5) { const l = lat + side * k, ok = [-half, 0, half].every((d) => { const p = T.point(e, 1, s, l + d); return !T.isRoad(p.x, p.z, 0.9); }); if (ok && !up.some((q) => Math.abs(q[0] - s) < 9 && Math.abs(q[1] - l) < q[2] + half + 0.3)) return l; if (side < 0 && k > 1.5) return null; } return null; }, stood = this.stood ??= [];
    const board = (s, lat, w, h, y, draw) => {
      lat = room(s, lat, w * 0.4); if (lat === null) return; up.push([s, lat, w / 2]); for (const d of [-0.32, 0.32]) { const p = T.point(e, 1, s, lat + w * d); stood.push([p.x, p.z, 'board']); }
      const [x, z] = at(s, lat), psi = T.along(e, s)[2], t = L.texture(L.canvas(1024, Math.round(1024 * h / w), (c) => { const W = 1024, H = Math.round(1024 * h / w); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(0, 0, W, H, 34); c.fill(); c.fillStyle = BLUE; c.beginPath(); c.roundRect(12, 12, W - 24, H - 24, 26); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; draw(c, W, H); }), { repeat: false }), m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: this.shine ?? 0.18, transparent: true, alphaTest: 0.4 });
      const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), back = new THREE.Mesh(o.geometry, this.grey); o.position.set(x, y + h / 2, z); o.rotation.y = psi + Math.PI; back.position.set(x + Math.sin(psi) * 0.05, y + h / 2, z + Math.cos(psi) * 0.05); back.rotation.y = psi; g.add(o, back); own.push(t, m); (this.lit ??= new Set()).add(m); own.push({ dispose: () => this.lit.delete(m) });
      for (const k of [-0.32, 0.32]) { const px = x - Math.cos(psi) * w * k + Math.sin(psi) * 0.12, pz = z + Math.sin(psi) * w * k + Math.cos(psi) * 0.12; metal.box(px - 0.08, px + 0.08, 0, y + h * 0.95, pz - 0.08, pz + 0.08, 0x8b9195); }
    }, F = (c, px, t, x, y, w) => { c.font = `bold ${px}px Bahnschrift, sans-serif`; c.fillText(t, x, y, w); }, rows = (q) => (q.name === 'Área de servicio' ? ['Área de', 'servicio'] : q.name.split(', '));
    for (const q of e.slips) if (q.kind === 'x') {
      const l = rows(q), h = 2.2 + l.length * 0.75, head = (c, W) => { if (q.ref) { c.fillStyle = '#fff'; c.beginPath(); c.roundRect(40, 36, 300, 112, 16); c.fill(); c.fillStyle = BLUE; F(c, 62, `Salida`, 124, 95, 144); F(c, 84, q.ref, 270, 95, 116); c.fillStyle = '#fff'; } };
      for (const d of [1000, 500]) if (inside(q.s - d)) { const s = q.s - d; board(s, T.outer(e, s) + 4.6, 5.2, h, 2.1, (c, W, H) => { head(c, W); F(c, 88, `${d} m`, 770, 95, 420); l.forEach((t, i) => F(c, 116, t, W / 2, 250 + i * 146, 900)); }); }
      if (inside(q.s - 40)) { const s = q.s - 40; board(s, T.outer(e, s) + 4.2, 5.2, h, 2.1, (c, W, H) => { head(c, W); l.forEach((t, i) => F(c, 112, t, W * 0.42, 250 + i * 146, 720)); c.strokeStyle = '#fff'; c.lineWidth = 34; c.lineCap = 'butt'; c.beginPath(); c.moveTo(850, H - 60); c.lineTo(850, H - 190); c.lineTo(945, H - 300); c.stroke(); c.beginPath(); c.moveTo(985, H - 350); c.lineTo(975, H - 240); c.lineTo(880, H - 330); c.fill(); }); }
      if (inside(q.s + 112)) board(q.s + 112, 7.9, 1.9, 1.1, 1.2, (c, W, H) => F(c, 230, q.ref ? `Salida ${q.ref}` : 'Salida', W / 2, H / 2, 900));
    } else if (inside(q.s + 700)) { // after joining: how far the next places are
      const s = q.s + 700, next = e.slips.filter((o) => o.kind === 'x' && o.ref && o.s > s + 900).slice(0, 2).map((o) => [o.name.split(', ')[0], o.s - s]), list = [...next, [e.name, e.to - s]]; if (T.aux(e, s) || list.at(-1)[1] < 1500) continue;
      board(s, T.outer(e, s) + 4.8, 5.6, 1.4 + list.length * 0.8, 2.1, (c, W, H) => { c.textAlign = 'left'; F(c, 72, e.ref[Math.floor(s / 10)], 60, 80, 300); list.forEach(([t, d], i) => { c.textAlign = 'left'; F(c, 104, t, 60, 200 + i * 140, 680); c.textAlign = 'right'; F(c, 104, `${Math.max(1, Math.round(d / 1000))}`, W - 60, 200 + i * 140, 200); }); });
    }
    const limit = (s, v, lat, y = 2.3) => { if (!inside(s) || !this.boards[v] || up.some((q) => q[2] < 1 && Math.abs(q[0] - s) < 30 && Math.abs(q[1] - lat) < 2)) return; lat = room(s, lat, 0.6, lat < 0 ? -1 : 1); if (lat === null) return; up.push([s, lat, 0.6]); { const p = T.point(e, 1, s, lat); stood.push([p.x, p.z, 'limit', v]); } const [x, z] = at(s, lat), psi = T.along(e, s)[2], o = new THREE.Mesh(this.discG ??= new THREE.PlaneGeometry(1.2, 1.2), this.boards[v]); o.position.set(x, y + 0.4, z); o.rotation.y = psi + Math.PI; g.add(o); metal.box(x + Math.sin(psi) * 0.08 - 0.04, x + Math.sin(psi) * 0.08 + 0.04, 0, y, z + Math.cos(psi) * 0.08 - 0.04, z + Math.cos(psi) * 0.08 + 0.04, 0x9aa0a4); };
    for (let i = Math.floor(s0 / 10); i < s1 / 10; i++) if (i > 0 && i < e.limit.length && (e.limit[i] !== e.limit[i - 1] || i % 500 === 250)) { limit(i * 10, e.limit[i], T.outer(e, i * 10) + 1.5); limit(i * 10, e.limit[i], T.inner(e, i * 10) - 1); }
    for (const q of e.slips) if (q.kind === 'x') { limit(q.s + 60, 60, T.ramp(e, q.s + 60).lat + 4.8); limit(q.s - 140, 80, T.outer(e, q.s - 140) + 1.4); } else { limit(q.s - 150, 80, T.ramp(e, q.s - 150).lat + 4.8); limit(q.s + 390, e.limit[Math.floor(q.s / 10) + 39], T.outer(e, q.s + 390) + 1.5); }
  }

  stream(all) { // load what is coming and drop what is behind
    const T = this.town, P = this.traffic.player; if (!P) return; const want = [];
    for (const e of T.edges) { const w = T.locate(e, P.x, P.z); if (!w) continue; const back = Math.cos(w.psi - P.psi) < 0, a = w.s - (back ? AHEAD : BEHIND), b = w.s + (back ? BEHIND : AHEAD); for (let k = Math.max(0, Math.floor(a / SIZE)); k * SIZE < Math.min(b, e.len - 2); k++) want.push([`${e.i},${k}`, e, k, Math.abs((k + 0.5) * SIZE - w.s)]); }
    if (!want.length) return; const keep = new Set(want.map((q) => q[0])); let changed = false;
    for (const [id, p] of this.pieces) if (!keep.has(id)) { this.group.remove(p.g); for (const o of new Set(p.own)) o.dispose(); this.pieces.delete(id); changed = true; }
    for (const [id, e, k] of want.sort((a, b) => a[3] - b[3])) if (!this.pieces.has(id)) { this.pieces.set(id, this.build(e, k)); changed = true; if (!all) break; }
    if (changed) for (const k of ['orange', 'pines', 'oleander']) { this[k].length = 0; for (const p of this.pieces.values()) for (const q of p.plants[k]) this[k].push(q); }
  }
  update(dt) {
    const P = this.traffic.player; if (P) {
      const far = !this.seen || Math.hypot(P.x - this.seen[0], P.z - this.seen[1]) > 300; this.streamT = (this.streamT ?? 0) - 1; if (far || this.streamT <= 0) { this.stream(far); this.streamT = 6; this.seen = [P.x, P.z]; if (far) this.nearT = 0; }
      this.land.position.set(Math.round(P.x / 16) * 16, 0, Math.round(P.z / 16) * 16); this.hills.position.set(P.x, 0, P.z); const f = this.group.parent?.fog; if (f) { this.hills.visible = f.far > 1000; this.hills.material.color.copy(f.color).lerp(tone.setRGB(0.18, 0.24, 0.3), 0.32).multiplyScalar(0.92); }
      const s = this.mats.signs[0]?.emissiveIntensity ?? 0.18; if (s !== this.shine) { this.shine = s; for (const m of this.lit || []) m.emissiveIntensity = s; }
    }
    super.update(dt);
  }
}
const tone = new THREE.Color();
