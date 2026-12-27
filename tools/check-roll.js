// Drives over the edge of a map, at real speed and with pictures, and says what changed in that one step:
//   await rollOut('castellon', 'to_valencia')   town -> motorway      await rollIn('valencia')   motorway -> town
await import('/tools/check-trip.js');
const W = window.wheeldrive, c = W.car, away = () => !document.getElementById('away').hidden, S = () => W.input.settings;
const pose = (v) => { Object.assign(c, { x: v.x, z: v.z, psi: v.psi, vx: v.v, vy: 0, r: 0 }); W.free.w = null; W.traffic.reset(c); W.world.snapCamera(); };
const go = async (from, secs = 14) => { // one picture per step, like the game itself; the slowest step is the hitch
  const o = { from, steps: [] }, n0 = W.town, all = []; let last = null, k = 0; window.rollAt = null;
  for (let i = 0; i < secs * 60; i++) {
    const w = c.w; if (w?.edge) { const T = W.town, lat = w.slip ? w.slip.lat : T.laneLat(w.edge, Math.max(0, w.lane)), d = w.lat - lat; c.r = 0; c.vy = 0; const sl = w.slip ? Math.atan(60 * w.slip.u / 67600) * (w.slip.q.kind === 'x' ? -1 : 1) : 0; c.psi = w.psi + sl + Math.max(-0.1, Math.min(0.1, d * 0.05)); }
    const b = { v: c.vx, gear: c.gear, hold: W.hold, cam: W.world.camPsi == null ? null : W.world.camPsi - c.psi, mode: W.world.mode, town: W.town }, t = performance.now(); sim.tick(); W.world.render(); W.world.renderer.getContext().finish(); const ms = performance.now() - t; all.push(ms);
    if (away()) { o.dark = document.getElementById('awayText').textContent; break; }
    if (W.town !== b.town) { k = i; o.ms = Math.round(ms); o.speed = [+(b.v * 3.6).toFixed(1), +(c.vx * 3.6).toFixed(1)]; o.gear = [b.gear, c.gear]; o.hold = [b.hold, W.hold]; o.cam = [b.cam, W.world.camPsi == null ? null : W.world.camPsi - c.psi, b.mode, W.world.mode]; o.on = W.town.isRoad(c.x, c.z); o.says = document.getElementById('msg').textContent; o.at = [W.town.id, S().dest, Math.round(W.gps.left)]; }
    if (k && i > k + 90) break; if (i % 30 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  if (k) o.after = Math.round(Math.max(...all.slice(k + 1))), o.usual = Math.round(all.slice(0, k).sort((a, b) => a - b)[k >> 1] || 0); o.where = [c.w?.edge?.name, c.w?.slip ? 'slip' : c.w?.lane, Math.round(c.vx * 3.6), W.town.isRoad(c.x, c.z)]; delete o.steps; return o;
};
window.rollOut = async (id, dest = 'none', kmh = 50, far = 25) => { await tripStart(id, dest); for (let i = 0; i < 300 && document.getElementById('menuNote').textContent; i++) await new Promise((r) => setTimeout(r, 50)); const G = W.town.way, e = G.edge, s = Math.max(1, e.len - (e.c > 5 ? 70 : 13) - far), p = W.town.point(e, G.sense, s, W.town.laneLat(e, 0)); sim.rest?.(); pose({ ...p, v: kmh / 3.6 }); return go(id); };
window.rollIn = async (id, kmh = 60) => { // from the motorway, on the slip road or at its end; the maps are there already when a trip began with them
  const T = W.town, e = T.edges[T.side], q = e.slips.find((x) => x.kind === 'x' && T.townOf(x) === id), s = q ? q.s + 160 : e.to - 65, r = q && T.ramp(e, s), p = T.point(e, 1, s, q ? r.lat : T.laneLat(e, 0)); pose({ ...p, psi: p.psi - (q ? Math.atan(60 * r.u / 67600) : 0), v: kmh / 3.6 }); return go('motorway');
};
