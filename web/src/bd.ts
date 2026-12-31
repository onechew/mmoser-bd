/** BD Dashboard layer: M Moser in orange, Gensler in red, and the companies in each building. */
import * as THREE from 'three';
import { toX, toZ } from '../../shared/geo.ts';
// Client data is never in the source: it arrives after the password unlocks it.
const secret = (() => { try { return JSON.parse(sessionStorage.getItem('bd-map') ?? 'null'); } catch { return null; } })();
const list: unknown = secret?.list ?? [];
// outlines and boxes on file are metres from 43.65 N, 79.38 W; the map counts from the city's centre, so they move by the difference
const OX = toX(-79.38), OZ = toZ(43.65);
for (const b of list as { f?: number[][] }[]) if (b.f) b.f = b.f.map(([x0, z0, x1, z1]) => [x0 + OX, z0 + OZ, x1 + OX, z1 + OZ]);
for (const r of (secret?.more ?? []) as number[][]) for (let i = 2; i < r.length; i++) r[i] += i % 2 ? OZ : OX;
const FLOORS: Floors = secret?.floors ?? [], STOREYS: Record<string, number> = secret?.storeys ?? {};
import { TARGETS, POINTS, PAINTED, USE } from './use.ts';
import { addressAt, score, places, iconFor, iconClass } from './search.ts';
import { svg } from './ui/dom.ts';
import './bd.css';
import { floorOf, type Floors } from './floors.ts';
import { addTall, planTall, tallNear } from './tall.ts';
import { step } from './steps.ts';
import { addBalfour } from './balfour.ts';
import { addCivic } from './civic.ts';
import { addSights } from './sights.ts';
import { marks } from './rating.ts';
import { SITES, addSites, siteAt } from './real.ts';
import { outline } from './mask.ts';
import { standing, tint } from './shape.ts';
type B = { id: string; n: string; a: string; lat: number; lng: number; m: [string, string] | null; g?: string; f?: number[][]; ind?: string; t: [string, string | null][] };
if (window.top !== window) document.documentElement.classList.add('embed');
// the map is only reached through the password page
if (window.top === window && !secret) location.replace('../');
const MM = '#f26a21', GN = '#e82011', HOK = '#2f6fe0', COM = '#6db3ff';
/** HOK's studio address as published on hok.com. */
const HOK_AT = '480 University Avenue';
/** Footprint of that address in OpenStreetMap, in map metres. */
const HOK_BOX: [number, number, number, number] = [-752 + OX, -592 + OZ, -704 + OX, -531 + OZ];
const home = (b: B) => b.m?.[1] === 'M Moser';
const floorOrder = (f: string) => (/^floor/i.test(f) ? Number(/\d+/.exec(f)?.[0] ?? 800) : 900);
const el = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
/** The whole building, top floor first. */
function companies(b: B) {
  const all = b.t.map(([c, f]) => ({ c, w: floorOf(FLOORS, b.a, c, f), k: b.m && c.startsWith(b.m[1]) ? 'mm' : b.g && c.startsWith(b.g) ? 'gn' : '' }));
  const height = (x: (typeof all)[number]) => (x.w!.label.startsWith('Top') ? 999 : x.w!.high);
  const known = all.filter((x) => x.w).sort((x, y) => height(y) - height(x)), rest = all.filter((x) => !x.w);
  const row = ({ c, w, k }: (typeof all)[number]) => { const r = el('div', `bd-row ${k}`), [name, ...note] = c.split(' ('), who = el('span', '', name); if (note.length) who.append(el('small', '', note.join(' (').replace(/\)$/, ''))); r.append(el('i', `bd-cell ${k || (w ? 'on' : '')}`), el('em', '', w?.label ?? ''), who); return r; };
  // top floor first; each row carries its own piece of the tower drawing, so the drawing lines up with the names
  const floors = el('div', 'bd-floors'); floors.append(...rest.filter((x) => x.k === 'mm').map(row), ...known.map(row), ...rest.filter((x) => x.k !== 'mm').map(row));
  return [floors];
}
const work = (b: B, who: string) => (who === b.m?.[1] && b.ind ? `${who} · ${b.ind}` : who === b.g && b.ind && !b.m ? `${who} · ${b.ind}` : who);
/** LEED, WELL and leasing class, in one small line; only the level is coloured, by rank: first (Platinum, AAA), second (Gold, A), third (Silver, B), fourth (Certified, Bronze, C). */
const grade = (b: B) => { const m = marks(b.a); if (!m.length) return []; const r = el('p', 'bd-marks'); for (const k of ['LEED', 'WELL', 'Class']) { const v = m.find(([n]) => n === k)?.[1]; if (!v) continue; const w = v.split(' ')[0]!, c = el('span', '', k + ' '); c.append(el('b', w.toLowerCase(), w)); r.append(c); } return [r]; };
const tags = (b: B) => [...grade(b), ...(b.g ? [el('p', 'bd-tag gn', b.g === 'Gensler' ? 'Gensler Toronto studio' : 'Gensler project: ' + work(b, b.g))] : [])];
export function mountBD(en: any) {
  let box: DOMRect | null = null; const cityBox = () => (box ??= document.getElementById('city')!.getBoundingClientRect()); addEventListener('resize', () => { box = null; }); new ResizeObserver(() => { box = null; }).observe(document.getElementById('city')!); addEventListener('scroll', () => { box = null; }, true);
  // on-screen camera controls: turn, north, tilt, zoom
  {
    const rig = en.rig, nav = el('div', 'bd-nav'), cl = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const svg = (d: string) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${d}</svg>`;
    const acts: [string, string, (k: number) => void][] = [
      ['Turn left', svg('<path d="M4 4v5h5"/><path d="M4.6 9A8 8 0 1 1 4 12"/>'), (k) => { rig.goal.az -= 70 * k; }],
      ['Face north', svg('<path d="M12 3l4 9-4 9-4-9z"/><path class="bd-n" d="M12 3l4 9H8z"/>'), () => { rig.goal.az = Math.round(rig.goal.az / 360) * 360; }],
      ['Turn right', svg('<path d="M20 4v5h-5"/><path d="M19.4 9A8 8 0 1 0 20 12"/>'), (k) => { rig.goal.az += 70 * k; }],
      ['Tilt up', svg('<path d="M6 15l6-6 6 6"/>'), (k) => { rig.goal.tilt = cl(rig.goal.tilt - 40 * k, 12, 89); }],
      ['Tilt down', svg('<path d="M6 9l6 6 6-6"/>'), (k) => { rig.goal.tilt = cl(rig.goal.tilt + 40 * k, 12, 89); }],
      ['Zoom in', svg('<path d="M12 5v14M5 12h14"/>'), (k) => { rig.goal.dist = cl(rig.goal.dist * Math.exp(-1.4 * k), 220, 130000); }],
      ['Zoom out', svg('<path d="M5 12h14"/>'), (k) => { rig.goal.dist = cl(rig.goal.dist * Math.exp(1.4 * k), 220, 130000); }],
    ];
    let north: HTMLElement | null = null;
    for (const [label, icon, act] of acts) {
      const b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = icon; nav.append(b);
      if (label === 'Face north') { b.classList.add('north'); north = b.firstElementChild as HTMLElement; b.addEventListener('click', () => {
        // on a phone the column is folded to this one button: the first tap opens it, a tap once open turns the map north
        if (innerWidth <= 760 && !nav.classList.contains('open')) { nav.classList.add('open'); return; }
        rig.user?.(true); act(1);
      }); continue; }
      let held = 0, last = 0;
      const step = (t: number) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; act(dt); held = requestAnimationFrame(step); };
      const stop = () => { cancelAnimationFrame(held); held = 0; };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (held) return; b.setPointerCapture(e.pointerId); rig.user?.(true); act(0.12); last = performance.now(); held = requestAnimationFrame(step); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, stop);
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); rig.user?.(true); act(0.2); } });
    }
    nav.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('pointerdown', (e) => { if (!nav.contains(e.target as Node)) nav.classList.remove('open'); }, true);
    document.body.append(nav);
    let shownAz = NaN; en.onFrame.push(() => { const a = Math.round(rig.pose.az * 2) / 2; if (north && a !== shownAz) { shownAz = a; north.style.transform = `rotate(${-a}deg)`; } });
  }
  let towers = false, hokSlot = -1;
  en.onFrame.push(() => { if (!towers && en.city.heightData && en.city.mats) { towers = true; addTall(en); addSites(en); addBalfour(en); addCivic(en); addSights(en, () => (window as any).lb?.fleet?.tracks?.values() ?? []); } });
  /** The same small cross closes every panel. */
  const cross = (f: () => void) => { const x = el('button', 'x'); x.setAttribute('aria-label', 'Close'); x.append(svg('M6 6l12 12M18 6L6 18', 14)); x.onclick = f; return x; };
  const panel = el('aside', 'bd-panel');
  panel.hidden = true; document.body.append(panel);
  let open: string | null = null;
  const show = (b: B) => {
    if (open === b.id) { open = null; panel.hidden = true; return; }
    open = b.id; panel.hidden = false;
    const x = cross(() => { open = null; panel.hidden = true; unmark(); if (USE.uByUse.value) legend(true); });
    panel.replaceChildren(x, el('h2', '', b.n), el('small', '', b.a === b.n ? '' : b.a), ...tags(b), ...companies(b));
  };
  // only buildings whose footprint is confirmed take a colour; everything else stays grey
  // one colour slot per group, so the number of buildings never runs into the limit of slots
  let slot = 0;
  const painted: [number, string][] = [], shown: Record<string, boolean> = { [MM]: true, [GN]: true, [HOK]: true, [COM]: true };
  const slotOf: Record<string, number> = {}, modelSlot: Record<string, number> = {};
  /** The listed building behind each entry of POINTS, and the outline of each added model. */
  const pointB: B[] = [], modelBox: [number, number, number, number, B, number][] = [], rings = new Map<B, number[][]>();
  for (const c of [HOK, MM, GN, COM]) { slotOf[c] = slot; painted.push([slot, c]); if (c === COM) USE.uUseA.value[slot] = 0.5; USE.uUseC.value[slot++].set(c); }
  hokSlot = slotOf[HOK];
  { const [x0, z0, x1, z1] = HOK_BOX; TARGETS.push([x0, z0, x1, z1, hokSlot]); }
  for (const b of list as unknown as B[]) {
    const c = b.m ? MM : b.g ? GN : COM;
    // a tower drawn from its own outline: it carries the colour and is the one picked for this address
    const mo = ((secret?.more ?? []) as [string, number, ...number[]][]).find(([id]) => id === b.id);
    if (mo) { const p = mo.slice(2) as number[], xs = p.filter((_, i) => !(i % 2)), zs = p.filter((_, i) => i % 2); modelBox.push([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), b, mo[1]]); rings.set(b, [p]); modelSlot[b.id] = slotOf[c]; }
    // a footprint on file colours exactly that box; otherwise the model at the address takes the colour
    if (b.f) { for (const [x0, z0, x1, z1] of b.f) TARGETS.push([x0, z0, x1, z1, slotOf[c]]); continue; }
    if ((b as any).nc) continue;
    POINTS.push([toX(b.lng), toZ(b.lat), slotOf[c]]); pointB.push(b); modelSlot[b.id] = slotOf[c];

  }
  // a listed building whose tower comes from open map data takes its shape, colour and clicks from there
  for (const q of SITES) {
    const [x0, z0, x1, z1] = q.box, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, old = q.rest ? -1 : q.a ? modelBox.findIndex((m) => m[4].a === q.a) : modelBox.findIndex((m) => (m[0] + m[2]) / 2 > x0 - 5 && (m[0] + m[2]) / 2 < x1 + 5 && (m[1] + m[3]) / 2 > z0 - 5 && (m[1] + m[3]) / 2 < z1 + 5);
    if (q.rest) continue;
    const b = old >= 0 ? modelBox[old][4] : q.a ? (list as unknown as B[]).find((v) => v.a === q.a) : (list as unknown as B[]).find((v) => (v.f ? v.f.some(([a, c, d, e]) => cx > a && cx < d && cz > c && cz < e) : toX(v.lng) > x0 && toX(v.lng) < x1 && toZ(v.lat) > z0 && toZ(v.lat) < z1));
    if (!b || (b as any).nc) continue;
    const row: (typeof modelBox)[number] = [x0, z0, x1, z1, b, q.h]; rings.set(b, q.parts.map((p) => p.ring)); if (old >= 0) modelBox[old] = row; else modelBox.push(row);
    modelSlot[b.id] ??= slotOf[b.m ? MM : b.g ? GN : COM]; q.bu = modelSlot[b.id] + 1;
  }
  planTall(hokSlot, ((secret?.more ?? []) as [string, number, ...number[]][]).filter(([id]) => modelSlot[id] !== undefined).map(([id, h, ...p]) => ({ h, p, bu: modelSlot[id] + 1 })));
  // where the city already draws a tower itself, that model takes the colour
  for (const [x0, z0, x1, z1, b] of modelBox) TARGETS.push([x0, z0, x1, z1, modelSlot[b.id], [...(rings.get(b) ?? [])]]);
  const apply = () => { for (const [i, c] of painted) if (shown[c]) USE.uUseC.value[i].set(c); else USE.uUseC.value[i].setRGB(-1, -1, -1); };
  // tick which firms to show, or all of them
  const key = el('div', 'bd-key'); key.hidden = true; document.body.append(key);
  const tick = (name: string, colour: string | null) => { const r = el('label', ''), box = document.createElement('input'); box.type = 'checkbox'; box.checked = true; if (colour) box.style.accentColor = colour; r.append(box, document.createTextNode(name)); key.append(r); return box; };
  const all = tick('All', null), each = ([[MM, 'M Moser'], [GN, 'Gensler'], [HOK, 'HOK'], [COM, 'Offices']] as const).map(([c, name]) => [c, tick(name, c)] as const);
  const sync = () => { for (const [c, box] of each) shown[c] = box.checked; all.checked = each.every(([, box]) => box.checked); apply(); };
  all.onchange = () => { for (const [, box] of each) box.checked = all.checked; sync(); };
  for (const [, box] of each) box.onchange = sync;
  const bar = el('div', 'bd-bar'), seg = el('div', 'bd-seg'), norm = el('button', 'on', 'Normal'), use = el('button', '', 'By use'), find = el('button', 'bd-find', 'Buildings'), info = el('button', 'bd-i');
  info.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 11v5M12 8v.1"/></svg>';
  info.setAttribute('aria-label', 'Colour key');
  const legend = (on: boolean) => { key.hidden = !on; info.classList.toggle('on', on); if (on) { if (innerWidth > 760) { key.style.top = key.style.left = ''; return; } const r = seg.getBoundingClientRect(); key.style.top = `${r.bottom + 8}px`; key.style.left = `${Math.max(12, Math.min(r.left, innerWidth - key.offsetWidth - 12))}px`; } };
  const shut = () => { legend(false); unmark(); open = null; panel.hidden = true; drawer.hidden = true; const app = (window as any).lb?.app; if (app?.sel) app.select(null); if (app?.open) app.close(); };
  // a toolbar button opens its own panel, so the building panel and the building list step aside
  addEventListener('click', (e) => { if ((e.target as Element | null)?.closest?.('.rail .ib')) { open = null; panel.hidden = true; drawer.hidden = true; unmark(); } }, true);
  const mode = (on: boolean) => { shut(); legend(on); USE.uByUse.value = on ? 1 : 0; use.classList.toggle('on', on); norm.classList.toggle('on', !on); };
  norm.onclick = () => mode(false); use.onclick = () => mode(true); info.onclick = () => { const on = !!key.hidden; shut(); legend(on); }; seg.append(norm, use, info); bar.append(seg, find); document.body.append(bar);
  bar.hidden = !(list as unknown[]).length;
  /** One panel at a time: whichever opens last puts the others away. */
  let watching = false;
  const one = () => {
    const app = (window as any).lb?.app, info = document.querySelector<HTMLElement>('.panel'), tool = document.querySelector<HTMLElement>('.drawer'); if (watching || !app || !info || !tool) return; watching = true;
    new MutationObserver((l) => {
      const five: Node[] = [drawer, panel, key, info, tool], t = l.filter((m) => five.includes(m.target) && m.oldValue !== null && !(m.target as HTMLElement).hidden).pop()?.target; if (!t) return;
      if (t !== drawer) drawer.hidden = true;
      if (t !== panel && open) { open = null; panel.hidden = true; if (at?.b) unmark(); }
      if (t !== key) legend(false);
      if (t !== info && app.sel) app.select(null);
      if (t !== tool && app.open) app.close();
    }).observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden'] });
    const top = () => { if (!tool.hidden && !tool.querySelector(':scope > .x')) tool.prepend(cross(() => app.close())); };
    new MutationObserver(top).observe(tool, { childList: true });
  };
  // on a computer the search field, the view switch and the tools are one row, top right; on a phone the stylesheet keeps the small bar
  const field = el('label', 'bd-field'); field.append(svg('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500', 16)); let wide: boolean | null = null; const wipeQ = cross(() => { q.value = ''; drawer.hidden = true; q.blur(); }); wipeQ.onmousedown = (e) => e.preventDefault();
  const dock = () => {
    const rail = document.querySelector('.rail'), w = innerWidth > 760; if (!rail || wide === w) return; wide = w;
    if (w) { field.append(q, wipeQ); rail.prepend(seg); rail.append(field); } else { bar.prepend(seg); drawer.prepend(q); field.remove(); }
    q.placeholder = !w ? 'Search building, company or address' : innerWidth < 960 ? 'Search' : 'Building, company, address or route'; bar.hidden = w || !(list as unknown[]).length; drawer.hidden = true;
  };
  const place = () => {
    dock(); one();
  };
  addEventListener('resize', place); setInterval(place, 1000); requestAnimationFrame(place);
  // a pin with a pulsing ring over whatever was searched for
  const pin = el('div', 'bd-pin'), pinName = el('b', ''); pin.hidden = true; pin.append(pinName, el('i', '')); document.body.append(pin);
  let at: { x: number; z: number; top: number | null; b?: B; flat?: boolean; n?: string; t?: number; busy?: boolean; tried?: boolean } | null = null;
  // the building that was found is tinted on its own walls and roof
  const clear = () => { USE.uSelH.value = -1; };
  const unmark = () => { at = null; pin.hidden = true; clear(); };
  // a station, street, campus or park is a spot on the ground: the pin goes there and no building lights up
  const FLAT = /station|university|stop|street|park|neighbou?rhood|trail|bridge|beach|square/i;
  const mark = (x: number, z: number, name: string, b?: B, kind = '') => { step('flying to a result'); clear(); at = { x, z, top: null, b, flat: !b && FLAT.test(kind), n: name, t: performance.now() }; pinName.replaceChildren(...(iconFor(kind, name) ? [svg(iconFor(kind, name), 15, iconClass(kind, name))] : []), name); en.rig.flyTo({ x, z, dist: 520, tilt: 48 }); };
  (window as any).bdMark = mark;
  en.onFrame.push(() => {
    if (!at) return;
    // once the buildings are loaded, wrap the one at the address and frame the whole of it
    if (at.top === null && !at.flat && en.mpp < 3 && (en.city.here(at.x, at.z) || performance.now() - at.t! > 9000) && !at.busy) {
      // the building whose own walls hold the address
      const me = at, own0 = me.b && modelBox.some((q) => q[4] === me.b);
      if (!me.tried && !own0 && !me.b?.f && !(!me.b && en.city.named(me.n!, me.x, me.z))) {
        me.busy = true; step('reading the building'); void standing(en, me.x, me.z, 35, me.b ? floorsOf(me.b) * 3.5 : 0).catch(() => null).then((s) => {
          me.busy = false; me.tried = true; step('building read'); if (at !== me || !s) return;
          tint(s); me.x = (s.box[0] + s.box[2]) / 2; me.z = (s.box[1] + s.box[3]) / 2; me.top = s.top; const tall = s.top - s.base;
          en.rig.flyTo({ x: me.x, z: me.z, dist: Math.min(1600, Math.max(600, tall * 7)) * (innerWidth <= 760 ? 1.45 : 1), tilt: 48 });
        });
      }
    }
    if (at.top === null && !at.flat && en.mpp < 3 && !at.busy && (at.tried || (at.b && (modelBox.some((q) => q[4] === at!.b) || at.b.f)) || (!at.b && en.city.named(at.n!, at.x, at.z))) && (en.city.here(at.x, at.z) || performance.now() - at.t! > 9000)) {
      // the building's own tower when one is drawn; else the tallest block inside its footprint; else the block at the address and any tower standing on it
      const hits: any[] = [], down = (x: number, z: number) => en.city.pick(new THREE.Ray(new THREE.Vector3(x, 2000, z), new THREE.Vector3(0, -1, 0)));
      const own = at.b && modelBox.find((q) => q[4] === at!.b);
      const whole = at.b ? null : en.city.named(at.n!, at.x, at.z);
      if (whole) hits.push(whole);
      else if (own) { const [x0, z0, x1, z1, , h] = own, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, base = en.city.height(cx, cz); hits.push({ x: cx, z: cz, base, top: base + h, box: [x0, z0, x1, z1] }); }
      else if (at.b?.f) { for (const [x0, z0, x1, z1] of at.b.f) for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) { const hit = down(x0 + ((x1 - x0) * i) / 6, z0 + ((z1 - z0) * j) / 6); if (hit) hits.push(hit); } }
      else {
        const tower = tallNear(en, at.x, at.z, 8), here = down(at.x, at.z);
        const real = siteAt(en, at.x, at.z); if (real) hits.push(real);
        if (tower) hits.push(tower);
        if (here) hits.push(here);
        const span = (h: any) => { const [x0, z0, x1, z1] = h.box; return [Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]; };
        for (const r of [15, 30, 45]) {
          const ring: any[] = [];
          for (let k = 0; k < 8; k++) { const hit = down(at.x + r * Math.cos((k * Math.PI) / 4), at.z + r * Math.sin((k * Math.PI) / 4)); if (hit) ring.push(hit); }
          if (here) { const [a0, b0, a1, b1] = span(here); hits.push(...ring.filter((h) => { const [x0, z0, x1, z1] = span(h); return x0 >= a0 - 3 && x1 <= a1 + 3 && z0 >= b0 - 3 && z1 <= b1 + 3; })); }
          else if (!hits.length && ring.length) hits.push(...ring);
        }
      }
      // where the block at the address is drawn again as a real tower, take the tower
      if (!whole && !own) for (const h of hits.slice()) { const r = siteAt(en, (h.box[0] + h.box[2]) / 2, (h.box[1] + h.box[3]) / 2); if (r) hits.push(r); }
      if (hits.length) {
        const hit = hits.sort((m, n) => n.top - m.top)[0], [x0, z0, x1, z1] = hit.box, tall = hit.top - hit.base;
        USE.uSel.value.set(Math.min(x0, x1) - 1.5, Math.min(z0, z1) - 1.5, Math.max(x0, x1) + 1.5, Math.max(z0, z1) + 1.5); USE.uSelH.value = whole ? 1e5 : Math.max(1, tall); { const s = USE.uSel.value; void outline(en, [s.x, s.y, s.z, s.w], !!whole, whole?.parts); }
        at.x = hit.x; at.z = hit.z; at.top = hit.top;
        // on a phone the list covers the lower half and the bar the top, so stand further back to keep the building and its label clear of both
        en.rig.flyTo({ x: at.x, z: at.z, dist: Math.min(1600, Math.max(600, tall * 7)) * (innerWidth <= 760 ? 1.45 : 1), tilt: 48 });
      }
    }
    USE.uSelA.value = 0.55 + 0.2 * Math.sin(performance.now() / 260);
    const v = new THREE.Vector3(at.x, at.top ?? en.city.height(at.x, at.z), at.z).project(en.rig.cam), r = cityBox();
    pin.hidden = v.z > 1;
    pin.style.transform = `translate(${r.left + ((v.x + 1) / 2) * r.width}px, ${r.top + ((1 - v.y) / 2) * r.height}px)`;
  });
  /** The highest floor known in a building: its storeys, or its top tenant. */
  const floorsOf = (b: B) => Math.max(STOREYS[b.a] ?? 0, /\btower\b/i.test(b.n) ? 15 : 0, ...b.t.map(([c, f]) => { const h = floorOf(FLOORS, b.a, c, f)?.high ?? 0; return h < 100 ? h : 0; }));
  const go = (b: B, who = '') => { drawer.hidden = true; open = null; show(b); mark(toX(b.lng), toZ(b.lat), who && who !== b.n ? `${who} · ${b.n}` : b.m && !home(b) ? `${b.m[1]} · ${b.n}` : b.n, b, 'Office'); };
  /** "Gensler office" means Gensler: words that only say it is an office are left out when a company is looked for. */
  const plain = (q: string) => q.replace(/\b(offices?|hq|head ?quarters?|head ?office|studio|toronto)\b/gi, ' ').replace(/\s+/g, ' ').trim() || q;
  /** Buildings that answer a search. `who` is the company that was meant, with what is said about it; `real` tells a true appearance of the letters from a lucky guess. */
  const found = (typed: string) => {
    if (typed.trim().length < 2) return [];
    const short = plain(typed), hits = (list as unknown as B[]).flatMap((b) => {
      const own = Math.max(score(typed, b.n), score(typed, b.a), home(b) ? score(typed, 'M Moser office') : 0); let who = '', firm = '', note = '', best = 0;
      for (const [c, f] of b.t) { const [n, ...more] = c.split(' ('), said = more.join(' (').replace(/\)$/, ''), a = Math.max(score(short, n), score(typed, n)), d = said && score(short, said) >= 2 ? 1.9 : 0; if (Math.max(a, d) > best) { best = Math.max(a, d); who = n; firm = c; note = [a >= d ? (floorOf(FLOORS, b.a, c, f)?.label ?? '') : said, b.a.startsWith(b.n) ? '' : b.n, b.a].filter(Boolean).map((x, i) => (i === 0 && a >= d && /^\d/.test(x) && !/floors/.test(x) && x !== b.n && x !== b.a ? (/\D/.test(x) ? 'Floors ' : 'Floor ') + x : x)).join(' · '); } }
      const tag = Math.max(score(short, b.m?.[1] ?? ''), score(short, b.g ?? '')); if (tag > best && tag >= own) { best = tag; who = firm = b.m?.[1] ?? b.g!; note = b.a; }
      const top = Math.max(own, best); if (!top) return [];
      const named = best > own;
      return [{ b, real: top >= 1.9, who: named ? who : '', note: named ? note : '', mine: named && (b.m && firm.startsWith(b.m[1]) ? 'mm' : b.g && firm.startsWith(b.g) ? 'gn' : ''), w: top + (named ? 2 : 2.5) + (home(b) && score(typed, 'M Moser') >= 2 ? 3 : 0) }];
    }).sort((x, y) => y.w - x.w);
    return hits.some((x) => x.real) ? hits.filter((x) => x.real) : hits;
  };
  // HOK's studio gets a label as well as its colour
  const hok = { x: (HOK_BOX[0] + HOK_BOX[2]) / 2, z: (HOK_BOX[1] + HOK_BOX[3]) / 2 };
  const flag = el('div', 'bd-pin bd-hok'); flag.hidden = true; flag.append(el('b', '', 'HOK'), el('i', '')); document.body.append(flag);
  en.onFrame.push(() => {
    if (!USE.uByUse.value || !shown[HOK]) { flag.hidden = true; return; }
    const v = new THREE.Vector3(hok.x, en.city.height(hok.x, hok.z) + 180, hok.z).project(en.rig.cam), r = cityBox();
    flag.hidden = v.z > 1;
    flag.style.transform = `translate(${r.left + ((v.x + 1) / 2) * r.width}px, ${r.top + ((1 - v.y) / 2) * r.height}px)`;
  });
  const hokHit = (q: string) => (score(q, 'HOK') >= 2 || score(q, HOK_AT) >= 2 ? [{ n: 'HOK Toronto studio', s: HOK_AT, w: 8, f: (): undefined => { mark(hok.x, hok.z, 'HOK'); } }] : []);
  (window as any).bdSearch = (q: string) => (hokHit(q) as { n: string; s: string; w: number; f: () => void }[]).concat(found(q).map(({ b, w, who, note }) => ({ n: who || b.n, s: who ? note : b.m ? b.m[1] : b.g ?? b.a, w, f: () => go(b, who), k: 'Office' })));
  const drawer = el('aside', 'bd-list'), q = document.createElement('input'), rows = el('div', 'bd-rows'); drawer.hidden = true; q.placeholder = 'Search building, company or address'; drawer.append(q, rows); document.body.append(drawer);
const PIN = 'M12 21c-4-5-6-8-6-11a6 6 0 1 1 12 0c0 3-2 6-6 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4';
  const row = (name: string, note: string, cls: string, f: () => void, kind = '') => { const r = el('button', cls), t = el('span', ''), i = iconFor(kind, name); t.append(el('b', '', name)); if (note && note !== name) t.append(el('em', '', note)); r.append(svg(i || PIN, 16, i ? iconClass(kind, name) : ''), t); r.title = name; r.onclick = f; return r; };
  const about = (b: B) => [home(b) ? '' : b.m?.[1] ?? b.g ?? '', b.a.startsWith(b.n) ? '' : b.a, !b.m && !b.g ? `${b.t.length} ${b.t.length === 1 ? 'company' : 'companies'}` : ''].filter(Boolean).join(' · ');
  const fill = () => {
    const t = q.value.trim();
    const got = t ? found(t) : [], sure = got.some((x) => x.real), least = sure ? 1.9 : 0, hit = t ? got.map((x) => x.b) : (list as unknown as B[]).slice().sort((a, b) => Number(!!b.m) - Number(!!a.m) || b.t.length - a.t.length || a.n.localeCompare(b.n)); // M Moser first, then the buildings with the most companies, then A to Z
    rows.replaceChildren(...(t ? got.map(({ b, who, note, mine }) => (who ? row(who, note, mine || '', () => go(b, who), 'Office') : row(b.n, about(b), b.m ? 'mm' : b.g ? 'gn' : '', () => go(b), 'Office'))) : hit.map((b) => row(b.n, about(b), b.m ? 'mm' : b.g ? 'gn' : '', () => go(b), 'Office'))));
    // stations, landmarks and streets from the map itself, the same ones the toolbar search knows
    if (t.length >= 2) {
      const app = (window as any).lb?.app, near: { n: string; s: string; w: number; x: number; z: number }[] = [], st = /^\d+[a-z]?\s+(.+)$/i.exec(t)?.[1] ?? t;
      for (const p of (app?.poi ?? []) as { n: string; k: string; x: number; z: number; w: number }[]) { const w = Math.max(score(t, p.n), /station/i.test(p.k) ? score(t, p.n + ' station subway ttc') * 1.2 : 0); if (w > least) near.push({ n: p.n, s: p.k, w: w * (1 + p.w * 0.4), x: p.x, z: p.z }); }
      for (const r of (app?.streets ?? []) as [string, number, number][]) { const w = score(st, r[0]); if (w > Math.max(1, least)) near.push({ n: r[0], s: 'Street', w: w * 0.8, x: r[1], z: r[2] }); }
      const live = new Set<string>(); rows.append(...((app?.liveHits?.(t.toLowerCase()) ?? []) as { n: string; s: string; w: number; f: () => void }[]).filter((v) => !sure || score(t, v.n) >= 2).sort((a, b) => b.w - a.w).filter((v) => !live.has(v.n) && live.add(v.n)).slice(0, 6).map((v) => row(v.n, v.s, '', () => { drawer.hidden = true; v.f(); }, v.s)));
      const once = new Set<string>(); rows.append(...near.sort((a, b) => b.w - a.w).filter((p) => !once.has(p.n + p.s) && once.add(p.n + p.s)).slice(0, 8).map((p) => row(p.n, p.s, '', () => { drawer.hidden = true; mark(p.x, p.z, p.n, undefined, p.s); }, p.s)));
    }
    if (t.length < 3) { if (t && !rows.childElementCount) rows.append(el('p', '', 'No match')); return; }
    clearTimeout(wait); wait = window.setTimeout(async () => {
      const l = await places(t).catch(() => []);
      if (q.value.trim() !== t) return;
      // an exact address goes to the top; anything looser follows the rest
      const listed = new Set(hit.flatMap((b) => [b.n.toLowerCase(), String(b.a ?? '').toLowerCase()])); // a listed building already answers its own address
      const more = l.filter((p) => !listed.has(p.n.toLowerCase())).map((p) => row(p.n, p.s, '', () => { drawer.hidden = true; mark(toX(p.lon), toZ(p.lat), p.n, undefined, p.k); }, p.k));
      const place = l[0]?.s.startsWith('Address') ? rows.children[sure ? got.length : 0] : null; if (place) place.before(...more); else rows.append(...more);
      if (!rows.childElementCount) rows.append(el('p', '', 'No match'));
    }, 400);
  };
  let wait = 0;
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') rows.querySelector('button')?.click(); });
  let down: [number, number] = [0, 0];
  addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  // a click on a tower drawn from its own outline opens that building, even above the roof of the city model under it
  let forced: B | null = null;
  const tower = (e: PointerEvent): B | null => {
    const ray = en.rig.ray(e.clientX, e.clientY) as THREE.Ray, at = new THREE.Vector3(); let hit: B | null = null, t = Infinity;
    for (const [x0, z0, x1, z1, b, h] of modelBox) { const base = en.city.height((x0 + x1) / 2, (z0 + z1) / 2); if (ray.intersectBox(new THREE.Box3(new THREE.Vector3(x0, base, z0), new THREE.Vector3(x1, base + h, z1)), at)) { const d = at.distanceTo(ray.origin); if (d < t) { t = d; hit = b; } } }
    const city = en.city.pick(ray);
    return hit && (!city || t <= city.point.distanceTo(ray.origin) + 2) ? hit : null;
  };
  addEventListener('pointerup', (e) => {
    if ((e.target as HTMLElement).tagName !== 'CANVAS' || Math.hypot(e.clientX - down[0], e.clientY - down[1]) >= 6) return;
    open = null; panel.hidden = true; drawer.hidden = true; unmark();
    forced = tower(e);
    if (forced) setTimeout(() => { const b = forced; forced = null; if (b) { (window as any).lb?.app?.select(null); go(b); } }, 80);
  }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
  const inside = (b: B, x: number, z: number) => !!b.f?.some(([x0, z0, x1, z1]) => x >= x0 - 3 && x <= x1 + 3 && z >= z0 - 3 && z <= z1 + 3);
  /** A listed building whose point sits inside the building that was clicked (podiums and whole complexes aside). */
  const within = (x: number, z: number) => {
    const hit = en.city.pick(new THREE.Ray(new THREE.Vector3(x, 2000, z), new THREE.Vector3(0, -1, 0)));
    if (!hit || hit.top - hit.base < 20) return null;
    const [x0, z0, x1, z1] = hit.box, lo = Math.min(z0, z1), hi = Math.max(z0, z1);
    if (x1 - x0 > 120 || hi - lo > 120) return null;
    return (list as unknown as B[]).find((b) => { if (b.f) return false; const bx = toX(b.lng), bz = toZ(b.lat); return bx >= x0 && bx <= x1 && bz >= lo && bz <= hi; }) ?? null;
  };
  /** The listed building whose colour the clicked model carries in By use, so every coloured building opens the same panel. */
  const coloured = (x: number, z: number) => {
    let best: B | null = null, area = Infinity;
    const take = (x0: number, z0: number, x1: number, z1: number, b: B) => { const s = (x1 - x0) * (z1 - z0); if (x >= x0 - 3 && x <= x1 + 3 && z >= z0 - 3 && z <= z1 + 3 && s < area) { area = s; best = b; } };
    for (const [x0, z0, x1, z1, pi] of PAINTED) take(x0, z0, x1, z1, pointB[pi]);
    for (const [x0, z0, x1, z1, b] of modelBox) take(x0, z0, x1, z1, b);
    return best;
  };
  const near = (x: number, z: number) => { let best: B | null = null, bd = 25; for (const b of list as unknown as B[]) { if (b.f) { if (inside(b, x, z)) return b; continue; } const d = Math.hypot(toX(b.lng) - x, toZ(b.lat) - z); if (d < bd) { bd = d; best = b; } } return best ?? within(x, z) ?? coloured(x, z); };
  let lit: any = null;   // a building that is not on the list, tinted while its card is open
  const extend = () => {
    const app = (window as any).lb?.app, s = app?.sel, card = document.querySelector('.panel') as HTMLElement | null;
    if (lit && (!s || s !== lit)) { lit = null; if (!at) clear(); }
    if (forced) return;
    if (!card || card.hidden || !s || s.t === 'entity' || s.x === undefined || card.querySelector('.bd-add')) return;
    const b = s.shape ? (list as unknown as B[]).find((v) => (v.f ? inside(v, s.x, s.z) : s.shape.has(toX(v.lng), toZ(v.lat)))) ?? modelBox.find((q) => s.shape.has((q[0] + q[2]) / 2, (q[1] + q[3]) / 2))?.[4] : near(s.x, s.z);
    if (!b) {
      if (s.t === 'building' && s.shape && lit !== s) {
        lit = s; tint(s.shape); USE.uSelA.value = 0.6;
        void addressAt(s.box, s.shape.has).catch(() => ({})).then((r) => { s.at = r; if (app.sel === s) app.refreshPanel(true); });
      }
      return;
    }
    // a building we know: zoom in on it and show who is on which floor
    // a building clicked on the map opens exactly as it does from the list
    if (s.t === 'building' || s.t === 'place') { app.select(null); go(b); return; }
    const box = el('div', 'bd-add'); box.append(...tags(b), el('h3', '', 'Companies'), ...companies(b));
    const head = card.firstElementChild; if (head) head.after(box); else card.append(box);
  };
  new MutationObserver(extend).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  // pointer over the map, grabbing only while dragging
  let dragging = false;
  addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).tagName === 'CANVAS') dragging = false; });
  addEventListener('pointermove', (e) => { const c = e.target as HTMLElement; if (c.tagName !== 'CANVAS') return; dragging = e.buttons > 0 && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5; c.classList.toggle('bd-drag', dragging); });
  addEventListener('pointerup', () => document.querySelector('canvas.bd-drag')?.classList.remove('bd-drag'));
  // By use: the listed building under the pointer shows in full colour
  let hovT = 0;
  addEventListener('pointermove', (e) => {
    const c = e.target as HTMLElement, off = () => { USE.uHovH.value = -1; c.classList?.remove('bd-over'); };
    if (c.tagName !== 'CANVAS' || e.buttons || !USE.uByUse.value) { off(); return; }
    if (performance.now() - hovT < 50) return; hovT = performance.now();
    const hit = en.city.pick(en.rig.ray(e.clientX, e.clientY));
    if (!hit) { off(); return; }
    const [x0, z0, x1, z1] = hit.box, lo = Math.min(z0, z1), hi = Math.max(z0, z1);
    const b = (list as unknown as B[]).find((v) => (v.f ? inside(v, hit.x, hit.z) : (() => { const bx = toX(v.lng), bz = toZ(v.lat); return bx >= x0 && bx <= x1 && bz >= lo && bz <= hi; })()));
    if (!b || x1 - x0 > 250 || hi - lo > 250) { off(); return; }
    USE.uHov.value.set(x0 - 1.5, lo - 1.5, x1 + 1.5, hi + 1.5); USE.uHovH.value = Math.max(1, hit.top - hit.base); c.classList.add('bd-over');
  });
  const openList = () => { if (innerWidth <= 760 || !drawer.hidden) return; shut(); drawer.style.left = drawer.style.top = drawer.style.maxHeight = ''; drawer.hidden = false; fill(); if (document.activeElement !== q) q.focus(); };
  q.onfocus = openList; q.onclick = openList; addEventListener('pointerdown', (e) => { if (innerWidth > 760 && (e.target as HTMLElement).tagName === 'CANVAS') { q.blur(); drawer.hidden = true; } });
  q.onkeydown = (e) => { if (e.key === 'Escape') { q.value = ''; q.blur(); drawer.hidden = true; } else if (e.key === 'Enter') rows.querySelector('button')?.click(); };
  addEventListener('keydown', (e) => { if (e.key === '/' && innerWidth > 760 && !(e.target as HTMLElement).closest?.('input,textarea')) { e.preventDefault(); e.stopImmediatePropagation(); q.focus(); } }, true);
  q.oninput = () => { openList(); fill(); }; find.onclick = () => { const was = !drawer.hidden; shut(); drawer.hidden = was; if (was) return; const r = find.getBoundingClientRect(); drawer.style.left = `${Math.max(12, Math.min(r.left, innerWidth - (innerWidth > 760 ? 378 : 312)))}px`; drawer.style.top = `${r.bottom + 8}px`; drawer.style.maxHeight = `${innerHeight - r.bottom - 24}px`; fill(); };
}

addEventListener('click', (e) => {
  const t = e.target as HTMLElement, a = document.querySelector('.attrib');
  if (!a) return;
  if (t.closest('.attrib') === a) a.classList.add('open'); else a.classList.remove('open');
});
