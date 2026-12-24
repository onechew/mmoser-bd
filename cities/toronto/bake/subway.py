"""
The TTC subway and light rail (Lines 1, 2, 4, 5 and 6), boiled down from the TTC timetable to what it takes to simulate it: each line's way in each direction,
its stations along it, its average speed, and how many trains leave the terminal in each hour of a weekday, a Saturday
and a Sunday. The TTC publishes no live positions for them; adapters/transit/subway.ts runs trains from this.

  python3 cities/toronto/bake/subway.py path/to/opendata_ttc_schedules.zip

writes cities/toronto/adapters/transit/subway.json (a few tens of kB). Run it again when service changes much.
"""
import csv, io, json, math, os, re, statistics, sys, zipfile
from collections import Counter, defaultdict

LINES = {'1': 'Line 1 Yonge-University', '2': 'Line 2 Bloor-Danforth', '4': 'Line 4 Sheppard', '5': 'Line 5 Eglinton', '6': 'Line 6 Finch West'}
# light rail, drawn as such (the TTC reports no live positions for these either)
LIGHT = {'5', '6'}
DAYS = {'1': 'weekday', '2': 'saturday', '3': 'sunday'}   # the TTC's service ids
OUT = os.path.join(os.path.dirname(__file__), '..', 'adapters', 'transit', 'subway.json')


def rows(z, name):
    with z.open(name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig'))


def secs(s):
    h, m, x = (int(v) for v in s.split(':'))
    return h * 3600 + m * 60 + x


def metres(a, b):
    k = math.pi / 180
    x = (b[1] - a[1]) * k * math.cos((a[0] + b[0]) / 2 * k)
    return math.hypot(x, (b[0] - a[0]) * k) * 6371e3


def along(line, cum, p):
    """metres along a line to the point nearest p"""
    best, bd = 0.0, float('inf')
    for i in range(len(line) - 1):
        a, b = line[i], line[i + 1]
        k = math.cos(a[0] * math.pi / 180)
        dx, dy = (b[1] - a[1]) * k, b[0] - a[0]
        l2 = dx * dx + dy * dy or 1e-12
        u = max(0.0, min(1.0, (((p[1] - a[1]) * k) * dx + (p[0] - a[0]) * dy) / l2))
        d = metres(p, (a[0] + dy * u, a[1] + dx * u / k))
        if d < bd:
            bd, best = d, cum[i] + (cum[i + 1] - cum[i]) * u
    return best


def station(name):
    return re.sub(r'\s*(-\s*)?(\w+bound |LRT |Subway )?Platform( Towards .*)?$', '', name).strip()   # "Union Station - Northbound Platform Towards Finch", "Keelesdale Station Eastbound Platform"


def main(path):
    z = zipfile.ZipFile(path)
    trips = {r['trip_id']: r for r in rows(z, 'trips.txt') if r['route_id'] in LINES}
    times = defaultdict(list)
    for r in rows(z, 'stop_times.txt'):
        if r['trip_id'] in trips:
            times[r['trip_id']].append((int(r['stop_sequence']), secs(r['arrival_time']), secs(r['departure_time']), r['stop_id']))
    stops = {r['stop_id']: r for r in rows(z, 'stops.txt')}
    colors = {r['route_id']: '#' + r['route_color'] for r in rows(z, 'routes.txt') if r['route_id'] in LINES}
    want = {t['shape_id'] for t in trips.values()}
    shapes = defaultdict(list)
    for r in rows(z, 'shapes.txt'):
        if r['shape_id'] in want:
            shapes[r['shape_id']].append((int(r['shape_pt_sequence']), float(r['shape_pt_lat']), float(r['shape_pt_lon'])))
    for s in times.values():
        s.sort()

    out = []
    for lid, name in LINES.items():
        dirs = []
        for d in ('0', '1'):
            mine = [t for t in trips.values() if t['route_id'] == lid and t['direction_id'] == d and len(times[t['trip_id']]) > 1]
            # the full run: the trips with the most stops, and of them the most common shape
            most = max(len(times[t['trip_id']]) for t in mine)
            full = [t for t in mine if len(times[t['trip_id']]) == most]
            shape = Counter(t['shape_id'] for t in full).most_common(1)[0][0]
            pts = [(la, lo) for _, la, lo in sorted(shapes[shape])]
            cum = [0.0]
            for i in range(1, len(pts)):
                cum.append(cum[-1] + metres(pts[i - 1], pts[i]))
            ref = next(t for t in full if t['shape_id'] == shape)
            st = [(station(stops[s[3]]['stop_name']), round(along(pts, cum, (float(stops[s[3]]['stop_lat']), float(stops[s[3]]['stop_lon']))))) for s in times[ref['trip_id']]]
            # average speed, stops included: the median of full runs, terminal to terminal
            kmh = statistics.median(cum[-1] / max(1, times[t['trip_id']][-1][1] - times[t['trip_id']][0][2]) * 3.6 for t in full)
            # trains leaving the first station, each hour of the service day (hours past 24 are after midnight)
            per = {v: [0] * 28 for v in DAYS.values()}
            for t in mine:
                day = DAYS.get(t['service_id'])
                if day:
                    per[day][min(27, times[t['trip_id']][0][2] // 3600)] += 1
            # the way, thinned to a point every 25 m or so, enough for a train on a curve
            keep, last = [pts[0]], 0.0
            for i in range(1, len(pts) - 1):
                if cum[i] - last >= 25:
                    keep.append(pts[i]); last = cum[i]
            keep.append(pts[-1])
            dirs.append({'to': st[-1][0], 'kmh': round(kmh, 1), 'line': [[round(a, 5), round(b, 5)] for a, b in keep],
                         'stations': [[n, m] for n, m in st], 'departures': per})
        out.append({'id': lid, 'name': name, 'color': colors[lid], **({'kind': 'lightrail'} if lid in LIGHT else {}), 'dirs': dirs})
    with open(OUT, 'w') as f:
        json.dump({'source': 'TTC Routes and Schedules (GTFS), City of Toronto Open Data, Open Government Licence – Toronto', 'lines': out}, f, separators=(',', ':'))
    print(OUT, os.path.getsize(OUT), 'bytes')
    for l in out:
        for d in l['dirs']:
            print(l['id'], '→', d['to'], len(d['stations']), 'stations', d['kmh'], 'km/h', 'weekday 8h:', d['departures']['weekday'][8], 'trains')


if __name__ == '__main__':
    main(sys.argv[1])
