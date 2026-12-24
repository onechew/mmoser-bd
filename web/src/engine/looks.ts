import * as THREE from 'three';

/** One look from the city palette (meta.json "looks", tools/bake/looks.py): a particular building's colours and finish. */
export type Look = { id: number; wall: number[]; roof: number[]; spandrel: number[]; grid: number[]; finish: 'matte' | 'glass' | 'metal' | 'gold' };

const ROWS = 224, FINISH = { matte: 0, glass: 1, metal: 2, gold: 3 } as const;

/** Row id - 32 of a 4 by 224 texture: [wall, finish], [roof, 1], [spandrel, 1], [floor height, window width, fraction across, fraction up]. */
export function packLooks(looks: Look[]): Float32Array {
  const a = new Float32Array(ROWS * 16);
  for (const l of looks) {
    const k = l.id - 32; if (k < 0 || k >= ROWS) continue;
    a.set([...l.wall, FINISH[l.finish] ?? 0, ...l.roof, 1, ...l.spandrel, 1, ...l.grid], k * 16);
  }
  return a;
}

const tex = (a: Float32Array) => { const t = new THREE.DataTexture(a, 4, ROWS, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
/** The building shader's palette uniform, shared by every building material; empty until the city's meta.json arrives. */
export const LOOKS = { value: tex(new Float32Array(ROWS * 16)) };
export function setLooks(looks: Look[]) { (LOOKS.value.image.data as Float32Array).set(packLooks(looks)); LOOKS.value.needsUpdate = true; }
