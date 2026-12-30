// Repack the ground heights for the web: exact within 9 km of the centre, half-metre steps to 20 km and metre steps beyond, where nobody can tell. Less than half the download.
export function packHeight(raw, m) {
  if (raw.readUInt32BE(0) === 0x4c424833) return raw;
  const w = m.gw, h = m.gh, n = w * h; let H;
  if (raw.readUInt32BE(0) === 0x4c424832) {   // the bake's own packing: steps of steps
    H = new Int16Array(n); let v = 0; for (let i = 0; i < n; i++) { const u = raw[4 + i] | (raw[4 + n + i] << 8); v = (v + ((u >>> 1) ^ -(u & 1))) | 0; H[i] = v; }
    for (let r = 0; r < h; r++) { let t = 0; for (let i = r * w, e = i + w; i < e; i++) { t = (t + H[i]) | 0; H[i] = t; } }
  } else H = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + n * 2));
  const Q = new Int16Array(n), o = Buffer.alloc(4 + n * 2); o.writeUInt32BE(0x4c424833, 0);
  for (let r = 0, i = 0; r < h; r++) for (let c = 0; c < w; c++, i++) {
    const d = Math.hypot(m.gx0 + c * m.cell, m.gn0 + r * m.cell), q = d < 9000 ? 1 : d < 20000 ? 8 : 16; Q[i] = Math.round(H[i] / q) * q;
    const v = Q[i] - (r ? (c ? Q[i - 1] + Q[i - w] - Q[i - w - 1] : Q[i - w]) : c ? Q[i - 1] : 0), u = ((v << 1) ^ (v >> 31)) & 0xffff;
    o[4 + i] = u & 255; o[4 + n + i] = u >> 8;
  }
  return o;
}
