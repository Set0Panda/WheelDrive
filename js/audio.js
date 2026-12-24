// All sound is synthesised, so there are no audio files to load.
import { clamp } from './input.js';

export class Sound {
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(), t = c.currentTime;
    this.master = c.createGain(); this.master.gain.value = 0;
    const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination);
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.Q.value = 1.2;
    this.engine = c.createGain(); this.engine.gain.value = 0; this.filter.connect(this.engine).connect(this.master);
    this.osc = [[0.5, 'sawtooth', 0.5], [1, 'sawtooth', 0.4], [1.505, 'square', 0.13], [2, 'triangle', 0.3]].map(([mul, type, g]) => {
      const o = c.createOscillator(), k = c.createGain(); o.type = type; k.gain.value = g; o.connect(k).connect(this.filter); o.start(t); return [o, mul];
    });
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = (type, f, q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(this.master); s.start(t); return { b, g }; };
    this.buf = buf; this.skid = noise('bandpass', 950, 5); this.wind = noise('bandpass', 500, 0.4); this.rumble = noise('lowpass', 130, 1); this.patter = noise('highpass', 1700, 0.3); this.wet = noise('bandpass', 2600, 0.5);
  }
  crash(v) { // a thud and a crunch, louder the harder the hit
    const c = this.ctx; if (!c) return; const t = c.currentTime, k = clamp(v / 9, 0.08, 1);
    for (const [type, f, q, len, g0] of [['lowpass', 170, 0.8, 0.32, 2.4], ['bandpass', 1300, 0.7, 0.22, 0.9], ['highpass', 3800, 0.5, 0.5, 0.35 * (v > 4)]]) { if (!g0) continue; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.buf; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(g0 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + len * (0.6 + k)); s.connect(b).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + 1); }
  }
  tick(on) { // the indicator relay
    const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = 'square'; o.frequency.value = on ? 1500 : 1050; g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.04);
  }
  update(car, thr, volume, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), v = car.speed;
    set(this.master.gain, active ? volume : 0, 0.05);
    const f = car.rpm / 60 * 1.5;
    for (const [o, m] of this.osc) set(o.frequency, f * m, 0.02);
    set(this.filter.frequency, 260 + car.rpm * 0.22 + thr * 1500); set(this.engine.gain, 0.16 + thr * 0.2);
    set(this.skid.g.gain, car.skid * 0.55); set(this.skid.b.frequency, 780 + v * 9);
    set(this.wind.g.gain, clamp(v / 75, 0, 1) ** 2 * 0.3);
    set(this.patter.g.gain, this.rain ? 0.09 : 0, 0.3); set(this.wet.g.gain, this.rain ? clamp(v / 18, 0, 1) * 0.14 : 0); // rain on the roof, spray from the tyres
    set(this.rumble.g.gain, clamp((car.grass * 0.9 + car.kerb * 1.1) * Math.min(1, v / 14) + car.impact * 3, 0, 2.5));
  }
}
