/**
 * What lies past the edge of the baked map. The water there stands at the lowest point along the edge (the sea for a
 * coast, the lake's surface for a lake shore), and the land carries straight on: every stretch of edge standing above
 * that water is extruded outward, level at its own height, far past the horizon. So a map that ends in fields does not
 * end in open water.
 */
export interface Box { x0: number; z0: number; x1: number; z1: number }

/** height(x, z): the ground at a point of the map; step: metres between samples along the edge.
 *  Returns the water level outside and the triangles (x, y, z) of the land outside. */
export function beyond(height: (x: number, z: number) => number, box: Box, step: number): { water: number; positions: number[] } {
  const pts: [number, number][] = [], side = (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
    for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]);
  };
  side(box.x0, box.z0, box.x1, box.z0); side(box.x1, box.z0, box.x1, box.z1); side(box.x1, box.z1, box.x0, box.z1); side(box.x0, box.z1, box.x0, box.z0);
  const h = pts.map(([x, z]) => height(x, z)), water = Math.min(...h), land = h.map((v) => v > water + 3);
  const cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2, far = 8, positions: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length; if (!land[i] || !land[j]) continue;
    const [ax, az] = pts[i], [bx, bz] = pts[j], A = [ax, h[i], az], B = [bx, h[j], bz];
    const Ao = [cx + (ax - cx) * far, h[i], cz + (az - cz) * far], Bo = [cx + (bx - cx) * far, h[j], cz + (bz - cz) * far];
    positions.push(...A, ...Ao, ...B, ...B, ...Ao, ...Bo);
  }
  return { water, positions };
}
