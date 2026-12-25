import { defineAdapter, localTime } from '../../../../server/src/core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';

/**
 * Toronto Fire Services' active incidents: every call still open, refreshed every few minutes. Only fires are kept.
 * The feed gives no coordinates, only a street and the two cross streets the call lies between (or, with no street,
 * the corner itself), so each fire is placed with the City's intersection file: midway along the block when both
 * corners are found, at the one corner otherwise. A call leaves the feed when it closes, so a fire stays on the map
 * exactly as long as it is open.
 */
const URL_ = 'https://www.toronto.ca/data/fire/livecad.xml';
const INTERSECTIONS = 'https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/2c83f641-7808-49ba-b80f-7011851d4e27/resource/eb42b978-02ad-4528-a033-8bebb9360c57/download/centreline-intersection-4326.csv';

export interface Incident { num: string; type: string; street: string; cross: string[]; dispatched: string; alarm: number; beat: string; units: string[] }

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m));
const tag = (s: string, k: string) => decode(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`).exec(s)?.[1] ?? '').trim();

export function parseIncidents(xml: string): Incident[] {
  return [...xml.matchAll(/<event>([\s\S]*?)<\/event>/g)].map(([, s]) => ({
    num: tag(s, 'event_num'), type: tag(s, 'event_type'),
    street: tag(s, 'prime_street').replace(/,\s*[A-Z]{2}$/, '').trim(),   // ", ET": the old city it is in
    cross: tag(s, 'cross_streets').split('/').map((x) => x.trim()).filter(Boolean),
    dispatched: tag(s, 'dispatch_time'), alarm: Number(tag(s, 'alarm_lev')) || 0, beat: tag(s, 'beat'),
    units: tag(s, 'units_disp').split(',').map((x) => x.trim()).filter(Boolean),
  }));
}

/** One CSV line into fields, honouring quotes. */
function fields(line: string): string[] {
  const out: string[] = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}

const key = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').trim();
/** a street without its direction: "LAKE SHORE BLVD W" → "LAKE SHORE BLVD" */
const base = (k: string) => k.replace(/ [NESW]$/, '');
type LL = [number, number];

/** The City's intersection file, by street name: where each street meets each other one. */
export class Intersections {
  private by = new Map<string, { names: Set<string>; at: LL }[]>(); private parts = new Map<string, Set<string>>(); size = 0;
  static fromCsv(text: string): Intersections {
    const ix = new Intersections(), lines = text.split(/\r?\n/), head = fields(lines[0]), d = head.indexOf('INTERSECTION_DESC'), g = head.indexOf('geometry');
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue; const f = fields(lines[i]), m = /\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)/.exec(f[g] ?? ''); if (!m || !f[d]) continue;
      const names = new Set(f[d].split('/').map(key)), at: LL = [+m[2], +m[1]];
      for (const n of names) {
        let l = ix.by.get(n); if (!l) ix.by.set(n, (l = [])); l.push({ names, at });
        const b = base(n); if (b !== n) { let p = ix.parts.get(b); if (!p) ix.parts.set(b, (p = new Set())); p.add(n); }
      }
      ix.size++;
    }
    return ix;
  }
  /** The streets a name may mean: itself, or when the feed leaves off the direction, its east and west (or north and south) parts. */
  private named(s: string): string[] { const k = key(s); return this.by.has(k) ? [k] : [...(this.parts.get(k) ?? [])]; }
  /** Every place where these two streets meet. */
  at(a: string, b: string): LL[] {
    const B = this.named(b); return this.named(a).flatMap((A) => (this.by.get(A) ?? []).filter((x) => B.some((n) => x.names.has(n))).map((x) => x.at));
  }
}

const metres = (a: LL, b: LL) => Math.hypot((b[0] - a[0]) * 111_320, (b[1] - a[1]) * 111_320 * Math.cos((a[0] * Math.PI) / 180));
const bearing = (a: LL, b: LL) => ((Math.atan2((b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180), b[0] - a[0]) * 180) / Math.PI + 360) % 360;
const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Where a call is, the way the street runs there, and how to say it. */
function locate(i: Incident, ix: Intersections): { at: LL; heading?: number; place: string } | undefined {
  if (!i.street) {
    if (i.cross.length < 2) return undefined; const [p] = ix.at(i.cross[0], i.cross[1]);
    return p && { at: p, place: `${title(i.cross[0])} at ${title(i.cross[1])}` };
  }
  const a = i.cross[0] ? ix.at(i.street, i.cross[0]) : [], b = i.cross[1] ? ix.at(i.street, i.cross[1]) : [];
  const place = i.cross.length >= 2 ? `${title(i.street)}, between ${title(i.cross[0])} and ${title(i.cross[1])}` : i.cross.length ? `${title(i.street)} near ${title(i.cross[0])}` : title(i.street);
  if (a.length && b.length) {
    let best: [LL, LL] = [a[0], b[0]], d = Infinity;
    for (const p of a) for (const q of b) { const m = metres(p, q); if (m < d) { d = m; best = [p, q]; } }
    const [p, q] = best; return { at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], heading: d > 1 ? bearing(p, q) : undefined, place };
  }
  const p = a[0] ?? b[0]; return p && { at: p, place };
}

/** The fires among the open calls, each placed on the map; a fire that cannot be placed is left out. */
export function fireEvents(list: Incident[], ix: Intersections): CityEvent[] {
  const out: CityEvent[] = [];
  for (const i of list) {
    const m = /^fire\b\s*-?\s*(.*)$/i.exec(i.type); if (!m) continue;
    const where = locate(i, ix); if (!where) continue;
    const what = m[1].replace(/\s+/g, ' ').trim().toLowerCase(), t = localTime(i.dispatched) ?? Date.now();
    out.push({
      id: 'toronto-fire:' + i.num, kind: 'fire', source: 'toronto-fire', basis: 'observed',
      title: what ? what[0].toUpperCase() + what.slice(1) + ' fire' : 'Fire', place: where.place, lat: where.at[0], lon: where.at[1],
      t, start: t, severity: i.alarm >= 2 ? 3 : i.alarm === 1 ? 2 : 1,
      props: { alarm: i.alarm, unitsSent: i.units.length, units: i.units, station: i.beat, heading: where.heading, incident: i.num },
    });
  }
  return out;
}

let ix: { at: number; v: Intersections } | undefined;
export default defineAdapter({
  id: 'toronto-fire',
  intervalMs: 60e3,
  staleAfterMs: 15 * 60e3,
  async poll(ctx) {
    // the intersection file changes rarely and is 12 MB, so it is read once a day
    if (!ix || Date.now() - ix.at > 24 * 3600e3) { try { ix = { at: Date.now(), v: Intersections.fromCsv(await ctx.text(INTERSECTIONS, { timeoutMs: 120e3 })) }; ctx.log(`intersections ${ix.v.size}`); } catch (e) { if (!ix) throw e; } }
    const list = parseIncidents(await ctx.text(URL_, { timeoutMs: 30e3 }));
    const ev = fireEvents(list, ix.v), fires = list.filter((i) => /^fire\b/i.test(i.type)).length;
    if (ev.length < fires) ctx.log(`${fires - ev.length} of ${fires} fires could not be placed`);
    ctx.setEvents(ev);
  },
});
