// P, D, R and creeping in the automatic.  await import('/tools/check-gears.js'); checkGears()
await import('/tools/simulate.js');
window.checkGears = () => {
  const W = window.wheeldrive, S = W.input.settings, f = sim.fake, out = {}, msg = () => document.getElementById('msg').textContent, gas = (v) => { f.axes[2] = 1 - 2 * v; }, brake = (v) => { f.axes[5] = 1 - 2 * v; };
  const start = (creep) => { Object.assign(S, { gearbox: 'auto', city: 'town', traffic: '0', creep }); W.startFree(); sim.rest(); sim.tick(20); }, ok = (n, v) => { out[n] = v ? 'ok' : `FAILED: ${JSON.stringify({ hold: W.hold, gear: W.car.gear, vx: +W.car.vx.toFixed(2), msg: msg() })}`; };
  const hold = (i, n) => { f.buttons[i].pressed = true; sim.tick(n); f.buttons[i].pressed = false; sim.tick(2); };
  S.paddles = 'stalks'; sim.autoP = false; sim.rest(); sim.tick(5); start(true); ok('starts in P and says how to leave it', W.hold && /Hold the brake/.test(msg()));
  sim.press(4); sim.tick(60); ok('D without the brake is refused', W.hold && W.car.speed < 0.05);
  gas(0.6); sim.tick(90); ok('throttle in P does nothing', W.hold && W.car.speed < 0.05); gas(0);
  brake(0.5); sim.tick(5); sim.press(4); sim.tick(60); ok('brake + right paddle gives D, still stopped', !W.hold && W.car.gear > 0 && W.car.speed < 0.05);
  brake(0); sim.tick(240); ok('creeps forward in D', W.car.vx > 0.8 && W.car.vx < 2.2);
  brake(0.6); sim.tick(90); sim.press(0); brake(0); sim.tick(60); ok('Cross puts it in P', W.hold && W.car.speed < 0.05);
  brake(0.6); sim.tick(5); sim.press(5); brake(0); sim.tick(240); ok('brake + left paddle gives R, creeps back', W.car.gear < 0 && W.car.vx < -0.8);
  start(false); brake(0.5); sim.tick(5); sim.press(4); brake(0); sim.tick(240); ok('creep off: stays still in D', !W.hold && W.car.speed < 0.05); gas(0.5); sim.tick(120); ok('creep off: throttle drives away', W.car.vx > 1);
  gas(0); brake(0.8); sim.tick(200); hold(5, 55); brake(0); sim.tick(200); ok('creep off: stays still in R', W.car.gear < 0 && W.car.speed < 0.05);
  // The paddles as indicators, and the D-pad while driving.
  const X = W.exam; start(true); S.paddles = 'stalks'; brake(0.6); sim.tick(5); sim.press(4); X.ind = 0; sim.press(5); ok('a short pull at a standstill indicates left and stays in D', X.ind === -1 && W.car.gear > 0); sim.press(5); ok('again switches it off', X.ind === 0);
  sim.press(4); hold(5, 55); ok('holding it gives R and leaves the indicator alone', W.car.gear < 0 && X.ind === 1); sim.press(4); ok('right paddle goes back to D', W.car.gear > 0); X.ind = 0;
  brake(0); gas(0.6); sim.tick(150); gas(0.2); const v = W.car.vx; sim.press(4); ok('right paddle indicates while driving', X.ind === 1 && W.car.gear > 0 && v > 2); hold(5, 70); ok('holding it while driving never gives R', W.car.gear > 0 && X.ind === -1); X.ind = 0;
  f.buttons[4].pressed = f.buttons[5].pressed = true; sim.tick(3); f.buttons[4].pressed = f.buttons[5].pressed = false; sim.tick(2); ok('both paddles: hazard lights', W.hazard === true && X.ind === 0);
  const hat = (v) => { f.axes[9] = v; const look = sim.tick(3).look; f.axes[9] = 3.28; sim.tick(2); return look; }; ok('D-pad looks left', hat(5 / 7) === -1); ok('D-pad looks right', hat(-3 / 7) === 1);
  const l = W.lamps(); hat(-1); ok('D-pad up: headlights', W.lamps()[0] !== l[0]); hat(1 / 7); ok('D-pad down: wipers', W.lamps()[1] !== l[1]);
  S.paddles = 'gears'; start(true); brake(0.6); sim.tick(5); sim.press(4); sim.press(5); ok('the old way: a short pull gives R', W.car.gear < 0); S.paddles = 'stalks';
  S.creep = true; sim.autoP = true; sim.rest(); return out;
};
