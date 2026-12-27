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
// The crossings themselves: from kerb to kerb, does each one start and end on a pavement?   await openPlace('valencia'); crossings()
window.crossings = () => {
  const T = W.town, out = { place: T.name, zebras: T.zebras.length, ends: {} }, at = [], n = (k, z) => { out.ends[k] = (out.ends[k] || 0) + 1; if (at.length < 12) at.push([k, Math.round(z.x), Math.round(z.z)]); };
  for (const z of T.zebras) for (const s of [1, -1]) { const e = z.edge, c = Math.cos(z.psi), k = Math.sin(z.psi), half = s > 0 ? e.wr : e.wl, x = z.x - c * s * (half + 0.95), y = z.z + k * s * (half + 0.95); n(T.isRoad(x, y) ? 'on the asphalt' : T.isle?.(x, y) ? 'on an island' : T.inHouse?.(x, y) ? 'in a house' : 'pavement', z); }
  if (T.zebras[0]?.land) { const c = out.chains = { open: 0, closed: 0, viaIsland: 0 }; for (const z of T.zebras) { c[z.open ? "open" : "closed"]++; if (z.open && (z.land[1].isle || z.land[-1].isle)) c.viaIsland++; } } const why = out.why = {}; for (const z of T.zebras) if (z.open === false) { const l = [z.land[1], z.land[-1]], k = l.some((q) => q.none && q.x === undefined) ? 'no kerb' : l.some((q) => q.none) ? 'house' : l.some((q) => q.isle && !q.next) ? 'island, nothing beyond' : 'further on'; why[k] = (why[k] || 0) + 1; if ((why.at ??= []).length < 8) why.at.push([k, Math.round(z.x), Math.round(z.z), +(l.map((q) => q.wide || 0)[0]).toFixed(1), +(l[1].wide || 0).toFixed(1)]); } return { ...out, at: at.filter((q) => q[0] !== 'pavement') };
};
// Where everybody is, second by second, while the player drives about.   await openPlace('valencia'); census(3)
window.census = (mins = 3, kmh = 25) => {
  const TR = W.traffic, T = W.town, c = W.car, K = TR.people, sum = {}, at = {}, dt = 1 / 30; let e = c.w?.edge || T.edges.find((q) => !q.rural), s = 1, d = 10, all = 0, spells = new Map(), long = 0, slow = null;
  for (let t = 0; t < mins * 1800; t++) {
    d += kmh / 3.6 * dt; if (d > e.len) { d = 0; const node = T.dest(e, s), o = K.ends(node).filter(([q, k]) => !q.rural && !(q.oneway && k < 0) && q !== e); if (o.length) [e, s] = o[Math.floor(Math.random() * o.length)]; else s = -s; }
    const p0 = T.point(e, s, d, T.laneLat(e, 0)); Object.assign(c, { x: p0.x, z: p0.z, psi: p0.psi, vx: kmh / 3.6, vy: 0, r: 0 }); c.v = kmh / 3.6; TR.update(dt); if (t % 6) continue;
    for (const p of TR.peds) { if (p.run || p.fall) continue; all++; const road = T.isRoad(p.x, p.z), z = T.zebras.find((q) => { const h = q.psi ?? (q.edge.axis ? 0 : Math.PI / 2); return Math.hypot(q.x - p.x, q.z - p.z) < 16 && Math.abs((p.x - q.x) * Math.sin(h) + (p.z - q.z) * Math.cos(h)) < 2.6; });
      const k = !road ? (T.isle?.(p.x, p.z) ? (p.hopTo || p.wait || p.aim || p.on || p.lead?.hopTo || p.lead?.wait ? 'island, crossing' : 'island, strolling') : T.inHouse?.(p.x, p.z) ? 'in a house' : 'pavement') : p.on ? (z ? 'on a crossing' : 'road, crossing nowhere') : p.wait ? 'road, waiting' : 'road, strolling';
      sum[k] = (sum[k] || 0) + 1; if (/^road|strolling|house/.test(k)) { const l = at[k] ??= []; if (l.length < 6 && !p['said' + k]) { p['said' + k] = 1; l.push([Math.round(p.x), Math.round(p.z), ['kid','on','wait','done','walk','tired','rest','deep','aim','hopTo'].filter((n) => p[n]).map((n) => typeof p[n] === 'number' ? n + p[n].toFixed(1) : n).join(' '), p.lead ? (p.lead.zebra ? 'lead over' : 'lead walking') : '']); } }
      if (road) { const n = (spells.get(p) || 0) + 0.2; spells.set(p, n); if (n > long) { long = n; slow = { x: Math.round(p.x), z: Math.round(p.z), kid: !!p.kid, on: p.on, wait: p.wait, q: +p.q?.toFixed(1), speed: +p.speed.toFixed(2), zebra: !!(p.zebra || p.lead?.zebra), v: +(p.lead?.speed || 0).toFixed(2) }; } } else spells.delete(p); }
  }
  return { place: T.name || 'town', people: +(all / (mins * 300)).toFixed(1), share: Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, +(v / all * 100).toFixed(2)])), longestOnRoad: +long.toFixed(1), slow, at };
};
// Somebody put down on a traffic island must reach a pavement by the crossings.   await openPlace('valencia'); fromIsland()
window.fromIsland = (n = 6) => {
  const T = W.town, TR = W.traffic, K = TR.people, out = []; let tried = 0;
  for (const z of T.zebras) for (const s of [1, -1]) { if (!z.open || !z.land[s].isle || z.s < 25 || tried >= n) continue; /* the car must not stand on the crossing */ tried++; const c = W.car, q = T.point(z.edge, 1, Math.max(5, z.s - 50), T.laneLat(z.edge, 0)); Object.assign(c, { x: q.x, z: q.z, psi: q.psi, vx: 0, vy: 0, r: 0 }); TR.cars = []; TR.reset(c); TR.cars = []; TR.risk = 0; K.list = [];
    const p = K.make(z.edge, z.s, s, { kid: false }); delete p.child; Object.assign(p, { x: z.land[s].x, z: z.land[s].z, psi: 0 }); K.list.push(p); let t = 0; for (; t < 150 * 30; t++) { TR.cars = []; TR.update(1 / 30); if (!p.zebra && !p.hopTo && !T.isRoad(p.x, p.z) && !T.isle(p.x, p.z)) break; } out.push(t < 4500 ? Math.round(t / 30) : `stuck at ${Math.round(p.x)},${Math.round(p.z)} ${JSON.stringify({ wait: p.wait, on: p.on, hop: !!p.hopTo, t: +p.t.toFixed(0), q: +p.q.toFixed(1), z: p.zebra && { sig: !!p.zebra.signal, lit: p.zebra.lit, peds: p.zebra.peds.length }, land: (p.zebra || z).land, isle: T.isle(p.x, p.z), road: T.isRoad(p.x, p.z), inList: K.list.includes(p), from: [Math.round(z.x), Math.round(z.z), s] }, (k, v) => k === "next" ? !!v : typeof v === "number" ? +v.toFixed(1) : v)}`); }
  return { place: T.name, seconds: out };
};
