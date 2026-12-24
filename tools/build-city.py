"""Turns OpenStreetMap data into a city the game can load.

    py tools/build-city.py castellon map.json

map.json is an Overpass answer ("out body geom") for the area; the query is at the
bottom of this file. Writes cities/<id>.json. Map data (c) OpenStreetMap
contributors, ODbL. Lengths are in decimetres. x points west and z north, because
that is how the game's right-handed world lies when seen from above.
"""
import json, math, sys, collections

CITIES = {  # name, box (south, west, north, east), where a drive starts (lat, lon)
    'castellon': ('Castellón de la Plana', (39.9775, -0.0500, 39.9945, -0.0265), (39.9872, -0.0395)),
    'valencia': ('Valencia', (39.4610, -0.3860, 39.4790, -0.3630), (39.4668, -0.3750)),
}
CLASS = {'motorway': 7, 'trunk': 6, 'primary': 5, 'secondary': 4, 'tertiary': 3, 'unclassified': 2, 'residential': 1, 'living_street': 0}
KIND = {'townhall': ('el ayuntamiento', 'Town hall'), 'hospital': ('el hospital', 'Hospital'), 'station': ('la estación', 'Railway station'), 'bus_station': ('la estación de autobuses', 'Bus station'),
        'marketplace': ('el mercado', 'Market'), 'theatre': ('el teatro', 'Theatre'), 'library': ('la biblioteca', 'Library'), 'museum': ('el museo', 'Museum'), 'university': ('la universidad', 'University'),
        'police': ('la policía', 'Police'), 'fuel': ('la gasolinera', 'Petrol station'), 'driving_school': ('la autoescuela', 'Driving school'), 'school': ('el colegio', 'School'), 'attraction': ('el monumento', 'Landmark')}

cid, src = sys.argv[1], sys.argv[2]
name, (S, W, N, E), start = CITIES[cid]
els = json.load(open(src, encoding='utf-8'))['elements']
la0, lo0 = (S + N) / 2, (W + E) / 2
kx, kz = 111320 * math.cos(math.radians(la0)), 110950
P = lambda la, lo: (-(lo - lo0) * kx, (la - la0) * kz)
geo = lambda e: [P(g['lat'], g['lon']) for g in e['geometry'] if g]
bx, bz = (E - W) / 2 * kx, (N - S) / 2 * kz
inside = lambda p, m=0: abs(p[0]) < bx + m and abs(p[1]) < bz + m
dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])
num = lambda v, d=None: int(float(v)) if v and v.replace('.', '', 1).isdigit() else d

# ---- streets
ways, pos, use, tagged = [], {}, collections.Counter(), {}
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'node': tagged[e['id']] = t
    if e['type'] != 'way': continue
    h = t.get('highway', '')
    base = h.replace('_link', '')
    if base not in CLASS or t.get('area') == 'yes' or t.get('access') in ('no', 'private') and h != 'living_street' or t.get('tunnel') == 'yes' or (num(t.get('layer'), 0) or 0) < 0 or str(t.get('layer', '')).startswith('-'): continue
    run = []  # the part inside the box
    for nid, g in zip(e['nodes'], e['geometry']):
        p = P(g['lat'], g['lon']) if g else None
        if p and inside(p, 25): run.append(nid); pos[nid] = p
        else:
            if len(run) > 1: ways.append((e['id'], t, base, run))
            run = []
    if len(run) > 1: ways.append((e['id'], t, base, run))
for w in ways:
    for i, n in enumerate(w[3]): use[n] += 2 if i in (0, len(w[3]) - 1) else 1

edges = []
for wid, t, base, ns in ways:
    ring = t.get('junction') in ('roundabout', 'circular')
    one = t.get('oneway') in ('yes', '1', 'true') or ring
    if t.get('oneway') == '-1': ns = ns[::-1]; one = True
    lanes = num(t.get('lanes')); c = CLASS[base]
    if one: f, b = min(4, lanes or (2 if c >= 4 else 1)), 0
    else:
        n = lanes or 2; b = num(t.get('lanes:backward')) or max(1, n // 2); f = num(t.get('lanes:forward')) or max(1, n - b)
    lim = num(t.get('maxspeed'))
    # Spain's general limits in towns: 20 on shared surfaces, 30 with one lane each way, 50 with more.
    if not lim: lim = 20 if base == 'living_street' else 30 if f <= 1 and b <= 1 else 50
    cur = [ns[0]]
    for n in ns[1:]:
        cur.append(n)
        if use[n] > 1 or n == ns[-1]:
            if len(cur) > 1 and cur[0] != cur[-1]: edges.append(dict(n=cur, w0=wid, w1=wid, name=t.get('name', ''), c=c, one=one, f=f, b=b, lim=lim, ring=ring, ref=t.get('ref', ''), link='_link' in t['highway']))
            cur = [n]
ban = []
for e in els:
    if e['type'] == 'relation' and e.get('tags', {}).get('restriction', '').startswith(('no_', 'only_')):
        r = collections.defaultdict(list)
        for m in e['members']: r[m['role']].append((m['type'], m['ref']))
        if len(r['from']) == 1 and len(r['to']) == 1 and len(r['via']) == 1 and r['via'][0][0] == 'node': ban.append((r['from'][0][1], r['via'][0][1], r['to'][0][1], e['tags']['restriction'].startswith('only')))
keepn = {b[1] for b in ban}
# join pieces where nothing happens but a change of way
while True:
    at = collections.defaultdict(list)
    for e in edges: at[e['n'][0]].append(e); at[e['n'][-1]].append(e)
    done = False
    for n, l in at.items():
        if len(l) != 2 or l[0] is l[1] or n in keepn: continue
        a, b = l
        if any(a[k] != b[k] for k in ('name', 'c', 'one', 'f', 'b', 'lim', 'ring')) or a.get('dead') or b.get('dead'): continue
        if a['n'][-1] != n: a, b = b, a
        if a['one'] and not (a['n'][-1] == n and b['n'][0] == n): continue
        if not a['one'] and a['f'] != a['b']: continue
        rev = lambda q: {**q, 'n': q['n'][::-1], 'w0': q['w1'], 'w1': q['w0']}
        if a['n'][-1] != n: a2 = rev(a)
        else: a2 = a
        b2 = b if b['n'][0] == n else rev(b)
        if a2['n'][0] == b2['n'][-1]: continue
        new = {**a2, 'n': a2['n'] + b2['n'][1:], 'w1': b2['w1']}
        a['dead'] = b['dead'] = True; edges.append(new); done = True
    edges = [e for e in edges if not e.get('dead')]
    if not done: break

# The part where every street can be reached from every other: routes and traffic keep to it.
out, inn = collections.defaultdict(list), collections.defaultdict(list)
for e in edges:
    a, b = e['n'][0], e['n'][-1]; out[a].append(b); inn[b].append(a)
    if not e['one']: out[b].append(a); inn[a].append(b)
def reach(s, g):
    seen, st = {s}, [s]
    while st:
        for m in g[st.pop()]:
            if m not in seen: seen.add(m); st.append(m)
    return seen
best = set()
left = set(out)
for _ in range(40):
    if len(left) <= len(best): break
    s = min(left, key=lambda n: dist(pos[n], (0, 0))); c = reach(s, out) & reach(s, inn); left -= c
    if len(c) > len(best): best = c

ids = {}
nodes = []
for e in edges:
    for n in (e['n'][0], e['n'][-1]):
        if n not in ids: ids[n] = len(nodes); nodes.append(n)

# ---- buildings
area = lambda q: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1])) / 2
def tidy(q):
    if len(q) > 1 and dist(q[0], q[-1]) < 0.05: q = q[:-1]
    r = []
    for p in q:
        if not r or dist(p, r[-1]) > 0.35: r.append(p)
    ch = True
    while ch and len(r) > 3:
        ch = False
        for i in range(len(r)):
            a, b, c = r[i - 1], r[i], r[(i + 1) % len(r)]
            if abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 0.12 * max(0.5, dist(a, c)): r.pop(i); ch = True; break
    return r
def hit(p, q):
    c = False
    for a, b in zip(q, q[1:] + q[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]: c = not c
    return c
G = 20
cell = lambda p: (int(p[0] // G), int(p[1] // G))
samples = collections.defaultdict(list)
for e in edges:
    q = [pos[n] for n in e['n']]
    for a, b in zip(q, q[1:]):
        k = max(1, int(dist(a, b) / 3))
        for i in range(k): p = (a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k); samples[cell(p)].append(p)
builds, over = [], 0
for e in els:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'building' not in t or t['building'] in ('no', 'roof', 'ruins', 'construction', 'carport') or str(t.get('layer', '')).startswith('-'): continue
    q = tidy(geo(e))
    if len(q) < 3 or not any(inside(p, 60) for p in q): continue
    A = area(q)
    if abs(A) < 12: continue
    if A > 0: q = q[::-1]
    x0, x1, z0, z1 = min(p[0] for p in q), max(p[0] for p in q), min(p[1] for p in q), max(p[1] for p in q)
    if any(hit(p, q) for i in range(int(x0 // G), int(x1 // G) + 1) for j in range(int(z0 // G), int(z1 // G) + 1) for p in samples[(i, j)]): over += 1; continue  # a street runs through it
    lv = num(t.get('building:levels')) or (round(num(t.get('height')) / 3.1) if num(t.get('height')) else None)
    if not lv:  # not mapped: guessed from the size of the plot, the same every time
        r = (e['id'] * 2654435761 % 2**32) / 2**32
        big = abs(A) > 1500; small = abs(A) < 60 or t['building'] in ('garage', 'garages', 'shed', 'service', 'kiosk')
        lv = 1 if small else 2 + int(r * 2) if big or t['building'] in ('church', 'school', 'industrial', 'retail', 'house') else 3 + int(r * r * 5)
    builds.append((max(1, min(25, lv)), q))

# ---- how much room each street has between the houses
walls = collections.defaultdict(list)
def put(a, b, tag):
    n = max(1, int(dist(a, b) / 8)); seen = set()
    for i in range(n + 1):
        c = cell((a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n))
        if c not in seen: seen.add(c); walls[c].append((a, b, tag))
for _, q in builds:
    for a, b in zip(q, q[1:] + q[:1]): put(a, b, None)
for i, e in enumerate(edges):
    q = [pos[n] for n in e['n']]
    for a, b in zip(q, q[1:]): put(a, b, i)
def ray(p, d, me, far=14):
    m, para = far, False
    cs = {cell((p[0] + d[0] * k, p[1] + d[1] * k)) for k in (0, 5, 10, far)}
    for c in cs:
        for a, b, tag in walls.get(c, ()):
            if tag == me: continue
            ex, ez = b[0] - a[0], b[1] - a[1]; den = d[0] * ez - d[1] * ex
            if abs(den) < 1e-9: continue
            wx, wz = a[0] - p[0], a[1] - p[1]; t = (wx * ez - wz * ex) / den; u = (wx * d[1] - wz * d[0]) / den
            if t <= 0.05 or u < 0 or u > 1: continue
            if tag is None: 
                if t < m: m, para = t, False
            elif abs(den) / math.hypot(ex, ez) > 0.9:
                o = edges[tag]; t2 = t - (o['f'] + o['b']) * 1.55 - 0.2
                if t2 < m: m, para = max(0, t2), True
    return m, para
streets = []
for i, e in enumerate(edges):
    q = [pos[n] for n in e['n']]; L, R, pl, pr = [], [], 0, 0
    tot = sum(dist(a, b) for a, b in zip(q, q[1:]))
    for a, b in zip(q, q[1:]):
        d = dist(a, b); k = max(1, int(d / 5))
        if d < 0.01: continue
        rx, rz = -(b[1] - a[1]) / d, (b[0] - a[0]) / d  # to the driver's right... in this mirrored world
        for j in range(k):
            f = (j + 0.5) / k; p = (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)
            r, x = ray(p, (rx, rz), i); R.append(r); pr += x
            r, x = ray(p, (-rx, -rz), i); L.append(r); pl += x
    low = lambda v: sorted(v)[int(len(v) * 0.12)] if v else 6
    l, r, n = low(L), low(R), e['f'] + e['b']
    want = 3.4 if n == 1 else 3.1
    lw = max(2.4, min(want, 2 * (min(l, r) - 0.7) / n)); half = lw * n / 2
    park = [int(e['c'] in (1, 2, 3) and not e['ring'] and not e['link'] and tot > 45 and not (cnt > 0.3 * len(R)) and room > half + 2.15 + 1.5) for room, cnt in ((r, pr), (l, pl))]
    streets.append((lw, park, l, r))

# ---- lights, signs and crossings on the streets
where = {}
for i, e in enumerate(edges):
    s = 0; q = [pos[n] for n in e['n']]
    for k, n in enumerate(e['n']):
        if k: s += dist(q[k - 1], q[k])
        where.setdefault(n, []).append((i, s, k in (0, len(q) - 1)))
    e['len'] = s
stops, zebras, sig = [], [], []
for n, t in tagged.items():
    if n not in where: continue
    h = t.get('highway'); lit = h == 'traffic_signals' or t.get('crossing') == 'traffic_signals' or t.get('crossing:signals') == 'yes'
    d = t.get('traffic_signals:direction') or t.get('direction'); d = 1 if d == 'forward' else -1 if d == 'backward' else 0
    if lit: sig.append((n, d))
    if h == 'crossing' and t.get('crossing') not in ('unmarked', 'no') and t.get('crossing:markings') != 'no':
        for i, s, end in where[n]:
            if not end: zebras.append([i, round(s * 10), int(lit)])
    if h in ('stop', 'give_way'):
        for i, s, end in where[n]:
            e = edges[i]
            for sense in ((1,) if e['one'] else (1, -1)):
                rem = e['len'] - s if sense > 0 else s
                if (d == sense or d == 0 and rem <= e['len'] / 2 + 0.1) and rem < 40: stops.append([i, sense, round(s * 10), 1 if h == 'stop' else 2, 0, 0])
# Signals close together work as one junction with two phases.
groups = []
for n, d in sig:
    g = [x for x in groups if any(dist(pos[n], pos[m]) < 38 for m, _ in x)]
    m = [(n, d)] + [y for x in g for y in x]; groups = [x for x in groups if x not in g] + [m]
lights = 0
for gi, g in enumerate(groups):
    arms = []
    for n, d in g:
        for i, s, end in where[n]:
            e = edges[i]; q = [pos[m] for m in e['n']]
            for sense in ((1,) if e['one'] else (1, -1)):
                rem = e['len'] - s if sense > 0 else s
                if d and d != sense or end and rem > 0.1 or not end and rem > 45 and not (tagged[n].get('highway') == 'crossing' and rem > 45): continue
                k = min(range(len(q)), key=lambda j: dist(q[j], pos[n])); a, b = (q[max(0, k - 1)], q[max(1, k)]) if sense > 0 else (q[min(len(q) - 1, k + 1)], q[min(len(q) - 2, k)])
                arms.append((i, sense, s, math.atan2(b[0] - a[0], b[1] - a[1]), rem))
    if not arms: continue
    h0 = max(arms, key=lambda a: edges[a[0]]['c'])[3]; first = {}
    for a in arms:  # one stop line for each approach: the one reached first
        k = (a[0], a[1])
        if k not in first or a[4] > first[k][4]: first[k] = a
    for i, sense, s, h, rem in first.values():
        if edges[i]['len'] < 12 and rem < 12 and len(first) > 2: continue  # inside the junction
        stops.append([i, sense, round(s * 10), 3, gi, int(abs(math.cos(h - h0)) < 0.707)]); lights += 1

# ---- open ground, trees, places
D = lambda q: [round(v * 10) for p in q for v in p]
green, water, plaza = [], [], []
for e in els:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'building' in t: continue
    q = geo(e)
    if t.get('highway') == 'pedestrian':
        if any(inside(p, 30) for p in q) and t.get('area') != 'yes' and len(q) > 1: plaza.append(D(q))
        continue
    if len(q) < 4 or 'highway' in t or not any(inside(p, 30) for p in q): continue
    q = tidy(q)
    if len(q) < 3 or abs(area(q)) < 15: continue
    if area(q) > 0: q = q[::-1]
    if t.get('natural') == 'water': water.append(D(q))
    elif t.get('leisure') in ('garden', 'park') or t.get('landuse') in ('grass', 'farmland', 'orchard'): green.append(D(q))
trees = [round(v * 10) for e in els if e['type'] == 'node' and e.get('tags', {}).get('natural') == 'tree' for v in P(e['lat'], e['lon'])]
places, had = [], set()
rank = list(KIND)
for e in sorted(els, key=lambda e: rank.index(next((e.get('tags', {}).get(k) for k in ('amenity', 'railway', 'tourism') if e.get('tags', {}).get(k) in KIND), 'attraction'))):
    t = e.get('tags', {}); k = next((t[x] for x in ('amenity', 'railway', 'tourism') if t.get(x) in KIND), None)
    if not k or not t.get('name') or sum(p[4] == k for p in places) >= (3 if k in ('museum', 'attraction', 'university') else 2) or t['name'] in had: continue
    q = [P(e['lat'], e['lon'])] if e['type'] == 'node' else geo(e); c = (sum(p[0] for p in q) / len(q), sum(p[1] for p in q) / len(q))
    if not inside(c, -20): continue
    b = (1e9,)
    for i, x in enumerate(edges):
        if x['n'][0] not in best or x['n'][-1] not in best or x['ring'] or x['len'] < 25: continue
        s = 0; r = [pos[n] for n in x['n']]
        for u, v in zip(r, r[1:]):
            L = dist(u, v) or 1e-6; f = max(0, min(1, ((c[0] - u[0]) * (v[0] - u[0]) + (c[1] - u[1]) * (v[1] - u[1])) / L / L)); d = math.hypot(u[0] + (v[0] - u[0]) * f - c[0], u[1] + (v[1] - u[1]) * f - c[1])
            if d < b[0]: b = (d, i, s + f * L)
            s += L
    if b[0] < 130: had.add(t['name']); places.append([t['name'], KIND[k][1], b[1], round(max(12, min(edges[b[1]]['len'] - 12, b[2])) * 10), k])

names = sorted({e['name'] for e in edges}); wid = {}
bans = []
for f, v, to, only in ban:
    if v not in ids: continue
    fr = [i for i, e in enumerate(edges) if (e['n'][-1] == v and e['w1'] == f) or (e['n'][0] == v and e['w0'] == f)]
    tt = [i for i, e in enumerate(edges) if (e['n'][-1] == v and e['w1'] == to) or (e['n'][0] == v and e['w0'] == to)]
    if fr and tt: bans += [[i, ids[v], j, int(only)] for i in fr for j in tt]
sx = P(*start)
data = dict(id=cid, name=name, source='© OpenStreetMap contributors, ODbL', box=[round(bx * 10), round(bz * 10)], start=[round(v * 10) for v in sx], names=names, nodes=[round(v * 10) for n in nodes for v in pos[n]],
    edges=[[ids[e['n'][0]], ids[e['n'][-1]], names.index(e['name']), e['c'], int(e['one']), e['f'], e['b'], e['lim'], int(e['ring']), int(e['n'][0] in best and e['n'][-1] in best), round(st[0] * 100), st[1][0], st[1][1], round(min(st[2], 14) * 10), round(min(st[3], 14) * 10), D([pos[n] for n in e['n']])] for e, st in zip(edges, streets)],
    stops=stops, zebras=zebras, bans=bans, builds=[[lv, D(q)] for lv, q in builds], green=green, water=water, walk=plaza, trees=trees, places=[p[:4] for p in places])
import os; os.makedirs('cities', exist_ok=True)
json.dump(data, open(f'cities/{cid}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f"{name}: {len(edges)} streets ({sum(e['len'] for e in edges)/1000:.1f} km, {sum(e['n'][0] in best and e['n'][-1] in best for e in edges)} connected), {len(nodes)} junctions, {len(builds)} buildings ({over} left out because a street runs through), {lights} signal lines in {len(groups)} junctions, {len(stops)-lights} stop/yield, {len(zebras)} crossings, {len(bans)} banned turns, {len(trees)//2} trees, places: {', '.join(p[0] for p in places)}, {os.path.getsize(f'cities/{cid}.json')//1024} KB")

# The Overpass query, with the box filled in:
# [out:json][timeout:120][bbox:S,W,N,E];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|pedestrian)$"];way["building"];way["leisure"~"^(park|garden|pitch)$"];way["natural"="water"];way["landuse"~"^(grass|farmland|orchard)$"];node["highway"~"^(traffic_signals|crossing|stop|give_way|street_lamp)$"];node["natural"="tree"];node["amenity"];way["amenity"];node["railway"="station"];node["tourism"~"^(museum|attraction)$"];way["tourism"~"^(museum|attraction)$"];relation["type"="restriction"];);out body geom qt;
