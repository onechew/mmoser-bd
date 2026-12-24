// After vite build: the map and its data go under map/, the locked front page and the encrypted data at the top.
import { cpSync, mkdirSync, renameSync, existsSync, readdirSync } from 'node:fs';
mkdirSync('dist/map', { recursive: true });
for (const f of readdirSync('dist')) if (f !== 'map') renameSync('dist/' + f, 'dist/map/' + f);
cpSync('web/public/city', 'dist/map/city', { recursive: true });
cpSync('site/index.html', 'dist/index.html');
cpSync('LICENSE', 'dist/LICENSE.txt');
if (!existsSync('private.enc')) throw new Error('private.enc is missing: make it with make-password.html first');
cpSync('private.enc', 'dist/private.enc');
