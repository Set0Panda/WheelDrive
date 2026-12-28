// A real city from OpenStreetMap (see tools/build-city.py): streets at any angle,
// traffic that follows them, and routes. It answers the same questions as the
// practice town in js/town.js, so the rest of the game does not care which is loaded.
//
// Headings replace the town's four directions: `dir` here is an angle, psi.
import { Town, wrap } from './town.js';
import { Traffic, extra, spots } from './traffic.js';
import { Gps, near, units } from './gps.js';
import { clamp } from './input.js';
import { overlap } from './crash.js';
import { islands, kerbs, level, roadShape } from './roadshape.js';
import { TOWNS, farEnd, isTrip, others, spelled, tidy } from './places.js';

const ROADS = { castellon: 0, borriana: 8, vallduixo: 19, sagunto: 41, pucol: 45, pobla: 52, alboraya: 58, valencia: 62 }; // kilometres along the motorway
const pick = (a) => a[Math.floor(Math.random() * a.length)], CELL = 24, CYCLE = 46;
const psiOf = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);


export class City {
  constructor(d) {
    this.id = d.id; this.name = d.name; this.source = d.source; this.data = d; this.real = true; this.skip = []; this.paths = new Map(); this.buildings = []; this.zebras = [];
    const m = (v) => v / 10, pts = (l) => { const o = []; for (let i = 0; i < l.length; i += 2) o.push([l[i] / 10, l[i + 1] / 10]); return o; };
    this.box = d.box.map(m); this.bounds = d.bounds?.map((v, i) => m(v) + (i % 2 ? 30 : -30)) || /* streets run a little past the edge */ [-this.box[0], this.box[0], -this.box[1], this.box[1]]; this.paved = d.paved?.map(pts); this.sand = (d.sand || []).map(pts); this.sea = (d.sea || []).map(pts); this.shore = (d.shore || []).map(pts);
    this.nodes = []; for (let i = 0; i < d.nodes.length; i += 2) this.nodes.push({ id: i / 2, x: m(d.nodes[i]), z: m(d.nodes[i + 1]), out: [], ends: [], ban: [] });
    this.edges = d.edges.map(([a, b, name, c, one, f, back, limit, ring, ok, lw, pr, pl, left, right, line], i) => {
      const p = pts(line), cum = [0]; for (let k = 1; k < p.length; k++) cum.push(cum[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
      const n = f + back, half = n * lw / 100 / 2;
      return { id: i, i, a: this.nodes[a], b: this.nodes[b], name: d.names[name] || (c > 6 ? 'Enlace de autopista' : ''), c, oneway: one ? 1 : 0, f, back, lanes: f, limit, ring: !!ring, rural: c > 5, ok: !!ok, lw: lw / 100, half, park: [!!pr, !!pl], wr: half + (pr ? 2.15 : 0), wl: half + (pl ? 2.15 : 0), room: [m(right), m(left)], pts: p, cum, len: cum.at(-1), stops: { 1: [], '-1': [] }, zebras: [],
        x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), z0: Math.min(...p.map((q) => q[1])), z1: Math.max(...p.map((q) => q[1])) };
    });
    for (const e of this.edges) { e.hw = Math.max(e.wr, e.wl); e.a.out.push([e, 1]); if (!e.oneway) e.b.out.push([e, -1]); e.a.ends.push([e, 1]); e.b.ends.push([e, -1]); }
    for (const [f, n, t, only] of d.bans) this.nodes[n].ban.push([this.edges[f], this.edges[t], only]);
    for (const e of this.edges) for (const s of e.oneway ? [1] : [1, -1]) { const n = this.dest(e, s); if (n.ban.length && !this.exits(n, 0, e).length) n.ban = n.ban.filter((b) => b[0] !== e); } // the map leaves no legal way on
    // How far back from each junction the lanes stop: clear of the widest street that crosses.
    for (const e of this.edges) e.trim = [[e.a, 1], [e.b, -1]].map(([n, s]) => {
      const mine = this.leave(e, s); let t = 0.4; const others = n.ends.filter(([o]) => o !== e);
      for (const [o, q] of others) { const k = Math.abs(Math.sin(this.leave(o, q) - mine)), straight = Math.cos(this.leave(o, q) - mine) < -0.94; if (straight && others.length === 1) t = Math.max(t, 1); else if (k > 0.3) t = Math.max(t, o.hw / k + e.hw * 0.25 + 0.8); else t = Math.max(t, 2); }
      return Math.min(t, e.len * 0.42, 16);
    });
    for (const [i, s, at, kind, group, phase] of d.stops) { const e = this.edges[i], along = s > 0 ? m(at) : e.len - m(at); e.stops[s].push({ s: Math.min(along, e.len - e.trim[s > 0 ? 1 : 0]), kind, group, phase }); }
    this.crossing(); this.shape = roadShape(this);
    this.grid = new Map(); for (const e of this.edges) for (let i = 1; i < e.pts.length; i++) {
      const [a, b] = [e.pts[i - 1], e.pts[i]], r = e.hw + 6; for (let x = Math.floor((Math.min(a[0], b[0]) - r) / CELL); x <= (Math.max(a[0], b[0]) + r) / CELL; x++) for (let z = Math.floor((Math.min(a[1], b[1]) - r) / CELL); z <= (Math.max(a[1], b[1]) + r) / CELL; z++) { const k = x * 4096 + z; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(e, i); }
    }
    for (const [i, s0, lit] of d.zebras) {
      const e = this.edges[i], u = this.spot(e, m(s0)); if (u === null) continue; const [x, z, psi] = this.along(e, u); if (e.zebras.some((q) => Math.abs(q.s - u) < 7) || this.zebras.some((q) => Math.hypot(q.x - x, q.z - z) < 5.5)) continue;
      const q = { edge: e, s: u, x, z, psi, lit: !!lit, mid: !lit, peds: [], cool: 0 }; e.zebras.push(q); this.zebras.push(q);
      for (const k of [1, -1]) for (const t of e.stops[k]) { const a = k > 0 ? u : e.len - u; if (t.kind === 3 && Math.abs(t.s - a) < 6) { t.s = Math.max(1, a - 3.2); q.signal = t; } } // the line goes before the crossing
    }
    // Lights that belong to a crossing further along the same street than its stop line
    for (const q of this.zebras) if (q.lit && !q.signal) for (const k of [1, -1]) { const a = k > 0 ? q.s : q.edge.len - q.s, t = q.edge.stops[k].find((o) => o.kind === 3 && Math.abs(o.s - a) < 14); if (t) q.signal = t; }
    for (const q of this.zebras) if (q.lit && !q.signal) q.mid = true;
    this.settle();
    kerbs(this);
    for (const e of this.edges) for (const k of [1, -1]) { const l = e.stops[k].sort((a, b) => a.s - b.s); e.stops[k] = l.filter((q, i) => !l.slice(i + 1).some((o) => o.s - q.s < 18 && o.kind === q.kind)); }
    this.houses = d.builds.map(([lv, l]) => ({ lv, p: pts(l) })); this.green = d.green.map(pts); this.water = d.water.map(pts); this.walk = d.walk.map(pts); this.blocks(); this.isles = islands(this); this.landings(); this.trees = pts(d.trees).filter(([x, z]) => !this.isRoad(x, z, 0.6) && !this.inHouse(x, z));
    this.places = Object.fromEntries(d.places.map(([name, kind, e, s], i) => [`p${i}`, [spelled(name), tidy(/^(El Grau|Borriana|Town centre)/.test(kind) ? kind : `${kind}: ${name}`), this.edges[e], m(s)]]).filter(([, p]) => p[1]));
    if (d.gate) { /* the other carriageway of the same motorway leads out too */ // the street that leaves the map for the motorway, the one you come back in on, and everywhere it leads
      const [out, os, into, is] = d.gate, e = this.edges[out], far = farEnd(d.id), at = os > 0 ? e.len - 11 : 11, km = this.kms = ROADS[d.id], short = (o) => TOWNS[o].short || TOWNS[o].name;
      this.way = { edge: e, sense: os, into: this.edges[into], is, more: this.edges.filter((o) => o.c > 6 && o.oneway && o !== e && o.name === e.name && o.name && !o.b.ends.some(([q]) => q !== o)), mid: Object.keys(this.places).find((k) => /^Town/.test(this.places[k][1])) || Object.keys(this.places)[0] };
      this.places = { ...this.places, ...Object.fromEntries(others(d.id).map((o) => [`to_${o}`, [`${short(o)} por la autopista`, `${TOWNS[o].name}, by motorway (${Math.abs(ROADS[o] - km)} km)`, e, at]])), round: [`${short(far)} por la autopista`, `${TOWNS[far].name} and back, by motorway (${2 * Math.abs(ROADS[far] - km)} km)`, e, at] };
    }
    this.driven(); this.trees = this.trees.filter(([x, z]) => this.clear(x, z, 1.4)); this.placeParked(); this.start = this.findStart(d.start.map(m));
  }

  // Where the two directions of an avenue change sides they cross each other. With no lights or signs there, whoever bears left gives way, and gets a sign that says so.
  crossing() {
    for (const n of this.nodes) { if (n.ends.length < 4) continue; const P = [];
      for (const [e, k] of n.ends) { const s = -k; if (!e.ok || e.ring || e.len < 12 || e.oneway && s !== e.oneway || e.stops[s].some((q) => e.len - q.s < 30)) continue; const o = this.exits(n, 0, e).map(([h, q, d]) => [Math.abs(wrap(h - this.dir(e, s))), q, d]).sort((a, b) => a[0] - b[0])[0]; if (o && o[0] < 0.9) P.push(this.turnPath(this.lanePath(e, s, 0), this.lanePath(o[1], o[2], 0))); }
      for (const a of P) for (const b of P) if (a.rel > b.rel + 0.05 && a.to.edge !== b.to.edge && Math.cos(a.from.psi1 - b.from.psi1) < -0.8 && this.meet(a, b) && !a.from.edge.stops[a.from.sense].some((q) => q.made)) { this.apart(a, b); const e = a.from.edge; e.stops[a.from.sense].push({ s: e.len - e.trim[a.from.sense > 0 ? 1 : 0], kind: 2, made: true }); } }
  }
  // Moves the ends of both lanes back until a car waiting there is out of the other's way.
  apart(a, b) {
    const ways = (p) => { const E = p.from.edge, s = p.from.sense, o = p.to.edge, q = p.to.sense, l = []; for (let i = 0; i < this.count(E, s); i++) { const from = this.lanePath(E, s, i), to = this.lanePath(o, q, Math.min(i, this.count(o, q) - 1)); l.push(...this.turnPath(from, to).pts, ...to.pts.slice(0, 1)); } return l; };
    for (let k = 0; k < 14; k++) { let moved = false; for (const [p, o] of [[a, b], [b, a]]) { const E = p.from.edge, s = p.from.sense, j = s > 0 ? 1 : 0, W = ways(o); let d = Infinity; for (let i = 0; i < this.count(E, s); i++) { const [x, z] = this.lanePath(E, s, i).pts.at(-1); for (const [u, w] of W) d = Math.min(d, Math.hypot(u - x, w - z)); } if (d < 2.7 && E.trim[j] < Math.min(E.len * 0.5, 24)) { E.trim[j] += 1; moved = true; } } this.paths.clear(); if (!moved) break; }
  }
  meet(a, b) { return a.pts.some(([x, z]) => b.pts.some(([u, w]) => Math.hypot(x - u, z - w) < 1.9)); }

  over(w) { const G = this.way; return !!G && (w?.edge === G.edge && w.sense === G.sense || G.more.includes(w?.edge) && w.sense === w.edge.oneway) && w.rem < (w.edge.c > 5 ? 70 : 13) ? { out: this.id, w } : null; } // left the city by the street to the motorway
  // Where a car that comes off the motorway carries on: the same place in its lane, `off` metres right of the middle of it.
  enter(lane, off) { const G = this.way, e = G.into, k = Math.min(lane, this.count(e, G.is) - 1); return this.point(e, G.is, clamp(e.len * 0.3, 12, 40), this.laneLat(e, k) + clamp(off, -1, 1)); }
  get entry() { const G = this.way; return this.point(G.into, G.is, 12, this.laneLat(G.into, 0)); }

  // Is the place `u` metres along street e in the middle of a street that crosses it?
  crossed(e, u, lo = -0.75, hi = 0.75) {
    const [x, z, psi] = this.along(e, clamp(u, 0, e.len)), over = u < 0 ? u : Math.max(0, u - e.len); // past the end: straight on
    for (const f of [lo, (lo + hi) / 2, hi]) { const l = f * e.half, X = x - Math.cos(psi) * l + Math.sin(psi) * over, Z = z + Math.sin(psi) * l + Math.cos(psi) * over; if (this.others(e, X, Z, psi, -0.15).some((a) => a > 0.42)) return true; } return false;
  }
  // The other streets with asphalt at that point: for each the sine of the angle it makes with heading psi.
  others(e, x, z, psi, more = 0) {
    const l = this.near(x, z), o = []; for (let j = 0; j < l.length; j += 2) { const q = l[j]; if (q === e) continue; const a = q.pts[l[j + 1] - 1], b = q.pts[l[j + 1]], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1e-6, t = ((x - a[0]) * ex + (z - a[1]) * ez) / L; if (t < 0 || t > L) continue; const w = ((x - a[0]) * ez - (z - a[1]) * ex) / L; if (Math.abs(w) < q.half + more) o.push(Math.abs(Math.sin(psi - Math.atan2(ex, ez)))); } return o;
  }
  // The nearest place for a zebra crossing that is clear of the junction; null when the street is too short for one.
  spot(e, u) {
    const free = (v) => v > 2 && v < e.len - 2 && ![-1.9, 0, 1.9].some((k) => this.crossed(e, v + k, -0.6, 0.6)); u = clamp(u, 0, e.len); if (free(u)) return u;
    for (let d = 0.5; d < 13; d += 0.5) { const l = [u + d, u - d].filter(free); if (l.length) return l[0]; } return e.c > 5 ? u : null;
  }
  // The map often has a light's or a sign's point in the middle of the junction, or far back from it. The line belongs just before
  // the street that crosses, or before the zebra; a light with neither is one for pedestrians, so it gets its crossing.
  settle() {
    for (const e of this.edges) for (const k of e.oneway ? [1] : [1, -1]) {
      const start = e.trim[k > 0 ? 0 : 1] + 1.5, L = k > 0 ? [0.05, 0.85] : [-0.85, -0.05], [lo, hi] = e.oneway ? [-0.85, 0.85] : L, at = (s) => (k > 0 ? s : e.len - s), hit = (s) => this.crossed(e, at(s), lo, hi), zebra = (a, b) => e.zebras.find((z) => { const d = at(z.s); return d > a && d < b; });
      if (e.stops[k].some((q) => q.kind === 3)) e.stops[k] = e.stops[k].filter((q) => q.kind === 3 || !e.stops[k].some((o) => o.kind === 3 && Math.abs(o.s - q.s) < 18)); // the lights rule there
      for (const q of e.stops[k]) {
        let s = Math.min(q.s, e.len - 0.3); const own = zebra(s - 2.6, s + 7);
        if (own) s = at(own.s) - 3.2; else if (!hit(s) && q.kind === 3) { // look ahead for what the light is for
          let d = 0; while (d < 34 && s + d < e.len + 14 && !hit(s + d)) d += 0.5; const z = zebra(s, s + d), n = this.dest(e, k), end = s + d >= e.len + 14 || d >= 34;
          if (z && at(z.s) - s < 24) s = at(z.s) - 3.2; else if (!end && d > 4 && s + d < e.len + 4 && d < 23) s = Math.min(e.len - 0.3, s + d - 1.6);
          else if ((end || d >= 23) && !e.rural && e.c > 0 && !n.ends.some(([o]) => o !== e && o.zebras.some((z_) => Math.hypot(z_.x - n.x, z_.z - n.z) < 12 && e.len - s < 14))) {
            const c = this.spot(e, at(Math.min(s + 3.2, e.len - 3))); if (c !== null && Math.abs(at(c) - s - 3.2) < 6 && !this.zebras.some((o) => Math.hypot(o.x - this.along(e, c)[0], o.z - this.along(e, c)[1]) < 9)) { const [x, z_, psi] = this.along(e, c), o = { edge: e, s: c, x, z: z_, psi, lit: true, mid: false, peds: [], cool: 0, signal: q }; e.zebras.push(o); this.zebras.push(o); s = at(c) - 3.2; }
          }
        }
        let d = 0; while (d < 16 && s - d > start && (hit(s - d) || hit(s - d + 0.8))) d += 0.4; s -= d; const z = zebra(s - 2.6, s + 2.6); if (z) s = at(z.s) - 3.2;
        q.bare = hit(s); q.s = clamp(s, Math.min(start, e.len / 2), e.len - 0.3); // bare: no room for a line
      }
    }
  }

  // ---- geometry along a street
  seg(e, u) { let i = 1; while (i < e.cum.length - 1 && e.cum[i] < u) i++; return i; }
  along(e, u) { const i = this.seg(e, u), a = e.pts[i - 1], b = e.pts[i], t = (u - e.cum[i - 1]) / Math.max(1e-6, e.cum[i] - e.cum[i - 1]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, psiOf(a, b)]; }
  leave(e, end) { const r = Math.min(e.len, 9), [x, z] = this.along(e, end > 0 ? r : e.len - r), n = end > 0 ? e.pts[0] : e.pts.at(-1); return Math.atan2(x - n[0], z - n[1]); } // heading away from that end
  point(e, sense, s, lat) { const [x, z, q] = this.along(e, sense > 0 ? s : e.len - s), psi = sense > 0 ? q : wrap(q + Math.PI); return { x: x - Math.cos(psi) * lat, z: z + Math.sin(psi) * lat, psi }; }
  count(e, sense) { return sense > 0 ? e.f : e.back || e.f; }
  laneLat(e, k) { return ((e.f + e.back) / 2 - k - 0.5) * e.lw; }
  dir(e, sense) { return sense > 0 ? psiOf(...e.pts.slice(-2)) : psiOf(e.pts[1], e.pts[0]); } // heading on arrival
  dest(e, sense) { return sense > 0 ? e.b : e.a; }
  limitAt(e) { return e.limit; }
  exits(n, inDir, from) { // [heading out, street, sense]
    const l = n.out.filter(([e, s]) => e.ok && !(from && e === from)), only = from && n.ban.filter((b) => b[0] === from && b[2]);
    return l.filter(([e]) => !from || (only.length ? only.some((b) => b[1] === e) : !n.ban.some((b) => b[0] === from && b[1] === e))).map(([e, s]) => [this.leave(e, s), e, s]);
  }

  blocks() { const G = this.plots = new Map(); for (const h of this.houses) { const xs = h.p.map((q) => q[0]), zs = h.p.map((q) => q[1]); for (let i = Math.floor((Math.min(...xs) - 1) / 32); i <= (Math.max(...xs) + 1) / 32; i++) for (let j = Math.floor((Math.min(...zs) - 1) / 32); j <= (Math.max(...zs) + 1) / 32; j++) { const k = i * 8192 + j; if (!G.has(k)) G.set(k, []); G.get(k).push(h.p); } } }
  // Where each crossing really ends, on both sides (1 is right of the street's own direction): how far the kerb is, whether a pavement or
  // only a traffic island lies behind it, and which crossing carries on from that island. A crossing that leads nowhere is not used.
  landings() {
    const at = (q, l) => [q.x - Math.cos(q.psi) * l, q.z + Math.sin(q.psi) * l], road = (q, l) => this.isRoad(...at(q, l));
    for (const q of this.zebras) { q.land = {}; for (const s of [1, -1]) {
      const half = s > 0 ? q.edge.wr : q.edge.wl; let d = Math.max(0.5, half - 1.5); while (d < half + 5 && (road(q, s * d) || road(q, s * (d + 0.35)))) d += 0.15; if (d >= half + 5) { q.land[s] = { d: half, none: true }; continue; }
      let wide = 0.35; while (wide < 7 && !road(q, s * (d + wide))) wide += 0.25; const [x, z] = at(q, s * (d + Math.min(0.9, wide / 2)));
      q.land[s] = { d, x, z, wide, isle: wide < 7 || [0.6, 1.2, 2, 3].some((l) => this.isle(...at(q, s * (d + l)))), none: this.inHouse(x, z) };
    } }
    for (const q of this.zebras) for (const s of [1, -1]) { const l = q.land[s]; if (!l.isle || l.none) continue; let best = 15;
      for (const o of this.zebras) if (o !== q && Math.hypot(o.x - l.x, o.z - l.z) < 30) for (const k of [1, -1]) { const m = o.land[k], f = o.land[-k]; if (!m.isle || m.none || f.x === undefined) continue; const g = Math.hypot(m.x - l.x, m.z - l.z), on = (f.x - l.x) * (l.x - q.x) + (f.z - l.z) * (l.z - q.z); if (g < best && on > 0 && [0.25, 0.5, 0.75].every((t) => !this.isRoad(l.x + (m.x - l.x) * t, l.z + (m.z - l.z) * t))) { best = g; l.next = [o, k]; } } }
    const leads = (q, s, n) => { const l = q.land[s]; return !l.none && (!l.isle || n < 4 && !!l.next && leads(l.next[0], -l.next[1], n + 1)); };
    for (const q of this.zebras) q.open = leads(q, 1, 0) && leads(q, -1, 0);
  }
  isle(x, z) { this.spots ??= new Map(this.isles.flatMap((q, n) => q.cells.map(([i, j]) => [(i + 16384) * 32768 + j + 16384, n + 1]))); return this.spots.get((Math.floor(x) + 16384) * 32768 + Math.floor(z) + 16384) || 0; } // which traffic island this is, 0 for none
  inHouse(x, z) { return (this.plots.get(Math.floor(x / 32) * 8192 + Math.floor(z / 32)) || []).some((p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }); }
  // Metres from the edge of a street as it is laid out (negative: on it), and its heading there.
  beside(e, x, z) { let d = Infinity, h = 0; for (let i = 1; i < e.pts.length; i++) { const p = e.pts[i - 1], q = e.pts[i], dx = q[0] - p[0], dz = q[1] - p[1], t = clamp(((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), g = Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z); if (g < d) { d = g; h = Math.atan2(dx, dz); } } return [d - e.hw, h]; }
  // Can a post for street e stand here: off the asphalt, not on a thin tip between two roads, not in a wall, and not beside another street that runs the same way?
  verge(x, z, e, more = 0.4, must = false) {
    if (must) return !this.isRoad(x, z, 0.2) && this.clear(x, z, 1.15) && !this.inHouse(x, z); /* a STOP or give-way sign with no better place */
    if (this.isRoad(x, z, more) || !this.clear(x, z, 1.35) || this.inHouse(x, z)) return false; let n = 0; for (let i = 0; i < 16; i++) if (this.isRoad(x + Math.sin(i * Math.PI / 8) * 2.5, z + Math.cos(i * Math.PI / 8) * 2.5)) n++; if (n > 10) return false; if (!e) return true;
    const [d, h] = this.beside(e, x, z); if (d > 3) return false; const l = this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || [], seen = new Set([e]);
    for (let i = 0; i < l.length; i += 2) { const o = l[i]; if (seen.has(o)) continue; seen.add(o); const [g, r] = this.beside(o, x, z); if (g < d - 0.2 && Math.abs(Math.cos(r - h)) > 0.72 && ![o.a, o.b].some((q) => (q === e.a || q === e.b) && q.ends.length < 3)) return false; }
    return true;
  }

  // Every line a car can drive, as points, so that nothing solid is put in the way.
  driven() {
    const G = this.lines = new Map(), mark = (p) => { for (let i = 1; i < p.pts.length; i++) { const a = p.pts[i - 1], b = p.pts[i], n = Math.max(1, Math.ceil((p.cum[i] - p.cum[i - 1]) / 1.2)); for (let j = 0; j <= n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, z = a[1] + (b[1] - a[1]) * j / n, k = Math.floor(x / 4) * 8192 + Math.floor(z / 4); if (!G.has(k)) G.set(k, []); G.get(k).push(x, z); } } };
    for (const e of this.edges) for (const s of e.oneway ? [1] : [1, -1]) for (let l = 0; l < this.count(e, s); l++) { const p = this.lanePath(e, s, l); mark(p); const n = this.dest(e, s); for (const [, o, q] of this.exits(n, 0, e)) { const r = wrap(this.leave(o, q) - p.psi1), M = this.count(o, q); mark(this.turnPath(p, this.lanePath(o, q, r > 0.6 ? M - 1 : r < -0.6 ? 0 : Math.min(l, M - 1)))); } }
  }
  clear(x, z, r) { const i = Math.floor(x / 4), j = Math.floor(z / 4); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = this.lines.get((i + a) * 8192 + j + b); if (l) for (let k = 0; k < l.length; k += 2) if (Math.hypot(l[k] - x, l[k + 1] - z) < r) return false; } return true; }

  mkPath(pts, o) { return Town.prototype.mkPath.call(this, pts, o); }
  lanePath(e, sense, lane) {
    const key = `${e.i},${sense},${lane}`; let p = this.paths.get(key); if (p) return p;
    const [t0, t1] = sense > 0 ? e.trim : [e.trim[1], e.trim[0]], lat = this.laneLat(e, lane), at = [t0]; for (const c of e.cum) { const s = sense > 0 ? c : e.len - c; if (s > t0 + 0.5 && s < e.len - t1 - 0.5) at.push(s); } at.sort((a, b) => a - b); at.push(Math.max(t0 + 0.2, e.len - t1));
    const P = at.map((s, i) => { const a = this.point(e, sense, Math.max(0, s - 0.05), 0), b = this.point(e, sense, Math.min(e.len, s + 0.05), 0), psi = i === 0 ? b.psi : i === at.length - 1 ? a.psi : a.psi + wrap(b.psi - a.psi) / 2, k = lat / Math.max(0.6, Math.cos(wrap(b.psi - a.psi) / 2) || 1), c = this.point(e, sense, s, 0); return [c.x - Math.cos(psi) * k, c.z + Math.sin(psi) * k]; });
    p = this.mkPath(P, { edge: e, sense, lane, s0: t0, psi0: psiOf(P[0], P[1]), psi1: psiOf(P.at(-2), P.at(-1)) }); this.paths.set(key, p); return p;
  }
  turnPath(p, q) { // from the end of one lane to the start of the next
    const key = `${p.edge.i},${p.sense},${p.lane}>${q.edge.i},${q.sense},${q.lane}`; let t = this.paths.get(key); if (t) return t;
    const a = p.pts.at(-1), b = q.pts[0], d = Math.hypot(b[0] - a[0], b[1] - a[1]), s0 = Math.sin(p.psi1), c0 = Math.cos(p.psi1), s1 = Math.sin(q.psi0), c1 = Math.cos(q.psi0), D = s0 * c1 - c0 * s1, X = b[0] - a[0], Y = b[1] - a[1], U = (X * c1 - Y * s1) / D, V = (Y * s0 - X * c0) / D * -1, arc = Math.abs(D) > 0.35 && U > 0.5 && V > 0.5 && U < d * 1.6 && V < d * 1.6, k = arc ? U * 0.6 : d * 0.38, m = arc ? V * 0.6 : k, c = [a[0] + s0 * k, a[1] + c0 * k], f = [b[0] - s1 * m, b[1] - c1 * m], P = [];
    const n = Math.max(2, Math.min(10, Math.ceil(d / 1.5))); for (let i = 0; i <= n; i++) { const v = i / n, u = 1 - v; P.push([0, 1].map((j) => u * u * u * a[j] + 3 * u * u * v * c[j] + 3 * u * v * v * f[j] + v * v * v * b[j])); }
    t = this.mkPath(P, { node: this.dest(p.edge, p.sense), from: p, to: q, turn: true, rel: wrap(q.psi0 - p.psi1) }); t.len = Math.max(t.len, 0.05); this.paths.set(key, t); return t;
  }

  // ---- where is a point?
  near(x, z) { return this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || []; }
  where(x, z, psi, had) {
    const l = this.near(x, z); let best = null, score = 6;
    for (let j = 0; j < l.length; j += 2) {
      const e = l[j], i = l[j + 1], a = e.pts[i - 1], b = e.pts[i], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1e-6, t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / L / L, 0, 1), dx = x - a[0] - ex * t, dz = z - a[1] - ez * t, d = Math.hypot(dx, dz), h = Math.atan2(ex, ez), c = Math.cos(psi - h);
      const q = Math.max(0, d - e.half) + d * 0.15 + (1 - (e.oneway ? Math.max(c, Math.abs(c) * 0.55) : Math.abs(c))) * 4 - (had === e ? 0.8 : 0) + (e.ok ? 0 : 0.7);
      if (q < score) { score = q; best = [e, e.cum[i - 1] + L * t, (ez * dx - ex * dz) / L, h]; }
    }
    if (!best) return {};
    const [e, u, w, h] = best, sense = Math.cos(psi - h) >= 0 ? 1 : -1, s = sense > 0 ? u : e.len - u, lat = -w * sense, dest = this.dest(e, sense), lane = clamp(Math.floor((e.half - lat) / e.lw), 0, this.count(e, sense) - 1);
    return { edge: e, sense, dir: this.dir(e, sense), psi: sense > 0 ? h : wrap(h + Math.PI), s, u, lat, rem: e.len - e.trim[sense > 0 ? 1 : 0] - s, dest, lane };
  }
  isRoad(x, z, more = 0) { return this.shape.at(x, z) >= (more ? level(more) : 0.5); }

  // ---- lights: two phases, with a moment of red for everyone in between
  clock(q, t, phase = q.phase) { return (t + q.group * 13.7 + (this.skip[q.group] || 0) + phase * CYCLE / 2) % CYCLE; } // skip: green time cut short because nobody was using it
  light(q, t) { const c = this.clock(q, t); return c < 17.5 ? 'g' : c < 20.5 ? 'a' : 'r'; }

  placeParked() {
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; this.parked = []; this.gaps = [];
    for (const e of this.edges) for (const [i, side] of [[0, 1], [1, -1]]) {
      if (!e.park[i]) continue; const lat = side * (e.half + 1.15), from = e.trim[0] + 6, to = e.len - e.trim[1] - 6;
      for (let s = from; s < to; s += 5.7) {
        if (rnd() < 0.24 || e.zebras.some((q) => Math.abs(q.s - s) < 7.5)) continue; const p = this.point(e, 1, s, lat);
        if (this.isParkedClash(p, e) || ![-2.1, -1, 0, 1, 2.1].every((o) => this.clear(p.x + Math.sin(p.psi) * o, p.z + Math.cos(p.psi) * o, Math.min(2.2, 1 + e.lw / 2)))) continue; /* buses need the room too */ this.parked.push({ x: p.x, z: p.z, psi: side > 0 || e.oneway ? p.psi : wrap(p.psi + Math.PI), tint: Math.floor(rnd() * 7) });
      }
    }
  }
  isParkedClash(p, me) { const l = this.near(p.x, p.z); for (let j = 0; j < l.length; j += 2) { const e = l[j]; if (e === me) continue; const a = e.pts[l[j + 1] - 1], b = e.pts[l[j + 1]], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1e-6, t = clamp(((p.x - a[0]) * ex + (p.z - a[1]) * ez) / L / L, 0, 1); if (Math.hypot(p.x - a[0] - ex * t, p.z - a[1] - ez * t) < e.half + 2.4) return true; } return false; }

  findStart([x, z]) { // a long ordinary street close to the middle
    const l = this.edges.filter((e) => e.ok && !e.ring && e.len > 60 && e.c >= 1 && e.c <= 4).map((e) => { const [px, pz] = this.along(e, e.len / 2); return [Math.hypot(px - x, pz - z), e]; }).sort((a, b) => a[0] - b[0]);
    const e = l[0][1]; return { edge: e, sense: 1, s: Math.min(e.len * 0.4, 40) };
  }
  asTrack() { return { halfWidth: 1e6, barrier: 1e9, length: 1, slopeAlong: () => 0, at: () => ({ x: 0, y: 0, z: 0, psi: 0 }), locate: (x, z) => ({ i: 0, s: 0, lat: 0, psi: 0, grade: 0, kerb: false, y: this.floor(x, z) }) }; }
  floor(x, z) { const v = this.shape.at(x, z); return v > 0.62 ? 0 : 0.12 * this.shape.curb(x, z) * Math.min(1, (0.62 - v) / 0.24); } // how high the ground is: the pavements are raised
}

// ---- traffic: only the streets around the player are busy
const tight = (e) => !e.oneway && e.wl + e.wr < 5.8; // two buses would never get past each other here
export class CityTraffic extends Traffic {
  fit = new Map(); grid = null;
  setCount(n) { super.setCount(n ? Math.min(40, Math.round(n * 1.5)) : 0); this.count = n; }
  get wanted() { return this.count ? Math.min(40, Math.round(this.count * 1.5)) : 0; }

  spawn(c) {
    if (c.src) { c.gone = true; return; } if (c.rest > this.time && c.rest < this.time + 2) return; // no room for it a moment ago
    let found = false; const T = this.town, P = this.player, now = performance.now();
    if (!this.pool || now - this.poolT > 1500) { this.poolT = now; this.pool = T.edges.filter((e) => e.ok && e.len > 18 && Math.hypot(clamp(P.x, e.x0, e.x1) - P.x, clamp(P.z, e.z0, e.z1) - P.z) < 210); }
    const most = c.bus ? 240 : 50; for (let tries = 0; tries < most || !c.path && tries < 500; tries++) { // a bus needs a wide street, and there may be none close by
      const e = pick(this.pool.length && tries < most - 5 ? this.pool : T.edges), sense = e.oneway || pick([1, -1]); if (e.c < 1 && (c.bus || Math.random() < 0.7) || c.bus && tight(e) || !e.ok || e.rural && (c.rider || c.bus)) continue; const path = T.lanePath(e, sense, c.rider || c.bus ? 0 : Math.floor(Math.random() * T.count(e, sense))); if (c.bus && tries < most - 5 && !(this.fits(path) && this.busOut([0, e, sense]))) continue; const s = Math.random() * Math.max(0, path.len - 8);
      Object.assign(c, { loose: null, hazard: false, ease: 0, repaired: true, path, s, v: 4, a: 0, stuck: 0, waited: 0, ind: 0, next: null, q: null, pass: null, back: null, served: null, dwell: 0, side: 0, nx: 0, nz: 0, halt: null }); this.place(c);
      const d = Math.hypot(c.x - P.x, c.z - P.z); if (d > (P.v > 0 || tries > 30 ? 85 : 45) && d < (c.rider ? 190 : 260) && this.movers.every((o) => o === c || Math.hypot(o.x - c.x, o.z - c.z) > 13 + extra(o) + extra(c)) && !this.hz.vans.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 26 + extra(c))) { found = true; break; }
    }
    if (!found) { // the streets round here are full or too few: it waits far away, and tries again in a second
      let far = null, most = 0; for (const e of T.edges) { if (!e.ok || e.len < 18) continue; const d = Math.hypot(e.x0 - P.x, e.z0 - P.z); if (d > most) { most = d; far = e; } }
      if (far) { c.path = T.lanePath(far, 1, 0); c.s = 0; this.place(c); } c.x = P.x + 3000 + (c.id + (c.rider ? 100 : 0)) * 40; c.z = P.z + 3000; c.v = 0; c.rest = this.time + 0.7 + Math.random() * 0.6;
    } else c.rest = 0;
    this.plan(c); c.w = found ? this.on(c) : null;
  }
  on(c) { const p = c.path; if (p.turn) return { node: p.node, turn: p }; const s = p.s0 + c.s, e = p.edge; return { edge: e, sense: p.sense, s, u: p.sense > 0 ? s : e.len - s, rem: p.len - c.s, dest: this.town.dest(e, p.sense), dir: p.psi1, lane: p.lane }; }

  // Junctions here are often chains of very short streets, so cars know their way for the next 45 m.
  plan(c) {
    if (c.next == null || !c.q) c.q = []; else if (c.q[0] === c.path) c.q.shift(); let len = c.q.reduce((s, p) => s + p.len, 0);
    while (len < 45 && c.q.length < 16) { const p = this.follow(c.q.at(-1) || c.path, c.bus, c.rider); if (!p) break; c.q.push(p); len += p.len; }
    c.next = c.q[0] || null; c.rel = c.next?.turn ? c.next.rel : 0; // to the left is positive
  }
  // Does a bus get along this street, or round this corner, without touching the parked cars?
  fits(path, before = null, after = null) {
    const key = `${before?.edge.i},${before?.sense},${before?.lane}|${path.edge?.i},${path.sense},${path.lane}|${after?.edge.i},${after?.sense},${after?.lane}`, had = this.fit.get(key); if (had !== undefined) return had;
    if (!this.grid) { this.grid = new Map(); for (const q of this.town.parked) { const k = `${Math.floor(q.x / 12)},${Math.floor(q.z / 12)}`; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(q); } }
    const c = { bus: true, hl: 5, hw: 1.25, path, back: before ? [before] : null, next: after }; let ok = true;
    for (let s = 0; ok && s <= path.len; s += 1.5) { c.s = s; const me = this.body(c, this.pose(c), 0.2), i = Math.floor(me.x / 12), j = Math.floor(me.z / 12); for (let a = -1; ok && a < 2; a++) for (let b = -1; ok && b < 2; b++) for (const q of this.grid.get(`${i + a},${j + b}`) || []) if (overlap(me, this.body(q))) { ok = false; break; } }
    this.fit.set(key, ok); return ok;
  }
  busOut([, e, s]) { const key = `out${e.i},${s}`; let ok = this.fit.get(key); if (ok === undefined) { const T = this.town, p = T.lanePath(e, s, 0); this.fit.set(key, ok = T.exits(T.dest(e, s), 0, e).some((o) => !o[1].rural && this.busCan(p, o))); } return ok; } // and can it leave that street again?
  busCan(p, o) { const T = this.town, M = T.count(o[1], o[2]), r = wrap(o[0] - p.psi1), q = T.lanePath(o[1], o[2], r > 0.6 ? M - 1 : r < -0.6 ? 0 : Math.min(p.lane, M - 1)), t = T.turnPath(p, q); return this.fits(t, p, q) && this.fits(q, t.len > 3 ? { ...t, edge: p.edge, sense: p.sense, lane: p.lane } : p); }
  follow(p, bus, rider) {
    const T = this.town; if (p.turn) return p.to;
    const n = T.dest(p.edge, p.sense), any = T.exits(n, 0, p.edge), town = bus || rider ? any.filter((o) => !o[1].rural) : any, all = town.length ? town : any; if (!all.length) return null;
    const N = T.count(p.edge, p.sense), rel = (o) => wrap(o[0] - p.psi1), fit = all.filter((o) => { const r = rel(o); return N === 1 || !(r < -0.6 && p.lane === N - 1 && all.some((q) => rel(q) > -0.6)) && !(r > 0.6 && p.lane === 0 && all.some((q) => rel(q) < 0.6)); });
    const wide = bus ? (fit.length ? fit : all).filter((o) => o[1].c >= 1 && !tight(o[1]) && Math.abs(rel(o)) < 1.9) : [], easy = wide.filter((o) => this.busCan(p, o) && this.busOut(o)); if (bus && !easy.length) { const l = all.filter((o) => this.busCan(p, o)), m = l.filter((o) => this.busOut(o)); easy.push(...(m.length ? m : l)); }
    const weigh = (easy.length ? easy : wide.length ? wide : fit.length ? fit : all).flatMap((o) => Array(1 + o[1].c * 2 + (Math.abs(rel(o)) < 0.5 ? (bus ? 20 : 3) : 0)).fill(o)), [, e, s] = pick(weigh), r = rel([wrap(T.leave(e, s))]), M = T.count(e, s), lane = r > 0.6 ? M - 1 : r < -0.6 ? 0 : Math.min(p.lane, M - 1);
    return T.turnPath(p, T.lanePath(e, s, lane));
  }

  rank(e) { return e.ring ? 9 : e.c; }
  mayEnter(c) {
    const T = this.town, p = c.path, t = c.next, n = t?.node; if (!n) return true; if (n.ends.length < 3) return true; const lit = p.edge.stops[p.sense].some((q) => q.kind === 3), mine = this.rank(p.edge) - (p.edge.stops[p.sense].some((q) => q.kind < 3) ? 6 : 0);
    const cross = (path, s) => { for (let i = 0; i <= 6; i++) { const [x, z] = this.sample(path, s + (path.len - s) * i / 6); for (let j = 1; j <= 6; j++) { const [a, b] = this.sample(t, t.len * j / 6); if (Math.hypot(a - x, b - z) < 2.3) return true; } } return false; };
    for (const b of this.movers) { if (b === c || b.path.node !== n || b.path.from.edge === p.edge || c.stuck >= 14 && b.stuck > 4) continue; /* one that is really stuck does not hold everyone up */ if (cross(b.path, b.s)) return false; }
    const P = this.player; if (P.v > 0.5 && Math.hypot(P.x - n.x, P.z - n.z) < 7 && P.w?.edge !== p.edge) return false;
    if (Math.abs(c.rel) > 0.5 && P.v > 0.5 && c.stuck < 7) { const dx = P.x - c.x, dz = P.z - c.z, f = dx * Math.sin(c.psi) + dz * Math.cos(c.psi); if (f > -9 && f < 13 && Math.abs(dx * Math.cos(c.psi) - dz * Math.sin(c.psi)) < 6 && Math.cos(P.psi - c.psi) > 0) return false; } // never turn side by side with you
    if (c.stuck < 7) for (const b of this.bodies()) {
      if (b === c || !b.w?.edge || b.w.dest !== n || b.w.edge === p.edge || b.v < 0.8) continue; const theirs = this.rank(b.w.edge) - (b.w.edge.stops[b.w.sense].some((q) => q.kind < 3) ? 6 : 0), side = wrap(b.w.dir - p.psi1);
      const facing = Math.abs(side) > 2.4 && Math.abs(c.rel) < 1 && (b === P ? T.exits(n, 0, b.w.edge) : [1]).some((o) => { const q = b === P ? T.turnPath(T.lanePath(b.w.edge, b.w.sense, Math.min(b.w.lane || 0, T.count(b.w.edge, b.w.sense) - 1)), T.lanePath(o[1], o[2], 0)) : b.next; return q?.turn && Math.abs(q.rel) < 0.9 && q.rel < c.rel - 0.05 && T.meet(t, q); }); /* oncoming, straight on like us, but the two ways cross: whoever bears left waits */
      const prior = facing || (lit ? Math.abs(side) > 2.4 && c.rel > 0.6 : theirs > mine || theirs === mine && (side > 0.5 && side < 2.6 || Math.abs(side) >= 2.6 && c.rel > 0.6)); // from the right, or straight on when we turn left
      if (prior && (b.w.rem + 3) / b.v < 3.6 && !(b.next?.turn && !cross(b.next, 0))) return false;
    }
    const [x, z] = t.pts.at(-1), h = t.to.psi0; for (const b of this.bodies()) { if (b === c || b.v > 2) continue; const dx = b.x - x, dz = b.z - z, f = dx * Math.sin(h) + dz * Math.cos(h); if (f > -2 && f < 5.5 + extra(b) + extra(c) * 2 && Math.abs(dx * Math.cos(h) - dz * Math.sin(h)) < 1.5) return false; } // do not block the junction
    return true;
  }

  knocked(c, dt) { super.knocked(c, dt); if (!c.loose && c.path) c.w = this.on(c); }

  drive(c, dt) {
    if (c.loose) { this.knocked(c, dt); return; }
    const T = this.town, P = this.player, away = Math.hypot(c.x - P.x, c.z - P.z); if (away > 310 || !c.next || (c.stuck > 40 && away > 70) || !Number.isFinite(c.x)) { if (away > 60 || !c.next && away > 40) { this.spawn(c); return; } }
    const turnV = (t) => { const a = Math.abs(t.rel); return a < 0.35 ? 11 : a < 0.8 ? 6.6 : 4.2; }; const x0 = extra(c); let vt = c.bus && c.path.turn ? 4.2 : 14, stop = Math.min(this.round(c), this.halt(c, dt));
    // Go through the streets and turns ahead: d is how far off each one starts.
    let d = -c.s, firm = 2.2; const seen = 9 + c.v * c.v / 3.2; for (const p of [c.path, ...c.q]) {
      if (d > seen) break; const to = Math.max(0, d), slow = (v) => { vt = Math.min(vt, Math.sqrt(v * v + 3.2 * to)); };
      if (p.turn) slow(turnV(p)); else {
        const e = p.edge, k = p.sense; slow(e.ring ? 6.5 : e.limit / 3.6 * (0.84 + (c.id % 4) * 0.03));
        for (const q of e.stops[k]) {
          const far = q.s - p.s0 + d - 2.4 - x0; if (far < -1.2 || c.stopped === q) continue; if (q.kind === 3) { const l = T.light(q, this.time); const H = c.halt ??= new Set(); if (l === 'g') H.delete(q); else if (l === 'r' ? !(far < 0.3 && !H.has(q) && c.v > 0.8) : H.has(q) || this.late(far, c, 20.5 - T.clock(q, this.time))) { H.add(q); stop = Math.min(stop, far - 0.9); if (far < 9) firm = 5; } }
          else if (q.kind === 1) { stop = Math.min(stop, far - 0.2); if (far < 1.2 && c.v < 0.3 && (c.waited += dt) > 0.8) { c.stopped = q; c.waited = 0; } }
        }
        for (const z of e.zebras) if (z.peds.some((q) => q.on || q.wait && z.mid)) { const far = (k > 0 ? z.s : e.len - z.s) - p.s0 + d - 4.8 - x0; if (far > -1.5) stop = Math.min(stop, far); }
      }
      d += p.len;
    }
    if (!c.path.turn) { const left = c.path.len - c.s - x0; if (!c.next) stop = Math.min(stop, left - 3); else if (left < c.v * c.v / 4 + 7 && left > 0.4 && !this.mayEnter(c)) stop = Math.min(stop, left - 2.6); }
    if (c.top) vt = Math.min(vt, c.top);
    const look = 7 + c.v * 2.2 + x0; let gap = Infinity, lead = 0, who = null; const near = this.bodies().filter((b) => b !== c && Math.hypot(b.x - c.x, b.z - c.z) < look + 5 + extra(b)), peds = this.peds.filter((p) => p.on && Math.hypot(p.x - c.x, p.z - c.z) < look + 3);
    if ((near.length || peds.length) && c.next) for (let d = 2.6 + x0; d < look && gap === Infinity; d += 1.3) {
      let [x, z, h] = this.see(c, d); if (c.side && !c.rider) { x -= Math.cos(h) * c.side; z += Math.sin(h) * c.side; }
      for (const b of near) for (const o of spots(b)) if (gap === Infinity && Math.hypot(b.x + Math.sin(b.psi) * o - x, b.z + Math.cos(b.psi) * o - z) < 1.8) { gap = d; lead = Math.max(0, b.v * Math.cos(b.psi - c.psi)); who = b; }
      for (const p of peds) if (Math.hypot(p.x - x, p.z - z) < 1.9) { gap = d; lead = 0; who = p; }
    }
    if (c.stuck > 12 && who && who !== P && who.path) gap = Infinity; this.squeeze(c, near, dt); vt = Math.min(vt, this.guard(c, near)); if (this.jammed(c)) { this.spawn(c); return; }
    if (gap < Infinity) vt = Math.min(vt, Math.sqrt(lead * lead + 5.2 * Math.max(0, gap - 4.4 - x0 - lead * 0.5)));
    if (stop < Infinity) vt = Math.min(vt, Math.sqrt(4 * Math.max(0, stop)));
    c.a = clamp((vt - c.v) * (vt < c.v ? firm : 2.2), -8, 1.9); c.v = Math.max(0, c.v + c.a * dt); if (c.v < 0.05 && vt < 0.05) c.v = 0; c.stuck = c.v < 0.2 && !(stop < 3 && c.path.edge?.stops[c.path.sense]?.some((q) => q.kind === 3)) ? c.stuck + dt : 0;
    const back = { path: c.path, s: c.s, x: c.x, z: c.z, psi: c.psi }; c.s += c.v * dt; if (c.ease) c.ease = Math.max(0, c.ease - c.v * dt / 9);
    for (let i = 0; i < 3 && c.s >= c.path.len && c.next; i++) { c.s -= c.path.len; this.moved(c); }
    this.place(c); this.step(c, near, back); const t = c.path.turn ? c.path : c.next, off = c.path.turn ? 0 : c.path.len - c.s; c.ind = t?.turn && off < 32 && t.node.ends.length > 2 && Math.abs(t.rel) > 0.6 ? (t.rel > 0 ? -1 : 1) : 0; this.arrows(c); c.w = this.on(c);
  }
  ahead(c, d) { return this.reach(c, d); }
  reach(c, d) { let s = c.s + d, p = c.path; for (const n of c.q || []) { if (s <= p.len) break; s -= p.len; p = n; } return this.sample(p, Math.min(s, p.len)); }

  addPed(z, side) { if (!z.open) return null; if (z.land[-side].isle) side = -side; if (z.land[-side].isle) return null; const half = z.land[-side].d, p = { zebra: z, side, q: -(half + 0.9), wait: true, on: false, t: 0, speed: 1.15 + Math.random() * 0.4, off: (Math.random() - 0.5) * 1.6, end: z.land[side].d }; z.peds.push(p); this.placePed(p); return p; }
  placePed(p) { const { x, z, psi } = p.zebra, l = p.q * p.side, s = Math.sin(psi), c = Math.cos(psi); p.x = x - c * l + s * p.off; p.z = z + s * l + c * p.off; p.psi = Math.atan2(-c * p.side, s * p.side); }
  redAhead() { // the red light you are waiting at: how long the other street has had green, and whether anyone there needs it
    const T = this.town, w = this.player.w; if (!w?.edge) return null; const q = w.edge.stops[w.sense].find((o) => o.kind === 3 && o.s - w.s > -4 && o.s - w.s < 45); if (!q || T.light(q, this.time) !== 'r') return null;
    const age = T.clock(q, this.time, 1 - q.phase); return age < 17.5 && {
      age, cut: () => { T.skip[q.group] = (T.skip[q.group] || 0) + 17.5 - age; }, walking: (this.busy || []).some((p) => p.on && p.zebra.signal?.group === q.group),
      needed: this.bodies().some((b) => b !== this.player && b.w?.edge && b.w.edge.stops[b.w.sense].some((o) => o.kind === 3 && o.group === q.group && o.phase !== q.phase && o.s - b.w.s > -3 && o.s - b.w.s < 35)) };
  }
  get peds() { return [...this.busy || [], ...this.people.list, ...this.hz.kids]; }
  walk(dt) {
    const T = this.town, P = this.player; if (!this.count) { this.busy = []; return; } if (!(this.nearZ && Math.hypot(P.x - this.nearX, P.z - this.nearZz) < 20)) { this.nearZ = T.zebras.filter((z) => Math.hypot(z.x - P.x, z.z - P.z) < 120 || z.peds.length); this.nearX = P.x; this.nearZz = P.z; }
    const out = []; let n = this.busy?.length || 0;
    for (const z of this.nearZ) {
      const e = z.edge, ahead = P.w?.edge === e ? (P.w.sense > 0 ? z.s - P.w.u : P.w.u - z.s) : (z.x - P.x) * Math.sin(P.psi) + (z.z - P.z) * Math.cos(P.psi);
      if (!z.peds.length && n < 11 && ahead > 26 && ahead < 95 && z.cool < this.time) { z.cool = this.time + 14; if (Math.random() < 0.45 && this.arrive(z, pick([1, -1]))) n++; }
      for (const p of z.peds) {
        p.t += dt; if (p.fall) continue;
        if (p.wait && p.t > 0.8) { const eta = (b) => { if (b.w?.edge !== e) return 99; const d = b.w.sense > 0 ? z.s - b.w.u : b.w.u - z.s; return d < -3 ? 99 : d < 3 ? 0 : b.v < 1.2 ? 99 : d / b.v; }, c = z.signal && T.clock(z.signal, this.time); if (z.signal ? c > 21.5 && c < 34 && this.lookFirst(z) : this.bodies().every((b) => eta(b) > 3)) { p.wait = false; p.on = true; } }
        if (p.on || p.done) { p.q += p.speed * dt; if (p.q > p.end + 0.4) { p.on = false; p.done = true; } } this.placePed(p);
      }
      if (z.peds.length) { if (Math.hypot(z.x - P.x, z.z - P.z) > 160) z.peds = z.peds.filter((p) => p.fall); this.crossed(z, (p) => p.end); } out.push(...z.peds);
    }
    this.busy = out;
  }
  reset(player) { this.pool = this.nearZ = null; this.busy = []; super.reset(player); }
  update(dt) { this.time += dt; const P = this.player; P.w = this.town.where(P.x, P.z, P.psi, P.w?.edge); this.hurry(dt); this.walk(dt); this.people.update(dt); for (const c of this.cars) this.drive(c, dt); this.hz.update(dt); }
}

// ---- satnav
// What a turn is worth in metres: a tight one between narrow streets is worth a small detour.
const toll = (a, from, to) => (a < 0.6 ? 0 : from.ring || to.ring || a < 1.25 ? 12 : 12 + (Math.min(from.half, to.half) < 2.2 ? 90 : 0) + (a > 2 ? 150 : 0));
export class CityGps extends Gps {
  get places() { return this.town.places; }
  street(e) { return e.name; }
  spot(id) { const [es, en, edge, s] = this.places[id], p = this.town.point(edge, 1, s, 0); return { id, es, en, edge, s, x: p.x, z: p.z }; }
  plan(w) { // A star, straight-line distance as the guide
    const T = this.town, D = this.dest, H = [], push = (q) => { let i = H.push(q) - 1; while (i) { const p = (i - 1) >> 1; if (H[p].f <= q.f) break; H[i] = H[p]; i = p; } H[i] = q; }, pop = () => { const top = H[0], q = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1].f < H[c].f) c++; if (H[c].f >= q.f) break; H[i] = H[c]; i = c; } H[i] = q; } return top; };
    const goal = (e, s, from) => { if (e !== D.edge) return Infinity; const at = s > 0 ? D.s : e.len - D.s; return at >= from ? at - from : Infinity; }, done = new Set(); let best = null, limit = 9000;
    const add = (e, sense, cost, from, prev, node) => { const g = goal(e, sense, from), q = { e, sense, cost, from, prev, node }; if (cost + g < (best?.cost ?? Infinity)) best = { cost: cost + g, q }; const n = T.dest(e, sense); q.f = cost + e.len - from + Math.hypot(n.x - D.x, n.z - D.z); push(q); };
    add(w.edge, w.sense, 0, w.s, null, null);
    while (H.length && limit--) { const q = pop(); if (best && q.f >= best.cost) break; const k = q.e.i * 2 + (q.sense > 0 ? 1 : 0); if (q.prev && done.has(k)) continue; if (q.prev) done.add(k); const n = T.dest(q.e, q.sense), cost = q.cost + q.e.len - q.from; let l = T.exits(n, 0, q.e); if (!l.length) l = T.exits(n, 0).filter(([e]) => e === q.e); if (!l.length) l = T.exits(n, 0); /* a dead end: turn round */ for (const [, e, s] of l) if (!done.has(e.i * 2 + (s > 0 ? 1 : 0))) add(e, s, cost + toll(Math.abs(wrap(T.leave(e, s) - T.dir(q.e, q.sense))), q.e, e), 0, q, n); }
    if (!best) return null; const steps = []; let len = 0; for (let q = best.q; q; q = q.prev) { len += q.e.len - q.from; if (q.prev) steps.unshift({ node: q.node, edge: q.e, sense: q.sense, from: q.prev.e, fs: q.prev.sense, rel: wrap(T.leave(q.e, q.sense) - T.dir(q.prev.e, q.prev.sense)) }); }
    const last = best.q; len -= last.e.len - (last.sense > 0 ? D.s : last.e.len - D.s); return { cost: len, steps };
  }
  go(id, car) { this.at = null; super.go(id, car); }
  update(dt, car, w) {
    if (this.pause > 0) { super.update(dt, car, w); return; } if (!this.dest) { this.next = null; return; } if (!w.edge) return;
    if (!(w = this.start(w))) return;
    const T = this.town, key = `${w.edge.i},${w.sense},${this.dest.id}`; if (this.at !== key || this.dest.edge === w.edge) { const old = this.route; this.at = key; this.route = this.plan(w); if (this.route) { this.route.s = w.s; this.route.total = this.route.cost; } else this.route = old; }
    const r = this.route; if (!r) { this.lost(); return; } this.left = Math.max(0, r.total - (w.s - r.s)); if (w.wrong) { this.wrongWay(w.edge); return; } this.warned = null;
    if (this.fresh) { this.fresh = false; this.onSay(`Vamos a ${this.dest.es}.`, this.going); }
    if (w.edge === this.dest.edge && !r.steps.length && this.left < 10 && !isTrip(this.dest.id)) { /* the motorway is not an arrival: the trip goes on */ this.onSay('Ha llegado a su destino.', 'You have arrived.'); this.next = { icon: 'pin', es: 'Ha llegado a su destino.', en: `You have arrived: ${this.dest.es}.`, d: 0 }; this.pause = 5; this.route = null; return; }
    // Every street at a junction, no-entry ones too, as the driver sees them: a fork needs a word even when it hardly bends.
    const seen = (s) => s.node.ends.filter(([e]) => e !== s.from && e !== s.edge).map(([e, k]) => wrap(T.leave(e, k) - T.dir(s.from, s.fs))), fork = (s) => { const o = seen(s).filter((a) => Math.abs(a) < 0.95 && Math.abs(a) <= Math.abs(s.rel) + 0.2); return o.length ? (o.some((a) => a < s.rel) ? o.some((a) => a > s.rel) ? null : 'left' : 'right') : null; };
    let d = w.edge.len - w.s, step = null, outs = 0, i = 0;
    for (; i < r.steps.length; i++) { const s = r.steps[i], arms = T.exits(s.node, 0, s.from);
      if (s.edge.ring) { // count the ways out until ours
        outs = 1; let j = i + 1; for (; j < r.steps.length && r.steps[j].edge.ring; j++) outs += r.steps[j].node.out.some(([e]) => !e.ring && e.ok) ? 1 : 0; step = s.from.ring ? null : s; if (step) { step.out = r.steps[j]?.edge; break; } }
      else if (!s.from.ring && Math.abs(s.rel) > 0.6 && (arms.length > 1 || s.node.ends.length > 2) || !s.from.ring && Math.abs(s.rel) <= 0.6 && fork(s)) { step = s; outs = 0; break; }
      d += s.edge.len; }
    if (w.edge.ring && r.steps.length) { const s = r.steps.find((q) => !q.edge.ring); if (s) { this.next = { icon: 'ring', es: 'Siga por la glorieta.', en: `Leave at ${s.edge.name || 'your exit'}`, d: 0 }; return; } }
    if (!step) { this.next = { icon: 'up', es: isTrip(this.dest.id) ? 'Siga recto hasta la autopista.' : 'Siga recto hasta su destino.', en: `Straight on to ${isTrip(this.dest.id) ? 'the motorway' : this.dest.es}, ${near(this.left)}`, d: this.left }; return; }
    const ORD = [['primera', 'first'], ['segunda', 'second'], ['tercera', 'third'], ['cuarta', 'fourth'], ['quinta', 'fifth'], ['sexta', 'sixth']], k = ORD[Math.min(outs, 6) - 1], into = (outs ? step.out : step.edge)?.name, cap = (t) => t[0].toUpperCase() + t.slice(1);
    // Two streets on the same side: say which one.
    const turn = (s) => { const l = s.rel > 0, o = seen(s).filter((a) => a * s.rel > 0 && Math.abs(a) > 0.35 && Math.abs(a) < 2.7), least = o.length && o.every((a) => Math.abs(a) > Math.abs(s.rel)), most = o.length && o.every((a) => Math.abs(a) < Math.abs(s.rel)); return [`gire ${least ? 'ligeramente ' : most ? 'del todo ' : ''}a la ${l ? 'izquierda' : 'derecha'}`, `turn ${least ? 'slightly ' : most ? 'sharp ' : ''}${l ? 'left' : 'right'}`, least ? (l ? 'keepLeft' : 'keepRight') : l ? 'left' : 'right']; };
    const [es, en, icon] = outs ? [`en la glorieta, tome la ${k[0]} salida`, `at the roundabout, take the ${k[1]} exit`, 'ring'] : Math.abs(step.rel) > 2.7 ? ['cambie de sentido', 'turn round', 'back'] : Math.abs(step.rel) <= 0.6 ? (fork(step) === 'left' ? ['manténgase a la izquierda', 'keep left', 'keepLeft'] : ['manténgase a la derecha', 'keep right', 'keepRight']) : turn(step); d = Math.max(0, d - 6);
    this.next = { icon, es: `${cap(es)}.`, en: `${d < 15 ? `${cap(en)} now` : `In ${near(d)}, ${en}`}${into ? `: ${into}` : ''}`, d, step };
    const id = `${step.node.id},${step.edge.i}`; if (d < 100 && this.told !== id && d > 3) { this.told = id; this.onSay(d > 60 ? `En cien metros, ${es}.` : `${cap(es)}.`, d > 60 ? `In 100 ${units.mph ? 'yards' : 'metres'}, ${en}.` : `${cap(en)}.`); }
  }
  line(car) {
    if (!this.route) return null; const pts = [[car.x, car.z]], w = this.planned, add = (e, sense, a, b) => { for (let i = 0; i < e.pts.length; i++) { const j = sense > 0 ? i : e.pts.length - 1 - i, s = sense > 0 ? e.cum[j] : e.len - e.cum[j]; if (s > a && s < b) pts.push(e.pts[j]); } }, D = this.dest; if (!w) return null; const S = this.route.steps;
    const end = (e, s) => (s > 0 ? D.s : e.len - D.s); add(w.edge, w.sense, w.s, S.length ? 1e9 : end(w.edge, w.sense)); S.forEach((q, i) => { if (pts.length < 900) add(q.edge, q.sense, -1, i === S.length - 1 ? end(q.edge, q.sense) : 1e9); }); pts.push([D.x, D.z]); return pts;
  }
  streets(g, car, at, k, dark) {
    const R = 260 / Math.min(1, k); g.lineCap = g.lineJoin = 'round';
    for (const e of this.town.edges) { if (e.x1 < car.x - R || e.x0 > car.x + R || e.z1 < car.z - R || e.z0 > car.z + R) continue; g.strokeStyle = dark ? (e.c > 2 ? '#7c8f9b' : '#465761') : e.c > 2 ? '#c9b26a' : '#82919c'; g.lineWidth = Math.max(2.5, e.half * 2 * k); g.beginPath(); for (const p of e.pts) g.lineTo(...at(p[0], p[1])); g.stroke(); }
  }
}
