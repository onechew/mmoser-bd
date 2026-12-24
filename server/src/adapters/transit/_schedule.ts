import { csv, localDate, localTime } from '../../core/adapter.ts';
import { unzip } from './_gtfs.ts';

/** "25:10:00" → seconds after the service day's midnight (GTFS times run past 24:00 for trips after midnight). */
export const secs = (s: string) => { const [h, m, x] = s.split(':').map(Number); return h * 3600 + m * 60 + (x || 0); };

/** The services that run on a date (YYYYMMDD): calendar.txt's week and range, then calendar_dates.txt's exceptions. */
export function activeServices(calendarTxt: string, datesTxt: string, ymd: string): Set<string> {
  const day = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8))).getUTCDay()];
  const on = new Set<string>();
  for (const r of csv(calendarTxt)) if (r[day] === '1' && r.start_date <= ymd && ymd <= r.end_date) on.add(r.service_id);
  for (const r of csv(datesTxt)) if (r.date === ymd) { if (r.exception_type === '1') on.add(r.service_id); else on.delete(r.service_id); }
  return on;
}

/** The service days a moment may belong to, today's first: each with its GTFS reference time, noon less twelve hours
 *  (local midnight except on the days the clocks change). Yesterday is counted on the calendar, not 24 hours back. */
export function serviceDays(now: number): { day: string; ref: number }[] {
  const today = localDate(now), [y, m, d] = today.split('-').map(Number), prev = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  return [today, prev].map((iso) => ({ day: iso.replace(/-/g, ''), ref: localTime(iso + ' 12:00')! - 12 * 3600e3 }));
}

export interface Stop { arr: number; dep: number; d: number }
/** Where a trip is at t (seconds of its service day): metres along its line, the next stop's index, and whether it is
 *  standing at a stop. Undefined before its first departure and after its last arrival. */
export function positionAt(S: Stop[], t: number): { d: number; next: number; stopped: boolean } | undefined {
  if (!S.length || t < S[0].dep || t > S[S.length - 1].arr) return undefined;
  for (let i = 0; i < S.length; i++) {
    if (t >= S[i].arr && t <= S[i].dep) return { d: S[i].d, next: Math.min(i + 1, S.length - 1), stopped: true };
    if (i + 1 < S.length && t > S[i].dep && t < S[i + 1].arr) {
      const k = (t - S[i].dep) / (S[i + 1].arr - S[i].dep); return { d: S[i].d + (S[i + 1].d - S[i].d) * k, next: i + 1, stopped: false };
    }
  }
  return { d: S[S.length - 1].d, next: S.length - 1, stopped: true };
}

export interface Trip { id: string; route: string; service: string; headsign?: string; color?: string; stops: Stop[]; names: string[]; line: [number, number][]; cum: number[] }
/** The trips of the routes of the given GTFS route types, with their stops placed along their shapes (metres). */
export function loadSchedule(zips: Buffer[], types: Set<number>, days?: string[]): { trips: Trip[]; calendar: string; dates: string; routes: Record<string, { name: string; short?: string; type: number; color?: string }> } {
  const trips: Trip[] = [], routes: Record<string, { name: string; short?: string; type: number; color?: string }> = {}; let calendar = '', dates = '';
  for (const zip of zips) {
    const f = unzip(zip, ['routes.txt', 'trips.txt', 'stop_times.txt', 'stops.txt', 'shapes.txt', 'calendar.txt', 'calendar_dates.txt']);
    calendar += (calendar ? (f['calendar.txt'] ?? '').replace(/^[^\n]*\n/, '') : f['calendar.txt'] ?? '');
    dates += (dates ? (f['calendar_dates.txt'] ?? '').replace(/^[^\n]*\n/, '') : f['calendar_dates.txt'] ?? '');
    const rs = new Set<string>();
    for (const r of csv(f['routes.txt'] ?? '')) if (types.has(+r.route_type)) { rs.add(r.route_id); routes[r.route_id] = { name: r.route_long_name || r.route_short_name, short: r.route_short_name || undefined, type: +r.route_type, color: /^[0-9a-f]{6}$/i.test(r.route_color) ? '#' + r.route_color : undefined }; }
    const tr = new Map<string, { route: string; service: string; headsign?: string; shape: string }>();
    // only the trips of the days asked for (the timetable holds weeks of them; GO: 36,000 trips, about 300 a day)
    const keep = days ? new Set(days.flatMap((d) => [...activeServices(f['calendar.txt'] ?? '', f['calendar_dates.txt'] ?? '', d)])) : undefined;
    for (const r of csv(f['trips.txt'] ?? '')) if (rs.has(r.route_id) && (!keep || keep.has(r.service_id))) tr.set(r.trip_id, { route: r.route_id, service: r.service_id, headsign: r.trip_headsign || undefined, shape: r.shape_id });
    const stops: Record<string, { name: string; lat: number; lon: number }> = {};
    for (const r of csv(f['stops.txt'] ?? '')) stops[r.stop_id] = { name: r.stop_name, lat: +r.stop_lat, lon: +r.stop_lon };
    // stop_times is large (GO: 41 MB): read it line by line, keeping only the chosen trips
    const st = new Map<string, [number, number, number, string][]>(), text = f['stop_times.txt'] ?? '', head = text.slice(0, text.indexOf('\n')).replace(/^﻿/, '').trim().split(',');
    const iT = head.indexOf('trip_id'), iA = head.indexOf('arrival_time'), iD = head.indexOf('departure_time'), iS = head.indexOf('stop_id'), iQ = head.indexOf('stop_sequence');
    for (let a = text.indexOf('\n') + 1, b; a > 0 && a < text.length; a = b + 1) {   // without splitting 41 MB at once
      b = text.indexOf('\n', a); if (b < 0) b = text.length;
      const comma = text.indexOf(',', a), id = iT === 0 ? text.slice(a, comma) : undefined;
      if (id !== undefined && !tr.has(id)) continue;
      const c = text.slice(a, b).replace(/\r$/, '').split(','); if (!tr.has(c[iT])) continue;
      (st.get(c[iT]) ?? st.set(c[iT], []).get(c[iT])!).push([+c[iQ], secs(c[iA]), secs(c[iD]), c[iS]]);
    }
    const shp = new Map<string, [number, number, number][]>(), want = new Set([...tr.values()].map((t) => t.shape));
    const sx = f['shapes.txt'] ?? '', sh = sx.slice(0, sx.indexOf('\n')).replace(/^\uFEFF/, '').trim().split(','), jI = sh.indexOf('shape_id'), jQ = sh.indexOf('shape_pt_sequence'), jA = sh.indexOf('shape_pt_lat'), jO = sh.indexOf('shape_pt_lon');
    for (let a = sx.indexOf('\n') + 1, b; a > 0 && a < sx.length; a = b + 1) {      // line by line, keeping the shapes in use
      b = sx.indexOf('\n', a); if (b < 0) b = sx.length;
      const c = sx.slice(a, b).replace(/\r$/, '').split(','); if (!want.has(c[jI])) continue;
      (shp.get(c[jI]) ?? shp.set(c[jI], []).get(c[jI])!).push([+c[jQ], +c[jA], +c[jO]]);
    }
    const lines = new Map<string, { line: [number, number][]; cum: number[] }>();
    for (const [id, pts] of shp) {
      pts.sort((a, b) => a[0] - b[0]); const line = pts.map((p): [number, number] => [p[1], p[2]]), cum = [0];
      for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + metres(line[i - 1], line[i]));
      lines.set(id, { line, cum });
    }
    for (const [id, t] of tr) {
      const s = (st.get(id) ?? []).sort((a, b) => a[0] - b[0]), L = lines.get(t.shape); if (s.length < 2 || !L) continue;
      let from = 0; const out: Stop[] = [];
      for (const [, arr, dep, sid] of s) { const p = stops[sid]; const d = p ? along(L, [p.lat, p.lon], from) : from; from = d; out.push({ arr, dep, d }); }
      trips.push({ id, route: t.route, service: t.service, headsign: t.headsign, color: routes[t.route]?.color, stops: out, names: s.map(([, , , sid]) => stops[sid]?.name ?? ''), ...L });
    }
  }
  return { trips, calendar, dates, routes };
}

const metres = (a: [number, number], b: [number, number]) => { const k = Math.PI / 180, x = (b[1] - a[1]) * k * Math.cos(((a[0] + b[0]) / 2) * k), y = (b[0] - a[0]) * k; return Math.hypot(x, y) * 6371e3; };
/** metres along a line to the point nearest p, searching from `from` on (stops come in order) */
function along(L: { line: [number, number][]; cum: number[] }, p: [number, number], from: number): number {
  let best = from, bd = Infinity;
  for (let i = 0; i < L.line.length - 1; i++) {
    if (L.cum[i + 1] < from - 1) continue;
    const a = L.line[i], b = L.line[i + 1], k = Math.cos((a[0] * Math.PI) / 180), dx = (b[1] - a[1]) * k, dy = b[0] - a[0], l2 = dx * dx + dy * dy || 1e-12;
    const u = Math.max(0, Math.min(1, (((p[1] - a[1]) * k) * dx + (p[0] - a[0]) * dy) / l2)), q: [number, number] = [a[0] + dy * u, a[1] + (dx * u) / k], d = metres(p, q);
    if (d < bd) { bd = d; best = L.cum[i] + (L.cum[i + 1] - L.cum[i]) * u; }
  }
  return best;
}
/** the point and bearing (degrees) d metres along a line */
export function pointAt(L: { line: [number, number][]; cum: number[] }, d: number): { lat: number; lon: number; heading: number } {
  let i = 0; while (i < L.cum.length - 2 && L.cum[i + 1] < d) i++;
  const a = L.line[i], b = L.line[i + 1] ?? a, u = Math.max(0, Math.min(1, (d - L.cum[i]) / Math.max(1e-6, L.cum[i + 1] - L.cum[i])));
  const k = Math.cos((a[0] * Math.PI) / 180);
  return { lat: a[0] + (b[0] - a[0]) * u, lon: a[1] + (b[1] - a[1]) * u, heading: ((Math.atan2((b[1] - a[1]) * k, b[0] - a[0]) * 180) / Math.PI + 360) % 360 };
}
