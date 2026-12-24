// How quickly the car pulls away and stops, on the straightest street of the practice town.
//   await import('/tools/check-car.js'); carFacts()
await import('/tools/simulate.js');
const W = window.wheeldrive, f = sim.fake;
window.carFacts = () => {
  const S = W.input.settings; Object.assign(S, { city: 'town', traffic: '0', gearbox: 'auto' }); Object.assign(S.scene, { time: 'day', sky: 'clear' }); W.startFree(); const c = W.car, out = {};
  const run = (gas) => { W.startFree(); sim.rest(); sim.tick(10); for (const s of [W.crash]) s.step = () => null; const r = {}; let t = 0; f.axes[5] = 0; f.axes[2] = 1; sim.press(0); sim.tick(5); f.axes[5] = 1; f.axes[2] = 1 - 2 * gas; for (; t < 40; t += 1 / 60) { sim.tick(); const k = c.speed * 3.6; for (const v of [10, 20, 30, 50, 80]) if (k >= v && !r[v]) r[v] = +t.toFixed(1); } r.top = Math.round(c.speed * 3.6); return r; };
  for (const g of [0.25, 0.5, 1]) out[`pedal ${g * 100}%: seconds to km/h`] = run(g);
  delete W.crash.step; return out;
};
