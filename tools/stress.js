// The long runs: every satnav route there is, drives along random ones, clumsy yard drivers and long sessions.
//   await import('/tools/stress.js'); await routes('valencia'); await follow('valencia', 40); clumsy(1, 40); await longRun('valencia', 50)
await import('/tools/check-camera.js');
const W = window.wheeldrive, c = W.car, S = W.input.settings, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), nap = () => new Promise((r) => setTimeout(r)), tally = (o, k, where) => { const q = (o[k] ??= { n: 0, at: [] }); q.n++; if (q.at.length < 6) q.at.push(where); };
const starts = () => { const T = W.town, l = []; for (const e of T.edges) for (const s of [1, -1]) if (!(e.oneway && s !== e.oneway) && e.ok !== false) l.push([e, s]); return l; };
// Every street, both ways where that is legal, to every destination. part of parts, so that it can be split up.
window.routes = async (id, { part = 0, parts = 1, secs = 55 } = {}) => {
  await openPlace(id); const T = W.town, G = W.gps, t0 = performance.now(), bad = {}, all = starts().filter((_, i) => i % parts === part), ids = Object.keys(G.places); let n = 0, steps = 0, longest = 0, done = 0; G.onSay = () => {};
  for (const [e, s] of all) {
    if (performance.now() - t0 > secs * 1000) break; done++;
    for (const d of ids) {
      G.go(d, null); if (!G.dest) { tally(bad, 'no such place', d); continue; } n++; const from = Math.min(15, e.len / 2), r = G.plan({ edge: e, sense: s, s: from, rem: e.len - from }), me = `${G.street(e)} ${e.i ?? e.id}/${s} > ${d}`;
      if (!r) { tally(bad, 'no route', me); continue; } if (!Number.isFinite(r.cost) || r.cost < 0) tally(bad, 'bad length', me); longest = Math.max(longest, r.cost); let at = T.dest(e, s), was = e, seen = new Set();
      for (const q of r.steps) { steps++; if (q.edge.oneway && q.sense !== q.edge.oneway) tally(bad, 'against a one-way street', me); if (q.node !== at) tally(bad, 'jumps', me); at = T.dest(q.edge, q.sense); const k = `${q.edge.i ?? q.edge.id}/${q.sense}`; if (seen.has(k)) tally(bad, 'goes in a circle', me); seen.add(k); if (T.real && q.edge === was && q.node.ends.length > 1) tally(bad, 'U-turn at a junction', me); was = q.edge; }
      if (r.steps.length ? r.steps.at(-1).edge !== G.dest.edge : e !== G.dest.edge) tally(bad, 'ends elsewhere', me);
    }
    if (done % 20 === 0) await nap();
  }
  G.go('none'); return { id, routes: n, steps, streets: `${done} of ${all.length}`, longest: Math.round(longest), bad };
};
// Slides along random routes in small steps and listens: is every turn announced, once, in time and to the right side?
window.follow = async (id, secs = 50, seed = 1) => {
  await openPlace(id); const T = W.town, G = W.gps, t0 = performance.now(), bad = {}, all = starts(), ids = Object.keys(G.places); let r0 = seed * 7919, n = 0, turns = 0, m = 0; const rnd = () => (r0 = r0 * 16807 % 2147483647) / 2147483647, pick = (l) => l[Math.floor(rnd() * l.length)];
  while (performance.now() - t0 < secs * 1000) {
    let [e, s] = pick(all); if (e.len < 25) continue; const d = pick(ids), said = []; let heard = false, arrived = false; G.onSay = (es, en) => { said.push(en); if (/arrived/.test(en)) arrived = true; }; G.go(d, null); const plan = G.plan({ edge: e, sense: s, s: 12, rem: e.len - 12 }); if (!plan) continue; n++;
    const legs = [{ edge: e, sense: s }, ...plan.steps], me = `${G.street(e)} ${e.i ?? e.id}/${s} > ${d}`; let last = null;
    for (let i = 0; i < legs.length && i < 120 && !arrived; i++) {
      const L = legs[i], next = legs[i + 1], end = i === legs.length - 1 ? (L.sense > 0 ? G.dest.s : L.edge.len - G.dest.s) : L.edge.len; let told = '';
      for (let q = i ? 1 : 12; q < end && !arrived; q += 4) { const p = T.point(L.edge, L.sense, q, 0), k = said.length; m += 4; G.update(0.3, { ...p, speed: 12 }, { edge: L.edge, sense: L.sense, s: q, rem: L.edge.len - q, lat: 0 }); if (said.length > k) told += said.slice(k).join(' | '); const x = G.next; if (G.pause > 0) break; if (!x) { tally(bad, 'blank', me); continue; } if (/undefined|NaN|null/.test(x.en + x.es)) tally(bad, 'broken words', `${me}: ${x.en}`); if (x.icon === 'back' && Math.abs(next?.rel ?? 0) < 2.7) tally(bad, 'says turn round', `${me}: ${x.en}`); last = x; }
      const same = G.route?.steps[0]; if (next && !arrived && same && G.planned?.edge === L.edge && (!G.at || G.at.startsWith(`${L.edge.i},`)) && same.edge !== next.edge) { tally(bad, 'changes its mind', `${me} at ${G.street(next.edge)}`); break; }
      if (next && T.real && !next.edge.ring && !L.edge.ring && Math.abs(next.rel) > 0.6 && last?.step?.edge === next.edge) { turns++; const l = next.rel > 0, t = last.en; if (Math.abs(next.rel) < 2.7 && !(l ? /left/i : /right/i).test(t.split(':')[0])) tally(bad, 'wrong side', `${me}: ${t} (${next.rel.toFixed(2)})`); }
    }
    if (!arrived && !/^to_|^round$|end|^x\d/.test(d) && legs.length < 120) tally(bad, 'no arrival', me);
    if (n % 5 === 0) await nap();
  }
  G.onSay = () => {}; G.go('none'); return { id, drives: n, km: Math.round(m / 1000), turns, bad };
};
// Somebody who presses and steers at random in the yard, and somebody who nearly follows the plan.
window.clumsy = async (seed = 1, secs = 50) => {
  await import('/tools/check-yard.js'); const Y = await import('/js/yard.js'), bad = {}, t0 = performance.now(), stars = {}; let r0 = seed * 7919, n = 0; const rnd = () => (r0 = r0 * 16807 % 2147483647) / 2147483647;
  while (performance.now() - t0 < secs * 1000) {
    const d = Y.DRILLS[Math.floor(rnd() * Y.DRILLS.length)], off = (rnd() - 0.5) * 1.6; let r; try { r = drive(d.id, { off }); } catch (e) { tally(bad, e.message, `${d.id} ${off.toFixed(2)}`); continue; } n++; (stars[d.id] ??= []).push(r.stars || (r.lost ? 'L' : 0));
    for (const t of r.said) if (/undefined|NaN|null/.test(t)) tally(bad, 'broken words', t); for (let i = 1; i < r.said.length; i++) if (r.said.length > 24) { tally(bad, 'talks too much', `${d.id} ${off.toFixed(2)} ${r.said.length}`); break; }
    if (!r.at.every(Number.isFinite)) tally(bad, 'not a number', d.id); for (let i = 0; i < 200 && W.mode === 'drive' && (r.stars || r.lost); i++) sim.tick(); if (r.stars && W.mode !== 'brief') tally(bad, 'no result page', d.id); await nap();
  }
  return { seed, tries: n, stars: Object.fromEntries(Object.entries(stars).map(([k, v]) => [k, v.join('')])), bad };
};
// Hours of traffic in one go: does anything pile up, in memory or in the lists?
window.longRun = async (id, secs = 50) => {
  await openPlace(id); const TR = W.traffic, T = W.town, t0 = performance.now(), size = () => ({ scene: W.world.scene.children.length, geo: W.world.renderer.info.memory.geometries, tex: W.world.renderer.info.memory.textures, movers: TR.movers.length, peds: TR.peds.length, parked: T.parked?.length, heap: Math.round(performance.memory.usedJSHeapSize / 1e6), dom: document.querySelectorAll('*').length }), out = [size()]; TR.count = 15; TR.risk = 1; TR.reset(c); let f = 0, slow = 0, k = 0;
  while (performance.now() - t0 < secs * 1000) { const a = performance.now(); TR.update(1 / 60); const ms = performance.now() - a; if (ms > 16) slow++; if (++f % 3600 === 0) { const e = T.edges[Math.floor(Math.random() * T.edges.length)], p = T.point(e, 1, e.len / 2, 0); Object.assign(c, p); TR.reset(c); } if (f % 240 === 0) { W.world.render(); await nap(); } if (f % 20000 === 0 && ++k) out.push(size()); }
  out.push(size()); return { id, minutes: +(f / 3600).toFixed(1), slowSteps: slow, first: out[0], last: out.at(-1) };
};
// Does anyone drive over the line on red, and does anyone stay locked against another? The player stands at x, z (or at random streets).
window.corner = async (id, secs = 40, x = null, z = 0) => {
  await openPlace(id); const { overlap } = await import('/js/crash.js'), T = W.town, TR = W.traffic, C = W.car, dt = 1 / 60, t0 = performance.now(), was = new Map(), lock = new Map(), o = { id, minutes: 0, crossed: 0, red: 0, over: 0, locks: 0, redAt: [], list: [] }; let f = 0; TR.risk = 1; TR.count = 20;
  const put = () => { let p; if (x === null) { const e = T.edges[Math.floor(Math.random() * T.edges.length)]; p = T.point(e, 1, e.len / 2, 0); } else p = { x: x + 14, z: z + 14, psi: 0 }; Object.assign(C, { x: p.x, z: p.z, psi: p.psi, vx: 0, vy: 0 }); TR.reset(C); was.clear(); lock.clear(); }; put();
  while (performance.now() - t0 < secs * 1000) {
    if (++f % 5400 === 0) put(); TR.update(dt);
    for (const c of TR.cars) { const e = c.path.edge, q = was.get(c); if (e) for (const l of e.stops[c.path.sense]) if (l.kind === 3) { const at = c.path.s0 + c.s; { const n = at + (c.hl || 2.1) - l.s; if (q && q.p === c.path && q.at + (c.hl || 2.1) < l.s && n >= 0) c.nosed = T.light(l, TR.time); if (c.v < 0.05 && n > 0 && n < 2 && T.light(l, TR.time) === 'r') o.over = Math.max(o.over, +n.toFixed(2)); } if (q && q.p === c.path && q.at < l.s && at >= l.s) { o.crossed++; if (c.nosed === 'r') { o.red++; if (o.redAt.length < 5) o.redAt.push([e.i, +c.v.toFixed(1), c.bus ? 'bus' : 'car', +(l.s - e.len).toFixed(1)]); } } was.set(c, { p: c.path, at }); } }
    if (f % 30) continue; const L = TR.cars; L.forEach((a, i) => L.slice(i + 1).forEach((b) => { const k = `${a.id}|${b.id}`; if (Math.hypot(a.x - b.x, a.z - b.z) < 11 && overlap(TR.body(a), TR.body(b))) { const n = (lock.get(k) || 0) + 0.5; lock.set(k, n); if (n === 10) { o.locks++; const s = (c) => ({ id: c.id, t: !!c.path.turn, at: [+c.x.toFixed(1), +c.z.toFixed(1)], psi: +c.psi.toFixed(2), s: +c.s.toFixed(1), len: +c.path.len.toFixed(1), v: +c.v.toFixed(2), stuck: Math.round(c.stuck), by: c.blockedBy?.id ?? null, eased: c.eased?.id ?? null, side: +(c.side || 0).toFixed(2), n: [+(c.nx || 0).toFixed(2), +(c.nz || 0).toFixed(2)] }); if (o.list.length < 3) o.list.push([s(a), s(b), L.filter((c) => c !== a && c !== b && Math.hypot(c.x - a.x, c.z - a.z) < 14).map(s)]); } } else lock.delete(k); }));
  }
  o.minutes = +(f / 3600).toFixed(1); return JSON.stringify(o);
};
