/** Static hosting: city files come out of packs, and traffic is simulated in the page. */
import { toLat, toLon, toX, toZ } from '../../shared/geo.ts';
const real = window.fetch.bind(window);
const cityFile = (path: string) => real('city/' + path);
/** The always-running copy of the server (render.yaml). Until it answers, the 15 minute snapshot is shown. */
const LIVE = 'https://mmoser-bd-live.onrender.com';
/** Photos, tour audio and old maps are relayed by the live server too. */
(window as any).LIVE = LIVE;
const RealStream = window.EventSource;
let live = false, shapes: Promise<Response> | null = null;
window.fetch = ((input: any, init?: any) => {
  const u = String(input?.url ?? input);
  if (live && u.startsWith('/api/')) return real(LIVE + u, init);
  if (u.startsWith('/api/sources')) return real('api/sources.json');
  if (u.startsWith('/api/')) return Promise.resolve(new Response('', { status: 404 }));
  if (u.startsWith('city/shapes.json')) return (shapes ??= real(input, { priority: 'low' } as RequestInit)).then((r) => r.clone()); // two parts of the map read this file: one download serves both
  return real(input, init);
}) as typeof fetch;

type Line = { x: number[]; z: number[]; s: number[] };
const mk = (a: number[], start: number, step: number): Line => { const l: Line = { x: [], z: [], s: [0] }; for (let i = start; i + 1 < a.length; i += step) { l.x.push(a[i]); l.z.push(a[i + 1]); const n = l.x.length; if (n > 1) l.s.push(l.s[n - 2] + Math.hypot(l.x[n - 1] - l.x[n - 2], l.z[n - 1] - l.z[n - 2])); } return l; };
const at = (l: Line, d: number) => { let a = 0, b = l.s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (l.s[m] <= d) a = m; else b = m; } const k = (d - l.s[a]) / Math.max(1e-6, l.s[b] - l.s[a]), dx = l.x[b] - l.x[a], dz = l.z[b] - l.z[a]; return { x: l.x[a] + dx * k, z: l.z[a] + dz * k, hd: (Math.atan2(dx, -dz) * 180) / Math.PI }; };

interface V { id: string; kind: string; label: string; line: Line; off: number; v: number; dir: number; color?: string; route?: string; alt?: [number, number]; loop?: boolean }
const fleet: V[] = [];
const ll = (pts: [number, number][]) => { const a: number[] = []; for (const [la, lo] of pts) a.push(toX(lo), toZ(la)); return mk(a, 0, 2); };
function fixed() {
  const T: [number, number] = [43.6398, -79.3755];
  ([['Centre Island', [[43.6345, -79.3748], [43.6228, -79.3742]]], ['Wards Island', [[43.6360, -79.3660], [43.6316, -79.3572]]], ['Hanlans Point', [[43.6345, -79.3825], [43.6297, -79.3880]]]] as [string, [number, number][]][]).forEach(([n, p], i) => { const line = ll([T, ...p]); for (let k = 0; k < 2; k++) fleet.push({ id: `f${i}${k}`, kind: 'ferry', label: n + ' ferry', line, off: (k + i * 0.2) * line.s[line.s.length - 1], v: 5, dir: 1 }); });
  const sail: [number, number][][] = [[[43.618, -79.45], [43.605, -79.37], [43.615, -79.31]], [[43.60, -79.30], [43.612, -79.40]], [[43.630, -79.42], [43.622, -79.455], [43.612, -79.43]]];
  sail.forEach((p, i) => fleet.push({ id: 'v' + i, kind: 'vessel', label: 'Boat', line: ll(p), off: i * 900, v: 3.5, dir: 1 }));
  const air: [string, [number, number][], [number, number]][] = [
    ['aircraft', [[43.585, -79.20], [43.660, -79.54], [43.674, -79.664]], [1500, 200]],
    ['aircraft', [[43.600, -79.15], [43.650, -79.50], [43.690, -79.64]], [2100, 260]],
    ['aircraft', [[43.700, -79.62], [43.735, -79.50], [43.770, -79.25]], [250, 2400]],
    ['aircraft', [[43.585, -79.30], [43.613, -79.385], [43.627, -79.396]], [700, 90]],
    ['aircraft', [[43.628, -79.396], [43.640, -79.45], [43.600, -79.60]], [90, 1400]],
    ['aircraft', [[43.55, -79.55], [43.62, -79.36], [43.76, -79.22]], [2600, 2900]],
  ];
  air.forEach(([k, p, alt], i) => { const line = ll(p), L = line.s[line.s.length - 1]; for (let n = 0; n < 2; n++) fleet.push({ id: `a${i}${n}`, kind: k, label: 'Aircraft', line, off: (n * 0.5 + i * 0.13) * L, v: 90, dir: 1, alt, loop: true }); });
}
async function transit() {
  // the same address the map itself asks for, so the file is fetched once
  const meta = await (await cityFile('meta.json')).json();
  const d = await (await fetch('city/shapes.json?v=' + (meta.v ?? meta.built))).json(); let n = 0;
  const add = (kind: string, route: string, label: string, line: Line, gap: number, v: number, color?: string) => { const L = line.s[line.s.length - 1]; if (L < 500) return; for (let o = (n * 137) % gap; o < L; o += gap) fleet.push({ id: 't' + n++, kind, label, line, off: o, v, dir: 1, route, color, loop: true }); };
  for (const [id, r] of Object.entries<any>(d.rail)) r.lines.forEach((l: number[]) => add(r.type, id, r.name, mk(l, 0, 4), r.type === 'subway' ? 2600 : 2800, r.type === 'subway' ? 11 : 6, r.color));
  for (const [id, ls] of Object.entries<any>(d.bus)) ls.slice(0, 2).forEach((l: number[]) => add('bus', id, 'Bus ' + id, mk(l, 1, 3), 8000, 7, '#c8323c'));
}
const t0 = Date.now();
function entity(o: V, now: number) {
  const L = o.line.s[o.line.s.length - 1]; let d = o.off + (o.v * (now - t0)) / 1000, back = false;
  if (o.loop) d %= L; else { d %= 2 * L; if (d > L) { d = 2 * L - d; back = true; } }
  const p = at(o.line, d), alt = o.alt ? o.alt[0] + (o.alt[1] - o.alt[0]) * (d / L) : undefined;
  return { id: o.id, kind: o.kind, source: 'sim', label: o.label, lat: toLat(p.z), lon: toLon(p.x), heading: (p.hd + (back ? 180 : 0) + 360) % 360, speed: o.v, alt, t: now, basis: 'simulated', props: { route: o.route, color: o.color, onGround: false, vr: o.alt ? ((o.alt[1] - o.alt[0]) / L) * o.v : undefined, length: 24 } };
}
/** The real current weather, asked for by the page itself so it never goes stale or missing. */
let wxNow: any = null;
const WX: Record<number, string> = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog', 71: 'Snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow', 85: 'Snow', 86: 'Snow', 95: 'Thunder' };
async function fetchWx() {
  try {
    const c = (await (await real('https://api.open-meteo.com/v1/forecast?latitude=43.65&longitude=-79.38&wind_speed_unit=ms&current=temperature_2m,weather_code,cloud_cover,precipitation,wind_speed_10m,wind_direction_10m')).json()).current;
    const code = c.weather_code, snow = (code >= 71 && code <= 77) || code === 85 || code === 86, rain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
    const wx = snow ? 'snow' : rain ? 'rain' : code >= 95 ? 'thunder' : code === 45 || code === 48 ? 'fog' : code >= 2 ? 'cloudy' : 'clear';
    wxNow = { key: 'weather', t: Date.now(), source: 'open-meteo', basis: 'estimated', value: { tempC: c.temperature_2m, wx, text: WX[code] ?? (rain ? 'Rain' : 'Cloudy'), cloud: c.cloud_cover / 100, precipMmH: c.precipitation, windMps: c.wind_speed_10m, windDir: c.wind_direction_10m, visibilityM: wx === 'fog' ? 1000 : 24000 } };
  } catch { /* keep the last reading */ }
}
(window as any).wx = () => wxNow?.value;
const wxReady = fetchWx(); setInterval(fetchWx, 600000);
// try again soon until the first reading arrives
const wxRetry = setInterval(() => { if (wxNow) clearInterval(wxRetry); else fetchWx(); }, 20000);
const withWx = (env: any[] = []) => (wxNow ? [...env.filter((e) => e.key !== 'weather'), wxNow] : env);
function weather(now: number) {
  const today = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }) === '2026-12-23';
  return { key: 'weather', t: now, source: 'fixed', basis: 'simulated', value: today ? { tempC: 9, wx: 'rain', text: 'Rain', precipMmH: 0.3, cloud: 0.75, visibilityM: 18000, windMps: 3, windDir: 250 } : { wx: 'cloudy', cloud: 0.5, visibilityM: 24000, windMps: 3, windDir: 250 } };
}
class Feed {
  onerror: (() => void) | null = null; private on: Record<string, (m: any) => void> = {}; private timer: any = 0; private dead = false;
  constructor() {
    fixed(); transit().catch(() => {}).then(() => { if (this.dead) return; const send = (ev: string, d: any) => this.on[ev]?.({ data: JSON.stringify(d) }), all = () => { const now = Date.now(); return { now, up: fleet.map((o) => entity(o, now)) }; }; send('s', { ...all(), env: withWx([weather(Date.now())]) }); this.timer = setInterval(() => { if (!document.hidden) send('d', all()); }, 5000); });
  }
  addEventListener(k: string, f: (m: any) => void) { this.on[k] = f; }
  close() { this.dead = true; clearInterval(this.timer); fleet.length = 0; }
}
/** Live data: a snapshot the scheduled build writes next to the page. Falls back to simulated traffic. */
const snap = async (): Promise<any | null> => { try { const r = await real('api/snapshot.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; const d = await r.json(); return d.up?.length ? d : null; } catch { return null; } };
class Snapshot {
  onerror: (() => void) | null = null; private on: Record<string, (m: any) => void> = {}; private timer: any = 0; private sim: Feed | null = null; private dead = false; private es: EventSource | null = null;
  constructor() {
    snap().then((d) => {
      if (this.dead || live) return;
      if (!d) { this.sim = new Feed(); for (const [k, f] of Object.entries(this.on)) this.sim.addEventListener(k, f); return; }
      const send = async (x: any) => { await wxReady; if (!this.dead) this.on.s?.({ data: JSON.stringify({ ...x, env: withWx(x.env), now: Date.now() }) }); };
      let last = d; send(d);
      this.timer = setInterval(async () => { last = (await snap()) ?? last; send(last); }, 30000);
    });
    this.connect();
  }
  /** A sleeping free server takes about a minute to wake, so keep trying. */
  private connect() {
    if (this.dead || !LIVE) return;
    const es = (this.es = new RealStream(LIVE + '/api/stream'));
    for (const k of ['s', 'd', 't']) es.addEventListener(k, (m) => {
      if (!live) { live = true; document.documentElement.classList.add('islive'); clearInterval(this.timer); this.sim?.close(); this.sim = null; }
      this.on[k]?.(m);
    });
    es.onerror = () => { if (es.readyState === 2) setTimeout(() => this.connect(), 15000); };
  }
  addEventListener(k: string, f: (m: any) => void) { this.on[k] = f; this.sim?.addEventListener(k, f); }
  close() { this.dead = true; live = false; clearInterval(this.timer); this.sim?.close(); this.es?.close(); }
}
(window as any).EventSource = Snapshot;
