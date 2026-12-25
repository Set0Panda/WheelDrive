// Drifting into the motorway barrier: await import('/tools/check-barrier.js'); await barrier()
// A long scrape must slow the car, wear it away and in the end wreck it; a short touch must be survivable.
await import('/tools/check-motorway.js'); const W = window.wheeldrive, c = W.car, $ = (i) => document.getElementById(i), f = window.sim.fake;
const gas = (g, b = 0) => { f.axes[2] = 1 - 2 * g; f.axes[5] = 1 - 2 * b; };
window.drift = ({ kmh = 110, side = 1, secs = 6, steer = 0.02, throttle = 0.6, touch = 99, off = false } = {}) => {
  const T = W.town, e = T.edges[T.side], s = e.from + 3000; sim.rest(); W.free.w = null; W.traffic.setCount(0); W.traffic.hz.reset(); const lane = side > 0 ? 0 : T.lanes(e, s) - 1, p = T.point(e, 1, s, T.laneLat(e, lane)); Object.assign(c, { x: p.x, z: p.z, psi: p.psi, vx: kmh / 3.6, vy: 0, r: 0, gear: 5 }); W.traffic.reset(c); W.crash.scraped = 0;
  const o = { kmh, side, first: null, speeds: [], wrecked: null, sparks: 0, dents: 0, says: new Set() }; let rubbed = 0;
  for (let i = 0; i < secs * 60; i++) { const w = T.where(c.x, c.z, c.psi), aim = T.point(e, 1, Math.min(w.s + 1, e.len), 0).psi, h = Math.atan2(Math.sin(c.psi - aim), Math.cos(c.psi - aim)), away = rubbed > touch; f.axes[0] = Math.max(-0.3, Math.min(0.3, (away ? -1 : 1) * side * steer + h * 0.6)); gas(throttle);
    sim.tick(); if (c.scrape) { rubbed += 1 / 60; o.first ??= +(i / 60).toFixed(1); } if (i % 60 === 0) o.speeds.push(Math.round(c.speed * 3.6)); if (/Scrap/.test($('msg').textContent)) o.says.add($('msg').textContent); if (W.world.sparks?.o.visible) o.sparks++; if (!$('accident').hidden && o.wrecked === null) { o.wrecked = +(i / 60).toFixed(1); o.text = $('aWhat').textContent; if (!off) break; } }
  o.rubbed = +rubbed.toFixed(1); o.end = Math.round(c.speed * 3.6); o.lat = +T.where(c.x, c.z, c.psi).lat?.toFixed(1); o.says = [...o.says]; return o;
};
window.barrier = async () => { const out = []; for (const o of [{ side: 1 }, { side: -1 }, { kmh: 80 }, { touch: 0.3 }, { kmh: 30, throttle: 0.2 }]) { await openWay('apv'); out.push(drift(o)); } return JSON.stringify(out); };
