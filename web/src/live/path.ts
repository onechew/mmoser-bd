/** A polyline of x, z, y, u (u = 1 underground) with arc length, for things that run along a line. y = -1 means at ground level. */
export class Path {
  s: Float32Array; len: number; n: number;
  constructor(public p: Float32Array, public dir = -1, public closed = false) { this.n = p.length / 4; this.s = new Float32Array(this.n); for (let i = 1; i < this.n; i++) this.s[i] = this.s[i - 1] + Math.hypot(p[i * 4] - p[i * 4 - 4], p[i * 4 + 1] - p[i * 4 - 3]); this.len = this.s[this.n - 1]; }
  at(s: number, o: { x: number; y: number; z: number; tx: number; tz: number; u: number }) {
    s = Math.min(this.len, Math.max(0, s)); let a = 0, b = this.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (this.s[m] <= s) a = m; else b = m; }
    const L = this.s[b] - this.s[a] || 1, t = (s - this.s[a]) / L, p = this.p, i = a * 4, j = b * 4; o.x = p[i] + (p[j] - p[i]) * t; o.z = p[i + 1] + (p[j + 1] - p[i + 1]) * t; o.y = p[i + 2] < 0 && p[i + 2] === -1 ? -1 : p[j + 2] === -1 ? -1 : p[i + 2] + (p[j + 2] - p[i + 2]) * t; o.tx = (p[j] - p[i]) / L; o.tz = (p[j + 1] - p[i + 1]) / L; o.u = t < 0.5 ? p[i + 3] : p[j + 3]; return o;
  }
  project(x: number, z: number, hint = -1): [number, number] { let bd = Infinity, bs = 0; const p = this.p; for (let i = 0; i < this.n - 1; i++) { const ax = p[i * 4], az = p[i * 4 + 1], dx = p[i * 4 + 4] - ax, dz = p[i * 4 + 5] - az, l2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), ex = ax + dx * t - x, ez = az + dz * t - z, s = this.s[i] + Math.sqrt(l2) * t; let d = ex * ex + ez * ez; if (hint >= 0) d += Math.min(400, Math.abs(s - hint)) * 4; if (d < bd) { bd = d; bs = s; } } return [bs, Math.sqrt(bd)]; }
}
