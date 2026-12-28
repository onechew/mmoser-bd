/** BD Dashboard layer: M Moser in orange, Gensler in red, and the companies in each building. */
import * as THREE from 'three';
import { toX, toZ } from '../../shared/geo.ts';
// Client data is never in the source: it arrives after the password unlocks it.
const secret = (() => { try { return JSON.parse(sessionStorage.getItem('bd-map') ?? 'null'); } catch { return null; } })();
const list: unknown = secret?.list ?? [];
const FLOORS: Floors = secret?.floors ?? [], STOREYS: Record<string, number> = secret?.storeys ?? {};
import { TARGETS, USE } from './use.ts';
import { score, places } from './search.ts';
import './bd.css';
import { floorOf, type Floors } from './floors.ts';
import { addTall, tallNear } from './tall.ts';
type B = { id: string; n: string; a: string; lat: number; lng: number; m: [string, string] | null; g?: string; f?: number[][]; ind?: string; t: [string, string | null][] };
if (window.top !== window) document.documentElement.classList.add('embed');
// the map is only reached through the password page
if (window.top === window && !secret) location.replace('../');
const MM = '#f26a21', GN = '#e82011', HOK = '#2f6fe0';
/** HOK's studio address as published on hok.com. */
const HOK_AT = '480 University Avenue';
/** Footprint of that address in OpenStreetMap, in map metres. */
const HOK_BOX: [number, number, number, number] = [-752, -592, -704, -531];
const home = (b: B) => b.m?.[1] === 'M Moser';
const floorOrder = (f: string) => (/^floor/i.test(f) ? Number(/\d+/.exec(f)?.[0] ?? 800) : 900);
const el = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
/** The whole building, top floor first. */
function companies(b: B) {
  const all = b.t.map(([c, f]) => ({ c, w: floorOf(FLOORS, b.a, c, f), k: b.m && c.startsWith(b.m[1]) ? 'mm' : b.g && c.startsWith(b.g) ? 'gn' : '' }));
  const height = (x: (typeof all)[number]) => (x.w!.label.startsWith('Top') ? 999 : x.w!.high);
  const known = all.filter((x) => x.w).sort((x, y) => height(y) - height(x)), rest = all.filter((x) => !x.w);
  const row = ({ c, w, k }: (typeof all)[number]) => { const r = el('div', `bd-row ${k}`), [name, ...note] = c.split(' ('), who = el('span', '', name); if (note.length) who.append(el('small', '', note.join(' (').replace(/\)$/, ''))); r.append(el('em', '', w?.label ?? ''), who); return r; };
  // the M Moser client or project leads the list, then the rest from the top floor down
  const lead = (x: (typeof all)[number]) => (x.k === 'mm' ? 0 : 1);
  const floors = el('div', 'bd-floors'); floors.append(...[...known, ...rest].sort((x, y) => lead(x) - lead(y)).map(row));
  const storeys = STOREYS[b.a];
  // "Top 9" of a tower whose height is known sits on its last nine floors
  if (storeys) for (const x of known) { const top = /^Top (\d+)$/.exec(x.w!.label); if (top) x.w = { ...x.w!, low: storeys - +top[1] + 1, high: storeys }; }
  const placed = known.filter((x) => x.w!.high > 0);
  if (!storeys || !placed.length) return [floors];
  // a small drawing of the whole tower, each company at its height
  const tower = el('div', 'bd-tower'), shaft = el('div', 'bd-shaft');
  for (const { w, k } of placed) { const part = el('i', k); part.style.bottom = `${((w!.low - 1) / storeys) * 100}%`; part.style.height = `${((w!.high - w!.low + 1) / storeys) * 100}%`; shaft.append(part); }
  tower.append(el('b', '', String(storeys)), shaft, el('b', '', '1'));
  const whole = el('div', 'bd-building'); whole.append(tower, floors);
  return [whole];
}
const work = (b: B, who: string) => (who === b.m?.[1] && b.ind ? `${who} · ${b.ind}` : who === b.g && b.ind && !b.m ? `${who} · ${b.ind}` : who);
const tags = (b: B) => [...(b.g ? [el('p', 'bd-tag gn', b.g === 'Gensler' ? 'Gensler Toronto studio' : 'Gensler project: ' + work(b, b.g))] : [])];
export function mountBD(en: any) {
  let towers = false, hokSlot = -1;
  en.onFrame.push(() => { if (!towers && en.city.heightData && en.city.mats) { towers = true; addTall(en, hokSlot); } });
  const panel = el('aside', 'bd-panel');
  panel.hidden = true; document.body.append(panel);
  let open: string | null = null;
  const show = (b: B) => {
    if (open === b.id) { open = null; panel.hidden = true; return; }
    open = b.id; panel.hidden = false;
    const x = el('button', 'bd-x', 'Close'); x.onclick = () => { open = null; panel.hidden = true; unmark(); };
    panel.replaceChildren(x, el('h2', '', b.n), el('small', '', b.a === b.n ? '' : b.a), ...tags(b), ...companies(b));
  };
  // only buildings whose footprint is confirmed take a colour; everything else stays grey
  let slot = 0;
  const painted: [number, string][] = [], shown: Record<string, boolean> = { [MM]: true, [GN]: true, [HOK]: true };
  // M Moser's own office, projects and clients come first: those slots stay orange in the plain view too
  [...(list as unknown as B[])].sort((p, q) => (p.m ? 0 : 1) - (q.m ? 0 : 1)).forEach((b) => {
    const c = b.m ? MM : b.g ? GN : null;
    if (b.m && b.f) USE.uKeep.value = slot + b.f.length;
    if (!c || !b.f) return;
    for (const [x0, z0, x1, z1] of b.f) { if (slot >= 70) return; TARGETS.push([x0, z0, x1, z1, slot]); painted.push([slot, c]); USE.uUseC.value[slot++].set(c); }
  });
  { const [x0, z0, x1, z1] = HOK_BOX; TARGETS.push([x0, z0, x1, z1, slot]); painted.push([slot, HOK]); hokSlot = slot; USE.uUseC.value[slot++].set(HOK); }
  // every listed building carries a dot in its colour, in both views: orange M Moser, red Gensler, teal head offices, blue the rest
  const HQ = '#19b3a6', CO = '#8ea6d8', headOffice = (b: B) => /\bHQ\b|head office|headquarters|home office/i.test(b.n + ' ' + b.t.map(([c]) => c).join(' '));
  const kind = (b: B) => (b.m ? MM : b.g ? GN : headOffice(b) ? HQ : CO);
  const all0 = list as unknown as B[], dotAt = new Float32Array(all0.length * 3), dotC = new Float32Array(all0.length * 3), dotY = all0.map(() => 0);
  const disc = document.createElement('canvas'); disc.width = disc.height = 64; { const g = disc.getContext('2d')!; g.fillStyle = '#15171c'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 22, 0, 7); g.fill(); }
  const dotG = new THREE.BufferGeometry(); dotG.setAttribute('position', new THREE.BufferAttribute(dotAt, 3)); dotG.setAttribute('color', new THREE.BufferAttribute(dotC, 3));
  const dots = new THREE.Points(dotG, new THREE.PointsMaterial({ size: 13, sizeAttenuation: false, vertexColors: true, map: new THREE.CanvasTexture(disc), alphaTest: 0.5, depthTest: false, transparent: true, fog: false }));
  dots.frustumCulled = false; dots.renderOrder = 45; en.scene.add(dots);
  shown[HQ] = true; shown[CO] = true;
  const setDots = () => { const col = new THREE.Color(); all0.forEach((b, i) => { const on = shown[kind(b)]; dotAt[i * 3] = toX(b.lng); dotAt[i * 3 + 1] = on ? dotY[i] + 8 : -9999; dotAt[i * 3 + 2] = toZ(b.lat); col.set(kind(b)); dotC[i * 3] = col.r; dotC[i * 3 + 1] = col.g; dotC[i * 3 + 2] = col.b; }); dotG.attributes.position.needsUpdate = true; dotG.attributes.color.needsUpdate = true; };
  setDots();
  // a dot rides on its roof once that part of the city has loaded
  let seen = 0; en.onFrame.push(() => { if (performance.now() - seen < 900) return; seen = performance.now(); let moved = false; all0.forEach((b, i) => { if (dotY[i]) return; const r = en.city.roofNear(toX(b.lng), toZ(b.lat), 20, true); if (r) { dotY[i] = r.top; moved = true; } }); if (moved) setDots(); });
  const apply = () => { setDots(); for (const [i, c] of painted) if (shown[c]) USE.uUseC.value[i].set(c); else USE.uUseC.value[i].setRGB(-1, -1, -1); };
  // tick which firms to show, or all of them
  const key = el('div', 'bd-key'); key.hidden = true; document.body.append(key);
  const tick = (name: string, colour: string | null) => { const r = el('label', ''), box = document.createElement('input'); box.type = 'checkbox'; box.checked = true; if (colour) box.style.accentColor = colour; r.append(box, document.createTextNode(name)); key.append(r); return box; };
  const all = tick('All', null), each = ([[MM, 'M Moser'], [GN, 'Gensler'], [HOK, 'HOK'], [HQ, 'Head offices'], [CO, 'Other listed buildings']] as const).map(([c, name]) => [c, tick(name, c)] as const);
  const sync = () => { for (const [c, box] of each) shown[c] = box.checked; all.checked = each.every(([, box]) => box.checked); apply(); };
  all.onchange = () => { for (const [, box] of each) box.checked = all.checked; sync(); };
  for (const [, box] of each) box.onchange = sync;
  const bar = el('div', 'bd-bar'), seg = el('div', 'bd-seg'), norm = el('button', 'on', 'Normal'), use = el('button', '', 'By use'), find = el('button', 'bd-find', 'Buildings'), info = el('button', 'bd-i');
  info.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 11v5M12 8v.1"/></svg>';
  info.setAttribute('aria-label', 'Colour key');
  const legend = (on: boolean) => { key.hidden = !on; info.classList.toggle('on', on); if (on) { const r = seg.getBoundingClientRect(); key.style.top = `${r.bottom + 8}px`; key.style.left = `${Math.max(12, Math.min(r.left, innerWidth - key.offsetWidth - 12))}px`; } };
  const shut = () => { legend(false); unmark(); open = null; panel.hidden = true; drawer.hidden = true; const app = (window as any).lb?.app; app?.select(null); };
  const mode = (on: boolean) => { shut(); legend(on); USE.uByUse.value = on ? 1 : 0; use.classList.toggle('on', on); norm.classList.toggle('on', !on); };
  norm.onclick = () => mode(false); use.onclick = () => mode(true); info.onclick = () => { const on = !!key.hidden; shut(); legend(on); }; seg.append(norm, use, info); bar.append(seg, find); document.body.append(bar);
  bar.hidden = !(list as unknown[]).length;
  const place = () => {
    const rail = document.querySelector('.rail')?.getBoundingClientRect(), mast = document.querySelector('.mast')?.getBoundingClientRect();
    if (!rail || !mast) return;
    if (innerWidth > 1100) { bar.style.left = 'auto'; bar.style.right = `${innerWidth - rail.left + 8}px`; bar.style.top = `${rail.top + (rail.height - bar.offsetHeight) / 2}px`; }
    else { bar.style.right = 'auto'; bar.style.left = `${mast.left}px`; bar.style.top = `${mast.bottom + 10}px`; }
  };
  addEventListener('resize', place); setInterval(place, 1000); requestAnimationFrame(place);
  // a pin with a pulsing ring over whatever was searched for
  const pin = el('div', 'bd-pin'), pinName = el('b', ''); pin.hidden = true; pin.append(pinName, el('i', '')); document.body.append(pin);
  let at: { x: number; z: number; top: number | null } | null = null;
  // the building that was found is tinted on its own walls and roof
  const clear = () => { USE.uSelH.value = -1; };
  const unmark = () => { at = null; pin.hidden = true; clear(); };
  const mark = (x: number, z: number, name: string) => { clear(); at = { x, z, top: null }; pinName.textContent = name; en.rig.flyTo({ x, z, dist: 520, tilt: 48 }); };
  (window as any).bdMark = mark;
  en.onFrame.push(() => {
    if (!at) return;
    // once the buildings are loaded, wrap the one at the address and frame the whole of it
    if (at.top === null && en.mpp < 3) {
      // the tallest block at or right beside the address: towers sit on wider podiums
      const hits: any[] = [], tower = tallNear(en, at.x, at.z);
      if (tower) hits.push(tower);
      for (const r of [0, 15, 30, 45]) for (let k = 0; k < (r ? 8 : 1); k++) {
        const hit = en.city.pick(new THREE.Ray(new THREE.Vector3(at.x + r * Math.cos((k * Math.PI) / 4), 2000, at.z + r * Math.sin((k * Math.PI) / 4)), new THREE.Vector3(0, -1, 0)));
        if (hit) hits.push(hit);
      }
      if (hits.length) {
        const hit = hits.sort((m, n) => n.top - m.top)[0], [x0, z0, x1, z1] = hit.box, tall = hit.top - hit.base;
        USE.uSel.value.set(Math.min(x0, x1) - 1.5, Math.min(z0, z1) - 1.5, Math.max(x0, x1) + 1.5, Math.max(z0, z1) + 1.5); USE.uSelH.value = Math.max(1, tall);
        at.x = hit.x; at.z = hit.z; at.top = hit.top;
        en.rig.flyTo({ x: at.x, z: at.z, dist: Math.min(1600, Math.max(600, tall * 7)), tilt: 48 });
      }
    }
    USE.uSelA.value = 0.55 + 0.2 * Math.sin(performance.now() / 260);
    const v = new THREE.Vector3(at.x, at.top ?? en.city.height(at.x, at.z), at.z).project(en.rig.cam), r = document.getElementById('city')!.getBoundingClientRect();
    pin.hidden = v.z > 1;
    pin.style.transform = `translate(${r.left + ((v.x + 1) / 2) * r.width}px, ${r.top + ((1 - v.y) / 2) * r.height}px)`;
  });
  const go = (b: B) => { drawer.hidden = true; open = null; show(b); mark(toX(b.lng), toZ(b.lat), b.m && !home(b) ? `${b.m[1]} · ${b.n}` : b.n); };
  const found = (q: string) => {
    if (q.trim().length < 2) return [];
    return (list as unknown as B[]).flatMap((b) => {
      const own = Math.max(score(q, b.n), score(q, b.a), home(b) ? score(q, 'M Moser office') : 0), firm = Math.max(score(q, b.m?.[1] ?? ''), score(q, b.g ?? '')), other = Math.max(0, ...b.t.map((x) => score(q, x[0])));
      const best = Math.max(own, firm, other);
      return best ? [{ b, w: best + (own === best ? 2.5 : firm === best ? 2 : 1.5) + (home(b) && score(q, 'M Moser') >= 2 ? 3 : 0) }] : [];
    }).sort((x, y) => y.w - x.w);
  };
  // HOK's studio gets a label as well as its colour
  const hok = { x: (HOK_BOX[0] + HOK_BOX[2]) / 2, z: (HOK_BOX[1] + HOK_BOX[3]) / 2 };
  const flag = el('div', 'bd-pin bd-hok'); flag.hidden = true; flag.append(el('b', '', 'HOK'), el('i', '')); document.body.append(flag);
  en.onFrame.push(() => {
    if (!USE.uByUse.value || !shown[HOK]) { flag.hidden = true; return; }
    const v = new THREE.Vector3(hok.x, en.city.height(hok.x, hok.z) + 180, hok.z).project(en.rig.cam), r = document.getElementById('city')!.getBoundingClientRect();
    flag.hidden = v.z > 1;
    flag.style.transform = `translate(${r.left + ((v.x + 1) / 2) * r.width}px, ${r.top + ((1 - v.y) / 2) * r.height}px)`;
  });
  const hokHit = (q: string) => (score(q, 'HOK') >= 2 || score(q, HOK_AT) >= 2 ? [{ n: 'HOK Toronto studio', s: HOK_AT, w: 8, f: (): undefined => { mark(hok.x, hok.z, 'HOK'); } }] : []);
  (window as any).bdSearch = (q: string) => (hokHit(q) as { n: string; s: string; w: number; f: () => void }[]).concat(found(q).map(({ b, w }) => ({ n: b.n, s: b.m ? b.m[1] : b.g ?? b.a, w, f: () => go(b) })));
  const drawer = el('aside', 'bd-list'), q = document.createElement('input'), rows = el('div', 'bd-rows'); drawer.hidden = true; q.placeholder = 'Search building, company or address'; drawer.append(q, rows); document.body.append(drawer);
  const row = (name: string, note: string, cls: string, f: () => void) => { const r = el('button', cls); r.append(el('span', '', name), el('em', '', note)); r.onclick = f; return r; };
  const fill = () => {
    const t = q.value.trim();
    const hit = t ? found(t).map((x) => x.b) : (list as unknown as B[]).slice().sort((a, b) => Number(!!b.m) - Number(!!a.m));
    rows.replaceChildren(...hit.map((b) => row(b.n, b.m ? b.m[1] : b.g ?? String(b.t.length), b.m ? 'mm' : b.g ? 'gn' : '', () => go(b))));
    if (t.length < 3) return;
    clearTimeout(wait); wait = window.setTimeout(async () => {
      const l = await places(t).catch(() => []);
      if (q.value.trim() !== t) return;
      rows.append(...l.map((p) => row(p.n, p.s, '', () => { drawer.hidden = true; mark(toX(p.lon), toZ(p.lat), p.n); })));
      if (!rows.childElementCount) rows.append(el('p', '', 'No match'));
    }, 400);
  };
  let wait = 0;
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') rows.querySelector('button')?.click(); });
  let down: [number, number] = [0, 0];
  addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  addEventListener('pointerup', (e) => { if ((e.target as HTMLElement).tagName === 'CANVAS' && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { open = null; panel.hidden = true; drawer.hidden = true; unmark(); } }, true);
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
  const near = (x: number, z: number) => { let best: B | null = null, bd = 25; for (const b of list as unknown as B[]) { if (b.f) { if (inside(b, x, z)) return b; continue; } const d = Math.hypot(toX(b.lng) - x, toZ(b.lat) - z); if (d < bd) { bd = d; best = b; } } return best ?? within(x, z); };
  const extend = () => {
    const app = (window as any).lb?.app, s = app?.sel, card = document.querySelector('.panel') as HTMLElement | null;
    if (!card || card.hidden || !s || s.t === 'entity' || s.x === undefined || card.querySelector('.bd-add')) return;
    const b = near(s.x, s.z); if (!b) return;
    // a building we know: zoom in on it and show who is on which floor
    if (s.t === 'building' || s.t === 'place') { app.select(null); open = null; show(b); mark(s.x, s.z, b.n); return; }
    const box = el('div', 'bd-add'); box.append(...tags(b), el('h3', '', 'Companies'), ...companies(b));
    const head = card.firstElementChild; if (head) head.after(box); else card.append(box);
  };
  new MutationObserver(extend).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  // pointer over the map, grabbing only while dragging
  let dragging = false;
  addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).tagName === 'CANVAS') dragging = false; });
  addEventListener('pointermove', (e) => { const c = e.target as HTMLElement; if (c.tagName !== 'CANVAS') return; dragging = e.buttons > 0 && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5; c.classList.toggle('bd-drag', dragging); });
  addEventListener('pointerup', () => document.querySelector('canvas.bd-drag')?.classList.remove('bd-drag'));
  q.oninput = fill; find.onclick = () => { const was = !drawer.hidden || !panel.hidden; shut(); drawer.hidden = was; if (was) return; const r = find.getBoundingClientRect(); drawer.style.left = `${Math.max(12, Math.min(r.left, innerWidth - 312))}px`; drawer.style.top = `${r.bottom + 8}px`; drawer.style.maxHeight = `${innerHeight - r.bottom - 24}px`; fill(); };
}

addEventListener('click', (e) => {
  const t = e.target as HTMLElement, a = document.querySelector('.attrib');
  if (!a) return;
  if (t.closest('.attrib') === a) a.classList.add('open'); else a.classList.remove('open');
});
