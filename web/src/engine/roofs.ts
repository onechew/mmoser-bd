/** A loaded building tile's boxes, as the bake packs them: per building x0, -z1, x1, -z0, base, top, name, in quarter metres from its centre. */
export interface Boxes { cx: number; cz: number; info: Int16Array }

/** The building nearest a point within r metres (the tallest one, when `tall`): its centre and roof height, or null.
 *  Very wide models (complexes, bridges) are passed over: a fire is in a building, not on a stadium's roof. */
export function nearestRoof(tiles: Iterable<Boxes>, x: number, z: number, r: number, tall = false): { x: number; z: number; top: number } | null {
  let best: { x: number; z: number; top: number } | null = null, bs = Infinity;
  for (const t of tiles) {
    if (Math.abs(t.cx - x) > 1200 || Math.abs(t.cz - z) > 1200) continue;
    const I = t.info; for (let k = 0; k < I.length; k += 7) {
      const x0 = t.cx + I[k] / 4, x1 = t.cx + I[k + 2] / 4, za = t.cz - I[k + 3] / 4, zb = t.cz - I[k + 1] / 4, z0 = Math.min(za, zb), z1 = Math.max(za, zb);
      if (x1 - x0 > 250 || z1 - z0 > 250) continue;
      const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)); if (d > r) continue;
      const top = I[k + 5] / 4, s = tall ? d * 0.05 - top : d - top * 0.001;
      if (s < bs) { bs = s; best = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, top }; }
    }
  }
  return best;
}
