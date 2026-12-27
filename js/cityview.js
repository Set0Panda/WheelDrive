// Draws a real city from js/city.js: streets of any shape, houses on their true
// outlines, trees, lamps, signs and lights. Shares its materials with the practice town.
//
// The ground is painted in layers (paving, grass, kerbs, asphalt, markings) in a fixed
// order and without depth, so junctions of any shape join up and nothing flickers.
import * as THREE from '../vendor/three.module.js';
import * as L from './looks.js';
import { waste, level } from './roadshape.js';
import { Quads, SIGN, TownView, WALLS, tex } from './townview.js';

let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), C = new THREE.Vector3();
const TILE = 180, side = (e, s) => (s > 0 ? e.wr : e.wl);

export class Flat { // faces lying on the ground, always looking up
  constructor(tile = 1) { this.p = []; this.u = []; this.i = []; this.t = tile; }
  v(x, z) { this.p.push(x, 0, z); this.u.push(x / this.t, z / this.t); return this.p.length / 3 - 1; }
  tri(a, b, c) { const p = this.p, k = (p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]) - (p[b * 3 + 2] - p[a * 3 + 2]) * (p[c * 3] - p[a * 3]); if (k > 0) this.i.push(a, c, b); else this.i.push(a, b, c); }
  fan(pts) { const k = pts.map((q) => this.v(q[0], q[1])); for (let i = 2; i < k.length; i++) this.tri(k[0], k[i - 1], k[i]); }
  poly(pts) { const k = pts.map((q) => this.v(q[0], q[1])); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, -z)), [])) this.tri(k[a], k[b], k[c]); }
  disc(x, z, r, n = 14) { this.fan(Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * 6.2832), z + r * Math.sin(i / n * 6.2832)])); }
  band(pts, left, right) { // a strip along a line; the mitres stay short on sharp corners
    let a, b; pts.forEach((p, i) => {
      const f = pts[Math.max(0, i - 1)], g = pts[Math.min(pts.length - 1, i + 1)], h0 = Math.atan2(p[0] - f[0], p[1] - f[1]), h1 = Math.atan2(g[0] - p[0], g[1] - p[1]), A = i ? h0 : h1, B = i < pts.length - 1 ? h1 : h0, d = Math.atan2(Math.sin(B - A), Math.cos(B - A)) / 2, h = A + d, k = 1 / Math.max(0.6, Math.cos(d)), c = Math.cos(h) * k, s = Math.sin(h) * k;
      const l = this.v(p[0] + c * left, p[1] - s * left), r = this.v(p[0] - c * right, p[1] + s * right); if (i) { this.tri(a, b, r); this.tri(a, r, l); } a = l; b = r;
    });
  }
  rect(x, z, psi, hl, hw) { const s = Math.sin(psi), c = Math.cos(psi), q = (l, w) => [x + s * l - c * w, z + c * l + s * w]; this.fan([q(-hl, -hw), q(-hl, hw), q(hl, hw), q(hl, -hw)]); }
  mesh(m, order, G, more = {}, y = 0) {
    if (!this.i.length) return; const g = new THREE.BufferGeometry(), n = new Float32Array(this.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); for (const k in more) g.setAttribute(k, new THREE.Float32BufferAttribute(more[k], 3));
    m.depthTest = m.depthWrite = false; const o = new THREE.Mesh(g, m); o.renderOrder = order; o.receiveShadow = true; o.position.y = y; G.add(o);
  }
}
class Paint extends Flat { // things on the asphalt or an island: each piece knows which sheet of js/roadshape.js it lies on
  constructor(R, tile = 1) { super(tile); this.R = R; this.sheet = []; }
  on(x, z, n) { const i = this.R.index(x, z), q = this.R.sheets[i ?? 0]; while (n--) this.sheet.push(q.x, q.z, i ?? 0); return i !== undefined; }
  fan(pts) { let x = 0, z = 0; for (const p of pts) { x += p[0] / pts.length; z += p[1] / pts.length; } if (this.R.index(x, z) === undefined) return; super.fan(pts); this.on(x, z, pts.length); }
  stamp(x, z, psi, hl, hw) { const n = this.u.length; this.rect(x, z, psi, hl, hw); if (this.u.length > n) this.u.splice(n, 8, 1, 0, 0, 0, 0, 1, 1, 1); } // a picture, its top pointing ahead
  lay(m, order, G, y = 0) { this.mesh(m, order, G, { sheet: this.sheet }, y); }
}

export class CityView extends TownView {
  constructor(town, traffic, base) { super(town, traffic, base); this.kerbH = L.KERB; }

  ground() {
    const G = this.group, T = this.town, [bx, bz] = T.box, B = this.base.mats; Object.assign(this.mats, { flat: B.flat, shop: B.shop, head: B.head, carLamps: B.carLamps });
    const paving = this.mats.paving = L.paving(), grass = L.lawn(), asphalt = this.mats.asphalt = L.asphalt();
    const plane = new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), uv = plane.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4000, uv.getY(i) * 4000);
    const land = new THREE.Mesh(plane, grass); land.renderOrder = -30; land.receiveShadow = true; G.add(land); // the only layer that writes depth
    const pave = new Flat(1.7), lawn = new Flat(4), pond = new Flat(), walk = new Flat(1.7), road = new Flat(3.2), dune = new Flat(3), sea = new Flat();
    if (!T.paved) pave.fan([[-bx - 45, -bz - 45], [bx + 45, -bz - 45], [bx + 45, bz + 45], [-bx - 45, bz + 45]]); else { for (const p of T.paved) pave.poly(p); for (const e of T.edges) if (!e.rural) pave.band(e.pts, e.wl + 2.4, e.wr + 2.4); } for (const p of T.sand) dune.poly(p); for (const p of T.sea) sea.poly(p);
    for (const p of T.green) lawn.poly(p); for (const p of T.water) pond.poly(p); for (const p of T.walk) walk.band(p, 2, 2);
    // One sheet over the whole city: js/roadshape.js says where it is asphalt, and where the kerb runs.
    const R = T.shape, all = new Uint8Array(R.N * R.N * R.sheets.length); R.sheets.forEach((q, i) => all.set(q.data, i * R.N * R.N)); const mask = new THREE.DataArrayTexture(all, R.N, R.N, R.sheets.length); mask.format = THREE.RedFormat; mask.onUpdate = () => { mask.image.data = null; }; this.mask = mask; const low = () => { const d = new Uint8Array(R.LOW * R.LOW * R.sheets.length); R.sheets.forEach((q, i) => d.set(q.curb, i * R.LOW * R.LOW)); return d; }, curb = this.curb = new THREE.DataArrayTexture(low(), R.LOW, R.LOW, R.sheets.length); curb.format = THREE.RedFormat; curb.minFilter = curb.magFilter = THREE.LinearFilter; curb.onUpdate = () => { curb.image.data = null; }; curb.needsUpdate = true; this.remask = () => { curb.image.data = low(); curb.needsUpdate = true; const d = new Uint8Array(R.N * R.N * R.sheets.length); R.sheets.forEach((q, i) => d.set(q.data, i * R.N * R.N)); mask.image.data = d; mask.needsUpdate = true; }; /* after the graphics card was reset */ mask.minFilter = THREE.LinearMipmapLinearFilter; mask.magFilter = THREE.LinearFilter; mask.generateMipmaps = true; mask.anisotropy = 8; mask.needsUpdate = true; const sheet = []; R.sheets.forEach((q, i) => { road.fan([[q.x, q.z], [q.x + R.S, q.z], [q.x + R.S, q.z + R.S], [q.x, q.z + R.S]]); for (let j = 0; j < 4; j++) sheet.push(q.x, q.z, i); });
    const up = L.KERB; pave.mesh(paving, -29, G, {}, up); waste(T); this.plots(G, R); this.isles(G, mask, curb, R); walk.mesh(L.grime(new THREE.MeshStandardMaterial({ color: 0xc9b79c, roughness: 0.9, map: paving.map }), { scale: 0.4, lo: 0.75, hi: 1.05 }), -28, G, {}, up); lawn.mesh(L.lawn(), -27, G, {}, up); dune.mesh(L.grime(new THREE.MeshStandardMaterial({ color: 0xd8c59a, roughness: 1 }), { scale: 0.3, lo: 0.85, hi: 1.05 }), -27, G, {}, up); sea.mesh(new THREE.MeshStandardMaterial({ color: 0x2f6d86, roughness: 0.16 }), -26, G); pond.mesh(new THREE.MeshStandardMaterial({ color: 0x3f6470, roughness: 0.12 }), -26, G); road.mesh(L.shaped(asphalt, mask, curb, R, level(0.26)), -24, G, { sheet });
  }
  // Empty plots, laid in squares of 16 by 16 dots of the picture, only where there is something to show.
  plots(G, R) {
    const n = R.LOW, F = new Paint(R, 4), k = R.S / n, B = 16, low = () => { const d = new Uint8Array(n * n * R.sheets.length); R.sheets.forEach((q, i) => d.set(q.wild, i * n * n)); return d; };
    for (const q of R.sheets) for (let a = 0; a < n; a += B) for (let b = 0; b < n; b += B) { let any = false; for (let j = b; j < b + B && !any; j++) for (let i = a; i < a + B; i++) if (q.wild[j * n + i] > 60) { any = true; break; } if (any) { const x = q.x + a * k, z = q.z + b * k, s = B * k; F.fan([[x, z], [x + s, z], [x + s, z + s], [x, z + s]]); } }
    if (!F.i.length) return; const t = new THREE.DataArrayTexture(low(), n, n, R.sheets.length); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.onUpdate = () => { t.image.data = null; }; t.needsUpdate = true; const again = this.remask; this.remask = () => { again(); t.image.data = low(); t.needsUpdate = true; }; this.wildMap = t;
    F.lay(L.plot(t, R), -28.5, G, L.KERB);
  }
  // The islands between the streets: small ones are laid with setts, those with room for it are planted.
  isles(G, mask, curb, R) {
    const T = this.town, all = T.isles, setts = new Paint(R, 1.6), turf = new Paint(R, 4), pit = new Flat(), soil = new Flat(1.2), CLEAR = level(0.75), hash = (x, z, n) => { const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.7) * 43758.5453; return v - Math.floor(v); };
    this.shrubs = []; const trees = [...T.trees], old = trees.length, spot = new Map(), key = (x, z) => Math.floor(x / 8) * 8192 + Math.floor(z / 8), crowd = (x, z, r) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [a, b] of spot.get(key(x + i * 8, z + j * 8)) || []) if (Math.hypot(a - x, b - z) < r) return true; return false; }, note = (x, z) => { const k = key(x, z); if (!spot.has(k)) spot.set(k, []); spot.get(k).push([x, z]); }; for (const [x, z] of trees) note(x, z);
    for (const isle of all) {
      const rows = new Map(); for (const [i, j] of isle.cells) for (let b = -1; b < 2; b++) { if (!rows.has(j + b)) rows.set(j + b, new Set()); const r = rows.get(j + b); r.add(i - 1); r.add(i); r.add(i + 1); }
      const deep = isle.cells.filter(([i, j]) => R.at(i + 0.5, j + 0.5) < CLEAR * 0.8), green = deep.length > 9; isle.green = green;
      for (const [j, set] of rows) { const l = [...set].sort((a, b) => a - b); let a = l[0]; l.forEach((v, n) => { if (l[n + 1] === v + 1 && v - a < 24) return; const q = [[a, j], [v + 1, j], [v + 1, j + 1], [a, j + 1]]; setts.fan(q); if (green) turf.fan(q); a = l[n + 1]; }); }
      if (!green) continue; const mid = isle.cells.reduce((s, c) => [s[0] + c[0] / isle.cells.length, s[1] + c[1] / isle.cells.length], [0.5, 0.5]);
      for (const [i, j] of deep) {
        const x = i + 0.2 + 0.6 * hash(i, j, 1), z = j + 0.2 + 0.6 * hash(i, j, 2), v = R.at(x, z); if (v > level(1.25) || R.curb(x, z) < 0.95) continue; const far = Math.hypot(x - mid[0], z - mid[1]), h = hash(i, j, 3);
        if (v < level(2) && h > 0.9 && !crowd(x, z, isle.ring ? 5.5 : 7)) { trees.push([x, z]); note(x, z); } else if (isle.ring && deep.length > 60 ? Math.abs(far % 5 - 2.5) < 0.8 : h < 0.2) this.shrubs.push({ x, z, w: 0.6 + 0.45 * hash(i, j, 4), a: h * 20, bloom: hash(Math.floor(i / 6), Math.floor(j / 6), 5) < 0.42 });
      }
    }
    for (const q of R.sheets) for (let a = 3.5; a < R.S; a += 7) for (let b = 3.5; b < R.S; b += 7) { // bushes and a few trees on the empty plots
      const h = hash(q.x + a, q.z + b, 6); if (h > 0.13) continue; const x = q.x + a + 5 * hash(a, q.z + b, 7) - 2.5, z = q.z + b + 5 * hash(q.x + a, b, 8) - 2.5; if (R.wild(x, z) < 0.9 || R.wild(x + 2, z) < 0.9 || R.wild(x - 2, z) < 0.9) continue; if (h < 0.018) { trees.push([x, z]); note(x, z); } else this.shrubs.push({ x, z, w: 0.45 + 0.5 * hash(a, b, 9), a: h * 90, bloom: false }); }
    const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }, near = (x, z) => R.wild(x, z) < 0.5 && !T.isRoad(x, z, 0.75) && (!T.paved || T.paved.some((p) => inside(p, x, z)) || T.isRoad(x, z, 1.7) && R.curb(x, z) > 0.9); /* only where there is paving */ T.trees = trees.filter(([x, z], i) => i < old || T.clear(x, z, 1.6)); for (const [x, z] of T.trees) if (near(x, z)) { pit.rect(x, z, 0, 0.68, 0.68); soil.rect(x, z, 0, 0.56, 0.56); }
    const up = L.KERB, kerbstone = L.grime(new THREE.MeshStandardMaterial({ color: 0x9d978b, roughness: 0.9 }), { scale: 1.5, lo: 0.7, hi: 1.05 }), earth = L.grime(new THREE.MeshStandardMaterial({ color: 0x5b4a38, roughness: 1 }), { scale: 2.4, lo: 0.6, hi: 1.1 });
    pit.mesh(kerbstone, -27.6, G, {}, up); soil.mesh(earth, -27.5, G, {}, up); // under trees on the pavement; grass covers them elsewhere
    if (setts.i.length) setts.lay(L.setts(), -26, G, up); if (turf.i.length) turf.lay(L.planted(L.lawn(), mask, curb, R, CLEAR), -25, G, up);
  }

  wear() { // where the wheels run, and manhole covers, patches and cracks
    const T = this.town, R = T.shape, G = this.group, lane = new Paint(R), kinds = [[L.manhole, 0.36, 0.36, 46, 0.2], [L.patch, 1.7, 0.75, 58, 0.5], [L.crack, 2.2, 0.9, 52, 0.6]].map(([d, hl, hw, gap, wob]) => ({ m: L.decal(d), hl, hw, gap, wob, F: new Paint(R) }));
    for (const e of T.edges) {
      const n = e.f + e.back, a = Math.min(e.trim[0], e.len / 2), b = Math.max(e.len - e.trim[1], e.len / 2); if (b - a < 6) continue; const at = [a, a + 3, ...e.cum.filter((s) => s > a + 3.5 && s < b - 3.5), b - 3, b];
      for (let k = 0; k < n; k++) { const lat = -e.half + (k + 0.5) * e.lw; let p = null; at.forEach((s, i) => { const f = i && i < at.length - 1 ? 1 : 0, l = T.point(e, 1, s, lat - e.lw / 2), r = T.point(e, 1, s, lat + e.lw / 2), put = (c, x, z, u) => { const v = lane.v(x, z); lane.u.splice(-2, 2, u, c); return v; };
        const now = [l, r, f]; if (p) { const x = (p[0].x + r.x) / 2, z = (p[0].z + r.z) / 2; if (R.index(x, z) !== undefined) { const q = [put(p[2], p[0].x, p[0].z, -1), put(p[2], p[1].x, p[1].z, 1), put(f, r.x, r.z, 1), put(f, l.x, l.z, -1)]; lane.on(x, z, 4); lane.tri(q[0], q[1], q[2]); lane.tri(q[0], q[2], q[3]); } } p = now; }); }
      for (const q of e.rural ? kinds.slice(1) : kinds) for (let s = a + 3 + rnd() * q.gap; s < b - 3; s += q.gap * (0.6 + rnd())) { const p = T.point(e, 1, s, -e.half + (Math.floor(rnd() * n) + 0.5) * e.lw + (rnd() - 0.5) * 1.1), k = 1 + (rnd() - 0.5) * q.wob; q.F.stamp(p.x, p.z, p.psi, q.hl * k, q.hw * k); }
    }
    if (lane.i.length) lane.lay(L.tracks(this.mask, this.curb, R), -23.8, G); kinds.forEach((q, i) => q.F.i.length && q.F.lay(L.painted(L.grime(Object.assign(q.m, { transparent: false }), { scale: 2, lo: 0.8, hi: 1.05, road: 1 }), this.mask, this.curb, R), -23.7 + i * 0.1, G));
  }

  marks() {
    const T = this.town, F = this.paint = new Paint(T.shape), run = (e, s0, s1, lat, hw, dash, gap) => { for (let s = s0; s < s1 - 0.3; s += dash + gap) { const l = Math.min(dash, s1 - s), p = T.point(e, 1, s + l / 2, lat); if (free(e, s, s + l, lat)) F.rect(p.x, p.z, p.psi, l / 2 + (gap ? 0 : 0.05), hw); } },
      free = (e, s0, s1, lat) => !e.zebras.some((z) => z.s > s0 - 2.4 && z.s < s1 + 2.4) && ![1, -1].some((k) => e.stops[k].some((q) => { const s = k > 0 ? q.s : e.len - q.s; return s > s0 - 0.35 && s < s1 + 0.35; })) && [s0, (s0 + s1) / 2, s1].every((s) => { const p = T.point(e, 1, s, lat); return !T.others(e, p.x, p.z, p.psi, -0.3).length; }); // no lines over a crossing, a stop line or another street
    for (const e of T.edges) {
      let a = e.trim[0], b = e.len - e.trim[1]; const n = e.f + e.back;
      for (const q of e.stops[1]) if (e.len - q.s < 22) b = Math.min(b, q.s - 0.2); for (const q of e.stops[-1]) if (e.len - q.s < 22) a = Math.max(a, e.len - q.s + 0.2); if (b - a < 5) a = b; // lane lines end at the stop line, and there are none in the short links inside a junction
      if (e.c > 0) for (let k = 1; k < n; k++) { const lat = -e.half + k * e.lw, mid = e.back && k === e.back; if (mid && n > 2) { run(e, a, b, lat - 0.1, 0.05, 3, 0); run(e, a, b, lat + 0.1, 0.05, 3, 0); } else run(e, a, b, lat, 0.05, 2, mid ? 3 : 4); }
      if (e.park[0]) run(e, a + 4, b - 4, e.half + 0.05, 0.05, 1, 1); if (e.park[1]) run(e, a + 4, b - 4, -e.half - 0.05, 0.05, 1, 1);
      // Where two carriageways run side by side with no room for an island, a solid line along the inside of each.
      if (e.oneway && e.c > 1 && !e.ring && !e.rural) for (let s = a; s < b - 1; s += 2) { const p = T.point(e, 1, s + 1, -e.wl - 0.3), o = T.point(e, 1, s + 1, -e.wl - 1.9); if (T.isRoad(p.x, p.z) && T.isRoad(o.x, o.z) && free(e, s, s + 2, -e.wl + 0.12)) { const c = T.point(e, 1, s + 1, -e.wl + 0.12); F.rect(c.x, c.z, c.psi, 1.04, 0.06); } }
      for (const s of [1, -1]) for (const q of e.stops[s]) { if (q.bare) continue; const N = T.count(e, s), mid = (T.laneLat(e, 0) + T.laneLat(e, N - 1)) / 2, hw = N * e.lw / 2 - 0.1, p = T.point(e, s, q.s, mid); if (q.kind === 2) for (let l = -hw + 0.4; l < hw; l += 1) { const r = T.point(e, s, q.s, mid + l); F.rect(r.x, r.z, r.psi, 0.2, 0.3); } else F.rect(p.x, p.z, p.psi, 0.2, hw); if (q.kind < 3 && q.s > 9) this.word(e, s, q.s - 5, mid, q.kind === 1 ? 'STOP' : '▽'); }
      for (const z of e.zebras) for (let l = -e.wl + 0.5; l < e.wr - 0.2; l += 1) F.rect(z.x - Math.cos(z.psi) * l, z.z + Math.sin(z.psi) * l, z.psi, 1.7, 0.25);
    }
    const R = T.shape; F.lay(this.mats.marks = L.painted(L.grime(new THREE.MeshStandardMaterial({ color: 0xeeece4, roughness: 0.75 }), { scale: 2.6, lo: 0.55, hi: 1.02 }), this.mask, this.curb, R), -23, this.group);
    for (const k in this.texts) this.texts[k].lay(L.painted(L.grime(new THREE.MeshStandardMaterial({ map: this.lettering(k), roughness: 0.75 }), { scale: 2.6, lo: 0.55, hi: 1.02 }), this.mask, this.curb, R), -22.9, this.group);
  }
  word(e, s, at, lat, txt) { const p = this.town.point(e, s, at, lat); ((this.texts ??= {})[txt] ??= new Paint(this.town.shape)).stamp(p.x, p.z, p.psi, 1.8, 1.2); }

  houses() {
    const T = this.town, tiles = new Map(), shared = new Map(), key = (a, b) => { const p = `${a[0]},${a[1]}`, q = `${b[0]},${b[1]}`; return p < q ? p + q : q + p; }; this.walls = []; this.rails = []; this.slabs = []; this.awn = [];
    for (const b of T.houses) b.p.forEach((p, i) => { const k = key(p, b.p[(i + 1) % b.p.length]); shared.set(k, Math.max(shared.get(k + '#') ? shared.get(k) : 0, b.lv)); shared.set(k + '#', (shared.get(k + '#') || 0) + 1); });
    T.houses.forEach((b, n) => {
      const cx = b.p[0][0], cz = b.p[0][1], tk = `${Math.floor(cx / TILE)},${Math.floor(cz / TILE)}`; let t = tiles.get(tk); if (!t) tiles.set(tk, t = [new Quads(), new Quads(), new Quads()]);
      const col = WALLS[(n * 7 + b.lv) % WALLS.length], h = 0.5 + 3.1 * b.lv, tall = b.lv > 1; let bay = n % 8;
      b.p.forEach((p, i) => {
        const q = b.p[(i + 1) % b.p.length], k = key(p, q), twin = shared.get(k + '#') > 1; if (twin && shared.get(k) > b.lv) return; // the taller neighbour draws the wall between them
        const dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, face = !twin && len > 2.4 && [2.5, 6, 10].some((d) => T.isRoad(mx + nx * d, mz + nz * d));
        const W = Math.max(1, Math.round(len / 3.1)), wall = (F, y0, y1, u, v) => F.face([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], col, [[bay, 0], [bay + u, 0], [bay + u, v], [bay, v]]);
        if (face && tall) { const S = Math.max(1, Math.round(len / 3.6)); wall(t[1], 0, 3.6, S, 1); wall(t[0], 3.6, h, W, b.lv - 1); } else wall(t[0], 0, h, len < 1.6 ? 0.12 : W, b.lv); bay = (bay + W) % 8;
        if (!twin) { const m = Math.max(1, Math.ceil(len / 8)), a = Math.atan2(dx, dz); for (let j = 0; j < m; j++) { const f = (j + 0.5) / m; const w = [p[0] + dx * f - nx * 0.5, p[1] + dz * f - nz * 0.5, a, len / m / 2, 0.5]; if (!T.isRoad(w[0], w[1], -0.2) && T.clear(w[0], w[1], 1.3)) this.walls.push(w); } }
        if (face && tall && b.lv < 12) { const a = Math.atan2(nx, nz), full = (n * 31 + i) % 5 < 3; for (let f = 0; f < b.lv - 1; f++) for (let j = 0; j < W; j++) { const s = (j + 0.5) / W, o = { x: p[0] + dx * s, y: 3.6 + f * 3.1, z: p[1] + dz * s, a, w: len / W / 3.1 }; (full && j % 2 === 0 ? this.slabs : this.rails).push(o); } }
      });
      const R = t[2], k = R.p.length / 3, c = new THREE.Color([0xb5654a, 0xb9a48c, 0xa9593c, 0xc2b8a6][n % 4]); for (const [x, z] of b.p) { R.p.push(x, h, z); R.c.push(c.r, c.g, c.b); R.u.push(0, 0); }
      for (const [x, y, z] of THREE.ShapeUtils.triangulateShape(b.p.map(([x, z]) => new THREE.Vector2(x, -z)), [])) { const [A, B, D] = [b.p[x], b.p[y], b.p[z]], s = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (s > 0) R.i.push(k + x, k + z, k + y); else R.i.push(k + x, k + y, k + z); }
    });
    const roof = L.grime(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { scale: 0.9, lo: 0.7, hi: 1.05 }); this.tiles = [];
    for (const [k, t] of tiles) { const [i, j] = k.split(',').map(Number), g = new THREE.Group(); t.forEach((q, n) => { if (!q.i.length) return; const o = q.mesh([this.mats.flat, this.mats.shop, roof][n]); o.castShadow = true; g.add(o); }); this.group.add(g); this.tiles.push([(i + 0.5) * TILE, (j + 0.5) * TILE, g]); }
  }

  stands(x, z, q) { return this.town.verge(x, z, q.kind === 'round' ? null : q.e, q.kind === 'round' ? 0.2 : 0.4, q.must); } // a sign is left out where there is no proper place for it

  // Small things are only drawn close to the player: `list` is all of them, `cap` how many fit.
  some(list, r, cap, parts, shadow = true, live = null) {
    if (!list.length) return; this.near.push({ P: list, r, live, list: parts.map(([g, m, put]) => { const o = new THREE.InstancedMesh(g, m, Math.min(cap, list.length)); o.castShadow = shadow; o.receiveShadow = true; o.frustumCulled = false; o.count = 0; this.group.add(o); return [o, put]; }) });
  }

  furniture() {
    const T = this.town, posts = this.posts = [], heads = []; this.poles = []; this.near = []; this.still = []; const free = (x, z) => T.clear(x, z, 1.5) && T.verge(x, z, null);
    const light = (e, s, at, lat, need) => { for (const ds of [0, 1.2, -1.2, 2.4, -2.4, 4, -4, 6]) for (const k of [0, 0.5, 1, 1.7, 2.5]) { const p = T.point(e, s, at + ds, lat + Math.sign(lat) * k); if (T.verge(p.x, p.z, e, 0.25)) return p; } if (!need) return null; for (const ds of [0, 1.2, -1.2, 2.4, -2.4, -4, -6, -8, 4]) for (let k = 0; k < 5; k += 0.4) { const p = T.point(e, s, at + ds, lat + Math.sign(lat) * k); if (!T.isRoad(p.x, p.z, 0.1) && T.clear(p.x, p.z, 1.1) && !T.inHouse(p.x, p.z)) return p; } return null; }; /* a traffic light has to stand somewhere close by */
    for (const h of this.traffic.halts) this.sign('bus', h.e, h.sense, h.s, h.lat, 2.5, 0.6);
    for (const e of T.edges) {
      for (const s of [1, -1]) {
        const w = side(e, s), room = e.room[s > 0 ? 0 : 1], lat = Math.min(w + 0.5, Math.max(w + 0.3, room - 0.3)), st = e.trim[s > 0 ? 0 : 1], flow = !e.oneway || s > 0;
        for (const q of e.stops[s]) { if (q.kind < 3) this.sign(q.kind === 1 ? 'stop' : 'yield', e, s, q.s + 0.4, lat, 2.3, 0.85); else { const z = e.zebras.find((o) => Math.abs((s > 0 ? o.s : e.len - o.s) - q.s) < 6), at = Math.min(e.len, q.s + (z ? 5.6 : 3)), left = -Math.min(e.half - T.count(e, s) * e.lw, 0) - (e.back && !e.oneway ? 0 : side(e, -s) + 0.5), psi = T.point(e, s, at, 0).psi; const p = light(e, s, at, lat, true), r = T.count(e, s) > 1 || !p ? light(e, s, at, left, !p) : null; for (const o of [p, r]) if (o) heads.push({ x: o.x, z: o.z, h: 2.7, psi, q }); } }
        if (!flow && e.b.ends.length > 2 && !e.ring && e.len > 14) for (const k of e.lanes > 1 ? [w, -side(e, -s)] : [w]) this.sign('noentry', e, s, st + 0.4, k + Math.sign(k) * 0.55);
        if (flow && e.len > 55 && e.c > 0 && !e.ring && (e.i * 7 + s) % 3 !== 0 && SIGN[e.limit]) this.sign(e.limit, e, s, st + 9, lat, 2.4, 0.75);
        if (flow) for (const z of e.zebras) if (z.mid && !e.ring && e.len > 30) this.sign('zebra', e, s, (s > 0 ? z.s : e.len - z.s) - 2.2, lat, 2.4, 0.7);
        if (e.len > 38 && !e.ring && !e.rural && room > w + 0.7) for (let q = st + 12 + (s > 0 ? 0 : 15); q < e.len - 10; q += 30) { const p = T.point(e, s, q, w + Math.min(0.75, room - w - 0.25)); if (free(p.x, p.z) && !e.zebras.some((z) => Math.abs((s > 0 ? z.s : e.len - z.s) - q) < 3)) posts.push([p.x, p.z, 1, p.psi]); }
      }
      if (e.ring && e.a.ends.length > 2) this.sign('round', e, 1, 1, -e.wl - 0.8, 1.5, 0.8);
    }
    /* first the traffic lights, then the signs around them, then street lamps and trees where there is room left */
    for (let i = heads.length - 1; i > 0; i--) if (heads.some((o, j) => j < i && o.q === heads[i].q && Math.hypot(o.x - heads[i].x, o.z - heads[i].z) < 1)) heads.splice(i, 1);
    this.heads = heads; this.hangSigns(heads.map((q) => [q.x, q.z]), [0, 0.4, 0.8, 1.3, 1.9]);
    const taken = new Set(), spot = (x, z) => Math.floor(x) * 16384 + Math.floor(z); for (const [x, z] of [...this.poles, ...heads.map((q) => [q.x, q.z])]) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) taken.add(spot(x + a, z + b)); const open = ([x, z]) => !taken.has(spot(x, z));
    const lit = posts.filter(open); posts.length = 0; posts.push(...lit); T.trees = T.trees.filter(open);
    const up = this.kerbH, put = (q, i, o) => o.setMatrixAt(i, M.compose(V.set(q.x, q.y || up, q.z), Q.setFromAxisAngle(UP, q.a || 0), C.set(q.w || 1, q.h || 1, q.d || q.w || 1))), wide = (q, i, o) => o.setMatrixAt(i, M.compose(V.set(q.x, q.y, q.z), Q.setFromAxisAngle(UP, q.a), C.set(q.w, 1, 1)));
    for (const k in this.signs) {
      const map = tex(256, 256, (g) => { g.textAlign = 'center'; SIGN[k](g); }), rear = tex(256, 256, (g) => { g.textAlign = 'center'; SIGN[k](g); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#8d9296'; g.fillRect(0, 0, 256, 256); }), face = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.18 }); this.mats.signs.push(face);
      const at = (q, i, o) => o.setMatrixAt(i, M.compose(V.set(q.x, q.y, q.z), Q.setFromAxisAngle(UP, q.a), C.set(q.w, q.w, q.w))), pg = new THREE.PlaneGeometry(1, 1);
      this.some(this.signs[k].map(([x, y, z, a, w]) => ({ x, y, z, a, w })), 170, 160, [[pg, face, at], [pg, new THREE.MeshStandardMaterial({ map: rear, metalness: 0.3, roughness: 0.6, alphaTest: 0.5, side: THREE.BackSide }), at]], false);
    }
    const steel = new THREE.MeshStandardMaterial({ color: 0x9ba1a5, roughness: 0.5, metalness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.7 }), high = (q, i, o) => o.setMatrixAt(i, M.compose(V.set(q.x, up, q.z), Q.identity(), C.set(1, q.h - up, 1)));
    this.some(this.poles.map(([x, z, h]) => ({ x, z, h })), 120, 400, [[new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0), steel, high]], false);
    this.some(heads, 230, 200, [[new THREE.BoxGeometry(0.32, 0.95, 0.25), dark, (q, i, o) => o.setMatrixAt(i, M.compose(V.set(q.x, q.h, q.z), Q.setFromAxisAngle(UP, q.psi), C.set(1, 1, 1)))], [new THREE.CylinderGeometry(0.06, 0.06, 1, 8).translate(0, 0.5, 0), dark, (q, i, o) => o.setMatrixAt(i, M.compose(V.set(q.x, up, q.z), Q.identity(), C.set(1, q.h - 0.4 - up, 1)))]]);
    const glow = new THREE.Color(), COL = { r: [3.2, 0.16, 0.08], a: [3, 1.2, 0.02], g: [0.12, 2.6, 0.75] }; // the lit lamps, coloured by the state of each light
    this.some(heads.flatMap((h) => ['r', 'a', 'g'].map((k, j) => ({ x: h.x - Math.sin(h.psi) * 0.135, z: h.z - Math.cos(h.psi) * 0.135, y: h.h + 0.28 - j * 0.28, a: h.psi + Math.PI, k, q: h.q }))), 230, 600, [[new THREE.CircleGeometry(0.115, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }), (q, i, o) => { put(q, i, o); const on = T.light(q.q, this.traffic.time) === q.k; if (on) glow.setRGB(...COL[q.k]); else glow.setRGB(0.012, 0.012, 0.012); o.setColorAt(i, glow); }]], false, (l) => l.map((q) => T.light(q.q, this.traffic.time)).join(''));
    const tint = new THREE.Color(), trees = T.trees.map(([x, z], i) => ({ x, z, w: 0.85 + (i * 37 % 100) / 220, a: i * 1.7, c: i * 53 % 100 / 100 }));
    this.some(trees, 230, 900, [[this.tree.trunk, this.tree.bark, put], [this.tree.crown, this.tree.leaf, (q, i, o) => { put(q, i, o); o.setColorAt(i, tint.setHSL(0.21 + q.c * 0.05, 0.38, 0.6 + (q.c * 7 % 1) * 0.18)); }]]);
    if (this.shrubs.length) { const B = L.shrub(), leaf = (q, i, o) => { put(q, i, o); o.setColorAt(i, tint.setScalar(0.75 + (q.a % 1) * 0.35)); }; for (const f of [false, true]) this.some(this.shrubs.filter((q) => q.bloom === f && open([q.x, q.z])), 110, 420, [[B.g, f ? B.bloom : B.leaf, leaf]]); }
    const lamps = posts.map(([x, z]) => ({ x, z })); this.some(lamps, 230, 400, [[new THREE.CylinderGeometry(0.05, 0.08, 5.4, 8).translate(0, 2.7, 0), dark, put], [new THREE.CylinderGeometry(0.28, 0.16, 0.4, 8).translate(0, 5.6, 0), this.mats.head, put]], false);
    const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), bar = new THREE.MeshStandardMaterial({ map: tex(256, 128, L.bars), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 }), stone = L.grime(new THREE.MeshStandardMaterial({ color: 0xd2ccbe, roughness: 0.9 }), { scale: 0.9, lo: 0.65, hi: 1.02 }), pane = (w, z) => new THREE.PlaneGeometry(w, 0.95).translate(0, 0.6, z), end = (x) => new THREE.PlaneGeometry(0.72, 0.95).rotateY(Math.PI / 2).translate(x, 0.6, 0.38);
    this.some(this.slabs, 140, 2600, [[L.merge([box(2.0, 0.13, 0.8, 0, 0.06, 0.4), box(0.12, 0.2, 0.55, -0.7, -0.08, 0.28), box(0.12, 0.2, 0.55, 0.7, -0.08, 0.28)]), stone, wide], [L.merge([pane(1.92, 0.75), end(0.95), end(-0.95)]), bar, wide]]);
    this.juts = this.slabs.map((q) => ({ x: q.x, y: q.y, z: q.z, a: q.a, w: q.w, d: 0.8, lo: -0.2, hi: 1.08 })); this.crowns = trees.map((q) => [q.x, q.z, q.w]);
    this.some(this.rails, 90, 2600, [[pane(1.5, 0.09), bar, wide]], false);
    this.parking(true); this.marker();
    this.solid = [...trees.map((q) => [q.x, q.z, 0.15]), ...posts.map(([x, z]) => [x, z, 0.08]), ...heads.map((q) => [q.x, q.z, 0.07]), ...this.poles.map(([x, z]) => [x, z, 0.04])];
  }

  update(dt) { if ((this.tileT = (this.tileT ?? 0) - dt) <= 0 && this.traffic.player) { this.tileT = 0.5; const p = this.traffic.player; for (const [x, z, g] of this.tiles) g.visible = Math.hypot(x - p.x, z - p.z) < 900; } super.update(dt); }
}
