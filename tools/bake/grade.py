"""Runways graded to an even slope.

The elevation data dips by a metre or two across runways (drainage ditches beside them, survey noise), and a runway laid
on it rose and fell with it. A real runway is graded smooth, so each one is: the ground along it is set to the straight
line that best fits the natural ground along its centre line, level across its width and a shoulder each side, and blends
back into the natural ground beyond. Everything drawn on the ground then follows the graded ground."""
import math, numpy as np


def _bil(G, gx0, gn0, cell, x, n):
    fx = np.clip((x - gx0) / cell, 0, G.shape[1] - 1.001); fn = np.clip((n - gn0) / cell, 0, G.shape[0] - 1.001)
    i, j = fx.astype(int), fn.astype(int); a, b = fx - i, fn - j
    return (G[j, i] * (1 - a) + G[j, i + 1] * a) * (1 - b) + (G[j + 1, i] * (1 - a) + G[j + 1, i + 1] * a) * b


def grade(G, gx0, gn0, cell, runways, shoulder=30.0, blend=60.0):
    """G (rows north, columns east, a corner every `cell` m from (gx0, gn0)) with each runway graded. A runway is
    (centre line as [[x, n], ...], width in metres); it is taken as straight from its first point to its last."""
    G0 = np.asarray(G, 'f8'); acc = np.zeros_like(G0); qsum = np.zeros_like(G0); wmax = np.zeros_like(G0)
    R = []
    for line, width in runways:
        p0, p1 = np.asarray(line[0], 'f8'), np.asarray(line[-1], 'f8'); L = float(np.hypot(*(p1 - p0)))
        if L >= cell: R.append((p0, (p1 - p0) / L, L, width))
    if not R: return np.asarray(G).copy()
    # one straight line per runway, fitted to the natural ground along its centre line, all together so that runways
    # which cross meet at the same height
    rows, rhs = [], []
    for i, (p0, u, L, _) in enumerate(R):
        s = np.arange(0, L + 1e-9, cell / 2); c = p0 + np.outer(s, u)
        A = np.zeros((len(s), 2 * len(R))); A[:, 2 * i] = 1; A[:, 2 * i + 1] = s
        rows.append(A); rhs.append(_bil(G0, gx0, gn0, cell, c[:, 0], c[:, 1]))
    big = 1e3 * math.sqrt(max(len(r) for r in rhs))
    for i in range(len(R)):
        for j in range(i + 1, len(R)):
            (a0, au, aL, _), (b0, bu, bL, _) = R[i], R[j]; den = au[0] * bu[1] - au[1] * bu[0]
            if abs(den) < 1e-6: continue
            d = b0 - a0; si = (d[0] * bu[1] - d[1] * bu[0]) / den; sj = (d[0] * au[1] - d[1] * au[0]) / den
            if not (0 <= si <= aL and 0 <= sj <= bL): continue
            A = np.zeros((1, 2 * len(R))); A[0, 2 * i], A[0, 2 * i + 1], A[0, 2 * j], A[0, 2 * j + 1] = big, big * si, -big, -big * sj
            rows.append(A); rhs.append(np.zeros(1))
    fit = np.linalg.lstsq(np.vstack(rows), np.concatenate(rhs), rcond=None)[0]
    for i, (p0, u, L, width) in enumerate(R):
        v = np.array([-u[1], u[0]]); z0, k = fit[2 * i], fit[2 * i + 1]; p1 = p0 + u * L
        # the cells this runway can touch
        reach = width / 2 + shoulder + blend; pts = np.array([p0, p1])
        lo = np.floor((pts.min(0) - reach - np.array([gx0, gn0])) / cell).astype(int); hi = np.ceil((pts.max(0) + reach - np.array([gx0, gn0])) / cell).astype(int)
        i0, j0 = max(lo[0], 0), max(lo[1], 0); i1, j1 = min(hi[0], G0.shape[1] - 1), min(hi[1], G0.shape[0] - 1)
        if i0 > i1 or j0 > j1: continue
        I, J = np.meshgrid(np.arange(i0, i1 + 1), np.arange(j0, j1 + 1)); X, N = gx0 + I * cell, gn0 + J * cell
        sa = (X - p0[0]) * u[0] + (N - p0[1]) * u[1]; da = np.abs((X - p0[0]) * v[0] + (N - p0[1]) * v[1])
        # distance outside the graded core: the runway, its shoulders and the same beyond each end
        es = np.maximum(np.maximum(-shoulder - sa, sa - L - shoulder), 0); ed = np.maximum(da - width / 2 - shoulder, 0)
        e = np.hypot(es, ed); t = np.clip(1 - e / blend, 0, 1); w = t * t * (3 - 2 * t)
        target = z0 + k * np.clip(sa, 0, L)
        # where runways overlap, each counts by how near its centre line is, so each centre line keeps its own slope
        q = w / (da + 5) ** 2; sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
        acc[sl] += q * (target - G0[sl]); qsum[sl] += q; wmax[sl] = np.maximum(wmax[sl], w)
    out = G0 + np.where(qsum > 0, wmax * acc / np.where(qsum > 0, qsum, 1), 0)
    return out.astype(np.asarray(G).dtype)


def runway_lines(items, default_width=45.0, min_width=30.0):
    """OpenStreetMap aeroway lines (geometry, kind, ref, width) as one (ends, width) per runway: the pieces of a runway,
    grouped by its ref (e.g., "05/23"), become the straight line between its two furthest points. Merging them by shape
    instead would split each runway where another crosses it."""
    groups = {}
    for k, (g, kind, ref, w) in enumerate(items):
        if kind != 'runway': continue
        c = np.asarray(g.coords if hasattr(g, 'coords') else g, 'f8')[:, :2]
        wd = float(w) if str(w).replace('.', '').isdigit() else None
        # pieces with the same ref join a runway only where they touch it (two airports can both have a 06/24)
        runs = groups.setdefault(ref or f'#{k}', [])
        near = [r for r in runs if min(np.hypot(*(a - b)) for a in (c[0], c[-1]) for p in r[0] for b in (p[0], p[-1])) < 100]
        merged = ([c] + [p for r in near for p in r[0]], [wd] + [x for r in near for x in r[1]])
        runs[:] = [r for r in runs if all(r is not q for q in near)] + [merged]
    out = []
    for cs, ws in (r for runs in groups.values() for r in runs):
        c = np.concatenate(cs); m = c.mean(0); u = np.linalg.svd(c - m, full_matrices=False)[2][0]; s = (c - m) @ u
        known = [w for w in ws if w is not None]
        out.append((np.array([c[s.argmin()], c[s.argmax()]]), max(max(known) if known else default_width, min_width)))
    return out
