// The first lesson, cruise control and the dial's way to the destination list, with the pretend G29.
//   await import('/tools/check-basics.js'); checkBasics(); await checkCruise()
await import('./simulate.js');
const W = wheeldrive, f = sim.fake, $ = (id) => document.getElementById(id), S = W.input.settings;
const gas = (v) => { f.axes[2] = 1 - 2 * v; }, brake = (v) => { f.axes[5] = 1 - 2 * v; }, steer = (v) => { f.axes[0] = v; };
const until = (ok, secs, each = () => {}) => { for (let i = 0; i < secs * 60; i++) { if (ok()) return true; each(i); sim.tick(); } return ok(); };
const halt = () => { gas(0); until(() => W.car.speed < 0.1, 12, () => brake(W.car.speed > 3 ? 0.3 : 0.2)); };

window.checkBasics = () => {
  const out = {}, at = () => W.basics?.i; S.gearbox = 'auto'; S.paddles = 'stalks'; sim.autoP = false; sim.rest(); W.startBasics(); sim.tick(5);
  out.start = [W.mode, W.game, at(), W.traffic.count, $('xEs').textContent, $('xEn').textContent];
  brake(1); sim.tick(5); sim.press(4); out.drive = at() === 1;
  gas(0); brake(1); sim.press(5); out.ind = W.exam.ind; brake(0); gas(0.4); out.moved = until(() => at() === 2, 8);
  out.steady = until(() => at() === 3, 14, () => gas(W.car.speed < 8.2 ? 0.35 : 0));
  gas(0); brake(1); until(() => W.car.speed < 0.1, 6); sim.tick(20); out.sharp = [at(), $('xHint').textContent];
  brake(0); until(() => W.car.speed > 6, 8, () => gas(0.4)); halt(); sim.tick(30); out.smooth = at() === 4;
  f.axes[9] = 5 / 7; sim.tick(5); f.axes[9] = 3.28; sim.tick(5); f.axes[9] = -3 / 7; sim.tick(5); f.axes[9] = 3.28; sim.tick(5); out.look = at() === 5;
  sim.press(1); sim.tick(5); sim.press(1); sim.tick(5); out.lights = at() === 6;
  for (let k = 0; k < 2; k++) { for (const b of [4, 5]) f.buttons[b] = { pressed: true, value: 1 }; sim.tick(4); for (const b of [4, 5]) f.buttons[b] = { pressed: false, value: 0 }; sim.tick(4); } out.hazard = at() === 7;
  // A turn without, then with the indicator. The car is spun on the spot: this checks the lesson, not the driving.
  const spin = (ind, way) => { const c = W.car; W.exam.ind = 0; brake(0); steer(0); until(() => c.speed > 3, 6, () => gas(0.4)); W.exam.ind = ind; c.r = 0; sim.tick(3); W.basics.note = ''; const i0 = at(); for (let i = 0; i < 900 && at() === i0 && (i < 60 || !$('xHint').textContent); i++) { const x = c.x, z = c.z; steer(way * 0.3); gas(c.speed < 5 ? 0.3 : 0); sim.tick(); c.x = x; c.z = z; } const r = [at(), $('xHint').textContent]; steer(0); return r; };
  out.plain = spin(0, 1); out.wrong = spin(-1, 1); out.right = spin(1, 1)[0] === 8;
  halt(); brake(1); f.buttons[5] = { pressed: true, value: 1 }; sim.tick(60); f.buttons[5] = { pressed: false, value: 0 }; sim.tick(3); out.R = W.car.gear < 0; brake(0); until(() => false, 5); halt(); sim.tick(5); out.reverse = at() === 9;
  brake(1); sim.tick(5); sim.press(0); sim.tick(5); out.done = W.basics?.over; until(() => W.mode === 'home', 5); out.end = [W.mode, W.game, $('homeNote').textContent, W.basics]; sim.rest(); return out;
};

window.checkCruise = async () => {
  const out = {}, c = W.car; S.units = 'kmh'; sim.autoP = true; sim.rest(); await import('./check-towns.js'); await openWay('apv');
  const go = (v) => { c.vx = v; c.vy = c.r = 0; }, share = () => sim.press(8), txt = () => $('xCruise').textContent;
  const hold = (secs) => { let lo = 1e9, hi = 0; for (let i = 0; i < secs * 60; i++) { const { x, z, psi } = c; steer(0); sim.tick(); Object.assign(c, { x, z, psi, r: 0, vy: 0 }); if (W.mode !== 'drive' || !W.cruise.on) break; if (i > secs * 30) { lo = Math.min(lo, c.speed * 3.6); hi = Math.max(hi, c.speed * 3.6); } } return [+lo.toFixed(1), +hi.toFixed(1)]; };
  gas(0.6); sim.tick(20); gas(0); share(); out.slow = [W.cruise.on, $('msg').textContent];
  go(27.8); sim.tick(2); share(); out.on = [W.cruise.on, txt(), $('msg').textContent]; out.kept = hold(16);
  const vol = S.volume; sim.press(19); sim.press(19); out.up = [txt(), S.volume === vol]; out.faster = hold(24); for (let i = 0; i < 6; i++) sim.press(20); out.down = txt(); out.slower = hold(24);
  gas(1); sim.tick(90); out.push = +(c.speed * 3.6).toFixed(0); out.stillOn = W.cruise.on; gas(0);
  brake(0.4); sim.tick(10); out.brake = [W.cruise.on, txt(), $('msg').textContent]; brake(0); sim.press(19); out.volumeBack = S.volume !== vol || vol === 1;
  go(27.8); share(); share(); out.toggled = !W.cruise.on; go(27.8); share(); $('bHome').click(); W.startTest(); sim.tick(5); out.testStart = W.cruise.on; go(10); share(); out.inTest = [W.cruise.on, $('msg').textContent]; $('bHome').click();
  return out;
};
window.checkDial = async () => { // no destination and standing still: the dial opens the list, and the rest of that turn does not move on
  const out = {}; S.dest = 'none'; await import('./check-towns.js'); await openPlace('borriana'); W.gps.go('none'); sim.rest(); sim.tick(5); const p = () => { const v = W.world.camera; return [...v.position.toArray(), ...v.quaternion.toArray()].join(); }, was = p();
  for (let i = 0; i < 4; i++) sim.press(21); out.open = [W.mode, $('menu').dataset.tab, document.activeElement?.id, $('menuNote').textContent]; out.still = p() === was;
  await new Promise((r) => setTimeout(r, 700)); f.axes[9] = -3 / 7; sim.tick(2); f.axes[9] = 3.28; sim.tick(2); out.pick = $('mDest').value; sim.press(9); out.back = W.mode; sim.tick(5); out.goal = !!W.gps.dest || W.gps.roam; return out;
};
