"""Tests for conform.py: laying flat overlay triangles exactly on the drawn ground. Run: .geo/venv-world/bin/python tools/bake/test_conform.py

The ground is a grid of cells, each drawn as two flat triangles split along the diagonal from its (x1, n0) corner to its
(x0, n1) corner. A runway 60 m wide crossing a dip in that ground sank below it; these check that after conform() every
part of an overlay lies on the ground's own triangles, neither under them nor floating more than one height step above."""
import sys, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from conform import grid_height, conform

CELL, X0, N0, Q = 31.25, -100.0, -100.0, 16
ii, jj = np.meshgrid(np.arange(12), np.arange(12))
G = np.round((166 + 1.5 * np.cos(ii * 0.9) * np.sin(jj * 0.7) + 0.05 * ii) * Q) / Q          # rows are n, columns x; a bumpy field
def area(t): return 0.5 * ((t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (t[1, 1] - t[0, 1]))

def test_height_is_the_drawn_triangles():
    i, j = 3, 5; x0, n0 = X0 + i * CELL, N0 + j * CELL
    h00, h10, h01, h11 = G[j, i], G[j, i + 1], G[j + 1, i], G[j + 1, i + 1]
    for a, b in ((0, 0), (1, 0), (0, 1), (1, 1)): assert abs(grid_height(G, X0, N0, CELL, x0 + a * CELL, n0 + b * CELL) - G[j + b, i + a]) < 1e-9
    a, b = 0.2, 0.3; assert abs(grid_height(G, X0, N0, CELL, x0 + a * CELL, n0 + b * CELL) - (h00 + a * (h10 - h00) + b * (h01 - h00))) < 1e-9
    a, b = 0.8, 0.7; assert abs(grid_height(G, X0, N0, CELL, x0 + a * CELL, n0 + b * CELL) - (h11 + (1 - a) * (h01 - h11) + (1 - b) * (h10 - h11))) < 1e-9

# a 60 m wide strip, two triangles, running diagonally over several cells, with along (v[:, 3]) and across (attr column 1)
V = np.array([[-60, -40, 0, 0], [140, 60, 0, 900], [-87, 14, 0, 0], [113, 114, 0, 900]], float)
A = np.array([[33, 0, 240, 0], [33, 0, 240, 0], [33, 255, 240, 0], [33, 255, 240, 0]], float)
I = np.array([1, 3, 0, 0, 3, 2])

def test_every_point_lies_on_the_ground():
    v, a, i = conform(V, A, I, G, X0, N0, CELL, Q); rng = np.random.default_rng(1); worst_under, worst_over = 0.0, 0.0
    for t in i.reshape(-1, 3):
        for _ in range(12):
            w = rng.dirichlet([1, 1, 1]); p = w @ v[t]; g = grid_height(G, X0, N0, CELL, p[0], p[1])
            worst_under = max(worst_under, g - p[2]); worst_over = max(worst_over, p[2] - g)
    assert worst_under < 1e-6, worst_under
    assert worst_over <= 1 / Q + 1e-6, worst_over

def test_keeps_the_shape_the_facing_and_the_markings():
    v, a, i = conform(V, A, I, G, X0, N0, CELL, Q); T = i.reshape(-1, 3)
    before = sum(abs(area(V[t][:, :2])) for t in I.reshape(-1, 3)); after = sum(abs(area(v[t][:, :2])) for t in T)
    assert abs(before - after) < 1e-6 * before
    s0 = np.sign(area(V[I[:3]][:, :2])); assert all(np.sign(area(v[t][:, :2])) == s0 for t in T if abs(area(v[t][:, :2])) > 1e-9)
    assert len(T) > 2 * 6                                            # it was cut along the ground's creases
    # along and across are the same linear functions of position as before; the rest of each vertex's attributes are kept
    M = np.linalg.lstsq(np.column_stack([V[:, :2], np.ones(4)]), np.column_stack([V[:, 3], A[:, 1]]), rcond=None)[0]
    pred = np.column_stack([v[:, :2], np.ones(len(v))]) @ M
    assert np.abs(pred[:, 0] - v[:, 3]).max() < 1e-6 and np.abs(pred[:, 1] - a[:, 1]).max() <= 0.5 + 1e-9
    assert (a[:, 0] == 33).all() and (a[:, 2] == 240).all() and (a[:, 3] == 0).all()

def test_two_tiles_meet_on_their_shared_edge():
    # the strip built past a tile edge (n = 30) and trimmed to each side covers the strip exactly: no gap, no overlap
    whole = sum(abs(area(V[t][:, :2])) for t in I.reshape(-1, 3))
    lo = conform(V, A, I, G, X0, N0, CELL, Q, clip=(-200, -200, 200, 30)); hi = conform(V, A, I, G, X0, N0, CELL, Q, clip=(-200, 30, 200, 200))
    parts = [sum(abs(area(v[t][:, :2])) for t in i.reshape(-1, 3)) for v, a, i in (lo, hi)]
    assert abs(sum(parts) - whole) < 1e-6 * whole and min(parts) > 0
    assert lo[0][:, 1].max() <= 30 + 1e-9 and hi[0][:, 1].min() >= 30 - 1e-9

if __name__ == '__main__':
    for k, f in list(globals().items()):
        if k.startswith('test_'): f(); print('ok', k)
