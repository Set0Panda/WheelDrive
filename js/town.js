// The practice town as data and geometry: streets, junctions, lanes, signals,
// parked cars and buildings. Traffic drives on the right. No rendering here.
//
// Directions: 0 = +x, 1 = +z, 2 = -x, 3 = -z. Turning right adds one.
// A heading psi points along (sin psi, cos psi); "right" of it is (-cos psi, sin psi).

import { YARD, yardCars } from './yard.js';
export const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const PSI = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];
export const mod4 = (n) => ((n % 4) + 4) % 4;
const TAU = Math.PI * 2;
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const dirOf = (psi) => { let b = 0, m = -2; for (let d = 0; d < 4; d++) { const c = Math.cos(psi - PSI[d]); if (c > m) { m = c; b = d; } } return b; };

let seed = 20;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const X = { A: 0, B: 115, C: 235, D: 355, E: 760 }, Z = [0, 115, 235, 350];
const PARK = 2.3;
export const RING = { island: 8.6, lane: 12.2, outer: 15.5, ease: 5 }, BEND = 7; // ease: radius of the kerb between a street and the ring; BEND: on the outside of a corner
export const mouth = (h) => Math.sqrt((RING.outer + RING.ease) ** 2 - (h + RING.ease) ** 2); // how far from the middle that kerb begins, on a street h metres to each side

const NODES = { // `minor` = directions of travel that must give way
  A0: ['bend'], B0: ['yield', [3]], C0: ['free'], D0: ['yield', [3]], E0: ['round'],
  A1: ['lights'], B1: ['lights'], C1: ['lights'], D1: ['lights'],
  A2: ['stop', [2]], B2: ['round'], C2: ['right'], D2: ['stop', [0]],
  A3: ['bend'], B3: ['stop', [1]], C3: ['stop', [1]], D3: ['yield', [1]], E3: ['round'],
};
const street = { lanes: 1, lw: 3.3, park: true, limit: 30 };
const EDGES = [
  ['A0', 'B0', street, 0.5], ['B0', 'C0', street], ['C0', 'D0', street, 0.5],
  ['A1', 'B1', { lanes: 2, lw: 3.3, limit: 50, solid: true }], ['B1', 'C1', { lanes: 2, lw: 3.3, limit: 50, solid: true }], ['C1', 'D1', { lanes: 2, lw: 3.3, limit: 50, solid: true }],
  ['A2', 'B2', street], ['B2', 'C2', street], ['C2', 'D2', street, 0.5],
  ['A3', 'B3', street], ['B3', 'C3', street, 0.5], ['C3', 'D3', street],
  ['A0', 'A1', { lanes: 1, lw: 3.4, limit: 30 }], ['A1', 'A2', { lanes: 1, lw: 3.4, limit: 30 }, 0.5], ['A2', 'A3', { lanes: 1, lw: 3.4, limit: 30 }],
  ['B0', 'B1', street, 0.5], ['B1', 'B2', street], ['B2', 'B3', street],
  ['C0', 'C1', { lanes: 1, lw: 3.6, park: true, limit: 20, oneway: 1 }], ['C1', 'C2', { lanes: 1, lw: 3.6, park: true, limit: 20, oneway: 1 }], ['C2', 'C3', { lanes: 1, lw: 3.6, park: true, limit: 20, oneway: 1 }],
  ['D0', 'D1', { lanes: 1, lw: 3.4, limit: 30 }], ['D1', 'D2', { lanes: 1, lw: 3.4, limit: 30 }], ['D2', 'D3', { lanes: 1, lw: 3.4, limit: 30 }, 0.5],
  ['D0', 'E0', { lanes: 1, lw: 3.5, limit: 90, rural: true }], ['D3', 'E3', { lanes: 1, lw: 3.5, limit: 90, rural: true }], ['E0', 'E3', { lanes: 1, lw: 3.5, limit: 90, rural: true }],
];
export const URBAN = 70; // on the rural roads, the town's 50 limit reaches this far out

export class Town {
  constructor() {
    this.nodes = {}; this.edges = []; this.zebras = []; this.bounds = [-175, 935, -140, 490];
    for (const id in NODES) this.nodes[id] = { id, x: X[id[0]], z: Z[+id[1]], type: NODES[id][0], minor: NODES[id][1] || [], arms: [null, null, null, null], hx: 0, hz: 0 };
    for (const [a, b, o, zebra] of EDGES) {
      const A = this.nodes[a], B = this.nodes[b], axis = A.z === B.z ? 0 : 1;
      const e = { id: a + b, a: A, b: B, axis, oneway: 0, park: false, ...o, len: axis ? B.z - A.z : B.x - A.x };
      e.hw = (e.oneway ? e.lw / 2 : e.lanes * e.lw) + (e.park ? PARK : 0) + (e.rural ? 1.2 : 0);
      A.arms[axis] = e; B.arms[axis + 2] = e;
      for (const n of [A, B]) if (axis) n.hx = Math.max(n.hx, e.hw); else n.hz = Math.max(n.hz, e.hw);
      this.edges.push(e);
      if (zebra) this.zebras.push({ edge: e, s: e.len * zebra, mid: true });
    }
    for (const id in this.nodes) {
      const n = this.nodes[id];
      n.S = [0, 1].map((ax) => (n.type === 'round' ? RING.outer + 2 : (ax ? n.hz : n.hx) + (n.type === 'lights' ? 7.5 : 3)));
      if (n.type === 'lights') n.arms.forEach((e, d) => { if (e) { const at = n.S[d % 2] - 3.4; this.zebras.push({ edge: e, s: d < 2 ? at : e.len - at, mid: false, node: n, dir: d }); } });
      n.offset = rnd() * 38;
    }
    for (const z of this.zebras) { const e = z.edge; z.x = e.a.x + (e.axis ? 0 : z.s); z.z = e.a.z + (e.axis ? z.s : 0); z.peds = []; }
    this.paths = new Map();
    this.placeParked(); this.placeBuildings(); if (new.target === Town) { this.yard = YARD; this.parked.push(...yardCars()); } // the practice yard beside the town
  }

  // ---- lanes
  // Metres to the right of the centre line for lane k (0 = rightmost).
  laneLat(e, k) { return e.oneway ? 0 : (e.lanes - k - 0.5) * e.lw; }
  dir(e, sense) { return e.axis + (sense > 0 ? 0 : 2); }
  dest(e, sense) { return sense > 0 ? e.b : e.a; }
  origin(e, sense) { return sense > 0 ? e.a : e.b; }
  // Point s metres from the start node along the travel direction, lat to the right.
  point(e, sense, s, lat) {
    const d = this.dir(e, sense), o = this.origin(e, sense), [dx, dz] = DIR[d], [rx, rz] = DIR[mod4(d + 1)];
    return { x: o.x + dx * s + rx * lat, z: o.z + dz * s + rz * lat, psi: PSI[d] };
  }
  limitAt(e, s) { // s from node a
    if (!e.rural) return e.limit;
    return e.a.id[0] === 'D' && s < URBAN ? 50 : e.limit;
  }
  exits(n, inDir) { // [out direction, edge, sense]
    const out = [];
    for (let d = 0; d < 4; d++) { const e = n.arms[d]; if (!e || d === mod4(inDir + 2)) continue; const sense = d < 2 ? 1 : -1; if (!e.oneway || e.oneway === sense) out.push([d, e, sense]); }
    return out;
  }
  mkPath(pts, o) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, len: cum.at(-1), ...o }; }
  lanePath(e, sense, lane) {
    const key = `${e.id}${sense}${lane}`; let p = this.paths.get(key); if (p) return p;
    const s0 = this.origin(e, sense).S[e.axis], s1 = e.len - this.dest(e, sense).S[e.axis], lat = this.laneLat(e, lane);
    const a = this.point(e, sense, s0, lat), b = this.point(e, sense, s1, lat);
    p = this.mkPath([[a.x, a.z], [b.x, b.z]], { edge: e, sense, lane, s0 }); this.paths.set(key, p); return p;
  }
  turnPath(n, inDir, inLane, outDir, outLane) {
    const key = `${n.id}${inDir}${inLane}${outDir}${outLane}`; let p = this.paths.get(key); if (p) return p;
    const eI = n.arms[mod4(inDir + 2)], eO = n.arms[outDir], sI = inDir < 2 ? 1 : -1, sO = outDir < 2 ? 1 : -1;
    const SI = n.S[inDir % 2], SO = n.S[outDir % 2], lI = this.laneLat(eI, inLane), lO = this.laneLat(eO, outLane);
    const P0 = this.point(eI, sI, eI.len - SI, lI), P3 = this.point(eO, sO, SO, lO), pts = [[P0.x, P0.z]], v = DIR[inDir], w = DIR[outDir];
    if (n.type === 'round') {
      const phi = 0.5, on = (t) => [n.x + RING.lane * Math.cos(t), n.z + RING.lane * Math.sin(t)], tan = (t) => [Math.sin(t), -Math.cos(t)]; // anticlockwise from above
      const t0 = mod4(inDir + 2) * Math.PI / 2 - phi, tEnd = outDir * Math.PI / 2 + phi;
      const sweep = ((t0 - tEnd) % TAU + TAU) % TAU, R = on(t0), rt = tan(t0);
      const bez = (a, b, c, d) => { for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; pts.push([0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k])); } };
      bez(pts[0], [P0.x + v[0] * 4, P0.z + v[1] * 4], [R[0] - rt[0] * 3, R[1] - rt[1] * 3], R);
      const m = Math.max(1, Math.round(sweep / 0.12)); for (let i = 1; i <= m; i++) pts.push(on(t0 - sweep * i / m));
      const Q = pts.at(-1), qt = tan(tEnd);
      bez(Q, [Q[0] + qt[0] * 3, Q[1] + qt[1] * 3], [P3.x - w[0] * 4, P3.z - w[1] * 4], [P3.x, P3.z]);
    } else if (inDir === outDir) { const f = (t) => t * t * (3 - 2 * t); for (let i = 1; i <= 8; i++) { const t = i / 8, k = f(t); const al = t, dx = P3.x - P0.x, dz = P3.z - P0.z; pts.push([P0.x + dx * (v[0] ? al : k), P0.z + dz * (v[1] ? al : k)]); } }
    else {
      const bI = Math.min(SI, (inDir % 2 ? n.hz : n.hx) + 1.5), bO = Math.min(SO, (outDir % 2 ? n.hz : n.hx) + 1.5);
      const P1 = this.point(eI, sI, eI.len - bI, lI), P2 = this.point(eO, sO, bO, lO), C = v[0] ? [P2.x, P1.z] : [P1.x, P2.z];
      for (let i = 0; i <= 10; i++) { const t = i / 10, u = 1 - t; pts.push([u * u * P1.x + 2 * u * t * C[0] + t * t * P2.x, u * u * P1.z + 2 * u * t * C[1] + t * t * P2.z]); }
      pts.push([P3.x, P3.z]);
    }
    p = this.mkPath(pts, { node: n, inDir, outDir, turn: true }); this.paths.set(key, p); return p;
  }

  // ---- where is a point?
  // On an edge: s = metres from the start node, rem = metres to the stop line ahead,
  // lat = metres right of the centre line, all for the way psi is pointing.
  where(x, z, psi) {
    for (const id in this.nodes) { const n = this.nodes[id]; if (Math.abs(x - n.x) <= n.S[0] && Math.abs(z - n.z) <= n.S[1] && this.nearArm(n, x, z)) return { node: n }; }
    let best = null, off = 4; // the street whose kerb we are furthest inside
    for (const e of this.edges) {
      const u = e.axis ? z - e.a.z : x - e.a.x, w = e.axis ? x - e.a.x : z - e.a.z;
      if (u < 0 || u > e.len || Math.abs(w) - e.hw >= off) continue;
      off = Math.abs(w) - e.hw; best = [e, u, w];
    }
    if (best) {
      const [e, u, w] = best, sense = Math.cos(psi - PSI[e.axis]) >= 0 ? 1 : -1, s = sense > 0 ? u : e.len - u;
      const lat = (e.axis ? -w : w) * sense, dest = this.dest(e, sense);
      return { edge: e, sense, dir: this.dir(e, sense), s, u, lat, rem: e.len - dest.S[e.axis] - s, dest, lane: e.lanes === 2 && lat < e.lw ? 1 : 0 };
    }
    return {};
  }
  nearArm(n, x, z) { // inside the junction box, or on one of its arms
    const dx = Math.abs(x - n.x), dz = Math.abs(z - n.z);
    return n.type === 'round' ? Math.hypot(dx, dz) < RING.outer + 3 || dx < 7 || dz < 7 : dx < n.hx + 4 || dz < n.hz + 4;
  }
  isRoad(x, z) {
    const Y = this.yard; if (Y && x > Y.x0 && x < Y.x1 && z > Y.z0 && z < Y.z1) return true;
    for (const id in this.nodes) {
      const n = this.nodes[id], dx = x - n.x, dz = z - n.z;
      if (n.type === 'round') { const r = Math.hypot(dx, dz); if (r < RING.outer) return r > RING.island; const ax = Math.abs(dx), az = Math.abs(dz), E = RING.ease, wide = (al, si, h) => { const m = mouth(h); return al < m && si >= h && si < h + E && Math.hypot(al - m, si - h - E) > E; };
        if (n.arms[dx > 0 ? 0 : 2] && wide(ax, az, n.hz) || n.arms[dz > 0 ? 1 : 3] && wide(az, ax, n.hx)) return true; continue; }
      const ax = Math.abs(dx), az = Math.abs(dz), r = 4.5;
      if (ax <= n.hx && az <= n.hz) return !(n.type === 'bend' && !n.arms[dx > 0 ? 0 : 2] && !n.arms[dz > 0 ? 1 : 3] && ax > n.hx - BEND && az > n.hz - BEND && Math.hypot(ax - n.hx + BEND, az - n.hz + BEND) > BEND);
      // rounded kerbs between two neighbouring arms
      if (ax < n.hx + r && az < n.hz + r && ax > n.hx && az > n.hz && n.arms[dx > 0 ? 0 : 2] && n.arms[dz > 0 ? 1 : 3]) return Math.hypot(ax - n.hx - r, az - n.hz - r) > r;
    }
    for (const e of this.edges) { const u = e.axis ? z - e.a.z : x - e.a.x, w = e.axis ? x - e.a.x : z - e.a.z; if (u >= 0 && u <= e.len && Math.abs(w) <= e.hw) return true; }
    return false;
  }

  // ---- signals: 'g', 'a' or 'r' for a direction of travel
  clock(n, dir, t) { return (t + n.offset + (dir % 2 ? 19 : 0)) % 38; }
  signal(n, dir, t) {
    const k = this.clock(n, dir, t);
    return k < 14 ? 'g' : k < 17 ? 'a' : 'r';
  }
  amberAge(n, dir, t) { return this.clock(n, dir, t) - 14; }

  placeParked() {
    this.parked = []; this.gaps = [];
    for (const e of this.edges) {
      if (!e.park) continue;
      const pitch = 5.95;
      for (const sense of [1, -1]) {
        const [from, to] = sense > 0 ? [e.a, e.b] : [e.b, e.a], s0 = from.S[e.axis] + 9, s1 = e.len - to.S[e.axis] - 9, slots = [];
        for (let s = s0; s < s1; s += pitch) if (!this.zebras.some((z) => z.edge === e && Math.abs(z.s - (sense > 0 ? s : e.len - s)) < 8)) slots.push({ s, full: true });
        let k = 2 + Math.floor(rnd() * 3);
        while (k < slots.length - 1) { slots[k].full = false; k += 3 + Math.floor(rnd() * 4); }
        slots.forEach((q, i) => {
          const against = e.oneway && sense !== e.oneway, flow = against ? -sense : sense;
          const p = this.point(e, sense, q.s, e.hw - 1.13);
          if (q.full) this.parked.push({ x: p.x, z: p.z, psi: PSI[this.dir(e, flow)], tint: Math.floor(rnd() * 7) });
          else if (!against && slots[i - 1]?.full && slots[i + 1]?.full && slots[i + 1].s - slots[i - 1].s < 13) this.gaps.push({ edge: e, sense, s: q.s, x: p.x, z: p.z });
        });
      }
    }
    // The test starts from a parking space with the one in front left empty.
    const g = this.start = this.gaps.find((q) => q.edge.id === 'B2C2' && q.sense > 0) || this.gaps[0], f = this.point(g.edge, g.sense, g.s + 5.95, g.edge.hw - 1.13);
    this.parked = this.parked.filter((p) => Math.hypot(p.x - f.x, p.z - f.z) > 1);
    this.gaps = this.gaps.filter((q) => q !== g);
    // On every street with two gaps or more, one gets the space in front left empty too: there you start again after a crash.
    const bay = (q) => ({ ...this.point(q.edge, q.sense, q.s, q.edge.hw - 1.13), edge: q.edge, sense: q.sense, s: q.s }); this.bays = [bay(g)];
    for (const e of this.edges) for (const sense of [1, -1]) {
      const l = this.gaps.filter((q) => q.edge === e && q.sense === sense); if (l.length < 2) continue; const q = l[0], a = this.point(e, sense, q.s + 5.95, e.hw - 1.13);
      this.parked = this.parked.filter((p) => Math.hypot(p.x - a.x, p.z - a.z) > 1); this.gaps = this.gaps.filter((o) => o !== q && !(o.edge === e && o.sense === sense && o.s - q.s > 0 && o.s - q.s < 13)); this.bays.push(bay(q));
    }
  }

  placeBuildings() {
    this.buildings = [];
    const rounds = Object.values(this.nodes).filter((n) => n.type === 'round');
    const row = (x0, z0, x1, z1, depthX, depthZ) => { // a line of houses from (x0,z0) to (x1,z1)
      const L = Math.abs(x1 - x0) + Math.abs(z1 - z0), alongX = x1 !== x0;
      for (let s = 0; s < L - 7;) {
        const w = Math.min(L - s, 11 + rnd() * 9), h = 3.6 + 3.1 * (2 + Math.floor(rnd() * 4));
        const b = alongX ? { x0: x0 + s, x1: x0 + s + w, z0: Math.min(z0, z0 + depthZ), z1: Math.max(z0, z0 + depthZ) } : { z0: z0 + s, z1: z0 + s + w, x0: Math.min(x0, x0 + depthX), x1: Math.max(x0, x0 + depthX) };
        s += w;
        const clear = rounds.every((n) => Math.hypot(n.x - Math.max(b.x0, Math.min(n.x, b.x1)), n.z - Math.max(b.z0, Math.min(n.z, b.z1))) > RING.outer + 3.5);
        if (clear) this.buildings.push({ ...b, h, tint: Math.floor(rnd() * 8) });
      }
    };
    const W = 3.6, D = 12, cols = ['A', 'B', 'C', 'D'];
    const E = (id) => this.edges.find((e) => e.id === id);
    this.blocks = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const a = cols[i], b = cols[i + 1], x0 = X[a] + E(`${a}${j}${a}${j + 1}`).hw, x1 = X[b] - E(`${b}${j}${b}${j + 1}`).hw, z0 = Z[j] + E(`${a}${j}${b}${j}`).hw, z1 = Z[j + 1] - E(`${a}${j + 1}${b}${j + 1}`).hw;
      this.blocks.push({ x0, x1, z0, z1, nodes: [`${a}${j}`, `${b}${j}`, `${b}${j + 1}`, `${a}${j + 1}`].map((n) => this.nodes[n]) });
      row(x0 + W, z0 + W, x1 - W, z0 + W, 0, D); row(x0 + W, z1 - W, x1 - W, z1 - W, 0, -D);
      row(x0 + W, z0 + W + D, x0 + W, z1 - W - D, D, 0); row(x1 - W, z0 + W + D, x1 - W, z1 - W - D, -D, 0);
    }
    const n = E('A0B0').hw + W, w = E('A0A1').hw + W;
    row(-w, -n, X.D + 4, -n, 0, -D); row(-w, Z[3] + n, X.D + 4, Z[3] + n, 0, D); row(-w, 0, -w, Z[3], -D, 0);
  }

  // ---- what the car physics needs from a track
  asTrack() {
    return { halfWidth: 1e6, barrier: 1e9, length: 1, slopeAlong: () => 0, at: () => ({ x: 0, y: 0, z: 0, psi: 0 }),
      locate: (x, z) => ({ i: 0, s: 0, lat: 0, psi: 0, grade: 0, kerb: false, y: this.isRoad(x, z) ? 0 : 0.13 }) };
  }
}
