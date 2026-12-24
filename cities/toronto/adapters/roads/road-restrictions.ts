import { defineAdapter, plain } from '../../../../server/src/core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';
import { CITY } from '../../../../shared/city.ts';

/**
 * The City of Toronto's road restrictions (RODARS): closures and lane restrictions with the stretch of road each covers,
 * from the City's open data feed. A full closure is a road closure; a lane restriction of medium or high impact is street
 * work. Only what is on now or starts within twelve hours is kept.
 */
const URL_ = 'https://secure.toronto.ca/opendata/cart/road_restrictions/v3?format=json';
const AHEAD = 12 * 3600e3;

/** The cause, which the feed sometimes gives as a little JSON table of options. */
function cause(s?: string | null): string | undefined {
  if (!s) return undefined;
  if (s.startsWith('{')) { try { const o = JSON.parse(s).tabledata?.[0]?.Option; return o ? String(o) : undefined; } catch { /* a plain string after all */ } }
  return s === 'Unknown' || s === 'Other' ? undefined : s;
}

/** at most n points, the ends kept */
const thin = <T,>(a: T[], n: number) => (a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.round((i * (a.length - 1)) / (n - 1))]));

export function restrictionEvents(list: any[], now: number): CityEvent[] {
  const out: CityEvent[] = [];
  for (const r of list) {
    const start = +r.startTime, end = +r.endTime;
    if (r.expired || !(end > now) || start > now + AHEAD) continue;
    const closed = r.type === 'ROAD_CLOSED';
    if (!closed && r.currImpact !== 'Medium' && r.currImpact !== 'High') continue;       // hundreds, not a thousand: minor lane work is left out
    const between = r.fromRoad && r.toRoad ? `${r.fromRoad} to ${r.toRoad}` : r.atRoad ? `at ${r.atRoad}` : undefined;
    const path = String(r.geoPolyline ?? '').match(/-?\d+\.\d+,-?\d+\.\d+/g)?.map((p) => { const [lon, lat] = p.split(',').map(Number); return [lat, lon]; }) ?? [];
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: CITY.tz }).format(now);   // the city's day, not the server's
    out.push({
      id: 'toronto-road-restrictions:' + r.id, kind: closed ? 'road-closure' : 'construction', source: 'toronto-road-restrictions', basis: 'scheduled',
      title: closed ? `${r.road} closed${between ? ', ' + between : ''}` : `${r.road}: lane restrictions${between ? ', ' + between : ''}`,
      detail: r.description ? plain(String(r.description), 240) : undefined, lat: +r.latitude, lon: +r.longitude, place: r.district ? String(r.district).toLowerCase().replace(/\b\w/g, (c: string) => c.toUpperCase()) : undefined,
      t: Math.min(now, start), start, end, severity: closed || r.currImpact === 'High' ? 1 : 0, expires: end, url: r.URL || undefined,
      props: { path: path.length > 1 ? thin(path, 20) : undefined, cause: cause(r.workEventType), contractor: r.contractor || undefined, impact: r.currImpact || undefined,
        hours: r.scheduleEveryday ?? r['schedule' + day] ?? undefined, period: r.workPeriod || undefined, planned: r.planned ? 'Planned' : 'Emergency' },
    } as CityEvent);
  }
  return out;
}

export default defineAdapter({
  id: 'toronto-road-restrictions',
  intervalMs: 5 * 60e3,
  staleAfterMs: 30 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<{ Closure: any[] }>(URL_, { timeoutMs: 30e3 });
    ctx.setEvents(restrictionEvents(d.Closure ?? [], Date.now()));
  },
});
