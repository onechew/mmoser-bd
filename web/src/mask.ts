/** The exact outline of the building that was picked, so the tint stops at its own walls and never spills onto a neighbour that reaches into the same box. */
import * as THREE from 'three';
import { SITES } from './real.ts';
import { TOWERS } from './tall.ts';
import { USE } from './use.ts';

type Box = [number, number, number, number];
const N = 384, UNIT = 1 / 16;   // tiles hold sixteenths of a metre
let turn = 0;
const show = (data: Uint8Array) => { const t = new THREE.DataTexture(data as any, N, N, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; USE.uSelM.value?.dispose(); USE.uSelM.value = t; };
export async function outline(en: any, b: Box, grow = false, parts?: number[][]): Promise<void> {
  const mine = ++turn, [x0, z0, x1, z1] = b, inside = (q: ArrayLike<number>) => (parts ?? [b]).some((p) => Math.max(0, Math.min(q[2], p[2]) - Math.max(q[0], p[0])) * Math.max(0, Math.min(q[3], p[3]) - Math.max(q[1], p[1])) >= 0.85 * (q[2] - q[0]) * (q[3] - q[1])), meets = (q: ArrayLike<number>) => q[0] < x1 && q[2] > x0 && q[1] < z1 && q[3] > z0;
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true })!, X = (x: number) => ((x - x0) / (x1 - x0)) * N, Z = (z: number) => ((z - z0) / (z1 - z0)) * N;
  const ring = (p: number[], colour: string) => { g.fillStyle = colour; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(X(p[i]), Z(p[i + 1])); g.closePath(); g.fill(); };
  const sites = SITES.filter((s) => meets(s.box)), others = () => { for (const s of sites) if (!inside(s.box)) for (const q of s.parts) ring(q.ring, '#000'); };
  const done = () => { const d = g.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N); let n = 0; for (let i = 0; i < out.length; i++) if ((out[i] = d[i * 4]) > 127) n++; return { out, n }; };
  // at once: everything in the box but the neighbours whose outlines are on file
  g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); others(); show(done().out);
  // then the models that stand in the box (a neighbour only reaches into it), each drawn from its own roofs and floors
  const tiles: any[] = []; for (let tx = Math.floor(x0 / 1000); tx <= Math.floor(x1 / 1000); tx++) for (let ty = Math.floor(-z1 / 1000); ty <= Math.floor(-z0 / 1000); ty++) tiles.push(en.city.raw(tx, ty).then((d: any) => ({ d, cx: tx * 1000 + 500, cz: -(ty * 1000 + 500) })).catch(() => null));
  const got = (await Promise.all(tiles)).filter((t) => t?.d); if (mine !== turn) return;
  type Tri = { b: number[]; id: number; a: number; q: number[] }; const tris: Tri[] = [];   // `id` is the number a building's own parts share
  for (const { d, cx, cz } of got) {
    const p = d.s.p as Int16Array, a = d.s.a as Uint8Array, idx = d.s.i as ArrayLike<number>, n = p.length / 4, par = new Int32Array(n).fill(-1), px = (i: number) => cx + p[i * 4] * UNIT, pz = (i: number) => cz + p[i * 4 + 2] * UNIT;
    // only the corners near the box matter; a model that reaches past this margin is not the one picked
    const use = new Uint8Array(n); for (let i = 0; i < n; i++) { const x = px(i), z = pz(i); if (x > x0 - 400 && x < x1 + 400 && z > z0 - 400 && z < z1 + 400) { use[i] = 1; par[i] = i; } }
    const find = (i: number) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, seen = new Map<string, number>();
    for (let i = 0; i < n; i++) if (use[i]) { const k = `${p[i * 4]},${p[i * 4 + 1]},${p[i * 4 + 2]},${a[i * 4]},${a[i * 4 + 1]},${a[i * 4 + 2]}`, o = seen.get(k); if (o === undefined) seen.set(k, i); else par[find(i)] = find(o); }
    for (let i = 0; i + 2 < idx.length; i += 3) if (use[idx[i]] && use[idx[i + 1]] && use[idx[i + 2]]) { par[find(idx[i])] = find(idx[i + 1]); par[find(idx[i + 2])] = find(idx[i + 1]); }
    const box = new Map<number, number[]>(); for (let i = 0; i < n; i++) if (use[i]) { const r = find(i), x = px(i), z = pz(i), q = box.get(r); if (!q) box.set(r, [x, z, x, z]); else { if (x < q[0]) q[0] = x; if (z < q[1]) q[1] = z; if (x > q[2]) q[2] = x; if (z > q[3]) q[3] = z; } }
    for (let i = 0; i + 2 < idx.length; i += 3) { const u = idx[i], v = idx[i + 1], w = idx[i + 2]; if (!use[u]) continue; const b = box.get(find(u))!; if (!meets(b)) continue; const q = [px(u), pz(u), px(v), pz(v), px(w), pz(w)]; tris.push({ b, id: a[u * 4 + 1], q, a: Math.abs((q[2] - q[0]) * (q[5] - q[1]) - (q[4] - q[0]) * (q[3] - q[1])) / 2 }); }
  }
  let mineOnly = tris.filter((t) => inside(t.b));
  // a name can sit on one small part (a skylight, a lobby): then the building is the one that part stands in
  if (grow && !mineOnly.some((t) => t.a > 0.5)) {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, r = tris.filter((t) => t.a > 0.5 && t.b[0] < mx && t.b[2] > mx && t.b[1] < mz && t.b[3] > mz && t.b[2] - t.b[0] < 160 && t.b[3] - t.b[1] < 160).sort((p, q) => q.a - p.a)[0];
    if (r) { const s = USE.uSel.value; s.set(r.b[0] - 1.5, r.b[1] - 1.5, r.b[2] + 1.5, r.b[3] + 1.5); return outline(en, [s.x, s.y, s.z, s.w], false); }
  }
  const area = new Map<number, number>(); for (const t of mineOnly) area.set(t.id, (area.get(t.id) ?? 0) + t.a);
  const most = Math.max(...area.values()); if (!parts) mineOnly = mineOnly.filter((t) => area.get(t.id)! >= most * 0.25);
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 1;
  for (const { q } of mineOnly) { g.beginPath(); g.moveTo(X(q[0]), Z(q[1])); g.lineTo(X(q[2]), Z(q[3])); g.lineTo(X(q[4]), Z(q[5])); g.closePath(); g.fill(); g.stroke(); }
  others(); for (const s of sites) if (inside(s.box)) for (const q of s.parts) ring(q.ring, '#fff');
  for (const t of TOWERS) if (meets(t.box) && inside(t.box)) ring(t.p, '#fff');
  // with the outline known, every part of the building is tinted whatever its height
  const r = done(); if (r.n > N * N * 0.04) { show(r.out); if (USE.uSelH.value > 0) USE.uSelH.value = 1e5; }
}
