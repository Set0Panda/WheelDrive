// Free drive in towns: a quiet tip when you break a rule that matters. Nothing is marked, and each tip comes at most
// once in a while. js/exam.js is the strict version; this one says nothing when it is not sure.
import { PSI, mod4, wrap } from './town.js';

const FRONT = 2.05;
export const TIPS = { // what to say, a short name for the summary, and the lesson that practises it
  stop: ['STOP means a full stop, even when nobody is there.', 'STOP sign not obeyed', 'giveway'],
  red: ['That light was red. Stop before the line.', 'red light', 'lights'],
  ped: ['Somebody was crossing. Let them finish first.', 'person on a crossing', 'hazards'],
  oneway: ['This street is one-way, the other way. Turn round when it is safe.', 'wrong way', 'speed'],
  side: ['Keep to the right of the centre line.', 'wrong side', 'speed'],
  signal: ['Indicate before you turn.', 'turn without indicating', 'lights'],
  close: ['Too close. Leave about two seconds to the car in front.', 'too close', 'speed'],
};

export class TownTips {
  constructor(town, traffic, exam) { this.town = town; this.traffic = traffic; this.exam = exam; this.reset(); }
  reset() { this.was = null; this.line = null; this.red = null; this.t = {}; this.last = {}; this.sig = { 1: -99, '-1': -99 }; this.from = null; }

  // The next line you must watch for: 1 STOP, 3 traffic lights. d: metres from your front bumper.
  ahead(w) {
    const T = this.town;
    if (T.nodes.length === undefined) { const n = w.dest, kind = n.type === 'lights' ? 3 : n.type === 'stop' && n.minor.includes(w.dir) ? 1 : 0; return kind && { key: n, kind, d: w.rem - FRONT, red: () => T.signal(n, w.dir, this.traffic.time) === 'r' }; }
    const q = w.edge.stops[w.sense].find((o) => o.kind !== 2 && o.s - w.s - FRONT > -1); return q && { key: q, kind: q.kind, d: q.s - w.s - FRONT, red: () => T.light(q, this.traffic.time) === 'r' };
  }
  // Did leaving `f` for `w` need an indicator? Only when there was also a way straight on.
  turned(f, w) {
    if (f.town) { const n = f.dest, rel = mod4(w.dir - f.dir); return n.type === 'round' || n.type === 'bend' || !n.arms[f.dir] ? 0 : rel === 1 ? 1 : rel === 3 ? -1 : 0; }
    const T = this.town, n = f.dest; if (n !== T.origin?.(w.edge, w.sense) && n !== (w.sense > 0 ? w.edge.a : w.edge.b) || f.edge.ring || w.edge.ring) return 0;
    const a0 = T.dir(f.edge, f.sense), rel = wrap(T.leave(w.edge, w.sense) - a0); if (Math.abs(rel) < 0.9 || Math.abs(rel) > 2.4) return 0;
    return n.out.some(([e, s]) => e !== f.edge && e !== w.edge && Math.abs(wrap(T.leave(e, s) - a0)) < 0.4) ? (rel > 0 ? -1 : 1) : 0;
  }

  update(dt, c, w) { // the name of a tip, or null
    const TR = this.traffic, time = TR.time, v = c.speed, was = this.was, small = this.town.nodes.length === undefined; this.was = { x: c.x, z: c.z };
    if (!was || Math.hypot(c.x - was.x, c.z - was.z) > 4) { this.reset(); this.was = { x: c.x, z: c.z }; return null; }
    if (this.exam.ind) this.sig[this.exam.ind] = time;
    const say = (k) => { if (time < (this.last[k] ?? -99) + 12) return null; this.last[k] = time; return k; }, held = (k, on, secs) => { this.t[k] = on ? (this.t[k] || 0) + dt : 0; if (this.t[k] < secs) return false; this.t[k] = 0; return true; };
    if (this.red && (this.red.m += Math.max(0, c.vx) * dt) > 2.6) { const r = this.red.red(); this.red = null; if (r) return say('red'); } // a nose over the line is not yet running it
    const p = this.line, L = w.edge ? this.ahead(w) : null; if (p && v < 0.25 && p.d < 7) p.stopped = true;
    if (c.vx <= 0.3) { /* standing still or reversing: the line stays where it is */ }
    else if (p && (!L || L.key !== p.key || L.d <= 0)) { this.line = null; if (p.d < 1.2) { if (p.kind === 1) { if (!p.stopped) return say('stop'); } else if (p.red()) this.red = { red: p.red, m: 0 }; } }
    else if (L && L.d > 0 && L.d < 30) this.line = { ...L, stopped: L.d < 7 && (v < 0.25 || p?.key === L.key && p.stopped) };
    if (v > 2.5 && c.vx > 0) { // your front reaches somebody who is on the crossing
      const s = Math.sin(c.psi), k = Math.cos(c.psi); for (const o of TR.peds) if (o.on && o.zebra) { const x = o.x - c.x, z = o.z - c.z, f = x * s + z * k; if (f > 1 && f < 3 && Math.abs(x * k - z * s) < 2.6) return say('ped'); }
    }
    if (!w.edge) return null;
    const e = w.edge, f = this.from; if (!f || f.edge !== e || f.sense !== w.sense) { this.from = { edge: e, sense: w.sense, dest: w.dest, dir: w.dir, town: small }; if (f && f.edge !== e && c.vx > 1) { const side = this.turned(f, w); if (side && time - this.sig[side] > 9) return say('signal'); } }
    if (held('oneway', c.vx > 1.5 && !!e.oneway && w.sense !== e.oneway && w.s > 6 && Math.abs(wrap(c.psi - (w.psi ?? PSI[w.dir]))) < 0.6, 1.5)) return say('oneway');
    const mid = small ? 0 : e.half - this.town.count(e, w.sense) * e.lw, by = TR.hz.block(w, 34, 18) || TR.hz.ahead(w, 24, 14);
    if (held('side', !e.oneway && !by && c.vx > 2 && w.lat < mid - 0.5 && w.s > 14 && w.rem > 14, 2.5)) return say('side');
    let gap = 99; for (const o of TR.movers) if (o.w?.edge === e && o.w.sense === w.sense && o.w.lane === w.lane && o.w.s > w.s) gap = Math.min(gap, o.w.s - w.s - 4.4);
    if (held('close', v > 7 && gap < v * 0.7, 3)) return say('close');
    return null;
  }
}
