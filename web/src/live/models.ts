import * as THREE from 'three';
import { COMMON_FRAG, COMMON_VERT, U } from '../engine/env.ts';
import { AIRCRAFT, type AircraftSpec } from './aircraft.ts';

/** Procedural miniatures. Forward is -Z, origin on the ground at the centre, metres.
 *  Vertex colour alpha = how much the instance livery tints that part; `glow`: 0 none, 1 cabin windows, 2 headlamp, 3 tail, 4/5 red/green nav, 6 strobe, 7 deck lights, 8/9 emergency red/white, flashing in turn */
class B {
  p: number[] = []; n: number[] = []; c: number[] = []; g: number[] = [];
  private tri(a: number[], b: number[], c: number[], col: number[], tint: number, glow: number) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const q of [a, b, c]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...col, tint); this.g.push(glow); }
  }
  quad(a: number[], b: number[], c: number[], d: number[], col: number[], tint = 0, glow = 0) { this.tri(a, b, c, col, tint, glow); this.tri(a, c, d, col, tint, glow); return this; }
  /** box with optional taper of the top: tx,tz shrink the top face, dz shifts it */
  box(x: number, y: number, z: number, w: number, h: number, l: number, hex: string, o: { tint?: number; glow?: number; tx?: number; tz?: number; dz?: number } = {}) {
    const k = new THREE.Color(hex), col = [k.r, k.g, k.b], { tint = 0, glow = 0, tx = 0, tz = 0, dz = 0 } = o, X = w / 2, Z = l / 2, a = [x - X, y, z - Z], b = [x + X, y, z - Z], c = [x + X, y, z + Z], d = [x - X, y, z + Z], A = [x - X + tx, y + h, z - Z + tz + dz], B_ = [x + X - tx, y + h, z - Z + tz + dz], C = [x + X - tx, y + h, z + Z - tz + dz], D = [x - X + tx, y + h, z + Z - tz + dz];
    this.quad(A, D, C, B_, col, tint, glow); this.quad(a, A, B_, b, col, tint, glow); this.quad(b, B_, C, c, col, tint, glow); this.quad(c, C, D, d, col, tint, glow); this.quad(d, D, A, a, col, tint, glow); return this;
  }
  /** lathe along Z: rings of [z, radius, yCentre, squash] */
  tube(x: number, rings: [number, number, number, number?][], seg: number, hex: string | ((i: number, j: number) => string), o: { tint?: number | ((i: number, j: number) => number); glow?: (i: number, j: number) => number } = {}) {
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
      const P = (r: [number, number, number, number?], k: number) => { const a = (k / seg) * Math.PI * 2; return [x + Math.sin(a) * r[1], r[2] + Math.cos(a) * r[1] * (r[3] ?? 1), r[0]]; }, k = new THREE.Color(typeof hex === 'string' ? hex : hex(i, j));
      this.quad(P(rings[i], j), P(rings[i + 1], j), P(rings[i + 1], j + 1), P(rings[i], j + 1), [k.r, k.g, k.b], typeof o.tint === 'function' ? o.tint(i, j) : (o.tint ?? 0), o.glow?.(i, j) ?? 0);
    } return this;
  }
  flat(pts: number[][], th: number, hex: string, tint = 0) { const k = new THREE.Color(hex), c = [k.r, k.g, k.b]; for (let i = 1; i < pts.length - 1; i++) { this.tri(pts[0], pts[i + 1], pts[i], c, tint, 0); const D = (q: number[]) => [q[0], q[1] - th, q[2]]; this.tri(D(pts[0]), D(pts[i]), D(pts[i + 1]), c, tint, 0); } return this; }
  fin(pts: number[][], hex: string, tint = 0) { const k = new THREE.Color(hex), c = [k.r, k.g, k.b]; for (let i = 1; i < pts.length - 1; i++) { this.tri(pts[0], pts[i], pts[i + 1], c, tint, 0); this.tri(pts[0], pts[i + 1], pts[i], c, tint, 0); } return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(this.c, 4)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.g, 1)); g.computeBoundingBox(); return g; }
}
const glass = '#20262c', dark = '#2b2d30', steel = '#b9bec2', white = '#f1efe9';
function railcar(l: number, w: number, h: number, body: string, band: 'full' | 'stripe', roof = '#8d9194') {
  const b = new B(); b.box(0, 0.3, 0, w * 0.8, 0.8, l * 0.94, dark); b.box(0, 1.0, 0, w, h - 1.25, l, body, { tint: band === 'full' ? 0.85 : 0 }); b.box(0, h - 0.25, 0, w, 0.45, l, roof, { tx: 0.45, tz: 0.2 });
  b.box(0, h * 0.5, 0, w + 0.06, h * 0.24, l * 0.95, glass, { glow: 1 }); if (band === 'stripe') b.box(0, 1.15, 0, w + 0.08, 0.5, l * 0.995, '#ffffff', { tint: 1 });
  b.box(0, h * 0.46, -l / 2 - 0.04, w * 0.8, h * 0.3, 0.1, glass); b.box(-w * 0.3, 1.2, -l / 2 - 0.06, 0.4, 0.3, 0.14, '#fff', { glow: 2 }).box(w * 0.3, 1.2, -l / 2 - 0.06, 0.4, 0.3, 0.14, '#fff', { glow: 2 }); b.box(-w * 0.3, 1.2, l / 2 + 0.06, 0.4, 0.3, 0.14, '#a00', { glow: 3 }).box(w * 0.3, 1.2, l / 2 + 0.06, 0.4, 0.3, 0.14, '#a00', { glow: 3 });
  for (const z of [-0.28, 0, 0.28]) b.box(0, h + 0.12, z * l, w * 0.5, 0.28, l * 0.12, '#73777a'); return b;
}
/** TTC Flexity Outlook (Bombardier, 2014–): 30.2 m in five modules, 2.54 m wide, single-ended with doors on the right.
 *  A and E carry the cabs and bogies, C the pantograph and the middle bogie; B and D hang between them. Forward is -Z. */
export const FLEX = { len: 30.2, modules: [['flexA', 7.6], ['flexB', 4.3], ['flexC', 6.4], ['flexD', 4.3], ['flexE', 7.6]] as [string, number][] };
const TTC = { red: '#d1261d', black: '#141516', skirt: '#2b2d30', roof: '#a6aaad', pod: '#8f9396', frame: '#55595d' };
type P3 = [number, number, number];
/** a straight bar of square section between two points */
function rod(b: B, a: P3, c: P3, r: number, hex: string) {
  const k = new THREE.Color(hex), col = [k.r, k.g, k.b], d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
  const u = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(r), v = new THREE.Vector3().crossVectors(d, u).normalize().multiplyScalar(r);
  const ring = (p: P3) => [u.clone().add(v), u.clone().sub(v), u.clone().negate().sub(v), u.clone().negate().add(v)].map((o) => [p[0] + o.x, p[1] + o.y, p[2] + o.z]);
  const A = ring(a), C = ring(c); for (let i = 0; i < 4; i++) b.quad(A[i], A[(i + 1) % 4], C[(i + 1) % 4], C[i], col);
}
/** walls between two rings of plan points (same count, ordered as B.box orders its sides), and a lid on the upper one */
function loft(b: B, lo: number[][], hi: number[][], hex: string, o: { glow?: number; lid?: boolean } = {}) {
  const k = new THREE.Color(hex), col = [k.r, k.g, k.b], n = lo.length;
  for (let i = 0; i < n; i++) b.quad(lo[i], hi[i], hi[(i + 1) % n], lo[(i + 1) % n], col, 0, o.glow ?? 0);
  if (o.lid) for (let i = 1; i < n - 1; i++) b.quad(hi[0], hi[i + 1], hi[i + 1], hi[i], col);
}
/** The common body from z0 to z1: skirt, red flanks, a window band broken by black pillars, red cantrail, grey roof, and
 *  a black bellows at the rear end. `doors` are door centres on the right (+X) side. */
function flexBody(b: B, z0: number, z1: number, o: { doors?: number[]; bogie?: number[]; bellows?: boolean; pod?: boolean }) {
  const L = z1 - z0, zc = (z0 + z1) / 2, W = 2.54;
  b.box(0, 0.2, zc, W - 0.1, 0.38, L, TTC.skirt).box(0, 0.58, zc, W, 0.72, L, TTC.red);
  b.box(0, 1.3, zc, W - 0.02, 1.5, L, '#1d2328', { glow: 1 });                                // glazing, lit from inside
  for (let z = z0 + 0.15; z < z1 - 0.1; z += 1.32) b.box(0, 1.3, z, W + 0.02, 1.5, 0.16, TTC.black); // pillars
  b.box(0, 1.22, zc, W + 0.03, 0.1, L, TTC.black).box(0, 2.78, zc, W + 0.03, 0.08, L, TTC.black); // sill and header
  b.box(0, 2.8, zc, W, 0.42, L, TTC.red).box(0, 3.22, zc, W - 0.06, 0.16, L, TTC.roof, { tx: 0.22 });
  for (const d of o.doors ?? []) { b.box(W / 2 + 0.02, 0.32, d, 0.05, 2.42, 1.36, TTC.frame).box(W / 2 + 0.05, 0.5, d - 0.33, 0.03, 2.0, 0.56, '#1d2328', { glow: 1 }).box(W / 2 + 0.05, 0.5, d + 0.33, 0.03, 2.0, 0.56, '#1d2328', { glow: 1 }); }
  for (const z of o.bogie ?? []) { b.box(0, 0.02, z, 2.0, 0.3, 2.3, '#1b1c1e'); for (const s of [-0.8, 0.8]) b.box(s * 1.05, 0.05, z + s, 0.28, 0.62, 0.62, '#3c3f42'); }
  if (o.pod) b.box(0, 3.38, zc, 1.6, 0.34, Math.min(3.2, L - 0.8), TTC.pod, { tx: 0.12, tz: 0.12 });
  if (o.bellows) b.box(0, 0.35, z1 - 0.12, 2.3, 3.0, 0.24, '#0d0e0f');
}
/** The nose, from z = -L/2 (the very front) back 1.4 m: tapered in plan, a raked black windscreen, a destination sign. */
function flexNose(b: B, zf: number, lamp: 'head' | 'tail') {
  const zb = zf + 1.4, plan = (dz: number, s: number): number[][] => [[-0.62 * s, zf + dz], [0.62 * s, zf + dz], [1.0 * s, zf + 0.16 + dz], [1.27, zf + 0.62 + dz * 0.6], [1.27, zb], [-1.27, zb], [-1.27, zf + 0.62 + dz * 0.6], [-1.0 * s, zf + 0.16 + dz]];
  const at = (pl: number[][], y: number) => pl.map(([x, z]) => [x, y, z]);
  loft(b, at(plan(0.08, 0.95), 0.2), at(plan(0.05, 0.97), 0.58), TTC.skirt);
  loft(b, at(plan(0.05, 0.97), 0.58), at(plan(0, 1), 1.3), TTC.red);
  loft(b, at(plan(0, 1), 1.3), at(plan(0.42, 0.92), 2.78), '#0b0d10');                         // windscreen: both cabs dark, nobody drives from the back
  loft(b, at(plan(0.42, 0.92), 2.78), at(plan(0.62, 0.86), 3.26), TTC.red, { lid: true });
  b.box(0, 2.84, zf + 0.5, 1.6, 0.3, 0.06, '#101010', { glow: lamp === 'head' ? 7 : 0 });          // destination sign
  for (const s of [-1, 1]) b.box(s * 0.82, 0.78, zf + 0.12, 0.3, 0.16, 0.06, lamp === 'head' ? '#fff' : '#a00', { glow: lamp === 'head' ? 2 : 3 });
  b.box(0, 0.28, zf + 0.02, 0.7, 0.3, 0.12, TTC.black);                                          // coupler cover
}
/** mirror a module front to back (for the rear cab), keeping faces outward */
function mirrorZ(b: B): B {
  for (let i = 2; i < b.p.length; i += 3) { b.p[i] = -b.p[i]; b.n[i] = -b.n[i]; }
  for (let t = 0; t < b.p.length / 9; t++) for (const [arr, w] of [[b.p, 3], [b.n, 3], [b.c, 4], [b.g, 1]] as [number[], number][]) {
    const i = (t * 3 + 1) * w, j = (t * 3 + 2) * w; for (let k = 0; k < w; k++) [arr[i + k], arr[j + k]] = [arr[j + k], arr[i + k]];
  }
  return b;
}
function flexity(k: string): B {
  const b = new B(), L = FLEX.modules.find(([m]) => m === k)![1], h = L / 2;
  if (k === 'flexA' || k === 'flexE') { flexBody(b, -h + 1.4, h, { doors: [k === 'flexA' ? -h + 2.5 : -h + 2.7], bogie: [-0.4], bellows: k === 'flexA', pod: true }); flexNose(b, -h, k === 'flexA' ? 'head' : 'tail'); return k === 'flexE' ? mirrorZ(b) : b; }
  flexBody(b, -h, h, { doors: k === 'flexC' ? [] : [0], bogie: k === 'flexC' ? [0] : [], bellows: true, pod: k !== 'flexC' });
  if (k === 'flexC') {                                                                              // pantograph, raised to the wire
    b.box(0, 3.38, 0, 1.3, 0.22, 2.0, TTC.pod);
    for (const s of [-0.45, 0.45]) { rod(b, [s, 3.6, 0.7], [s * 0.3, 4.55, -0.45], 0.05, '#222'); rod(b, [s * 0.3, 4.55, -0.45], [s * 0.5, 5.45, 0.2], 0.04, '#222'); }
    b.box(0, 5.42, 0.2, 1.8, 0.08, 0.22, '#1a1a1a');
  }
  return b;
}
/** GO Transit: an MP40PH-3C locomotive and Bombardier BiLevel coaches (25.9 m, 4.8 m tall, the upper deck leaning in),
 *  white with GO green; UP Express: a Nippon Sharyo DMU car, light with a dark window band and a blue stripe. Approximate
 *  liveries, from photographs. Forward is -Z. */
const GO = { green: '#0d7a3e', dark: '#0a4f2a', white: '#eeeeea', grey: '#5d6166' };
/** The TTC's subway cars. Toronto Rocket (Bombardier, 2011–; Lines 1 and 4): stainless steel, a red band along the
 *  sides, four doors a side, open gangways, and a red cab front with a black windscreen. T1 (Bombardier, 1995–2001;
 *  Line 2): stainless steel with a red stripe that wraps round a flatter cab end. Neither takes the line's colour.
 *  3.1 m wide, 3.65 m tall. Forward is -Z; the cab is at the front. */
const TTC_RED = '#d8141f', SILVER = '#c4c8cb', ROOF = '#9fa4a7', DOOR = '#a6abae';
function ttcCar(L: number, cab: boolean, rocket: boolean) {
  const b = new B(), W = 3.1, H = 3.65, fl = 1.05;
  b.box(0, 0.25, 0, W * 0.78, 0.8, L * 0.92, dark);                                             // underframe and bogies
  b.box(0, fl, 0, W, H - fl - 0.35, L, SILVER);                                                 // stainless body
  b.box(0, H - 0.35, 0, W, 0.35, L, ROOF, { tx: 0.35, tz: 0.15 });                              // roof
  b.box(0, fl + 0.95, 0, W + 0.05, 1.05, L * 0.96, glass, { glow: 1 });                         // windows
  b.box(0, fl + (rocket ? 0.62 : 0.72), 0, W + 0.07, rocket ? 0.3 : 0.18, L * 0.998, TTC_RED);  // the red band
  for (const z of [-0.36, -0.12, 0.12, 0.36].slice(0, rocket ? 4 : 3).map((k) => (rocket ? k : k * 1.33) * L))
    for (const sx of [-1, 1]) b.box((sx * (W + 0.09)) / 2, fl + 0.05, z, 0.04, 2.0, 1.4, DOOR); // doors
  if (cab) {
    const zf = -L / 2;
    if (rocket) {
      b.box(0, fl, zf + 0.7, W, H - fl - 0.4, 1.4, TTC_RED, { dz: 0.45, tz: 0.1 });            // the red cab front, leaning back
      b.box(0, fl + 1.05, zf + 0.42, W * 0.84, 1.0, 0.5, glass, { dz: 0.35 });                  // windscreen
    } else {
      b.box(0, fl, zf + 0.12, W, H - fl - 0.4, 0.24, SILVER);                                   // flat stainless end
      b.box(0, fl + 1.1, zf - 0.02, W * 0.8, 0.95, 0.1, glass);                                 // windscreen
      b.box(0, fl + 0.66, zf - 0.03, W * 0.98, 0.18, 0.1, TTC_RED);                             // the stripe across the front
    }
    for (const sx of [-1, 1]) { b.box(sx * W * 0.32, fl + 0.3, zf - 0.08, 0.3, 0.22, 0.1, '#fff', { glow: 2 }); b.box(sx * W * 0.42, fl + 0.3, zf - 0.08, 0.16, 0.22, 0.1, '#a00', { glow: 3 }); }
  }
  return b;
}
/** Light rail vehicles of Lines 5 and 6, double-ended with a cab at each end. Line 5 runs two Bombardier Flexity Freedoms
 *  coupled (about 20 m each, white and grey with a black window band); Line 6 one Alstom Citadis Spirit (about 30 m, in
 *  three sections). 2.65 m wide, low floor. Neither takes the line colour. Forward is -Z. */
function lrv(L: number, sections: number, lower: string) {
  const b = new B(), W = 2.65, H = 3.55, fl = 0.45, n = sections, gap = 0.5, sl = (L - gap * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + sl / 2 + i * (sl + gap);
    b.box(0, fl, z, W, H - fl - 0.35, sl, '#eef0ef');                                            // white body
    b.box(0, fl, z, W + 0.04, 0.7, sl * 0.995, lower);                                           // grey skirt
    b.box(0, fl + 1.05, z, W + 0.05, 1.25, sl * 0.94, glass, { glow: 1 });                      // the black window band
    b.box(0, H - 0.35, z, W * 0.8, 0.35, sl * 0.8, '#b7bbbd');                                   // roof equipment
    for (const sx of [-1, 1]) for (const dz of [-0.25, 0.25]) b.box((sx * (W + 0.07)) / 2, fl + 0.05, z + dz * sl, 0.04, 2.0, 1.3, '#8e9396'); // doors
    if (i < n - 1) b.box(0, fl + 0.2, z + sl / 2 + gap / 2, W * 0.9, H - fl - 0.7, gap + 0.1, dark); // articulation
  }
  for (const e of [-1, 1]) { // a cab at each end: sloped nose, windscreen, headlights and tail lights
    const ze = e * L / 2; b.box(0, fl, ze - e * 0.35, W * 0.96, H - fl - 0.5, 0.7, '#eef0ef', { dz: -e * 0.25, tx: 0.1 });   // leaning back
    b.box(0, fl + 1.15, ze - e * 0.3, W * 0.82, 1.1, 0.2, glass, { dz: -e * 0.2 });
    for (const sx of [-1, 1]) { b.box(sx * W * 0.32, fl + 0.45, ze + e * 0.02, 0.28, 0.2, 0.08, '#fff', { glow: 2 }); b.box(sx * W * 0.42, fl + 0.45, ze + e * 0.02, 0.14, 0.2, 0.08, '#a00', { glow: 3 }); }
  }
  b.box(0, H - 0.05, -L * 0.2, 0.12, 0.25, 0.1, '#333').box(0, H + 0.2, -L * 0.2, 1.4, 0.06, 0.12, '#333'); // pantograph, folded
  return b;
}
function mp40() {
  const b = new B(), L = 21.5, W = 3.15;
  b.box(0, 0.35, 0, W * 0.8, 0.9, L * 0.92, dark); for (const z of [-6.3, 6.3]) b.box(0, 0.05, z, 2.6, 0.75, 3.8, '#1c1d1f');
  b.box(0, 1.25, 0.6, W, 1.25, L - 1.4, GO.green).box(0, 2.5, 0.6, W, 1.6, L - 1.4, GO.white).box(0, 4.1, 0.6, W - 0.2, 0.32, L - 1.8, '#8c9094', { tx: 0.3 });
  b.box(0, 2.5, 5, W + 0.02, 0.35, L - 11, GO.dark);                                                   // the hood's green stripe
  b.box(0, 1.25, -L / 2 + 0.7, W, 1.25, 1.4, GO.green, { tz: 0.25 }).box(0, 2.5, -L / 2 + 0.85, W - 0.1, 1.6, 1.2, '#15191d', { tz: 0.3, dz: 0.25 }); // cab nose, windscreen
  b.box(0, 4.1, -L / 2 + 0.9, W - 0.3, 0.3, 1.3, GO.white, { tz: 0.3 });
  for (const x of [-0.95, 0.95]) b.box(x, 1.7, -L / 2 - 0.02, 0.32, 0.22, 0.1, '#fff', { glow: 2 });
  for (const z of [-2, 2.5, 7]) b.box(0, 4.4, z, 1.4, 0.4, 2.2, '#6b6f73');
  return b;
}
function bilevel(cab: boolean) {
  const b = new B(), L = 25.9, W = 3.0;
  b.box(0, 0.25, 0, W * 0.8, 0.75, L * 0.95, dark); for (const z of [-9.5, 9.5]) b.box(0, 0.05, z, 2.5, 0.7, 3.2, '#1c1d1f');
  b.box(0, 0.95, 0, W, 0.75, L, GO.green).box(0, 1.7, 0, W, 1.0, L, GO.white);
  b.box(0, 1.7, 0, W + 0.03, 0.75, L * 0.86, '#1d2328', { glow: 1 });                                // lower deck windows
  b.box(0, 2.7, 0, W, 0.4, L, GO.white).box(0, 3.1, 0, W, 1.2, L, GO.white, { tx: 0.32 });            // the upper deck leans in
  b.box(0, 3.2, 0, W - 0.18, 0.75, L * 0.86, '#1d2328', { tx: 0.25, glow: 1 });                       // upper deck windows
  b.box(0, 4.3, 0, W - 0.66, 0.5, L, '#c9cbc8', { tx: 0.2 });
  for (const z of [-L / 4, L / 4]) b.box(0, 0.6, z, W + 0.05, 2.1, 1.3, GO.grey);                    // doors
  if (cab) {
    b.box(0, 3.2, -L / 2 + 0.02, W - 0.5, 0.75, 0.08, '#15191d').box(0, 1.1, -L / 2 + 0.3, W, 0.4, 0.5, GO.green);
    for (const x of [-1.05, 1.05]) b.box(x, 1.4, -L / 2 - 0.03, 0.3, 0.2, 0.08, '#fff', { glow: 2 });
  } else for (const x of [-1.05, 1.05]) b.box(x, 1.4, -L / 2 - 0.03, 0.28, 0.18, 0.06, '#a00', { glow: 3 });
  return b;
}
function updmu(cab: boolean) {
  const b = new B(), L = 26, W = 3.1, z0 = cab ? 1.2 : 0, l = cab ? L - 2.4 : L;
  b.box(0, 0.3, 0, W * 0.82, 0.8, L * 0.94, dark); for (const z of [-9.5, 9.5]) b.box(0, 0.05, z, 2.5, 0.75, 3, '#1c1d1f');
  b.box(0, 1.0, z0, W, 1.1, l, '#d9dbdc').box(0, 1.9, z0, W + 0.02, 0.22, l, '#0075d2');                 // UP blue stripe
  b.box(0, 2.15, z0, W + 0.03, 1.15, l * 0.94, '#1d2328', { glow: 1 }).box(0, 3.3, z0, W, 0.5, l, '#d9dbdc').box(0, 3.8, z0, W - 0.4, 0.3, l, '#a9acaf', { tx: 0.2 });
  for (const z of [-L / 4 + z0, L / 4 + z0]) b.box(0, 0.65, z, W + 0.05, 2.45, 1.4, '#7c8085');
  if (cab) {
    b.box(0, 0.3, -L / 2 + 1.2, W * 0.9, 1.8, 2.4, '#d9dbdc', { tz: 0.6, dz: 0.2 }).box(0, 2.1, -L / 2 + 1.5, W - 0.2, 1.55, 1.8, '#15191d', { tz: 0.7, dz: 0.45 });
    b.box(0, 3.65, -L / 2 + 1.6, W - 0.3, 0.3, 1.6, '#d9dbdc', { tz: 0.4 });
    for (const x of [-0.95, 0.95]) b.box(x, 1.25, -L / 2 + 0.1, 0.3, 0.2, 0.1, '#fff', { glow: 2 });
  }
  return b;
}
function bus(l: number, artic: boolean, tint: number) {
  const b = new B(), seg = artic ? [[-l * 0.21, l * 0.56], [l * 0.295, l * 0.39]] : [[0, l]]; if (artic) b.box(0, 0.6, l * 0.085, 2.3, 2.4, 1.2, '#333');
  for (const [z, L] of seg) { b.box(0, 0.25, z, 2.45, 0.75, L * 0.98, dark); b.box(0, 0.7, z, 2.55, 2.25, L, white, { tint: 0 }); b.box(0, 0.75, z, 2.6, 0.62, L * 1.002, '#ffffff', { tint }); b.box(0, 1.55, z, 2.6, 0.95, L * 0.96, glass, { glow: 1 }); b.box(0, 2.95, z, 2.4, 0.22, L * 0.94, '#ffffff', { tint: tint * 0.8, tx: 0.15 }); b.box(0, 3.15, z + L * 0.12, 1.5, 0.28, L * 0.2, '#8a8d8f'); }
  b.box(0, 1.35, -l / 2 - 0.03, 2.3, 1.35, 0.08, glass); b.box(0, 2.6, -l / 2 - 0.05, 1.7, 0.28, 0.08, '#f5a623', { glow: 1 }); for (const s of [-0.9, 0.9]) b.box(s, 0.75, -l / 2 - 0.05, 0.35, 0.25, 0.1, '#fff', { glow: 2 }).box(s, 0.9, l / 2 + 0.05, 0.3, 0.35, 0.1, '#a00', { glow: 3 }); return b;
}
/** An aircraft built to its class's dimensions (aircraft.ts): fuselage (with a double deck or the 747's upper deck), swept
 *  and tapered wings with their wingtips, engines under the wings, on the rear fuselage or in the tail, propellers with
 *  their blades, and a low or T tail. Forward is -Z; origin on the ground under its middle. */
function plane(a: AircraftSpec) {
  const b = new B(), sq = a.squash ?? 1, r = a.r, L = a.L, gear = Math.max(0.9, r * 0.55), y = gear + r * sq, rv = r * sq;
  const zN = -L / 2, zT = L / 2, tl = Math.min(L * 0.3, r * 3.8), nose = r * 1.9, seg = 12, belly = '#c9cdd0', metal = '#cdd1d4', nac = '#d9dcdf', T = (deg: number) => Math.tan((deg * Math.PI) / 180);
  // fuselage: nose, cabin, tail cone rising to the tail; cockpit glass on top of the nose, a row of lit windows each side (two on a double deck)
  const decks = sq > 1.1 ? [1, 2, seg - 3, seg - 2] : [2, seg - 3];
  b.tube(0, [[zN, r * 0.06, y - rv * 0.25, sq], [zN + nose * 0.18, r * 0.5, y - rv * 0.12, sq], [zN + nose * 0.5, r * 0.82, y - rv * 0.03, sq], [zN + nose, r, y, sq], [zT - tl, r, y, sq], [zT - tl * 0.45, r * 0.6, y + rv * 0.3, sq], [zT, r * 0.12, y + rv * 0.62, sq]], seg,
    (i, j) => (i === 1 && (j === 0 || j === seg - 1) ? glass : j >= 5 && j <= 6 ? belly : white), { tint: (i) => (i >= 5 ? 0.9 : 0), glow: (i, j) => (i === 3 && decks.includes(j) ? 1 : 0) });
  if (a.hump) { // the 747's upper deck, from behind the cockpit to a third of the way back
    const zs = zN + nose * 0.35, ze = zN + a.hump * L, rh = r * 0.74, yc = y + rv * 0.72;   // its roof about 1.5 m above the main deck's
    b.tube(0, [[zs, rh * 0.1, y + rv * 0.62], [zs + nose * 0.6, rh * 0.85, yc], [ze - r * 1.6, rh, yc], [ze, rh * 0.15, y + rv * 0.9]], 10, (i, j) => (i === 0 && (j === 0 || j === 9) ? glass : white), { glow: (i, j) => (i === 2 && (j === 2 || j === 7) ? 1 : 0) });
  }
  // wings
  const semi = a.span / 2, wy = a.wing === 'high' ? y + rv * 0.82 : y - rv * 0.55, dih = a.wing === 'high' ? -1 : 5, zW = -L * 0.1, le = T(a.sweep + (a.sweep ? 3 : 0)), ct = a.chord * a.taper, ty = wy + semi * T(dih), tLE = zW + semi * le;
  const at = (f: number) => ({ y: wy + semi * f * T(dih), le: zW + semi * f * le, c: a.chord + (ct - a.chord) * f });
  for (const s of [-1, 1]) {
    const W = [[0, wy, zW], [0, wy, zW + a.chord], [s * semi, ty, tLE + ct], [s * semi, ty, tLE]];
    b.flat(s > 0 ? W : [W[0], W[3], W[2], W[1]], Math.max(0.15, r * 0.1), metal);
    if (a.tips === 'winglet') { const h = a.span * 0.035; b.fin([[s * semi, ty, tLE], [s * semi, ty + h, tLE + ct * 0.5 + h * 0.5], [s * semi, ty + h, tLE + ct * 0.85 + h * 0.5], [s * semi, ty, tLE + ct]], white, 1); }
    b.box(s * semi, ty + 0.05, tLE + ct * 0.4, 0.4, 0.4, 0.7, '#fff', { glow: s < 0 ? 4 : 5 });
    // engines
    for (const f of a.mount === 'rear' ? [] : a.at) {
      const st = at(f), ex = s * semi * f, d = a.d;
      if (a.props) {
        const ny = a.wing === 'high' ? st.y - d * 0.15 : st.y + d * 0.25, zf = st.le - a.nl * 0.35;
        b.tube(ex, [[zf, d * 0.28, ny], [zf + a.nl * 0.15, d * 0.5, ny], [zf + a.nl * 0.7, d * 0.48, ny], [zf + a.nl, d * 0.15, ny]], 10, nac);
        b.tube(ex, [[zf - d * 0.6, 0.05, ny], [zf, d * 0.3, ny]], 8, dark);
        const n = a.blades ?? 4, R = (a.propD ?? 2) / 2, w = R * 0.11, zp = zf - d * 0.2;
        for (let k = 0; k < n; k++) {
          const q = (k / n) * Math.PI * 2 + 0.3, ux = Math.cos(q), uy = Math.sin(q), px = -uy, py = ux, P = (rr: number, ww: number) => [ex + ux * rr + px * ww, ny + uy * rr + py * ww, zp];
          b.fin([P(d * 0.25, -w / 2), P(R, -w * 0.3), P(R, w * 0.3), P(d * 0.25, w / 2)], '#3a3d40');
        }
      } else {
        const ny = st.y - d * 0.62, zf = st.le - a.nl * 0.55;
        b.tube(ex, [[zf, d * 0.45, ny], [zf + a.nl * 0.12, d * 0.5, ny], [zf + a.nl * 0.6, d * 0.46, ny], [zf + a.nl, d * 0.22, ny]], 12, nac);
        b.tube(ex, [[zf + 0.02, d * 0.44, ny], [zf + a.nl * 0.12, d * 0.08, ny]], 10, dark);
        b.box(ex, ny + d * 0.3, zf + a.nl * 0.55, Math.max(0.2, d * 0.14), st.y - ny - d * 0.3 + 0.1, a.nl * 0.75, metal, { tz: a.nl * 0.15 });
      }
    }
    if (a.mount === 'rear') { // on the rear fuselage, either side
      const d = a.d, ex = s * (r + d * 0.62), ny = y + rv * 0.35, zf = zT - tl - a.nl * 0.5;
      b.tube(ex, [[zf, d * 0.45, ny], [zf + a.nl * 0.12, d * 0.5, ny], [zf + a.nl * 0.6, d * 0.46, ny], [zf + a.nl, d * 0.24, ny]], 10, nac);
      b.tube(ex, [[zf + 0.02, d * 0.44, ny], [zf + a.nl * 0.12, d * 0.08, ny]], 8, dark);
      b.box(s * (r * 0.85 + d * 0.06), ny - d * 0.12, zf + a.nl * 0.5, r * 0.3 + d * 0.3, d * 0.24, a.nl * 0.5, metal);
    }
  }
  // the tail: a third engine at the fin's foot (trijet), the fin, the tailplane low or on top of the fin (T tail)
  let fb = y + rv * 0.75;
  if (a.mount === 'trijet') { const d = a.d, ny = y + rv * 1.0, zf = zT - tl - a.nl * 0.1; b.tube(0, [[zf, d * 0.45, ny], [zf + a.nl * 0.12, d * 0.5, ny], [zf + a.nl * 0.75, d * 0.47, ny], [zf + a.nl, d * 0.3, ny]], 12, nac); b.tube(0, [[zf + 0.02, d * 0.44, ny], [zf + a.nl * 0.12, d * 0.08, ny]], 10, dark); fb = ny + d * 0.4; }
  const fc = Math.min(L * 0.17, tl * 1.25), zr = zT - fc - r * 0.15, fs = a.props ? 0.45 : 0.7, ftop = zr + a.fin * fs;
  b.fin([[0, fb, zr], [0, fb + a.fin, ftop], [0, fb + a.fin, ftop + fc * 0.45], [0, fb, zr + fc]], white, 1);
  const ts = a.tailSpan / 2, hT = a.tail === 'T', hy = hT ? fb + a.fin * 0.97 : y + rv * 0.25, hz = hT ? ftop : zT - tl * 0.95, hc = hT ? fc * 0.45 : fc * 0.75, hle = T(a.props ? 8 : 32);
  for (const s of [-1, 1]) { const H = [[0, hy, hz], [0, hy, hz + hc], [s * ts, hy, hz + ts * hle + hc * 0.45], [s * ts, hy, hz + ts * hle]]; b.flat(s > 0 ? H : [H[0], H[3], H[2], H[1]], Math.max(0.1, r * 0.08), metal); }
  // lights: beacons above and below, landing light at the nose
  b.box(0, y - rv - 0.15, 0, 0.5, 0.3, 0.8, '#f33', { glow: 6 }).box(0, y + rv, -L * 0.05, 0.4, 0.3, 0.6, '#fff', { glow: 6 }); b.box(0, y - rv * 0.3, zN + 0.4, r * 0.5, 0.3, 0.4, '#fff', { glow: 2 });
  return b;
}
function hull(b: B, L: number, W: number, H: number, hex: string, tint = 0, bow = 0.28) { const k = new THREE.Color(hex), c = [k.r, k.g, k.b], st = L / 2, n = 6, rail: number[][] = []; for (let i = 0; i <= n; i++) { const t = i / n; rail.push([(W / 2) * Math.sqrt(1 - (1 - t) ** 2), H * (1 + 0.28 * (1 - t) ** 2), -L / 2 + t * L * bow]); } rail.push([W / 2, H, st]); for (let i = 0; i < rail.length - 1; i++) { const [a, d] = [rail[i], rail[i + 1]], lo = (q: number[]) => [q[0] * 0.8, -1.5, q[2] + (q[2] < -L / 2 + L * bow ? L * 0.02 : 0)]; b.quad(a, d, lo(d), lo(a), c, tint); const m = (q: number[]) => [-q[0], q[1], q[2]]; b.quad(m(d), m(a), m(lo(a)), m(lo(d)), c, tint); b.quad(a, m(a), m(d), d, [0.42, 0.38, 0.33], 0); } b.quad([W / 2, H, st], [-W / 2, H, st], [-W * 0.4, -1.5, st], [W * 0.4, -1.5, st], c, tint); }
function ferry() { const b = new B(); for (const s of [-2.9, 2.9]) b.box(s, -1, 0, 2, 2.6, 30, '#1f3d63', { tz: 0.6 }); b.box(0, 1.2, 0.5, 8.6, 0.7, 29, '#e9e7e0', { tz: -0.4 }); b.box(0, 1.9, 1.5, 7.8, 2.5, 22, '#f3f1ea', { tint: 0.0 }); b.box(0, 2.5, 1.5, 7.9, 1.1, 20.5, glass, { glow: 1 }); b.box(0, 4.4, 3, 6.8, 0.3, 18, '#ffffff', { tint: 1 }); b.box(0, 4.7, -3.2, 5.2, 2.1, 6, '#f3f1ea', { tz: 0.5, tx: 0.2 }); b.box(0, 5.3, -3.4, 5.3, 1, 5.6, glass, { glow: 1 }); b.box(0, 6.8, -2.5, 0.25, 3, 0.25, '#ddd').box(0, 9.6, -2.5, 0.5, 0.4, 0.5, '#fff', { glow: 6 }); b.box(-4.2, 2.6, -10, 0.4, 0.4, 0.6, '#f00', { glow: 4 }).box(4.2, 2.6, -10, 0.4, 0.4, 0.6, '#0f0', { glow: 5 }); return b; }
function container() { const b = new B(), L = 100; hull(b, L, 15, 5, '#27374a', 0.5); const pal = ['#9a4434', '#35627f', '#c08a3a', '#4b7256', '#7d8387', '#a8a294', '#5d3f55']; let k = 0; for (let z = -34; z < 34; z += 6.2) for (let x = -5.2; x <= 5.3; x += 2.6) { const h = 2 + ((k * 7) % 4); for (let y = 0; y < h; y++) b.box(x, 5 + y * 1.35, z, 2.4, 1.25, 5.6, pal[(k * 5 + y * 3) % pal.length]); k++; } b.box(0, 5, 40, 13, 12, 5, '#efeadf').box(0, 14, 39.6, 14.5, 1.6, 5, glass, { glow: 7 }); b.box(0, 17, 41, 2.6, 4, 2.6, '#27374a', { tint: 1 }); b.box(0, 8, -46, 0.4, 4, 0.4, '#ddd').box(0, 12, -46, 0.8, 0.8, 0.8, '#fff', { glow: 6 }); return b; }
/** A Great Lakes bulk carrier (a laker): long and low, a row of hatch covers, her bridge and engine house at the stern, and a
 *  self-unloading boom along the deck. Forward is -Z. */
function bulk() {
  const b = new B(), L = 100; hull(b, L, 14, 5, '#2e3238', 0.45, 0.18);
  for (let z = -38; z < 30; z += 7) b.box(0, 5, z, 10.5, 0.9, 5.6, '#6e7a72');                         // hatch covers
  b.box(0, 5, -45, 12, 2.4, 6, '#2e3238', { tz: 0.6 });                                               // forecastle
  for (let k = 0; k < 4; k++) b.box(0, 5 + k * 2.6, 40 - k * 0.6, 12.5 - k * 1.2, 2.6, 10 - k * 1.4, '#f0eee8'); // the house, stepping back
  b.box(0, 9, 37, 12.6, 1.1, 1.6, glass, { glow: 1 }).box(0, 14.2, 37.6, 8.4, 1.1, 1.2, glass, { glow: 1 }); // bridge windows
  b.box(0, 15.4, 44, 2.6, 4.2, 3.2, '#2e3238');                                                       // funnel
  b.box(0, 6.6, -4, 1.6, 1.6, 64, '#8a8c88').box(0, 6.4, 27.5, 2.4, 7, 2.4, '#8a8c88');               // unloading boom and its mast
  b.box(-5.6, 6.5, 44, 0.3, 0.3, 0.3, '#a00', { glow: 3 }).box(5.6, 6.5, 44, 0.3, 0.3, 0.3, '#0a0', { glow: 3 });
  return b;
}
function tanker() { const b = new B(); hull(b, 100, 16, 5, '#5c2b26', 0.4); b.box(0, 5.3, -6, 13, 0.6, 72, '#7c4a3d'); b.box(0, 5.9, -6, 1.2, 1, 70, '#8d8d86'); for (let z = -38; z < 28; z += 11) b.box(0, 5.8, z, 11, 0.5, 0.7, '#8d8d86'); b.box(0, 5, 38, 13.5, 10, 8, '#efeadf').box(0, 12.6, 37.4, 15, 1.6, 8, glass, { glow: 7 }); b.box(0, 15, 41, 2.6, 3.4, 2.6, '#333', { tint: 0.7 }); b.box(0, 6, -44, 0.4, 5, 0.4, '#ddd').box(0, 11, -44, 0.8, 0.8, 0.8, '#fff', { glow: 6 }); return b; }
function cruise() { const b = new B(); hull(b, 100, 13, 5, '#f4f3ee'); for (let i = 0; i < 6; i++) { b.box(0, 5 + i * 1.9, 2 + i * 0.6, 12.2 - i * 0.25, 1.9, 80 - i * 3.5, '#f7f5ef'); b.box(0, 5.6 + i * 1.9, 2 + i * 0.6, 12.4 - i * 0.25, 0.75, 78 - i * 3.5, glass, { glow: 7 }); } b.box(0, 16.4, 18, 4, 4.6, 7, '#2f5d8c', { tint: 1, tz: 1 }); b.box(0, 16.4, -20, 8, 0.4, 26, '#5fb2c2'); return b; }
function tug() { const b = new B(); hull(b, 28, 10, 3.2, '#23262b', 0.2); b.box(0, 3.2, 0, 7, 3, 12, '#a33f2c', { tint: 0.5 }).box(0, 6.2, -2, 5, 2.8, 5.5, '#efe9dc').box(0, 7, -2, 5.1, 1.1, 5.2, glass, { glow: 1 }).box(0, 6, 4, 2, 4, 2, '#23262b'); b.box(0, 9, -1, 0.3, 4, 0.3, '#ddd').box(0, 13, -1, 0.6, 0.6, 0.6, '#fff', { glow: 6 }); return b; }
function sail() { const b = new B(); hull(b, 14, 4, 1.3, '#f2efe6'); b.box(0, 1.3, 1, 2.4, 0.8, 5, '#d8c9a8'); b.box(0, 1.3, -0.6, 0.25, 17, 0.25, '#ddd'); b.fin([[0.05, 2.6, 0], [0.05, 17.5, -0.4], [0.5, 2.6, 6.2]], '#f7f4ea', 0); b.fin([[-0.05, 16, -0.8], [-0.4, 1.8, -6.4], [-0.1, 2.2, -0.8]], '#f1ede0', 0.25); return b; }
function boat() { const b = new B(); hull(b, 20, 6, 2, '#f0ede4', 0.35); b.box(0, 2, 1, 4.2, 2.2, 8, '#f4f1e9').box(0, 2.7, 0.8, 4.3, 0.9, 7.6, glass, { glow: 1 }).box(0, 4.2, 1.6, 3, 1.2, 4, '#e6e2d6'); b.box(0, 5.4, 1, 0.2, 2.2, 0.2, '#ddd').box(0, 7.5, 1, 0.5, 0.5, 0.5, '#fff', { glow: 6 }); return b; }
function fishing() { const b = new B(); hull(b, 24, 7, 2.6, '#2d5f6e', 0.3); b.box(0, 2.6, -4, 4.6, 3.4, 6, '#efe9dc').box(0, 4.2, -4.2, 4.7, 1.1, 5.7, glass, { glow: 1 }); for (const s of [-2.4, 2.4]) b.box(s, 2.6, 6, 0.3, 8, 0.3, '#c9b27a'); b.box(0, 10.2, 6, 5.2, 0.3, 0.3, '#c9b27a'); b.box(0, 6, -4, 0.25, 6, 0.25, '#ddd').box(0, 12, -4, 0.6, 0.6, 0.6, '#fff', { glow: 6 }); return b; }
function heli() { const b = new B(); b.tube(0, [[-5, 0.2, 2], [-4, 1.1, 2.1], [-1.5, 1.5, 2.4], [1.5, 1.3, 2.5], [3, 0.5, 2.9], [8, 0.18, 3.2]], 8, (i) => (i === 1 ? glass : '#e7e4dc'), { tint: (i) => (i > 2 ? 0.8 : 0.2) }); b.fin([[0, 3.1, 6.8], [0, 4.8, 8], [0, 4.8, 8.6], [0, 2.8, 8.2]], '#ddd', 1); b.box(0, 3.8, 0, 0.4, 0.8, 0.4, dark); b.box(0, 4.5, 0, 0.35, 0.1, 13.5, '#50555a').box(0, 4.5, 0, 13.5, 0.1, 0.35, '#50555a'); for (const s of [-1.1, 1.1]) b.box(s, 0.2, -0.5, 0.2, 0.2, 5.5, dark).box(s, 0.3, -1.5, 0.15, 0.9, 0.15, dark).box(s, 0.3, 1, 0.15, 0.9, 0.15, dark); b.box(0, 1.1, 0, 0.5, 0.3, 0.5, '#f33', { glow: 6 }); return b; }
function ga() { const b = new B(); b.tube(0, [[-4, 0.25, 1.4], [-3.6, 0.6, 1.5], [-1, 0.75, 1.8], [1, 0.55, 1.8], [4.2, 0.14, 1.9]], 7, white, { tint: (i) => (i > 1 ? 0.5 : 0) }); for (const s of [-1, 1]) b.flat(s > 0 ? [[0, 2.5, -1.3], [0, 2.5, 0.3], [5.4, 2.7, 0.2], [5.4, 2.7, -1]] : [[0, 2.5, -1.3], [-5.4, 2.7, -1], [-5.4, 2.7, 0.2], [0, 2.5, 0.3]], 0.15, '#e8e6df'); b.flat([[-1.7, 2, 3.4], [-1.7, 2, 4.2], [1.7, 2, 4.2], [1.7, 2, 3.4]], 0.1, '#e8e6df'); b.fin([[0, 1.9, 3], [0, 3.4, 4], [0, 3.4, 4.4], [0, 1.9, 4.3]], white, 1); b.box(0, 1.35, -4.1, 1.9, 0.1, 0.1, dark); b.box(0, 2.8, 0, 0.3, 0.2, 0.3, '#f33', { glow: 6 }); return b; }
/** Toronto Fire's red trucks, about 10 m long, with a light bar on the cab and flashers at the back. */
function firetruck(kind: 'pumper' | 'aerial' | 'rescue' | 'command') {
  const b = new B(), red = '#b5171e';
  if (kind === 'command') {
    b.box(0, 0.35, 0, 2, 1.1, 5, red).box(0, 1.45, 0.3, 1.9, 0.6, 3.2, glass, { glow: 1 }).box(0, 2.05, 0.3, 1.9, 0.08, 3.2, red);
    b.box(-0.45, 2.13, -0.3, 0.8, 0.16, 0.3, '#f22', { glow: 8 }).box(0.45, 2.13, -0.3, 0.8, 0.16, 0.3, '#fff', { glow: 9 });
    for (const s of [-0.7, 0.7]) b.box(s, 0.8, -2.52, 0.3, 0.15, 0.05, '#fff', { glow: 2 });
    return b;
  }
  const L = kind === 'aerial' ? 11.5 : 9.6, H = kind === 'rescue' ? 2.6 : 2.2;
  b.box(0, 0.25, 0, 2.3, 0.6, L, dark);
  b.box(0, 0.75, -L / 2 + 1.3, 2.5, 2.3, 2.6, red).box(0, 1.95, -L / 2 + 0.05, 2.3, 0.9, 0.12, glass, { glow: 1 });
  b.box(0, 0.75, 1.3, 2.5, H, L - 2.6, red).box(0, 1.35, 1.3, 2.54, 0.22, L - 2.6, white);
  for (const s of [-0.75, 0.75]) b.box(s, 1.1, -L / 2 - 0.02, 0.35, 0.2, 0.06, '#fff', { glow: 2 });
  b.box(-0.55, 3.07, -L / 2 + 1.3, 0.95, 0.2, 0.4, '#f22', { glow: 8 }).box(0.55, 3.07, -L / 2 + 1.3, 0.95, 0.2, 0.4, '#fff', { glow: 9 });
  for (const s of [-1.1, 1.1]) b.box(s, 0.75 + H - 0.5, L / 2 - 0.1, 0.25, 0.3, 0.2, '#f22', { glow: s < 0 ? 8 : 9 });
  if (kind === 'aerial') { b.box(0, 0.75 + H, 2.5, 1.2, 0.5, L - 1.5, steel); b.box(0, 0.75 + H + 0.5, 2.5, 1.0, 0.12, L - 2, '#d8d8d2'); }
  return b;
}
export const MODELS: Record<string, { geo: THREE.BufferGeometry; len: number }> = Object.fromEntries(Object.entries({
  subway: [railcar(20, 3, 3.7, '#c9cccd', 'stripe'), 20], trolley: [railcar(21, 2.65, 3.6, '#ffffff', 'full', '#dfe0dc'), 21], coach: [railcar(25.5, 3.1, 4.7, '#b4b8ba', 'stripe'), 25.5],
  loco: [(() => { const b = new B(); b.box(0, 0.4, 0, 2.7, 1, 17.5, dark); b.box(0, 1.3, 0.8, 3.05, 3.1, 16, '#b9b6c2', { tint: 0.55 }); b.box(0, 1.3, -8.2, 3.05, 2.4, 2.4, '#80276C', { tint: 0.6, tz: 0.5, dz: 0.5 }); b.box(0, 3, -7.2, 2.8, 0.9, 1.2, glass); b.box(0, 4.4, 2, 1.8, 0.4, 8, '#6f6f73'); for (const s of [-0.9, 0.9]) b.box(s, 1.6, -9.4, 0.4, 0.3, 0.2, '#fff', { glow: 2 }); return b; })(), 18.5],
  ...Object.fromEntries(FLEX.modules.map(([k, l]) => [k, [flexity(k), l]])),
  freedom: [lrv(20, 2, '#7d8286'), 20], citadis: [lrv(30, 3, '#9a9ea1'), 30],
  rocketcab: [ttcCar(23.2, true, true), 23.2], rocket: [ttcCar(22.4, false, true), 22.4], t1cab: [ttcCar(23, true, false), 23], t1: [ttcCar(23, false, false), 23],
  mp40: [mp40(), 21.5], bilevel: [bilevel(false), 25.9], bilevelcab: [bilevel(true), 25.9], updmu: [updmu(false), 26], updmucab: [updmu(true), 26],
  bus: [bus(12.2, false, 1), 12.2], artic: [bus(18.3, true, 1), 18.3], shuttle: [bus(8, false, 0.9), 8], ferry: [ferry(), 30],
  ...Object.fromEntries(Object.entries(AIRCRAFT).map(([k, a]) => [k, [k === 'ga' ? ga() : k === 'heli' ? heli() : plane(a), a.L]])),
  container: [container(), 100], bulk: [bulk(), 100], tanker: [tanker(), 100], cruise: [cruise(), 100], tug: [tug(), 28], sail: [sail(), 14], boat: [boat(), 20], fishing: [fishing(), 24],
  pumper: [firetruck('pumper'), 9.6], aerial: [firetruck('aerial'), 11.5], rescue: [firetruck('rescue'), 9.6], command: [firetruck('command'), 5],
} as Record<string, [B, number]>).map(([k, [b, l]]) => [k, { geo: b.build(), len: l }]));

const VS = COMMON_VERT + /* glsl */ `attribute vec4 col; attribute float glow; attribute vec3 iTint; attribute vec2 iState; varying vec3 vW; varying vec3 vN; varying vec4 vC; varying float vG; varying vec3 vT; varying vec2 vS;
void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); vC=col; vG=glow; vT=iTint; vS=iState; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FS = COMMON_FRAG + /* glsl */ `varying vec3 vW; varying vec3 vN; varying vec4 vC; varying float vG; varying vec3 vT; varying vec2 vS; uniform float uGhost;
void main(){ vec3 N=normalize(vN); vec3 alb=mix(vC.rgb,vC.rgb*vT,vC.a); float g=floor(vG+.5); vec3 c=lit(alb,N,vW,mix(.7,1.,N.y*.5+.5)); vec3 V=normalize(cameraPosition-vW); vec3 R=reflect(-V,N); c+=sky(vec3(R.x,abs(R.y),R.z))*(g==1.?.28:.05)*pow(1.-max(dot(N,V),0.),2.)+uSunCol*pow(max(dot(R,uSunDir),0.),40.)*.12;
  c+=vT*vC.a*.10*(uSkyCol+.05); float L=uLamps; if(g==1.) c+=vec3(1.,.80,.50)*L*1.35; else if(g==7.) c+=vec3(1.,.78,.48)*L*1.5; else if(g==2.) c+=vec3(1.,.95,.82)*(L*7.+.25); else if(g==3.) c+=vec3(1.,.05,.02)*(L*3.+.1); else if(g==4.) c+=vec3(1.,.05,.04)*(L*6.+.3); else if(g==5.) c+=vec3(.1,1.,.3)*(L*5.+.3); else if(g==6.){ float s=smoothstep(.9,1.,sin(uTime*5.+vS.x*40.)); c+=vec3(1.,.9,.85)*s*(L*14.+2.); } else if(g>7.5){ float s=step(0.,sin(uTime*13.+vS.x*40.)*(g>8.5?-1.:1.)); c+=(g>8.5?vec3(1.,.95,.9):vec3(1.,.06,.04))*s*(L*12.+3.); }
  c+=alb*L*.10*vC.a*vT; c+=(vec3(1.,.90,.62)*.9+c*.25)*vS.y*pow(1.-max(dot(N,V),0.),2.2);
  if(uGhost>.5){ float f=pow(1.-max(dot(N,V),0.),1.4); gl_FragColor=vec4(vT*(.40+.7*f)*(1.+uLamps*.35+uXray*1.4),(.26+.4*f)*(1.+uXray)); return; }
  gl_FragColor=vec4(fog(c,vW,cameraPosition),1.); }`;
export const vehicleMat = new THREE.ShaderMaterial({ uniforms: { ...U, uGhost: { value: 0 } }, vertexShader: VS, fragmentShader: FS });
export const ghostMat = new THREE.ShaderMaterial({ uniforms: { ...U, uGhost: { value: 1 } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthTest: false, depthWrite: false, blending: THREE.NormalBlending });
export const vehicleDepth = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'void main(){}', colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });

/** One GPU-instanced batch per miniature. */
export class Batch {
  mesh: THREE.InstancedMesh; n = 0; private tint: THREE.InstancedBufferAttribute; private state: THREE.InstancedBufferAttribute; cap: number;
  constructor(private geo: THREE.BufferGeometry, private ghost: boolean, private parent: THREE.Group, private reg: (o: THREE.Object3D) => void, cap = 32) { this.cap = cap; this.mesh = null!; this.tint = null!; this.state = null!; this.make(); }
  private make() {
    const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'col', 'glow']) g.setAttribute(k, this.geo.getAttribute(k)); this.tint = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3); this.state = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 2), 2); g.setAttribute('iTint', this.tint); g.setAttribute('iState', this.state);
    const m = new THREE.InstancedMesh(g, this.ghost ? ghostMat : vehicleMat, this.cap); m.frustumCulled = false; m.renderOrder = this.ghost ? 40 : 10; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.userData.depth = vehicleDepth; m.matrixAutoUpdate = false; if (this.mesh) { (m.instanceMatrix.array as Float32Array).set(this.mesh.instanceMatrix.array as Float32Array); this.parent.remove(this.mesh); this.mesh.dispose(); } this.mesh = m; this.parent.add(m); if (!this.ghost) this.reg(m);
  }
  add(m: THREE.Matrix4, c: THREE.Color, seed: number, sel: number) {
    if (this.n >= this.cap) { const t = this.tint.array.slice(0), s = this.state.array.slice(0); this.cap *= 2; this.make(); (this.tint.array as Float32Array).set(t); (this.state.array as Float32Array).set(s); }
    m.toArray(this.mesh.instanceMatrix.array as Float32Array, this.n * 16); const i = this.n++; this.tint.setXYZ(i, c.r, c.g, c.b); this.state.setXY(i, seed, sel);
  }
  flush() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (this.n) { for (const a of [m.instanceMatrix, this.tint, this.state]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } } this.n = 0; }
}
