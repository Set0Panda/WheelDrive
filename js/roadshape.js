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

// How high the kerb stands, on a coarse picture: full height along streets, level with the asphalt at zebra
// crossings, and none beside roads out in the country.
const LOW = 512;
export function kerbs(T) {
  const R = T.shape, cv = document.createElement('canvas'), k = LOW / R.S; cv.width = cv.height = LOW; const g = cv.getContext('2d', { willReadFrequently: true });
  for (const q of R.sheets) {
    const near = (x, z, r) => x > q.x - r && x < q.x + R.S + r && z > q.z - r && z < q.z + R.S + r; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, LOW, LOW); g.setTransform(k, 0, 0, k, -q.x * k, -q.z * k); g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = '#000'; for (const e of T.edges) if (e.rural && e.pts.some(([x, z]) => near(x, z, 400))) { g.lineWidth = e.wl + e.wr + 9; g.beginPath(); e.pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); }
    g.strokeStyle = '#1c1c1c'; g.lineCap = 'butt'; g.lineWidth = 5; for (const z of T.zebras) if (near(z.x, z.z, 20)) { const e = z.edge, c = Math.cos(z.psi), s = Math.sin(z.psi), l = e.wl + 2.5, r = e.wr + 2.5; g.beginPath(); g.moveTo(z.x + c * l, z.z - s * l); g.lineTo(z.x - c * r, z.z + s * r); g.stroke(); }
    const px = g.getImageData(0, 0, LOW, LOW).data; q.curb = new Uint8Array(LOW * LOW); for (let i = 0; i < q.curb.length; i++) q.curb[i] = px[i * 4];
  }
  R.LOW = LOW; cv.width = 1;
}

// Open ground: paved in the map only because nothing is known about it. More than about 24 m from every house somewhere, grown
// back towards the houses, and kept off the pavements and footpaths. Drawn as empty plots of earth and dry grass.
export function waste(T) {
  const R = T.shape, PAD = 32, W = LOW + 2 * PAD, H = W / 2, k = LOW / R.S, m = PAD / k, cv = document.createElement('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d', { willReadFrequently: true }), [bx, bz] = T.box, n = H * H; // distances are worked out at half the size
  const path = (l) => { g.beginPath(); l.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); }, clean = (q, c) => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = c; g.fillRect(0, 0, W, W); g.setTransform(k, 0, 0, k, PAD - q.x * k, PAD - q.z * k); g.lineJoin = g.lineCap = 'round'; }, read = () => g.getImageData(0, 0, W, W).data;
  const spread = (f) => { // thirds of a pixel to the nearest zero
    for (let i = H + 1; i < n - H; i++) { const v = Math.min(f[i - 1] + 3, f[i - H] + 3, f[i - H - 1] + 4, f[i - H + 1] + 4); if (v < f[i]) f[i] = v; }
    for (let i = n - H - 2; i > H; i--) { const v = Math.min(f[i + 1] + 3, f[i + H] + 3, f[i + H + 1] + 4, f[i + H - 1] + 4); if (v < f[i]) f[i] = v; } return f; };
  for (const q of R.sheets) {
    const near = (l) => l.some(([x, z]) => x > q.x - m - 60 && x < q.x + R.S + m + 60 && z > q.z - m - 60 && z < q.z + R.S + m + 60), houses = T.houses.filter((h) => near(h.p));
    clean(q, '#fff'); g.fillStyle = '#000'; for (const h of houses) { path(h.p); g.fill(); } const px = read(), far = new Uint8Array(n), back = new Uint8Array(n); for (let i = 0; i < n; i++) far[i] = px[(Math.floor(i / H) * W + i % H) * 8] < 128 ? 0 : 200; spread(far); for (let i = 0; i < n; i++) back[i] = far[i] >= 12 * k * 3 ? 0 : 200; spread(back);
    clean(q, '#000'); g.fillStyle = '#fff'; if (T.paved) for (const p of T.paved) { path(p); g.fill(); } else g.fillRect(-bx - 45, -bz - 45, 2 * bx + 90, 2 * bz + 90);
    g.fillStyle = g.strokeStyle = '#000'; g.lineWidth = 11; for (const h of houses) { path(h.p); g.closePath(); g.fill(); g.stroke(); } for (const e of T.edges) if (near(e.pts)) { g.lineWidth = e.wl + e.wr + (e.rural ? 2 : 9); path(e.pts); g.stroke(); } g.lineWidth = 7; for (const p of T.walk) if (near(p)) { path(p); g.stroke(); }
    const free = read(); q.wild = new Uint8Array(LOW * LOW); for (let j = 0; j < LOW; j++) for (let i = 0; i < LOW; i++) { if (back[((j + PAD) >> 1) * H + ((i + PAD) >> 1)] <= 8 * k * 3) q.wild[j * LOW + i] = free[((j + PAD) * W + i + PAD) * 4]; }
  }
  cv.width = 1;
}

// The small pieces of ground with streets all round them: middles of roundabouts, strips between two carriageways,
// tips at junctions. Each is a list of one-metre squares. Anything with a house on it is a block, not an island.
export function islands(T, most = 3200) {
  const R = T.shape, seen = new Map(), out = [], key = (i, j) => (i + 16384) * 32768 + j + 16384, land = (i, j) => R.at(i + 0.5, j + 0.5) < 0.5, BIG = 1;
  const flood = (i, j, ring) => {
    const k0 = key(i, j); if (seen.has(k0) || !land(i, j)) return; const me = [], todo = [[i, j]]; seen.set(k0, 2); let big = false;
    for (let n = 0; n < todo.length; n++) { const [a, b] = todo[n]; me.push([a, b]); /* outwards in a circle, so the next search in the same block ends at once */ if (me.length > most || (a & 1) && (b & 1) && T.inHouse(a + 0.5, b + 0.5)) { big = true; break; }
      for (const [x, y] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) { const k = key(x, y), s = seen.get(k); if (s === BIG) { big = true; break; } if (s === undefined && land(x, y)) { seen.set(k, 2); todo.push([x, y]); } } if (big) break; }
    if (big) { for (const [a, b] of todo) seen.set(key(a, b), BIG); return; } if (me.length > 2) out.push({ cells: me, ring });
  };
  for (const e of T.edges) { if (e.rural || !e.oneway && e.c < 1 && !e.ring) continue; const n = Math.max(1, Math.round(e.len / 7)); for (let q = 0; q <= n; q++) for (const side of [-1, 1]) {
    const s = Math.min(e.len - 0.05, e.len * q / n + 0.05), w = side > 0 ? e.wr : e.wl, at = (l) => { const p = T.point(e, 1, s, side * l); return [p.x, p.z]; }; let from = 0, d = w;
    for (; d < w + 7; d += 0.5) { const [x, z] = at(d); if (R.at(x, z) < 0.5) { from = d; break; } } if (!from) continue; const [x, z] = at(from + 0.4), [fx, fz] = at(from + 1.4); if (seen.has(key(Math.floor(x), Math.floor(z)))) continue;
    let shut = false; for (d = 1; d < 62; d += 1.5) { const u = x + (fx - x) * d, v = z + (fz - z) * d; if (R.at(u, v) >= 0.5) { shut = true; break; } if (T.inHouse(u, v)) break; } if (!shut) continue; // no street on the other side: a pavement
    flood(Math.floor(x), Math.floor(z), !!e.ring && side < 0); } }
  return out;
}

// Ground too narrow for an island (under about 2.4 m) becomes road: otherwise it shows as ragged slivers. What is left is all
// the ground a disc of that size fits in, found from the distance to the road and then the distance to the disc centres.
let far1, far2;
function close(d) {
  const r = 1.2 * SCALE * 3, n = d.length; far1 ??= new Uint8Array(n); far2 ??= new Uint8Array(n); // distances in thirds of a pixel
  const sweep = (f, big) => { // big: the greatest distance that matters. Four pixels at a time are skipped where nothing is near
    const w = new Uint32Array(f.buffer), M = N >> 2, B = big * 0x01010101, same = (j, u) => w[j] === B && w[j - 1] === B && w[j + 1] === B && w[j + u] === B && w[j + u - 1] === B && w[j + u + 1] === B;
    for (let i = N + 1; i < n - N; i++) { if (!(i & 3)) { const j = i >> 2; if (w[j] === 0 || same(j, -M)) { i += 3; continue; } } let v = f[i]; if (v < 2) continue; let k = f[i - 1] + 3; if (k < v) v = k; k = f[i - N] + 3; if (k < v) v = k; k = f[i - N - 1] + 4; if (k < v) v = k; k = f[i - N + 1] + 4; if (k < v) v = k; f[i] = v; }
    for (let i = n - N - 2; i > N; i--) { if ((i & 3) === 3) { const j = i >> 2; if (w[j] === 0 || same(j, M)) { i -= 3; continue; } } let v = f[i]; if (v < 2) continue; let k = f[i + 1] + 3; if (k < v) v = k; k = f[i + N] + 3; if (k < v) v = k; k = f[i + N + 1] + 4; if (k < v) v = k; k = f[i + N - 1] + 4; if (k < v) v = k; f[i] = v; }
  };
  for (let i = 0; i < n; i++) far1[i] = d[i] >= 128 ? 0 : 8; sweep(far1, 8); for (let i = 0; i < n; i++) far2[i] = far1[i] >= r ? 0 : 20; sweep(far2, 20);
  for (let i = 0; i < n; i++) if (d[i] < 200 && far1[i] < r && far2[i] > r + 3) { const v = 128 + (far2[i] - r - 5) * 30; /* less than a pixel is only rounding: ordinary kerbs stay as they are */ if (v > d[i]) d[i] = v > 235 ? 235 : v; }
}

export function roadShape(T) {
  widths(T); const k = SCALE, S = (N - 2 * RIM) / k, sheets = new Map(), near = (l, r, x0, z0) => l.x1 + r > x0 && l.x0 - r < x0 + S && l.z1 + r > z0 && l.z0 - r < z0 + S;
  const [X0, X1, Z0, Z1] = T.bounds, cv = document.createElement('canvas'), soft = document.createElement('canvas'); cv.width = cv.height = soft.width = soft.height = N; const g = cv.getContext('2d'), h = soft.getContext('2d', { willReadFrequently: true }); h.filter = `blur(${(SOFT * k).toFixed(2)}px)`;
  for (let I = Math.floor((X0 - 45) / S); I * S < X1 + 45; I++) for (let J = Math.floor((Z0 - 45) / S); J * S < Z1 + 45; J++) {
    const x0 = I * S, z0 = J * S, streets = T.edges.filter((e) => near(e, e.hw + 8, x0, z0)); if (!streets.length) continue;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.setTransform(k, 0, 0, k, RIM - x0 * k, RIM - z0 * k); g.fillStyle = '#fff'; paint(g, streets, T.nodes.filter((n) => n.x > x0 - 40 && n.x < x0 + S + 40 && n.z > z0 - 40 && n.z < z0 + S + 40), T);
    h.drawImage(cv, 0, 0); const px = h.getImageData(0, 0, N, N).data, data = new Uint8Array(N * N); for (let i = 0; i < data.length; i++) data[i] = px[i * 4]; close(data); sheets.set(I * 1024 + J, { x: x0, z: z0, data });
  }
  cv.width = soft.width = 1;
  return { sheets: [...sheets.values()], N, RIM, k, S,
    index(x, z) { this.no ??= new Map([...sheets.keys()].map((q, i) => [q, i])); return this.no.get(Math.floor(x / S) * 1024 + Math.floor(z / S)); }, // which sheet a place is on
    curb(x, z) { const q = sheets.get(Math.floor(x / S) * 1024 + Math.floor(z / S)); return q ? q.curb[Math.floor((z - q.z) / S * LOW) * LOW + Math.floor((x - q.x) / S * LOW)] / 255 : 1; },
    wild(x, z) { const q = sheets.get(Math.floor(x / S) * 1024 + Math.floor(z / S)); return q?.wild ? q.wild[Math.floor((z - q.z) / S * LOW) * LOW + Math.floor((x - q.x) / S * LOW)] / 255 : 0; },
    at(x, z) { const I = Math.floor(x / S), J = Math.floor(z / S), q = sheets.get(I * 1024 + J); if (!q) return 0; const u = (x - q.x) * k + RIM - 0.5, v = (z - q.z) * k + RIM - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = j * N + i, d = q.data; return ((d[p] * (1 - a) + d[p + 1] * a) * (1 - b) + (d[p + N] * (1 - a) + d[p + N + 1] * a) * b) / 255; } };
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
