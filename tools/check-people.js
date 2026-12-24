// Every pedestrian must be visible and keep the same figure, clothes and all, from arriving to leaving; likewise traffic cars.
// await import('/tools/check-people.js'); checkPeople(30)
await import('/tools/simulate.js'); const W = window.wheeldrive;
window.checkPeople = (secs = 30) => {
  const S = W.input.settings; Object.assign(S, { city: 'town', traffic: '15', gearbox: 'auto' }); W.startFree(); sim.rest(); sim.tick(5);
  const look = (g) => { let s = ''; g.traverse((o) => { if (o.material?.color) s += o.material.color.getHexString() + o.geometry.id; }); return s; }, V = W.town && W.realms.town.view, was = new Map(), cars = new Map(), bad = [], t0 = performance.now(); let most = 0, fr = 0, foot = 0;
  while (performance.now() - t0 < secs * 1000) {
    for (let k = 0; k < 30; k++) { fr++; for (const z of W.town.zebras) if (Math.random() < 0.004 && z.peds.length < 3) W.traffic.addPed(z, Math.random() < 0.5 ? 1 : -1); sim.tick(1); const ps = W.traffic.peds; most = Math.max(most, ps.length); for (const p of ps) { const f = V.crowd.of.get(p); if (!f || !f.g.visible) { bad.push('invisible'); continue; } if (was.has(p) && was.get(p).f !== f) bad.push('changed figure'); if (!was.has(p)) was.set(p, { f, look: look(f.g) }); } }
    for (const [p, w] of was) if (V.crowd.of.get(p) === w.f && look(w.f.g) !== w.look) bad.push('changed clothes'); V.cars.forEach((g, i) => { if (!g) return; const l = g.userData.style; if (cars.has(i) && cars.get(i) !== l) bad.push('car changed'); cars.set(i, l); });
  }
  return { frames: fr, people: was.size, most, figures: V.crowd.all.length, shown: V.crowd.all.filter((f) => f.g.visible).length, now: W.traffic.peds.length, kinds: [...cars.values()].reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {}), bad: [...new Set(bad)] };
};
// Nobody may appear, vanish or jump where the player can see it, or stroll in the road. The car is moved along the streets.
// await openPlace('valencia'); checkWalkers(3)   (simulated minutes)
window.checkWalkers = (mins = 3, kmh = 25) => {
  const TR = W.traffic, T = W.town, c = W.car, K = TR.people, bad = {}, n = (k, p) => { (bad[k] ??= []).push(p ? [Math.round(p.x), Math.round(p.z), +(p.u || 0).toFixed(1), (p.e || p.zebra?.edge)?.id] : 0); }, seen = new Map(), walked = new Map(); let sum = 0, most = 0, crossed = 0, ticks = 0, road = 0, ms = 0, corners = 0; const at0 = new Map();
  let e = c.w?.edge || T.edges.find((q) => !q.rural), s = 1, d = 10; const dt = 1 / 30, take = K.take.bind(K); K.take = (p, x) => { if (x) crossed++; take(p, x); };
  while (ticks < mins * 60 / dt) {
    ticks++; d += kmh / 3.6 * dt; if (d > e.len) { d = 0; const node = T.dest(e, s), o = K.ends(node).filter(([q, k]) => !q.rural && !(q.oneway && k < 0) && q !== e); if (o.length) [e, s] = o[Math.floor(Math.random() * o.length)]; else s = -s; }
    const at = T.point(e, s, d, T.laneLat(e, 0)); Object.assign(c, { x: at.x, z: at.z, psi: at.psi, vx: kmh / 3.6, vy: 0, r: 0 }); c.v = kmh / 3.6; const t0 = performance.now(); TR.update(dt); ms += performance.now() - t0;
    const near = (p) => { const q = Math.hypot(p.x - c.x, p.z - c.z); return q < 48 || q < 90 && (p.x - c.x) * Math.sin(c.psi) + (p.z - c.z) * Math.cos(c.psi) > 0; }, now = new Set(TR.peds.filter((p) => !p.run));
    for (const p of now) { if (p.e && at0.get(p) && at0.get(p) !== p.e) corners++; at0.set(p, p.e); const w = seen.get(p); if (!w) { if (near(p) && ticks > 1) n('appeared', p); } else { const j = Math.hypot(p.x - w[0], p.z - w[1]); if (j > 0.35 && near(p)) n('jumped', p); walked.set(p, (walked.get(p) || 0) + j); } if (!p.on && !p.wait && !p.done && T.isRoad(p.x, p.z, -0.1)) { road++; if (!p.told) { p.told = true; n('in the road', p); } } }
    for (const [p] of seen) if (!now.has(p)) { if (near(p)) n('vanished', p); seen.delete(p); } for (const p of now) seen.set(p, [p.x, p.z]); sum += now.size; most = Math.max(most, now.size);
  }
  K.take = take; return { place: T.name || 'town', minutes: mins, average: +(sum / ticks).toFixed(1), most, crossed, corners, people: walked.size, roadShare: +(road / Math.max(1, sum)).toFixed(4), msPerTick: +(ms / ticks).toFixed(2), bad: Object.fromEntries(Object.entries(bad).map(([k, l]) => [k, [l.length, ...l.slice(0, 6)]])) };
};
