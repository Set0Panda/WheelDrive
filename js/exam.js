// The examiner: gives directions, watches the driving and marks it the way the
// DGT marks the class B road test. Severities follow "Criterios de calificación"
// (DGT, December 2026): E = eliminatoria, D = deficiente, L = leve. `ref` is the
// section of that document.
import { PSI, mod4, wrap } from './town.js';
import { extra } from './traffic.js';

export const FAULTS = {
  crash: ['E', 'Colisión o pérdida de control', 'Collision', '15.1', 'Slow down earlier and leave more space.'],
  pedHit: ['E', 'Atropello de un peatón', 'You hit a pedestrian', '15.1', 'Always be ready to stop at a crossing.'],
  riderHit: ['E', 'Atropello de un ciclista o patinete', 'You hit a cyclist or e-scooter', '15.1', 'Stay behind until there is room to pass.'],
  riderE: ['E', 'Reducir peligrosamente la separación lateral con un ciclista', 'Passed a cyclist or e-scooter dangerously close', '4.3', 'Leave at least 1.5 metres, or stay behind.'],
  riderD: ['D', 'Reducir la separación lateral con un ciclista', 'Passed a cyclist or e-scooter with less than 1.5 metres', '4.3', 'Leave at least 1.5 metres, or stay behind.'],
  riderClose: ['D', 'No dejar cinco metros con el ciclista que precede', 'Followed a cyclist closer than 5 metres', '4.2', 'Stay at least 5 metres behind until you can pass.'],
  evasive: ['E', 'Obligar a otro vehículo a una maniobra brusca', 'You made another driver brake hard', '15.1.2', 'Wait for a bigger gap.'],
  red: ['E', 'No respetar el semáforo en rojo', 'Went through a red light', '11.3', 'Look for the lights as soon as you enter the street.'],
  amber: ['D', 'Rebasar el semáforo en ámbar pudiendo detenerse', 'Went through amber when you could have stopped', '11.3', 'Amber means stop unless stopping would be unsafe.'],
  stop: ['E', 'No detenerse en el STOP', 'Did not stop completely at the STOP sign', '11.4', 'The wheels must stop turning, just before the line.'],
  giveWay: ['E', 'No ceder el paso', 'Did not give way to a vehicle with priority', '7.5 / 11.4', 'If they would have to slow down for you, wait.'],
  pedE: ['E', 'No dejar pasar a un peatón que cruza', 'Did not let a pedestrian finish crossing', '11.5.2', 'Someone on the crossing near your lane: stop.'],
  pedD: ['D', 'Obstaculizar a un peatón en el paso', 'Drove on while a pedestrian was waiting or crossing', '11.5.2', 'Stop for people waiting to cross too.'],
  noEntry: ['E', 'Circular por dirección prohibida', 'Drove the wrong way down a one-way street', '11.4', 'Look for the red and white no-entry sign.'],
  ringWrong: ['E', 'Circular en sentido contrario en la glorieta', 'Went round the roundabout the wrong way', '7.3', 'Keep the island on your left.'],
  oncoming: ['E', 'Circular por el sentido contrario', 'Drove on the wrong side of the road', '11.5.1', 'Keep to the right of the centre line.'],
  solid: ['E', 'Atravesar la línea longitudinal continua', 'Crossed the solid centre line', '11.5.1', 'Never cross a solid centre line.'],
  line: ['L', 'Circular sobre la línea discontinua', 'Drove on top of a broken line', '11.5.1', 'Stay in the middle of your lane.'],
  speedE: ['E', 'Exceso de velocidad de más de 30 km/h', 'More than 30 km/h over the limit', '4.5', 'Check the speed after every turn.'],
  speedD: ['D', 'Exceso de velocidad de más de 20 km/h', 'More than 20 km/h over the limit', '4.5', 'One lane each way in town is 30.'],
  speedL: ['L', 'Exceso de velocidad de más de 10 km/h', 'More than 10 km/h over the limit', '4.5', 'One lane each way in town is 30, two lanes is 50.'],
  slow: ['L', 'Velocidad anormalmente reducida', 'Too slow for no reason', '4.4', 'When the road is clear, get close to the limit.'],
  idle: ['L', 'Detenerse o no reanudar la marcha sin necesidad', 'Waited when you could go', '7.6', 'When it is clear, move off.'],
  close: ['D', 'Circular notablemente próximo a otro vehículo', 'Too close to the car in front', '4.2', 'Leave about two seconds.'],
  kerbE: ['E', 'Subir al bordillo', 'Front wheel went up the kerb', '15.2', 'Turn a little later and take the corner slower.'],
  kerbL: ['L', 'Subir al bordillo con la rueda posterior', 'Rear wheel touched the kerb', '15.2', 'Start the turn a little later: the back wheels cut in.'],
  noSignal: ['L', 'Omitir la señal reglamentaria', 'No indicator', '7.2', 'Mirror, indicator, then move.'],
  wrongSignal: ['L', 'Señalizar al contrario', 'Indicated the wrong way', '7.2', 'Check which arrow is blinking.'],
  lateSignal: ['L', 'Señalizar sin la suficiente antelación', 'Indicated too late', '7.2', 'Indicate well before you slow down.'],
  ringSignal: ['L', 'No señalizar la salida de la glorieta', 'No right indicator when leaving the roundabout', '7.2', 'Indicate right just after passing the exit before yours.'],
  leftOn: ['L', 'No extinguir la señalización', 'Left the indicator on', '7.2', 'Cancel it once the manoeuvre is done.'],
  position: ['L', 'Posición inadecuada en la intersección', 'Turned from the wrong lane', '7.3', 'Left turn: left lane. Right turn: right lane.'],
  rightLane: ['L', 'No circular por el carril derecho', 'Stayed in the left lane', '4.1', 'Go back to the right lane when you can.'],
  cutIn: ['D', 'Desplazamiento lateral obstaculizando', 'Changed lane into another car’s way', '5.3', 'Check the mirror and over your shoulder first.'],
  overshoot: ['L', 'Rebasar la línea de detención', 'Stopped past the line', '11.5.2', 'Aim to stop with the line still visible.'],
  harsh: ['L', 'Frenada brusca', 'Braked harshly', '13.1.3', 'Look further ahead and brake earlier.'],
  parkOut: ['E', 'Estacionado sobresaliendo más de la mitad', 'Parked with over half the car sticking out', '9.4', 'Reverse in closer to the kerb.'],
  parkPart: ['D', 'Estacionado sobresaliendo de la línea', 'Parked partly outside the space', '9.4', 'Finish nearer the kerb.'],
  parkAngle: ['L', 'Vehículo oblicuo en el estacionamiento', 'Parked at an angle', '9.4', 'Straighten up before you finish.'],
  parkFar: ['L', 'No aprovechar el espacio disponible', 'Parked too far from the kerb', '9.4', 'Aim for about 30 cm from the kerb.'],
  parkTime: ['L', 'Estacionamiento en más de 2 minutos', 'Parking took over 2 minutes', '9.4', 'The limit is two minutes.'],
  noLights: ['L', 'No utilizar el alumbrado de cruce', 'Drove without dipped headlights', '12.3', 'Switch them on at dusk, at night, in rain and in fog.'],
  noLightsE: ['E', 'Circular sin alumbrado con notable falta de visibilidad', 'Kept driving without headlights after being told', '12.1', 'Check that the green light symbol is on.'],
  noWipers: ['L', 'No utilizar el limpiaparabrisas', 'Drove in the rain without wipers', '14.1', 'Switch them on before you move off.'],
  noWipersE: ['E', 'No utilizar el limpiaparabrisas siendo imprescindible', 'Kept driving without wipers after being told', '14.1', 'You must be able to see through the glass.'],
  checks: ['L', 'No comprobar correctamente el estado general del vehículo', 'Vehicle check answered wrongly', '1', ''],
  reverse: ['L', 'Marcha atrás de más de 15 metros', 'Reversed more than 15 metres', '9.4', 'Start the manoeuvre closer to the space.'],
};
// Short lessons on one skill. `at` says whether arriving at this junction from this direction is what
// the lesson is about; `goal` is how many clean ones finish it; `faults` are the mistakes it helps with.
export const LESSONS = {
  rounds: { name: 'Roundabouts', one: 'roundabout', goal: 4, at: (n) => n.type === 'round', faults: ['ringWrong', 'ringSignal'] },
  giveway: { name: 'STOP and giving way', one: 'junction', goal: 5, at: (n, dir) => n.type === 'right' || (n.type === 'stop' || n.type === 'yield') && n.minor.includes(dir), faults: ['stop', 'giveWay', 'evasive', 'idle'] },
  lights: { name: 'Traffic lights, lanes and turns', one: 'junction', goal: 5, at: (n) => n.type === 'lights', faults: ['red', 'amber', 'overshoot', 'position', 'rightLane', 'cutIn', 'noSignal', 'wrongSignal', 'lateSignal'] },
  speed: { name: 'Speed, distance and lane', one: 'street', goal: 6, at: () => false, faults: ['speedE', 'speedD', 'speedL', 'slow', 'close', 'oncoming', 'solid', 'line', 'noEntry', 'kerbE', 'kerbL', 'leftOn'] },
  hazards: { name: 'Hazards: children, cyclists, vans, buses', one: 'hazard', goal: 5, at: () => false, faults: ['pedHit', 'pedE', 'pedD', 'riderHit', 'riderE', 'riderD', 'riderClose', 'crash', 'harsh'] },
  park: { name: 'Parallel parking', one: 'parking', goal: 2, at: () => false, faults: ['parkOut', 'parkPart', 'parkAngle', 'parkFar', 'parkTime', 'reverse'] },
};
// The lesson that helps most with these mistakes, or null.
export function lessonFor(ids) {
  const n = {}; for (const id of ids) for (const k in LESSONS) if (LESSONS[k].faults.includes(id)) n[k] = (n[k] || 0) + { E: 3, D: 2, L: 1 }[FAULTS[id][0]];
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || null;
}
const ORD = [['primera', 'first'], ['segunda', 'second'], ['tercera', 'third'], ['cuarta', 'fourth']];

export const verdict = (faults) => { // one E, two D, one D and five L, or ten L
  const n = { E: 0, D: 0, L: 0 }; for (const f of faults) n[f.sev]++;
  return { ...n, pass: !(n.E || n.D >= 2 || (n.D >= 1 && n.L >= 5) || n.L >= 10) };
};

export class Exam {
  constructor(town, traffic) { this.town = town; this.traffic = traffic; this.onSay = () => {}; this.onFault = () => {}; this.onEnd = () => {}; this.onDrill = () => {}; }

  start(car, { exam, minutes, lesson = null, again = null }) { // again: one place from the report, to be driven once without a mistake
    const kind = again ? { name: again.en, one: 'try', goal: 1, at: (n, dir) => n === again.node && dir === again.dir, spot: again } : LESSONS[lesson];
    this.trail = []; this.trailS = 9; this.street = null; this.turned = null;
    this.lesson = kind ? { id: again ? 'again' : lesson, ...kind, ok: 0, tries: 0, mark: 0, rels: {}, end: 0 } : null; if (this.lesson) { minutes = 15; this.routes(); }
    this.car = car; this.exam = exam; this.goal = minutes * 60; this.time = 0; this.dist = 0;
    this.faults = []; this.cool = {}; this.timers = {}; this.phase = 'out'; this.plan = null; this.entry = null; this.over = null;
    this.ind = 0; this.indT = 99; this.indS = 99; this.indTurn = 0; this.look = -99; this.looks = [0, 0]; this.seen = {}; this.reversed = 0; this.done = false; this.edgeKey = null; this.lane = null; this.limitSince = 0; this.limit = 30; this.off = {}; this.again = null;
    const g = this.town.start, p = this.town.point(g.edge, g.sense, g.s, g.edge.hw - 1.13);
    this.safe = { x: p.x, z: p.z, psi: p.psi };
    if (again) { const e = again.edge, q = this.town.point(e, again.sense, again.s, this.town.laneLat(e, 0)); this.safe = { x: q.x, z: q.z, psi: q.psi }; this.phase = 'drive'; this.say('Vamos a repetirlo.', 'Let us try that one again. Drive on when you are ready.'); return; }
    this.say('Buenos días. Cuando pueda, incorpórese a la circulación.', 'Good morning. When it is safe, pull out and drive on.', 'left');
  }

  restart(p) { // after a crash: parked, so pulling out is marked as at the start
    this.edgeKey = null; this.entry = null; this.phase = p ? 'out' : 'drive'; if (!p) return; this.plan = null; this.moved = false; this.safe = { x: p.x, z: p.z, psi: p.psi }; this.say('Cuando pueda, incorpórese a la circulación.', 'When it is clear, indicate left and pull out.', 'left');
  }

  say(es, en, icon = null) { this.last = { es, en, icon }; this.onSay(es, en, icon); }

  fault(id, wait = 8) {
    if (this.done || this.lesson?.end || this.cool[id] > this.time) return;
    this.cool[id] = this.time + wait;
    const [sev, es, en, ref, tip] = FAULTS[id], f = { id, sev, es, en, ref, tip, t: this.time, x: this.car.x, z: this.car.z, spot: this.spot(id, en) };
    this.faults.push(f); this.onFault(f);
    if (this.exam && sev === 'E') this.finish('fail');
  }

  // Where to start again to get another go at a mistake: the street and the turn it belongs to.
  spot(id, en) {
    const T = this.town, w = this.w, e = this.entry; if (id.startsWith('park') || id === 'reverse' || this.phase === 'park') return { park: true };
    if (!w || this.phase === 'out' || /^no(Lights|Wipers)/.test(id)) return null;
    let q = this.leaving || (e && { node: e.node, dir: e.dir, out: e.out });
    if (!q && w.edge) { const p = this.plan; q = this.turned && (w.s < 45 || id === 'noEntry') ? this.turned : { node: w.dest, dir: w.dir, out: p?.node === w.dest ? p.outDir : null, at: w.s }; }
    if (!q) return null;
    const edge = q.node.arms[mod4(q.dir + 2)], sense = q.dir < 2 ? 1 : -1; if (!edge || (edge.oneway && edge.oneway !== sense)) return null;
    const first = T.origin(edge, sense).S[edge.axis] + 5, s = Math.max(first, Math.min(edge.len - q.node.S[edge.axis] - 110, (q.at ?? Infinity) - 60));
    return { edge, sense, s, node: q.node, dir: q.dir, out: q.out, en };
  }

  missed(q) { const [sev, es, en, ref] = FAULTS.checks; this.faults.push({ id: 'checks', sev, es, en, ref, tip: `${q.en} ${q.a}. ${q.why}`, t: 0, x: this.car.x, z: this.car.z, spot: null }); } // the question before the drive

  finish(why) { if (this.done) return; this.done = true; this.onEnd(why, verdict(this.faults)); }

  // The next thing to do, for practice: rules first, then the route. `k` names the controls.
  coach(k, car) {
    const T = this.town, TR = this.traffic, w = this.w, v = car.speed, p = this.plan; if (!w || this.done) return '';
    if (this.needs?.lights && !k.on.lights) return `Switch on the headlights (${k.lights}).`; if (this.needs?.wipers && !k.on.wipers) return `Switch on the wipers (${k.wipers}).`;
    const side = (r) => (r > 0 ? 'right' : 'left'), key = (r) => (r > 0 ? k.right : k.left);
    if (this.phase === 'parked') return '';
    if (this.phase === 'out') {
      const e = w.edge; if (!e) return '';
      if (this.ind !== -1) return `Indicate left (${k.left}).`;
      const coming = TR.movers.some((o) => o.w?.edge === e && o.w.sense === w.sense && o.w.s < w.s && w.s - o.w.s < 12 + o.v * 5);
      return coming ? 'Wait: a car is coming from behind.' : 'Check the mirror. Clear? Press the throttle gently and steer out.';
    }
    if (this.phase === 'park') {
      const past = w.s - this.gap.s;
      if (car.gear > 0 && this.reversed < 0.5) return past < 4 ? `Free space ${past < -8 ? 'ahead' : 'beside you'}. Drive slowly past it, close to the parked cars.` : v > 0.2 ? 'Stop here, next to the car in front of the space.' : k.hold ? `Keep the brake on and hold the ${k.down} for a moment for reverse (R).` : `Pull the ${k.down} for reverse (R).`;
      return `Reverse in slowly. Straight and near the kerb? Stop and press the handbrake (${k.hand}).`;
    }
    if (car.gear < 0) return `You are in reverse. Stop, then pull the ${k.up} for D.`;
    if (this.redHold) return v < 0.3 ? 'Wait for green.' : 'You are over the line. Stop now.';
    const e = this.entry;
    if (!w.edge) {
      if (w.node?.type !== 'round' || !e || !p || p.node !== w.node || this.ind === 1) return '';
      const out = w.node.arms[p.outDir], q = T.point(out, p.outDir < 2 ? 1 : -1, 17, 1.6);
      return Math.hypot(q.x - car.x, q.z - car.z) < 17 ? `Your exit: indicate right (${k.right}).` : 'Keep the island on your left.';
    }
    const H = TR.hz, n0 = H.busy ? H.now : null; if (n0?.type === 'kid' && n0.step < 0) return 'A child is playing by the road: ease off and be ready to stop.'; if (n0?.type === 'kid') return n0.step < 2 ? `${n0.lead.kind === 'dog' ? 'Dog' : 'Ball'} in the road: a child may follow. Brake.` : 'Wait until the child is back on the pavement.'; if (n0?.type === 'out') return 'A parked car is pulling out: slow down and let it go.'; if (n0) return 'Car door opening: slow down and leave it room.';
    { const b = H.block(w, 34), e = w.edge; if (b) { const bus = b.q.bus, what = bus ? 'Bus at its stop' : 'Van blocking the lane', free = b.q.across === false || e.lanes === 2, busy = !free && TR.movers.some((o) => o.w?.edge === e && o.w.sense !== w.sense && o.v > 0.5 && e.len - o.w.s > w.s && e.len - o.w.s < w.s + b.d + 60); return busy ? `${what}: wait behind it, a car is coming.` : `${what}: ${bus ? 'wait, or ' : ''}indicate left (${k.left}) and go round when it is clear.`; } }
    if (this.pedAhead(w)) return v < 0.3 ? 'Wait until the pedestrian has crossed.' : 'Pedestrian: stop before the crossing.';
    const n = w.dest, minor = n.minor.includes(w.dir), rel = p?.node === n ? p.rel : 0, near = w.rem < 45, wait = near && n.type !== 'bend' && n.type !== 'lights' && TR.conflicts(n, w.dir, rel, car, n.type === 'round' ? 2.4 : 5).length;
    const turn = n.type === 'round' || !p || p.node !== n || p.only || p.rel === 0 ? 0 : p.rel === 1 ? 1 : -1;
    if (turn && near && w.rem > Math.max(14, v * v / 5) && this.ind !== turn && !(w.edge.lanes === 2 && w.lane !== (turn > 0 ? 0 : 1))) return `Indicate ${side(turn)} now (${key(turn)}).`;
    if (n.type === 'lights' && near && w.rem > 0) {
      const s = T.signal(n, w.dir, TR.time);
      if (s === 'r') return v < 0.3 ? 'Wait for green.' : 'Red light: stop before the line.';
      if (s === 'a' && w.rem > v * v / 6) return 'Amber: stop before the line.';
      if (v < 0.5 && w.rem < 12) return rel === 3 ? 'Green: let oncoming cars pass, then turn left.' : 'Green: go.';
    }
    if (n.type === 'stop' && minor && near) { if (this.stoppedFor !== n) return 'STOP: stop completely at the line.'; return wait ? 'Wait for a gap.' : 'Clear: go.'; }
    if (wait && w.rem < 30) return n.type === 'round' ? 'Give way to cars already on the roundabout.' : 'Give way: a car is coming.';
    { const r = H.ahead(w); if (r) return `${r.r.kind === 'scooter' ? 'E-scooter' : 'Cyclist'} ahead: ${r.d < 9 && v > 2 ? 'drop back to about 5 metres' : 'stay behind'}, or pass with 1.5 metres to spare.`; }
    if (v * 3.6 > this.limit + 4) return `Slow down: the limit is ${this.limit}.`;
    if (p && p.node === n && p.said && !p.only) {
      const d = Math.max(10, Math.round(w.rem / 10) * 10);
      if (turn && w.edge.lanes === 2 && w.rem > 25 && w.lane !== (turn > 0 ? 0 : 1)) return this.ind === turn ? `Clear? Move into the ${side(turn)} lane.` : `Indicate ${side(turn)} (${key(turn)}) and move into the ${side(turn)} lane.`;
      if (turn && w.rem < 45 && this.ind !== turn) return `Indicate ${side(turn)} now (${key(turn)}).`;
      if (w.rem > 12) return n.type === 'round' ? `Roundabout in ${d} m: slow down and look left.` : turn ? `Turn ${side(turn)} in ${d} m.` : '';
    }
    return this.held('go', v < 0.3 && w.rem > 12 && this.leadGap(w) > 10, 2, 1 / 60) ? 'Clear: drive on.' : '';
  }

  // True while `cond` has held for `secs`.
  held(key, cond, secs, dt) { this.timers[key] = cond ? (this.timers[key] || 0) + dt : 0; return this.timers[key] >= secs; }

  setInd(v) { this.ind = this.ind === v ? 0 : v; this.indT = 0; this.indS = 0; this.indTurn = 0; }

  cancelInd(steer) { if (!this.ind) return; this.indTurn = Math.max(this.indTurn, steer * this.ind); if (this.indTurn > 0.22 && steer * this.ind < 0.04) { this.ind = 0; this.indT = 0; } }

  // Was the indicator right for this move? want: -1 left, 1 right.
  checkSignal(want, e = this) {
    if (e.ind === want) { if (e.indT < 1.2 && e.indS < 14) this.fault('lateSignal', 5); } else if (e.ind !== 0) this.fault('wrongSignal', 5); else if (this.company()) this.fault('noSignal', 5);
  }
  // A missing signal only counts when there is somebody about to see it (sections 3.2, 5.2, 7.2).
  company() { const c = this.car, TR = this.traffic, near = (o, d) => Math.hypot(o.x - c.x, o.z - c.z) < d; return TR.movers.some((o) => near(o, 70)) || TR.hz.riders.some((o) => near(o, 70)) || TR.peds.some((o) => near(o, 35)); }
  looked() { this.looks[1]++; if (this.time - this.look < 7) this.looks[0]++; }

  // For a lesson: how far it is from the start of each street to the next place worth practising.
  routes() {
    const T = this.town, L = this.lesson, S = []; for (const e of T.edges) for (const s of [1, -1]) if (!e.oneway || e.oneway === s) S.push([e, s, e.id + s]);
    const hit = (e, s) => (L.id === 'hazards' ? !e.rural : L.id === 'speed' ? !e.rural && e.len > 80 : L.id === 'park' ? e.park && !e.oneway && T.gaps.some((g) => g.edge === e && g.sense === s && g.s > 45) : L.at(T.dest(e, s), T.dir(e, s)));
    const c = L.cost = {}; for (const [, , k] of S) c[k] = 9e9;
    for (let i = 0; i < 20; i++) for (const [e, s, k] of S) c[k] = e.len + (e.rural ? 500 : 0) + (hit(e, s) ? 0 : Math.min(9e9, ...T.exits(T.dest(e, s), T.dir(e, s)).map(([, o, q]) => c[o.id + q])));
  }
  // One go at the lesson's skill is over.
  drill(clean) {
    const L = this.lesson; if (!L || L.end) return;
    L.tries++; if (clean) L.ok++; this.onDrill(clean, L);
    if (L.ok >= L.goal) { L.end = this.time + 3.5; this.say('Muy bien. Hemos terminado la lección.', 'Well done. That is the end of the lesson.'); }
  }

  choose(w) { // decide the next turn as the driver enters a street
    const T = this.town, n = w.dest, opts = T.exits(n, w.dir);
    const score = ([d, e, sense]) => { const next = T.dest(e, sense); return (this.seen[next.type] || 0) * 2 + (this.seen[e.id] || 0) * 1.5 + (e.rural ? 1 : 0) + Math.random() * 1.5; }, L = this.lesson;
    const drill = L && (([d, e, sense]) => { const rel = mod4(d - w.dir); return L.cost[e.id + sense] + (L.at(n, w.dir) ? (L.rels[rel] || 0) * 90 : 0) + (this.seen[e.id] || 0) * 30 + Math.random() * 40; });
    const same = L?.spot && L.at(n, w.dir) && opts.find(([d]) => d === L.spot.out);
    const [d] = same || opts.map((o) => [o, (drill || score)(o)]).reduce((a, b) => (b[1] < a[1] ? b : a))[0], rel = mod4(d - w.dir);
    if (L) { L.mark = this.faults.length; if (L.at(n, w.dir)) L.rels[rel] = (L.rels[rel] || 0) + 1; }
    this.seen[n.type] = (this.seen[n.type] || 0) + 1; this.seen[w.edge.id] = (this.seen[w.edge.id] || 0) + 1;
    this.plan = { node: n, inDir: w.dir, outDir: d, rel, said: false, only: opts.length === 1 && n.type === 'bend' };
  }

  tell() {
    const p = this.plan; p.said = true; if (p.only) return;
    if (p.node.type === 'round') {
      const outs = this.town.exits(p.node, p.inDir).map(([d]) => mod4(d - p.inDir)), k = [1, 0, 3].filter((r) => outs.includes(r)).indexOf(p.rel);
      this.say(`En la glorieta, tome la ${ORD[k][0]} salida.`, `At the roundabout, take the ${ORD[k][1]} exit.`, 'ring'); return;
    }
    if (p.rel === 0) this.say('Siga recto.', 'Straight on.', 'up');
    else if (p.rel === 1) this.say('En la próxima intersección, gire a la derecha.', 'At the next junction, turn right.', 'right');
    else this.say('En la próxima intersección, gire a la izquierda.', 'At the next junction, turn left.', 'left');
  }

  body() { const c = this.car, sn = Math.sin(c.psi), cs = Math.cos(c.psi); return (f, r) => [c.x + sn * f - cs * r, c.z + cs * f + sn * r]; } // f forwards, r right

  update(dt, ctl) {
    if (this.done) return;
    const c = this.car, T = this.town, TR = this.traffic, v = c.speed, kmh = v * 3.6, w = T.where(c.x, c.z, c.psi), at = this.body();
    c.parking = this.phase === 'park';
    if (this.lesson && (this.lesson.end ? this.time > this.lesson.end : this.time > this.goal)) { this.finish('lesson'); return; }
    this.w = w; this.time += dt; this.dist += v * dt; this.indT += dt; this.indS += v * dt; this.v = v;
    if (ctl.look) this.look = this.time;
    if ((this.trailS += v * dt) > 6) { this.trailS = 0; this.trail.push([c.x, c.z]); } // for the map in the report
    if (this.lesson?.due && this.dist > this.lesson.due) { const L = this.lesson; L.due = 0; this.drill(this.faults.length === L.from); if (!L.ok) this.say('Lo intentamos otra vez.', 'We will go round and try again.'); }
    if (this.phase === 'parked') { // between two goes at parking: start again from the lane beside the space
      if (this.time > this.nextT && !this.lesson.end) { const g = this.gap, q = this.town.point(g.edge, g.sense, g.s, this.town.laneLat(g.edge, 0)); this.safe = { x: q.x, z: q.z, psi: q.psi }; this.phase = 'drive'; this.moveOn = true; } return;
    }
    const parking = this.phase === 'park' || this.phase === 'out';

    // Indicators cancel themselves as the wheel straightens after a turn.
    if (this.phase !== 'out') this.cancelInd(ctl.steer); // pulling out clears it once in the lane

    this.collisions(at, v); this.surprises();
    if (this.done) return;
    this.controls(dt, ctl, v); if (this.done) return;
    if (!parking || this.phase === 'park') this.kerbs(at, v, parking);

    if (this.phase === 'out') this.pullOut(w, dt, v);
    else if (this.phase === 'park') this.parkUpdate(w, dt, ctl, v);

    if (w.edge) this.onEdge(w, dt, v, kmh, ctl, at);
    const front = at(2.05, 0), fw = T.where(front[0], front[1], c.psi);
    this.junction(w, fw, dt, v);
    this.crossings(w, v);

    const lead = this.leadGap(w), busy = this.hazard;
    if (this.held('harsh', c.ax < -8 && v > 3 && !(lead < 18) && !busy, 0.25, dt)) this.fault('harsh', 12);
  }

  // Lights and wipers: a leve and a reminder first, an eliminatoria if it is ignored.
  controls(dt, ctl, v) {
    const need = this.needs || {}; this.off ??= {};
    for (const [k, id, es, en] of [['lights', 'noLights', 'Encienda las luces de cruce.', 'Switch on your dipped headlights.'], ['wipers', 'noWipers', 'Active el limpiaparabrisas.', 'Switch on the wipers.']]) {
      if (!need[k] || ctl[k]) { this.off[k] = 0; continue; }
      const was = this.off[k] || 0, t = this.off[k] = was + (v > 2 ? dt : 0);
      if (was < 6 && t >= 6) { this.fault(id); this.again = { ...this.last, at: this.time + 6 }; this.onSay(es, en, null); }
      if (was < 18 && t >= 18) this.fault(id + 'E');
      if (this.done) return;
    }
    if (this.again && this.time > this.again.at) { const a = this.again; this.again = null; if (a.es === this.last.es) this.onSay(a.es, a.en, a.icon); } // back to the direction it interrupted
  }

  collisions(at, v) { const hit = this.contact; if (hit) { this.fault(hit === 'rider' ? 'riderHit' : hit === 'ped' ? 'pedHit' : 'crash', 3); this.crashed = true; } }

  surprises() { // cyclists passed, and children and doors dealt with
    const H = this.traffic.hz, L = this.lesson; if (H.now && H.now !== this.met) { this.met = H.now; H.now.mark = this.faults.length; }
    for (const q of H.log.splice(0)) { const was = q.type === 'rider' ? this.faults.length : this.met?.mark ?? 0; if (q.gap < 0.75) this.fault('riderE', 5); else if (q.gap < 1.45) this.fault('riderD', 5); if (this.done) return; if (L?.id === 'hazards') this.drill(this.faults.length <= was); }
  }

  kerbs(at, v, parking) {
    const up = (f, r) => !this.town.isRoad(...at(f, r)), front = up(1.2, 0.74) || up(1.2, -0.74), rear = up(-1.36, 0.74) || up(-1.36, -0.74);
    if (front || rear) this.fault(parking || !front ? 'kerbL' : 'kerbE', 10);
  }

  // Going round something that blocks a single lane: indicate, and only when nobody is coming.
  passing(w, van, left) {
    if (!van) { this.round = null; return; } if (w.edge.lanes === 2) return;
    if (left < -0.1 && this.round !== van.q && van.d > -3) { this.round = van.q; this.checkSignal(-1); this.looked(); this.ind = 0; }
    if (left < -0.1 && this.traffic.movers.some((o) => o.w?.edge === w.edge && o.w.sense !== w.sense && (o.blockedBy === this.car || this.traffic.time - (o.yield ?? -9) < 0.2) && o.a < -3.2 && o.v > 3)) this.fault('giveWay', 12);
  }

  leadGap(w) {
    let g = Infinity; if (!w.edge) return g;
    for (const o of this.traffic.movers) if (o.w?.edge === w.edge && o.w.sense === w.sense && Math.abs(o.w.lat - w.lat) < 1.7 && o.w.s > w.s) g = Math.min(g, o.w.s - w.s - 4.2 - extra(o));
    for (const V of this.traffic.hz.vans) if (V.e === w.edge && V.sense === w.sense && V.s > w.s && w.lat > this.town.laneLat(w.edge, 0) - 1.2) g = Math.min(g, V.s - w.s - 4.6);
    return g;
  }

  pullOut(w, dt, v) {
    const e = w.edge; if (!e) { this.phase = 'drive'; return; }
    if (v > 0.6 && !this.moved) { this.moved = true; }
    if (w.lat < e.hw - 2.3 - 0.35) {
      this.checkSignal(-1); this.looked(); this.phase = 'drive'; this.ind = 0;
      const rear = this.traffic.movers.some((o) => o.w?.edge === e && o.w.sense === w.sense && o.w.s < w.s && (w.s - o.w.s - 4) / Math.max(o.v, 1) < 1.6 && o.v > 2);
      if (rear) this.fault('giveWay');
      this.choose(w); this.edgeKey = e.id + w.sense;
    }
  }

  onEdge(w, dt, v, kmh, ctl, at) {
    const e = w.edge, key = e.id + w.sense, T = this.town;
    if (key !== this.edgeKey && this.phase !== 'out' && v > 0.5 && this.car.vx > 0 && w.rem > 3) {
      if (this.phase === 'drive') { const L = this.lesson, p = this.street; this.street = e; if (L?.id === 'speed' && p && p !== e && p.len > 80 && !p.rural) this.drill(this.faults.length === L.mark); this.choose(w); } // that lesson counts whole streets
      this.edgeKey = key; this.lane = w.lane; this.leftT = 0; this.edgeT = 0;
    }
    this.edgeT = (this.edgeT || 0) + dt;
    const limit = T.limitAt(e, w.u); if (limit !== this.limit) { this.limit = limit; this.limitSince = 0; } this.limitSince += dt;
    if (this.phase === 'out') return;
    const p = this.plan;
    if (this.phase === 'drive') {
      if ((this.lesson ? this.lesson.id === 'park' && !this.lesson.end : this.time > this.goal) && e.park && !e.oneway && !this.traffic.hz.vans.some((V) => V.e === e)) this.startPark(w);
      else if (p && !p.said && (w.rem < 150 || w.s < 0) && this.edgeT > 0.7) this.tell();
    }
    if (this.phase === 'park') return;

    // ---- speed
    const over = kmh - limit, grace = this.limitSince > 2.5;
    if (grace && over > 10) { this.over = Math.max(this.over || 0, over); if (over > 30) { this.fault('speedE', 20); this.over = null; this.cool.speedD = this.cool.speedL = this.time + 15; } }
    else if (this.over && over < 7) { const o = this.over; this.over = null; this.fault(o > 30 ? 'speedE' : o > 20 ? 'speedD' : 'speedL', 6); }
    const gap = this.leadGap(w), z = this.pedAhead(w) || this.traffic.hz.busy; this.hazard = !!z;
    if (this.held('slow', kmh < limit * 0.5 && v > 0.5 && w.rem > 22 && w.s > 25 && gap > 30 && !z && this.edgeT > 4, 5, dt)) { this.fault('slow', 25); this.timers.slow = 0; }
    const sig = w.dest.type === 'lights' && w.rem < 25 ? T.signal(w.dest, w.dir, this.traffic.time) : 'g';
    const block = this.traffic.hz.block(w, 32), queue = block && (block.q.bus || !this.traffic.clearPast(this.car, block.q, block.d)); // waiting to go round something while others come
    const wait = sig !== 'g' || gap < 10 || z || queue || (w.rem < 14 && w.dest.type !== 'lights' && w.dest.type !== 'bend' && this.traffic.conflicts(w.dest, w.dir, p?.rel ?? 0, this.car, 5).length) || (sig === 'g' && p?.rel === 3 && this.traffic.conflicts(w.dest, w.dir, 3, this.car, 6).length);
    if (this.held('idle', v < 0.3 && !wait && !(this.lesson?.spot && !p), 7, dt)) { this.fault('idle', 25); this.timers.idle = 0; if (p) { p.said = false; } }
    if (this.held('close', v > 6 && gap < v * 0.6, 2.5, dt)) this.fault('close', 20);
    const bike = this.traffic.hz.ahead(w, 9); // centre to centre: 2.95 m of it is half the car and half the bicycle
    if (this.held('bike', bike && bike.r.kind !== 'scooter' && v > 2 && bike.d < 7.4 && Math.abs(bike.r.w.lat - w.lat) < 1.6 && v < bike.r.v + 1.5, 4, dt)) this.fault('riderClose', 25);

    // ---- where on the road
    if (e.oneway && w.sense !== e.oneway) { if (this.held('noEntry', v > 1, 0.5, dt)) this.fault('noEntry', 20); }
    else if (w.s <= 30) { // still settling after the turn
      if (this.lane != null && w.lane !== this.lane && this.ind === (w.lane === 1 ? -1 : 1)) this.ind = 0; // changed lane as indicated: it cancels itself, as it does further on
      this.lane = w.lane;
    }
    else if (!e.oneway && w.rem > 2) {
      const left = w.lat - 0.86, van = this.traffic.hz.block(w, 34, 18), by = this.traffic.hz.ahead(w, 24, 14) || van; // you may move over to pass a cyclist, a van or a stopped bus
      this.passing(w, van, left);
      if (this.held('onc', !by && w.lat < 0 && v > 1, 1, dt)) this.fault('oncoming', 12);
      else if (e.solid && this.held('solid', !by && left < -0.3 && v > 1, 0.7, dt)) this.fault('solid', 12);
      else if (!e.solid && this.held('line', !by && left < -0.15 && w.lat > 0 && v > 1, 2.5, dt)) this.fault('line', 15);
      if (e.lanes === 2) {
        const lane = w.lat < e.lw - 0.5 ? 1 : w.lat > e.lw + 0.5 ? 0 : this.lane;
        if (lane !== this.lane) {
          const want = lane === 1 ? -1 : 1; this.checkSignal(want); this.looked();
          if (this.traffic.movers.some((o) => o.w?.edge === e && o.w.sense === w.sense && o.w.lane === lane && o.w.s < w.s + 4 && w.s - o.w.s < 4.5 + Math.max(0, o.v - v) * 2)) this.fault('cutIn');
          this.lane = lane; this.ind = 0; this.leftT = 0;
        } else if (this.held('straddle', Math.abs(w.lat - e.lw) < 0.55 && v > 2, 3.5, dt)) this.fault('line', 15);
        this.leftT = lane === 1 && p?.rel !== 3 && gap > 25 && !this.traffic.hz.vans.some((V) => V.e === e && V.sense === w.sense && Math.abs(V.s - w.s) < 45) ? (this.leftT || 0) + dt : 0; if (this.leftT > 14) { this.leftT = 0; this.fault('rightLane', 20); }
      }
    }
    if (this.ind && this.indS > 170 && this.indT > 12) { this.fault('leftOn', 20); this.ind = 0; }
    if (v > 1 && this.car.vx > 0 && Math.abs(wrap(this.car.psi - PSI[w.dir])) < 0.3 && w.rem > 0 && !this.traffic.hz.block(w, 12, 12)) { const q = T.point(e, w.sense, w.s, T.laneLat(e, w.lane)); this.safe = { x: q.x, z: q.z, psi: q.psi }; }
  }

  pedAhead(w) { return this.town.zebras.some((z) => z.edge === w.edge && z.peds.some((p) => p.on || p.wait) && (() => { const d = w.sense > 0 ? z.s - w.u : w.u - z.s; return d > 0 && d < 45; })()); }

  junction(w, fw, dt, v) {
    const T = this.town, TR = this.traffic, c = this.car;
    // Approaching: remember whether the car really stopped near the line.
    if (w.edge && w.rem < 7.5 && v < 0.15) this.stoppedFor = w.dest;
    if (w.edge && w.rem > 25) this.stoppedFor = null;
    if (this.redHold) { // nose over the line on red
      const h = this.redHold; h.moved += v * dt;
      if (h.moved > 2.6) { this.redHold = null; if (T.signal(h.node, h.dir, TR.time) === 'r') this.fault('red'); }
      else if (v < 0.1 && !h.told) { h.told = true; this.fault('overshoot'); }
      else if (T.signal(h.node, h.dir, TR.time) === 'g') this.redHold = null;
    }
    // Front bumper crosses the line.
    if (!this.entry && fw.node && w.edge && w.dest === fw.node && c.vx > 0.2 && w.rem < 4) {
      const n = fw.node, dir = w.dir, p = this.plan?.node === n ? this.plan : null, minor = n.minor.includes(dir);
      const rel = p ? p.rel : this.ind === 1 ? 1 : this.ind === -1 ? 3 : 0;
      this.entry = { node: n, dir, lane: w.lane, two: w.edge.lanes === 2, ind: this.ind, indT: this.indT, indS: this.indS, rel, t: 0, ang: 0, mark: this.lesson?.mark, out: p ? p.outDir : null };
      if (n.type === 'lights') {
        const s = T.signal(n, dir, TR.time);
        if (s === 'r') this.redHold = { node: n, dir, moved: 0 };
        else if (s === 'a' && T.amberAge(n, dir, TR.time) > 0.7 + v / 6) this.fault('amber');
      }
      if (n.type === 'stop' && minor && this.stoppedFor !== n) this.fault('stop');
      if (n.type !== 'lights' && n.type !== 'bend' && TR.conflicts(n, dir, rel === 3 ? 0 : rel, c, n.type === 'round' ? 0.7 : 2.2).some((o) => o.v > 1.5)) this.fault('giveWay');
      this.stoppedFor = null;
    }
    const e = this.entry; if (!e) return;
    e.t += dt;
    if (e.node.type === 'round' && w.node === e.node) {
      const dx = c.x - e.node.x, dz = c.z - e.node.z, r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
      if (r > 9 && r < 16) { if (e.a !== undefined) e.ang += wrap(a - e.a); e.a = a; }
      if (e.ang > 0.6) { this.fault('ringWrong', 15); e.ang = -9; }
    }
    // Turning left across oncoming traffic.
    const turned = wrap(c.psi - PSI[e.dir]);
    if (e.node.type !== 'round' && e.node.type !== 'bend' && turned > 0.45 && !e.crossed && v > 0.8) { e.crossed = true; if (TR.conflicts(e.node, e.dir, 3, c, 1.8).some((o) => o.w.dir === mod4(e.dir + 2))) this.fault('giveWay'); }
    // Someone who had priority over us had to brake hard. If they should have given way, it is their mistake.
    const hard = TR.movers.filter((o) => o.blockedBy === c && o.a < -6 && o.v > 3.5 && v > 0.3 && Math.cos(o.psi - c.psi) < 0.8);
    if (hard.length) { const first = TR.conflicts(e.node, e.dir, turned > 0.45 ? 3 : turned < -0.45 ? 1 : 0, c, 6); if (hard.some((o) => first.includes(o))) this.fault('evasive', 12); }
    // Out the other side.
    if (w.edge && (w.edge !== e.node.arms[mod4(e.dir + 2)] || w.sense !== (e.dir < 2 ? 1 : -1))) {
      const rel = mod4(w.dir - e.dir), n = e.node; this.entry = null; this.redHold = null;
      if (T.origin(w.edge, w.sense) !== n) return;
      this.turned = this.leaving = { node: n, dir: e.dir, out: e.out ?? w.dir };
      if (n.type === 'round') { this.looked(); if (this.ind !== 1 && !(this.indT < 2.5 && this.indTurn > 0.2) && this.company()) this.fault('ringSignal', 5); this.ind = 0; }
      else if (n.type !== 'bend') {
        if (rel === 1 || rel === 3) { this.checkSignal(rel === 1 ? 1 : -1, e); this.looked(); if (e.two && (rel === 1) !== (e.lane === 0)) this.fault('position'); }
        else if (rel === 0 && e.ind) this.fault('wrongSignal', 5);
      }
      this.leaving = null;
      if (this.lesson?.at(n, e.dir)) { if (this.lesson.spot) { this.lesson.due = this.dist + 45; this.lesson.from = e.mark; } else this.drill(this.faults.length === e.mark); } // another go at a mistake also counts what follows the turn, such as a crossing
      const p = this.plan; if (p?.node === n && w.dir !== p.outDir && !p.only) this.say('No pasa nada, continúe.', 'No problem, carry on. A wrong turn is not a fault.', null);
    } else if (w.edge && w.edge === e.node.arms[mod4(e.dir + 2)] && w.rem > 5) this.entry = null; // backed off
  }

  crossings(w, v) {
    const c = this.car, f = 2.05;
    for (const z of this.town.zebras) {
      if (Math.hypot(z.x - c.x, z.z - c.z) > 12) { z.passed = false; continue; }
      if (z.passed || v < 0.5 || !z.peds.length) continue;
      const e = z.edge, along = (e.axis ? z.z - c.z : z.x - c.x) * (e.axis ? Math.sign(Math.cos(c.psi)) : Math.sign(Math.sin(c.psi)));
      if (Math.abs(e.axis ? Math.cos(c.psi) : Math.sin(c.psi)) < 0.8 || along > f + 1.2 || along < 0) continue; // nose reaching the stripes
      z.passed = true;
      const mine = e.axis ? c.x - z.x : c.z - z.z;
      let worst = null;
      for (const p of z.peds) {
        if (p.done) continue; const at = p.q * p.side, away = (at - mine) * p.side; // > 0: already past my line
        if (p.on) worst = away > 2.6 ? worst : away > -(e.lw + 2) ? 'pedE' : worst || (e.lanes === 2 ? null : 'pedD'); // on a wide avenue, someone still on the far side is more than a lane away and does not count
        else if (p.wait && z.mid && p.t > 1.5) worst ||= 'pedD';
      }
      if (worst) this.fault(worst, 6);
    }
  }

  // ---- parking
  startPark(w) {
    const g = this.town.gaps.filter((q) => q.edge === w.edge && q.sense === w.sense && q.s > w.s + 16).sort((a, b) => a.s - b.s)[0];
    if (!g || w.rem < 25) { if (this.plan && !this.plan.said) this.tell(); return; }
    this.phase = 'park'; this.gap = g; this.parkT = 0; this.reversed = 0; if (this.lesson) this.lesson.mark = this.faults.length;
    this.say('Estacione en el próximo hueco libre a la derecha.', 'Park in the next free space on the right. Press the handbrake when you have finished.', 'park');
  }
  parkUpdate(w, dt, ctl, v) {
    const e = w.edge, g = this.gap;
    if (this.car.vx < -0.05) { this.reversed += v * dt; this.parkT += dt; } else if (this.reversed > 0) this.parkT += dt;
    if (this.reversed > 15) this.fault('reverse', 600);
    if (e !== g.edge || (this.reversed < 0.5 && w.s > g.s + 22)) { this.phase = 'drive'; if (e) this.choose(w); this.say('No pasa nada. Lo intentamos más adelante.', 'Missed it. We will try again further on.'); return; }
    if (ctl.handbrake && v < 0.1 && w.lat > e.hw - 2.3 - 0.9) {
      const a = Math.abs(Math.sin(wrap(this.car.psi - PSI[e.axis]))), out = e.hw - 2.3 - (w.lat - 0.88 - a * 2), kerb = e.hw - (w.lat + 0.88);
      if (out > 0.9) this.fault('parkOut', 999); else if (out > 0.12) this.fault('parkPart', 999); else if (kerb > 0.62) this.fault('parkFar', 999);
      if (a > 0.1) this.fault('parkAngle', 999);
      if (this.parkT > 120) this.fault('parkTime', 999);
      if (this.done) return;
      if (this.lesson) { // and again: pull out and find the next space
        this.drill(this.faults.length === this.lesson.mark); this.phase = 'parked'; this.nextT = this.time + 3; this.ind = 0; for (const k in this.cool) if (k.startsWith('park') || k === 'reverse') delete this.cool[k];
        if (!this.lesson.end) this.say('Lo repetimos.', 'We will do it again. I will put you back on the street.', 'park'); return;
      }
      this.parkedOk = true; this.say('Muy bien. Hemos terminado.', 'Thank you, we have finished.'); this.finish('end');
    }
  }
}
