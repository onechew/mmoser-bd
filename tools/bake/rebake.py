"""Rebake the building tiles of the 4 km blocks that hold named buildings, and merge them into a built city.

A far tile (l/) is built from the tall pieces of all 16 building tiles in its block, so whole blocks are rebuilt.
The inputs are the ones the city was baked from; the city's meta.json keeps every other tile and gets the current
palette of looks. Two forked workers share the loaded data, at low priority, so the machine stays usable:

  OMP_NUM_THREADS=1 OBJC_DISABLE_INITIALIZE_FORK_SAFETY=YES nice -n 10 \\
    python tools/bake/rebake.py <geo dir> <out dir> <city dir> [--block bx,by ...] [name ...]

Then: codec.py <out dir>, copy b/ m/ t/ l/ and meta.json into the city, codec.py <city dir> (bumps the version)."""
import sys, os, math, json


def blocks_for(points):
    """the 4 km block (floor(x / 4000), floor(n / 4000)) of each point in local metres"""
    return {(math.floor(x / 4000), math.floor(n / 4000)) for x, n in points}


def tiles_of(blocks):
    """the 16 building tiles of each block"""
    return {(bx * 4 + i, by * 4 + j) for bx, by in blocks for i in range(4) for j in range(4)}


def points_of(entry):
    """every point of a catalogue entry in local metres: its own, its other towers' and its parts'"""
    return [(entry['x'], entry['n'])] + [tuple(p[:2]) for p in entry.get('also', [])] + [tuple(p[:2]) for p in entry.get('parts', [])]


def check_palette(old, new):
    """a shipped tile names a look by its place in the list, so the list may only grow at its end"""
    if list(new[:len(old)]) != list(old):
        raise SystemExit('bake.json "looks" may only grow at its end: a look was removed, renamed or moved, which would '
                         'give every shipped building after it its neighbour\'s colour')


def merge_manifest(old, blocks, built):
    """the city's tile lists with the blocks' building (b, m, t) and far (l) tiles replaced by the ones just built"""
    inside = lambda t: (math.floor(t[0] / 4), math.floor(t[1] / 4)) in blocks
    out = {k: list(v) for k, v in old.items()}
    for k in 'bmt': out[k] = [t for t in old.get(k, []) if not inside(t)] + [list(t) for t in built.get(k, [])]
    out['l'] = [t for t in old.get('l', []) if tuple(t) not in blocks] + [list(t) for t in built.get('l', [])]
    return out


def main(argv):
    geo, out, city = argv[:3]; rest = argv[3:]
    blocks, names = set(), []
    while rest:
        a = rest.pop(0)
        if a == '--block': bx, by = rest.pop(0).split(','); blocks.add((int(bx), int(by)))
        else: names.append(a)
    sys.argv = ['bake.py', geo, out]
    import bake, multiprocessing as mp
    check_palette([l['name'] for l in json.load(open(os.path.join(city, 'meta.json'))).get('looks', [])], [l['name'] for l in bake.palette(bake.BAKE)])   # before any baking
    byname = {e['name']: e for e in bake.SKYLINE}
    missing = [n for n in names if n not in byname]
    if missing: raise SystemExit(f'not in the catalogue: {", ".join(missing)}')
    blocks |= blocks_for([p for n in names for p in points_of(byname[n])])
    jobs = [('b', tx, ty) for tx, ty in sorted(tiles_of(blocks)) if bake.TX0 <= tx <= bake.TX1 and bake.TY0 <= ty <= bake.TY1]
    print('blocks', sorted(blocks), 'building tiles', len(jobs), flush=True)
    built = {'b': [], 'm': [], 't': [], 'l': []}; far = {b: [] for b in blocks}
    with mp.get_context('fork').Pool(2) as p:
        for c, (k, r) in enumerate(p.imap_unordered(bake.run, jobs)):
            if r is None: raise SystemExit(f'a building tile failed; nothing merged')
            tx, ty, bn, mn, tn, ln, keep = r
            if bn: built['b'].append([tx, ty])
            if mn: built['m'].append([tx, ty])
            if tn or ln: built['t'].append([tx, ty])
            far[(math.floor(tx / 4), math.floor(ty / 4))] += keep
            print(c + 1, '/', len(jobs), flush=True)
    for (bx, by), items in far.items():           # as bake.py builds them
        B = bake.BMesh(); ox, on = bx * 4000 + 2000, by * 4000 + 2000
        for v, z0, sty, r, i, top, a, tint in items: B.add(v, z0, sty, r, i, top, ox, on, tint)
        if B.n: bake.write(f'{out}/l/{bx}_{by}.bin', {}, B.secs()); built['l'].append([bx, by])
    meta = json.load(open(os.path.join(city, 'meta.json')))
    meta['tiles'] = merge_manifest(meta['tiles'], blocks, built); meta['looks'] = bake.palette(bake.BAKE)
    json.dump(meta, open(f'{out}/meta.json', 'w'), separators=(',', ':'))
    print('done', {k: len(v) for k, v in built.items()}, flush=True)


if __name__ == '__main__':
    main(sys.argv[1:])
