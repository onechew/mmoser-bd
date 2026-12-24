"""Tests for solids.py. Run: .geo/venv-world/bin/python tools/bake/test_solids.py"""
import sys, math, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import solids as S

def test_hbyte():
    assert [S.hbyte(h) for h in (0, 120, 200, 202, 204, 207, 292, 420, 900)] == [0, 120, 200, 200, 201, 201, 223, 255, 255]

from shapely.geometry import Polygon, Point
SQ = Polygon([(0, 0), (40, 0), (40, 20), (0, 20)])
def inside(V, poly, tol=0.01):
    b = poly.buffer(tol); return all(b.contains(Point(x, n)) for x, n, _ in V)

def test_part_levels():
    assert S.part_levels({'height': '120', 'min_height': '30 m'}) == (30.0, 120.0)
    assert S.part_levels({'building:levels': '10', 'building:min_level': '2'}) == (6.4, 32.0)
    assert S.part_levels({'building:part': 'yes'}) is None

def test_flat_part_spans_base_to_top():
    V, t = S.part_solid(SQ, 30, 120, 'flat')
    assert abs(V[:, 2].min() - 30) < 1e-6 and abs(V[:, 2].max() - 120) < 1e-6 and inside(V, SQ) and len(t) % 3 == 0

def test_pyramid_apex_over_centre():
    V, t = S.part_solid(SQ, 0, 50, 'pyramidal')
    i = int(np.argmax(V[:, 2])); assert abs(V[i, 2] - 50) < 1e-6 and abs(V[i, 0] - 20) < 0.5 and abs(V[i, 1] - 10) < 0.5 and inside(V, SQ)

def test_dome_reaches_top_inside_footprint():
    c = Point(0, 0).buffer(100, 32); V, t = S.part_solid(c, 0, 86, 'dome')
    assert abs(V[:, 2].max() - 86) < 1e-6 and inside(V, c, 0.5)

def test_skillion_slopes_within_part():
    V, t = S.part_solid(SQ, 10, 40, 'skillion')
    tops = V[V[:, 2] > 10.01]; assert abs(tops[:, 2].max() - 40) < 1e-6 and tops[:, 2].min() >= 10 and tops[:, 2].min() < 40 and inside(V, SQ)

def test_raised_part_is_closed_underneath():
    V, t = S.part_solid(SQ, 330, 370, 'flat')
    T = V[np.asarray(t).reshape(-1, 3)]; under = [k for k in T if np.allclose(k[:, 2], 330)]
    assert under, 'a part that starts high up needs a floor'

def test_parts_usable():
    P = [(SQ, 0, 100), (SQ, 100, 200)]
    assert S.parts_usable(P, 210) and not S.parts_usable(P, 300) and not S.parts_usable(P + [(SQ, 0, None)], 200) and S.parts_usable(P, None)

def test_part_material():
    assert S.part_material({'building:material': 'glass', 'building:colour': '#FFD700'}) == ('glass', S.TINT['goldglass'])
    assert S.part_material({'building:material': 'glass', 'building:colour': '#ADD8E6'}) == ('glass', 0)
    assert S.part_material({'building:material': 'concrete'}) == ('concrete', 0)
    assert S.part_material({'building:material': 'metal', 'building:colour': '#1e90ff'}) == ('structure', S.TINT['titanium'])
    assert S.part_material({'building:material': 'metal', 'building:colour': '#c0c0c0'}) == ('structure', S.TINT['metal'])
    assert S.part_material({'building:colour': 'black', 'building:material': 'glass'}) == ('glass', S.TINT['darkglass'])
    assert S.part_material({}) is None

def test_tints_are_new():
    assert len(set(S.TINT.values())) == len(S.TINT) and not set(S.TINT.values()) & {0, 1, 2, 3, 5, 6, 9}

def test_level_deck_ramps_to_the_ground():
    s = np.linspace(0, 600, 121); g = np.zeros_like(s); z = S.level_profile(s, g, 3, 0.0, None)
    assert abs(z[60] - 18) < 0.5 and abs(z[0]) < 0.5 and np.max(np.abs(np.diff(z) / np.diff(s))) <= 0.061

def test_level_deck_without_lower_neighbours_stays_up():
    s = np.linspace(0, 300, 61); z = S.level_profile(s, np.full_like(s, 80.0), 3, None, None)
    assert np.allclose(z, 98.0)

def test_short_ramp_climbs_as_high_as_it_can():
    s = np.linspace(0, 100, 21); z = S.level_profile(s, np.zeros_like(s), 3, 0.0, 0.0)
    assert abs(z[0]) < 0.5 and abs(z[-1]) < 0.5 and 2.5 < z.max() <= 3.05

def test_ramp_climbs_to_a_higher_deck():
    s = np.linspace(0, 400, 81); z = S.level_profile(s, np.zeros_like(s), 1, 0.0, 18.0)
    assert abs(z[0]) < 0.5 and abs(z[-1] - 18) < 0.5 and np.max(np.abs(np.diff(z) / np.diff(s))) <= 0.061

def test_model_replaces_only_buildings_centred_under_it():
    M = [(0.0, 0.0, 110.0), (1000.0, 0.0, 40.0)]
    assert S.replaces(M, 50, 50) and S.replaces(M, 1030, 0) and not S.replaces(M, 120, 0) and not S.replaces(M, 1000, 45)

def closed(I):
    """every edge of a closed surface is shared by exactly two triangles"""
    from collections import Counter
    t = np.asarray(I).reshape(-1, 3); e = Counter(tuple(sorted(p)) for a, b, c in t for p in ((a, b), (b, c), (c, a)))
    return all(v == 2 for v in e.values())

def test_lathe_is_closed_and_follows_its_profile():
    V, I = S.lathe([(0, 0), (10, 0), (12, 5), (8, 9), (0, 9)], 24)
    assert closed(I) and abs(V[:, 2].max() - 9) < 1e-9 and abs(np.hypot(V[:, 0], V[:, 1]).max() - 12) < 1e-6

def test_loft_is_closed():
    sq = lambda r: np.array([[-r, -r], [r, -r], [r, r], [-r, r]], float)
    V, I = S.loft([sq(10), sq(8), sq(3)], [0, 50, 120])
    assert closed(I) and abs(V[:, 2].max() - 120) < 1e-9 and abs(V[V[:, 2] > 119][:, 0].max() - 3) < 1e-9

def test_model_with_an_outline_replaces_what_lies_inside_it():
    L = [(500.0, 0.0, 10.0, [[-200, -20], [200, -20], [200, 20], [-200, 20]])]
    assert S.replaces(L, 650, 5) and not S.replaces(L, 500, 60)

def test_parts_must_cover_the_footprint():
    big = Polygon([(0, 0), (200, 0), (200, 200), (0, 200)]); small = Polygon([(0, 0), (40, 0), (40, 40), (0, 40)])
    assert not S.parts_cover(big, [small]) and S.parts_cover(big, [big.buffer(-2), small])

def test_joint_height():
    assert S.joint_height(10.0, [3, 1], ground_road=True) == 10.0
    assert S.joint_height(10.0, [3, 1], ground_road=False) == 10.0 + 3 * S.LEVEL
    assert S.joint_height(10.0, [], ground_road=False) is None

def test_short_bridge_pinned_at_both_ends_has_no_step():
    s = np.linspace(0, 60, 13); z = S.level_profile(s, np.zeros_like(s), 3, 18.0, 0.0)
    assert abs(z[0] - 18) < 0.1 and abs(z[-1]) < 0.4

def test_residual_keeps_what_a_model_does_not_cover():
    b = Polygon([(-10, -10), (120, -10), (120, 40), (-10, 40)])
    r = S.residual(b, (0.0, 0.0, 30.0, None)); assert r is not None and r.area > 0.7 * b.area
    assert S.residual(Point(0, 0).buffer(25), (0.0, 0.0, 30.0, None)) is None

def test_a_road_passing_under_a_bridge_end_does_not_join_it():
    under = np.array([[-50.0, 0.4], [50.0, 0.4]]); joined = np.array([[0.0, 0.0], [0.0, 80.0]])
    assert not S.joins(under, (0.0, 0.0)) and S.joins(joined, (0.0, 0.0))

# ---- shape builders for hand-built towers
from shapely.geometry import box as _box
from shapely import affinity
def closed(I):
    """every edge shared by exactly two triangles: no holes, no seams"""
    import collections; T = np.asarray(I).reshape(-1, 3); c = collections.Counter()
    for a, b, d in T:
        for e in ((a, b), (b, d), (d, a)): c[tuple(sorted(map(int, e)))] += 1
    return all(v == 2 for v in c.values())
RECT = _box(-15, -10, 15, 10)

def test_twist_closed_height_and_turn():
    V, I = S.twist(RECT, 0, 180, 200, 50)
    assert closed(I) and abs(V[:, 2].min()) < 1e-9 and abs(V[:, 2].max() - 180) < 1e-9
    top = V[np.isclose(V[:, 2], 180)][:, :2]; want = np.asarray(affinity.rotate(RECT, 200, origin=RECT.centroid).exterior.coords)[:-1]
    assert all(np.min(np.hypot(*(top - w).T)) < 0.01 for w in want)

def test_stack_tiers():
    tiers = [(_box(-20, -20, 20, 20), 0, 40), (_box(-12, -12, 12, 12), 40, 150), (_box(-6, -6, 6, 6), 150, 170)]
    V, I = S.stack(tiers)
    assert abs(V[:, 2].min()) < 1e-9 and abs(V[:, 2].max() - 170) < 1e-9 and closed(I)
    for poly, z0, z1 in tiers:                       # what stands above a tier's base and up to its top is within it
        assert inside(V[(V[:, 2] > z0 + 1e-6) & (V[:, 2] <= z1 + 1e-6)], poly)

def test_taper_closed():
    V, I = S.taper(_box(-20, -20, 20, 20), _box(-8, -8, 8, 8), 10, 210)
    assert closed(I) and abs(V[:, 2].min() - 10) < 1e-9 and abs(V[:, 2].max() - 210) < 1e-9
    assert inside(V[np.isclose(V[:, 2], 210)], _box(-8, -8, 8, 8), 0.05)

def test_triangle_budget():
    twelve = Point(0, 0).buffer(20, quad_segs=3)
    V, I = S.twist(twelve, 0, 200, 90, 60); assert len(I) // 3 < 5000

def test_detail_cuts_triangles():
    twelve = Point(0, 0).buffer(20, quad_segs=3)
    full, mid = S.twist(twelve, 0, 200, 90, 60), S.twist(twelve, 0, 200, 90, 60, detail=0.3)
    assert len(mid[1]) <= 0.35 * len(full[1]) and mid[0][:, 2].max() == full[0][:, 2].max() and closed(mid[1])
    assert len(S.twist(twelve, 0, 200, 90, 60, detail=0.01)[1]) // 3 >= 6 * 2 * 12     # at least 6 floors
    a, b = S.taper(_box(-20, -20, 20, 20), _box(-8, -8, 8, 8), 0, 100), S.taper(_box(-20, -20, 20, 20), _box(-8, -8, 8, 8), 0, 100, detail=0.3)
    assert len(b[1]) < len(a[1]) and closed(b[1])

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
