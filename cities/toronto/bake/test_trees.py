"""Tests for Toronto's street trees. Run: CITY=toronto .geo/venv-world/bin/python cities/toronto/bake/test_trees.py"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../../../tools/bake'))
import trees as T
import solids as S

def test_species_groups():
    g = T.group
    assert [g('Maple, Norway'), g('Linden, littleleaf'), g('Hackberry'), g('Planetree, London')] == [S.TREE['broad']] * 4
    assert [g('Oak, red'), g('Oak, bur')] == [S.TREE['oak']] * 2
    assert [g('Honey locust Skyline'), g('Kentucky coffeetree'), g('Birch, white')] == [S.TREE['airy']] * 3
    assert [g('Ginkgo'), g('Pear Chanticleer'), g('Maple, Norway columnar'), g('Maple, Freeman Armstrong')] == [S.TREE['columnar']] * 4
    assert [g('Spruce, Colorado blue'), g('Cedar, white'), g('Fir, balsam')] == [S.TREE['spruce']] * 3
    assert [g('Pine, Austrian'), g('Pine scots')] == [S.TREE['pine']] * 2
    assert [g('Lilac, Japanese'), g('Serviceberry'), g('Apple, Sargents'), g('Redbud'), g('Maple, Japanese')] == [S.TREE['flowering']] * 5
    assert g('Something unheard of') == S.TREE['broad']

def test_height_from_trunk():
    h = T.height
    assert 11 < h(17, S.TREE['broad']) < 14 and 21 < h(60, S.TREE['broad']) < 25 and 4 < h(5, S.TREE['broad']) < 6.5
    assert h(40, S.TREE['flowering']) <= 9 and h(0, S.TREE['broad']) >= 2

def test_tree_code_keeps_height_and_group():
    for grp in S.TREE.values():
        c = S.tree_code(grp, 12.3); assert c // 1000 == grp and c % 1000 == 123
    assert S.tree_code(0, 100) % 1000 == 350 and S.tree_code(0, 0.5) % 1000 == 20 and S.tree_code(7, 40) < 32767

if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try: f(); print('ok  ', k)
            except Exception as e: fails += 1; print('FAIL', k, '-', type(e).__name__, e)
    sys.exit(1 if fails else 0)
