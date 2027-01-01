// After vite build: the map and its data go under map/, the locked front page and the encrypted data at the top.
import { cpSync, mkdirSync, renameSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { packHeight } from './height.mjs';
mkdirSync('dist/map', { recursive: true });
for (const f of readdirSync('dist')) if (f !== 'map') renameSync('dist/' + f, 'dist/map/' + f);
cpSync('web/public/city', 'dist/map/city', { recursive: true });
// The ground heights are most of the first download: repack them smaller.
{ const f = 'dist/map/city/height.bin', b = readFileSync(f); writeFileSync(f, packHeight(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b, JSON.parse(readFileSync('dist/map/city/meta.json', 'utf8')))); }
// The host sends .bin files uncompressed, five to eight times their packed size. Pack them here; the map opens them itself (web/src/unpack.ts).
let packed = 0;
for (const f of readdirSync('dist/map/city', { recursive: true })) if (String(f).endsWith('.bin')) { const p = 'dist/map/city/' + f, b = readFileSync(p); if (b[0] !== 0x1f || b[1] !== 0x8b) { writeFileSync(p, gzipSync(b, { level: 9 })); packed++; } }
console.log('packed', packed, 'map files');
cpSync('site/index.html', 'dist/index.html'); cpSync('site/live.js', 'dist/live.js'); cpSync('site/events.json', 'dist/events.json');
cpSync('LICENSE', 'dist/LICENSE.txt');
if (!existsSync('private.enc')) throw new Error('private.enc is missing: make it with make-password.html first');
cpSync('private.enc', 'dist/private.enc');
