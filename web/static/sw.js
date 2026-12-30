/* Keeps the map's own files on the device, so a second visit opens without downloading them again.
   Only files whose address names their version are kept (city data with ?v=, built assets with a hash), so nothing here can go stale. Private data is never touched. */
const CITY = 'city-', APP = 'app-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const v = u.searchParams.get('v'), city = v && /\/city\/(?!future|years)/.test(u.pathname), app = /\/assets\/.+-[\w-]{6,}\.\w+$/.test(u.pathname);
  if (!city && !app) return;
  e.respondWith((async () => {
    const name = city ? CITY + v : APP, box = await caches.open(name), hit = await box.match(e.request.url);
    if (hit) return hit;
    const r = await fetch(e.request);
    if (r.status === 200) { const copy = r.clone(); e.waitUntil(box.put(e.request.url, copy).then(() => tidy(name, u)).catch(() => {})); }
    return r;
  })());
});
let tidied = '';
/** Older map versions and older builds are dropped. */
async function tidy(name, u) {
  if (name.startsWith(CITY)) { if (tidied === name) return; tidied = name; for (const k of await caches.keys()) if (k.startsWith(CITY) && k !== name) await caches.delete(k); return; }
  const m = /\/([\w.]+?)-[\w-]{8}\.(js|css)$/.exec(u.pathname); if (!m) return;
  const box = await caches.open(name); for (const q of await box.keys()) { const o = /\/([\w.]+?)-[\w-]{8}\.(js|css)$/.exec(new URL(q.url).pathname); if (o && o[1] === m[1] && o[2] === m[2] && q.url !== u.href) await box.delete(q); }
}
