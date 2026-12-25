// Single-track ("bicycle") car model with a saturating tyre curve, load transfer,
// engine, gearbox and optional driving aids. No rendering here.
// Internally angles, yaw and lateral values are positive to the LEFT; the
// steering input is positive to the right, like the wheel.
import { clamp } from './input.js';
import { SPECS } from './specs.js';

const G = 9.81, A = 1.2, B = 1.36, L = A + B, H = 0.42, RW = 0.33, RPM = 60 / (2 * Math.PI);
const tyre = (slip, b) => Math.sin(1.4 * Math.atan(b * slip));

export class Car {
  constructor(track) { this.track = track; this.wheelbase = L; this.spec = SPECS.road; this.reset(0); }

  reset(s, here = false) { // here: a fresh car in the same place
    const p = here ? this : this.track.at(s);
    Object.assign(this, { x: p.x, z: p.z, y: p.y, psi: p.psi, vx: 0, vy: 0, r: 0, ax: 0, ay: 0,
      gear: 1, rpm: this.spec.idle, shiftT: 0, sinceShift: 1, steer: 0, slipF: 0, slipR: 0, skid: 0, grass: 0, kerb: 0,
      impact: 0, gas: 0, load: 0, running: this.spec.motor && this.spec.sound ? false : undefined, runT: 0, align: 0, wheelSpin: 0, pitch: 0, roll: 0, wrongWay: false });
    this.loc = this.track.locate(this.x, this.z);
    this.s = this.loc.s;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }

  // Gear ratio to the wheels; 0 in neutral.
  ratio(g) { const S = this.spec; return g ? S.gears[g < 0 ? 0 : Math.min(g, this.top)] * S.final : 0; }
  get top() { return this.spec.gears.length - 1; }

  shift(dir, mode) {
    if (mode === 'h') return;
    const v = Math.abs(this.vx);
    if (mode === 'auto') { // paddles only choose drive or reverse, and only when nearly stopped
      if (v < 2) this.gear = dir > 0 ? 1 : -1;
      return;
    }
    const g = clamp(this.gear + dir, -1, this.top);
    if (g === -1 && v > 2) return;
    if (dir < 0 && g > 0 && v / RW * this.ratio(g) * RPM > this.spec.redline * 1.07) return; // would over-rev
    if (g !== this.gear) { this.gear = g; this.shiftT = this.spec.shift * 0.75; this.sinceShift = 0; }
  }

  autoGear(thr, brk, dt, calm) { // calm = a family car that changes up early
    this.sinceShift += dt;
    if (this.gear < 1 || this.sinceShift < this.spec.shift * 2.8) return;
    const at = (g) => Math.abs(this.vx) / RW * this.ratio(g) * RPM, k = this.spec.redline / 7400;
    const rpm = at(this.gear);
    let g = this.gear;
    if (g < this.top && rpm > (calm ? this.spec.up[0] + thr * this.spec.up[1] : (4600 + thr * 2400) * k) && Math.abs(this.slipR) < 0.2) g++;
    else if (g > 1 && rpm < (calm ? this.spec.down[0] + thr * this.spec.down[1] : (brk > 0.2 ? 3400 : 1900 + thr * 2000) * k) && at(g - 1) < 6300 * k) g--;
    if (g !== this.gear) { this.gear = g; this.shiftT = this.spec.shift; this.sinceShift = 0; }
  }

  // One bad number would spread to everything that reads the car, so a step that produces one is undone and the car stopped.
  step(dt, c, opt) {
    const { x, z, psi, gear } = this, was = [x, z, psi, gear, this.vx, this.vy, this.r, this.steer, this.rpm, this.load].map(String); this.move(dt, c, opt); if (Number.isFinite(this.x + this.z + this.psi + this.vx + this.vy + this.r + this.steer + this.rpm + this.load)) return;
    console.error('The car had an impossible value and was stopped.', JSON.stringify([was, c, [this.x, this.z, this.vx, this.vy, this.r, this.steer, this.rpm, this.load].map(String), this.spec.name])); this.reset(0, true); Object.assign(this, { x, z, psi, gear: Math.min(gear, 1) });
  }
  move(dt, c, opt) {
    const t = this.track, loc = this.loc, S = this.spec, M = S.mass, IZ = M * 1.55, IDLE = S.idle, REDLINE = S.redline;
    let { throttle: thr, brake: brk } = c;

    // A long-travel pedal: most of the movement gives gentle power, and the engine takes a moment to answer.
    if (opt.calm) { const want = thr ** 1.3; this.gas = want < this.gas ? Math.max(want, this.gas - dt * 6) : Math.min(want, (this.gas || 0) + dt * S.quick); thr = this.gas; }

    // ---- gearbox
    if (opt.gearbox === 'auto') {
      if (opt.calm) c.keyReverse = undefined; // in town only the paddles (Q and E) pick reverse: braking at a light must not
      if (c.keyReverse !== undefined && Math.abs(this.vx) < 0.6) { // keyboard: hold down to back up
        if (c.keyReverse && this.gear > 0) this.gear = -1;
        else if (c.keyForward && this.gear < 0) this.gear = 1;
      }
      if (c.keyReverse !== undefined && this.gear < 0) [thr, brk] = [brk, thr];
      if (this.gear === 0) this.gear = 1;
      this.autoGear(thr, brk, dt, opt.calm);
    } else if (opt.gearbox === 'h') this.gear = c.hGear;
    this.shiftT = Math.max(0, this.shiftT - dt);

    // ---- surface under the car
    const lat = Math.abs(loc.lat), hw = t.halfWidth;
    this.grass = clamp((lat - hw - 0.7) / 1.6, 0, 1);
    this.kerb = loc.kerb && lat > hw - 0.7 && lat < hw + 1.5 ? 1 : 0;
    const mu = S.grip * (1 - S.off * this.grass) * (opt.wet || 1);

    // ---- loads
    const vx = this.vx, vy = this.vy, dir = vx < -0.1 ? -1 : 1, av = Math.abs(vx), v = this.speed;
    const down = S.df * v * v, dF = M * this.ax * H / L;
    const Nf = Math.max(500, M * G * B / L - dF + down * 0.45), Nr = Math.max(500, M * G * A / L + dF + down * 0.55);
    const Df = mu * Nf, Dr = mu * Nr * S.rear;

    // ---- tyres, sideways
    const delta = -c.steer * S.steer * Math.PI / 180;
    this.steer = delta;
    const den = Math.max(av, 1.2);
    this.slipF = Math.atan2(vy + A * this.r, den) - delta * dir;
    this.slipR = Math.atan2(vy - B * this.r, den);
    let Fyf = -Df * tyre(this.slipF, S.stiff), Fyr = -Dr * tyre(this.slipR, S.stiff * 1.36);

    // Below walking pace slip angles mean nothing: the car follows its steering
    // geometry instead (further down) and the tyres must not drag it to a halt.
    const low = clamp(1 - (v - 1) / 3, 0, 1);
    Fyf *= 1 - low; Fyr *= 1 - low;

    // ---- engine
    const clutch = clamp(1 - c.clutch * 1.15, 0, 1);
    const geared = this.gear !== 0 && this.shiftT === 0;
    const ratio = this.ratio(this.gear) * Math.sign(this.gear || 1);
    const wheelRpm = Math.abs(vx / RW * ratio * RPM);
    let drive = 0, tqNow = 0;
    // An automatic creeps at walking pace as soon as the brake is let go (a setting can turn it off).
    const creep = () => (opt.calm && opt.creep !== false && opt.gearbox === 'auto' && !c.handbrake && vx * Math.sign(ratio) < 1.7 ? Math.sign(ratio) * clamp((1.7 - vx * Math.sign(ratio)) * 1500 * M / 1260, 0, 1300 * M / 1260) * clamp(1 - brk / 0.08, 0, 1) : 0);
    if (S.motor) { // one gear and no clutch: full pull from standstill, then limited by power; lifting off feeds the battery
      const turn = wheelRpm / RPM, most = Math.min(S.torque, S.power / Math.max(turn, 1)) * (wheelRpm > (S.spin ?? S.redline) || this.gear < 0 && av > 7 ? 0 : 1); let tq = most * thr;
      if (thr < 0.05) tq = -M * S.regen * RW / Math.abs(ratio) * clamp((av - 2.2) / 4, 0, 1) * (1 - thr / 0.05);
      drive = tq * Math.abs(ratio) / RW * (tq < 0 ? dir : Math.sign(ratio)) + creep(); tqNow = tq / S.torque; if (tq > 0) tqNow = thr * most / Math.min(S.torque, S.power / Math.max(turn, 1));
      if (S.sound) { // hybrid: the petrol engine joins in for hard work and higher speeds, and stays on for a few seconds
        const need = thr > 0.42 || av > 15.5 && thr > 0.12; this.runT = need ? 2.5 : Math.max(0, this.runT - dt); this.running = this.runT > 0;
        const want = this.running ? S.idle + 250 + thr * 2700 + av * 22 : 0; this.rpm += (want - this.rpm) * Math.min(1, dt * (want ? 3.5 : 5));
      } else this.rpm = wheelRpm;
    } else if (geared && clutch > 0.05) {
      const slipping = IDLE + thr * 2600 * REDLINE / 7400; // the clutch slips while pulling away
      const want = Math.max(wheelRpm, slipping);
      this.rpm += (want - this.rpm) * Math.min(1, dt * 22 * clutch);
      let tq = wheelRpm >= REDLINE ? 0 : S.torque * Math.max(0.15, 1 - ((this.rpm - S.peak) / S.width) ** 2) * thr * (opt.power ?? 1);
      if (thr < 0.05 && av > 1) tq -= (25 + 65 * Math.min(1.6, wheelRpm / REDLINE)) * (opt.calm ? 0.55 * clamp((av - 2) / 3, 0, 1) : 1);
      drive = tq * Math.abs(ratio) * 0.88 / RW * clutch * (tq < 0 ? dir : Math.sign(ratio)) + creep(); tqNow = thr;
    } else {
      const want = this.shiftT > 0 ? Math.max(IDLE, wheelRpm || this.rpm) : IDLE + thr * (REDLINE - IDLE);
      this.rpm += (want - this.rpm) * Math.min(1, dt * (want > this.rpm ? 7 : 3.5));
    }
    if (!S.motor) this.rpm = clamp(this.rpm, IDLE * 0.9, REDLINE + 250); this.load += (tqNow - this.load) * Math.min(1, dt * 14);

    // ---- brakes and drive, limited by grip
    let bf = brk * S.brake * 0.68, br = brk * S.brake * 0.32;
    if (opt.aids) {
      // Give the rear tyres' sideways grip first call, so braking or
      // accelerating in a bend cannot throw the tail out.
      const room = Dr * 0.85 * Math.sqrt(Math.max(0.03, 1 - (Fyr / Dr) ** 2));
      bf = Math.min(bf, Df * 0.86); br = Math.min(br, room);
      drive = clamp(drive, -room / (1 - S.front), room / (1 - S.front));
    }
    bf = Math.min(bf, Df); br = Math.min(br, Dr);
    if (c.handbrake) br = Math.max(br, Dr * 0.75);
    const pull = clamp(drive * S.front, -Df * 0.9, Df * 0.9); // the front wheels' share of the drive
    let Fr = drive * (1 - S.front) - br * dir, spin = 0;
    if (Math.abs(Fr) > Dr * 0.97) { spin = Math.abs(Fr) / Dr; Fr = Math.sign(Fr) * Dr * 0.97; }
    const cut = (fx, d, lo) => Math.max(lo, Math.sqrt(Math.max(0, 1 - (fx / d) ** 2)));
    Fyf *= cut(Math.max(bf, Math.abs(pull)), Df, S.front ? 0.6 : 0.35);
    Fyr *= c.handbrake ? 0.35 : cut(Fr, Dr, br > 0 ? 0.4 : 0.6);

    // ---- everything else pushing on the car
    const slope = t.slopeAlong(loc, this.psi);
    const drag = S.drag * vx * av + dir * M * G * (0.013 + S.mud * this.grass * Math.min(1, av / 6));
    const Ff = pull - bf * dir;
    const Fx = Fr + Ff * Math.cos(delta) - Fyf * Math.sin(delta) - M * G * slope;
    const resist = drag;
    let ax = (Fx - (av > 0.05 ? resist : 0)) / M;
    const side = Ff * Math.sin(delta) * (1 - low); // at a crawl the car follows its wheels: a braked wheel that is turned must not drag it sideways
    let ay = (Fyf * Math.cos(delta) + side + Fyr) / M;
    let dr = (A * (Fyf * Math.cos(delta) + side) - B * Fyr) / IZ;
    if (opt.aids && v > 6) { // stability control: bleed off more yaw than the grip can hold
      const rmax = mu * (Nf + Nr) / M / v * (S.slide > 0.2 ? 1.6 : 1.15), extra = this.r - clamp(this.r, -rmax, rmax);
      dr -= extra * 7;
      const tail = this.slipR - clamp(this.slipR, -S.slide, S.slide); // and catch the tail once it steps out
      if (!c.handbrake) dr += clamp(tail * 30, -4, 4) * dir;
    }
    this.vx += (ax + vy * this.r) * dt;
    this.vy += (ay - vx * this.r) * dt;
    this.r += dr * dt;

    if (low > 0) {
      const k = low * Math.min(1, dt * 14), rk = this.vx * Math.tan(delta) / L;
      this.r += (rk - this.r) * k;
      this.vy += (rk * B - this.vy) * k;
    }
    // Brakes and rolling resistance stop the car; they never push it backwards.
    const pushing = Math.abs(drive) > 300 && !(S.motor && av > 0.5 && thr < 0.05 && drive * dir < 0);
    if (!pushing && (brk > 0.02 || c.handbrake || thr < 0.03) && (Math.abs(this.vx) < 0.25 || (brk > 0.02 && vx * this.vx < 0))) {
      this.vx = this.vy = this.r = 0; ax = ay = 0; // standing still: turning the wheel only turns the tyres
    }

    this.psi += this.r * dt;
    const sn = Math.sin(this.psi), cs = Math.cos(this.psi);
    this.x += (sn * this.vx + cs * this.vy) * dt;
    this.z += (cs * this.vx - sn * this.vy) * dt;

    // ---- where are we now, and did we touch the barrier?
    this.loc = t.locate(this.x, this.z, loc.i);
    this.collide();
    this.s = this.loc.s;
    this.y = this.loc.y;

    // ---- for the camera, sound and force feedback
    const f = Math.min(1, dt * 9);
    this.ax += (clamp(ax, -S.g, S.g - 2) - this.ax) * f;
    this.ay += (clamp(ay, -S.g - 2, S.g + 2) - this.ay) * f;
    this.slope = slope;
    this.pitch = -clamp(this.ax, -14, 12) * 0.0032;
    this.roll = clamp(this.ay, -16, 16) * (S.df > 2 ? 0.0012 : 0.0045);
    const slide = Math.max(Math.abs(this.slipR) - 0.12, Math.abs(this.slipF) - 0.15, 0) * 5 * Math.min(1, v / 8);
    this.skid = clamp(Math.max(slide, spin > 1 ? 0.6 : 0, c.handbrake && v > 3 ? 0.7 : 0, !opt.aids && brk > 0.9 && v > 4 ? 0.5 : 0), 0, 1) * (1 - 0.7 * this.grass);
    const trail = Math.max(0.12, 1 - Math.abs(this.slipF) / 0.24);
    this.align = clamp(Fyf / ((Nf + Nr) * 0.62) * trail * 1.5 * Math.min(1, v / 6), -1, 1); // positive = pushes the wheel right
    this.wheelSpin += this.vx / RW * dt;
    this.impact *= Math.exp(-dt * 6);
    this.wrongWay = this.vx * Math.cos(this.psi - this.loc.psi) < -3;
  }

  collide() {
    const t = this.track, l = this.loc, rel = this.psi - l.psi;
    const lim = t.barrier - 0.95 - 1.25 * Math.abs(Math.sin(rel));
    if (Math.abs(l.lat) <= lim) return;
    const side = Math.sign(l.lat), over = Math.abs(l.lat) - lim;
    // Unit vectors: n = towards the barrier (left when side is +1), f = along the track.
    const nx = Math.cos(l.psi) * side, nz = -Math.sin(l.psi) * side;
    this.x -= nx * over; this.z -= nz * over;
    const sn = Math.sin(this.psi), cs = Math.cos(this.psi);
    let wx = sn * this.vx + cs * this.vy, wz = cs * this.vx - sn * this.vy;
    const vn = wx * nx + wz * nz;
    if (vn > 0) {
      wx -= nx * vn * 1.25; wz -= nz * vn * 1.25;
      const keep = 1 - Math.min(0.5, vn * 0.035);
      wx *= keep; wz *= keep;
      this.vx = wx * sn + wz * cs; this.vy = wx * cs - wz * sn;
      // Turn the nose back along the barrier.
      const a = Math.atan2(Math.sin(rel), Math.cos(rel));
      this.r = this.r * 0.4 - (Math.abs(a) < Math.PI / 2 ? a : 0) * Math.min(1.6, vn * 0.25);
      this.impact = Math.max(this.impact, Math.min(1, vn / 14));
    }
    this.loc = t.locate(this.x, this.z, l.i);
  }
}
