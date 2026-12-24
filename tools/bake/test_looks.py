"""Tests for looks.py: the city's palette of named looks. Run: .geo/venv-world/bin/python tools/bake/test_looks.py"""
import sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import looks as L

def raises(f, word=''):
    try: f()
    except L.LookError as e: assert word in str(e), str(e); return
    assert False, 'no LookError'

def test_ids_from_32_in_list_order():
    cfg = {'looks': [{'name': 'a', 'wall': '#ff0000'}, {'name': 'b', 'wall': '#00ff00'}]}
    assert L.load_looks(cfg) == {'a': 32, 'b': 33}

def test_appending_keeps_ids():
    one = {'looks': [{'name': 'a', 'wall': '#ff0000'}]}
    two = {'looks': one['looks'] + [{'name': 'b', 'wall': '#00ff00'}]}
    assert L.load_looks(two)['a'] == L.load_looks(one)['a']

def test_palette_entry():
    p = L.palette({'looks': [{'name': 'a', 'wall': '#ff8000', 'finish': 'gold', 'grid': [4, 2, .5, .7]}]})[0]
    assert p['id'] == 32 and p['finish'] == 'gold' and p['grid'] == [4, 2, .5, .7]
    assert [round(c, 3) for c in p['wall']] == [1.0, 0.502, 0.0]
    assert [round(c, 3) for c in p['roof']] == [0.7, 0.351, 0.0]
    assert p['spandrel'] == p['wall']

def test_defaults():
    p = L.palette({'looks': [{'name': 'a', 'wall': '#fff'}]})[0]
    assert p['finish'] == 'matte' and p['grid'] == [3.6, 1.6, 0.6, 0.6] and p['wall'] == [1.0, 1.0, 1.0]

def test_bad_entries_fail_with_the_name():
    raises(lambda: L.load_looks({'looks': [{'name': 'x', 'wall': 'red-ish'}]}), 'x')
    raises(lambda: L.load_looks({'looks': [{'name': 'x', 'wall': '#fff', 'finish': 'shiny'}]}), 'x')
    raises(lambda: L.load_looks({'looks': [{'name': 'x', 'wall': '#fff', 'grid': [1, 2]}]}), 'x')
    raises(lambda: L.load_looks({'looks': [{'wall': '#fff'}]}), 'name')
    raises(lambda: L.load_looks({'looks': [{'name': 'x', 'wall': '#fff'}] * 2}), 'twice')

def test_at_most_224_looks():
    raises(lambda: L.load_looks({'looks': [{'name': f'l{i}', 'wall': '#fff'} for i in range(225)]}))

def test_no_looks_is_empty():
    assert L.load_looks({}) == {} and L.palette({}) == []

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
