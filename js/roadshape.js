// The outline of all the streets of a city as one smooth shape. The streets are painted
// white on black, wide ones narrowing gradually into narrow ones, and then blurred: where
// the result is more than half white there is road. That rounds every corner and closes
// thin slivers between streets. It is kept in square sheets, only where there are streets. js/cityview.js draws it and City.isRoad() reads it.
const N = 2048, RIM = 12, SCALE = 1.95, SOFT = 1.4, SLOPE = 0.24, MOST = 3.6; // SOFT: metres of blur
const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y; };
export const level = (more) => 0.5 - 0.5 * erf(more / SOFT / Math.SQRT2); // how white it is `more` metres outside the kerb line

// How wide each street is at its two ends, left and right as drawn, so that neighbours match.
function widths(T) {
  for (const e of T.edges) e.ends = [[e.wl, e.wr], [e.wl, e.wr]];
  const cap = (e, k, w) => { const own = k ? e.wr : e.wl; return Math.max(own, Math.min(w, own + MOST, e.room[k ? 0 : 1] - 1.4)); };
  const pairs = []; for (const n of T.nodes) { const arms = n.ends.map(([e, s]) => [e, s, T.leave(e, s)]); for (const a of arms) { let b = null, c = -0.82; for (const o of arms) if (o !== a) { const k = Math.cos(o[2] - a[2]); if (k < c) { c = k; b = o; } } if (b) pairs.push([a, b]); } }
  for (let round = 0; round < 6; round++) {
    for (const [[e, s], [o, q]] of pairs) { const me = e.ends[s > 0 ? 0 : 1], it = o.ends[q > 0 ? 0 : 1]; for (const left of [0, 1]) { // left as seen when leaving the junction
      const k = s > 0 ? left : 1 - left, j = q > 0 ? 1 - left : left; me[k] = Math.max(me[k], cap(e, k, it[j])); } }
    for (const e of T.edges) for (const k of [0, 1]) { const [a, b] = e.ends; a[k] = Math.max(a[k], cap(e, k, b[k] - e.len * SLOPE)); b[k] = Math.max(b[k], cap(e, k, a[k] - e.len * SLOPE)); }
  }
}

export function roadShape(T) {
  widths(T); const k = SCALE, S = (N - 2 * RIM) / k, sheets = new Map(), near = (l, r, x0, z0) => l.x1 + r > x0 && l.x0 - r < x0 + S && l.z1 + r > z0 && l.z0 - r < z0 + S;
  const [X0, X1, Z0, Z1] = T.bounds, cv = document.createElement('canvas'), soft = document.createElement('canvas'); cv.width = cv.height = soft.width = soft.height = N; const g = cv.getContext('2d'), h = soft.getContext('2d', { willReadFrequently: true }); h.filter = `blur(${(SOFT * k).toFixed(2)}px)`;
  for (let I = Math.floor((X0 - 45) / S); I * S < X1 + 45; I++) for (let J = Math.floor((Z0 - 45) / S); J * S < Z1 + 45; J++) {
    const x0 = I * S, z0 = J * S, streets = T.edges.filter((e) => near(e, e.hw + 8, x0, z0)); if (!streets.length) continue;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.setTransform(k, 0, 0, k, RIM - x0 * k, RIM - z0 * k); g.fillStyle = '#fff'; paint(g, streets, T.nodes.filter((n) => n.x > x0 - 40 && n.x < x0 + S + 40 && n.z > z0 - 40 && n.z < z0 + S + 40), T);
    h.drawImage(cv, 0, 0); const px = h.getImageData(0, 0, N, N).data, data = new Uint8Array(N * N); for (let i = 0; i < data.length; i++) data[i] = px[i * 4]; sheets.set(I * 1024 + J, { x: x0, z: z0, data });
  }
  cv.width = soft.width = 1;
  return { sheets: [...sheets.values()], N, RIM, k, S, at(x, z) { const I = Math.floor(x / S), J = Math.floor(z / S), q = sheets.get(I * 1024 + J); if (!q) return 0; const u = (x - q.x) * k + RIM - 0.5, v = (z - q.z) * k + RIM - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = j * N + i, d = q.data; return ((d[p] * (1 - a) + d[p + 1] * a) * (1 - b) + (d[p + N] * (1 - a) + d[p + N + 1] * a) * b) / 255; } };
}

function paint(g, streets, nodes, T) {
  const poly = (l) => { g.beginPath(); l.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.fill(); }, disc = (x, z, r) => { g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); };
  for (const e of streets) {
    const w = (s, j) => Math.max(j ? e.wr : e.wl, e.ends[0][j] - s * SLOPE, e.ends[1][j] - (e.len - s) * SLOPE), at = [...new Set([...e.cum, ...[4, 9, 15].flatMap((q) => (q < e.len ? [q, e.len - q] : []))])].sort((a, b) => a - b), L = [], R = [];
    at.forEach((s, i) => { const [x, z] = T.along(e, s), a = T.along(e, Math.max(0, s - 0.02))[2], b = T.along(e, Math.min(e.len, s + 0.02))[2], d = Math.atan2(Math.sin(b - a), Math.cos(b - a)) / 2, h = a + d, m = 1 / Math.max(0.6, Math.cos(d)), c = Math.cos(h) * m, q = Math.sin(h) * m; L.push([x + c * w(s, 0), z - q * w(s, 0)]); R.push([x - c * w(s, 1), z + q * w(s, 1)]); if (i && i < at.length - 1) disc(x, z, Math.min(w(s, 0), w(s, 1))); });
    for (let i = 1; i < L.length; i++) poly([L[i - 1], L[i], R[i], R[i - 1]]);
    g.lineWidth = 0.3; g.strokeStyle = '#fff'; g.beginPath(); e.pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
  }
  for (const n of nodes) {
    const arms = n.ends.map(([e, s]) => { const w = e.ends[s > 0 ? 0 : 1]; return { h: T.leave(e, s), l: w[s > 0 ? 0 : 1], r: w[s > 0 ? 1 : 0], len: e.len }; }).sort((a, b) => a.h - b.h); if (!arms.length) continue;
    disc(n.x, n.z, Math.min(...arms.map((a) => Math.min(a.l, a.r))) + (arms.length > 1 ? 0 : 0.3)); if (arms.length < 2) continue;
    arms.forEach((a, i) => { // round the corner between neighbours, and fill the outside of a bend
      const b = arms[(i + 1) % arms.length]; let q = b.h - a.h; if (q <= 0) q += Math.PI * 2; const da = [Math.sin(a.h), Math.cos(a.h)], db = [Math.sin(b.h), Math.cos(b.h)];
      if (q >= Math.PI) { const A = [n.x + da[1] * a.l, n.z - da[0] * a.l], B = [n.x - db[1] * b.r, n.z + db[0] * b.r]; poly([[n.x, n.z], A, B]); return; }
      if (q < 0.45 || q > 2.75) return; const s = Math.sin(q), u = b.r / s, v = a.l / s; if (u > a.len + 2 || v > b.len + 2 || u > 30 || v > 30) return;
      const I = [n.x + da[0] * u + db[0] * v, n.z + da[1] * u + db[1] * v], r = Math.max(0.5, Math.min(4.2, a.len - u, b.len - v)), P = []; for (let j = 0; j <= 8; j++) { const t = j / 8, p = (1 - t) ** 2, m = t * t; P.push([I[0] + r * (da[0] * p + db[0] * m), I[1] + r * (da[1] * p + db[1] * m)]); } poly([[n.x, n.z], ...P]); poly([I, ...P]);
    });
  }
}
