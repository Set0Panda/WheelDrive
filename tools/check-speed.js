// How much work one picture is: parts drawn, triangles and milliseconds.   await speed('valencia')
const W = window.wheeldrive;
window.speed = async (id = 'valencia', cars = 20) => { if (!window.standAt) { await import('/tools/check-camera.js'); await import('/tools/check-towns.js'); }
  await window.openPlace(id); W.traffic.setCount(cars); window.sim.tick(60); const w = W.world, R = w.renderer, T = W.town, g = R.getContext(), px = new Uint8Array(4); w.mode = 0; if (T.start) window.standAt(T.start.edge, T.start.sense, T.start.s, 0); window.sim.tick(30); // a third of a second and more, so the nearby cars are picked again
  const mid = (f) => { const a = []; for (let i = 0; i < 46; i++) { const t = performance.now(); f(); a.push(performance.now() - t); } a.splice(0, 6); a.sort((x, y) => x - y); return +a[20].toFixed(1); }, flush = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  R.info.autoReset = false; R.info.reset(); w.render(); w.render(); const calls = R.info.render.calls / 2, tris = Math.round(R.info.render.triangles / 2000); R.info.autoReset = true;
  const frame = mid(() => { w.render(); flush(); }), script = mid(() => { w.render(); }), v = w.town; let pick = 0; if (v.update) { flush(); const t = performance.now(); for (let i = 0; i < 10; i++) { v.nearT = 0; v.update(0); } pick = +((performance.now() - t) / 10).toFixed(1); }
  return { id, calls, thousandTriangles: tris, frame, script, pick };
};
// Sustained speed: many pictures in a row with one wait at the end, so waiting for the graphics card is not counted 60 times.   sustained(['valencia'])
window.sustained = async (ids = ['valencia', 'castellon', 'town']) => {
  const R = W.world.renderer, g = R.getContext(), px = new Uint8Array(4), flush = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px), out = {}; let t = performance.now(); for (let i = 0; i < 20; i++) { R.clear(); flush(); } out.emptyWait = +((performance.now() - t) / 20).toFixed(1);
  for (const id of ids) { await window.speed(id); const run = () => { flush(); const t = performance.now(); for (let i = 0; i < 80; i++) W.world.render(); flush(); return (performance.now() - t) / 80; }; run(); const a = [run(), run(), run()].sort((x, y) => x - y); out[id] = +a[1].toFixed(1); const h = W.world.drawInset; W.world.renderer.setPixelRatio(0.4); W.world.resize(); run(); out[`${id}, few pixels`] = +run().toFixed(1); W.world.renderer.setPixelRatio(1); W.world.resize(); } return out;
};
