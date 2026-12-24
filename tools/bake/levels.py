"""Rail route heights from the tunnels and bridges OpenStreetMap maps (osm/layers.pkl 'rail': geometry, kind, bridge,
tunnel, ...). Each point of a route takes the tunnel or bridge of the nearest track named for its own line within OWN
metres, else of the nearest track of its family within NEAR metres:
in a tunnel it runs DEPTH below the ground and is flagged underground; across a bridge it runs in a straight line between
the ground at either end, so it keeps level over a valley; elsewhere it is on the ground. Heights are then smoothed, so a
train ramps down to a portal instead of dropping."""
import re, numpy as np, shapely
from shapely import STRtree
from scipy import ndimage

DEPTH = 12.0
NEAR = 22
# how far a route may lie from track that bears its own line's name ("Line 1 ..."): timetable lines bend toward each stop
OWN = 60
# the OSM railway kinds whose tunnels and bridges a route of each kind may run in
FAM = {'subway': {'subway'}, 'lightrail': {'light_rail', 'tram', 'subway'}, 'commuter': {'rail'}}


def levels(p, z, mode, rails, line=None):
    """p: (n, 2) points in metres along a route; z: the ground under each; line: the route's line number, to prefer track
    named for it. Returns (heights, underground flags)."""
    n = len(p); u = np.zeros(n, bool); b = np.zeros(n, bool); found = np.zeros(n, bool)
    fam = [(r[0], r[2], r[3], r[5] if len(r) > 5 else '') for r in rails if r[1] in FAM.get(mode, ())]
    own = re.compile(rf'\bLine {re.escape(str(line))}\b') if line else None
    for src, near in (([s for s in fam if own and own.search(s[3] or '')], OWN), (fam, NEAR)):   # its own line first, then any
        if not src or not n: continue
        idx = STRtree([s[0] for s in src]).query_nearest(shapely.points(p), max_distance=near, all_matches=False)
        for i, k in idx.T:
            if found[i]: continue
            found[i] = True; b[i], u[i] = src[k][1] and not src[k][2], src[k][2]
    # a lone point either way is a mismatch at a junction; short gaps inside a tunnel are part of it
    u = ndimage.binary_closing(ndimage.binary_opening(u, iterations=1), iterations=3)
    b = ndimage.binary_closing(b, iterations=2) & ~u
    z = np.asarray(z, float).copy()
    k = 0
    while k < n:   # each bridge: a straight line from the ground before it to the ground after it
        if not b[k]: k += 1; continue
        e = k
        while e + 1 < n and b[e + 1]: e += 1
        a, c = max(0, k - 1), min(n - 1, e + 1)
        if c > a: z[k:e + 1] = np.interp(np.arange(k, e + 1), [a, c], [z[a], z[c]])
        k = e + 1
    z = np.where(u, z - DEPTH, z + 0.4)
    return ndimage.gaussian_filter1d(z, 2.2, mode='nearest'), u


def snap(p, mode, rails, line):
    """Move each point of a route named for a line onto the nearest OSM track named for that line within OWN metres (a
    timetable's line often follows the road, not the track in its median), then smooth a little so it does not step
    between the two directions' tracks. Points with no such track nearby, and routes with no line, are left as they are."""
    p = np.asarray(p, float)
    if not line or not len(p): return p
    own = re.compile(rf'\bLine {re.escape(str(line))}\b')
    src = [r[0] for r in rails if r[1] in FAM.get(mode, ()) and len(r) > 5 and own.search(r[5] or '')]
    if not src: return p
    pts = shapely.points(p); idx = STRtree(src).query_nearest(pts, max_distance=OWN, all_matches=False)
    q = p.copy(); moved = np.zeros(len(p), bool)
    for i, k in idx.T:
        g = src[k]; c = g.interpolate(g.project(pts[i])); q[i] = (c.x, c.y); moved[i] = True
    if moved.any():
        s = np.column_stack([ndimage.gaussian_filter1d(q[:, j], 1.0, mode='nearest') for j in (0, 1)])
        q[moved] = s[moved]
    return q
