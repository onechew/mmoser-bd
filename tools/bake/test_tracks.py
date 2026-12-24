"""Tests for tracks.py on a small made-up network. Run: .geo/venv-world/bin/python tools/bake/test_tracks.py

Double track along x (eastbound rail at n = -2, westbound at n = +2, right-hand running), a curve from the eastbound rail
turning south at x = 100, a north-south track crossing both rails at x = 50 with no connection (a diamond), and a loop
joining the two rails at x = 200."""
import sys, math, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from shapely.geometry import LineString
from tracks import build_graph, match, turn_ok, polyline

def arc(cx, cn, r, a0, a1, n=24):
    return [(cx + r * math.cos(a), cn + r * math.sin(a)) for a in np.linspace(a0, a1, n)]

EAST = LineString([(-50, -2), (200, -2)])
WEST = LineString([(200, 2), (-50, 2)])
CURVE = LineString(arc(100, -17, 15, math.pi / 2, 0) + [(115, -100)])      # leaves the eastbound rail at x = 100, heads south
DIAMOND = LineString([(50, 60), (50, -60)])
LOOP = LineString(arc(200, 0, 2, -math.pi / 2, math.pi / 2) )               # east end: from (200,-2) round to (200,2)
G = build_graph([EAST, WEST, CURVE, DIAMOND, LOOP], [False] * 5)

def noisy(pts, amp, seed=1):
    r = np.random.default_rng(seed); a = np.array(pts, float); return [tuple(p) for p in a + r.uniform(-amp, amp, a.shape)]

def steps(m):
    """every directed edge of the on-track pieces of a match"""
    return [st for p in m or [] if p['kind'] == 'track' for st in p['steps']]

def edges_near(path, x, n, tol=0.5):
    """the edges of a matched path that pass within tol of (x, n)"""
    return {e for e, fwd in path if G.edge_line(e).distance(__import__('shapely').geometry.Point(x, n)) < tol}

def test_turn_ok():
    assert turn_ok((1, 0), (1, 0))
    assert turn_ok((1, 0), (math.cos(0.5), math.sin(0.5)))          # about 29 degrees
    assert not turn_ok((1, 0), (0, -1))                              # 90 degrees, as at the diamond
    assert not turn_ok((1, 0), (-1, 0))                              # reversing

def test_centreline_eastbound_takes_the_eastbound_rail():
    line = noisy([(x, 0) for x in range(-40, 190, 10)], 1.5)
    path = steps(match(G, line))
    assert path, 'no match'
    assert edges_near(path, 20, -2) and not edges_near(path, 20, 2), 'eastbound travel must use the rail at n = -2'

def test_centreline_westbound_takes_the_westbound_rail():
    line = noisy([(x, 0) for x in range(190, -40, -10)], 1.5)
    path = steps(match(G, line))
    assert edges_near(path, 20, 2) and not edges_near(path, 20, -2)

def test_no_turn_at_the_diamond():
    # a line that goes east then turns south at x = 50 cannot be followed: the diamond does not connect
    line = [(x, -2) for x in range(0, 50, 10)] + [(50, n) for n in range(-10, -60, -10)]
    m = match(G, line)
    for p in m:
        if p['kind'] == 'track':
            one = p['steps']
            assert not (edges_near(one, 20, -2) and edges_near(one, 50, -40)), 'must not turn at an unconnected crossing'

def test_takes_the_curve():
    line = [(x, -2) for x in range(40, 100, 10)] + [(115, n) for n in range(-20, -90, -10)]
    m = match(G, line); path = steps(m)
    assert len([p for p in m if p['kind'] == 'track']) == 1, 'one unbroken piece through the curve'
    assert path and edges_near(path, 100 + 15 * math.cos(math.pi / 4), -17 + 15 * math.sin(math.pi / 4)), 'must use the curve'

def test_round_the_loop():
    line = [(x, 0) for x in range(150, 200, 10)] + [(x, 0) for x in range(190, 140, -10)]
    path = steps(match(G, line))
    assert path and edges_near(path, 202, 0), 'a car that turns back goes round the loop'

def test_polyline_follows_the_rail():
    m = match(G, [(x, 0) for x in range(-30, 120, 10)])
    xy = np.vstack([polyline(G, p) for p in m if p['kind'] == 'track'])
    assert np.abs(xy[:, 1] + 2).max() < 0.01, 'every point on the eastbound rail'
    assert xy[0, 0] < -25 and xy[-1, 0] > 105 and np.all(np.diff(xy[:, 0]) >= -1e-6), 'runs east from start to end'

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
