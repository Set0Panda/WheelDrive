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
