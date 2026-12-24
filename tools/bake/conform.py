"""Laying flat overlay triangles exactly on the drawn ground.

The ground is drawn as a grid of square cells, each split into two flat triangles along the diagonal from its (x1, n0)
corner to its (x0, n1) corner (the order shapely.box gives its corners, which drape() triangulates as 0-1-2, 0-2-3). A wide
ribbon (a runway) with heights only at its own vertices cuts straight across those creases, so where the ground bulges
between them the ribbon sinks under it and the ground shows through. conform() cuts the ribbon along every grid line and
diagonal and takes each new vertex's height from the ground's own triangle, so every piece lies in the ground's plane."""
import math, numpy as np


def grid_height(G, gx0, gn0, cell, x, n):
    """Height of the drawn ground at (x, n): G holds the cell corners, rows north (n), columns east (x)."""
    u = min(max((x - gx0) / cell, 0.0), G.shape[1] - 1.000001); v = min(max((n - gn0) / cell, 0.0), G.shape[0] - 1.000001)
    i, j = int(u), int(v); a, b = u - i, v - j
    h00, h10, h01, h11 = G[j, i], G[j, i + 1], G[j + 1, i], G[j + 1, i + 1]
    if a + b <= 1: return h00 + a * (h10 - h00) + b * (h01 - h00)
    return h11 + (1 - a) * (h01 - h11) + (1 - b) * (h10 - h11)


def _clip(poly, f, lo, hi):
    """The part of a convex polygon (rows: x, n, along, across) where lo <= f(p) <= hi."""
    for k, sg in ((lo, 1), (hi, -1)):
        if len(poly) < 3: return []
        out = []; d = [sg * (f(p) - k) for p in poly]
        for m in range(len(poly)):
            p, q, dp, dq = poly[m], poly[(m + 1) % len(poly)], d[m], d[(m + 1) % len(poly)]
            if dp >= 0: out.append(p)
            if (dp >= 0) != (dq >= 0): out.append(p + (q - p) * (dp / (dp - dq)))
        poly = out
    return poly if len(poly) >= 3 else []


def _split(polys, f):
    """Each polygon cut along every line where f is a whole number."""
    out = []
    for poly in polys:
        vals = [f(p) for p in poly]; lo, hi = math.floor(min(vals)), math.ceil(max(vals))
        for k in range(lo, max(hi, lo + 1)):
            piece = _clip(poly, f, k, k + 1)
            if piece: out.append(piece)
    return out


def conform(v, at, idx, G, gx0, gn0, cell, q=16, clip=None):
    """Triangles (v: x, n, z, along; at: mat, across, width, info; idx) cut along the ground's creases and laid on it.
    Heights are rounded up to the bake's height step (1/q m), so a piece is never under the ground and never more than
    one step above it. along and across are carried through as the same linear functions of position. clip, a box
    (x0, n0, x1, n1), trims the pieces to a tile: a ribbon built past the tile's edge and trimmed on both sides meets its
    neighbour exactly along that edge, where square ends cut at the ribbon's own angle would leave a wedge of ground."""
    U = lambda p: (p[0] - gx0) / cell; V = lambda p: (p[1] - gn0) / cell
    vs, ats, ids, n = [], [], [], 0
    for t in np.asarray(idx).reshape(-1, 3):
        poly = [np.array([v[k, 0], v[k, 1], v[k, 3], at[k, 1]], float) for k in t]
        keep = at[t[0]]
        polys = [poly]
        if clip is not None:
            polys = [_clip(poly, lambda p: p[0], clip[0], clip[2])]; polys = [_clip(polys[0], lambda p: p[1], clip[1], clip[3])] if polys[0] else []
            if not polys or not polys[0]: continue
        for piece in _split(_split(_split(polys, U), V), lambda p: U(p) + V(p)):
            P = np.asarray(piece); m = len(P)
            z = np.array([math.ceil(grid_height(G, gx0, gn0, cell, p[0], p[1]) * q - 1e-6) / q for p in P])
            vs.append(np.column_stack([P[:, 0], P[:, 1], z, P[:, 2]]))
            a = np.tile(keep, (m, 1)).astype(float); a[:, 1] = np.clip(np.round(P[:, 3]), 0, 255); ats.append(a)
            ids.append(np.column_stack([np.full(m - 2, n), np.arange(1, m - 1) + n, np.arange(2, m) + n]).reshape(-1)); n += m
    if not vs: return np.empty((0, 4)), np.empty((0, 4)), np.empty(0, 'i8')
    return np.concatenate(vs), np.concatenate(ats), np.concatenate(ids)
