"""A city's named buildings (cities/<id>/bake/skyline.json): the ones people look for, each with a point inside it, a
verdict on its drawn shape (ok, look for colour only, reshape for hand-built) and the look matched to photos of it.

Each entry belongs to one drawn building: the footprint that holds its point or, failing that, the nearest within
15 m. An entry with no building fails the bake, so a building never ships without its look unnoticed."""
import os, shapely, numpy as np
from shapely.geometry import Point, MultiPoint

VERDICTS = ('ok', 'look', 'reshape')
REACH = 15.0


class CatalogueError(ValueError):
    pass


def load_catalogue(src, looks, models, fwd, draft=False):
    """Entries from a skyline.json path or a list, checked against the looks (name to id) and the hand-built model
    names; positions in local metres through fwd(lon, lat). draft allows the verdict "tbd" while the list is made."""
    if isinstance(src, str): import json; src = json.load(open(src, encoding='utf8')) if os.path.exists(src) else []
    out, seen = [], set()
    for i, e in enumerate(src):
        name = e.get('name') or f'entry {i + 1}'
        if name in seen: raise CatalogueError(f'{name} is listed twice')
        seen.add(name)
        v = e.get('verdict')
        if v not in VERDICTS and not (draft and v == 'tbd'): raise CatalogueError(f'{name}: verdict {v!r} is not one of {", ".join(VERDICTS)}')
        if v == 'reshape' and name not in models and not draft: raise CatalogueError(f'{name}: verdict reshape but no hand-built model has that name')
        def look_id(k):
            if k is None: return None
            if k not in looks: raise CatalogueError(f'{name}: no look named {k!r}')
            return looks[k]
        x, n = (float(a) for a in fwd(e['lon'], e['lat']))
        parts = [(*(float(a) for a in fwd(lon, lat)), look_id(k)) for lat, lon, k in e.get('parts', [])]
        also = [tuple(float(a) for a in fwd(lon, lat)) for lat, lon in e.get('also', [])]   # the other towers of a group
        h = e.get('height')                                    # the real height, where the map data has it wrong
        if h is not None and not (isinstance(h, (int, float)) and 0 < h < 700): raise CatalogueError(f'{name}: height {h!r} is not a height in metres')
        out.append(dict(name=name, x=x, n=n, verdict=v, look_id=look_id(e.get('look')), parts=parts, also=also, height=float(h) if h is not None else None))
    return out


def look_style(finish, base):
    """The style a building with a look is drawn in: its own (its night lights follow its use), unless the look is glazed."""
    return 'glass' if finish == 'glass' else base


def piece_tint(tint, looks):
    """A hand-built piece's tint: a number as is, or a look's name as its id."""
    if isinstance(tint, str):
        if tint not in looks: raise CatalogueError(f'no look named {tint!r}')
        return looks[tint]
    return int(tint)


FAR_BUDGET = 200
def far_pieces(model, x, n, g, full):
    """A hand-built model as drawn in the 4 km far tiles, the version seen across the whole city and so the cheapest:
    its own `far` if it has one, else each full piece as a plain block (its outline's hull, at most 8 corners, from
    its base to its top), tallest first, within 200 triangles."""
    if 'far' in model: return model['far'](x, n, g)
    from solids import extrude
    out, left = [], FAR_BUDGET
    for v, t, sty, tint in sorted(full, key=lambda p: -float(np.asarray(p[0])[:, 2].max())):
        v = np.asarray(v, float); hull = MultiPoint(v[:, :2]).convex_hull; tol = 0.5
        if hull.geom_type != 'Polygon': continue
        while len(hull.exterior.coords) > 9: hull = hull.simplify(tol); tol *= 2
        fv, ft = extrude(hull, float(v[:, 2].min()), float(v[:, 2].max()), 0)
        if len(ft) // 3 > left: break
        left -= len(ft) // 3; out.append((fv, ft, sty, tint))
    return out


class Matcher:
    """Which entry each footprint (by index in `footprints`) belongs to. Entries outside `within`, the area being
    baked, and hand-built ones (they stand in for their building) are not matched."""
    def __init__(self, entries, footprints, within=None):
        self.of = {}
        tree = shapely.STRtree(footprints)
        for e in entries:
            for i, (x, n) in enumerate([(e['x'], e['n'])] + list(e.get('also', []))):
                p = Point(x, n)
                if (e['verdict'] == 'reshape' and i == 0) or (within is not None and not within.contains(p)): continue
                hits = [int(k) for k in tree.query(p.buffer(REACH), predicate='intersects')]
                if not hits: raise CatalogueError(f'{e["name"]}: no building within {REACH:.0f} m of its point' + (f' {i}' if i else ''))
                k = min(hits, key=lambda k: footprints[k].distance(p))
                if k in self.of and self.of[k] is not e: raise CatalogueError(f'{self.of[k]["name"]} and {e["name"]} are the same drawn building: give it one entry, with parts for its towers')
                self.of[k] = e
    def entry_for(self, k):
        return self.of.get(k)
    def part(self, entry, geom):
        """The look id of the entry's part whose point lies in this part's outline, or None."""
        for x, n, lid in entry['parts'] if entry else []:
            if geom.buffer(0.5).contains(Point(x, n)): return lid
        return None
