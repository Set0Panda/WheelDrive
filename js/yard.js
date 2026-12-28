// The practice yard: a fenced area beside the practice town, with no traffic, for slow manoeuvres.
// Every exercise has its own place. Positions in an exercise are [r, f, h]: metres to the right and
// forwards of its middle, and degrees clockwise. `steps` is one good way to do it, as distances
// (negative: backwards) and the radius the rear wheels follow (positive: steering right, 0: straight).
import { overlap } from './crash.js';

const RAD = Math.PI / 180, AXLE = 1.36, HL = 2.13, HW = 0.9, CONE = 0.17;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), arc = (R, deg) => Math.abs(R) * deg * RAD;
export const YARD = { x0: 436, x1: 576, z0: 118, z1: 200 };
const line = (r0, f0, r1, f1, gap) => { const n = Math.round(Math.hypot(r1 - r0, f1 - f0) / gap); return Array.from({ length: n + 1 }, (_, i) => [r0 + (r1 - r0) * i / n, f0 + (f1 - f0) * i / n]); };

const LANE = 505, bays = [[-8.4, 6.5], [-5.6, 6.5], [-2.8, 6.5], [2.8, 6.5], [5.6, 6.5], [8.4, 6.5], [11.2, 6.5]].map(([r, f], i) => [r, f, i % 3 === 1 ? 180 : 0]), stalls = { r0: -9.8, r1: 12.6, f0: 4, f1: 9.1, gap: 2.8 };
export const DRILLS = [
  { id: 'cones', name: 'Weave between cones', at: [506, 129, 90], view: [-6, -41, 6, 39], turn: true, from: [0, -36, 0], to: [0, 32, 0], box: [1.6, 3], base: 0,
    cones: [-24, -12, 0, 12, 24].map((f) => [0, f]), weave: true, goal: 'Go round the cones, first to the right, then left, and stop in the box.',
    tips: ['Go at walking pace. The car creeps along with your foot off both pedals.', 'Look at the next gap, not at the cone beside you.', 'Turn early: the back of the car cuts the corner.'] },
  { id: 'back', name: 'Reverse in a straight line', at: [447, 171, 0], view: [-7, -19, 7, 18], from: [0, 13, 0], to: [0, -12, 0], box: [1.15, 2.6], base: 0, steps: [[-25, 0]],
    cones: [...line(-1.8, -15, -1.8, 9, 4), ...line(1.8, -15, 1.8, 9, 4)], goal: 'Reverse between the cones without touching any, and stop in the box.',
    tips: ['Look behind you and in both door mirrors.', 'Make tiny corrections, then straighten the wheel again.', 'Turn the wheel towards the side you want the back of the car to go.'] },
  { id: 'corner', name: 'Reverse round a corner', at: [476, 172, 0], view: [-6, -14, 17, 17], from: [0, 12, 0], to: [11.64, -8, -90], box: [1.6, 2.7], base: 0, steps: [[-12.64, 0], [-arc(6, 90), 6], [-7, 0]],
    cones: [...line(-2.5, 14, -2.5, -7.6, 3.6), [-1.2, -10.2], ...line(1.8, -10.6, 14.4, -10.6, 3.15), ...line(2.5, 14, 2.5, -1.6, 3.9), [3.6, -4.4], ...line(6, -5.4, 14.4, -5.4, 2.8)],
    goal: 'Reverse to the corner, go round it to the right, and stop in the box.', tips: ['Go slowly, and stop whenever you want to look again.', 'Start turning when your back wheels reach the corner.', 'The front swings out to the other side, so watch those cones too.', 'Straighten the wheel before the car is quite straight.'] },
  { id: 'bayin', name: 'Drive into a parking bay', at: [LANE, 168, 0], view: [-15, -9.5, 13.5, 10.5], from: [-12, -4, 90], to: [0, 6.5, 0], box: [1.35, 2.65], base: 0, steps: [[7.36, 0], [arc(6, 90), -6], [3.14, 0]], cars: bays, stalls,
    goal: 'Drive forwards into the free bay and stop inside the lines.', tips: ['Keep well away from the parked cars before you turn.', 'Start turning a little before the free bay.', 'Not straight? Reverse out a little and try again. One correction is normal.'] },
  { id: 'bayback', name: 'Reverse into a parking bay', at: [LANE, 168, 0], view: [-15, -9.5, 13.5, 10.5], from: [-12, -4, 90], to: [0, 6.5, 180], box: [1.35, 2.65], base: 1, steps: [[18.86, 0], [-arc(5.5, 90), -5.5], [-6.36, 0]], cars: bays, stalls,
    goal: 'Drive past the free bay, then reverse into it.', tips: ['Stop when you are about a car length past the free bay.', 'Choose R, turn the wheel almost fully left and roll back slowly.', 'Straighten the wheel when you are in line with the bay.', 'Check both door mirrors: the gaps should look the same.'] },
  { id: 'turn', name: 'Turn round in a narrow road', at: [534, 172, 0], view: [-9, -18, 9, 12], from: [2, -13, 0], to: [-2.1, -12.7, 180], box: [1.9, 3.4], base: 2, steps: [[7.5, 0], [arc(5.2, 55), -5.2], [-arc(5.2, 37), 5.2], [arc(5.2, 88), -5.2], [3, 0]],
    kerbs: [[-6, -17, -4, 11], [4, -17, 6, 11]], goal: 'Turn round without touching the kerb, and stop in the box facing the other way.', tips: ['Turn the wheel fully left and go slowly across the road.', 'Stop before the kerb, choose R, and turn the wheel fully right.', 'Reverse only as far as you need, then drive off to the left.', 'In a real street, look both ways before each part.'] },
  { id: 'parallel', name: 'Park between two cars', at: [562, 171, 0], view: [-8, -17, 6, 13], from: [-2.9, -13, 0], to: [0, 0, 0], box: [1.4, 2.95], base: 1, steps: [[20.1, 0], [-arc(5, 40), 5], [-0.87, 0], [-arc(5, 40), -5]],
    cars: [[0, 6.5, 0], [0, -6, 0], [0, 11.6, 0], [0, -11.6, 0]], kerbs: [[1.4, -16, 3.6, 13]], goal: 'Drive past the space, then reverse into it beside the kerb.', tips: ['Stop beside the car in front of the space, about a metre away.', 'Reverse with the wheel fully right until you are at an angle.', 'Then turn it fully left, and let the front follow in.', 'Finish straight and close to the kerb.'] },
];

// From the exercise to the map and back.
export function place(d, r, f, h = 0) { const p = d.at[2] * RAD, s = Math.sin(p), c = Math.cos(p); return { x: d.at[0] + f * s - r * c, z: d.at[1] + f * c + r * s, psi: wrap(p - h * RAD) }; }
export function local(d, q) { const p = d.at[2] * RAD, s = Math.sin(p), c = Math.cos(p), x = q.x - d.at[0], z = q.z - d.at[1]; return [z * s - x * c, x * s + z * c, wrap(p - q.psi) / RAD]; }

// The good way as points for the middle of the car, one list for each time it goes forwards or back.
export function route(d) {
  if (d.weave) { const l = []; for (let j = 0, n = Math.round((d.to[1] - d.from[1]) * 2.5); j <= n; j++) { const f = d.from[1] + j / 2.5, c = d.cones, a = c[0][1], b = c.at(-1)[1], e = f < a - 6 || f > b + 6 ? 0 : Math.cos((f - a) / 12 * Math.PI); l.push([1.75 * e, f, 0]); } return [{ back: false, pts: l }]; }
  let [r, f, h] = d.from; h *= RAD; r -= AXLE * Math.sin(h); f -= AXLE * Math.cos(h); const out = []; const mark = (leg, i) => leg.pts.push([r + AXLE * Math.sin(h), f + AXLE * Math.cos(h), h / RAD, i]);
  for (const [i, [len, R]] of d.steps.entries()) {
    const back = len < 0; let leg = out.at(-1); if (!leg || leg.back !== back) { leg = { back, pts: [] }; out.push(leg); mark(leg, i); }
    const n = Math.ceil(Math.abs(len) / 0.25), ds = len / n; for (let j = 0; j < n; j++) { const t = R ? ds / R : 0; r += ds * Math.sin(h + t / 2); f += ds * Math.cos(h + t / 2); h += t; mark(leg, i); }
  }
  return out;
}

export function yardCars() { const seen = new Set(), l = []; for (const d of DRILLS) for (const [r, f, h] of d.cars || []) { const p = place(d, r, f, h), k = `${p.x.toFixed(1)},${p.z.toFixed(1)}`; if (!seen.has(k)) { seen.add(k); l.push({ ...p, tint: l.length % 7 }); } } return l; }
// Short pieces of fence: solid for the car, but too small to push the cameras about.
export function fence() { const l = [], { x0, x1, z0, z1 } = YARD, n = 1.1; for (let x = x0; x < x1; x += n) for (const z of [z0, z1]) l.push([x + n / 2, z, Math.PI / 2, n / 2, 0.06]); for (let z = z0; z < z1; z += n) for (const x of [x0, x1]) l.push([x, z + n / 2, 0, n / 2, 0.06]); return l; }

export const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
export function rate(cones, kerbs, cars, extra) { if (cars) return 1; const hits = cones + kerbs; return !hits && extra <= 2 ? 3 : hits <= 1 && extra <= 5 ? 2 : 1; }

// ---- one go at an exercise
export class Drill {
  constructor(d) { this.drill = d; this.t = 0; this.turns = 0; this.cones = this.kerbs = this.hits = 0; this.sense = 0; this.run = 0; this.still = 0; this.done = 0; this.hint = ''; this.hitT = this.kerbT = 0; this.kerbOn = false; this.lost = false; this.gate = 0; this.from = place(d, ...d.from); this.goal = place(d, ...d.to); this.down = new Map(); this.trail = []; this.marks = []; this.at = 0; this.path = d.weave ? null : route(d).flatMap(({ back, pts }) => pts.map((p) => ({ p, back }))); this.now = this.advice(...d.from); }
  get standing() { const l = []; this.drill.cones?.forEach(([r, f], i) => { if (!this.down.has(i)) l.push({ ...place(this.drill, r, f), hl: CONE, hw: CONE }); }); return l; } // for the parking sensors
  get step() { return null; } // it is not one of the first lesson's steps
  get over() { return this.done > 0; }
  get extra() { return Math.max(0, this.turns - this.drill.base); }

  // How far along the suggested way the car is, and so what to do next: which way to go, how to hold
  // the wheel (`R`, the radius: positive right, 0 straight) and the place where that changes.
  advice(r, f, h) {
    const d = this.drill, P = this.path;
    if (!P) { const c = d.cones[this.gate]; return c ? { gap: this.gate % 2 ? 'left' : 'right', stop: [c[0] + (this.gate % 2 ? -1.75 : 1.75), c[1]] } : { end: true, stop: d.to }; }
    const from = (j) => Math.hypot(P[j].p[0] - r, P[j].p[1] - f) + Math.abs(wrap((P[j].p[2] - h) * RAD)) * 2.3, best = (a, b, ok = () => true) => { let at = -1, m = 1e9; for (let j = a; j <= b; j++) if (ok(j) && from(j) < m) { m = from(j); at = j; } return [at, m]; };
    const last = P.length - 1, edge = (j, s) => { while (P[j + s] && P[j + s].back === P[j].back) j += s; return j; }, ahead = (j) => { const [a, b] = P[j].p; return ((a - r) * Math.sin(h * RAD) + (b - f) * Math.cos(h * RAD)) * (P[j].back ? -1 : 1); };
    let e = edge(this.at, 1), [at, m] = best(Math.max(edge(this.at, -1), this.at - 12), Math.min(e, this.at + 16));
    if (m > 1.5) { const way = this.sense ? this.sense < 0 : P[this.at].back, [j, n] = best(0, last, (k) => P[k].back === way); if (j >= 0 && n < 1) { at = j; m = n; e = edge(at, 1); } } // it came back to the plan somewhere else
    if (e < last && Math.hypot(P[e].p[0] - r, P[e].p[1] - f) < 2.5 && (ahead(e) < 0.7 || (this.sense && this.sense < 0 !== P[e].back))) { at = e + 1; e = edge(at, 1); }
    this.at = at; const i = P[Math.min(e, at + 2)].p[3]; let z = at; while (z < e && P[z + 1].p[3] <= i) z++;
    return { back: P[at].back, R: d.steps[i][1], stop: P[z].p, off: m > 1.5, end: e === last && ahead(last) < 0.8 };
  }

  // Returns what just happened: 'cone', 'kerb', 'lost', 'done' or null.
  update(dt, car, bumped) {
    if (this.over || this.lost) return null; const d = this.drill, [r, f, h] = local(d, car); let what = null;
    if (car.speed > 0.05 || this.run) this.t += dt; const z = this.trail.at(-1); if (!z || Math.hypot(z[0] - r, z[1] - f) > 0.3) this.trail.push([r, f]);
    if (Math.abs(car.vx) > 0.08) { const s = Math.sign(car.vx); if (s !== this.sense) { this.next = s === this.way ? (this.next || 0) + car.speed * dt : car.speed * dt; this.way = s; if (this.next > 0.3) { if (this.sense) this.turns++; this.sense = s; this.next = 0; } } else { this.next = 0; this.way = s; } this.run += car.speed * dt; }
    if (bumped) { if (this.hitT <= 0) { this.hits++; this.marks.push([r, f]); } this.hitT = 1.5; } else this.hitT -= dt;
    const me = { x: car.x, z: car.z, psi: car.psi, hl: HL, hw: HW };
    d.cones?.forEach(([a, b], i) => { if (this.down.has(i) || Math.hypot(a - r, b - f) > 3) return; const p = place(d, a, b); if (!overlap(me, { ...p, hl: CONE, hw: CONE })) return; const v = Math.sign(car.vx) || 1, side = Math.sin(car.psi) * (p.z - car.z) - Math.cos(car.psi) * (p.x - car.x) > 0 ? 1 : -1; const s = Math.sin(car.psi), c = Math.cos(car.psi); this.down.set(i, { x: p.x + s * v * 0.9 - c * side * 0.55, z: p.z + c * v * 0.9 + s * side * 0.55, psi: car.psi + side * 0.8 }); this.cones++; this.marks.push([a, b]); what = 'cone'; });
    const wheels = { ...me, hl: 1.55, hw: 0.86 }, on = (d.kerbs || []).some(([r0, f0, r1, f1]) => { if (r < r0 - 3 || r > r1 + 3) return false; const p = place(d, (r0 + r1) / 2, (f0 + f1) / 2); return overlap(wheels, { ...p, hl: (f1 - f0) / 2, hw: (r1 - r0) / 2 }); });
    if (on && !this.kerbOn) { this.kerbs++; this.marks.push([r, f]); what = 'kerb'; } this.kerbOn = on;
    if (d.weave) { const c = d.cones[this.gate]; if (c && f > c[1]) { if (Math.sign(r) !== (this.gate % 2 ? -1 : 1)) { this.lost = true; return 'lost'; } this.gate++; } }
    this.now = this.advice(r, f, h);
    // Standing still for a second in the box, facing the right way, is the end of it.
    const [R, F, H] = d.to, a = ((h - H + 540) % 360) - 180, s = Math.sin(H * RAD), c = Math.cos(H * RAD), across = (r - R) * c - (f - F) * s, along = (r - R) * s + (f - F) * c, near = Math.hypot(across, along);
    this.still = car.speed < 0.08 && this.run > 2 ? this.still + dt : 0; this.hint = '';
    if (near < 4.5 && this.still > 0.4) {
      const tan = Math.abs(a) * RAD, wide = HW * Math.cos(tan) + HL * Math.sin(tan), long = HL * Math.cos(tan) + HW * Math.sin(tan), [bw, bl] = d.box;
      if (Math.abs(a) > 90) this.hint = 'Your car must face the other way.';
      else if (Math.abs(a) > 9) this.hint = `Not straight yet: the front points too far ${a > 0 ? 'right' : 'left'}.`;
      else if (Math.abs(across) + wide > bw + 0.12) this.hint = `Too far to the ${across > 0 ? 'right' : 'left'}.`;
      else if (Math.abs(along) + long > bl + 0.2) this.hint = along > 0 ? 'Too far forwards. Go back a little.' : 'Too far back. Go forwards a little.';
      else if (this.still > 1) { this.done = rate(this.cones, this.kerbs, this.hits, this.extra); return 'done'; } else this.hint = 'Good. Stay there.';
    }
    return what;
  }
  get score() { const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; return [this.drill.cones && (this.cones ? many(this.cones, 'cone') + ' down' : 'No cones down'), this.drill.kerbs && (this.kerbs ? `Kerb touched${this.kerbs > 1 ? ` ${this.kerbs} times` : ''}` : 'Kerb not touched'), this.hits ? 'Hit a parked car' : '', this.extra ? many(this.extra, 'extra change') + ' of direction' : ''].filter(Boolean); }
}

// ---- the plan of an exercise, for the cards, its page and the map
export function plan(d, down = null, alone = false, run = null) { // run: also the way you went, in blue
  // alone: just the ground, for the map, where the car is drawn on top
  const [r0, f0, r1, f1] = d.view, land = d.turn && !alone, W = land ? f1 - f0 : r1 - r0, H = land ? r1 - r0 : f1 - f0, X = (r, f) => (land ? [f - f0, r - r0] : [r - r0, f1 - f]).map((v) => v.toFixed(2)).join(' '), turn = land ? 90 : 0;
  const car = (r, f, h, fill, ghost = '') => `<g transform="translate(${X(r, f)}) rotate(${h + turn})"><rect x="-.9" y="-2.13" width="1.8" height="4.26" rx=".45" fill="${fill}" ${ghost}/>${ghost ? '' : '<rect x="-.7" y="-1.05" width="1.4" height=".75" rx=".15" fill="#1c2329"/><rect x="-.7" y="1.05" width="1.4" height=".45" rx=".15" fill="#1c2329"/>'}</g>`;
  const rect = (a, b, c, e, more) => { const [x, y] = X(a, b).split(' ').map(Number), [u, v] = X(c, e).split(' ').map(Number); return `<rect x="${Math.min(x, u)}" y="${Math.min(y, v)}" width="${Math.abs(u - x)}" height="${Math.abs(v - y)}" ${more}/>`; };
  let s = rect(r0, f0, r1, f1, 'fill="#3b444b"'); for (const [a, b, c, e] of d.kerbs || []) s += rect(a, Math.max(b, f0), c, Math.min(e, f1), 'fill="#8d949a"');
  if (d.stalls) { const q = d.stalls; for (let r = q.r0; r < q.r1 + 0.1; r += q.gap) s += `<path d="M${X(r, q.f0)}L${X(r, q.f1)}" stroke="#e9ecee" stroke-width=".14"/>`; }
  for (const [r, f, h] of d.cars || []) if (f > f0 && f < f1) s += car(r, f, h, '#8fa3b1');
  s += `<g transform="translate(${X(d.to[0], d.to[1])}) rotate(${d.to[2] + turn})"><rect x="${-d.box[0]}" y="${-d.box[1]}" width="${d.box[0] * 2}" height="${d.box[1] * 2}" fill="#7fc45a33" stroke="#7fc45a" stroke-width=".2"/></g>`;
  const legs = route(d), head = (p, q) => Math.atan2(...(land ? [q[0] - p[0], q[1] - p[1]] : [-(q[1] - p[1]), q[0] - p[0]])) / RAD;
  for (const { back, pts } of legs) { const l = pts.filter((_, i) => i % 3 === 0 || i === pts.length - 1), z = l.at(-1), w = Math.max(0.16, Math.max(W, H) / 110); s += `<path d="M${l.map(([r, f]) => X(r, f)).join('L')}" fill="none" stroke="${back ? '#f4c81d' : '#fff'}" stroke-width="${w}" ${back ? `stroke-dasharray="${w * 4} ${w * 2.4}"` : ''}/><path transform="translate(${X(z[0], z[1])}) rotate(${head(l.at(-2), z)}) scale(${w})" d="M-3.4-3.2 2.4 0-3.4 3.2z" fill="${back ? '#f4c81d' : '#fff'}"/>`; }
  for (const [i, [r, f]] of (d.cones || []).entries()) if (!down?.has(i)) s += `<circle cx="${X(r, f).split(' ')[0]}" cy="${X(r, f).split(' ')[1]}" r="${d.turn ? 0.55 : 0.36}" fill="#ff7a1a"/>`;
  if (run) { const w = Math.max(0.2, Math.max(W, H) / 85); s += `<path d="M${run.trail.map(([r, f]) => X(r, f)).join('L')}" fill="none" stroke="#6aa7ee" stroke-width="${w}" stroke-linejoin="round"/>`; for (const [r, f] of run.marks) s += `<path transform="translate(${X(r, f)}) scale(${w})" d="M-4-4 4 4M4-4-4 4" stroke="#ff5a42" stroke-width="2"/>`; }
  if (!alone) s += car(d.from[0], d.from[1], d.from[2], '#fff');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${alone ? `width="${W * 20}" height="${H * 20}"` : ''} aria-hidden="true">${s}</svg>`;
}

const pics = new Map();
export function drawPlan(g, w, h, run, car, dot = false) { // the live map: the same plan, with the car where it is now
  // Close enough to see the gaps, so a long exercise scrolls along with the car. dot: mark where the next change is
  const d = run.drill, key = `${d.id}:${[...run.down.keys()].join()}`; let im = pics.get(key); if (!im) { if (pics.size > 24) pics.clear(); im = new Image(); im.src = `data:image/svg+xml,${encodeURIComponent(plan(d, run.down, true))}`; pics.set(key, im); }
  const [r, f, a] = local(d, car), [r0, f0, r1, f1] = d.view, k = Math.max(Math.min(w / (r1 - r0), h / (f1 - f0)), Math.min(w, h) / 27), slide = (size, len, at) => (len * k <= size ? (size - len * k) / 2 : Math.max(size - len * k, Math.min(0, size / 2 - at * k))), x = slide(w, r1 - r0, r - r0), y = slide(h, f1 - f0, f1 - f); g.fillStyle = '#20272c'; g.fillRect(0, 0, w, h); if (im.complete && im.naturalWidth) { g.drawImage(im, x, y, (r1 - r0) * k, (f1 - f0) * k); drawPlan.last = im; } else if (drawPlan.last?.key === d.id) g.drawImage(drawPlan.last, x, y, (r1 - r0) * k, (f1 - f0) * k); im.key = d.id;
  g.save(); g.translate(x + (r - r0) * k, y + (f1 - f) * k); g.rotate(a * RAD); g.fillStyle = '#2f8dff'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.roundRect(-HW * k, -HL * k, HW * 2 * k, HL * 2 * k, 0.4 * k); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -1.7 * k); g.lineTo(0.55 * k, -0.7 * k); g.lineTo(-0.55 * k, -0.7 * k); g.fill(); g.restore();
  if (dot && run.now?.stop) { const [p, q] = run.now.stop; g.beginPath(); g.arc(x + (p - r0) * k, y + (f1 - q) * k, 15, 0, 7); g.fillStyle = '#fff'; g.strokeStyle = '#14171a'; g.lineWidth = 7; g.stroke(); g.fill(); }
}
