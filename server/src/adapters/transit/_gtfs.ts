import { inflateRawSync } from 'node:zlib';
import { csv } from '../../core/adapter.ts';

/** Just enough protobuf for GTFS-realtime: fields by number, each a list of varints, 32/64-bit values or byte slices. */
type Field = number | Buffer;
export function pb(buf: Buffer): Map<number, Field[]> {
  const out = new Map<number, Field[]>(); let i = 0;
  const varint = () => { let r = 0, m = 1, b; do { if (i >= buf.length) throw new Error('truncated protobuf'); b = buf[i++]; r += (b & 127) * m; m *= 128; } while (b & 128); return r; };
  while (i < buf.length) {
    const tag = varint(), no = Math.floor(tag / 8), wt = tag & 7; let v: Field;
    if (wt === 0) v = varint();
    else if (wt === 1) { v = buf.subarray(i, i + 8); i += 8; }
    else if (wt === 2) { const n = varint(); if (i + n > buf.length) throw new Error('truncated protobuf'); v = buf.subarray(i, i + n); i += n; }
    else if (wt === 5) { v = buf.readFloatLE(i); i += 4; }
    else throw new Error('bad protobuf wire type ' + wt);
    (out.get(no) ?? out.set(no, []).get(no)!).push(v);
  }
  return out;
}
const msg = (m: Map<number, Field[]> | undefined, n: number) => { const v = m?.get(n)?.[0]; return Buffer.isBuffer(v) ? pb(v) : undefined; };
const str = (m: Map<number, Field[]> | undefined, n: number) => { const v = m?.get(n)?.[0]; return Buffer.isBuffer(v) ? v.toString('utf8') : undefined; };
const num = (m: Map<number, Field[]> | undefined, n: number) => { const v = m?.get(n)?.[0]; return typeof v === 'number' ? v : undefined; };

/** GTFS-realtime VehicleStopStatus in words: 0 INCOMING_AT, 1 STOPPED_AT, 2 IN_TRANSIT_TO. */
export const statusName = (n?: number) => (n === 0 ? 'arriving' : n === 1 ? 'stopped' : n === 2 ? 'moving' : undefined);
export interface RtVehicle { id: string; label?: string; trip?: string; route?: string; lat: number; lon: number; bearing?: number; speed?: number; t?: number; status?: number; stop?: string; occupancy?: number }
/** GTFS-realtime VehiclePositions. */
export function vehiclePositions(buf: Buffer): { t?: number; vehicles: RtVehicle[] } {
  const feed = pb(buf), head = msg(feed, 1), vehicles: RtVehicle[] = [];
  for (const e of feed.get(2) ?? []) {
    if (!Buffer.isBuffer(e)) continue;
    const ent = pb(e), v = msg(ent, 4), pos = msg(v, 2), trip = msg(v, 1), desc = msg(v, 8);
    const lat = num(pos, 1), lon = num(pos, 2); if (lat == null || lon == null || (!lat && !lon)) continue;
    const t = num(v, 5);
    vehicles.push({
      id: str(desc, 1) ?? str(ent, 1) ?? '', label: str(desc, 2), trip: str(trip, 1), route: str(trip, 5), lat, lon, bearing: num(pos, 3), speed: num(pos, 5),
      t: t ? t * 1000 : undefined, status: num(v, 4), stop: str(v, 7), occupancy: num(v, 9),
    });
  }
  const t = num(head, 3);
  return { t: t ? t * 1000 : undefined, vehicles };
}

/** Read selected files from a GTFS zip (central directory, stored or deflated; no zip64). */
export function unzip(buf: Buffer, names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  let p = buf.readUInt32LE(e + 16); const n = buf.readUInt16LE(e + 10);
  for (let k = 0; k < n && buf.readUInt32LE(p) === 0x02014b50; k++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    if (names.includes(name)) {
      const data = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), body = buf.subarray(data, data + size);
      out[name] = (method === 8 ? inflateRawSync(body, { maxOutputLength: 50e6 }) : body).toString('utf8');
    }
    p += 46 + nl + xl + cl;
  }
  return out;
}

export interface GtfsRoute { name: string; color?: string; /** route_short_name, the number or letter riders use */ short?: string; /** GTFS route_type */ type?: number }
export function gtfsRoutes(zip: Buffer): Record<string, GtfsRoute> {
  const f = unzip(zip, ['routes.txt']), out: Record<string, GtfsRoute> = {};
  for (const r of csv(f['routes.txt'] ?? '')) out[r.route_id] = { name: r.route_long_name || r.route_short_name, color: /^[0-9a-f]{6}$/i.test(r.route_color) ? '#' + r.route_color : undefined, short: r.route_short_name || undefined, type: r.route_type === '' || r.route_type == null ? undefined : +r.route_type };
  return out;
}

export interface Headsign { route: string; headsign: string }
/** Where each trip is going (trips.txt trip_headsign) and on which route, by trip_id. */
export function headsigns(tripsTxt: string): Record<string, Headsign> {
  const out: Record<string, Headsign> = {}; for (const r of csv(tripsTxt)) if (r.trip_headsign) out[r.trip_id] = { route: r.route_id, headsign: r.trip_headsign }; return out;
}
/** A live trip's destination from the timetable, only if the timetable's trip of that id runs the same route: live trip
 *  ids need not be the timetable's, and one may collide with another route's (the TTC's do). */
export const headsignFor = (h: Record<string, Headsign> | undefined, trip: string, route?: string) => { const x = h?.[trip]; return x && route != null && routeKey(x.route) === routeKey(route) ? x.headsign : undefined; };
/** Stop names (stops.txt), by stop_id. */
export function stopNames(stopsTxt: string): Record<string, string> {
  const out: Record<string, string> = {}; for (const r of csv(stopsTxt)) if (r.stop_name) out[r.stop_id] = r.stop_name; return out;
}
/** Route names, trip destinations and stop names from one GTFS zip. */
export function gtfsNames(zip: Buffer): { routes: Record<string, GtfsRoute>; heads: Record<string, Headsign>; stops: Record<string, StopPlace> } {
  // trips.txt is by far the largest file; a small server leaves it out and goes without destination names
  const f = unzip(zip, process.env.GTFS_HEADSIGNS === '0' ? ['stops.txt'] : ['trips.txt', 'stops.txt']);
  return { routes: gtfsRoutes(zip), heads: headsigns(f['trips.txt'] ?? ''), stops: stopPlaces(f['stops.txt'] ?? '') };
}

/** GTFS-realtime TripUpdates: the stop each live trip ends at (its highest stop_sequence), by trip_id. */
export function tripEnds(buf: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of pb(buf).get(2) ?? []) {
    if (!Buffer.isBuffer(e)) continue;
    const tu = msg(pb(e), 3), trip = str(msg(tu, 1), 1); if (!trip) continue;
    let best = -1, stop: string | undefined;
    for (const s of tu?.get(2) ?? []) { if (!Buffer.isBuffer(s)) continue; const m = pb(s), q = num(m, 1) ?? -1, id = str(m, 4); if (id && q >= best) { best = q; stop = id; } }
    if (stop) out[trip] = stop;
  }
  return out;
}

/** A route id without the timetable version some agencies put in front of it ("11260127-LW" → "LW"), so lines and
 *  vehicles keep matching after the timetable is republished. */
export const routeKey = (id: string) => id.replace(/^\d{6,}-/, '');

export interface StopPlace { name: string; lat: number; lon: number }
/** Stops (stops.txt) with where they are, by stop_id. */
export function stopPlaces(stopsTxt: string): Record<string, StopPlace> {
  const out: Record<string, StopPlace> = {}; for (const r of csv(stopsTxt)) if (r.stop_name) out[r.stop_id] = { name: r.stop_name, lat: +r.stop_lat, lon: +r.stop_lon }; return out;
}
const near = (v: { lat: number; lon: number }, s: StopPlace, m = 1500) => Math.hypot((s.lat - v.lat) * 111e3, (s.lon - v.lon) * 111e3 * Math.cos((v.lat * Math.PI) / 180)) < m;
/** Do a feed's stop ids name the timetable's stops? Some agencies number them differently live (the TTC): then most
 *  vehicles are kilometres from the stop their id names, and no name may be taken from them. */
export function stopsMatch(vs: { lat: number; lon: number; stop?: string }[], stops: Record<string, StopPlace>): boolean {
  const w = vs.filter((v) => v.stop); if (w.length < 20) return true;
  return w.filter((v) => stops[v.stop!] && near(v, stops[v.stop!])).length >= 0.5 * w.length;
}
/** a stop's name, only if the vehicle is near it */
export const nearStopName = (v: { lat: number; lon: number }, s?: StopPlace) => (s && near(v, s) ? s.name : undefined);
