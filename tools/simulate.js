// Test helper: a pretend G29 plus an autopilot, driven through the real input code.
// In the browser console on the game page:   await import('/tools/simulate.js')
// then  sim.begin(); sim.pilot(170)          (reload the page to get the real wheel back)
while (!document.getElementById('boot').hidden) await new Promise((r) => setTimeout(r, 100)); // the town is still loading
const W = window.wheeldrive;
// Tests must never touch the player's own settings, best lap or history.
if (location.hostname !== 'localhost') throw new Error('Run the tests at http://localhost:8141/, which has its own storage.');
W.input.save = () => {}; Storage.prototype.setItem = () => {};
W.input.settings.profiles = {};
const fake = { id: 'Logitech G HUB G29 Driving Force Racing Wheel USB (Vendor: 046d Product: c24f)', index: 0, connected: true, mapping: '', timestamp: 0,
  axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], buttons: Array.from({ length: 25 }, () => ({ pressed: false, value: 0 })) };
let on = true;
W.input.settings.deviceId = fake.id; W.input.pad = null; W.input.lost = false;
navigator.getGamepads = () => [on ? fake : null, null, null, null];
const tick = (n = 1) => { let s; for (let i = 0; i < n; i++) s = W.tick(1 / 60, i * 16.7); return s; };
const rest = () => { fake.axes = [0, 1, 1, 0, 0, 1, 0, 0, 0, 3.28]; };
const press = (i) => { fake.buttons[i] = { pressed: true, value: 1 }; tick(2); fake.buttons[i] = { pressed: false, value: 0 }; tick(2); };

window.sim = {
  fake, tick, rest, press,
  plug(v) { on = v; return tick(); },
  begin() { rest(); tick(); W.startLap(); tick(240); W.car.reset(W.track.length - 14); W.timer.reset(); return W.mode; },
  pilot(secs, { grip = 9, brake = 7.5, gentle = false } = {}) {
    const { car, track, timer } = W, o = { grassFrames: 0, maxOff: 0, impact: 0, topKmh: 0, skid: 0, worstSlip: 0, shifts: 0 }, n0 = timer.laps.length;
    let g = car.gear;
    for (let i = 0; i < secs * 60 && W.mode === 'drive'; i++) {
      const p = track.at(car.s + 6 + Math.max(car.speed, 3) * 0.45), dx = p.x - car.x, dz = p.z - car.z;
      let a = Math.atan2(dx, dz) - car.psi; a = Math.atan2(Math.sin(a), Math.cos(a));
      const s = Math.max(-1, Math.min(1, -Math.atan(5.12 * Math.sin(a) / Math.hypot(dx, dz)) / (car.spec.steer * Math.PI / 180)));
      fake.axes[0] = s * 540 / 900;
      let vt = 99;
      for (let q = 0; q < 180; q += 5) vt = Math.min(vt, Math.sqrt(grip / Math.max(1e-4, Math.abs(track.at(car.s + q).k)) + 2 * brake * q));
      const e = vt - car.speed;
      fake.axes[2] = 1 - 2 * Math.max(0, Math.min(gentle ? 0.3 + 0.7 * Math.min(1, car.speed / 25) * (1 - Math.min(1, Math.abs(s) * 2)) : 1, e * 0.6)); fake.axes[5] = 1 - 2 * Math.max(0, Math.min(1, -e * 0.35));
      tick();
      if (!Number.isFinite(car.x + car.vx + car.r)) return { ...o, broken: true };
      o.grassFrames += car.grass > 0; o.maxOff = Math.max(o.maxOff, Math.abs(car.loc.lat)); o.impact = Math.max(o.impact, car.impact);
      o.topKmh = Math.max(o.topKmh, car.speed * 3.6); o.skid = Math.max(o.skid, car.skid); if (car.speed > 8) o.worstSlip = Math.max(o.worstSlip, Math.abs(car.slipR) * 57.3);
      if (car.gear !== g) { g = car.gear; o.shifts++; }
    }
    return { ...o, laps: timer.laps.slice(n0) };
  },
};
