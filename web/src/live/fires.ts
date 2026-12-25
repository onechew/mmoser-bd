import * as THREE from 'three';
import { toX, toZ } from '../../../shared/geo.ts';
import type { CityEvent } from '../../../shared/model.ts';
import type { Engine } from '../engine/engine.ts';
import { ringBell } from './bell.ts';
import { FireWatch, parkHeading, parkTrucks, truckKind, type Truck } from './fire-scene.ts';
import { layer } from './layers.ts';
import { Batch, MODELS } from './models.ts';
import type { Live } from './store.ts';

/**
 * Each fire's trucks, parked in the street with their lights flashing: one truck for each unit the fire service sent
 * (fireboats aside), at most 24, so a bigger alarm brings a bigger crowd. The street's direction comes with the fire;
 * when it does not, the trucks park side-on to the building the fire is drawn on. A new fire rings the bell.
 */
const KINDS: Truck[] = ['pumper', 'aerial', 'rescue', 'command'];
export class FireTrucks {
  private group = new THREE.Group(); private batch = new Map<Truck, Batch>(); private watch = new FireWatch(); private dirty = true;
  /** false while the clock plays back the past: a fire from then does not ring now */
  isLive = () => true;
  constructor(private en: Engine, private live: Live) {
    en.scene.add(this.group);
    for (const k of KINDS) this.batch.set(k, new Batch(MODELS[k].geo, false, this.group, (o) => this.en.casters.push(o), 16));
    live.onEvents.push(() => {
      this.dirty = true;
      const fresh = this.watch.update([...live.events.values()].filter((e) => e.kind === 'fire').map((e) => e.id));
      if (fresh.length && this.isLive() && layer('fires').on && layer('firebell').on && document.visibilityState === 'visible') ringBell();
    });
    setInterval(() => (this.dirty = true), 30000);   // building tiles load later than the fire arrives
  }
  invalidate() { this.dirty = true; }

  private place(ev: CityEvent, m: THREE.Matrix4, seed: { n: number }) {
    if (ev.lat == null || ev.lon == null) return;
    const p = ev.props as { units?: string[]; heading?: number }, x = toX(ev.lon), z = toZ(ev.lat);
    let heading = p.heading;
    if (heading == null) { const r = this.en.city.roofNear(x, z, 45); heading = r ? (Math.atan2(r.x - x, -(r.z - z)) * 180) / Math.PI + 90 : 0; }
    const trucks = (p.units ?? []).map(truckKind).filter((k): k is Truck => !!k).slice(0, 24), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
    const lengths = trucks.map((k) => MODELS[k].len);
    heading = parkHeading(lengths, heading, (dx, dz) => !!this.en.city.roofNear(x + dx, z + dz, 1.5));
    parkTrucks(lengths, heading).forEach((spot, i) => {
      const tx = x + spot.x, tz = z + spot.z; at.set(tx, Math.max(0, this.en.city.height(tx, tz)), tz);
      q.setFromAxisAngle(up, (-spot.heading * Math.PI) / 180); m.compose(at, q, s);
      this.batch.get(trucks[i])!.add(m, RED, (seed.n++ * 0.37) % 1, 0);
    });
  }

  update() {
    const on = layer('fires').on; if (!this.dirty && on === this.group.visible) return; this.dirty = false; this.group.visible = on; const m = new THREE.Matrix4(), seed = { n: 0 };
    if (this.group.visible) for (const ev of this.live.events.values()) if (ev.kind === 'fire') this.place(ev, m, seed);
    for (const b of this.batch.values()) b.flush();
  }
}
const RED = new THREE.Color('#b5171e');
