/** BD Dashboard layer: M Moser clients in orange and the companies in each building. */
import * as THREE from 'three';
import { toX, toZ } from '../../shared/geo.ts';
// Client data is never in the source: it arrives after the password unlocks it.
const secret = (() => { try { return JSON.parse(sessionStorage.getItem('bd-map') ?? 'null'); } catch { return null; } })();
const list: unknown = secret?.list ?? [], dom: unknown = secret?.dom ?? {};
import { TARGETS, USE } from './use.ts';
import './bd.css';
type B = { id: string; n: string; a: string; lat: number; lng: number; m: [string, string] | null; t: [string, string | null][] };
if (window.top !== window) document.documentElement.classList.add('embed');
// the map is only reached through the password page
if (window.top === window && !secret) location.replace('../');
const el = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
export function mountBD(en: any) {
  const panel = el('aside', 'bd-panel');
  panel.hidden = true; document.body.append(panel);
  let open: string | null = null;
  const show = (b: B) => {
    if (open === b.id) { open = null; panel.hidden = true; return; }
    open = b.id; panel.hidden = false;
    const x = el('button', 'bd-x', 'Close'); x.onclick = () => { open = null; panel.hidden = true; };
    const rows = b.t.map(([c, f]) => { const r = el('div', 'bd-row' + (b.m && c.startsWith(b.m[1]) ? ' mm' : '')); r.append(el('span', '', c)); if (f) r.append(el('em', '', f)); return r; });
    panel.replaceChildren(x, el('h2', '', b.n), el('small', '', b.a === b.n ? '' : b.a), ...(b.m ? [el('p', 'bd-tag', (b.m[0] === 'built' ? 'M Moser project: ' : 'M Moser client: ') + b.m[1])] : []), ...rows);
  };
  const KIND: Record<string, [string, string]> = { '#2f5d9e': ['#3f7fd6', 'Finance'], '#0f7b7b': ['#12a39a', 'Professional services'], '#7b4fa3': ['#9a5fd0', 'Tech'], '#6b7a2b': ['#96ab33', 'Real estate'], '#b0306a': ['#d6488c', 'Design'], '#c2571a': ['#c9504a', 'Media'], '#85847e': ['#aab6c8', 'Other office'] };
  const used = new Map<string, string>([['#e5484d', 'M Moser']]);
  (list as unknown as B[]).forEach((b, i) => {
    const d = (dom as Record<string, string | null>)[b.id] ?? null, k = d ? KIND[d] : undefined;
    const c = b.m ? '#e5484d' : k?.[0];
    if (i >= 70 || !c) return;
    if (!b.m && k) used.set(k[0], k[1]);
    TARGETS.push([toX(b.lng), toZ(b.lat), i]); USE.uUseC.value[i].set(c);
  });
  const key = el('div', 'bd-key'); key.hidden = true; used.forEach((name, c) => { const r = el('span', ''); const dot = el('i', ''); dot.style.background = c; r.append(dot, document.createTextNode(name)); key.append(r); }); document.body.append(key);
  const bar = el('div', 'bd-bar'), seg = el('div', 'bd-seg'), norm = el('button', 'on', 'Normal'), use = el('button', '', 'By use'), find = el('button', 'bd-find', 'Buildings');
  const shut = () => { open = null; panel.hidden = true; drawer.hidden = true; const app = (window as any).lb?.app; app?.select(null); };
  const mode = (on: boolean) => { shut(); key.hidden = !on; USE.uByUse.value = on ? 1 : 0; use.classList.toggle('on', on); norm.classList.toggle('on', !on); };
  norm.onclick = () => mode(false); use.onclick = () => mode(true); seg.append(norm, use); bar.append(seg, find); document.body.append(bar);
  bar.hidden = !(list as unknown[]).length;
  const place = () => {
    const rail = document.querySelector('.rail')?.getBoundingClientRect(), mast = document.querySelector('.mast')?.getBoundingClientRect();
    if (!rail || !mast) return;
    if (innerWidth > 1100) { bar.style.left = 'auto'; bar.style.right = `${innerWidth - rail.left + 8}px`; bar.style.top = `${rail.top + (rail.height - bar.offsetHeight) / 2}px`; }
    else { bar.style.right = 'auto'; bar.style.left = `${mast.left}px`; bar.style.top = `${mast.bottom + 10}px`; }
  };
  addEventListener('resize', place); setInterval(place, 1000); requestAnimationFrame(place);
  const drawer = el('aside', 'bd-list'), q = document.createElement('input'), rows = el('div', 'bd-rows'); drawer.hidden = true; q.placeholder = 'Search building or company'; drawer.append(q, rows); document.body.append(drawer);
  const fill = () => {
    const t = q.value.trim().toLowerCase();
    const hit = (list as unknown as B[]).filter((b) => !t || (b.n + ' ' + b.a + ' ' + b.t.map((x) => x[0]).join(' ') + ' ' + (b.m?.[1] ?? '')).toLowerCase().includes(t)).sort((a, b) => Number(!!b.m) - Number(!!a.m));
    rows.replaceChildren(...hit.map((b) => { const r = el('button', b.m ? 'mm' : ''); r.append(el('span', '', b.n), el('em', '', b.m ? b.m[1] : String(b.t.length))); r.onclick = () => { drawer.hidden = true; open = null; show(b); en.rig.flyTo({ x: toX(b.lng), z: toZ(b.lat), dist: 800 }); }; return r; }));
  };
  let down: [number, number] = [0, 0];
  addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  addEventListener('pointerup', (e) => { if ((e.target as HTMLElement).tagName === 'CANVAS' && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { open = null; panel.hidden = true; drawer.hidden = true; } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
  const near = (x: number, z: number) => { let best: B | null = null, bd = 55; for (const b of list as unknown as B[]) { const d = Math.hypot(toX(b.lng) - x, toZ(b.lat) - z); if (d < bd) { bd = d; best = b; } } return best; };
  const extend = () => {
    const app = (window as any).lb?.app, s = app?.sel, card = document.querySelector('.panel') as HTMLElement | null;
    if (!card || card.hidden || !s || s.t === 'entity' || s.x === undefined || card.querySelector('.bd-add')) return;
    const b = near(s.x, s.z); if (!b) return;
    const box = el('div', 'bd-add'); if (b.m) box.append(el('p', 'bd-tag', (b.m[0] === 'built' ? 'M Moser project: ' : 'M Moser client: ') + b.m[1]));
    box.append(el('h3', '', 'Companies'), ...b.t.map(([c, f]) => { const r = el('div', 'bd-row' + (b.m && c.startsWith(b.m[1]) ? ' mm' : '')); r.append(el('span', '', c)); if (f) r.append(el('em', '', f)); return r; }));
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
