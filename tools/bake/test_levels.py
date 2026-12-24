"""Tests for levels.py: rail route heights from the tunnels and bridges OpenStreetMap maps.
Run: .geo/venv-world/bin/python tools/bake/test_levels.py

A route 2 km long along x on flat ground at 100 m: a subway tunnel under x 500 to 1100, a bridge over a valley (the
ground falls to 70 m) from x 1400 to 1600, and open track elsewhere. A main-line railway's tunnel lies alongside the
route between x 0 and 300, which a subway must not take for its own."""
import sys, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from shapely.geometry import LineString
from levels import levels, snap, DEPTH

def ground(x):
    return np.where((x > 1400) & (x < 1600), 70.0, 100.0)

RAILS = [
    (LineString([(-50, 3), (500, 3)]), 'subway', False, False),
    (LineString([(500, 3), (1100, 3)]), 'subway', False, True),        # tunnel
    (LineString([(1100, 3), (1400, 3)]), 'subway', False, False),
    (LineString([(1400, 3), (1600, 3)]), 'subway', True, False),       # bridge
    (LineString([(1600, 3), (2050, 3)]), 'subway', False, False),
    (LineString([(0, -6), (300, -6)]), 'rail', False, True),           # a main-line tunnel nearby
]
X = np.arange(0, 2001, 18.0); P = np.column_stack([X, np.zeros_like(X)])
Z, U = levels(P, ground(X), 'subway', RAILS)

def at(x): return int(np.argmin(abs(X - x)))

def test_underground_where_the_tunnel_is():
    assert U[at(800)] and U[at(600)] and U[at(1000)]
    assert not U[at(200)] and not U[at(1300)] and not U[at(1800)]

def test_tunnels_run_below_the_ground():
    assert abs(Z[at(800)] - (100 - DEPTH)) < 0.5, Z[at(800)]
    assert Z[at(1300)] > 99.5 and Z[at(200)] > 99.5

def test_ramps_down_into_a_tunnel_rather_than_dropping():
    steps = np.abs(np.diff(Z[at(400):at(700)]))
    assert steps.max() < DEPTH / 3, steps.max()

def test_stays_level_across_a_bridge_over_a_valley():
    assert Z[at(1500)] > 99, Z[at(1500)]
    assert not U[at(1500)]

def test_takes_no_tunnel_from_another_kind_of_railway():
    assert not U[at(150)]

def test_a_light_rail_line_uses_subway_tunnels_too():
    _, u = levels(P, ground(X), 'lightrail', RAILS)
    assert u[at(800)]

def test_finds_its_own_line_further_off_than_a_yard_beside_it():
    # the timetable's line wanders 40 m off its tunnel at a station; an unnamed yard track at the surface lies 20 m away
    rails = [(LineString([(0, 40), (2000, 40)]), 'subway', False, True, '-2', 'Line 9 Example'),
             (LineString([(0, -20), (2000, -20)]), 'subway', False, False, '0', '')]
    _, u = levels(P, np.full(len(X), 100.0), 'subway', rails, line='9')
    assert u[at(1000)] and u[at(100)]
    _, u = levels(P, np.full(len(X), 100.0), 'subway', rails)      # not knowing its line: the nearer yard track
    assert not u[at(1000)]

def test_moves_a_line_onto_its_own_mapped_track():
    # the timetable's line runs down the road, 12 m off the light rail track in the median; another line's track is nearer
    rails = [(LineString([(0, 12), (2000, 12)]), 'light_rail', False, False, '0', 'Line 9 Example'),
             (LineString([(0, -5), (2000, -5)]), 'light_rail', False, False, '0', 'Line 8 Other')]
    q = snap(P, 'lightrail', rails, '9')
    assert abs(q[at(1000), 1] - 12) < 0.5 and abs(q[at(1000), 0] - 1000) < 20, q[at(1000)]

def test_leaves_a_line_where_it_is_with_no_track_of_its_own_nearby():
    rails = [(LineString([(0, 200), (2000, 200)]), 'light_rail', False, False, '0', 'Line 9 Example')]
    q = snap(P, 'lightrail', rails, '9')
    assert np.allclose(q, P)
    assert np.allclose(snap(P, 'lightrail', RAILS, None), P)    # a route not named for a line is left alone

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
