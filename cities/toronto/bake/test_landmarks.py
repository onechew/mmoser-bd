"""Tests for Toronto's hand-built landmarks. Run: CITY=toronto .geo/venv-world/bin/python cities/toronto/bake/test_landmarks.py"""
import sys, os, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../../../tools/bake'))
import landmarks as LM

def model(name): return next(m for m in LM.MODELS if m['name'] == name)
def build(name):
    ps = model(name)['pieces'](0.0, 0.0, 100.0); V = np.vstack([np.asarray(v) for v, _, _, _ in ps]); return ps, V

def test_cn_tower():
    m = model('CN Tower'); ps, V = build('CN Tower')
    assert abs(V[:, 2].max() - 100 - 553.3) < 2, V[:, 2].max()
    pod = [v for v, _, _, tint in ps if 330 <= np.asarray(v)[:, 2].min() - 100 and np.asarray(v)[:, 2].max() - 100 <= 372]
    assert pod, 'a main pod between 330 and 370 m'
    assert abs(m['lat'] - 43.6426) < 0.0004 and abs(m['lon'] + 79.3871) < 0.0005
    assert np.hypot(V[:, 0], V[:, 1]).max() < 45

def test_rogers_centre():
    m = model('Rogers Centre'); ps, V = build('Rogers Centre')
    assert np.hypot(V[:, 0], V[:, 1]).max() <= 112 and V[:, 2].max() - 100 <= 90 and V[:, 2].max() - 100 > 80
    assert abs(m['lat'] - 43.6414) < 0.0003 and abs(m['lon'] + 79.3894) < 0.0004

def test_pieces_are_well_formed():
    for m in LM.MODELS:
        for v, t, sty, tint in m['pieces'](0.0, 0.0, 0.0):
            v, t = np.asarray(v), np.asarray(t)
            assert v.shape[1] == 3 and len(t) % 3 == 0 and t.max() < len(v) and t.min() >= 0, m['name']
            assert sty in ('wood', 'brick', 'brownstone', 'stone', 'concrete', 'glass', 'industrial', 'civic', 'structure', 'modern'), sty

import json
from shapely.geometry import Polygon, Point
PJ = json.load(open(os.path.join(HERE, 'pearson.json')))

def test_terminals():
    for tj in PJ['terminals']:
        m = model(tj['name']); ps = m['pieces'](0.0, 0.0, 0.0); V = np.vstack([np.asarray(v) for v, _, _, _ in ps])
        area = Polygon(tj['outline']).buffer(32)
        assert all(area.contains(Point(x, n)) for x, n, _ in V[:: max(1, len(V) // 3000)]), tj['name'] + ' strays from its outline'
        assert V[:, 2].max() <= 50, tj['name'] + ' too tall'
        bases = [np.asarray(v)[:, 2].min() for v, _, _, _ in ps]
        assert any(abs(b - 4.5) < 0.5 for b in bases), tj['name'] + ' has no jet bridges at gate level'
        bands = {round(float(np.asarray(v)[:, 2].min()), 1) for v, _, sty, tint in ps if tint == LM.TINT['concrete'] and np.ptp(np.asarray(v)[:, 2]) < 1.5}
        assert len(bands) >= 3, tj['name'] + ' shows fewer than three floor levels'
    t1 = model(PJ['terminals'][0]['name'])['pieces'](0.0, 0.0, 0.0)
    assert any(abs(np.asarray(v)[:, 2].min() - 23.5) < 1 for v, _, _, _ in t1), 'a canopy over the departures curb'

def test_roy_thomson_hall():
    m = model('Roy Thomson Hall'); ps, V = build('Roy Thomson Hall')
    assert V[:, 2].max() - 100 <= 34 and np.hypot(V[:, 0], V[:, 1]).max() <= 52
    assert any(tint == LM.TINT['darkglass'] for _, _, _, tint in ps), 'a glass bowl'
    assert abs(m['lat'] - 43.64663) < 0.0003 and abs(m['lon'] + 79.38637) < 0.0004

def test_one_bloor():
    ps, V = build('One Bloor East')
    assert abs(V[:, 2].max() - 100 - 257) < 3
    slabs = [v for v, _, _, tint in ps if tint == LM.TINT['stadium'] and np.ptp(np.asarray(v)[:, 2]) < 0.6]
    assert len(slabs) > 60, 'a balcony band on each floor'
    r = [np.hypot(np.asarray(v)[:, 0], np.asarray(v)[:, 1]) for v in slabs[:2]]
    assert not np.allclose(r[0], r[1]), 'the bands bulge in and out from floor to floor'

def test_sankofa_square_screens():
    m = model('Sankofa Square screens'); ps, V = build('Sankofa Square screens')
    assert len(ps) >= 4 and all(tint == LM.TINT['screen'] for _, _, _, tint in ps)
    assert np.hypot(V[:, 0], V[:, 1]).max() < 120 and m['radius'] < 0, 'screens replace no building'

def test_no_piece_taller_than_the_height_byte_reaches():
    for m in LM.MODELS:
        for v, _, _, _ in m['pieces'](0.0, 0.0, 0.0):
            assert np.ptp(np.asarray(v)[:, 2]) <= 420, m['name']

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
