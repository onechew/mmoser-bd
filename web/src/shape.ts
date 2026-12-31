/** Buildings by their true walls: which one stands at a point or under the pointer, and the tint laid over exactly that one. */
import * as THREE from 'three';
import { SITES, type Site } from './real.ts';
import { USE } from './use.ts';

type Box = [number, number, number, number];
const UNIT = 1 / 16, N = 384;   // tiles hold sixteenths of a metre; the outline is drawn on N x N dots
const within = (p: number[], x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const gap = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / l)) : 0; return Math.hypot(ax + dx * t - px, az + dz * t - pz); };
const holds = (q: ArrayLike<number>, x: number, z: number, pad = 0) => x >= q[0] - pad && x <= q[2] + pad && z >= q[1] - pad && z <= q[3] + pad;

/** One tile's models. A model is made of parts that share corners; parts with the same number that touch are one building. */
export class Models {
  root: Int32Array; box = new Map<number, Box>(); id = new Map<number, number>(); top = new Map<number, number>(); low = new Map<number, number>();
  constructor(public p: ArrayLike<number>, public a: ArrayLike<number>, public idx: ArrayLike<number>, public cx: number, public cz: number, public k = UNIT) {
    const n = p.length / 4, par = (this.root = new Int32Array(n)); for (let i = 0; i < n; i++) par[i] = i;
    const find = (i: number) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const seen = new Map<string, number>();
    for (let i = 0; i < n; i++) { const key = `${p[i * 4]},${p[i * 4 + 1]},${p[i * 4 + 2]},${a[i * 4 + 1]},${a[i * 4 + 2]}`, o = seen.get(key); if (o === undefined) seen.set(key, i); else par[find(i)] = find(o); }
    for (let i = 0; i + 2 < idx.length; i += 3) { par[find(idx[i])] = find(idx[i + 1]); par[find(idx[i + 2])] = find(idx[i + 1]); }
    for (let i = 0; i < n; i++) {
      const r = (par[i] = find(i)), x = this.x(i), z = this.z(i), y = p[i * 4 + 1] * k, q = this.box.get(r);
      if (!q) { this.box.set(r, [x, z, x, z]); this.id.set(r, a[i * 4 + 1]); this.top.set(r, y); this.low.set(r, y); }
      else { if (x < q[0]) q[0] = x; if (z < q[1]) q[1] = z; if (x > q[2]) q[2] = x; if (z > q[3]) q[3] = z; if (y > this.top.get(r)!) this.top.set(r, y); if (y < this.low.get(r)!) this.low.set(r, y); }
    }
  }
  x(i: number) { return this.cx + this.p[i * 4] * this.k; }
  z(i: number) { return this.cz + this.p[i * 4 + 2] * this.k; }
  /** The part under a point: the highest roof over it, else the nearest wall within `reach`. */
  at(x: number, z: number, reach: number): { r: number; d: number } | null {
    let r = -1, y = -1e9, near = -1, d = reach; const { idx, p } = this, close = new Set<number>(); for (const [q, b] of this.box) if (holds(b, x, z, reach)) close.add(q);
    if (!close.size) return null;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const u = idx[t]; if (!close.has(this.root[u])) continue; const v = idx[t + 1], w = idx[t + 2];
      const ax = this.x(u), az = this.z(u), bx = this.x(v), bz = this.z(v), cx = this.x(w), cz = this.z(w), s = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(s) > 0.02) { const m = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / s, n = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / s; if (m >= -1e-6 && n >= -1e-6 && m + n <= 1 + 1e-6) { const h = p[u * 4 + 1]; if (h > y) { y = h; r = this.root[u]; } continue; } }
      if (r < 0) { const g = Math.min(gap(x, z, ax, az, bx, bz), gap(x, z, bx, bz, cx, cz)); if (g < d) { d = g; near = this.root[u]; } }
    }
    return r >= 0 ? { r, d: 0 } : near >= 0 ? { r: near, d } : null;
  }
  /** Every part of the building a part belongs to. */
  family(r: number): Set<number> {
    const id = this.id.get(r), out = new Set([r]), left = [...this.box].filter(([q]) => q !== r && this.id.get(q) === id); let grew = true;
    while (grew) { grew = false; for (let i = left.length - 1; i >= 0; i--) { const [q, b] = left[i]; for (const o of out) { const c = this.box.get(o)!; if (b[0] < c[2] + 1.5 && b[2] > c[0] - 1.5 && b[1] < c[3] + 1.5 && b[3] > c[1] - 1.5) { out.add(q); left.splice(i, 1); grew = true; break; } } } }
    // a mall or a campus carries one number over several blocks: there, keep to the tower or wing that was meant
    let w = [1e9, 1e9, -1e9, -1e9]; for (const o of out) { const c = this.box.get(o)!; w = [Math.min(w[0], c[0]), Math.min(w[1], c[1]), Math.max(w[2], c[2]), Math.max(w[3], c[3])]; }
    if (out.size > 6 && Math.max(w[2] - w[0], w[3] - w[1]) > 180) { const m = this.box.get(r)!; for (const o of out) { const c = this.box.get(o)!, x = Math.min(m[2], c[2]) - Math.max(m[0], c[0]), z = Math.min(m[3], c[3]) - Math.max(m[1], c[1]); if (o !== r && !(x > 0 && z > 0 && x * z > 0.6 * (c[2] - c[0]) * (c[3] - c[1]))) out.delete(o); } }
    return out;
  }
}

export interface Shape { box: Box; base: number; top: number; name: string; /** x and z of each triangle's corners */ tris: number[][]; sites: Site[]; has: (x: number, z: number) => boolean }
const kept = new Map<string, Promise<{ m: Models; d: any } | null>>();
const tile = (en: any, tx: number, ty: number) => {
  const k = `${tx}_${ty}`; let t = kept.get(k);
  if (!t) { t = en.city.raw(tx, ty).then((d: any) => (d ? { m: new Models(d.s.p, d.s.a, d.s.i, tx * 1000 + 500, -(ty * 1000 + 500)), d } : null)).catch(() => null) as Promise<{ m: Models; d: any } | null>; kept.set(k, t); if (kept.size > 8) kept.delete(kept.keys().next().value!); }
  return t;
};
const around = async (en: any, x: number, z: number, r = 120) => {
  const l: Promise<{ m: Models; d: any } | null>[] = []; for (let tx = Math.floor((x - r) / 1000); tx <= Math.floor((x + r) / 1000); tx++) for (let ty = Math.floor((-z - r) / 1000); ty <= Math.floor((-z + r) / 1000); ty++) l.push(tile(en, tx, ty));
  return (await Promise.all(l)).filter((t) => t !== null);
};
const inTri = (q: number[], x: number, z: number) => { const s = (q[2] - q[0]) * (q[5] - q[1]) - (q[4] - q[0]) * (q[3] - q[1]); if (Math.abs(s) < 0.02) return false; const m = ((q[2] - x) * (q[5] - z) - (q[4] - x) * (q[3] - z)) / s, n = ((q[4] - x) * (q[1] - z) - (q[0] - x) * (q[5] - z)) / s; return m >= 0 && n >= 0 && m + n <= 1; };
function whole(en: any, t: { m: Models; d: any } | null, r: number, site: Site | null): Shape {
  const tris: number[][] = [], b: Box = site ? [...site.box] as Box : [1e9, 1e9, -1e9, -1e9]; let base = 1e9, top = -1e9, name = '';
  if (t) {
    const { m, d } = t, fam = m.family(r); for (const q of fam) { const c = m.box.get(q)!; b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[2]); b[3] = Math.max(b[3], c[3]); base = Math.min(base, m.low.get(q)!); top = Math.max(top, m.top.get(q)!); }
    for (let i = 0; i + 2 < m.idx.length; i += 3) { const u = m.idx[i], v = m.idx[i + 1], w = m.idx[i + 2]; if (fam.has(m.root[u])) tris.push([m.x(u), m.z(u), m.x(v), m.z(v), m.x(w), m.z(w)]); }
    // the name is kept with the box round the building
    const I = d.s.info, names = d.head.names ?? []; let best = 6; for (let k = 0; I && k < I.length; k += 7) { const e = Math.max(Math.abs(m.cx + I[k] / 4 - b[0]), Math.abs(m.cz - I[k + 3] / 4 - b[1]), Math.abs(m.cx + I[k + 2] / 4 - b[2]), Math.abs(m.cz - I[k + 1] / 4 - b[3])); if (e < best && names[I[k + 6]]) { best = e; name = names[I[k + 6]]; } }
  }
  const under = (x: number, z: number) => tris.some((q) => inTri(q, x, z));
  // towers drawn again from open map data that rise from this building
  const sites = SITES.filter((s) => s === site || (!s.a && s.box[0] < b[2] && s.box[2] > b[0] && s.box[1] < b[3] && s.box[3] > b[1] && under((s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2)));
  for (const s of sites) { b[0] = Math.min(b[0], s.box[0]); b[1] = Math.min(b[1], s.box[1]); b[2] = Math.max(b[2], s.box[2]); b[3] = Math.max(b[3], s.box[3]); const g = en.city.height((s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2); base = Math.min(base, g); top = Math.max(top, g + s.h); }
  return { box: b, base: Math.max(base, en.city.height((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) - 3), top, name, tris, sites, has: (x, z) => holds(b, x, z) && (sites.some((s) => s.parts.some((q) => within(q.ring, x, z))) || under(x, z)) };
}
/** The building that stands at a point, or the nearest within `reach` metres (an address often marks the door). */
export async function standing(en: any, x: number, z: number, reach = 35, tall = 0): Promise<Shape | null> {
  const l = await around(en, x, z), site = SITES.filter((s) => holds(s.box, x, z) && s.parts.some((q) => within(q.ring, x, z))).sort((a, b) => b.h - a.h)[0] ?? null;
  let best: { t: (typeof l)[number]; r: number; d: number } | null = null; for (const t of l) { const h = t.m.at(x, z, site ? 1 : reach); if (h && (!best || h.d < best.d)) best = { t, ...h }; }
  const away = (b: ArrayLike<number>) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));
  if (site?.a) return whole(en, null, 0, site);
  const s = best || site ? whole(en, best && (!site || best.d === 0) ? best.t : null, best?.r ?? 0, site) : null, size = (q: Shape) => (q.box[2] - q.box[0]) * (q.box[3] - q.box[1]);
  // a kiosk at the door, or something lower than its tenants' floors, is not it: take the one beside it that fits
  if (s && size(s) > 250 && s.top - s.base > tall * 0.75) return s;
  const fits = (h: number) => h > Math.max(12, tall * 0.75), near = SITES.filter((q) => fits(q.h) && away(q.box) < reach).sort((a, b) => away(a.box) - away(b.box))[0]; let part: { t: (typeof l)[number]; r: number; d: number } | null = null;
  for (const t of l) for (const [r, b] of t.m.box) { const d = away(b); if (d < reach && (!part || d < part.d) && (b[2] - b[0]) * (b[3] - b[1]) > 400 && fits(t.m.top.get(r)! - t.m.low.get(r)!)) part = { t, r, d }; }
  if (near && (!part || away(near.box) <= part.d + 3)) { const cx = (near.box[0] + near.box[2]) / 2, cz = (near.box[1] + near.box[3]) / 2; for (const t of l) { const h = t.m.at(cx, cz, 1); if (h) return whole(en, t, h.r, near); } return whole(en, null, 0, near); }
  return part ? whole(en, part.t, part.r, null) : s;
}
/** The building a ray from the eye meets first. */
export async function struck(en: any, ray: THREE.Ray, x: number, z: number): Promise<Shape | null> {
  const l = await around(en, x, z, 260), o = ray.origin, d = ray.direction, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), hit = new THREE.Vector3(), box = new THREE.Box3(); let far = Infinity, best: { t: (typeof l)[number]; r: number } | null = null, site: Site | null = null;
  for (const t of l) {
    const { m } = t, may = new Set<number>(); for (const [r, b] of m.box) { box.min.set(b[0], m.low.get(r)! - 1, b[1]); box.max.set(b[2], m.top.get(r)! + 1, b[3]); if (ray.intersectsBox(box)) may.add(r); }
    for (let i = 0; i + 2 < m.idx.length; i += 3) { const u = m.idx[i]; if (!may.has(m.root[u])) continue; const v = m.idx[i + 1], w = m.idx[i + 2], y = (q: number) => m.p[q * 4 + 1] * m.k; if (ray.intersectTriangle(A.set(m.x(u), y(u), m.z(u)), B.set(m.x(v), y(v), m.z(v)), C.set(m.x(w), y(w), m.z(w)), false, hit)) { const e = hit.distanceTo(o); if (e < far) { far = e; best = { t, r: m.root[u] }; } } }
  }
  for (const s of SITES) {
    const g = en.city.height((s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2); box.min.set(s.box[0], g, s.box[1]); box.max.set(s.box[2], g + s.h, s.box[3]); if (!ray.intersectBox(box, hit)) continue;
    for (let e = hit.distanceTo(o), end = e + 400; e < end && e < far; e += 0.7) { const px = o.x + d.x * e, pz = o.z + d.z * e, py = o.y + d.y * e - g; if (py < -1) break; if (s.parts.some((q) => py <= q.h && py >= q.min && within(q.ring, px, pz))) { far = e; site = s; break; } }
  }
  if (site?.a) return whole(en, null, 0, site);
  if (site) { const sx = (site.box[0] + site.box[2]) / 2, sz = (site.box[1] + site.box[3]) / 2; for (const t of l) { const h = t.m.at(sx, sz, 1); if (h) return whole(en, t, h.r, site); } return whole(en, null, 0, site); }
  return best && whole(en, best.t, best.r, null);
}
/** Lay the tint over one building. */
export function tint(s: Shape) {
  const [x0, z0, x1, z1] = [s.box[0] - 1.5, s.box[1] - 1.5, s.box[2] + 1.5, s.box[3] + 1.5], c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true })!, X = (x: number) => ((x - x0) / (x1 - x0)) * N, Z = (z: number) => ((z - z0) / (z1 - z0)) * N;
  g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 1;
  for (const q of s.tris) { g.beginPath(); g.moveTo(X(q[0]), Z(q[1])); g.lineTo(X(q[2]), Z(q[3])); g.lineTo(X(q[4]), Z(q[5])); g.closePath(); g.fill(); g.stroke(); }
  for (const t of s.sites) for (const { ring } of t.parts) { g.beginPath(); for (let i = 0; i < ring.length; i += 2) g.lineTo(X(ring[i]), Z(ring[i + 1])); g.closePath(); g.fill(); g.stroke(); }
  const d = g.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N); for (let i = 0; i < out.length; i++) out[i] = d[i * 4];
  const t = new THREE.DataTexture(out as any, N, N, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; USE.uSelM.value?.dispose(); USE.uSelM.value = t;
  USE.uSel.value.set(x0, z0, x1, z1); USE.uSelH.value = 1e5;
}
