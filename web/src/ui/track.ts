/** A thing on the map a visitor can select and follow: a vehicle, a station, a ship. */
export interface Asset { id: string; kind: string; label: string; layer: string }
/** how the visitor came to an asset: a layer's count (random), a click on the map, or search */
export type How = 'random' | 'map' | 'search';
type Sent = Record<string, unknown> & { event: string };

/**
 * What the app tells Tag Manager about the things a visitor watches: a random follow from a layer's count, each asset
 * selected, a ride-along, and how long each asset stayed selected (time with the page hidden not counted). Every event
 * carries every key, because Tag Manager keeps a key's last value until it is pushed again.
 */
export class Watch {
  private cur: { a: Asset; how: How; t: number; ride: boolean; paused: boolean } | null = null;
  constructor(private send: (e: Sent) => void, private now: () => number = () => Date.now()) {}
  private push(event: string, a: Asset, how: How, extra: { seconds?: number; ride?: boolean } = {}) {
    this.send({ event, asset_id: a.id, asset_kind: a.kind, asset_label: a.label, asset_layer: a.layer, how, seconds: extra.seconds, ride: extra.ride });
  }
  private flush() {
    const c = this.cur; if (!c || c.paused) return; const s = Math.floor((this.now() - c.t) / 1000);
    if (s >= 1) this.push('asset_watch', c.a, c.how, { seconds: s, ride: c.ride });
  }
  /** the selection changed: to an asset, or to nothing (null) */
  start(a: Asset | null, how: How) {
    if (a && this.cur?.a.id === a.id) return;
    this.flush(); this.cur = null; if (!a) return;
    if (how === 'random') this.push('follow_random', a, how);
    this.push('asset_select', a, how); this.cur = { a, how, t: this.now(), ride: false, paused: false };
  }
  ride() { const c = this.cur; if (!c) return; c.ride = true; this.push('ride_along', c.a, c.how); }
  /** the page was hidden: the time so far is sent, in case the visitor never comes back */
  pause() { this.flush(); if (this.cur) this.cur.paused = true; }
  resume() { const c = this.cur; if (c?.paused) { c.paused = false; c.t = this.now(); } }
}

/** Events go to Tag Manager's queue when the page has one (a city with a container), and nowhere otherwise. */
export const toDataLayer = (e: Sent) => { (window as unknown as { dataLayer?: unknown[] }).dataLayer?.push(e); };
