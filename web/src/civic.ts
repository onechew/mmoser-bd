/** The slanted coloured legs and the black squares of the Sharp Centre for Design (OCAD University). The white box itself comes with buildings.bin. */
import * as THREE from 'three';
import { depthMaterial } from './engine/buildings.ts';
import type { Look } from './engine/looks.ts';
import { toX, toZ } from '../../shared/geo.ts';

const flat = (id: number, c: number[]): Look => ({ id, wall: c, roof: c, spandrel: c, grid: [3, 2, 0, 0], finish: 'matte' });
export const CIVIC_LOOKS: Look[] = [flat(232, [0.13, 0.25, 0.5]), flat(233, [0.36, 0.2, 0.5]), flat(234, [0.88, 0.88, 0.86]), flat(235, [0.06, 0.06, 0.07]), flat(236, [0.62, 0.1, 0.1]), flat(237, [0.85, 0.6, 0.1])];
const S = 2047.9375, LOW = 26, TOP = 35;
export function addCivic(en: any) {
  const ox = toX(-79.381), oz = toZ(43.651), box = [[-819, -263], [-849, -254], [-824, -171], [-794, -181]].map(([x, z]) => [x + ox, z + oz]);
  const pos: number[] = [], attr: number[] = [], mx = (box[0][0] + box[2][0]) / 2, mz = (box[0][1] + box[2][1]) / 2, g = en.city.height(mx, mz);
  const put = (look: number, x: number, up: number, z: number) => { pos.push(x / S, (g + up) / S, z / S, up / 4095.875); attr.push(3 / 255, 0.5, TOP / 255, look / 255); };
  const quad = (look: number, q: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) put(look, q[i][0], q[i][1], q[i][2]); };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spot = (u: number, v: number) => { const a = box[0], b = box[1], d = box[3]; return [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v]; };
  // black squares on the four sides
  box.forEach((a, i) => {
    const b = box[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, k = (a[0] - mx) * uz - (a[1] - mz) * ux > 0 ? 0.45 : -0.45, nx = uz * k, nz = -ux * k;
    for (let u = 1.5; u < L - 2.5; u += 2.4) for (let v = LOW + 0.8; v < TOP - 1.6; v += 2.2) { if (rnd() > 0.62) continue; const w = 0.8 + rnd() * 0.9, s = u + rnd() * 0.8, y = v + rnd() * 0.5, p = (d: number, up: number) => [a[0] + ux * d + nx, up, a[1] + uz * d + nz]; quad(235, [p(s, y), p(s + w, y), p(s + w, y + w), p(s, y + w)]); }
  });
  // and underneath
  for (let v = 0.03; v < 0.96; v += 0.035) for (let u = 0.05; u < 0.93; u += 0.1) { if (rnd() > 0.5) continue; const p = (a: number, b: number) => { const [x, z] = spot(a, b); return [x, LOW - 0.4, z]; }; quad(235, [p(u, v), p(u + 0.05, v), p(u + 0.05, v + 0.017), p(u, v + 0.017)]); }
  // twelve legs in six leaning pairs
  const colour = [232, 235, 233, 237, 234, 236];
  colour.forEach((c, i) => { const v = 0.1 + i * 0.16; for (const side of [0, 1]) { const top = spot(side ? 0.84 : 0.16, v), foot = spot(side ? 0.96 : 0.04, v + (i % 2 ? 0.07 : -0.05)), r = 0.55, ring = (p: number[], up: number) => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([dx, dz]) => [p[0] + dx, up, p[1] + dz]), a = ring(foot, -1), b = ring(top, LOW); for (let k = 0; k < 4; k++) quad(side && c === 235 ? 234 : c, [a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]]); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('pos4', new THREE.Float32BufferAttribute(pos, 4)); geo.setAttribute('attr', new THREE.Float32BufferAttribute(attr, 4)); geo.setAttribute('bu', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 4), 1)); geo.setDrawRange(0, pos.length / 4);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(mx / S, (g + 18) / S, mz / S), 60 / S);
  const m = new THREE.Mesh(geo, en.city.mats.bld); m.scale.setScalar(S); m.renderOrder = 7; m.userData.cast = true; m.userData.depth = depthMaterial; en.scene.add(m); en.casters.push(m);
}
