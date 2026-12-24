import * as THREE from 'three';
import type { Entity } from '../../../shared/model.ts';
import { airSpeed, altitude, boatSpeed, height, speed } from '../../../shared/units.ts';
import { AIRCRAFT } from '../live/aircraft.ts';

/** What the models drawn for a vehicle are, in words: the model, not necessarily the vehicle itself. */
const MODEL_NAMES: Record<string, string> = { flexA: 'a Flexity Outlook', mp40: 'an MP40 and BiLevel coaches', updmucab: 'a Nippon Sharyo DMU' };
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const join = (xs: (string | undefined | null | false)[]) => xs.filter((x): x is string => !!x).join(' · ');
const heading = (h?: number) => (h == null ? undefined : 'heading ' + COMPASS[Math.round((((h % 360) + 360) % 360) / 45) % 8]);
const ago = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 90 ? `${s} s` : `${Math.round(s / 60)} min`; };

/** Everything known about a moving thing, as short lines: nothing is shown that is not known. */
export function legendRows(e: Entity, x: { now: number; kind?: string; model?: string; delayS?: number; note?: string; /** seconds an aircraft has carried on past its last report */ coastS?: number }): { title: string; rows: string[]; foot?: string } {
  const p = e.props as Record<string, any>, rows: (string | undefined | false)[] = [], placed = e.basis === 'scheduled' || e.basis === 'simulated', seen = placed ? undefined : join([`Seen ${ago(x.now - e.t)} ago`, x.delayS ? `shown ${x.delayS} s behind` : undefined]);
  let title = e.label;
  if (e.kind === 'aircraft' || e.kind === 'helicopter') {
    rows.push(p.typeName ?? p.type, p.from || p.to ? `${p.from ?? '?'} → ${p.to ?? '?'}` : undefined,
      p.onGround ? 'On the ground' : e.alt != null ? `${altitude(e.alt)}${p.vr > 1.5 ? ', climbing' : p.vr < -1.5 ? ', descending' : ''}` : undefined,
      join([e.speed != null ? airSpeed(e.speed) : undefined, heading(e.heading)]), p.phase, !(p.typeName ?? p.type) && x.model && AIRCRAFT[x.model] ? `Drawn as ${AIRCRAFT[x.model].name}` : undefined);
  } else if (e.kind === 'vessel') {
    rows.push(p.class ? cap(String(p.class)) : undefined, p.dest ? `→ ${p.dest}` : undefined, join([e.speed != null ? boatSpeed(e.speed) : undefined, heading(e.heading)]), p.status ? cap(String(p.status)) : undefined, p.length ? `Length ${height(Number(p.length))}` : undefined);
  } else {
    const route = p.route && p.routeName && p.routeName !== p.route ? `${p.route} ${p.routeName}` : (p.route ?? p.routeName ?? e.label);
    title = join([route, [x.kind, p.vehicle].filter(Boolean).join(' ') || undefined]);
    rows.push(p.to ? `→ ${p.to}` : undefined, p.next ? `Next stop  ${p.next}` : undefined,
      join([p.status ? cap(String(p.status)) : undefined, e.speed != null ? speed(e.speed) : undefined, heading(e.heading)]),
      join([p.occupancy ? cap(String(p.occupancy)) : undefined, x.model && MODEL_NAMES[x.model] ? `Drawn as ${MODEL_NAMES[x.model]}` : undefined]));
  }
  rows.push(x.coastS != null && x.coastS > 5 ? `No report for ${Math.round(x.coastS)} s: carrying on along its course` : seen);
  return { title, rows: rows.filter((r): r is string => !!r), foot: placed ? x.note ?? (typeof p.note === 'string' ? p.note : undefined) : undefined };
}

/** How far the camera keeps from a vehicle it starts to follow: close enough to see a plane or a ship; trains and
 *  buses stay as you had them unless the view is far out. */
export function followDist(kind: string, current: number): number {
  return kind === 'aircraft' ? 650 : kind === 'helicopter' ? 400 : kind === 'vessel' || kind === 'ferry' ? 500 : current > 5200 ? 1900 : current;
}

/** The legend floating above the vehicle being followed; hidden when nothing is followed or it is off screen. */
export class Legend {
  el: HTMLDivElement; private key = ''; private v = new THREE.Vector3();
  constructor(parent: HTMLElement) { this.el = document.createElement('div'); this.el.className = 'floatlegend'; this.el.hidden = true; this.el.setAttribute('aria-live', 'off'); parent.appendChild(this.el); }
  /** pos: the vehicle's place in the scene (null when gone); lift: metres above it to anchor at */
  update(content: ReturnType<typeof legendRows> | null, pos: THREE.Vector3 | null, cam: THREE.Camera, w: number, h: number, liftPx = 26) {
    if (!content || !pos) { this.el.hidden = true; return; }
    this.v.copy(pos).project(cam);
    const sx = ((this.v.x + 1) / 2) * w, sy = ((1 - this.v.y) / 2) * h;
    if (this.v.z > 1 || sx < 0 || sx > w || sy < 0 || sy > h) { this.el.hidden = true; return; }
    const key = content.title + '¦' + content.rows.join('¦') + '¦' + (content.foot ?? '');
    if (key !== this.key) {
      this.key = key; const t = document.createElement('b'); t.textContent = content.title; const kids: Node[] = [t];
      for (const r of content.rows) { const d = document.createElement('div'); d.textContent = r; kids.push(d); }
      if (content.foot) { const f = document.createElement('small'); f.textContent = content.foot; kids.push(f); }
      this.el.replaceChildren(...kids);
    }
    this.el.hidden = false; this.el.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy - liftPx)}px) translate(-50%, -100%)`;
  }
}
