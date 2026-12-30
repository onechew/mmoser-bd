import { placeIcon } from './icons.ts';
/** Search that forgives: short forms, spaces and small typos. */
const SHORT: Record<string, string> = { street: 'st', drive: 'dr', avenue: 'ave', road: 'rd', boulevard: 'blvd', west: 'w', east: 'e', north: 'n', south: 's', centre: 'center', crescent: 'cres', court: 'crt', place: 'pl', square: 'sq', circle: 'cir', terrace: 'terr', parkway: 'pky', gardens: 'gdns', trail: 'trl', heights: 'hts', grove: 'grv', highway: 'hwy' };
const words = (s: string) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').split(/[^a-z0-9\u4e00-\u9fff]+/).filter(Boolean).map((w) => SHORT[w] ?? w);
/** Edits between two words, a swapped pair counting once. Stops counting past max. */
function edits(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let two: number[] = [], one = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(one[j] + 1, cur[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1);
      cur[j] = v; if (v < low) low = v;
    }
    if (low > max) return max + 1;
    two = one; one = cur;
  }
  return one[b.length];
}
const cache = new Map<string, string[]>();
/** What people call a place, and what the map calls it. The first name listed ranks highest. */
const CALLED: Record<string, string[]> = {
  uoft: ['university of toronto st george', 'university of toronto'], utoronto: ['university of toronto st george', 'university of toronto'], universityoftoronto: ['university of toronto st george', 'university of toronto'],
  utsc: ['university of toronto scarborough'], utm: ['university of toronto mississauga'], tmu: ['toronto metropolitan university'], ryerson: ['toronto metropolitan university'], yorku: ['york university'],
  ocad: ['ocad university', 'ocad'], ocadu: ['ocad university', 'ocad'], gbc: ['george brown'], sickkids: ['hospital for sick children', 'sick children'], tgh: ['toronto general hospital'], twh: ['toronto western hospital'], stmikes: ['st michaels hospital'],
  rom: ['royal ontario museum'], ago: ['art gallery of ontario'], skydome: ['rogers centre'], acc: ['scotiabank arena'], yyz: ['toronto pearson', 'pearson'], pearson: ['toronto pearson', 'pearson'], islandairport: ['billy bishop'], mars: ['mars discovery district', 'mars centre'], mtcc: ['metro toronto convention centre'],
};
const called = (query: string) => { const k = query.toLowerCase().replace(/[^a-z]/g, ''); return Object.hasOwn(CALLED, k) ? CALLED[k] : null; };
/** 0 is no match; the higher the closer. */
export function score(query: string, name: string): number {
  const names = called(query), own = match(query, name); if (!names) return own;
  // a nickname means its own place: only a real appearance of the letters typed still counts beside it
  let best = own >= 2 ? own * 0.6 : 0; names.forEach((n, i) => { const w = match(n, name); if (w >= 2) best = Math.max(best, i ? w * 0.9 : w + 1); });
  return best;
}
function match(query: string, name: string): number {
  const q = words(query); if (!q.length) return 0;
  let n = cache.get(name); if (!n) cache.set(name, (n = words(name)));
  const a = q.join(' '), b = n.join(' '), ac = q.join(''), bc = n.join('');
  if (!bc) return 0;
  if (ac === bc) return 5;
  if (b.startsWith(a)) return 3.5;
  if ((' ' + b).includes(' ' + a)) return 2.5;
  if (ac.length >= 2 && bc.includes(ac)) return 2;
  let cost = 0;
  for (const w of q) {
    const max = /\d/.test(w) || w.length < 4 ? 0 : w.length < 8 ? 1 : 2;
    let best = max + 1;
    for (const x of [...n, ...n.slice(1).map((y, i) => n[i] + y)]) { const d = x.startsWith(w) ? 0 : Math.min(edits(w, x, max), x.length > w.length ? edits(w, x.slice(0, w.length), max) : max + 1); if (d < best) best = d; if (!best) break; }
    if (best > max) return 0;
    cost += best;
  }
  return Math.max(0.3, 1.4 - cost * 0.25);
}

/** A small drawing in front of a result: a train in a tunnel for a subway station and the front of a bus for a bus station (both solid shapes), a tower of floors for an office building and a tower with balconies for a large residential building (both line drawings). Empty for anything else. */
const TRAIN = 'M3 21V11a9 9 0 0 1 18 0v10zM9.5 6.5h5a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2zM9 8.5h6V12H9zM9.3 14.5a.95.95 0 1 0 1.9 0a.95.95 0 1 0-1.9 0zM12.8 14.5a.95.95 0 1 0 1.9 0a.95.95 0 1 0-1.9 0zM8.7 18h1.6l-1 2H7.7zM13.700 18h1.6l1 2h-1.6z';
const BUS = 'M6.5 3h11A2.5 2.5 0 0 1 20 5.5V17a1 1 0 0 1-1 1v1.5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1V19h-7v.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V18a1 1 0 0 1-1-1V5.5A2.5 2.5 0 0 1 6.5 3zM6.5 6h11v5h-11zM6.75 14.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0-2.5 0zM14.75 14.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0-2.5 0z';
const OFFICE = 'M7 21V4h10v17M4 21h16M7 8.25h10M7 12.5h10M7 16.75h10';
const HOMES = 'M6 21V3h9v18M4 21h16M15 6.5h3.5v2H15M15 11.5h3.5v2H15M15 16.5h3.5v2H15M9.5 21v-3.5h2V21M9 7h3M9 11h3M9 15h3';
/** Which classes the drawing takes: places are filled in the colour of their group, buildings are drawn in line. */
export const iconClass = (kind = '', name = '') => { const p = placeIcon(kind, name); return p ? 'shape ' + p.group : /bus|station|subway/i.test(kind) ? 'solid transit' : ''; };
export const iconFor = (kind = '', name = '') => placeIcon(kind, name)?.d ?? (/bus/i.test(kind) ? BUS : /station|subway/i.test(kind) ? TRAIN : /^office$/i.test(kind) ? OFFICE : /^homes$/i.test(kind) ? HOMES : '');
export type Place = { n: string; s: string; lat: number; lon: number; k?: string };
const LONG: Record<string, string> = { ave: 'avenue', av: 'avenue', rd: 'road', blvd: 'boulevard', dr: 'drive', cres: 'crescent', crt: 'court', ct: 'court', pl: 'place', sq: 'square', ter: 'terrace', pkwy: 'parkway', hwy: 'highway', ln: 'lane', cir: 'circle', gdns: 'gardens', trl: 'trail' };
const WAY: Record<string, string> = { w: 'west', e: 'east', n: 'north', s: 'south' };
/** An address written out in full, the way the map data spells it: "260 Heath St W" becomes "260 Heath Street West". "St" before a name (St Clair) stays. */
export function spell(q: string): string {
  const t = q.trim().split(/\s+/), key = (w: string) => w.toLowerCase().replace(/[.,]$/, '');
  return t.map((w, i) => {
    const k = key(w), last = i === t.length - 1, next = last ? '' : key(t[i + 1]), way = i === t.length - 2 && (next in WAY || Object.values(WAY).includes(next));
    if (k === 'st') return i > 0 && (last || way) ? 'Street' : w;
    if (k in LONG && i > 0) return LONG[k][0].toUpperCase() + LONG[k].slice(1);
    if (k in WAY && last && i > 0) return WAY[k][0].toUpperCase() + WAY[k].slice(1);
    return w;
  }).join(' ');
}
async function ask(q: string): Promise<Place[]> {
  const r = await (await fetch(`https://photon.komoot.io/api/?limit=6&bbox=-79.65,43.57,-79.10,43.86&q=${encodeURIComponent(q)}`)).json();
  return (r.features ?? []).map((f: any) => {
    const p = f.properties ?? {}, addr = [p.housenumber, p.street].filter(Boolean).join(' ');
    return { n: p.name ?? addr, s: [p.name ? addr : '', p.district ?? p.city].filter(Boolean).join(' · '), lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], k: p.osm_key === 'highway' ? 'Street' : p.osm_key === 'railway' || p.osm_key === 'public_transport' ? 'Station' : ['leisure', 'amenity', 'tourism', 'shop', 'historic', 'aeroway', 'natural', 'man_made'].includes(p.osm_key) ? (p.osm_key === 'shop' && !/supermarket|convenience|grocery|mall/.test(p.osm_value) ? 'Shop' : String(p.osm_value ?? '').replace(/_/g, ' ').replace(/^./, (c: string) => c.toUpperCase())) : '' };
  }).filter((x: Place) => x.n);
}
/** Street addresses on file, one file per first letter of the street: name as written, postal areas, then "number,east,north,area" for each address, with ",1" after it where 40 or more units share that number (east and north in 1/100000 of a degree from 79.65 W, 43.57 N). */
type Streets = Record<string, [string, string, string]>;
const books = new Map<string, Promise<Streets>>();
const book = (c: string) => { let b = books.get(c); if (!b) books.set(c, (b = fetch(`addr/${c}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})))); return b; };
/** The exact spot of a numbered address ("260 Heath St W", "80 Montclair"), from the address points on file (Overture Maps addresses, release 2026-12-16.0). */
export async function addresses(q: string): Promise<Place[]> {
  const m = /^(\d+[a-z]?)\s+(.+)$/i.exec(q.trim()); if (!m) return [];
  const num = m[1].toLowerCase(), key = words(m[2]).join(' '); if (!key) return [];
  const all = await book(/[a-z]/.test(key[0]) ? key[0] : '0'), out: (Place & { w: number })[] = [];
  for (const k in all) {
    if (!k.startsWith(key)) continue;
    const fit = k === key ? 4 : k.startsWith(key + ' ') ? 2 : 0;
    const [name, areas, rows] = all[k], fs = areas.split(',');
    for (const row of rows.split('|')) {
      if (!row.startsWith(num + ',')) continue;
      const [, e, n, f, big] = row.split(',');
      out.push({ n: `${num.toUpperCase()} ${name}`, s: ['Address', fs[+f] && (fs[+f][0] === 'M' ? fs[+f] : fs[+f] + ', outside Toronto')].filter(Boolean).join(' · '), lon: +e / 1e5 - 79.65, lat: +n / 1e5 + 43.57, w: fit + (fs[+f]?.[0] === 'M' ? 1 : 0), k: big ? 'Homes' : '' });
    }
  }
  return out.sort((a, b) => b.w - a.w).slice(0, 6);
}
/** Any address, building or landmark in Toronto, as you type. A numbered address comes from the address points on file; anything else from OpenStreetMap data through Photon, tried spelled out, then as typed, then the street alone. */
export async function places(q: string): Promise<Place[]> {
  const exact = await addresses(q);
  if (exact.length) return exact;
  q = called(q)?.[0] ?? q; // the wider map is asked for the full name
  const full = spell(q);
  let l = await ask(full);
  if (!l.length && full !== q.trim()) l = await ask(q);
  const street = /^\d+[a-z]?\s+(.+)$/i.exec(full)?.[1];
  if (!l.length && street) l = await ask(street);
  return l;
}
