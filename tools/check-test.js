// A careful robot takes the driving test through the simulated G29, then a set of
// deliberate mistakes checks that each one is marked. On the game page's console:
//   await import('/tools/check-test.js'); testBot(120); checkFaults()
await import('/tools/simulate.js'); const { spots } = await import('/js/traffic.js');
const W = window.wheeldrive, T = W.town, TR = W.traffic, X = W.exam, f = sim.fake;
const mark = X.fault; const log = []; // where and how fast each fault happened
X.fault = function (id, w) { const n = this.faults.length; mark.call(this, id, w); if (this.faults.length > n) { const c = W.car, q = T.where(c.x, c.z, c.psi); log.push(`${this.time | 0}s ${id} x${c.x | 0} z${c.z | 0} v${c.speed.toFixed(1)} ${q.edge ? `${q.edge.id}${q.sense} lat${q.lat.toFixed(1)} rem${q.rem.toFixed(0)}` : q.node?.id} plan ${this.plan?.node.id}:${this.plan?.rel} ${this.phase}`); } };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pedal = (gas, brake) => { f.axes[2] = 1 - 2 * Math.max(0, Math.min(1, gas)); f.axes[5] = 1 - 2 * Math.max(0, Math.min(1, brake)); };
const press = (n) => { const b = W.input.profile.buttons[n]; f.buttons[b] = { pressed: true, value: 1 }; sim.tick(2); f.buttons[b] = { pressed: false, value: 0 }; sim.tick(1); };
const begin = (mode = 'practice', min = 4) => { W.input.settings.citySteer = 'light'; sim.rest(); sim.tick(); Object.assign(W.input.settings.test, { mode, min, voice: false }); if (!window.keepScene) W.input.settings.scene = { time: 'day', sky: 'clear', lamps: 'auto' }; W.input.settings.gearbox = 'auto'; W.startTest(); sim.tick(); };

// Follow the examiner's plan with the same lanes and rules the traffic uses.
class Bot {
  constructor() { this.want = 0; }
  route(w) {
    const p = X.plan; if (!p || !w.edge || p.node !== w.dest) return;
    const key = w.edge.id + w.sense; if (key === this.key) return; this.key = key;
    const lane = w.edge.lanes === 2 ? (p.rel === 3 ? 1 : 0) : 0, out = p.node.arms[p.outDir], oLane = out.lanes === 2 ? (p.rel === 3 ? 1 : 0) : 0;
    this.lane = lane; this.edge = w.edge; this.sense = w.sense; this.plan = p; this.turn = T.turnPath(p.node, p.inDir, lane, p.outDir, oLane); this.signalled = false; this.wait = 0;
  }
  over(s) { const V = this.van; if (!V || V.e !== this.edge || this.lane) return 0; const t = Math.max(0, Math.min(1, (Math.abs(s - V.s) - 6) / 8)); return (V.across ? 2.15 : 3.3) * (1 - t * t * (3 - 2 * t)); }
  target(w, look) { // point to steer at
    const c = W.car;
    if (this.edge && w.edge === this.edge) { const s = w.s + look, end = this.edge.len - w.dest.S[this.edge.axis]; if (s < end) { const q = T.point(this.edge, this.sense, s, T.laneLat(this.edge, this.lane) - this.over(s)); return [q.x, q.z]; } const [x, z] = TR.sample(this.turn, Math.min(this.turn.len, s - end)); return [x, z]; }
    if (this.turn) { let b = 0, m = 1e9; for (let s = 0; s <= this.turn.len; s += 0.5) { const [x, z] = TR.sample(this.turn, s), d = Math.hypot(x - c.x, z - c.z); if (d < m) { m = d; b = s; } } const s = b + look; if (s < this.turn.len) return TR.sample(this.turn, s); const e = this.turn.node.arms[this.turn.outDir], sn = this.turn.outDir < 2 ? 1 : -1, q = T.point(e, sn, e.len ? this.turn.node.S[e.axis] + s - this.turn.len : 0, T.laneLat(e, 0) - (e.lanes === 2 && this.plan.rel === 3 ? e.lw : 0)); return [q.x, q.z]; }
    return null;
  }
  tick() {
    const c = W.car, w = T.where(c.x, c.z, c.psi), v = c.speed; let vt = 7.6, stop = 1e9;
    if (X.phase === 'out') { if (X.ind !== -1) press('indLeft'); this.edge = w.edge; this.sense = w.sense; this.lane = 0; const t = T.point(w.edge, w.sense, w.s + (w.lat > 2.6 ? 4.5 : 8), 1.65); const clear = TR.movers.every((o) => o.w?.edge !== w.edge || o.w.sense !== w.sense || o.w.s > w.s || w.s - o.w.s > 45); this.steer([t.x, t.z]); this.speed(clear && X.indT > 2 ? 2.5 : 0); this.key = null; return; }
    this.route(w);
    if (w.edge) {
      const lim = T.limitAt(w.edge, w.u) / 3.6; vt = lim * 0.93; const ahead = T.limitAt(w.edge, Math.max(0, Math.min(w.edge.len, w.u + w.sense * 45))) / 3.6; vt = Math.min(vt, ahead * 1.0);
      if (this.edge === w.edge) {
        const n = w.dest, p = this.plan, vc = n.type === 'round' ? 5.5 : p.rel === 0 ? (n.type === 'lights' ? 11 : 5) : 4.3;
        vt = Math.min(vt, Math.sqrt(vc * vc + 2 * 1.5 * Math.max(0, w.rem - 3)));
        const need = n.type === 'round' || n.type === 'bend' || p.rel === 0 ? 0 : p.rel === 1 ? 1 : -1;
        if (w.edge.lanes === 2 && this.lane !== w.lane && X.ind === 0 && w.rem > 8) press(this.lane === 1 ? 'indLeft' : 'indRight');
        else if (w.rem < 32 && need && X.ind !== need && w.lane === this.lane) press(need < 0 ? 'indLeft' : 'indRight');
        if (w.rem < 14) {
          const s = n.type === 'lights' ? T.signal(n, w.dir, TR.time) : 'g', minor = n.minor.includes(w.dir);
          if (v < 0.1 && w.rem < 4.5) this.wait += 1 / 60;
          const hold = s === 'r' || (s === 'a' && w.rem > 2.5) || (n.type === 'stop' && minor && this.wait < 0.7) || (n.type !== 'bend' && TR.conflicts(n, w.dir, p.rel, c, n.type === 'round' ? 2.6 : 5.5).length) || (n.type !== 'round' && n.type !== 'bend' && TR.movers.some((o) => o.w?.node === n && o.v > 0.5));
          if (hold && w.rem > 1.2) stop = w.rem - 2.6;
        } else if (n.type === 'lights' && T.signal(n, w.dir, TR.time) !== 'g') stop = w.rem - 2.6;
      }
      for (const z of T.zebras) if (z.edge === w.edge && z.peds.some((q) => q.on || (q.wait && z.mid))) { const d = (w.sense > 0 ? z.s - w.u : w.u - z.s) - 5.2; if (d > -2) stop = Math.min(stop, d); }
    } else { vt = this.plan?.node.type === 'round' ? 5.4 : this.plan?.rel === 0 ? 8 : 4.3; if (this.plan?.node.type === 'round' && X.entry?.node === this.plan.node && X.ind !== 1) { const e = this.plan.node.arms[this.plan.outDir], q = T.point(e, this.plan.outDir < 2 ? 1 : -1, 17, 1.6); if (Math.hypot(q.x - c.x, q.z - c.z) < 15) press('indRight'); }
      const out = this.plan && this.plan.node.arms[this.plan.outDir]; // turning traffic yields to people on the street it enters
      if (out && this.plan.node.type !== 'round') for (const z of T.zebras) if (z.edge === out && z.node === this.plan.node && z.peds.some((q) => q.on)) { const d = Math.hypot(z.x - c.x, z.z - c.z) - 5.5; if (d > -1.5) stop = Math.min(stop, d); } }
    for (let d = 2; d < 8 + v * 2; d += 1) { const q = this.target(w, d); if (!q) break; for (const o of [...TR.movers, ...TR.peds.filter((p) => p.on)]) if ((o.hl ? spots(o) : [0]).some((k) => Math.hypot(o.x + Math.sin(o.psi || 0) * k - q[0], o.z + Math.cos(o.psi || 0) * k - q[1]) < 2.3)) stop = Math.min(stop, d - 6 + (o.v || 0) * 1.2); }
    const B = this.edge === w.edge && this.lane === 0 && TR.hz.block({ ...w, lane: 0 }, 45, 20); // a van in the lane: indicate, wait until it is clear, go round
    if (!B) this.van = null; else if (B.q.van) {
      const V = B.q; if (w.lane > 0) this.van = V; /* already in the lane that is free */ if ((B.d > 14 || this.van !== V && B.d > 6) && B.d < 34 && X.ind === 0) press('indLeft'); if (!V.across && B.d < 3 && B.d > -5 && X.ind === 0 && this.van) press('indRight');
      if (this.van !== V) { c.v = v; if (B.d < 24 && X.indT > 1.3 && TR.clearPast(c, V, B.d)) this.van = V; else stop = Math.min(stop, B.d - 15); } else vt = Math.min(vt, 5.5);
    }
    if (TR.hz.busy && TR.hz.now.type === 'kid' && w.edge) stop = Math.min(stop, TR.hz.now.s - w.s - 7); // a ball: someone may follow
    if (stop < 1e9) vt = Math.min(vt, Math.sqrt(2 * 2.2 * Math.max(0, stop)));
    if (X.phase === 'park') { const near = X.gap.s - w.s; vt = Math.min(vt, 4); if (near < -7) return 'park'; }
    const t = this.target(w, 3 + v * 0.55); if (t) this.steer(t);
    this.speed(vt);
  }
  steer([x, z]) { const c = W.car, rx = c.x - Math.sin(c.psi) * 1.36, rz = c.z - Math.cos(c.psi) * 1.36, a = wrap(Math.atan2(x - rx, z - rz) - c.psi), d = Math.hypot(x - rx, z - rz); f.axes[0] = Math.max(-1, Math.min(1, -Math.atan(5.12 * Math.sin(a) / d) / (Math.PI / 6) * W.input.cityLock(c.speed, 900) / 900)); }
  speed(vt) { const e = vt - W.car.speed; if (vt < 0.05) pedal(0, W.car.speed > 0.05 ? 0.35 : 0.2); else if (vt < 1.8 && e < 0.15) pedal(0, 0.09 - Math.min(0, e) * 0.3); /* hold back the creep */ else pedal(e > 0 ? 0.12 + e * 0.35 : 0, e < -0.4 ? -e * 0.16 : 0); }
}
window.testBot = (secs, { min = 99, mode = 'practice', keep = false } = {}) => {
  if (!keep) { begin(mode, min); window.bot = new Bot(); log.length = 0; }
  const seen = {}, o = { stuck: 0 }; let still = 0, last = '';
  const t0 = performance.now();
  for (let i = 0; i < secs * 60 && W.mode === 'drive' && performance.now() - t0 < 25000; i++) {
    if (window.bot.tick() === 'park') { o.parkReady = true; break; }
    sim.tick(); if (X.w?.node) seen[X.w.node.id] = 1; still = W.car.speed < 0.1 ? still + 1 / 60 : 0; if (still > o.stuck) { o.stuck = still; last = JSON.stringify({ x: W.car.x | 0, z: W.car.z | 0, plan: X.plan && [X.plan.node.id, X.plan.rel] });; if (still > 45) { o.jam = { me: X.w.rem | 0, sig: T.signal(X.plan.node, X.plan.inDir, TR.time), peds: TR.peds.length, near: TR.cars.filter((k) => Math.hypot(k.x - W.car.x, k.z - W.car.z) < 40).map((k) => `${k.path.turn ? `${k.path.node.id} ${k.path.inDir}>${k.path.outDir}` : k.path.edge.id + k.path.sense} s${k.s | 0}/${k.path.len | 0} v${k.v.toFixed(1)} stuck${k.stuck | 0} by${k.blockedBy === W.car ? 'me' : k.blockedBy?.zebra ? 'ped' : k.blockedBy?.id}`) }; break; } }
  }
  return { ...o, stuckAt: last, km: +(X.dist / 1000).toFixed(2), t: X.time | 0, mode: W.mode, nodes: Object.keys(seen).length, count: log.length, faults: log.slice(0, 14), aiStuck: TR.cars.filter((c) => c.stuck > 25).length };
};
window.checkKit = { begin, pedal, press, Bot };

// Parallel parking with two full-lock arcs, then the handbrake.
window.parkBot = () => {
  const c = W.car, g = X.gap, e = g.edge, b = window.bot, at = () => T.where(c.x, c.z, c.psi);
  let i = 0; const go = (n, fn) => { for (let k = 0; k < n * 60 && W.mode === 'drive'; k++, i++) { if (fn()) return true; sim.tick(); } return false; };
  const head = T.dir(e, g.sense), psi0 = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][head];
  c.x = T.point(e, g.sense, g.s + 6.2, 1.75).x; c.z = T.point(e, g.sense, g.s + 6.2, 1.75).z; c.psi = psi0; c.vx = c.vy = c.r = 0;
  const back = (steer) => { f.axes[0] = steer; pedal(c.speed < 0.9 ? 0.22 : 0, c.speed > 1.15 ? 0.15 : 0); };
  TR.cars = TR.cars.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) > 40);
  pedal(0, 0.4); go(0.5, () => false); { const b = f.buttons[W.input.profile.buttons.shiftDown]; b.pressed = true; b.value = 1; go(0.9, () => false); b.pressed = false; b.value = 0; } // held: in D a short pull is the left indicator
  const R = 2.56 / Math.tan(Math.PI / 6), d = e.hw - 1.12 - 1.75, th = Math.acos(1 - d / (2 * R));
  go(15, () => { back(1); return Math.abs(wrap(c.psi - psi0)) > th; }); go(15, () => { back(-1); return Math.abs(wrap(c.psi - psi0)) < 0.03; });
  pedal(0, 0.6); f.axes[0] = 0; go(1, () => c.speed < 0.02); go(0.3, () => false);
  const w = at(), kerb = e.hw - w.lat - 0.88; press('handbrake');
  return { kerbGap: +kerb.toFixed(2), angleDeg: +(wrap(c.psi - psi0) * 57.3).toFixed(1), seconds: +(i / 60).toFixed(1), mode: W.mode, title: document.getElementById('rTitle').textContent, faults: X.faults.map((q) => q.id) };
};

// Commit each mistake on purpose, on an empty town, and see that it is marked.
window.checkFaults = () => {
  const E = (id) => T.edges.find((e) => e.id === id), out = {}, c = W.car;
  const put = (id, sense, s, lat, v, turn = 0) => {
    begin(); W.input.settings.citySteer = 'real'; TR.cars = []; TR.risk = 0; TR.hz.reset(); X.phase = 'drive'; X.time = 5; X.limitSince = 9; for (const z of T.zebras) { z.peds = []; z.cool = 1e9; }
    const q = T.point(E(id), sense, s, lat); Object.assign(c, { x: q.x, z: q.z, psi: q.psi + turn, vx: v, vy: 0, r: 0, gear: 2 }); TR.update(0); f.axes[0] = 0;
  };
  const hold = (v, secs, steer = 0) => { for (let i = 0; i < secs * 60 && W.mode === 'drive'; i++) { f.axes[0] = typeof steer === 'function' ? steer(i / 60) : steer; const e = v - c.speed; pedal(e > 0 ? 0.1 + e * 0.5 : 0, e < -0.3 ? 0.3 : 0); sim.tick(); } };
  const want = (name, id, not = false) => { const got = X.faults.map((q) => q.id); out[name] = got.includes(id) !== not ? 'ok' : `MISSING ${id}, got ${got}`; };
  const only = (name, ids) => { const got = X.faults.map((q) => q.id).join(); out[name] = got === ids ? 'ok' : `wanted [${ids}], got [${got}]`; };
  const n = T.nodes.B1, green = (on) => { for (let k = 0; k < 400; k++) { TR.time += 0.1; const s = T.signal(n, 0, TR.time); if (on ? s === 'g' && T.signal(n, 0, TR.time + 6) === 'g' : s === 'r' && T.signal(n, 0, TR.time + 6) === 'r') return; } };
  put('A1B1', 1, 80, 5, 10); green(false); hold(10, 3); want('red light', 'red');
  put('A1B1', 1, 80, 5, 10); green(true); hold(10, 3); only('green light', '');
  put('A2B2', -1, 70, 1.65, 7); hold(5, 9.5); want('stop sign ignored', 'stop');
  put('A2B2', -1, 90, 1.65, 5); hold(2.5, 60 / 60); for (let i = 0; i < 900 && T.where(c.x, c.z, c.psi).rem > 4; i++) { pedal(c.speed < 2 ? 0.2 : 0, 0); sim.tick(); } hold(0, 2); hold(4, 2); want('stop sign obeyed', 'stop', true);
  for (const [k, v, id] of [['12 over', 42, 'speedL'], ['25 over', 55, 'speedD'], ['35 over', 65, 'speedE']]) { put('D1D2', 1, 15, 1.7, v / 3.6); hold(v / 3.6, 1.6); hold(6, 2); only(k, id); }
  put('A1B1', 1, 20, 5, 13.3); hold(13.3, 3); only('48 on the avenue', '');
  put('C1C2', -1, 40, 0, 6); hold(6, 2); want('no entry', 'noEntry');
  put('D1D2', 1, 26, -1.7, 6); hold(6, 3); want('wrong side', 'oncoming');
  put('A1B1', 1, 25, 0.35, 8); hold(8, 3); want('solid line', 'solid');
  put('A0A1', 1, 60, 1.7, 6); hold(6, 2.5, 0.12); want('kerb', 'kerbE');
  put('B2C2', 1, 52, 4.4, 6); hold(6, 3); want('hit parked car', 'crash');
  put('A1B1', 1, 25, 5, 9); hold(9, 2); { const q = T.where(c.x, c.z, c.psi), r = T.point(q.edge, 1, q.s, 1.65); c.x = r.x; c.z = r.z; } X.company = () => true; hold(9, 1); want('lane change, no signal', 'noSignal'); X.company = () => false; put('A1B1', 1, 25, 5, 9); hold(9, 2); { const q = T.where(c.x, c.z, c.psi), r = T.point(q.edge, 1, q.s, 1.65); c.x = r.x; c.z = r.z; } hold(9, 1); want('nobody there to signal to', 'noSignal', true); delete X.company;
  for (const [k, on, id] of [['ped on crossing', true, 'pedE'], ['ped waiting', false, 'pedD']]) { put('A0B0', 1, 30, 1.65, 8); const z = T.zebras.find((q) => q.mid && q.edge.id === 'A0B0'), p = TR.addPed(z, 1); p.speed = 0.01; p.wait = !on; p.on = on; p.t = on ? 1 : -99; if (on) p.q = -1.7; else p.t = 0.7; hold(8, 4.5); want(k, id); }
  put('B2C2', 1, 90, 1.65, 3); hold(3, 1); { const b = window.bot = new Bot(); X.choose(T.where(c.x, c.z, c.psi)); }
  put('D0D1', 1, 14, 1.7, 2.6); hold(2.6, 24); want('crawling', 'slow');
  put('D0D1', 1, 50, 1.7, 0); hold(0, 9); want('stopped for nothing', 'idle');
  { put('D1D2', 1, 40, 1.7, 8); const p = T.lanePath(E('D1D2'), 1, 0); const o = { id: 0, tint: 0, path: p, s: 40, v: 8, a: 0, stuck: 0, waited: 0, psi: 0, x: 0, z: 0 }; TR.cars = [o]; TR.place(o); TR.plan(o); Object.assign(o, { drive: 1 }); for (let i = 0; i < 200; i++) { c.vx = 8; const q = T.point(E('D1D2'), 1, T.where(o.x, o.z, 0).s - 8, 1.7); if (T.where(o.x, o.z, 0).edge !== E('D1D2')) break; c.x = q.x; c.z = q.z; c.psi = q.psi; sim.tick(); } want('tailgating', 'close'); }
  { // gentle gas at full lock must still move the car round its turning circle
    put('A1B1', 1, 50, 0, 0); X.update = () => {}; W.crash.step = () => null; c.gear = 1; const a = c.psi; for (let i = 0; i < 300; i++) { f.axes[0] = 1; pedal(0.22, 0); sim.tick(); } delete X.update; delete W.crash.step; const t = Math.abs(wrap(c.psi - a)); out['full lock at walking pace'] = t > 0.6 && c.vx > 0.8 ? 'ok' : `turned ${t.toFixed(2)}, v ${c.vx.toFixed(2)}`; }
  out['no car parked in a junction'] = T.parked.some((o) => T.where(o.x, o.z, 0).node) ? 'parked in a junction' : 'ok';
  begin('exam'); TR.cars = []; X.phase = 'drive'; X.fault('red'); out['exam stops on E'] = W.mode === 'report' ? 'ok' : W.mode;
  return out;
};
