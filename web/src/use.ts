import * as THREE from 'three';
import { Models } from './shape.ts';
export const USE = { uByUse: { value: 0 }, uUse: { value: Array.from({ length: 70 }, () => new THREE.Vector2(1e9, 1e9)) }, uUseC: { value: Array.from({ length: 70 }, () => new THREE.Color(0, 0, 0)) },
  /** The building that was picked: its box (west, north, east, south), its height in metres (below zero for none, 1e5 for every part whatever its height), its outline inside that box and how strongly to tint it. */
  uSel: { value: new THREE.Vector4(0, 0, 0, 0) }, uSelH: { value: -1 }, uSelA: { value: 0 }, uSelM: { value: null as THREE.DataTexture | null },
  /** How strongly each slot shows in By use (1 = full colour), and the building under the pointer: its box and height (below zero for none). */
  uUseA: { value: Array.from({ length: 70 }, () => 1) }, uHov: { value: new THREE.Vector4(0, 0, 0, 0) }, uHovH: { value: -1 },
  /** How many of the first slots keep their colour in the plain view as well. */
  uKeep: { value: 0 } };

/** Footprints to colour: west, north, east, south edges in metres, the slot in uUseC and, where known, the outlines inside that box. */
export const TARGETS: [number, number, number, number, number, number[][]?][] = [];
/** Mark every mesh that lies wholly inside one of the footprints, so only that building takes the colour. */
/** Addresses to colour without a footprint on file: x, z in metres and the slot. The building whose own walls hold the point takes the colour. */
export const POINTS: [number, number, number][] = [];
/** The building each address took its colour on: its box and the address's place in POINTS. A click inside one opens that address. */
export const PAINTED: [number, number, number, number, number][] = [];
/** In an outline, or within three metres of its edge. */
const near2 = (p: number[], x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ax = p[i], az = p[i + 1], bx = p[j], bz = p[j + 1], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l)) : 0; if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 3) return true; if (az > z !== bz > z && x < (dx * (z - az)) / dz + ax) c = !c; } return c; };
export function paint(pos: ArrayLike<number>, attr: ArrayLike<number>, idx: ArrayLike<number>, cx: number, cz: number, sc: number, norm: number, half: number, info?: Int16Array): Uint8Array | null {
  const near = TARGETS.filter(([x0, z0, x1, z1]) => x1 > cx - half - 200 && x0 < cx + half + 200 && z1 > cz - half - 200 && z0 < cz + half + 200);
  // an address without a footprint colours the building whose own walls hold it, or the nearest one
  const mine: { m: Models; roots: Set<number>; slot: number }[] = []; let m: Models | null = null;
  if (info) for (let pi = 0; pi < POINTS.length; pi++) {
    const [px, pz, slot] = POINTS[pi]; if (Math.abs(px - cx) > half + 60 || Math.abs(pz - cz) > half + 60) continue;
    m ??= new Models(pos, attr, idx, cx, cz, norm * sc);
    const hit = m.at(px, pz, Math.abs(px) < 3000 && Math.abs(pz) < 3000 ? 30 : 70); if (!hit) continue;
    // beside a tile's edge the building may be the next tile's: only a point inside its walls counts there
    if (hit.d > 0 && (Math.abs(px - cx) > half || Math.abs(pz - cz) > half)) continue;
    const roots = m.family(hit.r), b = [1e9, 1e9, -1e9, -1e9]; for (const r of roots) { const q = m.box.get(r)!; b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[3]); }
    mine.push({ m, roots, slot }); if (!PAINTED.some((q) => q[4] === pi && q[0] === b[0] && q[1] === b[1])) PAINTED.push([b[0], b[1], b[2], b[3], pi]);
  }
  if (!near.length && mine.length) { const out = new Uint8Array(pos.length / 4); for (let i = 0; i < out.length; i++) for (const q of mine) if (q.roots.has(q.m.root[i])) out[i] = q.slot + 1; return out; }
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
  for (const [x0, z0, x1, z1, slot, rings] of near) {
    const may = new Map<number, [number, number]>(); for (const [r, b] of box) if (b[0] >= x0 - pad && b[1] >= z0 - pad && b[2] <= x1 + pad && b[3] <= z1 + pad) { if (rings) may.set(r, [0, 0]); else own.set(r, slot + 1); }
    if (!may.size) continue;
    // a box can hold neighbours too: only what stands on the outline itself belongs to the building
    for (let i = 0; i < n; i++) { const c = may.get(find(i)); if (!c) continue; c[0]++; const x = cx + pos[i * 4] * k, z = cz + pos[i * 4 + 2] * k; if (rings!.some((p) => near2(p, x, z))) c[1]++; }
    for (const [r, [all, on]] of may) if (on > all * 0.6) own.set(r, slot + 1);
  }
  if (!own.size && !mine.length) return null;
  const out = new Uint8Array(n); for (let i = 0; i < n; i++) { out[i] = own.get(find(i)) ?? 0; for (const q of mine) if (!out[i] && q.roots.has(q.m.root[i])) out[i] = q.slot + 1; }
  return out;
}
