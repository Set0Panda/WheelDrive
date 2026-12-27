// The satnav: shortest legal route through the town, spoken turns, and the map
// drawn both in the corner of the screen and on the car's own display.
import { isTrip } from './places.js';
import { DIR, mod4 } from './town.js';

const ROWS = ['Calle del Río', 'Avenida de España', 'Calle Mayor', 'Calle del Olmo'], COLS = { A: 'Paseo de la Estación', B: 'Calle Cervantes', C: 'Calle Estrecha', D: 'Ronda del Este' };
export const streetName = (e) => (e.rural ? 'Carretera del Toro' : e.axis ? COLS[e.a.id[0]] : ROWS[+e.a.id[1]]);
export const PLACES = { // [Spanish, English, street, metres along it]
  station: ['la estación', 'Station', 'A1A2', 80], hall: ['el ayuntamiento', 'Town hall', 'B1C1', 60], hospital: ['el hospital', 'Hospital', 'D1D2', 60], market: ['el mercado', 'Market', 'C1C2', 60],
  school: ['el colegio', 'School', 'A3B3', 55], library: ['la biblioteca', 'Library', 'B0C0', 60], fuel: ['la gasolinera', 'Petrol station', 'E0E3', 175], driving: ['la autoescuela', 'Driving school', 'B2C2', 80],
};
const short = (t) => t.replace(/^(Carrer|Calle) (?:de la |de les |de los |de las |dels |del |de l'|de |d')?/i, 'C/ ').replace(/^(Avinguda|Avenida) /i, 'Av. ').replace(/^Pla[çz]a /i, 'Pl. ').replace(/^(Passeig|Paseo) /i, 'P. ');
const ORD = [['primera', 'first'], ['segunda', 'second'], ['tercera', 'third']], round = (d, step) => Math.max(step > 10 ? step : 10, Math.round(d / step) * step);
// Distances on screen: metric, or miles and yards for somebody who drives free with the speed in mph.
export const units = { mph: false };
export const near = (d, step = 10) => { const big = units.mph ? 1609.34 : 1000, n = d / big; return d >= (units.mph ? 320 : 1000) ? `${n.toFixed(n < 9.95 ? 1 : 0)} ${units.mph ? 'miles' : 'km'}` : units.mph ? `${round(d * 1.0936, step)} yards` : `${round(d, step)} m`; };

export class Gps {
  constructor(town) { this.town = town; this.onSay = () => {}; this.dest = null; this.route = null; this.next = null; this.left = 0; }

  get places() { return PLACES; }
  street(e) { return streetName(e); }
  go(id, car) { // 'none', 'random' or a place
    this.roam = id === 'random'; this.key = null; this.route = this.next = null; this.told = null; this.pause = 0; this.rest = null;
    if (this.roam) { const here = this.dest?.id, ids = Object.keys(this.places).filter((k) => { const p = this.spot(k); return k !== here && !isTrip(k) && (!car || Math.hypot(p.x - car.x, p.z - car.z) > 90); }); id = ids[Math.floor(Math.random() * ids.length)]; }
    this.dest = this.places[id] ? this.spot(id) : null; this.fresh = !!this.dest; this.planned = null; this.warned = null;
  }
  spot(id) { const [es, en, edge, s] = PLACES[id], e = this.town.edges.find((q) => q.id === edge), p = this.town.point(e, 1, s, 0); return { id, es, en, edge: e, s, x: p.x, z: p.z }; }

  get going() { return `Going to ${this.dest.en.replace(/, by motorway.*/, '').replace(/^Exit (\S+): /, 'exit $1, ').replace(/^[^:]*: /, '')}.`; } // said at the start

  // How far and roughly how long, for the line under the instruction. Towns average 26 km/h with their lights, the motorway 108.
  togo() {
    if (!this.dest || !this.next || this.pause > 0 || !(this.left > 300) || ['pin', 'back'].includes(this.next.icon)) return ''; const min = Math.max(1, Math.round(this.left / (this.town.next ? 30 : 7.2) / 60));
    return `${near(this.left)} ${isTrip(this.dest.id) ? 'to the motorway' : 'to go'}, about ${min} min`;
  }

  // Dijkstra over streets, each with a direction of travel, so one-way streets and "no U-turns" come for free.
  plan(w) {
    const T = this.town, D = this.dest, key = (e, sense) => e.id + sense, goal = (e, sense, from) => { if (e !== D.edge) return Infinity; const s = sense > 0 ? D.s : e.len - D.s; return s >= from ? s - from : Infinity; };
    const open = [{ e: w.edge, sense: w.sense, cost: 0, from: w.s, via: [] }], done = new Set(); let best = null;
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost); const q = open.shift(); if (best && q.cost >= best.cost) break;
      const g = goal(q.e, q.sense, q.from); if (q.cost + g < (best?.cost ?? Infinity)) best = { cost: q.cost + g, steps: q.via };
      const k = key(q.e, q.sense); if (q.from === 0) { if (done.has(k)) continue; done.add(k); }
      const n = T.dest(q.e, q.sense), inDir = T.dir(q.e, q.sense);
      for (const [d, e, sense] of T.exits(n, inDir)) if (!done.has(key(e, sense))) open.push({ e, sense, cost: q.cost + q.e.len - q.from, from: 0, via: [...q.via, { node: n, inDir, outDir: d, rel: mod4(d - inDir), edge: e, sense }] });
    }
    return best;
  }

  // Where to plan from. At a junction the car can point at a street it is not going into, perhaps one it may not
  // enter: until it is really in there, the last instruction stands (null). Going the wrong way along a one-way
  // street, the route starts by turning round.
  start(w) {
    const e = w.edge, T = this.town, bad = !!e.oneway && w.sense !== e.oneway, p = this.planned, n = w.sense > 0 ? e.a : e.b, mouth = (T.real ? e.trim[w.sense > 0 ? 0 : 1] : n.S[e.axis]) + 9;
    const same = (q) => q && q.edge === e && q.sense === w.sense, known = !bad && (same(p) || this.route?.steps.slice(0, 4).some(same));
    if (this.route && p && !known && w.s < mouth && !(bad && p.wrong && p.edge === e)) return null;
    return (this.planned = bad ? { edge: e, sense: -w.sense, s: e.len - w.s, rem: w.s, wrong: true } : { edge: e, sense: w.sense, s: w.s, rem: w.rem });
  }
  lost() { this.next = { icon: 'back', es: 'No hay ruta desde esta calle. Dé la vuelta cuando pueda.', en: 'No way there from this street. Turn round when it is safe', d: null }; }
  wrongWay(e) {
    if (this.warned !== e) { this.warned = e; this.onSay('Dirección prohibida. Dé la vuelta cuando pueda.', 'Wrong way on a one-way street. Turn round when it is safe.'); }
    this.next = { icon: 'back', es: 'Dirección prohibida. Dé la vuelta.', en: 'One-way street, wrong direction. Turn round when it is safe', d: null };
  }
  update(dt, car, w) {
    if (this.pause > 0) { if ((this.pause -= dt) <= 0) { if (this.roam) this.go('random', car); else this.dest = null; } return; }
    if (!this.dest) { this.next = null; return; }
    if (!w.edge) return; // mid-junction: keep showing what was planned
    if (!(w = this.start(w))) return;
    const r = this.route = this.plan(w); if (!r) { this.lost(); return; }
    this.left = r.cost; if (w.wrong) { this.wrongWay(w.edge); return; } this.warned = null;
    if (this.fresh) { this.fresh = false; this.onSay(`Vamos a ${this.dest.es}.`, this.going); }
    if (w.edge === this.dest.edge && r.cost < 9 && !r.steps.length) { this.onSay('Ha llegado a su destino.', 'You have arrived.'); this.next = { icon: 'pin', es: 'Ha llegado a su destino.', en: `You have arrived: ${this.dest.en}.`, d: 0 }; this.pause = 5; this.route = null; return; }
    // The next place where there is something to do; bends and straight-ahead junctions are only driven through.
    let d = w.edge.len - w.s, step = null; for (const s of r.steps) { if (s.node.type === 'round' || (s.node.type !== 'bend' && s.rel !== 0)) { step = s; break; } d += s.edge.len; }
    if (!step) { this.next = { icon: 'up', es: `Siga recto hasta ${this.dest.es}.`, en: `Straight on to the ${this.dest.en.toLowerCase()}, ${near(r.cost)}`, d: r.cost }; return; }
    const outs = step.node.type === 'round' ? this.town.exits(step.node, step.inDir).map(([o]) => mod4(o - step.inDir)) : null, k = outs ? [1, 0, 3].filter((q) => outs.includes(q)).indexOf(step.rel) : 0;
    const [es, en, icon] = outs ? [`en la glorieta, tome la ${ORD[k][0]} salida`, `at the roundabout, take the ${ORD[k][1]} exit`, 'ring'] : step.rel === 1 ? ['gire a la derecha', 'turn right', 'right'] : ['gire a la izquierda', 'turn left', 'left'];
    d = Math.max(0, d - step.node.S[step.inDir % 2]);
    const cap = (t) => t[0].toUpperCase() + t.slice(1); this.next = { icon, es: `${cap(es)}.`, en: d < 15 ? `${cap(en)} now` : `In ${near(d)}, ${en}`, d, step };
    const id = step.node.id + step.inDir + step.outDir; if (d < 100 && this.told !== id && w.rem > 4) { this.told = id; this.onSay(d > 60 ? `En cien metros, ${es}.` : `${cap(es)}.`, d > 60 ? `In 100 ${units.mph ? 'yards' : 'metres'}, ${en}.` : `${cap(en)}.`); }
  }

  // Corners of the planned route, for the map.
  line(car) {
    if (this.fixed) return this.fixed; if (!this.route) return null;
    const pts = [[car.x, car.z]]; for (const s of this.route.steps) pts.push([s.node.x, s.node.z]); pts.push([this.dest.x, this.dest.z]); return pts;
  }

  // Where the next instruction happens, for the arrow on the map: the spot, and how much of the way out to show.
  mark() { const s = this.next?.step; return s && !this.fixed ? { x: s.node.x, z: s.node.z, more: this.next.icon === 'ring' ? 2 : 1 } : null; }
  arrow(g, L, at, k, dark) {
    const M = this.mark(); if (!M || !L || L.length < 2) return; let best = 1e9, b = null, run = 0; const cum = [0];
    for (let i = 1; i < L.length; i++) { const [a, c] = [L[i - 1], L[i]], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1e-6, f = Math.max(0, Math.min(1, ((M.x - a[0]) * dx + (M.z - a[1]) * dz) / l / l)), d = Math.hypot(a[0] + dx * f - M.x, a[1] + dz * f - M.z); if (d < best) { best = d; b = run + f * l; } cum.push(run += l); }
    if (best > 60) return; const R = (dark ? 24 : 46) / k, from = Math.max(0, b - R), to = Math.min(run, b + R * M.more), P = [], spot = (s) => { let i = 1; while (i < L.length - 1 && cum[i] < s) i++; const f = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return at(L[i - 1][0] + (L[i][0] - L[i - 1][0]) * f, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * f); };
    if (to - from < 4) return; P.push(spot(from)); L.forEach((p, i) => { if (cum[i] > from && cum[i] < to) P.push(at(...p)); }); P.push(spot(to));
    const e = P.at(-1), o = spot(Math.max(from, to - 9 / k)), a = Math.atan2(e[1] - o[1], e[0] - o[0]), w = dark ? 4 : 7, h = dark ? 11 : 21; g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = w; g.beginPath(); P.forEach((p) => g.lineTo(...p)); g.stroke();
    g.beginPath(); g.moveTo(e[0] + Math.cos(a) * h, e[1] + Math.sin(a) * h); g.lineTo(e[0] + Math.cos(a + 2.2) * h * 0.8, e[1] + Math.sin(a + 2.2) * h * 0.8); g.lineTo(e[0] + Math.cos(a - 2.2) * h * 0.8, e[1] + Math.sin(a - 2.2) * h * 0.8); g.closePath(); g.fill();
  }

  // Heading-up map with the car at (mx, my); k = pixels per metre.
  draw(g, car, cars, { mx, my, k, dark = false, pin = this.dest, names = false, h = mx * 2 }) {
    const T = this.town, sn = Math.sin(car.psi), cs = Math.cos(car.psi), at = (x, z) => { const dx = x - car.x, dz = z - car.z; return [mx + (dz * sn - dx * cs) * k, my - (dx * sn + dz * cs) * k]; };
    g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = dark ? '#51636f' : '#8f9da8';
    this.streets(g, car, at, k, dark);
    const L = this.line(car); if (L) { g.beginPath(); L.forEach((p) => g.lineTo(...at(...p))); if (!dark) { g.strokeStyle = '#0c3f86'; g.lineWidth = 19; g.stroke(); } g.strokeStyle = dark ? '#2f8dff' : '#3f9bff'; g.lineWidth = dark ? Math.max(6, 6 * k) : 13; g.stroke(); }
    g.fillStyle = dark ? '#7f98a8' : '#1a2227'; if (!T.real) for (const e of T.edges) if (e.oneway) for (const f of [0.35, 0.68]) { const [dx, dz] = DIR[e.axis], x = e.a.x + dx * e.len * f, z = e.a.z + dz * e.len * f, a = at(x + dx * 7, z + dz * 7), b = at(x - dx * 4 + dz * 4, z - dz * 4 + dx * 4), c = at(x - dx * 4 - dz * 4, z - dz * 4 - dx * 4); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.fill(); }
    g.fillStyle = dark ? '#c9d3d8' : '#dfe6ea'; for (const o of cars) { g.beginPath(); g.arc(...at(o.x, o.z), dark ? 5 : 7, 0, 7); g.fill(); }
    if (names) this.names(g, car, at, mx * 2, h); if (L) this.arrow(g, L, at, k, dark);
    if (pin) { let [x, y] = at(pin.x, pin.z); if (!dark) { const S = mx * 2, dx = x - mx, dy = y - my, f = Math.min(1, (mx - 28) / Math.abs(dx || 1), (dy < 0 ? my - 48 : h - my - 40) / Math.abs(dy || 1)); x = mx + dx * f; y = my + dy * f; } g.fillStyle = '#e5322d'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 16, 10, Math.PI * 0.85, Math.PI * 2.15); g.lineTo(x, y); g.closePath(); g.fill(); g.stroke(); }
    const z = dark ? 1 : 1.75; g.fillStyle = dark ? '#d4541a' : '#f4c81d'; g.strokeStyle = dark ? '#fff' : '#14171a'; g.lineWidth = dark ? 3 : 5; g.beginPath(); g.moveTo(mx, my - 15 * z); g.lineTo(mx + 11 * z, my + 11 * z); g.lineTo(mx, my + 5 * z); g.lineTo(mx - 11 * z, my + 11 * z); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  // Names of the main streets in view, written along them, and an N on the edge that faces north.
  names(g, car, at, S, H = S) {
    const best = new Map(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const e of this.town.edges) {
      const name = this.street(e); if (!name || e.len < 30) continue; const P = e.pts, a = P ? P[0] : [e.a.x, e.a.z], b = P ? P.at(-1) : [e.b.x, e.b.z], mid = P ? P[P.length >> 1] : null, x = P && P.length > 2 ? mid[0] : (a[0] + b[0]) / 2, z = P && P.length > 2 ? mid[1] : (a[1] + b[1]) / 2;
      if (Math.abs(x - car.x) > 260 || Math.abs(z - car.z) > 260 || (best.get(name)?.len || 0) >= e.len) continue; const p = at(x, z); if (p[0] < 70 || p[0] > S - 70 || p[1] < 40 || p[1] > H - 50) continue;
      const p0 = at(...a), p1 = at(...b); best.set(name, { name, len: e.len, p, a: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) });
    }
    const put = []; let n = 0; g.font = 'bold 27px Bahnschrift, sans-serif';
    for (const q of [...best.values()].sort((a, b) => b.len - a.len)) {
      const t = short(q.name), w = g.measureText(t).width / 2; let a = q.a; if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI; const c = Math.cos(a), s = Math.sin(a), dots = []; for (let i = -2; i <= 2; i++) dots.push([q.p[0] + c * w * i / 2, q.p[1] + s * w * i / 2]);
      if (n > 6 || dots.some(([x, y]) => x < 8 || x > S - 8 || y < 14 || y > H - 34 || Math.hypot(x - S / 2, y - H * 0.64) < 46 || put.some((o) => Math.hypot(o[0] - x, o[1] - y) < 34 + w / 4))) continue; n++; put.push(...dots);
      g.save(); g.translate(...q.p); g.rotate(a); g.strokeStyle = '#12181c'; g.lineWidth = 6; g.strokeText(t, 0, 0); g.fillStyle = '#fff'; g.fillText(t, 0, 0); g.restore();
    }
    const [nx, ny] = at(car.x, car.z + 100), [cx, cy] = at(car.x, car.z), f = Math.min((S / 2 - 26) / Math.abs(nx - cx || 1), (ny < cy ? cy - 26 : H - cy - 44) / Math.abs(ny - cy || 1)), x = cx + (nx - cx) * f, y = cy + (ny - cy) * f;
    g.beginPath(); g.arc(x, y, 17, 0, 7); g.fillStyle = '#f4f2ec'; g.fill(); g.fillStyle = '#c1121f'; g.fillText('N', x, y + 1); g.textBaseline = 'alphabetic';
  }

  streets(g, car, at, k, dark) {
    const T = this.town;
    for (const e of T.edges) { g.lineWidth = (e.lanes === 2 ? 13 : e.oneway ? 6 : 8.7) * k; g.beginPath(); g.moveTo(...at(e.a.x, e.a.z)); g.lineTo(...at(e.b.x, e.b.z)); g.stroke(); }
    for (const id in T.nodes) { const n = T.nodes[id]; if (n.type !== 'round') continue; const p = at(n.x, n.z); g.beginPath(); g.arc(...p, 16.5 * k, 0, 7); g.fillStyle = g.strokeStyle; g.fill(); g.beginPath(); g.arc(...p, 7 * k, 0, 7); g.fillStyle = '#5c8a4a'; g.fill(); }
  }

  // The display in the dashboard, 512 by 256.
  screen(g, car, cars, w, { next, pin }) {
    g.fillStyle = '#0d1216'; g.fillRect(0, 0, 512, 256); g.save(); g.beginPath(); g.rect(0, 0, 330, 256); g.clip(); g.fillStyle = '#17222a'; g.fillRect(0, 0, 330, 256); this.draw(g, car, cars, { mx: 165, my: 176, k: 1.25, dark: true, pin }); g.restore();
    g.textAlign = 'left'; g.fillStyle = '#e8ecee'; const text = (t, x, y, size, c = '#e8ecee', w = 504 - x) => { g.font = `bold ${size}px Bahnschrift, sans-serif`; g.fillStyle = c; g.fillText(t, x, y, w); };
    if (w.edge) { g.fillStyle = 'rgba(13,18,22,.85)'; g.fillRect(0, 218, 330, 38); text(this.street(w.edge), 10, 246, 25, '#e8ecee', 312); }
    if (next) {
      g.save(); g.translate(362, 16); g.scale(1.75, 1.75); g.strokeStyle = '#fff'; g.lineWidth = 7; g.stroke(new Path2D(ICON[next.icon] || ICON.up)); g.restore();
      if (next.d != null) text(next.d < 15 && next.icon !== 'pin' ? 'now' : next.d ? near(next.d) : 'arrived', 346, 162, 42);
      if (this.dest) { text(this.dest.en.replace(/, by motorway.*/, ''), 346, 200, 24, '#9fb0ba'); text(near(this.left), 346, 232, 24, '#9fb0ba'); }
    } else { text(new Date().toTimeString().slice(0, 5), 346, 60, 44); text('Radio', 346, 118, 24, '#9fb0ba'); text('98.4 FM', 346, 148, 28); }
  }
}
export const ICON = { back: 'M38 50V22a11 11 0 0 0-22 0v18M5 30l11 12 11-12', keepLeft: 'M34 50V36L18 18M16 34V16h18', keepRight: 'M20 50V36l16-18M20 16h18v18', up: 'M27 50V12M14 25 27 11l13 14', left: 'M40 50V24H14M25 12 13 24l12 12', right: 'M14 50V24h26M29 12l12 12-12 12', ring: 'M27 52V41M27 41a14 14 0 1 1 13-9M34 34l7-3 3 8', park: 'M18 50V8h12a11 11 0 0 1 0 23H18', pin: 'M27 52 14 30a15 15 0 1 1 26 0ZM27 20v4' };
