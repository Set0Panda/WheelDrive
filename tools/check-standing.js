// Turning the wheel in a car that stands still may turn the front tyres and nothing else.
//   await import('/tools/check-towns.js'); await import('/tools/check-standing.js'); await standing()
const W = window.wheeldrive, f = window.sim.fake;
window.standing = async (place = 'town') => {
  await window.openPlace(place); W.traffic.setCount(0); const S = W.input.settings, c = W.car, w = W.world, was = S.creep, out = {};
  for (const [name, gear, brake, creep] of [['P', 'P', 0], ['P, brake', 'P', 1], ['D, brake', 'D', 1], ['D, light brake', 'D', 0.35], ['R, brake', 'R', 1], ['D, no creep', 'D', 0, false]]) for (const mode of [1, 0]) {
    window.sim.rest(); S.creep = creep ?? true; W.world.mode = mode; const T = W.town, t = T.start; if (t) window.standAt(t.edge, t.sense, t.s, 0); f.axes[5] = 1 - 2 * Math.max(brake, 0); f.axes[5] = -1; window.sim.tick(20); if (gear !== 'P') window.sim.press(4); window.sim.tick(5); if (gear === 'R') { f.axes[5] = -1; c.gear = -1; } f.axes[5] = 1 - 2 * brake; W.world.mode = mode; window.sim.tick(90);
    const a = [c.x, c.z, c.psi], p = w.camera.position.clone(), q = w.camera.quaternion.clone(); let car = 0, turn = 0, eye = 0, gaze = 0, lean = 0, most = 0;
    for (let i = 0; i < 240; i++) { f.axes[0] = 0.5 * Math.sin(i / 14); window.sim.tick(); car = Math.max(car, Math.hypot(c.x - a[0], c.z - a[1])); turn = Math.max(turn, Math.abs(c.psi - a[2])); eye = Math.max(eye, w.camera.position.distanceTo(p)); gaze = Math.max(gaze, w.camera.quaternion.angleTo(q)); lean = Math.max(lean, Math.abs(c.roll)); most = Math.max(most, Math.abs(c.steer)); }
    out[`${name}, ${mode ? 'cockpit' : 'chase'}`] = [car, turn, eye, gaze, lean].every((v) => v < 5e-4) && most > 0.1 ? 'ok' : { car: +car.toFixed(4), turn: +turn.toFixed(4), eye: +eye.toFixed(4), gaze: +gaze.toFixed(4), lean: +lean.toFixed(4), tyres: +most.toFixed(2), gear: c.gear, view: w.mode };
  }
  S.creep = was; window.sim.rest(); return out;
};
