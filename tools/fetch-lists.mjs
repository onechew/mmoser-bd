// The three small lists the live server needs to relay building photos, tour media and old maps.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const FROM = (process.env.CITY_FROM ?? 'https://living-toronto.verto.ca').replace(/\/$/, '') + '/city/';
for (const path of ['r/wiki.json', 'past/maps.json', 'tours/tours.json']) {
  try {
    const r = await fetch(FROM + path); if (!r.ok) throw new Error(String(r.status));
    const file = join('web/public/city', path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  } catch (e) { console.warn('skipped', path, String(e)); }
}
