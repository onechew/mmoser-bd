"""Tests for catalogue.py: the city's named buildings and which drawn building each one is.
Run: .geo/venv-world/bin/python tools/bake/test_catalogue.py"""
import sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import catalogue as C
from shapely.geometry import box

fwd = lambda lon, lat: (lon, lat)          # the tests place points in local metres directly
LOOKS = {'red': 32, 'gold': 33}
def entry(**o): return {'name': 'A', 'lat': 10, 'lon': 10, 'verdict': 'look', 'look': 'red', **o}
def load(es, models=(), **k): return C.load_catalogue(es, LOOKS, set(models), fwd, **k)

def raises(f, word):
    try: f()
    except C.CatalogueError as e: assert word in str(e), str(e); return
    assert False, 'no CatalogueError'

def test_load_checks_every_entry():
    raises(lambda: load([entry(look='blue')]), 'A')
    raises(lambda: load([entry(verdict='reshape')]), 'A')
    raises(lambda: load([entry(verdict=None)]), 'A')
    raises(lambda: load([entry(verdict='maybe')]), 'A')
    raises(lambda: load([entry(parts=[[1, 1, 'blue']])]), 'A')
    raises(lambda: load([entry(), entry()]), 'twice')
    raises(lambda: load([entry(verdict='tbd')]), 'A')
    assert load([entry(verdict='tbd')], draft=True)[0]['verdict'] == 'tbd'
    assert load([entry(verdict='reshape')], draft=True)[0]['verdict'] == 'reshape'     # its model is still to be built
    e = load([entry(verdict='reshape')], models=['A'])[0]
    assert (e['x'], e['n'], e['look_id']) == (10, 10, 32)
    assert load([entry(look=None, verdict='ok')])[0]['look_id'] is None

FOOT = [box(0, 0, 20, 20), box(30, 0, 50, 20)]

def test_an_entry_may_correct_the_drawn_height():
    assert load([entry(height=138)])[0]['height'] == 138.0 and load([entry()])[0]['height'] is None
    raises(lambda: load([entry(height=-5)]), 'A')

def test_point_in_footprint_picks_the_building():
    m = C.Matcher(load([entry(name='A', lon=40, lat=10)]), FOOT)
    assert m.entry_for(0) is None and m.entry_for(1)['name'] == 'A'

def test_a_point_just_outside_picks_the_nearest_building_only():
    m = C.Matcher(load([entry(name='A', lon=28, lat=10)]), FOOT)      # 8 m outside the first, 2 m outside the second
    assert m.entry_for(0) is None and m.entry_for(1)['name'] == 'A'

def test_a_point_by_no_building_fails_with_its_name():
    raises(lambda: C.Matcher(load([entry(name='Far', lon=10, lat=-30)]), FOOT), 'Far')
    C.Matcher(load([entry(name='M', lon=10, lat=-30, verdict='reshape')], models=['M']), FOOT)   # stands in on its own
    C.Matcher(load([entry(name='Out', lon=9000, lat=9000)]), FOOT, within=box(-100, -100, 100, 100))  # outside the bake

def test_two_entries_on_one_building_fail_with_both_names():
    raises(lambda: C.Matcher(load([entry(name='East', lon=5, lat=10), entry(name='West', lon=15, lat=10)]), FOOT), 'East')

def test_extra_points_give_the_other_towers_of_a_group_the_same_entry():
    m = C.Matcher(load([entry(name='Pair', lon=10, lat=10, also=[[10, 40]])]), FOOT)       # also: [lat, lon] of each other tower
    assert m.entry_for(0)['name'] == 'Pair' and m.entry_for(1)['name'] == 'Pair'
    raises(lambda: C.Matcher(load([entry(name='Pair', lon=10, lat=10, also=[[-30, 10]])]), FOOT), 'Pair')
    assert C.Matcher(load([entry(name='One', lon=10, lat=10, also=[[12, 12]])]), FOOT).entry_for(0)['name'] == 'One'   # two of its points on one building

def test_part_override():
    es = load([entry(parts=[[5, 5, 'gold']])]); m = C.Matcher(es, FOOT); e = m.entry_for(0)
    assert m.part(e, box(0, 0, 10, 10)) == 33 and m.part(e, box(10, 10, 20, 20)) is None

def test_a_look_keeps_the_buildings_own_style_but_glass():
    """a look sets colour and finish, not use: night lights follow the building's own style unless it is glazed"""
    assert C.look_style('matte', 'stone') == 'stone' and C.look_style('metal', 'civic') == 'civic' and C.look_style('glass', 'brick') == 'glass'

def test_piece_tint():
    assert C.piece_tint(13, {}) == 13 and C.piece_tint('gold', LOOKS) == 33
    raises(lambda: C.piece_tint('blue', LOOKS), 'blue')

def test_far_pieces_default_is_each_piece_as_a_plain_block():
    import solids as S, numpy as np
    podium, tower = S.extrude(box(-30, -30, 30, 30), 100, 120, 0), S.twist(box(-10, -10, 10, 10), 120, 220, 90, 40)
    full = [(*podium, 'concrete', 14), (*tower, 'glass', 32)]
    far = C.far_pieces({'name': 'T'}, 0, 0, 100, full)
    V = np.vstack([v for v, _, _, _ in far]); assert abs(V[:, 2].min() - 100) < 1e-6 and abs(V[:, 2].max() - 220) < 1e-6
    assert sum(len(t) // 3 for _, t, _, _ in far) <= 200 and [p[3] for p in far] == [32, 14]
    assert C.far_pieces({'name': 'T', 'far': lambda x, n, g: ['own']}, 0, 0, 100, full) == ['own']

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
