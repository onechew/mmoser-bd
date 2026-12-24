import { defineAdapter } from '../../core/adapter.ts';
import { inBounds, type Entity, type EntityKind } from '../../../../shared/model.ts';
import { CITY, type Rails } from '../../../../shared/city.ts';
import { gtfsNames, headsignFor, nearStopName, routeKey, statusName, stopsMatch, tripEnds, vehiclePositions, type GtfsRoute, type Headsign, type StopPlace } from './_gtfs.ts';

/**
 * Buses, trains and trams from any agency that publishes GTFS-realtime vehicle positions. A city lists its agencies in
 * city.json ("transit") and each becomes a feed, transit-<id>. Route names, colours and kinds come from the agency's
 * static GTFS, fetched once a day; without it vehicles are drawn as buses and labelled with the route id.
 *
 * `props.route` matches the keys tools/bake/shapes.py writes (route_id for rail, the short name for buses), so vehicles
 * follow their baked lines. An agency with a richer API of its own deserves its own feed in the city's folder.
 */
const OCC = ['EMPTY', 'MANY_SEATS_AVAILABLE', 'FEW_SEATS_AVAILABLE', 'STANDING_ROOM_ONLY', 'CRUSHED_STANDING_ROOM_ONLY', 'FULL', 'NOT_ACCEPTING_PASSENGERS'];
/** GTFS route_type, basic and extended, to the kind of vehicle drawn. */
export function kindOf(t: number | undefined): EntityKind {
  if (t == null) return 'bus';
  if (t === 0 || t === 5 || t === 12 || (t >= 900 && t < 1000)) return 'lightrail';
  if (t === 1 || (t >= 400 && t < 500)) return 'subway';
  if (t === 2 || (t >= 100 && t < 200)) return 'commuter';
  if (t === 4 || (t >= 1000 && t < 1100)) return 'ferry';
  return 'bus';
}

/** What to draw: the route's kind, except that a vehicle on a rail route whose fleet number is not a rail car's is a bus. */
export function vehicleKind(type: number | undefined, label: string | undefined, rails?: Rails): EntityKind {
  const k = kindOf(type);
  return k === 'lightrail' && rails?.vehicles && !new RegExp(rails.vehicles).test(label ?? '') ? 'bus' : k;
}

/** A feed's address with its access key added (city.json "key" names the secret in .env). */
export const withKey = (url: string, key: string) => url + (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key);

export default (CITY.transit ?? []).map((f) => {
  const id = 'transit-' + f.id; const ends = { at: 0, m: {} as Record<string, string> }; let routes: { at: number; r: Record<string, GtfsRoute>; heads: Record<string, Headsign>; stops: Record<string, StopPlace> } | undefined;
  return defineAdapter({
    id,
    requires: f.key ? [f.key] : undefined,
    intervalMs: 15e3,
    staleAfterMs: 120e3,
    async poll(ctx) {
      const url = f.key ? withKey(f.vehicles, ctx.secret(f.key) ?? '') : f.vehicles, d = vehiclePositions(await ctx.buffer(url, { timeoutMs: 12e3 })), now = Date.now();
      if (f.gtfs && (!routes || now - routes.at > 24 * 3600e3)) {
        // a failed download keeps yesterday's names and is tried again in an hour; big agencies ship zips over the 30 MB default (TTC: 52 MB)
        // several timetables (an agency and its sister service) merge into one table of routes
        const r = await Promise.all([f.gtfs].flat().map((u) => ctx.buffer(u, { timeoutMs: 60e3, maxBytes: 200e6 }).then(gtfsNames))).then((rs) => ({ r: Object.assign({}, ...rs.map((x) => x.routes)), heads: Object.assign({}, ...rs.map((x) => x.heads)), stops: Object.assign({}, ...rs.map((x) => x.stops)) })).catch(() => undefined);
        routes = r ? { at: now, ...r } : { at: now - 23 * 3600e3, r: routes?.r ?? {}, heads: routes?.heads ?? {}, stops: routes?.stops ?? {} };
      }
      // where each live trip ends, from the trip-updates feed (live trip ids need not match the timetable's), once a minute
      if (f.trips && now - ends.at > 60e3) { ends.at = now; ends.m = await ctx.buffer(f.key ? withKey(f.trips, ctx.secret(f.key) ?? '') : f.trips, { timeoutMs: 12e3 }).then(tripEnds).catch(() => ends.m); }
      // names come from stop ids only if the feed's ids are the timetable's (the TTC's are not)
      const trusted = !!routes && stopsMatch(d.vehicles, routes.stops);
      const out: Entity[] = [];
      for (const v of d.vehicles) {
        if (!v.id || !inBounds(v.lat, v.lon, 0.05)) continue;
        const t = v.t ?? d.t ?? now; if (now - t > 10 * 60e3) continue;
        const r = v.route ? routes?.r[v.route] : undefined, kind = vehicleKind(r?.type, v.label ?? v.id, f.rails), rail = kind !== 'bus';
        const short = r?.short ?? v.route ?? '', name = r?.name || short;
        out.push({
          id: `${id}:${v.id}`, kind, source: id, basis: 'observed', label: rail ? name || f.name : short ? `${short}` : f.name,
          lat: v.lat, lon: v.lon, heading: v.bearing, speed: v.speed, t, expires: now + 90e3,
          props: {
            route: rail ? routeKey(v.route ?? '') : short || v.route, routeName: name || undefined, agency: f.name, vehicle: v.label ?? v.id, color: r?.color, trip: v.trip, to: v.trip ? headsignFor(routes?.heads, v.trip, v.route) ?? (trusted && ends.m[v.trip] ? routes?.stops[ends.m[v.trip]]?.name : undefined) : undefined, next: trusted && v.stop ? nearStopName(v, routes?.stops[v.stop]) : undefined,
            status: statusName(v.status), stop: trusted ? v.stop : undefined,
            occupancy: v.occupancy == null ? undefined : OCC[v.occupancy]?.toLowerCase().replace(/_/g, ' '),
          },
        });
      }
      ctx.setEntities(out);
    },
  });
});
