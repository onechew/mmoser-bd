import type { Entity } from '../../../../shared/model.ts';
import { pointAt, positionAt, serviceDays, type Stop } from '../../../../server/src/adapters/transit/_schedule.ts';

/**
 * The TTC subway and light rail (Lines 5 and 6), simulated: the TTC publishes no live positions for them. Trains leave each terminal as often as the
 * timetable has them in that hour, spread evenly through it, and run at the line's average speed, waiting DWELL seconds
 * at each station between the ends. subway.json holds each line's way, stations, speed and trains per hour
 * (bake/subway.py makes it from the TTC timetable). Every train is marked "simulated".
 */
export const DWELL = 25;
export type DayType = 'weekday' | 'saturday' | 'sunday';
export interface SubwayDir { to: string; kmh: number; line: [number, number][]; stations: [string, number][]; departures: Record<DayType, number[]> }
export interface SubwayLine { id: string; name: string; color: string; /** light rail (Lines 5 and 6); subway when not given */ kind?: 'subway' | 'lightrail'; dirs: SubwayDir[] }

/** Departure times (seconds after the service day's midnight) from trains per hour, spread evenly through each hour. */
export function departures(perHour: number[]): number[] {
  const out: number[] = [];
  perHour.forEach((n, h) => { for (let i = 0; i < n; i++) out.push(h * 3600 + ((i + 0.5) * 3600) / n); });
  return out;
}

/** A run from the first station to the last: at a steady speed between stations, waiting at each one between the ends,
 *  taking as long in all as the line's average speed says. */
export function run(d: SubwayDir): Stop[] {
  const st = d.stations, d0 = st[0][1], span = st[st.length - 1][1] - d0, total = span / (d.kmh / 3.6);
  const v = span / Math.max(total * 0.5, total - DWELL * Math.max(0, st.length - 2));
  const out: Stop[] = []; let t = 0;
  st.forEach(([, m], i) => {
    if (i) t += (m - st[i - 1][1]) / v;
    const wait = i > 0 && i < st.length - 1 ? DWELL : 0;
    out.push({ arr: t, dep: t + wait, d: m - d0 }); t += wait;
  });
  return out;
}

/** The service a date (YYYYMMDD) runs: Sunday service on Christmas and New Year's Day. */
export function dayType(ymd: string): DayType {
  if (ymd.endsWith('1225') || ymd.endsWith('0101')) return 'sunday';
  const w = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8))).getUTCDay();
  return w === 0 ? 'sunday' : w === 6 ? 'saturday' : 'weekday';
}

const NOTE = 'Simulated: the TTC publishes no live positions for its subway and light rail, so trains run at the timetable’s frequency and average speed.';
const prepared = new WeakMap<SubwayDir, { stops: Stop[]; line: [number, number][]; cum: number[]; deps: Partial<Record<DayType, number[]>> }>();
function prep(d: SubwayDir) {
  let p = prepared.get(d);
  if (!p) {
    const cum = [0], R = Math.PI / 180;
    for (let i = 1; i < d.line.length; i++) { const a = d.line[i - 1], b = d.line[i], x = (b[1] - a[1]) * R * Math.cos(((a[0] + b[0]) / 2) * R); cum.push(cum[i - 1] + Math.hypot(x, (b[0] - a[0]) * R) * 6371e3); }
    p = { stops: run(d), line: d.line, cum, deps: {} }; prepared.set(d, p);
  }
  return p;
}

/** Every simulated train running at `now` (ms). */
export function subwayTrains(lines: SubwayLine[], now: number): Entity[] {
  const out: Entity[] = [];
  for (const { day, ref } of serviceDays(now)) {
    const type = dayType(day), t = (now - ref) / 1000;
    for (const L of lines) L.dirs.forEach((d, k) => {
      const p = prep(d), deps = (p.deps[type] ??= departures(d.departures[type] ?? [])), end = p.stops[p.stops.length - 1].arr;
      deps.forEach((dep, n) => {
        if (t < dep || t > dep + end) return;
        const at = positionAt(p.stops, t - dep); if (!at) return;
        const q = pointAt(p, d.stations[0][1] + at.d);
        out.push({
          id: `subway-ttc:${L.id}-${k}-${day}-${n}`, kind: L.kind ?? 'subway', source: 'subway-ttc', basis: 'simulated', label: L.name,
          lat: q.lat, lon: q.lon, heading: q.heading, t: now, expires: now + 60e3,
          props: { route: L.id, routeName: L.name, color: L.color, agency: 'TTC', to: d.to, next: at.stopped ? undefined : d.stations[at.next][0], status: at.stopped ? 'stopped' : 'moving', note: NOTE },
        });
      });
    });
  }
  return out;
}
