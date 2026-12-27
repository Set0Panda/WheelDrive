// Every painted stop line and lane line of a real town: does it lie where a driver expects it?
//   load it on a page with the game, then  await lines('valencia')
import('/tools/check-trip.js');
window.lines = async (id, most = 12) => {
  const W = wheeldrive; if (!W.realms[id]) { W.input.settings.city = id; await W.startFree(true); for (let i = 0; i < 200 && !W.realms[id]; i++) await new Promise((r) => setTimeout(r, 100)); }
  const T = W.realms[id].town, out = {}, say = (k, o) => { (out[k] ??= { n: 0, at: [] }).n++; if (out[k].at.length < most) out[k].at.push(o); }; let all = 0;
  const on = (e, x, z, more = 0) => { const p = e.pts; let D = 1e9, L = 0; for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], ex = b[0] - a[0], ez = b[1] - a[1], l = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / l)), d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); if (d < D) { D = d; L = Math.atan2(ex, ez); } } return D < e.half + more ? L : null; };
  for (const e of T.edges) for (const s of [1, -1]) for (const q of e.stops[s]) { if (q.bare) continue;
    all++; const N = T.count(e, s), mid = (T.laneLat(e, 0) + T.laneLat(e, N - 1)) / 2, hw = N * e.lw / 2, p = T.point(e, s, q.s, mid), near = T.edges.filter((o) => o !== e && o.x0 < p.x + 40 && o.x1 > p.x - 40 && o.z0 < p.z + 40 && o.z1 > p.z - 40), info = [Math.round(p.x), Math.round(p.z), e.i, s, q.kind, T.gps?.street?.(e) || e.name];
    const cross = (d, l) => { const r = T.point(e, s, Math.min(e.len, q.s + d), mid + l), over = Math.max(0, q.s + d - e.len), x = r.x + Math.sin(r.psi) * over, z = r.z + Math.cos(r.psi) * over; return near.some((o) => { const h = on(o, x, z, -0.2); return h !== null && Math.abs(Math.sin(h - r.psi)) > 0.4; }); };
    if ([-0.8, 0, 0.8].some((k) => cross(0, k * hw))) say('line lies in the crossing street', info);
    let far = 0; while (far < 30 && ![-0.8, 0, 0.8].some((k) => cross(far, k * hw))) far += 1; const z = e.zebras.some((o) => { const d = (s > 0 ? o.s : e.len - o.s) - q.s; return d > 0 && d < 7; }); if (far > (z ? 14 : 8)) say(far >= 30 ? 'no street crosses within 30 m' : `far back (over ${z ? 14 : 8} m)`, [...info, far]);
    const a = T.point(e, s, Math.max(0, q.s - 6), mid).psi, t = Math.abs(Math.atan2(Math.sin(p.psi - a), Math.cos(p.psi - a))); if (t > 0.3) say('street bends right at the line', [...info, +t.toFixed(2)]);
    for (const k of [-0.85, 0.85]) { const r = T.point(e, s, q.s, mid + k * hw); if (!T.isRoad(r.x, r.z, 0.1)) { say('sticks out of the asphalt', info); break; } if (near.some((o) => { const h = on(o, r.x, r.z, -0.3); return h !== null && Math.cos(h - r.psi) < -0.5 && o.oneway || h !== null && Math.abs(Math.sin(h - r.psi)) < 0.4 && Math.abs(on(e, r.x, r.z)) !== null && !e.a.ends.concat(e.b.ends).some(([m]) => m === o); })) { say('reaches onto the road beside it', info); break; } }
    if (e.stops[s].some((o) => o !== q && Math.abs(o.s - q.s) < 12)) say('two lines close together', info);
  }
  let runs = 0; for (const e of T.edges) { if (!(e.c > 0)) continue; const n = e.f + e.back; for (let k = 1; k < n; k++) for (let u = e.trim[0]; u < e.len - e.trim[1]; u += 3) { runs++; const p = T.point(e, 1, u, -e.half + k * e.lw); for (const o of T.edges) if (o !== e && o.x0 < p.x + 9 && o.x1 > p.x - 9 && o.z0 < p.z + 9 && o.z1 > p.z - 9) { const h = on(o, p.x, p.z, -0.4); if (h !== null) { say(Math.abs(Math.sin(h - p.psi)) > 0.4 ? 'lane line across another street' : 'lane line on the road beside it', [Math.round(p.x), Math.round(p.z), e.i, o.i]); break; } } } }
  return { id, stops: all, lineBits: runs, ...out };
};
