// After a crash: the nearest empty space at the kerb, with room in front, from which you can pull out safely.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function refuge(town, crash, from) { // from: the last good place in a lane; null when no space is near, or on the motorway
  if (town.next) return null; if (!town.real) { let best = null, d = Infinity; for (const b of town.bays) { const k = Math.hypot(b.x - from.x, b.z - from.z) + (Math.cos(b.psi - from.psi) < 0.5 ? 25 : 0); if (k < d) { d = k; best = b; } } return best; }
  const here = town.where(from.x, from.z, from.psi).edge, far = 260, l = town.edges.filter((e) => e.ok && !e.rural && !e.ring && (e.park[0] || e.park[1]) && e.len > 34).map((e) => { const x = Math.max(e.x0, Math.min(e.x1, from.x)), z = Math.max(e.z0, Math.min(e.z1, from.z)); return [Math.hypot(x - from.x, z - from.z), e]; }).filter(([d]) => d < far).sort((a, b) => a[0] - b[0]);
  let best = null, score = far;
  for (const [near, e] of l) {
    if (near - 40 > score) break;
    for (const sense of e.oneway ? [1] : [1, -1]) {
      if (!e.park[sense > 0 ? 0 : 1]) continue; const lat = (sense > 0 ? e.wr : e.wl) - 1.09, a = sense > 0 ? 0 : 1;
      for (let s = e.trim[a] + 7; s < e.len - e.trim[1 - a] - 16; s += 1.9) {
        const p = town.point(e, sense, s, lat), k = Math.hypot(p.x - from.x, p.z - from.z) + (e === here && Math.cos(p.psi - from.psi) > 0 ? -40 : Math.cos(p.psi - from.psi) < 0 ? 25 : 0); if (k >= score) continue;
        const q = town.point(e, sense, s + 9, lat); if (Math.abs(wrap(q.psi - p.psi)) > 0.12 || !free(town, crash, e, p, s, sense)) continue; best = { ...p, edge: e, sense, s }; score = k;
      }
    }
  }
  return best;
}
function free(town, crash, e, p, s, sense) {
  const sn = Math.sin(p.psi), cs = Math.cos(p.psi), u = sense > 0 ? s : e.len - s;
  if (e.zebras.some((z) => Math.abs(z.s - u) < 9)) return false;
  for (const q of town.parked) { const dx = q.x - p.x, dz = q.z - p.z, f = dx * sn + dz * cs; if (f > -5.1 && f < 10.4 && Math.abs(dx * cs - dz * sn) < 2) return false; } // a whole empty space in front
  for (const f of [-2.1, 0, 2.1, 5, 8]) if (!town.isRoad(p.x + sn * f, p.z + cs * f) || f < 3 && !town.clear(p.x + sn * f, p.z + cs * f, 1.9)) return false;
  return !crash.around(p.x, p.z).some((o) => { const dx = o.x - p.x, dz = o.z - p.z, r = Math.hypot(o.hl, o.hw); if (r > 2) return false; const f = dx * sn + dz * cs; return f > -2.6 - r && f < 8 + r && Math.abs(dx * cs - dz * sn) < 1.05 + r; }) && [-2, 0, 2, 5].every((f) => crash.room(p.x + sn * f, p.z + cs * f) > 1.05);
}
