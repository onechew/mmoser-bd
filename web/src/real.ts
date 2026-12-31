/** What real buildings look like, from open map data (web/static/buildings.bin): facade colours for buildings the city draws in a stock style,
    and the towers it leaves out, drawn part by part from their own outlines and heights. */
import * as THREE from 'three';
import { depthMaterial } from './engine/buildings.ts';
import { unpack } from './unpack.ts';
import type { Look } from './engine/looks.ts';
import { toX, toZ } from '../../shared/geo.ts';

interface Part { h: number; min: number; look: number; ring: number[] }
export interface Site { parts: Part[]; h: number; box: [number, number, number, number]; bu: number; /** the address of an office tower taken out of a larger complex */ a?: string; /** a complex whose office towers were taken out */ rest?: boolean }
export const SITES: Site[] = [];
interface Wall { look: number; ring: number[]; box: [number, number, number, number] }
const gone: { ring: number[]; box: [number, number, number, number]; h: number }[] = [];   // plain blocks that real shapes replace
/** Office towers that share one model with a mall, a hotel, homes or a library: the complex in the file, the tower's address and its parts. Each stands as a building of its own, so the rest is not taken for offices. */
const OFFICES: [number, string, number[]][] = [[1274, '33 Dundas St W', [2]], [1274, '250 Yonge St', [5, 6, 7, 8, 9, 12]], [1274, '20 Queen St W', [20]], [1188, '2 Bloor St E', [1]], [1055, '55 Bloor St W', [1]], [1053, '1 York St', [2, 3]], [1304, '2300 Yonge St', [0]], [1304, '20 Eglinton Ave W', [1]], [1318, '5160 Yonge St', [0]]];
const cells = new Map<string, Wall[]>(), CELL = 60, FIRST = 156;   // the city's own looks end at 155
const box = (r: number[]): [number, number, number, number] => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, c, d]; };
const within = (p: number[], x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };

/** Fetch the file; the city goes on without it when it cannot be had. */
export async function loadReal(): Promise<Look[]> {
  try {
    const r = await ((window as any).early?.real ?? fetch('buildings.bin')); if (!r.ok) return [];
    const buf = await unpack(r), hl = new DataView(buf).getUint32(0, true), d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), b = new Uint8Array(buf, 4 + hl); let at = 0;
    const num = () => { let u = 0, k = 1, c; do { c = b[at++]; u += (c & 127) * k; k *= 128; } while (c > 127); return u % 2 ? -(u + 1) / 2 : u / 2; };
    // outlines are half metres from 43.651 N, 79.381 W: the first corner, then steps
    const OX = toX(-79.381), OZ = toZ(43.651), open = () => { const n = num(), o: number[] = new Array(n); let x = 0, z = 0; for (let i = 0; i < n; i += 2) { x += num(); z += num(); o[i] = x / 2 + OX; o[i + 1] = z / 2 + OZ; } return o; };
    for (let n = num(); n > 0; n--) {
      const look = FIRST + num(), ring = open(), w: Wall = { look, ring, box: box(ring) };
      for (let i = Math.floor((w.box[0] - 2) / CELL); i <= Math.floor((w.box[2] + 2) / CELL); i++) for (let j = Math.floor((w.box[1] - 2) / CELL); j <= Math.floor((w.box[3] + 2) / CELL); j++) { const k = i + '_' + j, l = cells.get(k); if (l) l.push(w); else cells.set(k, [w]); }
    }
    for (let n = num(); n > 0; n--) { const parts: Part[] = []; for (let m = num(); m > 0; m--) { const h = num() / 10, min = num() / 10, look = num(); parts.push({ h, min, look: look >= 1000 ? look - 1000 : FIRST + look, ring: open() }); } SITES.push({ parts, h: Math.max(...parts.map((q) => q.h)), box: box(parts.flatMap((q) => q.ring)), bu: 0 }); }
    for (let n = num(); n > 0; n--) { const s = num(), ring = open(); gone.push({ ring, box: box(ring), h: SITES[s].h }); }
    const as = (q: Part[]) => ({ parts: q, h: Math.max(...q.map((o) => o.h)), box: box(q.flatMap((o) => o.ring)), bu: 0 });
    for (const [k, a, own] of OFFICES) if (SITES[k] && own.every((i) => SITES[k].parts[i])) SITES.push({ ...as(own.map((i) => SITES[k].parts[i])), a });
    for (const k of new Set(OFFICES.map((o) => o[0]))) if (SITES[k]) SITES[k] = { ...as(SITES[k].parts.filter((_, i) => !OFFICES.some((o) => o[0] === k && o[2].includes(i)))), rest: true };
    return d.looks.map((l: any, i: number) => ({ id: FIRST + i, ...l }));
  } catch { return []; }
}
/** Take out the plain blocks that are drawn again from their real parts. `k` turns the tile's numbers into metres. */
export function wipe(pos: ArrayLike<number>, attr: Uint8Array, idx: Uint16Array | Uint32Array, cx: number, cz: number, half: number, k: number, info?: Int16Array) {
  const here = gone.filter((g) => g.box[2] > cx - half - 200 && g.box[0] < cx + half + 200 && g.box[3] > cz - half - 200 && g.box[1] < cz + half + 200); if (!here.length) return;
  // corners in or beside an outline, by a coarse grid so most of the tile is passed over at once
  const C = 40, grid = new Map<number, number[]>(), cell = (x: number, z: number) => (Math.floor(x / C) + 4096) * 8192 + Math.floor(z / C) + 4096;
  here.forEach((g, n) => { for (let x = Math.floor((g.box[0] - 1.5) / C); x <= Math.floor((g.box[2] + 1.5) / C); x++) for (let z = Math.floor((g.box[1] - 1.5) / C); z <= Math.floor((g.box[3] + 1.5) / C); z++) { const c = (x + 4096) * 8192 + z + 4096, l = grid.get(c); if (l) l.push(n); else grid.set(c, [n]); } });
  const T: number[] = [], N: number[] = [];   // triangles wholly inside a box, and whose box
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t] * 4, ax = cx + pos[a] * k, az = cz + pos[a + 2] * k, l = grid.get(cell(ax, az)); if (!l) continue;
    const b = idx[t + 1] * 4, c = idx[t + 2] * 4, bx = cx + pos[b] * k, bz = cz + pos[b + 2] * k, ex = cx + pos[c] * k, ez = cz + pos[c + 2] * k;
    for (const n of l) { const g = here[n].box; if (Math.min(ax, bx, ex) > g[0] - 1.5 && Math.max(ax, bx, ex) < g[2] + 1.5 && Math.min(az, bz, ez) > g[1] - 1.5 && Math.max(az, bz, ez) < g[3] + 1.5) { T.push(t); N.push(n); } }
  }
  const own = here.map(() => new Set<number>()), key = (i: number) => attr[i] | (attr[i + 1] << 8) | (attr[i + 2] << 16);
  // the roofs inside an outline name the model that stands there
  T.forEach((t, i) => { const a = idx[t] * 4, b = idx[t + 1] * 4, c = idx[t + 2] * 4; if (Math.abs(pos[a + 1] - pos[b + 1]) < 8 && Math.abs(pos[a + 1] - pos[c + 1]) < 8 && !own[N[i]].has(key(a)) && within(here[N[i]].ring, cx + ((pos[a] + pos[b] + pos[c]) / 3) * k, cz + ((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3) * k)) own[N[i]].add(key(a)); });
  T.forEach((t, i) => { if (own[N[i]].has(key(idx[t] * 4))) idx[t + 1] = idx[t + 2] = idx[t]; });
  if (info) for (let i = 0; i < info.length; i += 7) {
    const x0 = cx + info[i] / 4, x1 = cx + info[i + 2] / 4, za = cz - info[i + 1] / 4, zb = cz - info[i + 3] / 4, z0 = Math.min(za, zb), z1 = Math.max(za, zb);
    for (const g of here) if (Math.abs(x0 - g.box[0]) < 2 && Math.abs(x1 - g.box[2]) < 2 && Math.abs(z0 - g.box[1]) < 2 && Math.abs(z1 - g.box[3]) < 2) info[i + 5] = Math.min(32000, info[i + 4] + g.h * 4);
  }
}
/** Give the stock buildings of a tile their real colours. `k` turns its numbers into metres. */
export function dress(pos: ArrayLike<number>, attr: Uint8Array, idx: ArrayLike<number>, cx: number, cz: number, k: number) {
  if (!cells.size) return;
  const claim = new Map<number, Wall[]>(), at = (x: number, z: number) => cells.get(Math.floor(x / CELL) + '_' + Math.floor(z / CELL)), key = (i: number) => attr[i] | (attr[i + 1] << 8) | (attr[i + 2] << 16);
  const meet = (p: Wall, q: Wall) => p.box[0] < q.box[2] + 2 && p.box[2] > q.box[0] - 2 && p.box[1] < q.box[3] + 2 && p.box[3] > q.box[1] - 2;
  // roofs say which model stands on which outline: one outline to a model, so it never mixes two colours
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t] * 4, b = idx[t + 1] * 4, c = idx[t + 2] * 4; if (attr[a + 3] || Math.abs(pos[a + 1] - pos[b + 1]) > 8 || Math.abs(pos[a + 1] - pos[c + 1]) > 8) continue;
    const x = cx + ((pos[a] + pos[b] + pos[c]) / 3) * k, z = cz + ((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3) * k, l = at(x, z); if (!l) continue;
    for (const w of l) if (x > w.box[0] && x < w.box[2] && z > w.box[1] && z < w.box[3] && within(w.ring, x, z)) { const q = key(a), o = claim.get(q); if (!o) claim.set(q, [w]); else if (!o.some((v) => v === w || meet(v, w))) o.push(w); break; }
  }
  if (!claim.size) return;
  for (let i = 0; i < pos.length; i += 4) {
    if (attr[i + 3]) continue; const o = claim.get(key(i)); if (!o) continue; const x = cx + pos[i] * k, z = cz + pos[i + 2] * k;
    const w = o.find((q) => x > q.box[0] - 3 && x < q.box[2] + 3 && z > q.box[1] - 3 && z < q.box[3] + 3); if (w) attr[i + 3] = w.look;
  }
  // a model is one colour or none: carry the colour across shared corners until no face is left half painted
  const spot = (i: number) => key(i) * 4096 + ((pos[i] * 31 + pos[i + 2] * 17) & 4095);
  for (let round = 0; round < 12; round++) {
    let more = false;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const a = idx[t] * 4, b = idx[t + 1] * 4, c = idx[t + 2] * 4, A = attr[a + 3], B = attr[b + 3], C = attr[c + 3]; if (A === B && B === C) continue;
      const v = Math.max(A, B, C); if (v < FIRST) continue; attr[a + 3] = attr[b + 3] = attr[c + 3] = v; more = true;
    }
    if (round < 4) {
      const seen = new Map<number, number>(); for (let i = 0; i < pos.length; i += 4) if (attr[i + 3] >= FIRST && attr[i + 3] < 232) seen.set(spot(i), attr[i + 3]);
      for (let i = 0; i < pos.length; i += 4) if (!attr[i + 3] && claim.has(key(i))) { const v = seen.get(spot(i)); if (v) { attr[i + 3] = v; more = true; } }
    }
    if (!more) break;
  }
}
/** The missing tower at a point, shaped like a result of city.pick. */
export function siteAt(en: any, x: number, z: number, reach = 2) {
  const s = SITES.filter((q) => x > q.box[0] - reach && x < q.box[2] + reach && z > q.box[1] - reach && z < q.box[3] + reach).sort((a, b) => b.h - a.h)[0]; if (!s) return null;
  const cx = (s.box[0] + s.box[2]) / 2, cz = (s.box[1] + s.box[3]) / 2, base = en.city.height(cx, cz); return { x: cx, z: cz, base, top: base + s.h, box: s.box, site: s };
}
const S = 2047.9375;   // the city shader reads positions in these units
/** Draw the missing towers with the city's own material, one mesh per square of the city. */
export function addSites(en: any) {
  const mat = en.city.mats.bld as THREE.ShaderMaterial, groups = new Map<string, Site[]>(); mat.side = THREE.DoubleSide;
  for (const s of SITES) { const k = Math.floor(s.box[0] / 2000) + '_' + Math.floor(s.box[1] / 2000); groups.set(k, [...(groups.get(k) ?? []), s]); }
  let n = 0;
  for (const list of groups.values()) {
    const pos: number[] = [], attr: number[] = [], bu: number[] = [];
    for (const s of list) {
      n++; const g = en.city.height((s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2), H = Math.min(255, s.h <= 200 ? s.h : 200 + (s.h - 200) / 4) / 255;
      for (const { h, min, look, ring: p } of s.parts) {
        const put = (x: number, z: number, up: number) => { pos.push(x / S, (g + up) / S, z / S, up / 4095.875); attr.push(5 / 255, ((n * 53) % 256) / 255, H, look / 255); bu.push(s.bu); };
        const pts: THREE.Vector2[] = [], q = box(p), mx = (q[0] + q[2]) / 2, mz = (q[1] + q[3]) / 2; for (let i = 0; i < p.length; i += 2) { const d = Math.hypot(p[i] - mx, p[i + 1] - mz) || 1, o = 1 + 0.35 / d; pts.push(new THREE.Vector2(mx + (p[i] - mx) * o, mz + (p[i + 1] - mz) * o)); }   // a hand's breadth outside the podium it stands on
        const lo = min > 0 ? min : -2;
        pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; put(a.x, a.y, lo); put(b.x, b.y, lo); put(b.x, b.y, h); put(a.x, a.y, lo); put(b.x, b.y, h); put(a.x, a.y, h); });
        for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) for (const up of min > 0 ? [h, lo] : [h]) for (const i of f) put(pts[i].x, pts[i].y, up);
      }
    }
    const geo = new THREE.BufferGeometry(), x = (list[0].box[0] + list[0].box[2]) / 2, z = (list[0].box[1] + list[0].box[3]) / 2;
    geo.setAttribute('pos4', new THREE.Float32BufferAttribute(pos, 4)); geo.setAttribute('attr', new THREE.Float32BufferAttribute(attr, 4)); geo.setAttribute('bu', new THREE.Float32BufferAttribute(bu, 1)); geo.setDrawRange(0, pos.length / 4);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x / S, 150 / S, z / S), 3200 / S);
    const m = new THREE.Mesh(geo, mat); m.scale.setScalar(S); m.renderOrder = 7; m.userData.cast = true; m.userData.depth = depthMaterial; en.scene.add(m); en.casters.push(m);
  }
}
