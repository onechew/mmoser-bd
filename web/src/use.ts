import * as THREE from 'three';
export const USE = { uByUse: { value: 0 }, uUse: { value: Array.from({ length: 70 }, () => new THREE.Vector2(1e9, 1e9)) }, uUseC: { value: Array.from({ length: 70 }, () => new THREE.Color(0, 0, 0)) },
  /** The building that was picked: its box (west, north, east, south), its height in metres (below zero for none) and how strongly to tint it. */
  uSel: { value: new THREE.Vector4(0, 0, 0, 0) }, uSelH: { value: -1 }, uSelA: { value: 0 },
  /** How strongly each slot shows in By use (1 = full colour), and the building under the pointer: its box and height (below zero for none). */
  uUseA: { value: Array.from({ length: 70 }, () => 1) }, uHov: { value: new THREE.Vector4(0, 0, 0, 0) }, uHovH: { value: -1 },
  /** How many of the first slots keep their colour in the plain view as well. */
  uKeep: { value: 0 } };

/** Footprints to colour: west, north, east, south edges in metres and the slot in uUseC. */
export const TARGETS: [number, number, number, number, number][] = [];
/** Mark every mesh that lies wholly inside one of the footprints, so only that building takes the colour. */
/** Addresses to colour without a footprint on file: x, z in metres and the slot. The building whose own box holds the point takes the colour. */
export const POINTS: [number, number, number][] = [];
/** The building each address took its colour on: its box and the address's place in POINTS. A click inside one opens that address. */
export const PAINTED: [number, number, number, number, number][] = [];
export function paint(pos: ArrayLike<number>, attr: ArrayLike<number>, idx: ArrayLike<number>, cx: number, cz: number, sc: number, norm: number, half: number, info?: Int16Array): Uint8Array | null {
  const near = TARGETS.filter(([x0, z0, x1, z1]) => x1 > cx - half - 200 && x0 < cx + half + 200 && z1 > cz - half - 200 && z0 < cz + half + 200);
  if (info) for (let pi = 0; pi < POINTS.length; pi++) {
    const [px, pz, slot] = POINTS[pi];
    if (Math.abs(px - cx) > half + 200 || Math.abs(pz - cz) > half + 200) continue;
    let best: [number, number, number, number, number] | null = null, top = -1; let hold = false, nd = Infinity;
    // downtown the towers stand wall to wall, so stay close; on suburban lots the pin sits out by the road
    const core = Math.abs(px) < 3000 && Math.abs(pz) < 3000, reach = core ? 30 : 70, low = core ? 80 : 24;
    for (let k = 0; k < info.length; k += 7) {
      const x0 = cx + info[k] / 4, x1 = cx + info[k + 2] / 4, za = cz - info[k + 3] / 4, zb = cz - info[k + 1] / 4, z0 = Math.min(za, zb), z1 = Math.max(za, zb);
      if (x1 - x0 > 250 || z1 - z0 > 250) continue;
      const d = Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(z0 - pz, 0, pz - z1)), h = info[k + 5] - info[k + 4];
      // the model that holds the address; failing that, the nearest one close by (pins often sit at the street door)
      if (d === 0) { if (!hold || h > top) { hold = true; top = h; best = [x0, z0, x1, z1, slot]; } }
      else if (!hold && d <= reach && h >= low && d < nd) { nd = d; best = [x0, z0, x1, z1, slot]; }
    }
    if (best) { near.push(best); const [x0, z0, x1, z1] = best; if (!PAINTED.some((q) => q[4] === pi && q[0] === x0 && q[1] === z0 && q[2] === x1 && q[3] === z1)) PAINTED.push([x0, z0, x1, z1, pi]); }
  }
  if (!near.length) return null;
  const n = pos.length / 4, k = norm * sc;
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (i: number) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  const join = (a: number, b: number) => { par[find(a)] = find(b); };
  const seen = new Map<string, number>();
  for (let i = 0; i < n; i++) { const key = `${pos[i * 4]},${pos[i * 4 + 1]},${pos[i * 4 + 2]},${attr[i * 4]},${attr[i * 4 + 1]},${attr[i * 4 + 2]}`, o = seen.get(key); if (o === undefined) seen.set(key, i); else join(i, o); }
  for (let i = 0; i + 2 < idx.length; i += 3) { join(idx[i], idx[i + 1]); join(idx[i], idx[i + 2]); }
  const box = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const r = find(i), x = cx + pos[i * 4] * k, z = cz + pos[i * 4 + 2] * k, b = box.get(r); if (!b) box.set(r, [x, z, x, z]); else { if (x < b[0]) b[0] = x; if (z < b[1]) b[1] = z; if (x > b[2]) b[2] = x; if (z > b[3]) b[3] = z; } }
  const own = new Map<number, number>(), pad = 3;
  for (const [x0, z0, x1, z1, slot] of near) for (const [r, b] of box) if (b[0] >= x0 - pad && b[1] >= z0 - pad && b[2] <= x1 + pad && b[3] <= z1 + pad) own.set(r, slot + 1);
  if (!own.size) return null;
  const out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = own.get(find(i)) ?? 0;
  return out;
}
