// All sound is worked out here and in js/engine.js, so there are no audio files to load.
import { clamp } from './input.js';
import { KIND, engineLoop } from './engine.js';

const LOADS = [0, 1], RATE = 32000, done = {}, made = (kind, i, load) => (done[`${kind}${i}${load}`] ??= engineLoop(kind, KIND[kind].at[i], load, RATE));
// Working out all the loops takes about half a second: do it one at a time while the player is in the menus.
const todo = Object.keys(KIND).flatMap((k) => KIND[k].at.flatMap((_, i) => LOADS.map((l) => [k, i, l]))), next = () => { const q = todo.shift(); if (q) { made(...q); setTimeout(next, 120); } };
export const prepare = () => setTimeout(next, 800);
class Engine { // one set of loops: every engine speed, off and on the throttle
  constructor(s, kind) {
    const c = s.ctx, t = c.currentTime; this.at = KIND[kind].at; this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(s.bay);
    this.v = LOADS.map((l) => this.at.map((r, i) => { const src = c.createBufferSource(), g = c.createGain(); src.buffer = s.loop(kind, i, l); src.loop = true; g.gain.value = 0; src.connect(g).connect(this.out); src.start(t, Math.random()); return { src, g, r }; }));
  }
  set(set, rpm, load, gain) {
    const A = this.at; let i = 0; while (i < A.length - 2 && rpm > A[i + 1]) i++; const x = clamp((rpm - A[i]) / (A[i + 1] - A[i]), 0, 1);
    this.v.forEach((row, l) => { const w = Math.sqrt(l ? load : 1 - load); row.forEach((v, k) => { const m = k === i ? Math.cos(x * Math.PI / 2) : k === i + 1 ? Math.sin(x * Math.PI / 2) : 0; set(v.g.gain, m * w, 0.03); if (m) set(v.src.playbackRate, clamp(rpm / v.r, 0.3, 3), 0.02); }); });
    set(this.out.gain, gain, 0.06);
  }
  stop() { for (const v of this.v.flat()) v.src.stop(); this.out.disconnect(); }
}

export class Sound {
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.build(new C());
  }
  loop(kind, i, load) { const k = `${kind}${i}${load}`; if (!this.loops[k]) { const d = made(kind, i, load), b = this.ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); this.loops[k] = b; } return this.loops[k]; }
  build(c) {
    this.ctx = c; this.loops = {}; const t = c.currentTime, gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, filt = (type, f, q = 0.7, db = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; return b; };
    this.master = gain(0); const limit = c.createDynamicsCompressor(); limit.threshold.value = -4; limit.ratio.value = 20; limit.attack.value = 0.002; this.master.connect(limit).connect(c.destination);
    // Your own car and everything around it are each evened out first and turned up or down after that, so a loud moment in one never pushes the other down.
    const bus = () => { const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; const level = gain(1, this.master), into = gain(0.6); into.connect(comp).connect(level); return [into, level.gain]; }; [this.mine, this.ownLevel] = bus(); [this.around, this.aroundLevel] = bus(); // your own car, and everything around it
    const buf = this.buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // The engine reaches you through the bulkhead: duller and boomier inside the car than outside.
    this.bay = gain(1); this.cabin = filt('lowpass', 1200, 0.6); this.boom = filt('lowshelf', 130, 0.7, 5); this.bay.connect(this.cabin).connect(this.boom).connect(this.mine);
    const room = c.createBuffer(2, c.sampleRate * 0.09 | 0, c.sampleRate); for (let k = 0; k < 2; k++) { const r = room.getChannelData(k); for (let i = 0; i < r.length; i++) r[i] = (Math.random() * 2 - 1) * Math.exp(-i / c.sampleRate / 0.016); }
    const box = c.createConvolver(); box.buffer = room; this.boom.connect(box).connect(gain(0.3, this.mine)); // a small space around you
    const noise = (type, f, q, to = this.mine) => { const s = c.createBufferSource(), b = filt(type, f, q), g = gain(0, to); s.buffer = buf; s.loop = true; s.connect(b).connect(g); s.start(t, Math.random() * 2); return { b, g }; };
    this.roar = noise('lowpass', 210, 0.6); this.hiss = noise('bandpass', 850, 0.5); this.wind = noise('bandpass', 480, 0.4, this.around); this.rumble = noise('lowpass', 130, 1); this.patter = noise('highpass', 1700, 0.3, this.around); this.wet = noise('bandpass', 2600, 0.5, this.around); this.scrub = noise('bandpass', 1500, 1.4); this.blow = noise('bandpass', 1900, 2.5); this.grind = noise('bandpass', 2300, 2.2);
    const osc = (type, to) => { const o = c.createOscillator(), g = gain(0, to); o.type = type; o.connect(g); o.start(t); return { o, g }; };
    const tone = filt('bandpass', 1050, 1.1); tone.connect(this.mine); this.squeal = [1, 1.013, 1.49].map((m) => ({ m, ...osc('sawtooth', tone) })); // tyres sliding
    this.whine = [[6, 0.5], [12, 0.34], [24, 0.13], [36.4, 0.05]].map(([m, k]) => ({ m, k, ...osc('sine', this.mine) })); // an electric motor and its gears
    const soft = filt('lowpass', 900, 0.5); soft.connect(this.mine); this.hum = [[196, 1], [294, 0.7], [493, 0.3]].map(([f, k]) => ({ f, k, ...osc('triangle', soft) })); // the sound electric cars must make at low speed
    this.turbo = osc('sine', this.mine); this.engines = {}; this.others = [];
  }
  other(i) { // a car going past
    if (this.others[i]) return this.others[i]; const c = this.ctx, p = c.createStereoPanner(), g = c.createGain(), f = c.createBiquadFilter(), n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 900; p.connect(this.around); g.connect(p); f.connect(g);
    const v = ['petrol', 'diesel'].map((k) => { const s = c.createBufferSource(), m = c.createGain(); s.buffer = this.loop(k, 2, 1); s.loop = true; m.gain.value = 0; s.connect(m).connect(f); s.start(0, Math.random()); return { s, m, r: KIND[k].at[2] }; });
    n.buffer = this.buf; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 700; nf.Q.value = 0.5; ng.gain.value = 0; n.connect(nf).connect(ng).connect(g); n.start(0, Math.random() * 2); return (this.others[i] = { p, g, f, v, ng });
  }
  crash(v) { // a thud and a crunch, louder the harder the hit
    const c = this.ctx; if (!c) return; const t = c.currentTime, k = clamp(v / 9, 0.08, 1);
    for (const [type, f, q, len, g0] of [['lowpass', 170, 0.8, 0.32, 2.4], ['bandpass', 1300, 0.7, 0.22, 0.9], ['highpass', 3800, 0.5, 0.5, 0.35 * (v > 4)]]) { if (!g0) continue; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.buf; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(g0 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + len * (0.6 + k)); s.connect(b).connect(g).connect(this.mine); s.start(t, Math.random()); s.stop(t + 1); }
  }
  beep(f, len = 0.07, level = 0.09, at = 0) { // the car's own warning sounds
    const c = this.ctx; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + 0.006); g.gain.setValueAtTime(level, t + len); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.02); o.connect(g).connect(this.mine); o.start(t); o.stop(t + len + 0.04);
  }
  chime() { this.beep(990, 0.12, 0.08); this.beep(784, 0.2, 0.08, 0.17); } // over the speed limit
  tick(on) { // the indicator relay: a small plastic click
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    for (const [f, g0, len] of [[on ? 2300 : 1750, 0.5, 0.012], [on ? 900 : 700, 0.35, 0.02]]) { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.buf; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 6; g.gain.setValueAtTime(g0, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len * 2.5); s.connect(b).connect(g).connect(this.mine); s.start(t, Math.random()); s.stop(t + 0.08); }
  }
  update(car, volume, active, { inside = true, cars = [], own = 1, around = 1 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k), v = car.speed, S = car.spec, load = clamp(car.load || 0, 0, 1), pull = Math.abs(car.load || 0);
    set(this.master.gain, active ? volume * 1.5 : 0, 0.05); set(this.ownLevel, own); set(this.aroundLevel, around); if (!active && !this.live) return; this.live = active;
    // engine: petrol or diesel loops, silent when a hybrid drives on its battery
    const kind = S.sound; for (const k in this.engines) if (k !== kind) { this.engines[k].stop(); delete this.engines[k]; }
    if (kind) { const E = this.engines[kind] ??= new Engine(this, kind); this.wob = (this.wob || 0) * 0.96 + (Math.random() - 0.5) * 3; this.push = (this.push || 0) + (load - (this.push || 0)) * 0.16; const w = clamp((car.rpm - S.idle) / (S.redline - S.idle), 0, 1); E.set(set, Math.max(400, car.rpm + this.wob), this.push, car.running === false ? 0 : (0.42 + 0.5 * this.push + 0.4 * w) * (inside ? 0.8 : 1)); }
    set(this.cabin.frequency, (inside ? 1700 : 3600) + load * (inside ? 1500 : 3000)); set(this.boom.gain, inside ? 2 : 0);
    const boost = kind === 'diesel' ? load * clamp((car.rpm - 1300) / 1500, 0, 1) : 0; this.spool = (this.spool || 0) + (boost - (this.spool || 0)) * 0.03; set(this.turbo.o.frequency, 2200 + this.spool * 3600); set(this.turbo.g.gain, this.spool * 0.007); set(this.blow.g.gain, this.spool * 0.035);
    // electric motor: rises with speed, and is heard when it pulls or slows the car
    const hz = S.motor ? v / 0.33 * S.final / 6.283 : 0; for (const w of this.whine) { set(w.o.frequency, hz * w.m, 0.03); set(w.g.gain, S.motor ? w.k * clamp(v / 3, 0, 1) * (0.014 + pull * 0.085) * (S.sound ? 0.6 : 1) : 0); }
    const slow = S.motor && car.running !== true ? clamp((7 - v) / 2, 0, 1) * clamp(v / 0.6, 0, 1) : 0; for (const h of this.hum) { set(h.o.frequency, h.f * (1 + v * 0.05)); set(h.g.gain, h.k * slow * (inside ? 0.04 : 0.07)); }
    // tyres on the road, wind, sliding
    const r = clamp(v / 28, 0, 1.4); set(this.roar.g.gain, r ** 1.15 * (inside ? 0.75 : 0.5)); set(this.roar.b.frequency, 150 + v * 7); set(this.hiss.g.gain, r ** 1.4 * (inside ? 0.09 : 0.22)); set(this.wind.g.gain, clamp(v / 50, 0, 1) ** 2 * 0.32);
    const k = clamp(car.skid, 0, 1) ** 1.4; for (const q of this.squeal) { set(q.o.frequency, (560 + v * 6 + k * 90 + Math.random() * 26) * q.m, 0.02); set(q.g.gain, k * 0.1); } set(this.scrub.g.gain, k * 0.3);
    const z = car.scrape || 0; set(this.grind.g.gain, z * (0.55 + Math.random() * 0.35), 0.02); set(this.grind.b.frequency, 1500 + v * 35 + Math.random() * 500, 0.03); // along a barrier
    set(this.patter.g.gain, this.rain ? 0.09 : 0, 0.3); set(this.wet.g.gain, this.rain ? clamp(v / 18, 0, 1) * 0.14 : 0); // rain on the roof, spray from the tyres
    set(this.rumble.g.gain, clamp((car.grass * 0.9 + car.kerb * 1.1) * Math.min(1, v / 14) + car.impact * 3 + (car.scrape || 0) * 0.7, 0, 2.5));
    // the three nearest cars: louder close by, on their own side, a little higher as they come than as they go
    const near = cars.map((o) => ({ o, d: Math.hypot(o.x - car.x, o.z - car.z) })).filter((q) => q.d < 45).sort((a, b) => a.d - b.d).slice(0, 3), sn = Math.sin(car.psi), cs = Math.cos(car.psi);
    for (let i = 0; i < 3; i++) {
      const q = near[i]; if (!q) { if (this.others[i]) set(this.others[i].g.gain, 0, 0.1); continue; } const { o, d } = q, V = this.other(i), dx = o.x - car.x, dz = o.z - car.z, side = -(dx * cs - dz * sn) / Math.max(d, 2);
      const closing = -((Math.sin(o.psi) * o.v - sn * car.vx) * dx + (Math.cos(o.psi) * o.v - cs * car.vx) * dz) / Math.max(d, 1), dop = 1 + clamp(closing, -30, 30) / 340; set(V.p.pan, clamp(side, -1, 1) * 0.8); set(V.g.gain, (inside ? 0.3 : 0.6) * clamp(5 / (d + 2), 0, 1) * clamp((45 - d) / 10, 0, 1), 0.08); set(V.f.frequency, inside ? 700 : 2200);
      const gear = 1 + Math.floor(o.v / 4.2), rpm = (o.bus || o.lorry ? 0.62 : 1) * 850 + (o.v / 4.2 % 1) * 900 + Math.min(gear, 4) * 130 * (o.v > 0.3) + Math.max(0, o.a || 0) * 260; V.v.forEach((e, j) => { set(e.m.gain, o.fuel === j ? 0.8 : 0, 0.1); set(e.s.playbackRate, rpm / e.r * dop, 0.12); }); set(V.ng.gain, clamp(o.v / 14, 0, 1.3) * 0.5);
    }
  }
}
