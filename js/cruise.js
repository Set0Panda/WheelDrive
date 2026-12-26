// Cruise control for free drive: holds the speed you set. Like a basic real one it never brakes:
// that stays your job, and touching the brake turns it off.
const LOW = 30 / 3.6, HIGH = 120 / 3.6; // m/s; 120 km/h is the highest limit in Spain

export class Cruise {
  constructor() { this.on = false; this.set = 0; this.i = 0; }
  static unit(mph) { return mph ? 2.23694 : 3.6; }
  shown(mph) { return Math.round(this.set * Cruise.unit(mph)); }

  // Returns false when the car is too slow for it.
  start(speed) { if (speed < LOW - 0.6) return false; this.on = true; this.set = Math.min(HIGH, Math.max(LOW, speed)); this.i = 0.15; return true; }
  stop() { const was = this.on; this.on = false; this.i = 0; return was; }
  // To the next round number up or down.
  nudge(d, mph) { const u = Cruise.unit(mph), v = this.set * u, n = d > 0 ? Math.floor(v / 5 + 0.05) * 5 + 5 : Math.ceil(v / 5 - 0.05) * 5 - 5; this.set = Math.min(HIGH, Math.max(LOW, n / u)); }

  // How far it presses the throttle itself.
  pedal(dt, speed) {
    const e = this.set - speed; if (Math.abs(e) < 1.5) this.i = Math.min(0.9, Math.max(0, this.i + e * 0.07 * dt)); // only near the set speed, or it overshoots
    return Math.min(0.8, Math.max(0, this.i + e * 0.3));
  }
}
