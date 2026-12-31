/** For each corner, the first corner with the same position and marks. One table of numbers for the whole tile: text keys for every corner took hundreds of megabytes while a tile was read, more than a phone gives a page. */
export function weld(p: ArrayLike<number>, a: ArrayLike<number>, marks: number[]): Int32Array {
  const n = p.length / 4, out = new Int32Array(n); let size = 16; while (size < n * 2) size *= 2; const table = new Int32Array(size).fill(-1), k = marks.length;
  for (let i = 0; i < n; i++) {
    const o = i * 4, x = p[o], y = p[o + 1], z = p[o + 2]; let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0; for (let m = 0; m < k; m++) h = (Math.imul(h, 31) + a[o + marks[m]]) | 0; h ^= h >>> 15;
    for (let s = h & (size - 1); ; s = (s + 1) & (size - 1)) {
      const j = table[s]; if (j < 0) { table[s] = i; out[i] = i; break; } const q = j * 4; let same = p[q] === x && p[q + 1] === y && p[q + 2] === z; for (let m = 0; same && m < k; m++) same = a[q + marks[m]] === a[o + marks[m]]; if (same) { out[i] = j; break; }
    }
  }
  return out;
}
