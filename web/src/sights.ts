/** The amusement park in Vaughan and the aircraft stands at the two airports, fetched only when the camera comes near. Track plans and stands are OpenStreetMap's; the heights are the rides' published ones. */
import * as THREE from 'three';
import { AIRCRAFT } from './live/aircraft.ts';
import { MODELS, vehicleMat, vehicleDepth } from './live/models.ts';
import { toX, toZ } from '../../shared/geo.ts';

const STEEL = ['#b4babe', '#7f888e'];
const PAINT: Record<string, string[]> = { lev: ['#1f9d86', '#1f78ad'], beh: ['#e59a34', '#2f5da8'], yuk: ['#a8483a', '#5f8f93'], vor: ['#b23440', '#5c6c80'], dra: ['#5f9a3e', '#6a4a86'], fly: ['#3f9c95', '#c9b04a'], sil: ['#3f6fb0', '#8d9499'], wood: ['#a8927a', '#a39380'] };
interface Coaster { c: string; wood: number; p: number[] }
const FAR = 11000;

class Shape {
  pos: number[] = []; nor: number[] = []; col: number[] = []; private k = new THREE.Color();
  paint(hex: string, dim = 1) { this.k.set(hex).multiplyScalar(dim); return this; }
  tri(a: number[], b: number[], c: number[]) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const p of [a, b, c]) { this.pos.push(...p); this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.col.push(this.k.r, this.k.g, this.k.b, 0); }
  }
  /** a bar between two points: three sides, or four when wide */
  bar(a: number[], b: number[], r: number, sides = 3) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(0, 1, 0); if (Math.abs(d.y) > 0.95) s.set(1, 0, 0); s.cross(d).normalize(); const t = new THREE.Vector3().crossVectors(d, s);
    const at = (p: number[], i: number) => { const w = (i / sides) * 2 * Math.PI + Math.PI / 6, c = Math.cos(w) * r, e = Math.sin(w) * r; return [p[0] + s.x * c + t.x * e, p[1] + s.y * c + t.y * e, p[2] + s.z * c + t.z * e]; };
    for (let i = 0; i < sides; i++) { const p = at(a, i), q = at(a, i + 1), m = at(b, i + 1), n = at(b, i); this.tri(p, q, m); this.tri(p, m, n); }
  }
  /** straight sides between two rings of points */
  drum(cx: number, cz: number, y0: number, r0: number, y1: number, r1: number, n = 14, cap = true) {
    const at = (y: number, r: number, i: number) => { const w = (i / n) * 2 * Math.PI; return [cx + Math.cos(w) * r, y, cz + Math.sin(w) * r]; };
    for (let i = 0; i < n; i++) { const a = at(y0, r0, i), b = at(y0, r0, i + 1), c = at(y1, r1, i + 1), d = at(y1, r1, i); this.tri(a, d, c); this.tri(a, c, b); if (cap) this.tri([cx, y1, cz], c, d); }
  }
  mesh() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(this.col, 4)); g.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array(this.pos.length / 3), 1));
    return batch(g, [new THREE.Matrix4()], ['#ffffff']);
  }
}
function batch(g: THREE.BufferGeometry, at: THREE.Matrix4[], tint: string[]) {
  const m = new THREE.InstancedMesh(g, vehicleMat, at.length), t = new Float32Array(at.length * 3); at.forEach((q, i) => { m.setMatrixAt(i, q); new THREE.Color(tint[i % tint.length]).toArray(t, i * 3); });
  g.setAttribute('iTint', new THREE.InstancedBufferAttribute(t, 3)); g.setAttribute('iState', new THREE.InstancedBufferAttribute(new Float32Array(at.length * 2), 2)); m.computeBoundingSphere(); m.userData.cast = true; m.userData.depth = vehicleDepth; return m;
}

export function addSights(en: any, flying: () => Iterable<{ kind: string; x: number; z: number }>) {
  const ox = toX(-79.381), oz = toZ(43.651), H = (x: number, z: number) => en.city.height(x, z) as number;
  const spots = [[-13000 + ox, -21200 + oz], [-18800 + ox, -3500 + oz], [-1200 + ox, 2300 + oz]]; let state = 0, park: THREE.Object3D | null = null, jets: THREE.InstancedMesh[] = [], home: { m: THREE.InstancedMesh; i: number; q: THREE.Matrix4; x: number; z: number; off: boolean }[] = [], next = performance.now() + 12000, data: { coast: Coaster[]; jets: number[][] } | null = null;
  const add = (m: THREE.Mesh) => { m.renderOrder = 8; en.scene.add(m); en.casters.push(m); return m; };

  const ride = (s: Shape, r: Coaster) => {
    const n = r.p.length / 3, [rail, post] = PAINT[r.c] ?? STEEL, P = Array.from({ length: n }, (_, i) => { const x = r.p[i * 3] + ox, z = r.p[i * 3 + 1] + oz; return [x, H(x, z) + r.p[i * 3 + 2], z]; }), side = (i: number) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[2] - a[2]) / l, -(b[0] - a[0]) / l]; };
    const top = Math.max(...P.map((p, i) => r.p[i * 3 + 2])), wide = r.wood ? 0.45 : top > 40 ? 0.75 : 0.45;
    s.paint(rail); for (let i = 0; i + 1 < n; i++) s.bar(P[i], P[i + 1], wide);
    s.paint(post); let was: number[][] | null = null;
    for (let i = 0; i < n; i += r.wood ? 2 : top > 40 ? 9 : 6) {
      const p = P[i], h = r.p[i * 3 + 2]; if (h < 3) { was = null; continue; } const [ux, uz] = side(i), foot = (k: number) => { const x = p[0] + ux * k, z = p[2] + uz * k; return [x, H(x, z) - 0.5, z]; };
      if (r.wood) {   // a timber trestle: two leaning legs, rungs, and braces along the track
        const w = 1.2 + h * 0.14, a = foot(-w), b = foot(w), here = [a, b]; s.bar(a, p, 0.16); s.bar(b, p, 0.16);
        for (let y = 4; y < h - 1; y += 5) { const t = y / h, q = (f: number[]) => [f[0] + (p[0] - f[0]) * t, f[1] + (p[1] - f[1]) * t, f[2] + (p[2] - f[2]) * t]; s.bar(q(a), q(b), 0.12); if (was) for (const k of [0, 1]) { const o = was[k], e = P[i - 2]; s.bar([o[0] + (e[0] - o[0]) * t, o[1] + (e[1] - o[1]) * t, o[2] + (e[2] - o[2]) * t], q(here[k]), 0.1); } } was = here;
      } else if (h > 22) { const w = h * 0.2; s.bar(foot(-w), p, h > 40 ? 0.6 : 0.4); s.bar(foot(w), p, h > 40 ? 0.6 : 0.4); } else s.bar(foot(0), p, 0.32);
    }
  };
  /** Wonder Mountain: grey rock, 45.7 m at its peak, with a fall down the side that faces the entrance. */
  const mountain = (s: Shape) => {
    const cx = -13008 + ox, cz = -21251 + oz, base = Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => H(cx + Math.cos(i * 0.785) * 62, cz + Math.sin(i * 0.785) * 66))), N = 40, R = 11, f = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }, pk = [[0, 0, 45.7, 15], [-13, 14, 33, 12], [15, -15, 30, 12], [9, 19, 26, 11], [-17, -13, 27, 12]];
    const at = (i: number, j: number) => { const w = ((i % N) / N) * 2 * Math.PI, t = j / R, e = 1 + (f(i % N, 3) - 0.5) * 0.24, x = Math.cos(w) * 41 * t * e, z = Math.sin(w) * 49 * t * e; let h = 0; for (const [px, pz, ph, pr] of pk) h = Math.max(h, ph * Math.max(0, 1 - Math.pow(Math.hypot(x - px, z - pz) / (pr * 2.6), 1.25))); h = j === R ? 0 : j === 0 ? 45.7 : Math.max(5, h * (0.86 + f(i % N, j) * 0.24)); return [cx + x, Math.max(base + Math.min(45.7, h), H(cx + x, cz + z) + (j === R ? -1 : 0.8)), cz + z]; };
    for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); s.paint('#9a978f', 0.8 + f(i + 7, j + 3) * 0.35); if (j) s.tri(a, b, c); s.tri(a, c, d); }
    s.paint('#dcebee'); for (let j = 3; j < R - 1; j++) { const o = 0.7, p = (i: number, k: number) => { const q = at(i, k); return [q[0] + o, q[1] + o, q[2]]; }; for (const i of [N - 1, N]) { const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1); s.tri(a, b, c); s.tri(a, c, d); } }
  };
  const buildPark = (d: { coast: Coaster[] }) => {
    const s = new Shape(); for (const r of d.coast) ride(s, r); mountain(s);
    { const x = -13027 + ox, z = -21069 + oz, g = H(x, z); s.paint('#e9e9e6').drum(x, z, g - 1, 1.5, g + 91.7, 1.2, 12); s.paint('#b8323a').drum(x, z, g + 80, 2.6, g + 83.5, 2.6); s.paint('#2f5da8').drum(x, z, g + 83.5, 2.2, g + 85, 1.4); s.paint('#b8323a'); for (let i = 0; i < 32; i++) { const w = (i / 32) * 2 * Math.PI; s.bar([x + Math.cos(w) * 2, g + 83, z + Math.sin(w) * 2], [x + Math.cos(w) * 11, g + 81.5, z + Math.sin(w) * 11], 0.22); } }
    { const x = -13054 + ox, z = -21488 + oz, g = H(x, z); s.paint(STEEL[0]).drum(x, z, g - 1, 1.7, g + 70, 1.7, 8); s.paint(STEEL[1]).drum(x, z, g + 4, 4, g + 5.4, 4, 16); }
    park = add(s.mesh());
  };
  const buildJets = (d: { jets: number[][] }) => {
    const kinds: Record<string, THREE.Matrix4[]> = {}; d.jets.forEach(([x, z, a, small], i) => { const X = x + ox, Z = z + oz, k = small ? 'turboprop' : i % 7 === 3 ? 'narrowlong' : i % 3 === 1 ? 'regionaljet' : 'narrow'; (kinds[k] ??= []).push(new THREE.Matrix4().makeRotationY(-a).setPosition(X, H(X, Z) + 0.15, Z)); });
    for (const [k, l] of Object.entries(kinds)) { if (!AIRCRAFT[k]) continue; const m = batch(MODELS[k].geo.clone(), l, ['#eef0f0', '#dfe5ea', '#e9e6df']); add(m); jets.push(m); l.forEach((q, i) => { const e = q.elements; home.push({ m, i, q, x: e[12], z: e[14], off: false }); }); }
  };
  en.onFrame.push((_dt: number, now: number) => {
    if (now < next) return; next = now + 1000; const p = en.rig.pose, near = p.dist < FAR && spots.map(([x, z], i) => Math.hypot(p.x - x, p.z - z) < (i === 2 ? 5000 : FAR));
    if (near && near.some(Boolean) && !state) { state = 1; fetch('sights.json').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) { data = d; state = 2; } }).catch(() => { state = 0; next = now + 30000; }); }
    if (state !== 2 || !data) return; if (near && near[0] && !park) buildPark(data); if (near && (near[1] || near[2]) && !jets.length) buildJets(data); if (park) park.visible = !!near && near[0]; const air = !!near && (near[1] || near[2]); for (const m of jets) m.visible = air; if (!air) return;
    // a real aircraft reported on a stand takes the place of the one drawn there
    const real = [...flying()].filter((t) => t.kind === 'aircraft'); for (const h of home) { const off = real.some((t) => Math.hypot(t.x - h.x, t.z - h.z) < 42); if (off !== h.off) { h.off = off; h.m.setMatrixAt(h.i, off ? new THREE.Matrix4().makeScale(0, 0, 0) : h.q); h.m.instanceMatrix.needsUpdate = true; } }
  });
}
