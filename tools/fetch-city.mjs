// Fetch the published Toronto map data (from the reference site) into web/public/city. The result is cached by the workflow,
// so this runs once per map version. Set CITY_FROM to point somewhere else.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
const FROM = (process.env.CITY_FROM ?? 'https://living-toronto.verto.ca').replace(/\/$/, '') + '/city/', OUT = 'web/public/city';
async function get(path, required = false) {
  const file = join(OUT, path);
  for (let i = 0; i < 4; i++) {
    const r = await fetch(FROM + path).catch(() => null);
    if (r?.ok) { const b = Buffer.from(await r.arrayBuffer()); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, b); return b; }
    if (r?.status === 404) break;
    await new Promise((ok) => setTimeout(ok, 2000 * (i + 1)));
  }
  if (required) throw new Error('could not fetch ' + path);
  return null;
}
const json = (b) => (b ? JSON.parse(b.toString()) : null);
async function all(paths, required) { let i = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (i < paths.length) await get(paths[i++], required); })); }
if (!existsSync(join(OUT, 'done'))) {
  const meta = json(await get('meta.json', true));
  await all(['height.bin', 'shore.bin', 'places.json', 'shapes.json'], true);
  await all(Object.entries(meta.tiles).flatMap(([k, l]) => l.map(([x, y]) => `${k}/${x}_${y}.bin`)), true);
  await get('tracks.json');
  if (json(await get('r/meta.json'))) { await get('r/wiki.json'); await all((meta.tiles.b ?? []).map(([x, y]) => `r/${x}_${y}.json`)); }
  for (const o of json(await get('o/meta.json'))?.overlays ?? []) await get(`o/${o.id}.json`);
  if (json(await get('future/meta.json'))) await get('future/mesh.bin');
  await get('tours/tours.json'); await get('past/maps.json');
  writeFileSync(join(OUT, 'done'), meta.v ?? meta.built);
}
console.log('map data ready');
