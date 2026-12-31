import * as THREE from 'three';
import { depthMaterial } from './engine/buildings.ts';
import { SITES } from './real.ts';
import { toX, toZ } from '../../shared/geo.ts';

/** Towers that the city tiles do not have: 480 University Ave and Humber Bay Shores.
    Outlines and heights from OpenStreetMap (ODbL), outlines simplified. Each row: height in metres, then x,z pairs in map metres. */
const TALL: number[][] = [
  [170, -748,-583, -711,-583, -711,-538, -748,-538],   // 480 University Ave, 55 floors; must stay first
  [228, -8070,2928, -8081,2956, -8072,2960, -8060,2932],
  [220, -8072,2960, -8062,2964, -8051,2936, -8060,2932],
  [215, -8062,2964, -8053,2967, -8042,2941, -8051,2936],
  [181, -7987,2941, -7990,2950, -7961,2962, -7957,2953],
  [173, -7990,2950, -7994,2959, -7966,2971, -7961,2962],
  [168, -7994,2959, -7998,2968, -7970,2979, -7966,2971],
  [37, -8046,2956, -8082,2957, -8083,2961, -8042,2977, -8035,2961],
  [138, -8033,2877, -8037,2886, -8039,2889, -8001,2904, -7996,2892],
  [130, -8011,2902, -8042,2889, -8036,2874, -8026,2878, -8021,2880, -7992,2892, -7998,2907, -8006,2904],
  [177, -8010,2794, -7980,2804, -7991,2834, -8021,2823, -8015,2808],
  [162, -7981,2707, -7994,2735, -7976,2743, -7966,2747, -7953,2719, -7969,2712],
  [131, -7889,2801, -7883,2793, -7912,2782, -7915,2780, -7926,2797, -7922,2800, -7910,2804, -7896,2807, -7890,2805],
  [121, -7931,2580, -7934,2568, -7974,2559, -7972,2580, -7947,2586, -7933,2589],
  [81, -7856,2634, -7844,2643, -7849,2657, -7862,2661, -7874,2658, -7879,2649, -7871,2637, -7864,2634],
  [129, -8315,3149, -8296,3143, -8291,3142, -8286,3149, -8286,3155, -8290,3165, -8297,3171, -8308,3175, -8310,3167],
  [143, -8232,3017, -8226,3028, -8211,3039, -8199,3010, -8210,3004, -8222,2998, -8230,3012],
  [121, -8255,3052, -8273,3043, -8288,3063, -8262,3076],
  [74, -7916,2508, -7940,2494, -7949,2486, -7956,2509, -7918,2520],
  [57, -7856,2284, -7842,2286, -7848,2311, -7870,2301, -7858,2282],
  [56, -7831,2243, -7815,2247, -7794,2232, -7818,2225],
  [54, -7833,2345, -7789,2346, -7793,2363, -7824,2359, -7832,2353, -7825,2334, -7805,2338],
  [51, -7900,2336, -7881,2345, -7860,2347, -7855,2332, -7885,2319],
  [50, -7949,2819, -7956,2835, -7909,2853, -7902,2837],
  [56, -7916,2674, -7869,2705, -7871,2711, -7897,2706, -7922,2689],
  [53, -7875,2748, -7915,2731, -7926,2748, -7878,2767],
  [50, -8303,3314, -8321,3321, -8313,3341, -8283,3333, -8291,3313],
  [50, -7938,2445, -7941,2460, -7905,2467, -7902,2452],
  [47, -7842,2463, -7849,2461, -7854,2484, -7842,2486, -7826,2464],
  [40, -8235,3338, -8255,3345, -8246,3371, -8221,3365],
  [37, -8276,3442, -8303,3452, -8292,3469, -8265,3464],
  [37, -7688,2196, -7716,2208, -7728,2227, -7707,2284, -7693,2267, -7702,2232, -7662,2227, -7637,2215],
];

// the rows above are metres from 43.65 N, 79.38 W; the map counts from the city's centre
{ const ox = toX(-79.38), oz = toZ(43.65); for (const r of TALL) for (let i = 1; i < r.length; i++) r[i] += i % 2 ? ox : oz; }
const S = 2047.9375;   // the city shader reads positions in these units
const boxes = TALL.map(([h, ...p]) => {
  const xs = p.filter((_, i) => !(i % 2)), zs = p.filter((_, i) => i % 2);
  return { h, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
});

/** The tallest of these towers within `reach` metres of a point, shaped like a result of city.pick. */
export function tallNear(en: any, x: number, z: number, reach = 45) {
  let best: (typeof boxes)[number] | null = null;
  for (const b of boxes) if (Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) <= reach && (!best || b.h > best.h)) best = b;
  if (!best) return null;
  const cx = (best.x0 + best.x1) / 2, cz = (best.z0 + best.z1) / 2, base = en.city.height(cx, cz);
  return { x: cx, z: cz, base, top: base + best.h, box: [best.x0, best.z0, best.x1, best.z1] };
}

/** A tower and whether the city's own tiles already draw it: some map versions carry the real shape, and then ours steps aside. */
interface Tower { h: number; p: number[]; bu: number; box: [number, number, number, number]; city: boolean; near: boolean; base: number; mesh?: THREE.Mesh }
const towers: Tower[] = [];
export { towers as TOWERS };
const span = (p: number[]): [number, number, number, number] => { const xs = p.filter((_, i) => !(i % 2)), zs = p.filter((_, i) => i % 2); return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; };
const within = (p: number[], x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
/** Called for every building tile before it is drawn. `k` turns its numbers into metres. */
export function seeTile(pos: ArrayLike<number>, cx: number, cz: number, half: number, k: number, ground: (x: number, z: number) => number) {
  const here = towers.filter((t) => { const x = (t.box[0] + t.box[2]) / 2, z = (t.box[1] + t.box[3]) / 2; return Math.abs(x - cx) <= half + 60 && Math.abs(z - cz) <= half + 60; });
  if (!here.length) return;
  for (const t of here) if (t.base < 0) t.base = ground((t.box[0] + t.box[2]) / 2, (t.box[1] + t.box[3]) / 2);
  for (let i = 0; i < pos.length; i += 4) {
    const y = pos[i + 1] * k; if (y < 25) continue; const x = cx + pos[i] * k, z = cz + pos[i + 2] * k;
    for (const t of here) if (!t.city && y - t.base >= t.h * 0.7 && x > t.box[0] - 3 && x < t.box[2] + 3 && z > t.box[1] - 3 && z < t.box[3] + 3) {
      const mx = (t.box[0] + t.box[2]) / 2, mz = (t.box[1] + t.box[3]) / 2, d = Math.hypot(mx - x, mz - z) || 1; // corners sit on the outline, so test a point 3 m further in
      if (within(t.p, x + ((mx - x) / d) * Math.min(3, d), z + ((mz - z) / d) * Math.min(3, d))) t.city = true;
    }
  }
  for (const t of here) { if (Math.abs((t.box[0] + t.box[2]) / 2 - cx) <= half && Math.abs((t.box[1] + t.box[3]) / 2 - cz) <= half) t.near = true; if (t.mesh) t.mesh.visible = t.near && !t.city; }
}
/** Name the towers before the first tile arrives. */
export function planTall(firstColour: number, more: { h: number; p: number[]; bu: number }[] = []) {
  for (const m of more) { const [x0, z0, x1, z1] = span(m.p); boxes.push({ h: m.h, x0, x1, z0, z1 }); }
  for (const [n, { h, p, bu }] of [...TALL.map(([h, ...p], n) => ({ h, p, bu: n ? 0 : firstColour + 1 })), ...more].entries()) { const b = span(p), x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2; void n; towers.push({ h, p, bu, box: b, city: SITES.some((q) => q.h > h * 0.7 && x > q.box[0] && x < q.box[2] && z > q.box[1] && z < q.box[3]), near: false, base: -1 }); }
}
/** Put the towers in the scene, drawn with the city's own building material so they light up like the rest. */
export function addTall(en: any) {
  const mat = en.city.mats.bld as THREE.ShaderMaterial; mat.side = THREE.DoubleSide;
  towers.forEach((t, n) => {
    const { h, p, bu: own } = t, pos: number[] = [], attr: number[] = [], bu: number[] = [], ring: THREE.Vector2[] = [];
    for (let i = 0; i < p.length; i += 2) ring.push(new THREE.Vector2(p[i], p[i + 1]));
    const g = en.city.height(ring[0].x, ring[0].y), style = h > 100 ? 5 : 9;   // glass for the towers, modern for the rest
    const put = (v: THREE.Vector2, up: number) => { pos.push(v.x / S, (g + up) / S, v.y / S, up / 4095.875); attr.push(style / 255, ((n * 53) % 256) / 255, Math.min(255, h <= 200 ? h : 200 + (h - 200) / 4) / 255, 0); bu.push(own); };
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; put(a, -2); put(b, -2); put(b, h); put(a, -2); put(b, h); put(a, h); });
    for (const f of THREE.ShapeUtils.triangulateShape(ring, [])) for (const i of f) put(ring[i], h);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('pos4', new THREE.Float32BufferAttribute(pos, 4)); geo.setAttribute('attr', new THREE.Float32BufferAttribute(attr, 4)); geo.setAttribute('bu', new THREE.Float32BufferAttribute(bu, 1)); geo.setDrawRange(0, pos.length / 4);
    const x = (t.box[0] + t.box[2]) / 2, z = (t.box[1] + t.box[3]) / 2;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x / S, (g + h / 2) / S, z / S), Math.hypot(h / 2 + 5, t.box[2] - t.box[0], t.box[3] - t.box[1]) / S);
    const m = (t.mesh = new THREE.Mesh(geo, mat)); m.scale.setScalar(S); m.renderOrder = 7; m.userData.cast = true; m.userData.depth = depthMaterial; m.visible = t.near && !t.city;
    en.scene.add(m); en.casters.push(m);
  });
}
