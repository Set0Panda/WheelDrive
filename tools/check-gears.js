// P, D, R and creeping in the automatic.  await import('/tools/check-gears.js'); checkGears()
await import('/tools/simulate.js');
window.checkGears = () => {
  const W = window.wheeldrive, S = W.input.settings, f = sim.fake, out = {}, msg = () => document.getElementById('msg').textContent, gas = (v) => { f.axes[2] = 1 - 2 * v; }, brake = (v) => { f.axes[5] = 1 - 2 * v; };
  const start = (creep) => { Object.assign(S, { gearbox: 'auto', city: 'town', traffic: '0', creep }); W.startFree(); sim.rest(); sim.tick(20); }, ok = (n, v) => { out[n] = v ? 'ok' : `FAILED: ${JSON.stringify({ hold: W.hold, gear: W.car.gear, vx: +W.car.vx.toFixed(2), msg: msg() })}`; };
  sim.autoP = false; start(true); ok('starts in P and says how to leave it', W.hold && /Hold the brake/.test(msg()));
  sim.press(4); sim.tick(60); ok('D without the brake is refused', W.hold && W.car.speed < 0.05);
  gas(0.6); sim.tick(90); ok('throttle in P does nothing', W.hold && W.car.speed < 0.05); gas(0);
  brake(0.5); sim.tick(5); sim.press(4); sim.tick(60); ok('brake + right paddle gives D, still stopped', !W.hold && W.car.gear > 0 && W.car.speed < 0.05);
  brake(0); sim.tick(240); ok('creeps forward in D', W.car.vx > 0.8 && W.car.vx < 2.2);
  brake(0.6); sim.tick(90); sim.press(0); brake(0); sim.tick(60); ok('Cross puts it in P', W.hold && W.car.speed < 0.05);
  brake(0.6); sim.tick(5); sim.press(5); brake(0); sim.tick(240); ok('brake + left paddle gives R, creeps back', W.car.gear < 0 && W.car.vx < -0.8);
  start(false); brake(0.5); sim.tick(5); sim.press(4); brake(0); sim.tick(240); ok('creep off: stays still in D', !W.hold && W.car.speed < 0.05); gas(0.5); sim.tick(120); ok('creep off: throttle drives away', W.car.vx > 1);
  gas(0); brake(0.8); sim.tick(200); sim.press(5); brake(0); sim.tick(200); ok('creep off: stays still in R', W.car.gear < 0 && W.car.speed < 0.05);
  S.creep = true; sim.autoP = true; sim.rest(); return out;
};
