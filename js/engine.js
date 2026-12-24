// Engine sound, built from what an engine does: every cylinder fires in turn, the bang goes down an
// exhaust pipe that rings, air rushes in and the valves tick. Each result is a seamless loop at one
// engine speed; js/audio.js blends neighbouring loops and speeds them up or down in between.
export const KIND = {
  petrol: { at: [850, 1400, 2200, 3300, 4700, 6300], rough: 0.13, pipe: [[86, 1.6, 0.6], [178, 2.2, 0.95], [350, 2.6, 0.8], [640, 3, 0.55], [1200, 2, 0.3]], echo: 0.0047, tick: 0.12, knock: 0, air: 0.5, bright: 1500 },
  diesel: { at: [800, 1200, 1800, 2600, 3600, 4700], rough: 0.2, pipe: [[74, 1.5, 0.75], [138, 2, 0.95], [262, 2.4, 0.7], [480, 3, 0.45], [900, 2, 0.3]], echo: 0.0058, tick: 0.03, knock: 2.4, air: 0.3, bright: 1100 },
};
const TAU = Math.PI * 2;
function band(sr, f, q) { const w = TAU * f / sr, a = Math.sin(w) / 2 / q, n = 1 + a; return [a / n, 0, -a / n, -2 * Math.cos(w) / n, (1 - a) / n]; }
function high(sr, f) { const w = TAU * f / sr, c = Math.cos(w), a = Math.sin(w) / 1.414, n = 1 + a; return [(1 + c) / 2 / n, -(1 + c) / n, (1 + c) / 2 / n, -2 * c / n, (1 - a) / n]; }
// Round the loop twice, so that the end runs into the beginning without a click.
function run(x, [b0, b1, b2, a1, a2], out, gain) { let p = 0, q = 0; const n = x.length; for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const v = x[i], y = b0 * v + p; p = b1 * v - a1 * y + q; q = b2 * v - a2 * y; if (k) out[i] += y * gain; } return out; }

export function engineLoop(kind, rpm, load, sr) {
  const K = KIND[kind]; let seed = Math.round(rpm * 7 + load * 991 + 13); const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const cyc = sr * 120 / rpm, N = Math.max(5, Math.round(1.5 * sr / cyc)), n = Math.round(N * cyc), c = n / N, ex = new Float32Array(n), dry = new Float32Array(n), gulp = new Float32Array(n);
  const own = [0, 0.09, -0.07, 0.04], late = [0, 0.004, -0.003, 0.002], idle = Math.max(0, 1 - (rpm - K.at[0]) / 1500), ring = (t0, f, tau, a) => { const m = tau * sr * 6 | 0; for (let i = 0; i < m; i++) dry[(t0 + i) % n] += a * Math.sin(TAU * f * i / sr) * Math.exp(-i / tau / sr); };
  const up = 0.0005 * sr, down = 0.0016 * sr + c * 0.032, len = Math.min(n, down * 7 | 0);
  for (let k = 0; k < N; k++) for (let j = 0; j < 4; j++) {
    const t0 = Math.round((k + (j + 0.02) / 4 + late[j]) * c), amp = (0.4 + 0.75 * load) * (1 + own[j]) * (1 + (rnd() - 0.5) * K.rough * (1 + idle * 1.8)), hiss = 0.16 + 0.34 * load; let soft = 0;
    for (let i = 0; i < len; i++) { const e = (1 - Math.exp(-i / up)) * Math.exp(-i / down); soft += (rnd() * 2 - 1 - soft) * 0.45; ex[(t0 + i) % n] += amp * (e * (1 + soft * hiss * 2) - 0.32 * Math.exp(-(((i - down * 3.2) / down) ** 2))); }
    const g = c / 8, mid = t0 + c / 8; for (let i = -g | 0; i < g; i++) gulp[(mid + i + n) % n] += (rnd() * 2 - 1) * Math.cos(i / g * Math.PI / 2) ** 2 * (0.12 + load) * K.air;
    if (K.knock) { const a = K.knock * (1.05 - 0.45 * load) * (0.75 + rnd() * 0.5) * Math.min(1, 1000 / rpm + 0.1); for (const [f, t, w] of [[1050, 0.0024, 0.6], [1720, 0.0016, 0.5], [2900, 0.0009, 0.32]]) ring(Math.max(0, t0 - 2), f * (0.97 + rnd() * 0.06), t, a * w); }
    for (const d of [0.11, 0.17]) ring(Math.round(t0 + d * c) % n, 3300 + rnd() * 1500, 0.0003, K.tick * (0.6 + rnd() * 0.8));
  }
  // the pipe: an echo that comes back duller each time, then its resonances
  const wet = new Float32Array(n), d = Math.round(K.echo * sr), hist = new Float32Array(d); let lp = 0, h = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { lp += (hist[h] - lp) * 0.32; const y = ex[i] - 0.52 * lp; hist[h] = y; h = (h + 1) % d; if (k) wet[i] = y; }
  const mix = new Float32Array(n); for (const [f, q, g] of K.pipe) run(wet, band(sr, f, q), mix, g * (f > 500 ? 0.5 + load : 1));
  let s = 0; const a = 1 - Math.exp(-TAU * (K.bright + load * 1500) / sr); for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { s += (wet[i] - s) * a; if (k) mix[i] += s * (0.14 + 0.16 * load); }
  run(gulp, band(sr, 380, 1.6), mix, 0.5); run(gulp, band(sr, 960, 1.4), mix, 0.28 * load);
  for (let i = 0; i < n; i++) mix[i] += dry[i] * 0.16;
  const out = run(mix, high(sr, 32), new Float32Array(n), 1); let sum = 0; for (const v of out) sum += v * v; const lvl = 0.17 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * lvl * 1.1) / 1.1; return out;
}
