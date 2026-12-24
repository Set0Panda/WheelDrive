// Runs guided setup with simulated wheels and checks the result.
// Console, on a freshly loaded page:  await import('/tools/check-setup.js'); checkSetup()
await import('/tools/simulate.js');
window.checkSetup = () => {
  const W = window.wheeldrive, $ = (i) => document.getElementById(i), f = sim.fake, bad = [];
  const ok = (name, c, got) => { if (!c) bad.push(`${name}: ${JSON.stringify(got)}`); };
  const near = (a, b, e = 0.03) => Math.abs(a - b) < e;
  const ramp = (i, a, b) => { for (let q = 1; q <= 20; q++) { f.axes[i] = a + (b - a) * q / 20; sim.tick(); } };
  const push = (i, a, b) => { ramp(i, a, b); sim.tick(20); ramp(i, b, a); sim.tick(60); };
  const open = (id, axes) => { if (W.mode === 'setup') $('sDone').click(); f.id = id; f.axes = axes; W.input.chooseDevice(id); delete W.input.settings.profiles[id]; sim.tick(2); $('bSetup').click(); sim.tick(2); };

  W.input.settings.gearbox = 'paddles';
  for (const round of [1, 2]) { // round 2 repeats it with everything already assigned
    // Unknown wheel: inverted steering resting off-centre, throttle and brake sharing one axis.
    if (round === 1) open('Mystery Racing Device (Vendor: 1234 Product: 5678)', [0, 0.06, 0, 1]);
    $('gStart').click(); sim.tick(5); $('gSkip').click(); sim.tick(30);
    ramp(1, 0.06, 0.6); sim.tick(30); ramp(1, 0.6, 0.06); sim.tick(30);
    $('gSkip').click(); sim.tick(30); // the quarter turn: straight ahead, so the rotation stays as it was
    push(2, 0, -1); push(2, 0, 1); push(3, 1, -1);
    sim.press(7); sim.tick(30); sim.press(6); sim.tick(5);
    const p = W.input.profile;
    ok('steer', p.axes.steer.i === 1 && p.axes.steer.invert && near(p.axes.steer.center, 0.06), p.axes.steer);
    ok('paddles', p.buttons.shiftUp === 7 && p.buttons.shiftDown === 6, p.buttons);
    let s;
    f.axes[1] = 1; f.axes[2] = -1; s = sim.tick(); ok('left+throttle', near(s.wheelDeg, -450, 1) && near(s.throttle, 1) && s.brake === 0, s);
    f.axes[1] = -1; f.axes[2] = 1; s = sim.tick(); ok('right+brake', near(s.wheelDeg, 450, 1) && near(s.brake, 1) && s.throttle === 0, s);
    f.axes[1] = 0.06; f.axes[2] = 0; s = sim.tick(); ok('rest', near(s.wheelDeg, 0, 1) && s.brake + s.throttle + s.clutch === 0, s);
  }
  // G29 that has not reported yet: every axis reads 0 until the first movement.
  open('Logitech G29 (Vendor: 046d Product: c24f)', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  $('gStart').click(); $('gSkip').click(); sim.tick(30);
  f.axes[1] = f.axes[2] = f.axes[5] = 1; ramp(0, 0, -0.3); sim.tick(20); ramp(0, -0.3, 0);
  push(2, 1, -1); push(5, 1, -0.8); push(1, 1, -1); $('gCancel').click();
  const a = W.input.profile.axes;
  ok('g29', a.steer.i === 0 && !a.steer.invert && a.throttle.i === 2 && a.brake.i === 5 && a.clutch.i === 1 && near(a.brake.full, -0.8), a);
  $('sDone').click();
  return bad.length ? bad : 'all passed';
};
