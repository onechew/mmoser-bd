/** The Balfour Building at Spadina and Adelaide, with the lanes and low buildings beside it, modelled from its outline (Overture Maps)
    and from how it looks from the street: twelve floors of buff brick on a stone base with arches, the main door on Spadina, a tower on the roof. */
import * as THREE from 'three';
import { depthMaterial } from './engine/buildings.ts';
import type { Look } from './engine/looks.ts';
import { TARGETS } from './use.ts';
import { toX, toZ } from '../../shared/geo.ts';

type P = [number, number];
// outlines are metres from 43.65 N, 79.38 W; the map counts from the city's centre
const OX = toX(-79.38), OZ = toZ(43.65), at = (p: P[]): P[] => p.map(([x, z]) => [x + OX, z + OZ]);
const NW: P = [-1246.5, 316.2], SW: P = [-1238.1, 345.8], SE: P = [-1208.1, 337.3], NE: P = [-1216.5, 307.7];
const MAIN = at([NW, SW, SE, NE]);
const SHOP = at([[-1247.7, 311.9], [-1246.5, 316.2], [-1226.1, 310.4], [-1227.3, 306.2]]);
const ROW = at([[-1250.8, 301.0], [-1247.7, 311.9], [-1218.1, 303.6], [-1221.2, 292.6]]);
const EAST = at([[-1206.8, 330.8], [-1205.3, 330.3], [-1204.0, 335.1], [-1188.9, 330.8], [-1200.8, 290.0], [-1217.0, 294.8]]);
/** City models these take the place of, and how much taller (metres) the new one stands. */
const OLD: [P[], number][] = [[MAIN, 0], [SHOP, 0], [ROW, -2], [EAST, 9]];

/** Metres from a point to an outline; zero inside it. */
function away(p: P[], x: number, z: number) {
  let inside = false, d = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[i], [bx, bz] = p[j], ux = bx - ax, uz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)));
    d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t));
    if (az > z !== bz > z && x < (ux * (z - az)) / uz + ax) inside = !inside;
  }
  return inside ? 0 : d;
}
/** Take the city's plain blocks out of a tile before it is drawn. `k` turns its numbers into metres. */
export function clearOld(pos: ArrayLike<number>, idx: Uint16Array | Uint32Array, cx: number, cz: number, half: number, k: number, info?: Int16Array) {
  if (Math.abs(MAIN[0][0] - cx) > half + 100 || Math.abs(MAIN[0][1] - cz) > half + 100) return;
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const x = cx + pos[idx[t] * 4] * k, z = cz + pos[idx[t] * 4 + 2] * k; if (Math.abs(x - MAIN[0][0]) > 80 || Math.abs(z - MAIN[0][1]) > 80) continue;
    for (const [p] of OLD) if ([0, 1, 2].every((j) => away(p, cx + pos[idx[t + j] * 4] * k, cz + pos[idx[t + j] * 4 + 2] * k) < 1.2)) { idx[t + 1] = idx[t + 2] = idx[t]; break; }
  }
  if (info) for (let i = 0; i < info.length; i += 7) {
    const x0 = cx + info[i] / 4, x1 = cx + info[i + 2] / 4, z0 = cz - info[i + 1] / 4, z1 = cz - info[i + 3] / 4;
    for (const [p, up] of OLD) { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); if (Math.abs(x0 - Math.min(...xs)) < 1.5 && Math.abs(x1 - Math.max(...xs)) < 1.5 && Math.abs(Math.min(z0, z1) - Math.min(...zs)) < 1.5 && Math.abs(Math.max(z0, z1) - Math.max(...zs)) < 1.5) info[i + 5] += up * 4; }
  }
}

// colours, as looks in the city palette (the last rows, which the city itself does not use)
const M = { brick: 240, stone: 241, green: 242, glass: 243, bright: 244, dark: 245, tan: 246, red: 247, rose: 248, brass: 249, leaf: 250 } as const;
type Mat = keyof typeof M;
const flat = (id: number, wall: number[], roof = wall): Look => ({ id, wall, roof, spandrel: wall, grid: [3.05, 2, 0, 0], finish: 'matte' });
export const BALFOUR_LOOKS: Look[] = [
  flat(M.brick, [0.5, 0.35, 0.23], [0.47, 0.45, 0.42]), flat(M.stone, [0.74, 0.67, 0.56]), flat(M.green, [0.07, 0.2, 0.16]),
  { id: M.glass, wall: [0.24, 0.33, 0.35], roof: [0.2, 0.25, 0.27], spandrel: [0.12, 0.2, 0.18], grid: [3.05, 0.9, 0.93, 0.96], finish: 'glass' },
  flat(M.bright, [0.95, 0.86, 0.66]), flat(M.dark, [0.09, 0.09, 0.1], [0.3, 0.29, 0.28]), flat(M.tan, [0.66, 0.55, 0.38], [0.52, 0.5, 0.47]),
  flat(M.red, [0.44, 0.2, 0.14], [0.46, 0.44, 0.42]), flat(M.rose, [0.7, 0.54, 0.42]), flat(M.brass, [0.75, 0.58, 0.24]), flat(M.leaf, [0.16, 0.26, 0.11]),
];

const S = 2047.9375;   // the city shader reads positions in these units
export function addBalfour(en: any) {
  const pos: number[] = [], attr: number[] = [], bu: number[] = [];
  let ground = 0, H = 48, own = 0;
  const put = (mat: Mat, x: number, up: number, z: number) => { pos.push(x / S, (ground + up) / S, z / S, up / 4095.875); attr.push((mat === 'glass' ? 6 : 3) / 255, 0.55, H / 255, M[mat] / 255); bu.push(mat === 'glass' || mat === 'green' || mat === 'brass' || mat === 'bright' ? 0 : own); };
  /** One side of a building seen from outside: u runs along it, v is height, d is how far it stands out. */
  const side = (a: P, b: P, cx: number, cz: number) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; let nx = uz, nz = -ux;
    if ((a[0] - cx) * nx + (a[1] - cz) * nz < 0) { nx = -nx; nz = -nz; }
    const v3 = (m: Mat, u: number, v: number, d: number) => put(m, a[0] + ux * u + nx * d, v, a[1] + uz * u + nz * d);
    const quad = (m: Mat, q: [number, number, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) v3(m, ...q[i]); };
    const rect = (m: Mat, u0: number, u1: number, v0: number, v1: number, d = 0) => quad(m, [[u0, v0, d], [u1, v0, d], [u1, v1, d], [u0, v1, d]]);
    const box = (m: Mat, u0: number, u1: number, v0: number, v1: number, d0: number, d1: number) => {
      rect(m, u0, u1, v0, v1, d1); rect(m, u0, u1, v0, v1, d0);
      for (const u of [u0, u1]) quad(m, [[u, v0, d0], [u, v0, d1], [u, v1, d1], [u, v1, d0]]);
      for (const v of [v0, v1]) quad(m, [[u0, v, d0], [u1, v, d0], [u1, v, d1], [u0, v, d1]]);
    };
    /** A wall with openings; each opening goes `deep` metres in. */
    const wall = (m: Mat, u0: number, u1: number, v0: number, v1: number, holes: [number, number][][], deep: number, d = 0) => {
      const V = (l: [number, number][]) => l.map(([u, v]) => new THREE.Vector2(u, v)), out = V([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]), cut = holes.map(V), all = [out, ...cut].flat();
      for (const f of THREE.ShapeUtils.triangulateShape(out, cut)) for (const i of f) v3(m, all[i].x, all[i].y, d);
      for (const h of holes) h.forEach(([u, v], i) => { const [p, q] = h[(i + 1) % h.length]; quad(m, [[u, v, d], [p, q, d], [p, q, d - deep], [u, v, d - deep]]); });
    };
    const shape = (m: Mat, l: [number, number][], d: number) => { const p = l.map(([u, v]) => new THREE.Vector2(u, v)); for (const f of THREE.ShapeUtils.triangulateShape(p, [])) for (const i of f) v3(m, p[i].x, p[i].y, d); };
    return { L, rect, box, wall, shape };
  };
  const hole = (u: number, v: number, w: number, h: number): [number, number][] => [[u - w / 2, v], [u + w / 2, v], [u + w / 2, v + h], [u - w / 2, v + h]];
  const arch = (u: number, v: number, w: number, spring: number, rise: number): [number, number][] => { const r: [number, number][] = [[u - w / 2, v], [u + w / 2, v]]; for (let i = 0; i <= 10; i++) { const t = 1 - i / 5; r.push([u + (t * w) / 2, spring + rise * Math.sqrt(Math.max(0, 1 - t * t * 0.96)) - rise * 0.2]); } return r; };
  const top = (m: Mat, p: P[], up: number) => { const q = p.map(([x, z]) => new THREE.Vector2(x, z)); for (const f of THREE.ShapeUtils.triangulateShape(q, [])) for (const i of f) put(m, q[i].x, up, q[i].y); };
  const mid = (p: P[]): P => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  const c = mid(MAIN), slot = TARGETS.find(([x0, z0, x1, z1]) => c[0] > x0 && c[0] < x1 && c[1] > z0 && c[1] < z1);

  // ---- the Balfour Building
  ground = en.city.height((MAIN[0][0] + MAIN[1][0]) / 2, (MAIN[0][1] + MAIN[1][1]) / 2); own = slot ? slot[4] + 1 : 0;
  const BASE = 9.7, FL = 3.05, ROOF = 41, TOP = 42, rows = Array.from({ length: 10 }, (_, i) => BASE + 0.75 + i * FL);
  const street = (a: P, b: P, door: boolean) => {
    const f = side(a, b, ...c), L = f.L, m = L / 2, wing = 7.4, arches = [3.85, m - 5.9, m, m + 5.9, L - 3.85];
    // stone base: five arches, two floors high
    f.wall('stone', 0, L, -2, BASE, arches.map((u) => arch(u, 0.05, 3.9, 7.5, 0.95)), 0.6);
    f.box('stone', 0, L, -2, 0.9, 0, 0.12); arches.forEach((u) => f.box('stone', u - 1.95, u + 1.95, -2, 0.06, -0.6, 0.14));
    f.box('stone', 0, L, BASE - 0.5, BASE, 0, 0.4);
    for (const u of arches) {
      const pane = arch(u, 0.05, 3.9, 7.5, 0.95);
      if (door && u === m) {
        f.shape('stone', pane, -0.6);
        f.box('glass', u - 1.35, u + 1.35, 6.2, 7.75, -0.6, -0.5); for (const k of [-0.68, 0, 0.68]) f.box('green', u + k - 0.05, u + k + 0.05, 6.2, 7.75, -0.6, -0.42);   // window over the door
        f.box('rose', u - 1.4, u + 1.4, 4.75, 5.75, -0.6, -0.38);                                                              // carved name panel
        f.box('green', u - 1.5, u + 1.5, 0, 4.2, -0.6, -0.45);                                                                 // door frame
        f.box('glass', u - 1.35, u + 1.35, 3.1, 4.05, -0.6, -0.4);
        for (const s of [-1, 1]) {
          f.box('glass', u + s * 0.7 - 0.52, u + s * 0.7 + 0.52, 0.35, 2.85, -0.6, -0.4); f.box('brass', u + s * 0.12 - 0.05, u + s * 0.12 + 0.05, 1.0, 1.9, -0.45, -0.3);
          f.box('dark', u + s * 2.75 - 0.22, u + s * 2.75 + 0.22, 2.6, 4.5, 0, 0.4); f.box('bright', u + s * 2.75 - 0.14, u + s * 2.75 + 0.14, 2.8, 4.2, 0.1, 0.46);   // lanterns
        }
        for (const s of [-1, 1]) f.box('rose', u + s * 1.8 - 0.14, u + s * 1.8 + 0.14, 0.3, 7.3, -0.6, -0.42);
        f.box('stone', u - 1.7, u + 1.7, -1, 0.16, -0.6, 0.7);                                                                 // step
        continue;
      }
      f.shape('glass', pane, -0.6);
      f.box('green', u - 1.95, u + 1.95, 4.6, 6.0, -0.6, -0.4); f.box('green', u - 1.95, u + 1.95, 3.5, 4.1, -0.6, -0.25);
      for (const k of [-1.88, -0.65, 0.65, 1.88]) f.box('green', u + k - 0.07, u + k + 0.07, 0, 7.6, -0.6, -0.45);
    }
    // ten floors of brick: paired windows in the corner bays, six single ones between
    const cols = [2.75, 4.85, m - 7.25, m - 4.8, m - 1.3, m + 1.3, m + 4.8, m + 7.25, L - 4.85, L - 2.75];
    const lite = cols.flatMap((u) => rows.map((v) => hole(u, v, 1.7, 1.95)));
    f.wall('brick', 0, L, BASE, TOP - 1.9, lite, 0.28);
    for (const u of cols) for (const v of rows) { f.rect('glass', u - 0.85, u + 0.85, v, v + 1.95, -0.28); f.box('stone', u - 0.95, u + 0.95, v - 0.2, v, 0, 0.12); }
    for (const [u0, u1] of [[0, 1.6], [wing - 1.5, wing], [L - wing, L - wing + 1.5], [L - 1.6, L]]) f.box('brick', u0, u1, BASE, TOP - 0.4, 0, 0.35);
    for (const u of [m - 3.05, m + 3.05]) f.box('brick', u - 0.95, u + 0.95, BASE, TOP - 1.9, 0, 0.3);
    for (const u of [m - 6.02, m, m + 6.02]) f.box('brick', u - 0.24, u + 0.24, BASE, TOP - 1.9, 0, 0.25);
    for (const u of cols.slice(2, 8)) f.box('rose', u - 0.85, u + 0.85, rows[7] + 2.05, rows[8] - 0.25, 0, 0.1);   // zigzag panels
    // carved stone parapet, higher in the middle
    f.box('rose', 0, wing, TOP - 1.9, TOP - 0.7, -0.4, 0.2); f.box('rose', L - wing, L, TOP - 1.9, TOP - 0.7, -0.4, 0.2); f.box('rose', wing, L - wing, TOP - 1.9, TOP, -0.4, 0.2);
    for (let u = wing + 0.6; u < L - wing - 0.3; u += 0.95) f.box('rose', u, u + 0.45, TOP - 1.7, TOP + 0.2, -0.3, 0.42);
    for (const u of [m - 3.05, m + 3.05]) f.box('rose', u - 0.8, u + 0.8, TOP - 2.4, TOP + 0.45, -0.4, 0.55);       // fans
    for (const u of [wing - 0.75, L - wing + 0.75]) f.box('brick', u - 0.8, u + 0.8, TOP - 1.9, TOP + 0.9, -0.9, 0.3);
    for (const u of [0.8, L - 0.8]) f.box('brick', u - 0.8, u + 0.8, TOP - 1.9, TOP - 0.3, -0.5, 0.35);
  };
  street(MAIN[0], MAIN[1], true); street(MAIN[1], MAIN[2], false);
  for (const [a, b] of [[MAIN[2], MAIN[3]], [MAIN[3], MAIN[0]]]) {   // plain brick sides on the lane
    const f = side(a, b, ...c), n = 7, cols = Array.from({ length: n }, (_, i) => (f.L * (i + 0.5)) / n), low = [...(a === MAIN[2] ? [3.6, 6.8] : []), ...rows];
    f.wall('brick', 0, f.L, -2, TOP - 0.6, cols.flatMap((u) => low.map((v) => hole(u, v, 2.5, 1.95))), 0.25);
    for (const u of cols) for (const v of low) f.rect('glass', u - 1.25, u + 1.25, v, v + 1.95, -0.25);
    f.box('stone', 0, f.L, TOP - 0.6, TOP - 0.4, -0.4, 0.1);
  }
  top('brick', MAIN, ROOF);
  const on = (s: number, t: number): P => [MAIN[0][0] + (MAIN[3][0] - MAIN[0][0]) * s + (MAIN[1][0] - MAIN[0][0]) * t, MAIN[0][1] + (MAIN[3][1] - MAIN[0][1]) * s + (MAIN[1][1] - MAIN[0][1]) * t];
  const block = (m: Mat, s: number, t: number, w: number, l: number, v0: number, v1: number) => { const ds = w / 62, dt = l / 62, f = side(on(s - ds, t - dt), on(s + ds, t - dt), ...on(s, t)); f.box(m, 0, f.L, v0, v1, 0, -l); };
  block('tan', 0.38, 0.24, 9, 4.5, ROOF, ROOF + 3); block('tan', 0.55, 0.76, 5, 4, ROOF, ROOF + 3); block('tan', 0.85, 0.84, 4, 4, ROOF, ROOF + 3);
  for (const s of [0.36, 0.45, 0.66, 0.74]) block('leaf', s, 0.9, 3, 1.3, ROOF, ROOF + 1.2);   // roof garden
  { // the tower over the Spadina side
    const T = [on(0.04, 0.4), on(0.04, 0.61), on(0.25, 0.61), on(0.25, 0.4)], tc = mid(T);
    T.forEach((a, i) => {
      const f = side(a, T[(i + 1) % 4], ...tc), m = f.L / 2, cols = [m - 1.35, m - 0.5, m + 0.5, m + 1.35];
      f.wall('brick', 0, f.L, ROOF, 50.6, cols.map((u) => hole(u, 45.3, 0.55, 4)), 0.25); for (const u of cols) f.rect('glass', u - 0.28, u + 0.28, 45.3, 49.3, -0.25);
      f.box('rose', 0, f.L, 50.4, 51.6, -0.3, 0.15); for (const u of [0.7, f.L - 0.7]) f.box('brick', u - 0.7, u + 0.7, ROOF, 52, -0.4, 0.25); f.box('brick', m - 0.22, m + 0.22, ROOF, 51.8, -0.2, 0.2); f.box('stone', m - 2, m + 2, 44.8, 45.1, 0, 0.2);
    });
    top('brick', T, 51.2);
  }
  own = 0;

  // ---- the low buildings to the north, flat roofed, with the lane beyond them left open
  const low = (p: P[], h: number, m: Mat) => { const q = mid(p); H = h; ground = en.city.height(p[0][0], p[0][1]); p.forEach((a, i) => { const f = side(a, p[(i + 1) % p.length], ...q); f.box(m, 0, f.L, -2, h, -0.3, 0); }); top(m, p, h - 0.35); return side(p[0], p[1], ...q); };
  { const f = low(SHOP, 7.6, 'tan'); f.rect('glass', 0.3, f.L - 0.3, 0.2, 3.2, 0.06); f.box('dark', 0, f.L, 3.2, 4.5, 0, 0.4); f.rect('glass', 0.5, f.L - 0.5, 4.8, 6.4, 0.06); }
  {
    const p = ROW.map((q) => [...q] as P); p[0] = [p[0][0] + 0.25, p[0][1] + 0.8]; p[3] = [p[3][0] + 0.25, p[3][1] + 0.8];   // the lane is about 4 m wide
    const f = low(p, 5.6, 'red'); f.box('dark', 0, f.L, -1, 5.7, 0, 0.12); for (const [u0, u1] of [[0.6, 3.6], [5.3, f.L - 0.5]]) f.rect('glass', u0, u1, 0.6, 3, 0.18); f.rect('glass', 3.9, 4.8, 0.05, 2.8, 0.18); f.box('stone', 5.1, f.L - 0.3, 3.1, 3.7, 0.12, 0.25);
  }
  { // four floors of stone and red brick east of the lane
    const f0 = low(EAST, 17, 'red'), a = EAST[2], b = EAST[3], f = side(a, b, ...mid(EAST)); void f0;
    f.box('stone', 0, f.L, -1, 7.4, 0, 0.2); f.box('stone', 0, f.L, 13.6, 17, 0, 0.2); f.box('stone', 0, f.L, 16.2, 16.7, 0, 0.7);
    for (let i = 0; i < 5; i++) { const u = (f.L * (i + 0.6)) / 5.4; for (const [v, h] of [[0.5, 1.4], [3.4, 2.6], [8, 2.1], [11, 2.1], [14, 1.8]]) { if (i === 4 && v < 3) { f.rect('dark', u - 0.8, u + 0.8, 0.05, 3, 0.26); continue; } f.box('stone', u - 0.95, u + 0.95, v - 0.2, v, 0, 0.3); f.rect('glass', u - 0.8, u + 0.8, v, v + h, 0.26); } }
    for (const [i, j] of [[4, 5], [5, 0]]) { const s = side(EAST[i], EAST[j], ...mid(EAST)); for (let u = 2; u < s.L - 1; u += 3.6) for (const v of [3.4, 7, 10.4, 13.6]) s.rect('glass', u - 0.7, u + 0.7, v, v + 1.9, 0.05); }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('pos4', new THREE.Float32BufferAttribute(pos, 4)); geo.setAttribute('attr', new THREE.Float32BufferAttribute(attr, 4)); geo.setAttribute('bu', new THREE.Float32BufferAttribute(bu, 1)); geo.setDrawRange(0, pos.length / 4);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(c[0] / S, (en.city.height(c[0], c[1]) + 20) / S, c[1] / S), 80 / S);
  const m = new THREE.Mesh(geo, en.city.mats.bld); m.scale.setScalar(S); m.renderOrder = 7; m.userData.cast = true; m.userData.depth = depthMaterial;
  en.scene.add(m); en.casters.push(m);
}
