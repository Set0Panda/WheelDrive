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
const tick = (n = 1) => { let s; for (let i = 0; i < n; i++) { if (W.hold && W.mode === 'drive' && sim.autoP && fake.axes[2] < 0.75) leaveP(); s = W.tick(1 / 60, i * 16.7); } return s; };
// Robots press the throttle and expect to move: hold the brake and pick D for them first. sim.autoP = false turns this off.
const leaveP = () => { const a = [...fake.axes]; fake.axes[2] = 1; fake.axes[5] = 0; fake.buttons[4] = { pressed: true, value: 1 }; W.tick(1 / 60, 0); fake.buttons[4] = { pressed: false, value: 0 }; W.tick(1 / 60, 0); fake.axes = a; };
const rest = () => { fake.axes = [0, 1, 1, 0, 0, 1, 0, 0, 0, 3.28]; };
const press = (i) => { fake.buttons[i] = { pressed: true, value: 1 }; tick(2); fake.buttons[i] = { pressed: false, value: 0 }; tick(2); };

window.sim = {
  fake, tick, rest, press, autoP: true,
  plug(v) { on = v; return tick(); },
};
