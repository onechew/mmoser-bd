import { distM } from '../../core/adapter.ts';
import type { Entity } from '../../../../shared/model.ts';

/** One aircraft in a saved frame, as the warm start reads it. */
export interface ParkedRow { t: number; id: string; lat: number; lon: number; alt: number; heading: number; speed: number; label: string; type?: string; ground: boolean }

/**
 * Aircraft parked at the airport. A plane that stops on the ground there and turns its transponder off drops out of the
 * live feed; it stays here, at its last reported position and heading, until the same plane reports again, another
 * reports where it stands, or 36 hours pass. Each poll's live aircraft go in; the parked set comes out. Only a plane seen
 * standing still in several separate reports at one spot is parked: one stopped for a moment on a taxiway and then lost
 * from coverage is not, as it would stand there long after it had moved on.
 */
export class Parked {
  private last = new Map<string, Entity>();
  private parked = new Map<string, Entity>();
  /** each live and parked plane's ICAO hex, kept here and never published: the same aircraft can come back under another id */
  private hexOf = new Map<string, string>();
  /** each live plane's run of still reports at one spot: where, how many, and the last report's time */
  private runs = new Map<string, { lat: number; lon: number; n: number; t: number }>();
  private radiusM: number; private stillMps: number; private clearM: number; private maxAgeMs: number; private runways: [number, number, number, number][]; private runwayM: number; private minStill: number;
  /** runways: [lat, lon, lat, lon] of each runway's two ends; a plane standing within runwayM of one is holding, not parked */
  constructor(private airport: { lat: number; lon: number }, o: { radiusM?: number; stillMps?: number; clearM?: number; maxAgeMs?: number; runways?: [number, number, number, number][]; runwayM?: number; minStill?: number } = {}) {
    this.radiusM = o.radiusM ?? 4000; this.stillMps = o.stillMps ?? 0.5; this.minStill = o.minStill ?? 3; this.clearM = o.clearM ?? 25; this.maxAgeMs = o.maxAgeMs ?? 36 * 3600e3; this.runways = o.runways ?? []; this.runwayM = o.runwayM ?? 50;
  }
  private onRunway(lat: number, lon: number) {
    const k = Math.cos((lat * Math.PI) / 180) * 111_320, xy = (a: number, b: number) => [(b - lon) * k, (a - lat) * 111_320];
    return this.runways.some(([a1, b1, a2, b2]) => {
      const [x1, y1] = xy(a1, b1), [x2, y2] = xy(a2, b2), dx = x2 - x1, dy = y2 - y1, u = Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x1 + dx * u, y1 + dy * u) < this.runwayM;
    });
  }
  private still(lat: number, lon: number, ground: boolean, speed: number | undefined) {
    return ground && (speed ?? 0) < this.stillMps && distM(lat, lon, this.airport.lat, this.airport.lon) < this.radiusM && !this.onRunway(lat, lon);
  }
  /** the run of still reports a plane is on after this report: it grows by one at the same spot and a new time */
  private extend(r: { lat: number; lon: number; n: number; t: number } | undefined, lat: number, lon: number, t: number, still: boolean) {
    if (!still) return undefined;
    if (r && distM(lat, lon, r.lat, r.lon) < this.clearM) return t === r.t ? r : { lat, lon, n: r.n + 1, t };
    return { lat, lon, n: 1, t };
  }
  private park(e: Entity) {
    // one plane to a stand: the later of two parked in the same place is the one there now
    for (const [id, p] of this.parked) if (id !== e.id && distM(e.lat, e.lon, p.lat, p.lon) < this.clearM) { if (p.t > e.t) return; this.parked.delete(id); }
    this.parked.set(e.id, {
      id: 'parked:' + e.id, kind: e.kind, source: e.source, basis: 'estimated', label: e.label,
      lat: e.lat, lon: e.lon, alt: e.alt, heading: e.heading, speed: 0, t: e.t,
      props: { ...e.props, onGround: true, parked: true, live: e.id, since: e.t },
    });
  }
  /** The parked set after a poll that reported these live aircraft. hex: each live id's ICAO hex; withheld: the hexes of
   *  planes withheld for privacy this poll, which count as present, so they are neither parked nor kept parked. */
  update(live: Entity[], now: number, o: { hex?: Map<string, string>; withheld?: Set<string> } = {}): Entity[] {
    const ids = new Set(live.map((e) => e.id)), present = new Set([...(o.withheld ?? []), ...live.map((e) => o.hex?.get(e.id)).filter((h): h is string => !!h)]);
    for (const [id, h] of o.hex ?? []) this.hexOf.set(id, h);
    for (const [id, e] of this.last) { const h = this.hexOf.get(id); if (!ids.has(id) && !(h && present.has(h)) && (this.runs.get(id)?.n ?? 0) >= this.minStill) this.park(e); }
    for (const [id, p] of this.parked) { const h = this.hexOf.get(id);
      if (ids.has(id) || (h && present.has(h)) || now - p.t > this.maxAgeMs || live.some((e) => distM(e.lat, e.lon, p.lat, p.lon) < this.clearM)) this.parked.delete(id); }
    for (const id of this.hexOf.keys()) if (!ids.has(id) && !this.parked.has(id)) this.hexOf.delete(id);
    this.last = new Map(live.filter((e) => e.kind === 'aircraft').map((e) => [e.id, e]));
    const runs = new Map<string, { lat: number; lon: number; n: number; t: number }>();
    for (const [id, e] of this.last) { const r = this.extend(this.runs.get(id), e.lat, e.lon, e.t, this.still(e.lat, e.lon, e.props.onGround === true, e.speed)); if (r) runs.set(id, r); }
    this.runs = runs;
    return [...this.parked.values()];
  }
  /** Planes parked in saved frames (oldest first) and not seen since: each one's last rows decide, as live reports do. */
  seed(rows: ParkedRow[], now: number) {
    const lastRow = new Map<string, ParkedRow>(), run = new Map<string, { lat: number; lon: number; n: number; t: number } | undefined>();
    for (const r of rows) { lastRow.set(r.id, r); run.set(r.id, this.extend(run.get(r.id), r.lat, r.lon, r.t, this.still(r.lat, r.lon, r.ground, r.speed))); }
    for (const r of [...lastRow.values()].sort((a, b) => a.t - b.t)) {
      if (now - r.t > this.maxAgeMs || (run.get(r.id)?.n ?? 0) < this.minStill) continue;
      this.park({ id: r.id, kind: 'aircraft', source: 'aircraft', basis: 'observed', label: r.label, lat: r.lat, lon: r.lon, alt: r.alt, heading: r.heading < 0 ? undefined : r.heading, speed: r.speed, t: r.t, props: { type: r.type, onGround: true } });
    }
  }
  /** Seeds from saved frames, read in short windows over the last maxAgeMs with a pause between them, so a server
   *  starting up keeps serving; only each plane's latest few rows are kept. read(from, to, each) passes on that window's rows. */
  async seedFrom(read: (from: number, to: number, each: (r: ParkedRow) => void) => void, now: number, stepMs = 1800e3) {
    const last = new Map<string, ParkedRow[]>();
    for (let a = now - this.maxAgeMs; a < now; a += stepMs) {
      read(a, Math.min(now, a + stepMs), (r) => { const l = last.get(r.id) ?? last.set(r.id, []).get(r.id)!; if (!l.length || r.t > l[l.length - 1].t) { l.push(r); if (l.length > this.minStill) l.shift(); } });
      await new Promise((r) => setImmediate(r));
    }
    this.seed([...last.values()].flat().sort((a, b) => a.t - b.t), now);
  }
}
