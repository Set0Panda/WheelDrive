"""Turns OpenStreetMap data into the motorway between Castellon and Valencia.

    py tools/build-motorway.py ways.json near.json land.json

ways.json: all motorway and motorway_link ways with geometry, and motorway_junction nodes.
near.json: bridges, services and fuel close to them, and the links again.
land.json: landuse and natural areas within 140 m. (Overpass queries: see the end of this file.)
Writes cities/motorway.json. Map data (c) OpenStreetMap contributors, ODbL.

Each direction is one line with a point every 10 m. The line runs along the marking between
the first and the second lane from the right, so it does not jump where a third lane begins.
Lengths are in centimetres. x points west and z north, as everywhere in the game.
"""
import json, sys, math, heapq, collections
els = lambda p: json.load(open(p, encoding='utf-8'))['elements']
A, NEAR, LAND = els(sys.argv[1]), els(sys.argv[2]), els(sys.argv[3])
LA, LO = 39.72, -0.22; KX, KZ = 111320 * math.cos(math.radians(LA)), 111030
P = lambda la, lo: (-(lo - LO) * KX, (la - LA) * KZ)
pos, G, junction, links = {}, collections.defaultdict(list), {}, []
for e in A:
    t = e.get('tags', {})
    if e['type'] == 'node': junction[e['id']] = t; continue
    ns = e['nodes']
    for n, g in zip(ns, e['geometry']): pos[n] = P(g['lat'], g['lon'])
    if t.get('oneway') == '-1': ns = ns[::-1]
    if t['highway'] == 'motorway_link': links.append((ns, t))
    for a, b in zip(ns, ns[1:]): G[a].append((b, math.dist(pos[a], pos[b]), t))
def near(la, lo): p = P(la, lo); return sorted(pos, key=lambda n: math.dist(pos[n], p))[:60]
def route(a, b):
    D, Q, prev, b = {n: 0 for n in a}, [(0, n) for n in a], {}, set(b); heapq.heapify(Q)
    while Q:
        c, n = heapq.heappop(Q)
        if c > D[n]: continue
        if n in b:
            out = []
            while n in prev: m, t = prev[n]; out.append((m, n, t)); n = m
            return out[::-1]
        for m, l, t in G[n]:
            if c + l < D.get(m, 1e18): D[m] = c + l; prev[m] = (n, t); heapq.heappush(Q, (c + l, m))
CAS, VAL, STEP = (39.955, -0.09), (39.4785, -0.3545), 10

def curve(pts):  # centripetal Catmull-Rom through the map's points, then evenly spaced
    q = [pts[0]]
    for p in pts[1:]:
        if math.dist(p, q[-1]) > 12: q.append(p)
    q = [(2 * q[0][0] - q[1][0], 2 * q[0][1] - q[1][1])] + q + [(2 * q[-1][0] - q[-2][0], 2 * q[-1][1] - q[-2][1])]; out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]; t = [0]
        for u, v in ((a, b), (b, c), (c, d)): t.append(t[-1] + math.dist(u, v) ** 0.5)
        n = max(2, int(math.dist(b, c) / 3))
        for k in range(n):
            s = t[1] + (t[2] - t[1]) * k / n; L = lambda p, r, x, y: tuple((p[j] * (y - s) + r[j] * (s - x)) / (y - x) for j in (0, 1))
            A1, A2, A3 = L(a, b, t[0], t[1]), L(b, c, t[1], t[2]), L(c, d, t[2], t[3]); B1, B2 = L(A1, A2, t[0], t[2]), L(A2, A3, t[1], t[3]); out.append(L(B1, B2, t[1], t[2]))
    return out + [q[-2]]
def even(pts, step):
    out, need = [pts[0]], step
    for a, b in zip(pts, pts[1:]):
        l = math.dist(a, b); at = need
        while at <= l: out.append((a[0] + (b[0] - a[0]) * at / l, a[1] + (b[1] - a[1]) * at / l)); at += step
        need = at - l
    return out
def smooth(l, r, times):
    for _ in range(times): c = [0]; [c.append(c[-1] + v) for v in l]; l = [(c[min(len(l), i + r + 1)] - c[max(0, i - r)]) / (min(len(l), i + r + 1) - max(0, i - r)) for i in range(len(l))]
    return l

roads = []
for frm, to in ((CAS, VAL), (VAL, CAS)):
    R = route(near(*frm), near(*to)); nodes = [R[0][0]] + [r[1] for r in R]; on = set(nodes)
    raw = curve([pos[n] for n in nodes]); L = even(raw, STEP); xs, zs = smooth([p[0] for p in L], 3, 2), smooth([p[1] for p in L], 3, 2); xs[0], zs[0], xs[-1], zs[-1] = *L[0], *L[-1]; L = list(zip(xs, zs)); N = len(L)
    def at(p, lo=0): return min(range(lo, N), key=lambda i: math.dist(L[i], p))
    lanes, limit, ref = [2] * N, [120] * N, [''] * N; i = 0; lastlim = 120
    for a, b, t in R:
        j = i
        while j < N - 1 and math.dist(L[j], pos[a]) + 1 < math.dist(pos[a], pos[b]) or j == i: j += 1
        if t.get('maxspeed', '').isdigit(): lastlim = int(t['maxspeed'])
        for k in range(i, min(N, j + 1)): lanes[k] = int(t.get('lanes', 2)); limit[k] = lastlim; ref[k] = t.get('ref') or ref[k - 1]
        i = min(j, N - 1)
    for k in range(i, N): lanes[k], limit[k], ref[k] = lanes[i - 1], limit[i - 1], ref[i - 1]
    # Two lanes or three: the short extra ones at junctions are the slip lanes the game adds itself.
    runs = lambda l: [(k, sum(1 for _ in g)) for k, g in __import__('itertools').groupby(l)]
    n3 = [min(3, v) for v in lanes]; wide = smooth(n3, 60, 1); n3 = [3 if v > 2.5 else 2 for v in wide]
    out = []
    for v, n in runs(n3): out += [out[-1] if out and n < 90 else v] * n
    n3 = out; lim = []
    for v, n in runs(limit): v = max(80, v); lim += [lim[-1] if lim and n < 30 else v] * n
    shift = smooth([1.8 if v == 3 else 0 for v in n3], 12, 2); M = []
    for k in range(N): a, b = L[max(0, k - 1)], L[min(N - 1, k + 1)]; h = math.atan2(b[0] - a[0], b[1] - a[1]); M.append((L[k][0] - math.cos(h) * shift[k], L[k][1] + math.sin(h) * shift[k]))
    slips = []
    for ns, t in links:
        for kind, n, ok in (('x', ns[0], ns[1] not in on), ('i', ns[-1], ns[-2] not in on)):
            if n not in on or not ok: continue
            s = at(pos[n]) * STEP; o = ns[1] if kind == 'x' else ns[-2]; k = s // STEP; a, b = L[max(0, k - 1)], L[min(N - 1, k + 1)]; side = (pos[o][0] - pos[n][0]) * (b[1] - a[1]) - (pos[o][1] - pos[n][1]) * (b[0] - a[0])
            slips.append([kind, s, junction.get(n, {}).get('ref', ''), t.get('destination', '') or t.get('destination:ref', ''), 'R' if side < 0 else 'L', t.get('destination:ref', '')])
    slips.sort(key=lambda q: q[1]); roads.append({'pts': M, 'n': n3, 'lim': lim, 'ref': ref, 'slips': slips, 'raw': L})
    print(N * STEP, 'm', runs(n3), runs(lim)); [print('  ', *q, sep=' | ') for q in slips]

# Room for the lanes, the inner shoulders and the barrier: push the two directions apart where the map has them too close.
def heading(l, k): a, b = l[max(0, k - 1)], l[min(len(l) - 1, k + 1)]; return math.atan2(b[0] - a[0], b[1] - a[1])
def closest(p, l, i0):  # nearest point of the other direction, searched where it must be
    lo, hi = max(0, i0 - 120), min(len(l), i0 + 120); return min(range(lo, hi), key=lambda i: math.dist(l[i], p))
A_, B_ = roads; NA, NB = len(A_['pts']), len(B_['pts'])
for _ in range(3):
    new = []
    for me, it in ((A_, B_), (B_, A_)):
        n, m = len(me['pts']), len(it['pts']); push = []
        for i, p in enumerate(me['pts']):
            j = closest(p, it['pts'], int((n - 1 - i) * m / n)); need = 3.6 * (me['n'][i] + it['n'][j] - 2) + 3.4; push.append(max(0, need - math.dist(p, it['pts'][j])) / 2)
        wide = [max(push[max(0, i - 15):i + 16]) for i in range(n)]; push = smooth(wide, 15, 2)
        new.append([(p[0] - math.cos(heading(me['pts'], i)) * push[i], p[1] + math.sin(heading(me['pts'], i)) * push[i]) for i, p in enumerate(me['pts'])])
    A_['pts'], B_['pts'] = new
for me, it in ((A_, B_), (B_, A_)):
    n, m = len(me['pts']), len(it['pts']); me['gap'] = [min(60, math.dist(p, it['pts'][closest(p, it['pts'], int((n - 1 - i) * m / n))])) for i, p in enumerate(me['pts'])]
print('apart after:', min(A_['gap']), min(B_['gap']))

NAMES = {'444': "Burriana, Nules", '455': "Moncofa, la Vall d'Uixó", '302': 'Sagunto, Teruel', '1': 'Puçol', '2': 'Puçol', '1A': 'Sagunto, Teruel', '5': 'El Puig', '7': 'La Pobla de Farnals', '9': 'Massalfassar', '14': 'Alboraya', '15': 'Alboraya', '467': ''}
AHEAD = 60  # points added at each end, so that the road does not stop at the edge of the map
def extend(l):
    a, b, c, d = l[0], l[4], l[-5], l[-1]; u, v = ((a[0] - b[0]) / 4, (a[1] - b[1]) / 4), ((d[0] - c[0]) / 4, (d[1] - c[1]) / 4)
    return [(a[0] + u[0] * k, a[1] + u[1] * k) for k in range(AHEAD * 2, 0, -1)] + l + [(d[0] + v[0] * k, d[1] + v[1] * k) for k in range(1, AHEAD * 2 + 1)]
def inside(p, poly):
    c = False
    for (x0, z0), (x1, z1) in zip(poly, poly[1:] + poly[:1]):
        if (z0 > p[1]) != (z1 > p[1]) and p[0] < (x1 - x0) * (p[1] - z0) / (z1 - z0) + x0: c = not c
    return c
KIND = {'orchard': 'o', 'farmland': 'f', 'vineyard': 'f', 'scrub': 's', 'grassland': 's', 'heath': 's', 'forest': 'w', 'wood': 'w', 'industrial': 'i', 'commercial': 'i', 'retail': 'i', 'residential': 'r', 'greenhouse_horticulture': 'g'}
polys = []
for e in LAND:
    t = e.get('tags', {}); k = KIND.get(t.get('landuse') or t.get('natural'))
    if k and e['type'] == 'way': l = [P(g['lat'], g['lon']) for g in e['geometry'] if g]; polys.append((k, l, min(q[0] for q in l), max(q[0] for q in l), min(q[1] for q in l), max(q[1] for q in l)))
def land(p):
    for want in 'irgwofs':
        for k, l, x0, x1, z0, z1 in polys:
            if k == want and x0 <= p[0] <= x1 and z0 <= p[1] <= z1 and inside(p, l): return k
    return 'f'
WIDTH = {'motorway_link': 9, 'primary': 12, 'trunk': 13, 'secondary': 11, 'tertiary': 9, 'rail': 9}
ways = {e['id']: e for e in NEAR if e['type'] == 'way' and e.get('tags', {}).get('bridge') and (e['tags'].get('highway') in ('motorway_link', 'primary', 'trunk', 'secondary', 'tertiary', 'unclassified', 'trunk_link', 'track') or e['tags'].get('railway') == 'rail') and str(e['tags'].get('layer', '1')).isdigit()}
out = {'id': 'motorway', 'name': 'Autopista AP-7', 'source': '(c) OpenStreetMap contributors, ODbL', 'roads': []}
for r, me in enumerate(roads):
    l, n = me['pts'], len(me['pts']); slips = []
    for kind, s, ref, dest, side, _ in me['slips']:
        if side == 'L' or r == 0 and s > 61500 or s < 900: continue
        name = 'Área de servicio' if 'rea de ' in dest else NAMES.get(ref, '')
        if kind == 'x' and (not name or ref == '1B'): continue
        slips.append([kind, s, '' if name.startswith('Área') else ref, name if kind == 'x' else ''])
    slips = [['i', 420, '', 'Castellón' if r == 0 else 'Valencia']] + slips; keep = []
    for q in slips:
        p = keep[-1] if keep else None
        if p and p[0] == q[0] and q[1] - p[1] < 800: continue
        if p and p[0] == 'i' and q[0] == 'x' and q[1] - p[1] < 500: continue
        if p and p[0] == 'x' and q[0] == 'i' and q[1] - p[1] < 560: g = (560 - q[1] + p[1]) / 2; p[1] = int(p[1] - g); q[1] = int(q[1] + g)
        keep.append(q)
    # an exit needs somewhere to come back on
    beside = [[land((l[i][0] - math.cos(heading(l, i)) * d, l[i][1] + math.sin(heading(l, i)) * d)) for d in (45, 110)] for i in range(0, n, 5)]
    bridges = []
    for e in ways.values():
        g = [P(q['lat'], q['lon']) for q in e['geometry']]; t = e['tags']
        for a, b in zip(g, g[1:]):
            for i in range(0, n - 5, 5):
                c, d = me['raw'][i], me['raw'][min(n - 1, i + 5)]
                if abs(c[0] - a[0]) > 700 or abs(c[1] - a[1]) > 700: continue
                D = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
                if abs(D) < 1e-6: continue
                u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / D; v = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / D
                if 0 <= u <= 1 and 0 <= v < 1:
                    ang = math.atan2(b[0] - a[0], b[1] - a[1]) - heading(l, i + 2); ang = math.atan2(math.sin(ang), math.cos(ang)); ang = ang if ang > 0 else ang + math.pi
                    if 0.6 < ang < math.pi - 0.6: bridges.append([int((i + 5 * v) * STEP), round(ang, 2), WIDTH.get(t.get('highway') or 'rail', 7)])
    bridges.sort(); bridges = [b for i, b in enumerate(bridges) if not i or b[0] - bridges[i - 1][0] > 60]
    pts, x, z = [], 0, 0
    for p in extend(l): a, b = round(p[0] * 100), round(p[1] * 100); pts += [a - x, b - z]; x, z = a, b
    pad = lambda v: [v[0]] * AHEAD * 2 + v + [v[-1]] * AHEAD * 2; pack = lambda v: [c for k, m in runs(v) for c in (k, m)]
    print('road', r, 'slips', keep, 'bridges', len(bridges), collections.Counter(c for q in beside for c in q))
    out['roads'].append({'from': AHEAD * 2 * STEP, 'to': (AHEAD * 2 + n) * STEP, 'pts': pts, 'n': pack(pad(me['n'])), 'limit': pack(pad(me['lim'])), 'ref': pack(pad(me['ref'])), 'gap': [round(v * 10) for v in pad(me['gap'])][::5], 'slips': [[k, s + AHEAD * 2 * STEP, a, b] for k, s, a, b in keep], 'land': ''.join(a + b for a, b in beside), 'bridges': [[s + AHEAD * 2 * STEP, a, w] for s, a, w in bridges]})
import os
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cities', 'motorway.json'); json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print(os.path.getsize(dst), 'bytes')

# Overpass queries, all starting with [out:json][timeout:170];
# ways: (way["highway"="motorway"](39.45,-0.42,40.05,0.05); way["highway"="motorway_link"](39.45,-0.42,40.05,0.05);); out body geom; node["highway"="motorway_junction"](39.45,-0.42,40.05,0.05); out body;
# near: way["highway"~"^motorway"]["ref"~"AP-7|A-7|V-21"](39.47,-0.40,39.99,0.0)->.m; (way(around.m:12)["bridge"]["highway"]; way(around.m:12)["bridge"]["railway"];); out body geom;
# land: the same .m, then (way(around.m:140)["landuse"]; way(around.m:140)["natural"];); out body geom;
