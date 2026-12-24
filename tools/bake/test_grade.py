"""Tests for grade.py: runways graded to an even slope. Run: .geo/venv-world/bin/python tools/bake/test_grade.py

The elevation data dips by a metre or two across Pearson's runways (drainage ditches, survey noise), and the ground and
runways followed it. A runway is graded smooth: these check that the ground along and beside a runway becomes one
straight slope end to end, blends back into the natural ground, and is left alone further away."""
import sys, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from grade import grade, runway_lines

CELL, X0, N0 = 10.0, 0.0, 0.0
ii, jj = np.meshgrid(np.arange(200), np.arange(120))
X, N = X0 + ii * CELL, N0 + jj * CELL
# a gentle slope with a 1.5 m ditch crossing the runway's line and some bumps
G0 = (170 + 0.004 * X - 1.5 * np.exp(-((X - 900) / 25) ** 2) + 0.6 * np.sin(X / 70) * np.cos(N / 90)).astype('f4')
LINE = np.array([[300.0, 600.0], [1700.0, 600.0]]); W = 60.0          # an east-west runway along n = 600

def h(G, x, n): return float(G[int(round((n - N0) / CELL)), int(round((x - X0) / CELL))])

def test_runway_strip_is_one_straight_slope():
    G = grade(G0, X0, N0, CELL, [(LINE, W)])
    xs = np.arange(320, 1690, 10.0)
    for off in (0, -W / 2, W / 2, -W / 2 - 25, W / 2 + 25):                     # the runway and 25 m of shoulder each side
        z = np.array([h(G, x, 600 + off) for x in xs]); fit = np.polyval(np.polyfit(xs, z, 1), xs)
        assert np.abs(z - fit).max() < 0.02, (off, np.abs(z - fit).max())
    across = [h(G, 900, 600 + o) for o in range(-50, 51, 10)]; assert max(across) - min(across) < 0.02   # level across

def test_slope_follows_the_ground_end_to_end():
    G = grade(G0, X0, N0, CELL, [(LINE, W)]); xs = np.arange(320, 1690, 10.0)
    z = np.array([h(G, x, 600) for x in xs]); z0 = np.array([h(G0, x, 600) for x in xs])
    assert abs(z.mean() - z0.mean()) < 0.3 and abs(np.polyfit(xs, z, 1)[0] - np.polyfit(xs, z0, 1)[0]) < 0.001

def test_blends_back_and_leaves_the_rest_alone():
    G = grade(G0, X0, N0, CELL, [(LINE, W)])
    far = (np.abs(N - 600) > W / 2 + 30 + 60 + 1) | (X < 300 - 30 - 60 - 1) | (X > 1700 + 30 + 60 + 1)
    assert np.array_equal(G[far], G0[far])
    # in the blend, each step outward moves the ground toward the natural ground, never past it
    for x in (500.0, 1200.0):
        g = h(G, x, 600 + W / 2 + 30); n0 = h(G0, x, 600 + W / 2 + 30 + 60)
        d = [abs(h(G, x, 600 + W / 2 + 30 + o) - h(G0, x, 600 + W / 2 + 30 + o)) for o in range(0, 61, 10)]
        assert all(d[k + 1] <= d[k] + 1e-6 for k in range(len(d) - 1)) and d[-1] < 1e-6, (x, d)

def test_no_runways_changes_nothing():
    assert np.array_equal(grade(G0, X0, N0, CELL, []), G0)

def test_a_runway_crossing_another_stays_one_line():
    # 05/23 in two OpenStreetMap pieces, crossed by 15/33; a taxiway is not a runway
    items = [([(0, 0), (900, 600)], 'runway', '05/23', '60'), ([(900, 600), (1800, 1200)], 'runway', '05/23', ''),
             ([(1000, -200), (400, 1400)], 'runway', '15/33', '61'), ([(0, 0), (50, 900)], 'taxiway', 'A', '23')]
    got = {round(float(np.hypot(*(l[-1] - l[0])))): w for l, w in runway_lines(items)}
    assert got == {round(float(np.hypot(1800, 1200))): 60.0, round(float(np.hypot(600, 1600))): 61.0}, got

def test_same_ref_at_two_airports_stays_two_runways():
    items = [([(0, 0), (1000, 0)], 'runway', '06/24', '45'), ([(30000, 5000), (31500, 5000)], 'runway', '06/24', '45')]
    assert sorted(round(float(np.hypot(*(l[-1] - l[0])))) for l, w in runway_lines(items)) == [1000, 1500]

def test_crossing_runways_meet_level_and_stay_straight():
    # a second runway crossing the first at (1000, 600), over ground that tilts the other way along it
    G1 = (G0 + 0.006 * (N - 600) - 0.002 * (X - 1000)).astype('f4')
    B = np.array([[1100.0, 100.0], [900.0, 1100.0]])
    G = grade(G1, X0, N0, CELL, [(LINE, W), (B, W)])
    for p0, p1 in ((LINE[0], LINE[1]), (B[0], B[1])):
        d = (p1 - p0) / np.hypot(*(p1 - p0)); L = np.hypot(*(p1 - p0)); s = np.arange(20, L - 20, 10.0)
        z = np.array([h(G, *(p0 + d * k)) for k in s]); fit = np.polyval(np.polyfit(s, z, 1), s)
        assert np.abs(z - fit).max() < 0.05, np.abs(z - fit).max()

if __name__ == '__main__':
    for k, f in list(globals().items()):
        if k.startswith('test_'): f(); print('ok', k)
