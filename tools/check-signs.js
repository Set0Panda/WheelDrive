// Do signs, posts, lamps, lights and trees stand clear of each other?  await import('/tools/check-signs.js'); await signs('valencia')
await import('/tools/check-towns.js'); const W = wheeldrive;
window.signs = async (id) => {
  if (id !== 'town') await openPlace(id); else { document.getElementById('fCity').value = 'town'; await openPlace('town'); }
  const V = W.world.town, all = Object.entries(V.signs).flatMap(([k, l]) => l.map(([x, y, z, a, w]) => ({ k, x, y, z, a, w }))), G = new Map(), key = (x, z) => Math.floor(x / 4) * 8192 + Math.floor(z / 4), put = (o) => { const k = key(o.x, o.z); if (!G.has(k)) G.set(k, []); G.get(k).push(o); };
  const near = (x, z) => [-4, 0, 4].flatMap((i) => [-4, 0, 4].flatMap((j) => G.get(key(x + i, z + j)) || [])); all.forEach(put); const o = { id, signs: all.length, poles: V.poles.length, crossing: 0, crowded: 0, poked: 0, blocked: 0, at: [] };
  for (const s of all) { const nx = Math.sin(s.a), nz = Math.cos(s.a), tx = nz, tz = -nx;
    for (const q of near(s.x, s.z)) if (q !== s && Math.abs(q.y - s.y) < (q.w + s.w) / 2 - 0.02) { const dx = q.x - s.x, dz = q.z - s.z, d = Math.hypot(dx, dz), f = Math.abs(Math.sin(q.a - s.a)), off = Math.abs(dx * nx + dz * nz), side = Math.abs(dx * tx + dz * tz); if (off < (q.w / 2) * f + 0.03 && side < s.w / 2 + (q.w / 2) * Math.abs(Math.cos(q.a - s.a))) { o.crossing++; o.at.push([s.k, q.k, s.x | 0, s.z | 0]); } else if (d < 3.5 && Math.cos(q.a - s.a) > 0.9) o.crowded++; }
    for (const [x, z, h] of V.poles) { const dx = x - s.x, dz = z - s.z; if (Math.abs(dx) < 1 && Math.abs(dz) < 1 && h > s.y - s.w / 2 && Math.abs(dx * nx + dz * nz) < 0.035 && Math.abs(dx * tx + dz * tz) < s.w / 2) { o.poked++; } }
    for (const [x, z] of [...V.posts, ...(W.town.trees || V.crowns)]) if (Math.abs(x - s.x) < 2 && Math.hypot(x - s.x, z - s.z) < s.w / 2 + 0.1) { o.blocked++; o.at.push(['post', s.k, s.x | 0, s.z | 0]); } }
  o.at = o.at.slice(0, 10); return JSON.stringify(o);
};
// The full review: where does every sign, traffic light, lamp post and tree stand?  await review('castellon')
// road: on the asphalt. lane: a car would touch it. island: asphalt nearly all round it. wrong: beside another street than its own.
// far: well away from its street. house: inside a building. turned: it does not face the traffic it is for.
window.review = async (id) => {
  document.getElementById('fCity').value = id; await openPlace(id); const V = W.world.town, T = W.town, real = !!T.real, turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), o = { id, signs: 0, lights: 0, posts: 0, trees: 0, bad: {}, at: {} };
  const flag = (w, k, x, z) => { const n = `${w} ${k}`; o.bad[n] = (o.bad[n] || 0) + 1; (o.at[n] ??= []).length < 4 && o.at[n].push([Math.round(x), Math.round(z)]); };
  const road = (x, z) => T.isRoad(x, z), inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const houses = real ? T.houses.map((h) => ({ p: h.p, x0: Math.min(...h.p.map((q) => q[0])), x1: Math.max(...h.p.map((q) => q[0])), z0: Math.min(...h.p.map((q) => q[1])), z1: Math.max(...h.p.map((q) => q[1])) })) : T.buildings.map((b) => ({ ...b, p: [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]] })), H = new Map();
  houses.forEach((h) => { for (let i = Math.floor(h.x0 / 40); i <= h.x1 / 40; i++) for (let j = Math.floor(h.z0 / 40); j <= h.z1 / 40; j++) { const k = i * 8192 + j; H.has(k) ? H.get(k).push(h) : H.set(k, [h]); } });
  const E = new Map(), edges = [...(real ? T.edges : T.edges.map((e) => ({ e, pts: [0, e.len].map((s) => { const p = T.point(e, 1, s, 0); return [p.x, p.z]; }), hw: e.hw })))]; for (const e of edges) { const xs = e.pts.map((p) => p[0]), zs = e.pts.map((p) => p[1]); for (let i = Math.floor((Math.min(...xs) - 20) / 40); i <= (Math.max(...xs) + 20) / 40; i++) for (let j = Math.floor((Math.min(...zs) - 20) / 40); j <= (Math.max(...zs) + 20) / 40; j++) { const k = i * 8192 + j; E.has(k) ? E.get(k).push(e) : E.set(k, [e]); } }
  const gap = (e, x, z) => { let d = 1e9, h = 0; for (let i = 1; i < e.pts.length; i++) { const p = e.pts[i - 1], q = e.pts[i], dx = q[0] - p[0], dz = q[1] - p[1], f = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1))), g = Math.hypot(p[0] + dx * f - x, p[1] + dz * f - z); if (g < d) { d = g; h = Math.atan2(dx, dz); } } return [d - e.hw, h]; };
  const stand = (k, x, z) => { if (real ? T.isRoad(x, z, k === 'light' ? 0 : 0.15) : road(x, z)) flag('road', k, x, z); else if (T.clear && !T.clear(x, z, 1.15)) flag('lane', k, x, z); let n = 0; for (let i = 0; i < 16; i++) if (road(x + Math.sin(i * Math.PI / 8) * 2.5, z + Math.cos(i * Math.PI / 8) * 2.5)) n++; if (n >= 12) flag('island', k, x, z); if ((H.get(Math.floor(x / 40) * 8192 + Math.floor(z / 40)) || []).some((h) => inside(h.p, x, z))) flag('house', k, x, z); };
  for (const [k, l] of Object.entries(V.signs)) for (const [x, , z, a, , e, sense] of l) { o.signs++; stand(k, x, z); if (!e) continue; const own = edges.find((q) => q === e || q.e === e), [d, h] = gap(own, x, z); if (d > 4) flag('far', k, x, z); if (turn(a, sense > 0 ? h + Math.PI : h) > 0.7) flag('turned', k, x, z);
    for (const q of E.get(Math.floor(x / 40) * 8192 + Math.floor(z / 40)) || []) { if (q === own) continue; const [g, r] = gap(q, x, z), par = turn(r, h) < 0.7 || turn(r, h + Math.PI) < 0.7; if (g < d - 0.5 && par && ![q.a, q.b].some((n) => n && (n === own.a || n === own.b) && n.ends.length < 3)) { const same = turn(r, h) < 0.7 ? 1 : -1; if (q.oneway ? (q.oneway * same === sense) !== (k !== 'noentry') : k === 'noentry') flag('wrong', k, x, z); break; } } }
  for (const q of V.heads || []) { o.lights++; stand('light', q.x, q.z); } for (const [x, z] of V.posts || []) { o.posts++; stand('lamp', x, z); } for (const [x, z] of T.trees || V.crowns || []) { o.trees++; stand('tree', x, z); }
  o.left = V.left; return JSON.stringify(o);
};
// Every sign along the motorway, piece by piece, both ways.  await roadSigns()
window.roadSigns = async () => {
  document.getElementById('fCity').value = 'apv'; await openPlace('apv'); const V = W.world.town, T = W.town, o = { signs: 0, boards: 0, limits: 0, road: 0, near: 0, at: [] }, seen = new Set();
  for (const e of T.edges) for (let k = 0; k * 200 < e.len - 210; k++) { const s = k * 200; V.stood = []; const g = { add() {} }; V.signsFor(e, s, s + 200, g, [], { box() {} }, (u, lat) => { const p = T.point(e, 1, u, lat); return [p.x, p.z]; }); for (const [x, z, t] of V.stood) { o.signs++; o[t === 'board' ? 'boards' : 'limits']++; if (T.isRoad(x, z)) { o.road++; o.at.length < 8 && o.at.push([t, e.i, s]); } else if (T.isRoad(x, z, 0.6)) o.near++; } }
  return JSON.stringify(o);
};
