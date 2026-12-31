import { placeIcon } from './icons.ts';
/** Search that forgives: short forms, spaces and small typos. */
const SHORT: Record<string, string> = { street: 'st', drive: 'dr', avenue: 'ave', road: 'rd', boulevard: 'blvd', west: 'w', east: 'e', north: 'n', south: 's', centre: 'center', crescent: 'cres', court: 'crt', place: 'pl', square: 'sq', circle: 'cir', terrace: 'terr', parkway: 'pky', gardens: 'gdns', trail: 'trl', heights: 'hts', grove: 'grv', highway: 'hwy' };
const words = (s: string) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').split(/[^a-z0-9\u4e00-\u9fff]+/).filter(Boolean).map((w) => SHORT[w] ?? w);
const ROWS = [[], [], []] as number[][];
/** Edits between two words, a swapped pair counting once. Stops counting past max. */
function edits(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let [two, one, cur] = ROWS; for (let j = 0; j <= b.length; j++) one[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i; let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(one[j] + 1, cur[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1);
      cur[j] = v; if (v < low) low = v;
    }
    if (low > max) return max + 1;
    const old = two; two = one; one = cur; cur = old;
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
let lastQ = '', lastW: string[] = [];
function match(query: string, name: string): number {
  if (query !== lastQ) { lastQ = query; lastW = words(query); } const q = lastW; if (!q.length) return 0;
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
/** Well-known places whose point on the wider map can land on a neighbour: the front door instead, or the spot itself. */
const DOOR: [RegExp, string | [number, number]][] = [
  [/^(ocad( u(niversity)?)?|ontario college of art.*|sharp cent(re|er).*)$/, [43.65295, -79.3912]],
  [/^george brown (college|polytechnic).*casa loma/, '160 Kendal Ave'], [/^(the )?hospital for sick children|^sickkids$/, '555 University Ave'], [/^toronto general hospital$/, '200 Elizabeth St'], [/^mount sinai hospital$/, '600 University Ave'],
  [/^princess margaret/, '610 University Ave'], [/^st michaels hospital$/, '30 Bond St'], [/^toronto western hospital$/, '399 Bathurst St'], [/^four seasons cent(re|er)/, '145 Queen St W'], [/^st lawrence market( south)?$/, '93 Front St E'],
];
const plain = (n: string) => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export async function door(n: string): Promise<{ lat: number; lon: number } | null> {
  const to = DOOR.find(([r]) => r.test(plain(n)))?.[1]; if (!to) return null;
  if (typeof to !== 'string') return { lat: to[0], lon: to[1] };
  const at = (await addresses(to))[0]; return at ? { lat: at.lat, lon: at.lon } : null;
}
async function ask(q: string): Promise<Place[]> {
  const r = await (await fetch(`https://photon.komoot.io/api/?limit=6&bbox=-79.65,43.57,-79.10,43.86&q=${encodeURIComponent(q)}`)).json();
  const l: Place[] = (r.features ?? []).map((f: any) => {
    const p = f.properties ?? {}, addr = [p.housenumber, p.street].filter(Boolean).join(' ');
    return { n: p.name ?? addr, s: [p.name ? addr : '', p.district ?? p.city].filter(Boolean).join(' · '), lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], k: p.osm_key === 'highway' ? 'Street' : p.osm_key === 'railway' || p.osm_key === 'public_transport' ? 'Station' : ['leisure', 'amenity', 'tourism', 'shop', 'historic', 'aeroway', 'natural', 'man_made'].includes(p.osm_key) ? (p.osm_key === 'shop' && !/supermarket|convenience|grocery|mall/.test(p.osm_value) ? 'Shop' : String(p.osm_value ?? '').replace(/_/g, ' ').replace(/^./, (c: string) => c.toUpperCase())) : '' };
  }).filter((x: Place) => x.n);
  for (const x of l) { if (/^(Street|Station)$/.test(x.k ?? '')) continue; const d = await door(x.n).catch(() => null); if (d) Object.assign(x, d); }
  return l.filter((x, i) => l.findIndex((y) => y.n === x.n && y.lat === x.lat && y.lon === x.lon) === i);   // several entries can share one door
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

/** The address of the building with this box, read from the address points on file: the one standing in it, or just outside its walls. `homes` when 40 or more units share it; `street` alone when no number is on file. */
let ownFile: Promise<[number, number, string][]> | null = null;
/** Buildings by name with their street address (Overture Maps places, release 2026-12-16.0): metres east and north of the map's centre. */
const named = (): Promise<[number, number, string][]> => (ownFile ??= fetch('addr/named.json').then((r) => (r.ok ? r.json() : [])).catch(() => []));
/** Every address point by where it stands (Overture Maps addresses, release 2026-12-16.0): one file for each square of two kilometres, one line for each street, "name|east,north,number", metres from the square's corner, with ",1" after a number shared by 40 or more units. */
type Door = { x: number; z: number; a: string; s: string; big: boolean };
const squares = new Map<string, Promise<Door[]>>();
const square = (i: number, j: number) => {
  const k = `${i}_${j}`; let q = squares.get(k);
  if (!q) squares.set(k, (q = fetch(`addr/at/${k}.txt`).then((r) => (r.ok ? r.text() : '')).catch(() => '').then((t) => t.split('\n').filter((l) => l.includes('|')).flatMap((l) => { const [s, ...all] = l.split('|'); return all.map((p) => { const [e, n, num, big] = p.split(','); return { x: i * 2000 + +e, z: -(j * 2000 + +n), a: `${num} ${s}`, s, big: !!big }; }); }))));
  return q;
};
/** The street address of a building: the point inside its walls, or the one at its door; failing that, the nearest address there is and its street. */
export async function addressAt(box: number[], has: (x: number, z: number) => boolean = () => false): Promise<{ a?: string; homes?: boolean; street?: string; by?: string }> {
  const x0 = Math.min(box[0], box[2]), x1 = Math.max(box[0], box[2]), z0 = Math.min(box[1], box[3]), z1 = Math.max(box[1], box[3]), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  // a landmark, a campus building or a tower whose own address the address points leave out
  const near = Math.max(6, 0.12 * Math.max(x1 - x0, z1 - z0)), own = (await named()).map(([x, y, a]) => ({ a, d: Math.hypot(x - cx, -y - cz), in: x > x0 && x < x1 && -y > z0 && -y < z1 && (Math.hypot(x - cx, -y - cz) < near || has(x, -y)) })).filter((q) => q.in).sort((p, q) => p.d - q.d)[0];
  let best: (Door & { d: number }) | null = null, next: (Door & { out: number }) | null = null;
  for (const R of [400, 3000]) {
  if (next) break;
  const l: Promise<Door[]>[] = []; for (let i = Math.floor((x0 - R) / 2000); i <= Math.floor((x1 + R) / 2000); i++) for (let j = Math.floor((-z1 - R) / 2000); j <= Math.floor((-z0 + R) / 2000); j++) l.push(square(i, j));
  for (const p of (await Promise.all(l)).flat()) {
    const out = Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1)); if (out > R) continue;
    if (!next || out < next.out) next = { ...p, out }; if (out > 25) continue;
    const d = (has(p.x, p.z) ? 0 : 60) + out * 6 + Math.hypot(p.x - cx, p.z - cz) - (p.big ? 15 : 0); if (!best || d < best.d) best = { ...p, d };
  }
  }
  const b = best as Door | null, n = next as Door | null; if (own) return { a: own.a, homes: b?.big }; return b ? { a: b.a, homes: b.big } : n ? { street: n.s, by: n.a } : {};
}
