"""Toronto's street trees, from the City's inventory (open data, street-tree-data): every City street tree with its
species and trunk diameter. Read by tools/bake/bake.py: TREES(geo) gives (lon, lat, height in metres, group) for each,
the group naming the shape and the colours the renderer gives it (tools/bake/solids.py TREE)."""
import csv, json, math, os, re, urllib.request
from solids import TREE

URL = 'https://ckan0.cf.opendata.inter.prod-toronto.ca/datastore/dump/9d730c47-f36c-41a2-b6f1-e18f0e4e7df2'
RULES = [   # first match wins, on the inventory's common name
    (r'columnar|armstrong|ginkgo|^pear|hornbeam, pyramidal|fastigiate', 'columnar'),
    (r'lilac|serviceberry|^apple|crab|redbud|cherry|^plum|magnolia|hawthorn|dogwood|maple, (japanese|amur|hedge)|weeping|smoketree|lilac', 'flowering'),
    (r'^oak', 'oak'),
    (r'honey ?locust|coffeetree|black locust|^birch|katsura', 'airy'),
    (r'^pine', 'pine'),
    (r'spruce|^fir|cedar|hemlock|juniper|arborvitae|douglas', 'spruce'),
]
def group(name):
    n = (name or '').strip().lower()
    for rx, g in RULES:
        if re.search(rx, n): return TREE[g]
    return TREE['broad']

def height(dbh_cm, grp):
    """height in metres from trunk diameter at breast height, a common urban growth curve; flowering trees stay small"""
    d = max(0.0, float(dbh_cm or 0)); top = 9.0 if grp == TREE['flowering'] else 18.0 if grp == TREE['columnar'] else 26.0
    return max(2.0, 1.3 + (top - 1.3) * (1 - math.exp(-0.035 * d)))

def TREES(geo):
    path = os.path.join(geo, 'misc', 'street_trees.csv')
    if not os.path.exists(path) or os.path.getsize(path) < 1e6: urllib.request.urlretrieve(URL, path)
    out = []
    with open(path, newline='', encoding='utf8') as f:
        for r in csv.DictReader(f):
            try: lon, lat = json.loads(r['geometry'])['coordinates'][:2]
            except (ValueError, KeyError, TypeError): continue
            g = group(r.get('SPECIES_COMMON_NAME'))
            try: dbh = float(r.get('TREE_SIZE_DBH') or 0)
            except ValueError: dbh = 0
            out.append((float(lon), float(lat), height(dbh, g), g))
    return out
