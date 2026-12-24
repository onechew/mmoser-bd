import { defineAdapter } from '../../core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { CITY } from '../../../../shared/city.ts';
import { kindOf } from './gtfs-rt.ts';
import { activeServices, loadSchedule, pointAt, positionAt, serviceDays, type Trip } from './_schedule.ts';
import { routeKey } from './_gtfs.ts';

/**
 * Rail vehicles where the timetable has them, for a transit feed with "schedule": true in city.json, while its live feed
 * does not run (no key yet). Every position is marked "scheduled", never "observed", and carries the feed's note.
 * Once the feed's key is set, this goes quiet and the live feed takes over.
 */
const RAIL = new Set([0, 1, 2, 5, 12, 100, 101, 102, 103, 106, 109, 400, 900]);

export default (CITY.transit ?? []).filter((f) => f.schedule && f.gtfs).map((f) => {
  const id = 'schedule-' + f.id; let tt: (ReturnType<typeof loadSchedule> & { at: number }) | undefined;
  return defineAdapter({
    id,
    intervalMs: 15e3,
    staleAfterMs: 120e3,
    optional: f.key ? [f.key] : undefined,
    async poll(ctx) {
      if (f.key && ctx.secret(f.key)) { ctx.setEntities([]); return; }                  // the live feed runs instead
      const now = Date.now();
      if (!tt || now - tt.at > 24 * 3600e3) {
        const days = serviceDays(now), next = serviceDays(now + 86400e3)[0].day;
        try {
          const zips = await Promise.all([f.gtfs!].flat().map((u) => ctx.buffer(u, { timeoutMs: 90e3, maxBytes: 200e6 })));
          tt = { at: now, ...loadSchedule(zips, RAIL, [...days.map((d) => d.day), next]) };
        } catch (e) { if (!tt) throw e; tt.at = now - 23 * 3600e3; }          // keep yesterday's and try again in an hour
      }
      const out: Entity[] = [];
      // a trip belongs to the service day it started on, so trips after midnight are found on yesterday's
      for (const { day, ref } of serviceDays(now)) {
        const on = activeServices(tt.calendar, tt.dates, day), t = (now - ref) / 1000;
        for (const trip of tt.trips as Trip[]) {
          if (!on.has(trip.service)) continue;
          const at = positionAt(trip.stops, t); if (!at) continue;
          const p = pointAt(trip, at.d); if (!inBounds(p.lat, p.lon, 0.1)) continue;
          const r = tt.routes[trip.route], next = trip.names[at.next];
          out.push({
            id: `${id}:${trip.id}`, kind: kindOf(r?.type), source: id, basis: 'scheduled', label: r?.name ?? trip.route,
            lat: p.lat, lon: p.lon, heading: p.heading, t: now, expires: now + 60e3,
            props: { route: routeKey(trip.route), routeName: r?.name, color: trip.color, agency: f.name, trip: trip.id, to: trip.headsign ?? trip.names[trip.names.length - 1], next: at.stopped ? undefined : next, status: at.stopped ? 'stopped' : 'moving', note: f.note },
          });
        }
      }
      ctx.setEntities(out);
    },
  });
});
