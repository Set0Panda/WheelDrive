// Cyclists, e-scooters, children and car doors: fair warning, marked properly, never stuck.
// await import('/tools/check-hazards.js'); checkHazards(); await hazardTour('valencia', 20)
await import('/tools/check-test.js'); await import('/tools/check-camera.js'); const W = window.wheeldrive, K = window.checkKit, X = W.exam, c = W.car;
window.checkHazards = () => {
  const out = {}, T = W.town, TR = W.traffic, H = TR.hz, E = (id) => T.edges.find((e) => e.id === id), ids = () => X.faults.map((q) => q.id), want = (k, id, not) => { out[k] = ids().includes(id) !== !!not ? 'ok' : `${not ? 'unwanted' : 'missing'} ${id}, got [${ids()}]`; };
  const put = (id, s, lat, v) => { K.begin(); W.input.settings.citySteer = 'real'; TR.cars = []; TR.risk = 1; H.riders = []; H.now = null; H.wait = 1e9; H.log.length = 0; X.phase = 'drive'; X.time = 5; X.limitSince = 9; for (const z of T.zebras) { z.peds = []; z.cool = 1e9; } const q = T.point(E(id), 1, s, lat); Object.assign(c, { x: q.x, z: q.z, psi: q.psi, vx: v, vy: 0, r: 0, gear: 2 }); TR.update(0); sim.fake.axes[0] = 0; };
  const go = (v, secs, brake) => { for (let i = 0; i < secs * 60 && W.mode === 'drive'; i++) { const e = (brake?.(i / 60) ? 0 : v) - c.speed; K.pedal(e > 0 ? 0.1 + e * 0.5 : 0, e < -0.3 ? (brake ? 0.55 : 0.3) : 0); sim.tick(); } };
  const rider = (id, s, kind = 'bike', v = 4) => { const p = T.lanePath(E(id), 1, 0), r = { id: 0, kind, rider: true, side: 0.8, top: v, path: p, s: s - p.s0, v, a: 0, stuck: 0, waited: 0, psi: 0, x: 0, z: 0, roll: 0, next: null }; TR.place(r); TR.plan(r); r.w = T.where(r.x, r.z, r.psi); H.riders = [r]; return r; };
  for (const [k, gap, id] of [['passed at 0.5 m', 0.5, 'riderE'], ['passed at 1.1 m', 1.1, 'riderD'], ['passed at 1.8 m', 1.8, null]]) { put('D1D2', 25, 1.7, 7.5); rider('D1D2', 38); const lat = 1.7 + 0.8 - gap - 1.22, q = T.point(E('D1D2'), 1, 25, lat); c.x = q.x; c.z = q.z; go(7.6, 7); if (id) want(k, id); else out[k] = ids().length ? `unwanted [${ids()}]` : 'ok'; }
  put('D1D2', 25, 2.5, 8); rider('D1D2', 36, 'scooter', 3); go(8, 4); want('ran into an e-scooter', 'riderHit');
  put('D1D2', 25, 1.7, 5); rider('D1D2', 34, 'bike', 5); go(5, 6); out['followed a cyclist'] = ids().length ? `unwanted [${ids()}]` : 'ok';
  // a child or a door: 1.1 s to react is always enough, and doing nothing is not
  for (const type of ['Kid', 'Door']) for (const [k, v, id, wet] of [['30 dry', 8.3, 'B1B2', 1], ['30 snow', 7, 'B1B2', 0.45], ['50 dry', 13.3, 'A1B1', 1]]) for (const brake of [true, false]) {
    if (type === 'Door' && id === 'A1B1') continue; let hit = 0, n = 0, clear = 0; for (let j = 0; j < 4; j++) { put(id, id === 'A1B1' ? 22 : 24, id === 'A1B1' ? 5 : T.laneLat(E(id), 0), v); W.traffic.grip = wet; let tries = 0; while (!H['start' + type](c) && tries++ < 90) { go(v, 0.03); } if (!H.now) continue; n++; const N = H.now; if (brake) { go(v, 14, (t) => t > 1.1 && t < 12 && !(type === 'Door' && t > 6)); if (c.speed < 1 || N.past) clear++; } else go(v, 5); if (ids().some((q) => /Hit|crash/.test(q))) hit++; }
    out[`${type} ${k} ${brake ? 'braking' : 'ignoring it'}`] = `${n} tried, ${hit} hit`;
  }
  return out;
};
window.hazardTour = async (id, secs = 20, risk = '2') => { // a robot-free soak: the car is carried along its lane while everything happens round it
  await window.openPlace(id); const TR = W.traffic, H = TR.hz; TR.risk = +risk; TR.count = 15; TR.reset(c); const o = { kid: 0, door: 0, rider: 0, frames: 0, ahead: 0, nan: 0, stuckRiders: 0, kidOnCar: 0 }, t0 = performance.now(), v = 8; let last = null; const me = { id: 98, path: null, v, s: 0, a: 0, stuck: 0, waited: 0, psi: c.psi, next: null }; TR.spawn(me); me.top = 8;
  while (performance.now() - t0 < secs * 1000) { TR.time += 1 / 60; const P = TR.player; TR.walk(1 / 60); for (const q of TR.cars) TR.drive(q, 1 / 60); const all = TR.bodies; TR.bodies = () => all.call(TR).filter((b) => b !== P); TR.drive(me, 1 / 60); delete TR.bodies; if (me.stuck > 20) TR.spawn(me); Object.assign(c, { x: me.x, z: me.z, psi: me.psi, vx: me.v, v: me.v }); P.w = W.town.where(c.x, c.z, c.psi, P.w?.edge); H.update(1 / 60); if (H.now && H.now !== last) { last = H.now; o[last.type]++; } o.rider += H.log.splice(0).filter((q) => q.type === 'rider').length; o.frames++; if (H.ahead(P.w)) o.ahead++; for (const r of H.riders) { if (!Number.isFinite(r.x)) o.nan++; if (r.stuck > 25) o.stuckRiders++; } if (H.now?.kid) { const [f, r] = H.local(c, H.now.kid.x, H.now.kid.z); if (Math.abs(f) < 2 && Math.abs(r) < 0.9) o.kidOnCar++; } }
  return { ...o, minutes: +(o.frames / 3600).toFixed(1) };
};
