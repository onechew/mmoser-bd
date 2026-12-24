// Run the live-data server for a moment and save what it collected next to the map.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const port = 8787, srv = spawn('node', ['--import', 'tsx', 'server/src/main.ts'], { stdio: 'inherit', env: { ...process.env, CITY: 'toronto', PORT: String(port) } });
try {
  await new Promise((r) => setTimeout(r, +(process.env.COLLECT_MS ?? 90000)));
  mkdirSync('dist/map/api', { recursive: true });
  for (const name of ['snapshot', 'sources']) {
    const r = await fetch(`http://127.0.0.1:${port}/api/${name}`); const t = await r.text(); JSON.parse(t);
    writeFileSync(`dist/map/api/${name}.json`, t); console.log(name, t.length);
  }
} finally { srv.kill(); }
