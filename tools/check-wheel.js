// Dropouts, stuck and jumping pedals.  await import('/tools/check-wheel.js'); checkWheel()
await import('/tools/simulate.js');
window.checkWheel = () => {
  const W = window.wheeldrive, I = W.input, S = I.settings, f = sim.fake, out = {}, $ = (i) => document.getElementById(i);
  const gas = (v) => { f.axes[2] = 1 - 2 * v; }, brake = (v) => { f.axes[5] = 1 - 2 * v; }, clutch = (v) => { f.axes[1] = 1 - 2 * v; };
  const ramp = (fn, a, b, n = 10) => { for (let i = 1; i <= n; i++) { fn(a + (b - a) * i / n); sim.tick(); } };
  const ok = (n, v) => { out[n] = v ? 'ok' : `FAILED: ${JSON.stringify({ mode: W.mode, v: +W.car.speed.toFixed(2), thr: I.state.throttle, st: I.state.gasStuck, spare: I.spare, msg: $('msg').textContent, note: $('menuNote').textContent, res: $('pedRes').textContent })}`; };
  const start = () => { Object.assign(S, { gearbox: 'auto', city: 'town', traffic: '0', creep: true }); I.spare = false; sim.rest(); W.startFree(); sim.tick(20); ramp(brake, 0, 0.6); sim.press(4); ramp(brake, 0.6, 0); };
  S.profiles = {}; I.chooseDevice(null); I.drops.length = 0; sim.rest(); sim.tick(3); I.guard = true; sim.autoP = false; // start clean, whatever ran before
  start(); ramp(gas, 0, 0.6); f.axes[0] = 0.02; sim.tick(60); ok('drives normally', W.car.speed > 1.5 && I.state.throttle > 0.5);
  const steer = I.state.steer; sim.plug(false); sim.tick(15); ok('short gap: keeps driving, steering held, throttle off', W.mode === 'drive' && I.state.steer === steer && I.state.throttle === 0 && !I.state.keyboard);
  sim.plug(true); sim.tick(5); ok('short gap is not counted as a drop', W.mode === 'drive' && I.drops.length === 0);
  ramp(gas, 0.6, 0); ramp(gas, 0, 0.5); ok('throttle works again after a gap', I.state.throttle > 0.4);
  sim.plug(false); sim.tick(60); ok('long gap pauses', W.mode === 'menu' && I.drops.length === 1);
  const old = f.id; f.id = 'G29 Driving Force Racing Wheel (Vendor: 046d Product: c24f)'; gas(0); sim.plug(true);
  for (let i = 0; i < 240; i++) { f.axes[0] = 0.5 * Math.sin(i / 20); sim.tick(); } ok('waits while the wheel finds its centre', W.mode === 'menu' && I.pad);
  f.axes[0] = 0; sim.tick(100); ok('then carries on with a countdown, under a new name too', W.mode === 'drive' && $('msg').textContent === '3'); sim.tick(200); ok('countdown ends', $('msg').textContent !== '1');
  f.id = old; sim.tick(5);
  sim.plug(false); sim.tick(60); I.pressed.add('pause'); W.tick(1 / 60, 0); sim.tick(60); ok('can go on with the keyboard', W.mode === 'drive' && I.state.keyboard); sim.plug(true); sim.tick(5);
  start(); gas(1); sim.tick(3); gas(0); sim.tick(10); ok('a spike on the throttle is ignored', !I.state.gasStuck && W.car.speed < 2.2 && I.jumps.throttle > 0);
  I.badGas = false; I.jumps.throttle = 0; gas(1); sim.tick(30); ok('one sudden stomp is not cut', !I.state.gasStuck && I.state.throttle === 1); ramp(gas, 1, 0); I.badGas = true;
  gas(1); sim.tick(30); ok('on a pedal known to stick, a jump to full is cut', I.state.gasStuck && I.state.throttle === 0 && /stuck/.test($('msg').textContent));
  ramp(clutch, 0, 0.6); sim.tick(60); ok('clutch pedal takes over', I.spare && I.state.throttle > 0.5 && W.car.speed > 2 && I.state.clutch === 0);
  ramp(brake, 0, 0.7); ok('brake beats the throttle', I.state.throttle === 0); sim.tick(150); ok('and stops the car', W.car.speed < 0.3); ramp(brake, 0.7, 0); ramp(clutch, 0.6, 0);
  ramp(gas, 1, 0); ramp(gas, 0, 0.5); ok('throttle counts again once released', !I.state.gasStuck && I.state.throttle > 0.4);
  start(); ramp(gas, 0, 1); sim.tick(60); ok('flooring it normally still works', I.state.throttle === 1); ramp(brake, 0, 0.6); sim.tick(20); ramp(brake, 0.6, 0); ok('a short press of both does not cut the throttle', !I.state.gasStuck && I.state.throttle === 1);
  ramp(brake, 0, 0.6); sim.tick(40); ramp(brake, 0.6, 0); ok('a throttle wide open under braking is cut', I.state.gasStuck); sim.rest(); sim.tick(5);
  start(); I.spare = false; sim.press(9); $('bSetup').click(); sim.tick(3); ok('setup opens', W.mode === 'setup');
  gas(1); sim.tick(15); $('gCheck').click(); sim.tick(200);                    // throttle stuck
  sim.tick(45); ramp(brake, 0, 0.8, 20); ramp(brake, 0.8, 0, 20); sim.tick(80); // brake that reaches 80%
  sim.tick(45); ramp(clutch, 0, 1, 20); ramp(clutch, 1, 0, 20); sim.tick(80);   // healthy clutch
  const r = [...$('pedRes').children].map((e) => e.textContent); ok('pedal check finds each one', r.length === 3 && /stuck/.test(r[0]) && /80%/.test(r[1]) && /good\.$/.test(r[2]) && !W.setup.job);
  brake(0.8); sim.tick(10); ok('80% brake now counts as full', I.state.brake === 1);
  I.profile.axes.brake.full = -1; sim.rest(); sim.tick(5); $('sDone').click();
  f.id = 'G29 Driving Force Racing Wheel (PS4) (Vendor: 046d Product: c260)'; I.chooseDevice(null); sim.tick(3); ok('PS4 mode is recognised', !I.pad && I.ps4); f.id = old; sim.tick(3); ok('and picks the wheel up afterwards', !!I.pad);
  I.guard = false; I.spare = false; sim.autoP = true; return out;
};
