// The circuit as pure geometry: a smooth closed centre line sampled every ~2 m.
const PTS = [[0, 0], [190, -6], [375, 0], [480, 45], [530, 140], [480, 235], [365, 265], [290, 330], [300, 440],
  [225, 530], [80, 535], [-45, 460], [-85, 345], [-185, 280], [-310, 300], [-410, 225], [-400, 105], [-290, 30], [-140, 6]];

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export class Track {
  constructor() {
    this.halfWidth = 5.6;
    this.barrier = 15.5;
    const n = PTS.length, fine = [];
    for (let k = 0; k < n; k++) {
      const p = [PTS[(k + n - 1) % n], PTS[k], PTS[(k + 1) % n], PTS[(k + 2) % n]];
      for (let j = 0; j < 60; j++) {
        const t = j / 60, f = (a) => 0.5 * (2 * p[1][a] + (p[2][a] - p[0][a]) * t + (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * t * t + (3 * p[1][a] - p[0][a] - 3 * p[2][a] + p[3][a]) * t ** 3);
        fine.push([f(0), f(1)]);
      }
    }
    // Rounding the corners off a little evens out the radius of each bend.
    for (let pass = 0; pass < 120; pass++) {
      const c = fine.map((q) => [...q]);
      for (let i = 0; i < c.length; i++) for (const a of [0, 1]) fine[i][a] = (c.at(i - 1)[a] + 2 * c[i][a] + c[(i + 1) % c.length][a]) / 4;
    }
    const cum = [0];
    for (let i = 0; i < fine.length; i++) { const q = fine[(i + 1) % fine.length]; cum.push(cum[i] + Math.hypot(q[0] - fine[i][0], q[1] - fine[i][1])); }
    this.length = cum.at(-1);
    this.n = Math.round(this.length / 2);
    this.ds = this.length / this.n;
    this.p = [];
    for (let i = 0, k = 0; i < this.n; i++) {
      const s = i * this.ds;
      while (cum[k + 1] < s) k++;
      const t = (s - cum[k]) / (cum[k + 1] - cum[k]), a = fine[k], b = fine[(k + 1) % fine.length];
      const w = s / this.length * TAU;
      this.p.push({ i, s, x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), y: 9 * Math.sin(w - 0.7) + 3.6 * Math.sin(3 * w + 1.2) + 12 });
    }
    const at = (i) => this.p[(i + this.n) % this.n];
    for (const q of this.p) { const a = at(q.i - 1), b = at(q.i + 1); q.psi = Math.atan2(b.x - a.x, b.z - a.z); q.grade = (b.y - a.y) / (2 * this.ds); }
    for (const q of this.p) { const a = at(q.i - 2).psi, b = at(q.i + 2).psi; q.k = Math.atan2(Math.sin(b - a), Math.cos(b - a)) / (4 * this.ds); } // + bends left
    for (const q of this.p) { q.kerb = false; for (let d = -6; d <= 6; d++) if (Math.abs(at(q.i + d).k) > 1 / 130) q.kerb = true; }
  }

  // Point on the centre line at distance s.
  at(s) {
    const u = ((s % this.length) + this.length) % this.length / this.ds, i = Math.floor(u) % this.n, t = u - Math.floor(u);
    const a = this.p[i], b = this.p[(i + 1) % this.n];
    return { i, x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t), psi: lerpAngle(a.psi, b.psi, t), k: a.k };
  }

  // Nearest place on the track. `lat` is metres from the centre line, positive to the left.
  locate(x, z, hint) {
    let best = Infinity, bi = 0;
    const test = (i) => { const q = this.p[i], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < best) { best = d; bi = i; } };
    if (hint !== undefined) for (let d = -10; d <= 10; d++) test((hint + d + this.n) % this.n);
    if (best > 40 * 40) { best = Infinity; for (let i = 0; i < this.n; i++) test(i); }
    const q = this.p[bi], along = (x - q.x) * Math.sin(q.psi) + (z - q.z) * Math.cos(q.psi);
    const i = along >= 0 ? bi : (bi - 1 + this.n) % this.n;
    const a = this.p[i], b = this.p[(i + 1) % this.n];
    const ex = b.x - a.x, ez = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)));
    const psi = lerpAngle(a.psi, b.psi, t);
    const lat = (x - lerp(a.x, b.x, t)) * Math.cos(psi) - (z - lerp(a.z, b.z, t)) * Math.sin(psi);
    return { i, s: (a.s + t * this.ds) % this.length, lat, psi, y: lerp(a.y, b.y, t), grade: lerp(a.grade, b.grade, t), kerb: a.kerb };
  }

  slopeAlong(loc, psi) { return loc.grade * Math.cos(psi - loc.psi); }
}

// Lap timing. A lap only counts if every tenth of the circuit was passed in order.
const BEST = 'wheeldrive.best.v1';
export class LapTimer {
  constructor(track) {
    this.track = track; this.use('f1');
  }
  use(car) { // every car has its own best lap
    this.key = `${BEST}.${car}`;
    try { this.best = JSON.parse(localStorage.getItem(this.key)); } catch { this.best = null; }
    if (!this.best?.time || !Array.isArray(this.best.splits)) this.best = null;
    this.reset();
  }
  reset() { this.running = false; this.time = 0; this.lap = 0; this.gate = 0; this.splits = []; this.delta = null; this.last = null; this.prevS = null; this.laps = []; }
  // Returns 'start', 'lap' or 'best' when the line is crossed.
  update(s, dt) {
    const T = this.track.length, N = 50, prev = this.prevS;
    this.prevS = s;
    if (this.running) this.time += dt;
    if (prev === null) return null;
    const step = s - prev;
    if (step < -T / 2) { // crossed the line forwards
      const frac = (T - prev) / Math.max(1e-6, T - prev + s), late = dt * (1 - frac);
      let ev = null;
      if (!this.running) { ev = 'start'; this.lap = 1; }
      else if (this.gate === N - 1) {
        const time = this.time - late;
        this.last = time; this.laps.push(time);
        ev = 'lap';
        if (!this.best || time < this.best.time) {
          this.best = { time, splits: this.splits };
          try { localStorage.setItem(this.key, JSON.stringify(this.best)); } catch { /* private mode */ }
          ev = 'best';
        }
        this.lap++;
      } else return null; // reversed over the line and back: the lap carries on
      this.running = true; this.time = late; this.gate = 0; this.splits = []; this.delta = null;
      return ev;
    }
    if (this.running && step > 0 && step < T / 2) {
      while (this.gate < N - 1 && s >= (this.gate + 1) * T / N && s < (this.gate + 2) * T / N + 1) {
        this.gate++;
        this.splits[this.gate] = this.time;
        const b = this.best?.splits[this.gate];
        this.delta = b == null ? null : this.time - b;
      }
    }
    return null;
  }
}
export const fmt = (t) => t == null ? '--:--.---' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`;
