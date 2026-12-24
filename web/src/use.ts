import * as THREE from 'three';
export const USE = { uByUse: { value: 0 }, uUse: { value: Array.from({ length: 70 }, () => new THREE.Vector2(1e9, 1e9)) }, uUseC: { value: Array.from({ length: 70 }, () => new THREE.Color(0, 0, 0)) } };

/** Buildings to colour: x, z in metres and the slot in uUseC. */
export const TARGETS: [number, number, number][] = [];
/** Mark every vertex of the building(s) standing on a target, so the whole shape takes the colour. */
export function paint(pos: ArrayLike<number>, attr: ArrayLike<number>, idx: ArrayLike<number>, cx: number, cz: number, sc: number, norm: number, half: number): Uint8Array | null {
  if (!TARGETS.length) return null;
  const n = pos.length / 4, k = norm * sc;
  const near = TARGETS.filter(([x, z]) => Math.abs(x - cx) < half + 60 && Math.abs(z - cz) < half + 60);
  if (!near.length) return null;
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (i: number) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  const join = (a: number, b: number) => { par[find(a)] = find(b); };
  const seen = new Map<string, number>();
  for (let i = 0; i < n; i++) { const key = `${pos[i * 4]},${pos[i * 4 + 1]},${pos[i * 4 + 2]},${attr[i * 4]},${attr[i * 4 + 1]},${attr[i * 4 + 2]}`, o = seen.get(key); if (o === undefined) seen.set(key, i); else join(i, o); }
  for (let i = 0; i + 2 < idx.length; i += 3) { join(idx[i], idx[i + 1]); join(idx[i], idx[i + 2]); }
  const box = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const r = find(i), x = cx + pos[i * 4] * k, z = cz + pos[i * 4 + 2] * k, b = box.get(r); if (!b) box.set(r, [x, z, x, z]); else { if (x < b[0]) b[0] = x; if (z < b[1]) b[1] = z; if (x > b[2]) b[2] = x; if (z > b[3]) b[3] = z; } }
  const ys = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const r = find(i), y = pos[i * 4 + 1] * k, v = ys.get(r); if (!v) ys.set(r, [y, y]); else { if (y < v[0]) v[0] = y; if (y > v[1]) v[1] = y; } }
  for (const [r, v] of ys) if (v[1] - v[0] > 320) box.delete(r);
  const own = new Map<number, number>();
  for (const [tx, tz, slot] of near) {
    const hit = new Set<number>(); let nr = -1, nd = 45 * 45;
    for (let i = 0; i + 2 < idx.length; i += 3) {
      const a = idx[i] * 4, b = idx[i + 1] * 4, c = idx[i + 2] * 4;
      const ax = cx + pos[a] * k, az = cz + pos[a + 2] * k, bx = cx + pos[b] * k, bz = cz + pos[b + 2] * k, qx = cx + pos[c] * k, qz = cz + pos[c + 2] * k;
      const den = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz); if (Math.abs(den) < 1) continue;
      const u = ((bz - qz) * (tx - qx) + (qx - bx) * (tz - qz)) / den, v = ((qz - az) * (tx - qx) + (ax - qx) * (tz - qz)) / den;
      if (u >= 0 && v >= 0 && u + v <= 1) { if (box.has(find(idx[i]))) hit.add(find(idx[i])); continue; }
      const d = (ax - tx) ** 2 + (az - tz) ** 2; if (d < nd && box.has(find(idx[i]))) { nd = d; nr = idx[i]; }
    }
    if (!hit.size && nr >= 0) hit.add(find(nr));
    const main = [...hit].map((r) => box.get(r)!);
    for (const [r, b] of box) { const mx = (b[0] + b[2]) / 2, mz = (b[1] + b[3]) / 2; if (hit.has(r) || main.some((m) => mx >= m[0] && mx <= m[2] && mz >= m[1] && mz <= m[3] && b[2] - b[0] <= m[2] - m[0] + 4 && b[3] - b[1] <= m[3] - m[1] + 4)) own.set(r, slot + 1); }
  }
  if (!own.size) return null;
  const out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = own.get(find(i)) ?? 0;
  return out;
}
