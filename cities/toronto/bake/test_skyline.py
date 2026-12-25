"""Tests for Toronto's hand-built skyline towers: each stays within its triangle budget at every level of detail, so
the skyline never costs the browser its frame rate. Run: CITY=toronto .geo/venv-world/bin/python cities/toronto/bake/test_skyline.py"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../../../tools/bake'))
import skyline as SK
from catalogue import far_pieces

BUDGET = {'full': 5000, 'mid': 1500, 'far': 200}
def tris(ps): return sum(len(t) // 3 for _, t, _, _ in ps)

def test_models_within_budget():
    for m in SK.MODELS:
        full = m['pieces'](0.0, 0.0, 100.0, 1.0)
        got = {'full': tris(full), 'mid': tris(m['pieces'](0.0, 0.0, 100.0, 0.3)), 'far': tris(far_pieces(m, 0.0, 0.0, 100.0, full))}
        for k, v in got.items(): assert v <= BUDGET[k], f"{m['name']}: {v} triangles {k}, budget {BUDGET[k]}"

def test_every_model_is_marked_for_levels_of_detail():
    assert all(m.get('lod') for m in SK.MODELS)

def model(name): return next(m for m in SK.MODELS if m['name'] == name)
def top(name, detail=1.0):
    import numpy as np; return max(float(np.asarray(v)[:, 2].max()) for v, _, _, _ in model(name)['pieces'](0.0, 0.0, 100.0, detail)) - 100

def test_skytower():
    """Pinnacle One Yonge's SkyTower: 351.8 m, slender, with a recessed glass channel up each face"""
    assert abs(top('SkyTower at Pinnacle One Yonge') - 351.8) < 0.02 * 351.8
    assert abs(top('SkyTower at Pinnacle One Yonge', 0.3) - 351.8) < 0.02 * 351.8
    assert all(t == 'skytower-silver' for _, _, _, t in model('SkyTower at Pinnacle One Yonge')['pieces'](0.0, 0.0, 100.0, 1.0))

def test_aura():
    """Aura: 271.9 m, its tower outline narrowing to a slim crown"""
    assert abs(top('Aura') - 271.9) < 0.02 * 271.9
    import numpy as np; V = np.vstack([v for v, _, _, _ in model('Aura')['pieces'](0.0, 0.0, 100.0, 1.0)])
    w = lambda z: np.ptp(V[np.isclose(V[:, 2], z)][:, :2], axis=0).max()
    assert w(371.9) < 0.6 * w(100.0)

def test_cinesphere():
    """Cinesphere: a dome 37 m across, about 26 m tall"""
    import numpy as np; V = np.vstack([v for v, _, _, _ in model('Cinesphere')['pieces'](0.0, 0.0, 100.0, 1.0)])
    assert 24 < top('Cinesphere') < 30 and 34 < np.ptp(V[:, 0]) < 40

def test_models_cover_the_buildings_they_replace():
    """a model removes only what its radius or outline covers; the rest of the drawn building stays standing"""
    from shapely.geometry import Point, Polygon
    cover = lambda m: Point(0, 0).buffer(m['radius']).union(Polygon(m['outline']) if m.get('outline') else Point(0, 0))
    assert cover(model('Cinesphere')).contains(Point(0, 0).buffer(18.5))
    assert cover(model('Aura')).contains(Polygon(SK.AURA).buffer(-0.5))

def test_absolute_towers_twist():
    """Absolute World: oval floor plates turning 209 degrees (south, 175.6 m) and 200 degrees (north, 157.9 m)"""
    import numpy as np
    for name, h in (('Absolute World South', 175.6), ('Absolute World North', 157.9)):
        assert abs(top(name) - h) < 0.02 * h
        V = np.vstack([v for v, _, _, _ in model(name)['pieces'](0.0, 0.0, 100.0, 1.0)]); lo, hi = V[np.isclose(V[:, 2], 100)], V[np.isclose(V[:, 2], 100 + h)]
        a = lambda P: np.degrees(np.arctan2(*(P[np.argmax(np.hypot(P[:, 0], P[:, 1]))][[1, 0]])))   # bearing of the plate's far end
        assert abs(((a(hi) - a(lo)) % 180) - 0) > 10                                                 # the top plate is turned

def test_m_city_dancing_towers():
    """M City M1 and M2: about 200 m, their floor groups stepping side to side"""
    import numpy as np
    for name in ('M City M1', 'M City M2'):
        assert abs(top(name) - 199.5) < 0.02 * 199.5
        ps = model(name)['pieces'](0.0, 0.0, 100.0, 1.0); cs = [np.asarray(v)[:, :2].mean(0) for v, _, _, _ in ps]
        assert len(ps) >= 6 and max(np.hypot(*(c - cs[0])) for c in cs) > 2

def test_exchange_district_ex1():
    """EX1: 201 m of six-storey boxes, each turned a quarter turn from the one below, black and white, a magenta crown"""
    ps = model('Exchange District EX1')['pieces'](0.0, 0.0, 100.0, 1.0)
    assert abs(top('Exchange District EX1') - 201) < 0.02 * 201
    assert {t for _, _, _, t in ps} == {'ex1-black', 'ex1-white', 'ex1-crown'}

def test_batch_4_models_stand_at_their_heights():
    for name, h in (('Toronto Pearson Control Tower', 65.5), ('Port Credit Lighthouse', 20.0), ('Festival Tower A', 187.6),
                    ('David Dunlap Observatory', 22.0), ('Vaughan City Hall', 39.6), ('Ismaili Centre Toronto', 25.0)):
        assert abs(top(name) - h) < 0.03 * h, (name, top(name))

def test_control_tower_cab_is_wider_than_its_shaft():
    import numpy as np; V = np.vstack([v for v, _, _, _ in model('Toronto Pearson Control Tower')['pieces'](0.0, 0.0, 100.0, 1.0)])
    w = lambda z0, z1: np.ptp(V[(V[:, 2] >= z0) & (V[:, 2] <= z1)][:, 0])
    assert w(155, 162) > 1.5 * w(99, 101)          # the cab against the shaft at its foot (a lathe has rings only at its profile heights)

def test_humber_bay_arch_bridge():
    """two white arches leaning together over the drawn deck, 21.3 m over the water; too thin to draw from 4 km"""
    import numpy as np
    m = model('Humber Bay Arch Bridge'); ps = m['pieces'](0.0, 0.0, 100.0, 1.0)
    assert abs(top('Humber Bay Arch Bridge') - 21.3) < 0.03 * 21.3 and len(ps) == 2
    V = np.vstack([v for v, _, _, _ in ps]); assert 100 < np.hypot(np.ptp(V[:, 0]), np.ptp(V[:, 1])) < 135
    assert far_pieces(m, 0.0, 0.0, 100.0, ps) == []

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
