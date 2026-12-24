"""Building geometry the bake shares and tests apart from bake.py (which runs as it loads): the height byte, building
parts and their roofs, bridge decks at their level, and hand-built landmarks. Coordinates are local metres: x east,
n north, z up."""
import math, numpy as np

def hbyte(h):
    """A building's height in one byte: exact to 200 m, then 4 m steps to 420 m. The shader decodes it the same way."""
    h = max(0.0, float(h))
    return int(min(255, round(h) if h <= 200 else 200 + (h - 200) // 4))   # floor above 200, so a roof is never under its byte

import re, shapely, shapely.affinity, mapbox_earcut as earcut
from shapely.geometry.polygon import orient

# ---------------------------------------------------------------------------------------------------- extrusion
def extrude(p, z0, z1, below=4.0):
    """walls and a lid for a polygon (holes kept), from z0 − below to z1"""
    ext = [np.asarray(orient(p).exterior.coords)[:-1, :2]] + [np.asarray(r.coords)[:-1, :2] for r in orient(p).interiors]
    V, I, n = [], [], 0
    for r in ext:
        k = len(r); V.append(np.column_stack([r, np.full(k, z0 - below)])); V.append(np.column_stack([r, np.full(k, z1)])); j = (np.arange(k) + 1) % k; a = np.arange(k)
        I.append(np.column_stack([n + a, n + j, n + k + a, n + j, n + k + j, n + k + a])); n += 2 * k
    v = np.concatenate(ext); t = earcut.triangulate_float64(v, np.cumsum([len(r) for r in ext]).astype('u4')).reshape(-1, 3)
    if len(t):
        A = v[t]; cr = (A[:, 1, 0] - A[:, 0, 0]) * (A[:, 2, 1] - A[:, 0, 1]) - (A[:, 1, 1] - A[:, 0, 1]) * (A[:, 2, 0] - A[:, 0, 0]); t = np.where((cr < 0)[:, None], t[:, ::-1], t)
        V.append(np.column_stack([v, np.full(len(v), z1)])); I.append(t + n)
    return np.concatenate(V), np.concatenate([x.reshape(-1) for x in I])

# ---------------------------------------------------------------------------------------------------- building parts
def num(v):
    """'12', '12.5 m', '40 ft' -> metres, or None"""
    m = re.match(r'\s*(-?\d+(?:\.\d+)?)\s*(m|ft|\')?\s*$', str(v or ''))
    if not m: return None
    x = float(m.group(1)); return x * 0.3048 if m.group(2) in ('ft', "'") else x

FLOOR = 3.2
def part_levels(tags):
    """(base, top) in metres above the ground from height/min_height or levels, or None when the part has no height"""
    top = num(tags.get('height'))
    if top is None and num(tags.get('building:levels')) is not None: top = num(tags['building:levels']) * FLOOR
    if top is None: return None
    base = num(tags.get('min_height'))
    if base is None: base = (num(tags.get('building:min_level')) or 0) * FLOOR
    return (float(base), float(top)) if top > base else None

def parts_cover(footprint, polys, share=0.85):
    """do a building's parts cover most of its footprint? If not, it keeps its own extrusion"""
    if footprint.area <= 0: return False
    return shapely.union_all(polys).intersection(footprint).area >= share * footprint.area

def parts_usable(parts, h):
    """draw a building as its parts only if every part has a height and together they reach most of the building's height"""
    if not parts or any(t is None for _, _, t in parts): return False
    return h is None or max(t for _, _, t in parts) >= 0.8 * h

def _floor(poly, z):
    """a downward-facing cap at height z"""
    V, I = extrude(poly, z, z, 0.0); k = len(V); t = I.reshape(-1, 3)
    lid = t[t.min(1) >= 0]; caps = [tri for tri in lid if np.allclose(V[tri][:, 2], z)]
    return V, np.array([tri[::-1] for tri in caps]).reshape(-1)

def _rings(outline, cx, cn, scales, zs):
    """rings of the outline scaled toward the centre, joined, with a point at the top"""
    k = len(outline); V, I = [], []
    for s, z in zip(scales, zs): V.append(np.column_stack([cx + (outline[:, 0] - cx) * s, cn + (outline[:, 1] - cn) * s, np.full(k, z)]))
    a = np.arange(k); j = (a + 1) % k
    for r in range(len(scales) - 1): n = r * k; I.append(np.column_stack([n + a, n + j, n + k + a, n + j, n + k + j, n + k + a]).reshape(-1))
    return np.concatenate(V), np.concatenate(I) if I else np.zeros(0, int)

def part_solid(poly, base, top, roof='flat', roof_h=None, floor=None, below=None):
    """A building part from base to top with its roof (flat, skillion, pyramidal, dome; others flat), inside its outline.
    A part that starts above the ground gets a floor; one on the ground reaches a little below it."""
    poly = orient(poly); floor = base > 1.0 if floor is None else floor; below = (0.0 if floor else 4.0) if below is None else below
    height = top - base; o = np.asarray(poly.exterior.coords)[:-1, :2]; c = poly.representative_point() if not poly.centroid.within(poly) else poly.centroid
    rh = roof_h if roof_h else min(height * 0.5, math.sqrt(poly.area) * 0.5)
    Vs, Is = [], []
    def put(V, I): Is.append(np.asarray(I).reshape(-1) + sum(len(v) for v in Vs)); Vs.append(V)
    if roof in ('pyramidal', 'dome') and height > 1:
        eave = top - rh
        W, Iw = extrude(poly, base, eave, below); keep = [tri for tri in Iw.reshape(-1, 3) if not np.allclose(W[tri][:, 2], eave)]; put(W, np.array(keep).reshape(-1))
        if roof == 'pyramidal': scales, zs = [1.0, 0.0], [eave, top]
        else: u = np.linspace(0, 1, 7); scales, zs = list(np.cos(u * math.pi / 2)), list(eave + rh * np.sin(u * math.pi / 2))
        put(*_rings(o, c.x, c.y, scales, zs))
    elif roof == 'skillion' and height > 1:
        r = shapely.minimum_rotated_rectangle(poly); rc = np.asarray(r.exterior.coords)[:4]; e1, e2 = rc[1] - rc[0], rc[2] - rc[1]
        d = e1 if np.hypot(*e1) < np.hypot(*e2) else e2; d = d / np.hypot(*d); pr = o @ d; f = (pr - pr.min()) / max(pr.max() - pr.min(), 1e-6)
        z = top - rh * f; k = len(o); a = np.arange(k); j = (a + 1) % k
        V = np.vstack([np.column_stack([o, np.full(k, base - below)]), np.column_stack([o, z])])
        I = [np.column_stack([a, j, k + a, j, k + j, k + a]).reshape(-1)]
        t = earcut.triangulate_float64(o, np.array([k], 'u4')).reshape(-1, 3)
        A = o[t]; cr = (A[:, 1, 0] - A[:, 0, 0]) * (A[:, 2, 1] - A[:, 0, 1]) - (A[:, 1, 1] - A[:, 0, 1]) * (A[:, 2, 0] - A[:, 0, 0]); t = np.where((cr < 0)[:, None], t[:, ::-1], t)
        I.append((t + k).reshape(-1)); put(V, np.concatenate(I))
    else:
        put(*extrude(poly, base, top, below))
    if floor: put(*_floor(poly, base))
    return np.vstack(Vs), np.concatenate(Is)

# ---------------------------------------------------------------------------------------------------- materials
TINT = {'goldglass': 10, 'titanium': 11, 'metal': 12, 'darkglass': 13, 'concrete': 14, 'stadium': 15, 'sandstone': 16, 'screen': 17}
NAMED = {'black': '#000000', 'white': '#ffffff', 'grey': '#808080', 'gray': '#808080', 'silver': '#c0c0c0', 'gold': '#ffd700',
         'blue': '#0000ff', 'darkgrey': '#404040', 'darkgray': '#404040', 'lightgrey': '#d3d3d3', 'brown': '#8b4513', 'red': '#ff0000'}
def _rgb(c):
    c = NAMED.get(str(c).strip().lower(), str(c).strip())
    m = re.fullmatch(r'#?([0-9a-fA-F]{6})', c)
    return tuple(int(m.group(1)[i:i + 2], 16) / 255 for i in (0, 2, 4)) if m else None
def part_material(tags):
    """(style, tint) for a part from building:material and building:colour, or None to keep the building's own"""
    mat = str(tags.get('building:material', '')).lower(); rgb = _rgb(tags.get('building:colour', ''))
    if not mat and not rgb: return None
    if rgb:
        import colorsys; h, l, s = colorsys.rgb_to_hls(*rgb); h *= 360
        if s > 0.5 and 35 <= h <= 60 and l > 0.3: return ('glass', TINT['goldglass'])
        if s > 0.4 and 180 <= h <= 250 and mat != 'glass': return ('structure', TINT['titanium'])   # blue glass stays glass
        if l < 0.22: return ('glass', TINT['darkglass'])
    if mat == 'glass': return ('glass', 0)
    if mat in ('metal', 'steel', 'aluminium', 'aluminum'): return ('structure', TINT['metal'])
    if mat == 'concrete': return ('concrete', 0)                       # windows kept; the bare tint is for hand-built models
    return None

# ---------------------------------------------------------------------------------------------------- bridge levels
LEVEL, GRADE = 6.0, 0.06
def level_profile(s, ground, level, z_start=None, z_end=None):
    """A bridge deck along its length s: `level` × 6 m above the ground, easing from or to the deck height of the road it
    meets at either end (None: nothing to meet there), up or down, at no more than a 6 % grade. The ends are pinned: a
    bridge too short to ease within the grade is a straight ramp between its ends rather than a step."""
    s, ground = np.asarray(s, float), np.asarray(ground, float); z = ground + level * LEVEL
    ends = [(e, s - s[0], 0) for e in [z_start] if e is not None] + [(e, s[-1] - s, -1) for e in [z_end] if e is not None]
    for e, d, i in ends:                                      # climbing to a higher deck first, then coming down to lower roads
        if e > z[i]: z = np.maximum(z, e - GRADE * d)
    for e, d, i in ends:
        if e <= z[i]: z = np.minimum(z, e + GRADE * d)
    if z_start is not None and z_end is not None and (abs(z[0] - z_start) > 0.05 or abs(z[-1] - z_end) > 0.05):
        z = z_start + (z_end - z_start) * (s - s[0]) / max(s[-1] - s[0], 1e-6)
    return np.maximum(z, ground + 0.3)

def joint_height(ground, levels, ground_road):
    """where roads meet: at ground level if any road there runs on the ground, else at the highest bridge's level"""
    if ground_road: return float(ground)
    return float(ground) + max(levels) * LEVEL if levels else None

# ---------------------------------------------------------------------------------------------------- landmark models
def residual(footprint, model):
    """what of a building a hand-built model (x, n, radius, outline) does not cover, if enough to keep, else None"""
    from shapely.geometry import Point, Polygon
    mx, mn, r = model[:3]; cover = Point(mx, mn).buffer(max(r, 0.01), 32)
    if len(model) > 3 and model[3] is not None: cover = cover.union(shapely.affinity.translate(Polygon(model[3]), mx, mn))
    rest = footprint.difference(cover)
    return rest if rest.area > max(250.0, 0.1 * footprint.area) else None

def replaces(models, x, n):
    """does a hand-built model stand where a building centred at (x, n) is? Models are (x, n, radius) or
    (x, n, radius, outline) with the outline relative to the model's centre; either one counts."""
    from shapely.geometry import Point, Polygon
    for m in models:
        mx, mn, r = m[:3]
        if math.hypot(x - mx, n - mn) <= r: return True
        if len(m) > 3 and m[3] is not None and Polygon(m[3]).contains(Point(x - mx, n - mn)): return True
    return False

def _cap(ring, z, up):
    t = earcut.triangulate_float64(np.asarray(ring, float), np.array([len(ring)], 'u4')).reshape(-1, 3)
    A = np.asarray(ring)[t]; cr = (A[:, 1, 0] - A[:, 0, 0]) * (A[:, 2, 1] - A[:, 0, 1]) - (A[:, 1, 1] - A[:, 0, 1]) * (A[:, 2, 0] - A[:, 0, 0])
    t = np.where(((cr < 0) == up)[:, None], t[:, ::-1], t); return t

def loft(rings, zs):
    """a closed solid through outlines (each counter-clockwise, all the same length) stacked at heights zs"""
    k = len(rings[0]); V = np.vstack([np.column_stack([np.asarray(r, float), np.full(k, z)]) for r, z in zip(rings, zs)])
    a = np.arange(k); j = (a + 1) % k; I = []
    for r in range(len(rings) - 1): n = r * k; I.append(np.column_stack([n + a, n + j, n + k + a, n + j, n + k + j, n + k + a]).reshape(-1))
    I.append(_cap(rings[0], zs[0], False).reshape(-1)); I.append((_cap(rings[-1], zs[-1], True) + (len(rings) - 1) * k).reshape(-1))
    return V, np.concatenate(I)

def _ring(p):
    """a polygon's outline, counter-clockwise, without the closing point"""
    return np.asarray(orient(p).exterior.coords)[:-1, :2]

def twist(plan, z0, z1, turn, floors, detail=1.0):
    """a tower whose floor plate turns by `turn` degrees (counter-clockwise) about its centre from bottom to top, as
    `floors` slabs; detail below 1 uses fewer slabs (at least 6) for the distant versions"""
    r = _ring(plan); c = np.asarray(plan.centroid.coords[0]); f = max(6, round(floors * detail))
    rings = []
    for k in range(f + 1):
        a = math.radians(turn * k / f); R = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
        rings.append((r - c) @ R.T + c)
    return loft(rings, np.linspace(z0, z1, f + 1))

def stack(tiers):
    """a setback tower: tiers [(plan, z0, z1)] from the bottom up, each a closed prism"""
    V, I, n = [], [], 0
    for p, z0, z1 in tiers:
        v, i = loft([_ring(p)] * 2, [z0, z1]); V.append(v); I.append(i + n); n += len(v)
    return np.vstack(V), np.concatenate(I)

def _resample(p, k):
    """k points evenly along a polygon's outline, from the vertex at the smallest angle counter-clockwise from east"""
    r = _ring(p); c = np.asarray(p.centroid.coords[0]); a = np.mod(np.arctan2(r[:, 1] - c[1], r[:, 0] - c[0]), 2 * math.pi)
    r = np.roll(r, -int(np.argmin(a)), axis=0); seg = np.vstack([r, r[:1]]); d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(seg, axis=0).T))])
    s = np.linspace(0, d[-1], k, endpoint=False)
    return np.column_stack([np.interp(s, d, seg[:, 0]), np.interp(s, d, seg[:, 1])])

def taper(plan0, plan1, z0, z1, detail=1.0, k=48):
    """one outline at z0 blended into another at z1; detail below 1 uses fewer points round them (at least 8)"""
    n = max(8, round(k * detail)); return loft([_resample(plan0, n), _resample(plan1, n)], [z0, z1])

def lathe(profile, n=32, cx=0.0, cn=0.0):
    """a closed solid of revolution about (cx, cn): profile [(radius, z)] from the bottom centre round to the top centre"""
    ang = np.linspace(0, 2 * math.pi, n, endpoint=False); V, idx = [], []
    for r, z in profile:
        if r == 0: idx.append([len(V)]); V.append((cx, cn, z))
        else: idx.append(list(range(len(V), len(V) + n))); V.extend((cx + r * math.cos(a), cn + r * math.sin(a), z) for a in ang)
    I = []
    for A, Bv in zip(idx, idx[1:]):
        if len(A) == 1 and len(Bv) == 1: continue
        for j in range(n):
            j2 = (j + 1) % n
            if len(A) == 1: I += [A[0], Bv[j2], Bv[j]]
            elif len(Bv) == 1: I += [A[j], A[j2], Bv[0]]
            else: I += [A[j], A[j2], Bv[j], A[j2], Bv[j2], Bv[j]]
    return np.array(V, float), np.array(I, int)

def joins(coords, q, tol=1.0):
    """does a road join another's end at q? Joined ways share a node there; a road passing underneath does not."""
    c = np.asarray(coords, float)[:, :2]; return bool(len(c) and (np.hypot(c[:, 0] - q[0], c[:, 1] - q[1]) <= tol).any())

# ---------------------------------------------------------------------------------------------------- trees
# A tree's last number in the tile is group × 1000 + height in decimetres; group 0 is a tree of unknown kind (as before).
TREE = {'unknown': 0, 'broad': 1, 'oak': 2, 'airy': 3, 'columnar': 4, 'spruce': 5, 'pine': 6, 'flowering': 7}
def tree_code(group, h):
    return int(group) * 1000 + int(np.clip(round(h * 10), 20, 350))
