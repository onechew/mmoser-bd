import * as THREE from 'three';
export const USE = { uByUse: { value: 0 }, uUse: { value: Array.from({ length: 70 }, () => new THREE.Vector2(1e9, 1e9)) }, uUseC: { value: Array.from({ length: 70 }, () => new THREE.Color(0, 0, 0)) },
  /** The building that was picked: its box (west, north, east, south), its height in metres (below zero for none) and how strongly to tint it. */
  uSel: { value: new THREE.Vector4(0, 0, 0, 0) }, uSelH: { value: -1 }, uSelA: { value: 0 },
  /** How many of the first slots keep their colour in the plain view as well. */
  uKeep: { value: 0 } };

/** Footprints to colour: west, north, east, south edges in metres and the slot in uUseC. */
export const TARGETS: [number, number, number, number, number][] = [];
/** Mark every mesh that lies wholly inside one of the footprints, so only that building takes the colour. */
export function paint(pos: ArrayLike<number>, attr: ArrayLike<number>, idx: ArrayLike<number>, cx: number, cz: number, sc: number, norm: number, half: number): Uint8Array | null {
  const near = TARGETS.filter(([x0, z0, x1, z1]) => x1 > cx - half - 200 && x0 < cx + half + 200 && z1 > cz - half - 200 && z0 < cz + half + 200);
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
