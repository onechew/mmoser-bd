/** Search that forgives: short forms, spaces and small typos. */
const SHORT: Record<string, string> = { street: 'st', drive: 'dr', avenue: 'ave', road: 'rd', boulevard: 'blvd', west: 'w', east: 'e', centre: 'center' };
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
/** 0 is no match; the higher the closer. */
export function score(query: string, name: string): number {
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

export type Place = { n: string; s: string; lat: number; lon: number };
/** Any address, building or landmark in Toronto, as you type (OpenStreetMap data through Photon). */
export async function places(q: string): Promise<Place[]> {
  const r = await (await fetch(`https://photon.komoot.io/api/?limit=6&bbox=-79.65,43.57,-79.10,43.86&q=${encodeURIComponent(q)}`)).json();
  return (r.features ?? []).map((f: any) => {
    const p = f.properties ?? {}, addr = [p.housenumber, p.street].filter(Boolean).join(' ');
    return { n: p.name ?? addr, s: [p.name ? addr : '', p.district ?? p.city].filter(Boolean).join(' · '), lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] };
  }).filter((x: Place) => x.n);
}
