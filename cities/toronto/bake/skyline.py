"""Toronto's recognisable towers, built by hand from published dimensions and photos (our own work, no third-party
models), with the shape builders in tools/bake/solids.py. Read by tools/bake/bake.py with landmarks.py: each model
stands in for the buildings centred within its radius. Every model has levels of detail: pieces(x, n, ground, detail)
with detail 1.0 for the near tiles and 0.3 for the mid tiles; the far tiles get catalogue.far_pieces. A piece's tint
may be a look's name from bake.json. Budgets (test_skyline.py): 5,000, 1,500 and 200 triangles."""
import math, numpy as np
from shapely.geometry import Polygon, box, Point
from solids import lathe, loft, extrude, twist, stack, taper, TINT

def _at(v, x, n, g): v = np.asarray(v, float).copy(); v[:, 0] += x; v[:, 1] += n; v[:, 2] += g; return v

GRID = 17.0   # downtown's streets run 17 degrees west of true north; towers square to them turn by this much

def _turn(poly, deg): from shapely import affinity; return affinity.rotate(poly, deg, origin=(0, 0))

# ------------------------------------------------------------------------------------------- SkyTower, One Yonge
def skytower(x, n, g, detail=1.0):
    """351.8 m and 106 floors on a near-square plan about 36 m across, a 4 m-deep glass channel recessed up the middle of
    each face, narrowing slightly towards a flat crown. One silver glass look with white balcony bands."""
    a, c, d = 18.0, 3.0, 4.0                                           # half-width, half-channel width, channel depth
    q = [(a, -a), (a, -c), (a - d, -c), (a - d, c), (a, c), (a, a)]   # one face, east, with its channel
    ring = []
    for k in range(4): ring += [(px * math.cos(k * math.pi / 2) - pn * math.sin(k * math.pi / 2), px * math.sin(k * math.pi / 2) + pn * math.cos(k * math.pi / 2)) for px, pn in q[:-1]]
    base = np.asarray(_turn(Polygon(ring), GRID).exterior.coords)[:-1]
    v, t = loft([base, base * 0.9], [0, 351.8])                       # the same corners top and bottom keep the channels crisp
    return [(_at(v, x, n, g), t, 'glass', 'skytower-silver')]

# ------------------------------------------------------------------------------------------------- Aura, College Park
AURA = [(-13.1, 24.3), (-22.9, 21.2), (-7.8, -33.6), (19.8, -26.4), (11.8, 33.5), (-4.3, 27.0), (-6.3, 30.0), (-8.9, 30.3)]   # its drawn outline

def aura(x, n, g, detail=1.0):
    """271.9 m: the tower rises straight to 190 m, steps in to 240 m and narrows to a slim crown, in blue-green glass."""
    r = np.asarray(AURA)
    v, t = loft([r, r, r * 0.82, r * 0.5], [0, 190, 240, 271.9])
    return [(_at(v, x, n, g), t, 'glass', 'aura-glass')]

# ----------------------------------------------------------------------------------------- Cinesphere, Ontario Place
def cinesphere(x, n, g, detail=1.0):
    """The first permanent IMAX theatre: a white dome 37 m across standing on the water, its centre 8 m up."""
    R, c = 18.5, 8.0; z0 = math.sqrt(R * R - c * c)
    prof = [(z0, 0.0)] + [(R * math.cos(a), c + R * math.sin(a)) for a in np.linspace(math.asin(-c / R) + 0.2, math.pi / 2, max(4, round(10 * detail)))[1:-1]] + [(0.0, c + R)]
    prof = [(0.0, 0.0)] + prof
    v, t = lathe(prof, max(12, round(32 * detail)))
    return [(_at(v, x, n, g), t, 'structure', 'cinesphere-white')]

# ------------------------------------------------------------------------ Absolute World, Mississauga ("Marilyn Monroe")
ABS_S = [(-2.8, -20.5), (1.9, -20.6), (8.6, -17.1), (14.4, -6.2), (15.3, 0.0), (13.1, 11.1), (9.2, 17.0), (0.4, 21.0), (-4.6, 20.2), (-12.1, 13.6), (-15.2, 0.8), (-14.6, -6.9), (-11.3, -14.7)]
ABS_N = [(2.1, -16.5), (10.4, -11.3), (14.7, -6.3), (18.0, 3.1), (16.3, 10.8), (12.8, 14.5), (7.7, 16.8), (1.9, 16.8), (-4.4, 14.6), (-14.2, 5.5), (-16.9, -0.3), (-16.7, -9.0), (-13.8, -13.8), (-9.5, -16.7), (-4.3, -17.7)]

def absolute(plan, h, turn, floors):
    """oval floor plates turning floor by floor, wrapped in white balcony bands over blue-grey glass"""
    def pieces(x, n, g, detail=1.0):
        v, t = twist(Polygon(plan), 0, h, turn, floors, detail)
        return [(_at(v, x, n, g), t, 'glass', 'absolute-white-bands')]
    return pieces

# --------------------------------------------------------------------------------- M City M1 and M2, Mississauga
M1 = [(-9.1, 23.8), (-24.8, 5.0), (7.7, -23.9), (25.0, -4.2)]
M2 = [(4.6, 25.6), (-24.6, -10.7), (-6.3, -26.1), (23.8, 8.2)]

def dancing(plan, h, tiers=10, shift=3.0):
    """the "dancing" towers: groups of floors step side to side along the long side of the plan as the tower rises"""
    P = np.asarray(plan, float); e = [P[(i + 1) % 4] - P[i] for i in range(4)]; u = max(e, key=lambda d: np.hypot(*d)); u = u / np.hypot(*u)
    def pieces(x, n, g, detail=1.0):
        out, dz = [], h / tiers
        for k in range(tiers):
            o = u * shift * (0, 1, 0, -1)[k % 4]
            v, t = loft([P + o] * 2, [k * dz, (k + 1) * dz]); out.append((_at(v, x, n, g), t, 'glass', 'm-city-white'))
        return out
    return pieces

# ---------------------------------------------------------------------------- Exchange District EX1, Mississauga
def ex1(x, n, g, detail=1.0):
    """201 m: ten six-storey boxes, each a quarter turn from the one below and alternately black and white, under a
    magenta glass crown. Square to Mississauga City Centre's streets."""
    out, dz = [], 18.6
    for k in range(10):
        b = np.asarray(_turn(box(-16, -10, 16, 10), -35 + 90 * (k % 2)).exterior.coords)[:-1]
        v, t = loft([b, b], [k * dz, (k + 1) * dz]); out.append((_at(v, x, n, g), t, 'glass' if k % 2 == 0 else 'modern', 'ex1-black' if k % 2 == 0 else 'ex1-white'))
    c = np.asarray(_turn(box(-11, -7, 11, 7), -35).exterior.coords)[:-1]
    v, t = loft([c, c], [10 * dz, 201.0]); out.append((_at(v, x, n, g), t, 'glass', 'ex1-crown'))
    return out

# ----------------------------------------------------------------------------------- Pearson's control tower
def control_tower(x, n, g, detail=1.0):
    """65.5 m: a slim grey concrete shaft carrying a wider glass cab under a white cap."""
    k = max(12, round(24 * detail))
    shaft = lathe([(0, 0), (4.5, 0), (4.0, 52), (0, 52)], k)
    cab = lathe([(0, 52), (5.5, 52), (8.5, 56), (8.5, 61), (7.0, 62.5), (0, 62.5)], k)
    cap = lathe([(0, 62.5), (6.0, 62.5), (3.5, 64.5), (0.6, 65.5), (0, 65.5)], k)
    return [(_at(shaft[0], x, n, g), shaft[1], 'concrete', 'control-tower-concrete'), (_at(cab[0], x, n, g), cab[1], 'glass', 'control-tower-cab'),
            (_at(cap[0], x, n, g), cap[1], 'structure', 'control-tower-white')]

# ---------------------------------------------------------------------------------- Port Credit Lighthouse
def lighthouse(x, n, g, detail=1.0):
    """about 20 m: a white tapering octagonal tower, its gallery and lantern under a red roof."""
    v, t = lathe([(0, 0), (3.2, 0), (2.4, 14.5), (0, 14.5)], 8); w, u = lathe([(0, 14.5), (3.0, 14.5), (3.0, 15.0), (1.9, 15.0), (1.9, 17.5), (0, 17.5)], 8)
    r, q = lathe([(0, 17.5), (2.3, 17.5), (0, 20.0)], 8)
    return [(_at(v, x, n, g), t, 'structure', 'lighthouse-white'), (_at(w, x, n, g), u, 'glass', 'lighthouse-white'), (_at(r, x, n, g), q, 'structure', 'lighthouse-red')]

# ------------------------------------------------------------------------------------- Festival Tower A, Vaughan
def festival_a(x, n, g, detail=1.0):
    """187.6 m and 59 floors: a slab whose white balcony bands ripple, groups of floors stepping in and out."""
    b = np.asarray(_turn(box(-21, -11, 21, 11), GRID).exterior.coords)[:-1]; side = np.array([-math.sin(math.radians(GRID)), math.cos(math.radians(GRID))])
    out, tiers = [], 12; dz = 187.6 / tiers
    for k in range(tiers):
        o = side * 1.6 * (0, 1, 0, -1)[k % 4]
        v, t = loft([b + o] * 2, [k * dz, (k + 1) * dz]); out.append((_at(v, x, n, g), t, 'glass', 'festival-white-bands'))
    return out

# ---------------------------------------------------------------------------- David Dunlap Observatory, Richmond Hill
def dunlap(x, n, g, detail=1.0):
    """the great white dome of Canada's largest telescope (1935): a drum about 20 m across under a hemisphere, 22 m tall."""
    k = max(16, round(32 * detail)); R = 10.5
    prof = [(0, 0), (10.0, 0), (10.0, 11.5)] + [(R * math.cos(a), 11.5 + R * math.sin(a)) for a in np.linspace(0, math.pi / 2, max(4, round(8 * detail)))[1:-1]] + [(0, 22.0)]
    v, t = lathe(prof, k)
    return [(_at(v, x, n, g), t, 'structure', 'observatory-white')]

# -------------------------------------------------------------------------------- Vaughan City Hall's clock tower
def vaughan_tower(x, n, g, detail=1.0):
    """the slender copper-brown clock tower that is Vaughan's emblem, 39.6 m tall, beside the hall."""
    b = np.asarray(_turn(box(-3.5, -4.5, 3.5, 4.5), GRID).exterior.coords)[:-1]
    v, t = loft([b, b], [0, 39.6])
    return [(_at(v, x, n, g), t, 'modern', 'vaughan-clock-tower')]

# ------------------------------------------------------------------------------- Ismaili Centre's glass roof
def ismaili_roof(x, n, g, detail=1.0):
    """the faceted frosted-glass roof over the prayer hall: a pyramid about 32 m square, its apex 25 m up."""
    b = np.asarray(_turn(box(-16, -16, 16, 16), GRID).exterior.coords)[:-1]
    v, t = loft([b, b * 0.06], [12.0, 25.0])
    return [(_at(v, x, n, g), t, 'glass', 'ismaili-glass')]

# ------------------------------------------------------------------------------------ Humber Bay Arch Bridge
def _tube(pts, side, r):
    """a chain of square-section boxes through 3D points, each section standing in the plane of `side` and vertical"""
    up = np.array([0, 0, 1.0]); V, I = [], []
    for k in range(len(pts) - 1):
        ring = lambda p: [p + side * a * r + up * b * r for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        o = len(V); V += ring(pts[k]) + ring(pts[k + 1])
        for i in range(4): j = (i + 1) % 4; I += [o + i, o + j, o + 4 + i, o + j, o + 4 + j, o + 4 + i]
        I += [o, o + 2, o + 1, o, o + 3, o + 2, o + 4, o + 5, o + 6, o + 4, o + 6, o + 7]
    return np.asarray(V), np.asarray(I)

# the drawn deck, from its OSM line: 131 m from 43.63234,-79.47087 to 43.63134,-79.47172
HUMBER_AXIS = np.array([-68.5, -111.0]) / np.hypot(-68.5, -111.0)

def humber_arches(x, n, g, detail=1.0):
    """two white steel arches 100 m across, leaning together over the deck to 21.3 m above the water."""
    u = np.array([*HUMBER_AXIS, 0.0]); side = np.array([-HUMBER_AXIS[1], HUMBER_AXIS[0], 0.0]); out = []
    for sgn in (-1, 1):
        pts = []
        for s_ in np.linspace(-52, 52, max(8, round(18 * detail))):
            z = 3.0 + 17.6 * (1 - (s_ / 52) ** 2); off = sgn * (4.5 - 3.2 * (z - 3.0) / 17.6)
            pts.append(u * s_ + side * off + np.array([0, 0, z]))
        v, t = _tube(pts, side, 0.7); out.append((_at(v, x, n, g), t, 'structure', 'humber-arch-white'))
    return out

MODELS = [
    dict(name='SkyTower at Pinnacle One Yonge', lat=43.64333, lon=-79.375, radius=12.0, lod=True, pieces=skytower),
    dict(name='Aura', lat=43.65935, lon=-79.38280, radius=8.0, outline=AURA, lod=True, pieces=aura),
    dict(name='Cinesphere', lat=43.62776, lon=-79.41817, radius=20.0, lod=True, pieces=cinesphere),
    dict(name='Absolute World South', lat=43.59447, lon=-79.63511, radius=8.0, outline=ABS_S, lod=True, pieces=absolute(ABS_S, 175.6, 209, 56)),
    dict(name='Absolute World North', lat=43.59493, lon=-79.63572, radius=8.0, outline=ABS_N, lod=True, pieces=absolute(ABS_N, 157.9, 200, 50)),
    dict(name='M City M1', lat=43.58459, lon=-79.64486, radius=8.0, outline=M1, lod=True, pieces=dancing(M1, 199.2)),
    dict(name='M City M2', lat=43.58386, lon=-79.64412, radius=8.0, outline=M2, lod=True, pieces=dancing(M2, 200.0)),
    dict(name='Exchange District EX1', lat=43.5907, lon=-79.63975, radius=10.0, lod=True, pieces=ex1),
    dict(name='Toronto Pearson Control Tower', lat=43.67524, lon=-79.62929, radius=1.0, lod=True, pieces=control_tower),
    dict(name='Port Credit Lighthouse', lat=43.55032, lon=-79.58685, radius=7.0, lod=True, pieces=lighthouse),
    dict(name='Festival Tower A', lat=43.7918, lon=-79.53273, radius=12.0, lod=True, pieces=festival_a),
    dict(name='David Dunlap Observatory', lat=43.86236, lon=-79.42231, radius=13.0, lod=True, pieces=dunlap),
    dict(name='Vaughan City Hall', lat=43.85561, lon=-79.50757, radius=0.5, lod=True, pieces=vaughan_tower),
    dict(name='Ismaili Centre Toronto', lat=43.72382, lon=-79.33335, radius=0.5, lod=True, pieces=ismaili_roof),
    dict(name='Humber Bay Arch Bridge', lat=43.63184, lon=-79.471295, radius=0.5, lod=True, pieces=humber_arches, far=lambda x, n, g: []),
]
