"""Streetcar track from OpenStreetMap as a network -> city/tracks.json, and streetcar routes traced over it -> city/shapes.json

bake.json:  "tram_tracks": true     (only cities that ask; run by world.sh after shapes.py)

The network is every railway=tram way, noded where ways meet or cross. A car may pass from one edge to the next only where
the track runs on without a sharp turn, so a diamond crossing is not a junction. GTFS shapes run down the street, between
the rails; each is matched to the rail on its right (right-hand running), and where it leaves the track the GTFS piece is
kept and reported.

tracks.json:  { "v": 1, "nodes": [[x, z], ...], "edges": [[a, b, oneway, tunnel, x0, z0, x1, z1, ...], ...] }
              z is metres south; oneway 0 both ways, 1 only a->b, -1 only b->a (from the directions routes use them)."""
import sys, os, math, json, heapq, collections, re
import numpy as np, shapely
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

TURN = math.cos(math.radians(40))   # sharpest change of direction allowed from one edge to the next
NEAR = 25.0                         # a GTFS point farther than this from every rail is off the track
STEP = 10.0                         # GTFS lines are sampled every STEP metres
REACH = 400.0                       # longest search between two samples

def unit(v):
    v = np.asarray(v, float); n = np.hypot(*v); return v / n if n > 1e-9 else v

def turn_ok(a, b):
    return float(np.dot(unit(a), unit(b))) >= TURN

class Graph:
    def __init__(self, nodes, edges):
        self.nodes, self.edges = nodes, edges          # edges: dicts a, b, xy (k, 2) array, tunnel, len
        self.lines = [LineString(e['xy']) for e in edges]
        self.tree = STRtree(self.lines)
        self.out = collections.defaultdict(list)       # node -> directed edges leaving it
        for i, e in enumerate(edges):
            self.out[e['a']].append((i, True)); self.out[e['b']].append((i, False))
        self._reach = {}

    def edge_line(self, e): return self.lines[e]
    def length(self, e): return self.edges[e]['len']
    def end_node(self, st): e, f = st; return self.edges[e]['b' if f else 'a']

    def point(self, st, s):
        """position s metres along a directed edge"""
        e, f = st; L = self.length(e); p = self.lines[e].interpolate(s if f else L - s); return np.array([p.x, p.y])

    def tangent(self, st, s, h=2.5):
        e, f = st; L = self.length(e); a, b = max(0.0, s - h), min(L, s + h)
        return unit(self.point(st, b) - self.point(st, a))

    def reach(self, st):
        """network distance from the end of a directed edge to the start of every directed edge within REACH, with the
        edges passed through: {state: (distance, previous state)}"""
        if st in self._reach: return self._reach[st]
        out = {}; q = [(0.0, st, None)]; seen = set()
        while q:
            d, cur, prev = heapq.heappop(q)
            if cur in seen: continue
            seen.add(cur)
            if cur != st: out[cur] = (d, prev)
            nd = d + (self.length(cur[0]) if cur != st else 0.0)
            if nd > REACH: continue
            t_in = self.tangent(cur, self.length(cur[0]))
            for nxt in self.out[self.end_node(cur)]:
                if nxt[0] == cur[0] and nxt[1] != cur[1]: continue
                if nxt not in seen and turn_ok(t_in, self.tangent(nxt, 0.0)): heapq.heappush(q, (nd, nxt, cur))
        self._reach[st] = out
        return out

    def between(self, a, b):
        """directed edges strictly between a and b on the shortest allowed path"""
        r = self.reach(a); chain = []; cur = r[b][1]
        while cur is not None and cur != a: chain.append(cur); cur = r[cur][1]
        return chain[::-1]

def build_graph(lines, tunnels):
    """Node all ways where they meet or cross; edges keep their geometry and whether they run in a tunnel."""
    merged = shapely.unary_union([shapely.set_precision(l, 0.01) for l in lines])
    parts = [p for p in shapely.get_parts(merged) if p.length > 0.05]
    tun = [l for l, t in zip(lines, tunnels) if t]
    tun_tree = STRtree(tun) if tun else None
    ids, nodes, edges = {}, [], []
    def node(x, n):
        k = (round(x, 1), round(n, 1))
        if k not in ids: ids[k] = len(nodes); nodes.append((x, n))
        return ids[k]
    for p in parts:
        xy = np.asarray(p.coords)[:, :2]
        mid = p.interpolate(0.5, normalized=True)
        t = bool(tun_tree is not None and any(tun[i].distance(mid) < 0.5 for i in tun_tree.query(mid.buffer(0.5))))
        edges.append(dict(a=node(*xy[0]), b=node(*xy[-1]), xy=xy, tunnel=t, len=p.length))
    return Graph(nodes, edges)

def sample(coords):
    line = LineString(coords)
    if line.length < 1: return [], []
    ds = np.append(np.arange(0, line.length, STEP), line.length)
    pts, dirs = [], []
    for d in ds:
        p = np.array(line.interpolate(d).coords[0]); q = np.array(line.interpolate(min(line.length, d + 2)).coords[0])
        if np.hypot(*(q - p)) < 0.5: q, p = p, np.array(line.interpolate(max(0, d - 2)).coords[0])
        pts.append(np.array(line.interpolate(d).coords[0])); dirs.append(unit(q - p))
    return pts, dirs

def candidates(G, p, v):
    """(state, s along it, cost) for each rail near p that runs roughly along v, the rail on the right preferred"""
    out = []
    for e in G.tree.query(Point(p).buffer(NEAR)):
        line = G.lines[e]; s = line.project(Point(p)); q = np.array(line.interpolate(s).coords[0]); d = float(np.hypot(*(p - q)))
        if d > NEAR: continue
        for f in (True, False):
            st = (int(e), f); sd = s if f else G.length(e) - s; t = G.tangent(st, sd)
            if np.dot(t, v) < 0.5: continue
            left = t[0] * (p[1] - q[1]) - t[1] * (p[0] - q[0])        # > 0 when the GTFS point lies left of the rail
            out.append((st, sd, d + (6.0 if left < 0 and d > 0.5 else 0.0)))
    return out

def trans(G, a, sa, b, sb, straight):
    """cost of moving from (a, sa) to (b, sb) along the track, or None"""
    if a == b and sb >= sa - 2: nd = max(0.0, sb - sa)
    else:
        r = G.reach(a).get(b)
        if r is None: return None
        nd = G.length(a[0]) - sa + r[0] + sb
    if nd > 4 * straight + 60: return None
    return abs(nd - straight) * 0.5

def match(G, coords):
    """Pieces in order: {'kind': 'track', 'steps': [(edge, forward)], 's0', 's1'} where the line follows the track,
    {'kind': 'gtfs', 'xy': [...]} where it does not."""
    pts, dirs = sample(coords)
    C = [candidates(G, p, v) for p, v in zip(pts, dirs)]
    pieces, i = [], 0
    while i < len(pts):
        if not C[i]:
            j = i
            while j < len(pts) and not C[j]: j += 1
            pieces.append(dict(kind='gtfs', xy=[tuple(p) for p in pts[max(0, i - 1):j + 1]])); i = j; continue
        # Viterbi along a run of samples, broken where no move along the track can link two samples
        cost = [c for _, _, c in C[i]]; back = [[None] * len(C[i])]; j = i + 1
        while j < len(pts) and C[j]:
            straight = float(np.hypot(*(pts[j] - pts[j - 1])))
            nc, nb = [], []
            for b, sb, eb in C[j]:
                best, arg = math.inf, None
                for k, (a, sa, _) in enumerate(C[j - 1]):
                    if cost[k] == math.inf: continue
                    t = trans(G, a, sa, b, sb, straight)
                    if t is not None and cost[k] + t < best: best, arg = cost[k] + t, k
                nc.append(best + eb if arg is not None else math.inf); nb.append(arg)
            if all(c == math.inf for c in nc): break
            cost = nc; back.append(nb); j += 1
        k = int(np.argmin(cost)); chosen = []
        for r in range(len(back) - 1, -1, -1):
            chosen.append(C[i + r][k]); k = back[r][k] if back[r][k] is not None else k
        chosen.reverse()
        st = [chosen[0][0]]
        for (a, sa, _), (b, sb, _) in zip(chosen, chosen[1:]):
            if a == b and sb >= sa - 2: continue
            st += G.between(a, b) + [b]
        pieces.append(dict(kind='track', steps=st, s0=chosen[0][1], s1=chosen[-1][1]))
        if j < len(pts) and C[j]:
            pieces.append(dict(kind='gtfs', xy=[tuple(pts[j - 1]), tuple(pts[j])]))
        i = j
    return pieces

def polyline(G, piece):
    """the points of an on-track piece, from s0 on its first edge to s1 on its last"""
    out = []
    for n, st in enumerate(piece['steps']):
        e, f = st; L = G.length(e)
        a = piece['s0'] if n == 0 else 0.0; b = piece['s1'] if n == len(piece['steps']) - 1 else L
        xy = G.edges[e]['xy'] if f else G.edges[e]['xy'][::-1]
        cum = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(xy, axis=0).T))])
        keep = [G.point(st, a)] + [xy[k] for k in range(len(xy)) if a < cum[k] < b] + [G.point(st, b)]
        for p in keep:
            if not out or np.hypot(*(np.asarray(p) - out[-1])) > 0.05: out.append(np.asarray(p, float))
    return np.array(out)

# --------------------------------------------------------------------------------------------------------------- bake
def main(GEO, OUT):
    import pickle, csv, io, zipfile, glob, gzip
    sys.path.insert(0, __file__.rsplit('/', 1)[0])
    from geo import fwd, GX0, GN0, CELL, GW, GH, X0, N0, X1, N1
    L = pickle.load(open(GEO + '/osm/layers.pkl', 'rb'))
    tram = [t for t in L['rail'] if t[1] == 'tram']
    G = build_graph([t[0] for t in tram], [bool(t[3]) for t in tram])
    print(f'tram network: {len(tram)} ways, {sum(e["len"] for e in G.edges) / 1000:.1f} km, {len(G.edges)} edges', flush=True)

    shapes = json.load(open(OUT + '/shapes.json'))
    use = collections.Counter()
    for f in sorted(glob.glob(GEO + '/misc/gtfs_*.zip')):
        z = zipfile.ZipFile(f); rd = lambda n: csv.DictReader(io.TextIOWrapper(z.open(n), 'utf-8-sig'))
        key = lambda rid: re.sub(r'^\d{6,}-', '', rid)                       # as shapes.py keys rail lines
        routes = {r['route_id']: r for r in rd('routes.txt') if r.get('route_type') == '0' and key(r['route_id']) in shapes['rail']}
        trips = collections.defaultdict(collections.Counter)
        for t in rd('trips.txt'):
            if t['route_id'] in routes and t.get('shape_id'): trips[t['route_id'], t.get('direction_id') or '0'][t['shape_id']] += 1
        want = {}
        for (rid, d), c in trips.items():
            tot = sum(c.values())
            for sid, n in c.items():
                if n >= 0.05 * tot: want[sid] = (rid, int(d) if d.isdigit() else 0)
        pts = collections.defaultdict(list)
        for r in rd('shapes.txt'):
            if r['shape_id'] in want: pts[r['shape_id']].append((int(r['shape_pt_sequence']), float(r['shape_pt_lon']), float(r['shape_pt_lat'])))
        traced = collections.defaultdict(list)
        for sid, v in sorted(pts.items()):
            a = np.array(sorted(v)); x, n = fwd(a[:, 1], a[:, 2])
            inside = (x > X0 - 2000) & (x < X1 + 2000) & (n > N0 - 2000) & (n < N1 + 2000)
            if inside.sum() < 2: continue
            rid, d = want[sid]
            m = match(G, list(zip(x[inside], n[inside])))
            on = sum(polyline_len(G, p) for p in m if p['kind'] == 'track'); off = [p for p in m if p['kind'] == 'gtfs']
            tot = on + sum(LineString(p['xy']).length for p in off if len(p['xy']) > 1)
            print(f'  {routes[rid].get("route_short_name") or rid} dir {d} shape {sid}: {100 * on / max(tot, 1):.0f}% on track'
                  + ''.join(f'; off track near ({p["xy"][0][0]:.0f}, {-p["xy"][0][1]:.0f}) for {LineString(p["xy"]).length:.0f} m' for p in off if len(p['xy']) > 1 and LineString(p['xy']).length > 30), flush=True)
            if on < 0.5 * tot: continue          # not a streetcar on tram track (TTC Lines 5 and 6 are light rail in OSM)
            for p in m:
                if p['kind'] == 'track':
                    for st in p['steps']: use[st] += 1
            xy = np.vstack([polyline(G, p) if p['kind'] == 'track' else np.array(p['xy']) for p in m])
            unders = [p for p in m if p['kind'] == 'track']
            tun = np.zeros(len(xy), int)
            if any(G.edges[e]['tunnel'] for p in unders for e, _ in p['steps']):
                tl = [G.lines[e] for e in range(len(G.edges)) if G.edges[e]['tunnel']]
                tun = np.array([int(any(l.distance(Point(q)) < 1 for l in tl)) for q in xy])
            if any(np.allclose(xy.shape, o[0].shape) and np.abs(xy - o[0]).max() < 1 for o in traced[rid, d]): continue
            traced[rid, d].append((xy, tun))
        for rid in routes:
            R = shapes['rail'][key(rid)]; lines, dirs = [], []
            for (r2, d), ls in sorted(traced.items()):
                if r2 != rid: continue
                for xy, tun in ls:
                    lines.append([round(float(v), 1) for q, u in zip(xy, tun) for v in (q[0], -q[1], -1, u)]); dirs.append(d)
            if lines: R['lines'], R['dirs'] = lines, dirs

    def oneway(i):
        f, b = use[(i, True)], use[(i, False)]
        return 1 if f and not b else -1 if b and not f else 0
    simp = [shapely.simplify(G.lines[i], 0.3) for i in range(len(G.edges))]
    out = dict(v=1, nodes=[[round(x, 1), round(-n, 1)] for x, n in G.nodes],
               edges=[[e['a'], e['b'], oneway(i), int(e['tunnel'])] + [round(float(v), 1) for x, n in simp[i].coords for v in (x, -n)] for i, e in enumerate(G.edges)])
    json.dump(out, open(OUT + '/tracks.json', 'w'), separators=(',', ':'))
    json.dump(shapes, open(OUT + '/shapes.json', 'w'), separators=(',', ':'))
    print(f'tracks baked: {len(G.edges)} edges, {sum(1 for i in range(len(G.edges)) if oneway(i))} one-way', flush=True)

def polyline_len(G, p):
    xy = polyline(G, p); return float(np.hypot(*np.diff(xy, axis=0).T).sum()) if len(xy) > 1 else 0.0

if __name__ == '__main__':
    main(*sys.argv[1:3])
