/**
 * The rules behind a fire on the map, kept apart from the drawing so they can be tested: which icon a fire wears,
 * which truck each unit sent is drawn as, where the trucks park, and which fires are new enough to ring the bell for.
 */

/** The icon for an alarm level: a plain flame below the first alarm, then the level, up to five. */
export const alarmIcon = (alarm: number) => (alarm >= 1 ? `fire${Math.min(5, Math.floor(alarm))}` : 'fire');

/** Whether a fire of this kind is in a building (and its icon goes on the roof), not outdoors or in a vehicle. */
export const inBuilding = (title: string) => !/grass|rubbish|brush|vehicle|car|outdoor|dumpster|tree|hydro pole|transformer/i.test(title);

export type Truck = 'pumper' | 'aerial' | 'rescue' | 'command';
/** A unit's call sign → the truck drawn for it (Toronto Fire's letters: P pumper, A/LA/T aerial or tower, R rescue, S squad,
 *  HZ hazmat, HR highrise, C/CMD/D command). Fireboats are left out: they are on the water, not at the curb. */
export function truckKind(unit: string): Truck | null {
  const p = /^[A-Z]+/.exec(unit.toUpperCase())?.[0] ?? '';
  if (p === 'FB') return null;
  if (p === 'A' || p === 'LA' || p === 'T' || p === 'AT') return 'aerial';
  if (p === 'R' || p === 'S' || p === 'HZ' || p === 'HR' || p === 'HM') return 'rescue';
  if (p === 'C' || p === 'CMD' || p === 'D' || p === 'DC' || p === 'PL') return 'command';
  return 'pumper';
}

/** Where trucks of these lengths park around a fire, in metres east (x) and south (z) of it: in pairs either side of the
 *  street's centre line, each pair as long as its longer truck with 1.5 m between pairs, the whole line centred on the
 *  fire, all facing the way the street runs (degrees clockwise from north). */
export function parkTrucks(lengths: number[], heading: number): { x: number; z: number; heading: number }[] {
  const h = (heading * Math.PI) / 180, f = [Math.sin(h), -Math.cos(h)], r = [Math.cos(h), Math.sin(h)], GAP = 1.5;
  const rows: number[] = []; for (let i = 0; i < lengths.length; i += 2) rows.push(Math.max(lengths[i], lengths[i + 1] ?? 0));
  const total = rows.reduce((s, l) => s + l, 0) + GAP * Math.max(0, rows.length - 1), mid: number[] = [];
  let at = -total / 2; for (const l of rows) { mid.push(at + l / 2); at += l + GAP; }
  return lengths.map((_, i) => {
    const a = mid[Math.floor(i / 2)], b = i % 2 ? 3.2 : -3.2;
    return { x: a * f[0] + b * r[0], z: a * f[1] + b * r[1], heading };
  });
}

/** Which way to line the trucks up: the street's direction (`prefer`) when they all fit there; otherwise the direction, in
 *  15° steps, that puts the fewest of them inside a building (a curved street's two corners can point across it), the
 *  smaller turn winning a tie. Nowhere better: the street's direction stands. */
export function parkHeading(lengths: number[], prefer: number, blocked: (x: number, z: number) => boolean): number {
  const count = (h: number) => parkTrucks(lengths, h).filter((p) => blocked(p.x, p.z)).length;
  let best = prefer, bn = count(prefer);
  for (let turn = 15; turn <= 90 && bn > 0; turn += 15) for (const h of [prefer + turn, prefer - turn]) { const n = count(h); if (n < bn) { bn = n; best = (h + 360) % 360; } }
  return best;
}

/** Which fires are new: none on the first look (those were burning before the page opened), then any never seen before. */
export class FireWatch {
  private seen = new Set<string>(); private first = true;
  update(ids: Iterable<string>): string[] {
    const fresh: string[] = []; for (const id of ids) if (!this.seen.has(id)) { this.seen.add(id); if (!this.first) fresh.push(id); }
    this.first = false; return fresh;
  }
}
