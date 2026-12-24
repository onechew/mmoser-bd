"""A city's palette of named looks: the colour and finish of a particular building, matched to photos of it.

bake.json "looks" is a list; each look's tint id is 32 plus its place in the list, so the list only ever grows at
the end (a shipped building keeps its id). The bake writes the palette to meta.json and the building shader reads it
for any tint of 32 or more. A look: {"name", "wall": "#rrggbb", "finish": matte|glass|metal|gold,
"grid": [floor height m, window width m, window fraction across, window fraction up], "spandrel", "roof"}."""
import re

FIRST, MOST = 32, 224
FINISH = ('matte', 'glass', 'metal', 'gold')
GRID = [3.6, 1.6, 0.6, 0.6]


class LookError(ValueError):
    pass


def _hex(v, name, field):
    m = re.fullmatch(r'#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})', str(v).strip())
    if not m: raise LookError(f'look {name}: {field} {v!r} is not a #rgb or #rrggbb colour')
    h = m.group(1); h = ''.join(c * 2 for c in h) if len(h) == 3 else h
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def palette(cfg):
    """Each look as written to meta.json, in tint id order: colours as [r, g, b] from 0 to 1."""
    out, seen = [], set()
    looks = cfg.get('looks', [])
    if len(looks) > MOST: raise LookError(f'{len(looks)} looks: at most {MOST} fit in tint ids {FIRST} to 255')
    for i, lk in enumerate(looks):
        name = lk.get('name')
        if not name: raise LookError(f'look {i + 1} has no name')
        if name in seen: raise LookError(f'look {name} is listed twice')
        seen.add(name)
        wall = _hex(lk.get('wall'), name, 'wall')
        finish = lk.get('finish', 'matte')
        if finish not in FINISH: raise LookError(f'look {name}: finish {finish!r} is not one of {", ".join(FINISH)}')
        grid = lk.get('grid', GRID)
        if not (isinstance(grid, list) and len(grid) == 4 and all(isinstance(g, (int, float)) and g > 0 for g in grid)):
            raise LookError(f'look {name}: grid must be 4 positive numbers')
        out.append(dict(id=FIRST + i, name=name, wall=wall, finish=finish, grid=list(grid),
                        roof=_hex(lk['roof'], name, 'roof') if 'roof' in lk else [c * 0.7 for c in wall],
                        spandrel=_hex(lk['spandrel'], name, 'spandrel') if 'spandrel' in lk else list(wall)))
    return out


def load_looks(cfg):
    """Each look's name and its tint id."""
    return {p['name']: p['id'] for p in palette(cfg)}
