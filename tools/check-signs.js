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
