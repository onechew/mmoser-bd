"""Tests for rebake.py: rebuilding only the 4 km blocks of building tiles that hold named buildings.
Run: .geo/venv-world/bin/python tools/bake/test_rebake.py"""
import sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import rebake as R

def test_blocks_for():
    assert R.blocks_for([(100, 100), (-100, 4100), (3999, 50)]) == {(0, 0), (-1, 1)}

def test_tiles_of_a_block():
    t = R.tiles_of({(0, 0), (-1, 1)})
    assert len(t) == 32 and (0, 0) in t and (3, 3) in t and (-4, 4) in t and (-1, 7) in t and (4, 0) not in t

def test_merge_keeps_outside_and_replaces_inside():
    old = {'g': [[0, 0], [9, 9]], 'f': [[0, 0]], 'b': [[0, 0], [1, 2], [4, 0], [-1, 0]], 'm': [[1, 2], [5, 5]], 't': [[3, 3], [8, 8]], 'l': [[0, 0], [1, 0]]}
    built = {'b': [[0, 0], [2, 2]], 'm': [[2, 2]], 't': [], 'l': [[0, 0]]}
    got = R.merge_manifest(old, {(0, 0)}, built)
    assert sorted(map(tuple, got['b'])) == [(-1, 0), (0, 0), (2, 2), (4, 0)]
    assert sorted(map(tuple, got['m'])) == [(2, 2), (5, 5)] and sorted(map(tuple, got['t'])) == [(8, 8)]
    assert sorted(map(tuple, got['l'])) == [(0, 0), (1, 0)] and got['g'] == old['g'] and got['f'] == old['f']

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
