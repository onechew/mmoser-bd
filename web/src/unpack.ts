/** The bytes of a map file. Published files are gzipped (the host sends .bin files as they are), so they are opened here; a file that is already open passes straight through. */
export async function unpack(r: Response): Promise<ArrayBuffer> {
  const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, Math.min(3, b.byteLength));
  if (h[0] !== 0x1f || h[1] !== 0x8b || h[2] !== 8) return b;
  if (typeof DecompressionStream === 'function') return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js'), u = gunzipSync(new Uint8Array(b));
  return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
}
