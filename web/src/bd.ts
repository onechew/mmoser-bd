/** BD Dashboard layer: M Moser in orange, Gensler in red, and the companies in each building. */
import * as THREE from 'three';
import { toX, toZ } from '../../shared/geo.ts';
// Client data is never in the source: it arrives after the password unlocks it.
const secret = (() => { try { return JSON.parse(sessionStorage.getItem('bd-map') ?? 'null'); } catch { return null; } })();
const list: unknown = secret?.list ?? [];
import { TARGETS, USE } from './use.ts';
import { score, places } from './search.ts';
import './bd.css';
type B = { id: string; n: string; a: string; lat: number; lng: number; m: [string, string] | null; g?: string; f?: number[][]; ind?: string; t: [string, string | null][] };
if (window.top !== window) document.documentElement.classList.add('embed');
// the map is only reached through the password page
if (window.top === window && !secret) location.replace('../');
const MM = '#f26a21', GN = '#e82011';
const home = (b: B) => b.m?.[1] === 'M Moser';
const floorOrder = (f: string) => (/^floor/i.test(f) ? Number(/\d+/.exec(f)?.[0] ?? 800) : 900);
const el = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
/** Companies with a known floor first (low to high), then the rest under one note. */
function companies(b: B) {
  const known = b.t.filter(([, f]) => f).sort((x, y) => floorOrder(x[1]!) - floorOrder(y[1]!)), rest = b.t.filter(([, f]) => !f);
  const row = ([c, f]: [string, string | null]) => { const r = el('div', 'bd-row' + (b.m && c.startsWith(b.m[1]) ? ' mm' : b.g && c.startsWith(b.g) ? ' gn' : '')); r.append(el('span', '', c)); if (f) r.append(el('em', '', f)); return r; };
  return [...known, ...rest].map(row);
}
const work = (b: B, who: string) => (who === b.m?.[1] && b.ind ? `${who} · ${b.ind}` : who === b.g && b.ind && !b.m ? `${who} · ${b.ind}` : who);
const tags = (b: B) => [...(b.m && !home(b) ? [el('p', 'bd-tag', (b.m[0] === 'built' ? 'M Moser project: ' : 'M Moser client: ') + work(b, b.m[1]))] : []), ...(b.g ? [el('p', 'bd-tag gn', b.g === 'Gensler' ? 'Gensler Toronto studio' : 'Gensler project: ' + work(b, b.g))] : [])];
export function mountBD(en: any) {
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
  (list as unknown as B[]).forEach((b) => {
    const c = b.m ? MM : b.g ? GN : null;
    if (!c || !b.f) return;
    for (const [x0, z0, x1, z1] of b.f) { if (slot >= 70) return; TARGETS.push([x0, z0, x1, z1, slot]); USE.uUseC.value[slot++].set(c); }
  });
  const key = el('div', 'bd-key'); key.hidden = true; document.body.append(key);
  for (const [c, name] of [[MM, 'M Moser'], [GN, 'Gensler']]) { const r = el('span', ''), dot = el('i', ''); dot.style.background = c; r.append(dot, document.createTextNode(name)); key.append(r); }
  const bar = el('div', 'bd-bar'), seg = el('div', 'bd-seg'), norm = el('button', 'on', 'Normal'), use = el('button', '', 'By use'), find = el('button', 'bd-find', 'Buildings'), info = el('button', 'bd-i');
  info.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 11v5M12 8v.1"/></svg>';
  info.setAttribute('aria-label', 'Colour key');
  const legend = (on: boolean) => { key.hidden = !on; info.classList.toggle('on', on); if (on) { const r = seg.getBoundingClientRect(); key.style.top = `${r.bottom + 8}px`; key.style.left = `${Math.max(12, Math.min(r.left, innerWidth - key.offsetWidth - 12))}px`; } };
  const shut = () => { legend(false); unmark(); open = null; panel.hidden = true; drawer.hidden = true; const app = (window as any).lb?.app; app?.select(null); };
  const mode = (on: boolean) => { shut(); USE.uByUse.value = on ? 1 : 0; use.classList.toggle('on', on); norm.classList.toggle('on', !on); };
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
  const unmark = () => { at = null; pin.hidden = true; };
  const mark = (x: number, z: number, name: string) => { at = { x, z, top: null }; pinName.textContent = name; en.rig.flyTo({ x, z, dist: 520, tilt: 48 }); };
  (window as any).bdMark = mark;
  en.onFrame.push(() => {
    if (!at) return;
    if (at.top === null) { const hit = en.city.pick(new THREE.Ray(new THREE.Vector3(at.x, 2000, at.z), new THREE.Vector3(0, -1, 0))); if (hit && en.mpp < 3) at.top = hit.point.y; }
    const v = new THREE.Vector3(at.x, at.top ?? en.city.height(at.x, at.z) + 20, at.z).project(en.rig.cam), r = en.renderer?.domElement?.getBoundingClientRect() ?? document.getElementById('city')!.getBoundingClientRect();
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
  (window as any).bdSearch = (q: string) => found(q).map(({ b, w }) => ({ n: b.n, s: b.m ? b.m[1] : b.g ?? b.a, w, f: () => go(b) }));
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
  addEventListener('pointerup', (e) => { if ((e.target as HTMLElement).tagName === 'CANVAS' && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { open = null; panel.hidden = true; drawer.hidden = true; unmark(); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
  const inside = (b: B, x: number, z: number) => !!b.f?.some(([x0, z0, x1, z1]) => x >= x0 - 3 && x <= x1 + 3 && z >= z0 - 3 && z <= z1 + 3);
  const near = (x: number, z: number) => { let best: B | null = null, bd = 25; for (const b of list as unknown as B[]) { if (b.f) { if (inside(b, x, z)) return b; continue; } const d = Math.hypot(toX(b.lng) - x, toZ(b.lat) - z); if (d < bd) { bd = d; best = b; } } return best; };
  const extend = () => {
    const app = (window as any).lb?.app, s = app?.sel, card = document.querySelector('.panel') as HTMLElement | null;
    if (!card || card.hidden || !s || s.t === 'entity' || s.x === undefined || card.querySelector('.bd-add')) return;
    const b = near(s.x, s.z); if (!b) return;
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
