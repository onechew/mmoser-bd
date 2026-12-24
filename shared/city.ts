/**
 * The place this build shows. Everything that names it lives in cities/<id>/; the engine reads it here.
 * CITY=<id> picks the folder (boston when unset). The browser bundle and the tests get the file inlined by
 * Vite (`__CITY__`); the server reads it from disk.
 */
export interface Pose { x: number; z: number; dist: number; az: number; tilt: number }
export type RunwayPair = [a: string, alat: number, alon: number, b: string, blat: number, blon: number];
export interface City {
  /** format of this file; the engine refuses one it does not know */
  v: 1;
  /** folder name: lowercase letters, digits and hyphens */
  id: string;
  /** "Boston" */
  name: string;
  /** "Living Boston" */
  title: string;
  /** the wider area in words, "Greater Boston" */
  region: string;
  description: string;
  /** IANA time zone the city keeps */
  tz: string;
  /** origin of the local metric frame: x east and z south of here, in metres */
  center: { lat: number; lon: number };
  /** what is baked and what feeds are clipped to */
  bounds: { south: number; west: number; north: number; east: number };
  /** where ships are followed: [south, west, north, east]. Left out, the bounds are used. */
  sea?: [number, number, number, number];
  /** where aircraft are asked for: a point and a radius in nautical miles. Left out, the centre and 40. */
  air?: { lat: number; lon: number; nm: number };
  /** the model drawn for a kind of ship, by AIS class: { "cargo": "bulk" } where cargo ships are mostly bulk carriers */
  ships?: Record<string, string>;
  /** the main airport, for runway use and for telling an arrival from an overflight */
  airport?: {
    icao: string; iata: string; name: string; lat: number; lon: number;
    /** height drawn for aircraft on the ground here, metres */
    groundM?: number;
    /** GPS height minus sea-level height here (geoid undulation), metres */
    geoidM?: number;
    /** threshold coordinates of each runway's two ends (OurAirports publishes them) */
    runways?: RunwayPair[];
  };
  /**
   * Transit agencies that publish GTFS-realtime vehicle positions. Each becomes a feed named transit-<id>, with no code:
   * the engine reads `vehicles` every 15 seconds and `gtfs` (the agency's static GTFS zip) once a day for route names.
   * Each needs a source record of that name in the city's registry.
   */
  transit?: {
    id: string; name: string; vehicles: string;
    /** the agency's GTFS-realtime trip updates, for where each live trip ends */
    trips?: string;
    /** while no live feed runs, place rail vehicles where the static timetable has them (basis "scheduled") */
    schedule?: boolean;
    /** a footnote shown with this feed's timetable-placed vehicles */
    note?: string;
    /** the agency's static GTFS zip, or several (an agency and its sister service) */
    gtfs?: string | string[];
    /** the name of a secret in .env that the feed needs, added to the vehicles address as key= */
    key?: string;
    rails?: Rails;
    /** which train runs each route: [route pattern, model ("gotrain", "updmu"), cars]; the first match wins */
    consists?: [string, string, number][];
  }[];
  /**
   * How leaves and grass follow the year. "north" is a northern temperate city, tuned on Boston, and is what a city gets
   * when this is left out. "south" is the same calendar six months on. "evergreen" has no seasons: trees stay in leaf and
   * grass stays green.
   */
  seasons?: 'north' | 'south' | 'evergreen';
  /** how numbers and times are written: "us" (the default) is °F, mph, feet and a 12-hour clock with the month first;
   * "metric" is °C, km/h, metres and a 24-hour clock with the day first. The words stay English either way. */
  units?: 'us' | 'metric';
  view: { open: Pose; openPhone?: Pose };
  /** saved views offered under Places */
  places?: [string, Partial<Pose>][];
  labels?: {
    /** names drawn on water and other open ground: [name, x, z, most kilometres of camera distance it shows at] */
    water?: [string, number, number, number][];
    /** squares worth a label, as a regular expression on the name */
    squares?: string;
  };
  text?: {
    /** what the picture shown with a shared link (static/media/social.jpg, 1200 by 630) is of */
    picture?: string;
    searchHint?: string;
    /** where building shapes come from, inside the core model and outside it */
    buildingCore?: string; buildingRest?: string;
    form?: string;
    /** the Sources paragraph: strings, and [label, address] pairs for links */
    credits?: (string | [string, string])[];
    /** a short credit line kept on the map at all times, the same way: [["© OpenStreetMap contributors", "https://…"], "City of Toronto"] */
    attribution?: (string | [string, string])[];
    /** who runs this, and what it is not */
    standing?: string;
    /** the local name of the bike share, and of any layer in the Layers panel by its id */
    bikeshare?: string; layers?: Record<string, string>;
    /** a short note beside a layer in the Layers panel, by its id: { "commuter": "timetable" } */
    layerNotes?: Record<string, string>;
    /** the local word for a kind of vehicle on its card, by kind: { "lightrail": "Streetcar" } */
    kinds?: Record<string, string>;
    /** short paragraphs for About, on what else this city has to find */
    more?: string[];
  };
  /** where the code is, for the About panel */
  repo?: string;
  /** who made this city's site: shown as "by <name>" under the title and in About, linked when there is a `url` */
  by?: { name: string; url?: string };
  /** the address this city is published at. The signup form is shown only there (and on localhost), so a copy elsewhere does not carry it. */
  home?: string;
  /**
   * An email signup, shown in About and at the end of a tour. It is a plain form posted to `action` in a new tab, with one
   * field named `email` and, when `tag` is given, a hidden field named `tag`. `label` is the field's label, `note` a line
   * under it, and `credit` a [text, address] link to the service that sends the mail.
   */
  newsletter?: { action: string; label: string; tag?: string; note?: string; credit?: [string, string] };
  /** false takes away the engine's own credit: "Part of Living World" under the title and in About, and "Built on Living Boston" in About */
  credit?: boolean;
  /** a Google Tag Manager container ("GTM-…") loaded on the page, with its hosts let through the page's security policy */
  gtm?: string;
}

/**
 * Streetcars of a transit feed on their rails (needs "tram_tracks" in bake.json): each light-rail car is placed on the
 * nearest rail and replayed `delayS` seconds behind the present, moving only between two real reports along the track.
 */
export interface Rails {
  /** the model drawn: "flexity" (five modules), or the engine's "trolley" when left out */
  model?: string;
  /** overhead wire and poles along the track, close up */
  wire?: boolean;
  /** how far behind the present cars are replayed, in seconds (10 to 300; 90 when left out) */
  delayS?: number;
  /** a pattern for the fleet numbers that are rail cars; any other vehicle on a rail route (a replacement bus) is a bus */
  vehicles?: string;
}

/** The engine's own credit, which every city shows in About unless its file says `"credit": false`. */
export const ENGINE = { title: 'Living Boston', repo: 'https://github.com/RealMithrandir/living-boston', world: ['Living World', 'https://world.pja.fyi'] as [string, string] };

declare const __CITY__: City | undefined;
// held in a name so the bundler does not take the paths below for assets to ship
const HERE = import.meta.url;

function read(): City {
  if (typeof __CITY__ !== 'undefined') return __CITY__;
  const p = (globalThis as any).process, fs = p?.getBuiltinModule?.('node:fs'), url = p?.getBuiltinModule?.('node:url');
  if (!fs || !url) throw new Error('The city file could not be read: this needs Node 20.19 or newer, or a Vite build.');
  const id = cityId(), f = url.fileURLToPath(new URL(`../cities/${id}/city.json`, HERE));
  if (!fs.existsSync(f)) throw new Error(`No city "${id}": ${f} is missing. Set CITY to a folder under cities/.`);
  return check(JSON.parse(fs.readFileSync(f, 'utf8')), id);
}

/** The folder under cities/ in use. */
export function cityId(): string {
  if (typeof __CITY__ !== 'undefined') return __CITY__.id;
  const p = (globalThis as any).process; let id = p?.env?.CITY;
  // the .env file is read later than this module, so look there for this one name
  if (!id) try { const fs = p?.getBuiltinModule?.('node:fs'), url = p?.getBuiltinModule?.('node:url'); id = /^\s*CITY\s*=\s*['"]?([a-z0-9-]+)/m.exec(fs.readFileSync(url.fileURLToPath(new URL('../.env', HERE)), 'utf8'))?.[1]; } catch { /* no .env */ }
  id ||= 'boston';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw new Error(`CITY must be lowercase letters, digits and hyphens, not "${id}"`);
  return id;
}

/** Say plainly what is wrong with a city file. */
export function check(c: any, id: string): City {
  const bad = (m: string): never => { throw new Error(`cities/${id}/city.json: ${m}`); };
  if (!c || typeof c !== 'object') bad('must hold one JSON object');
  if (c.v !== 1) bad(`"v" is ${JSON.stringify(c.v)}; this engine reads version 1`);
  if (c.id !== id) bad(`"id" is ${JSON.stringify(c.id)} but the folder is "${id}"`);
  for (const k of ['name', 'title', 'region', 'description', 'tz']) if (typeof c[k] !== 'string' || !c[k]) bad(`"${k}" is required`);
  const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && v >= lo && v <= hi;
  if (!num(c.center?.lat, -90, 90) || !num(c.center?.lon, -180, 180)) bad('"center" needs lat and lon');
  const b = c.bounds ?? {};
  if (!num(b.south, -90, 90) || !num(b.north, -90, 90) || !num(b.west, -180, 180) || !num(b.east, -180, 180) || b.south >= b.north || b.west >= b.east) bad('"bounds" needs south < north and west < east');
  if (c.center.lat < b.south || c.center.lat > b.north || c.center.lon < b.west || c.center.lon > b.east) bad('"center" must lie inside "bounds"');
  try { new Intl.DateTimeFormat('en', { timeZone: c.tz }); } catch { bad(`"tz" is not a time zone name: ${c.tz}`); }
  if (!c.view?.open || !['x', 'z', 'dist', 'az', 'tilt'].every((k) => typeof c.view.open[k] === 'number')) bad('"view.open" needs x, z, dist, az and tilt');
  const web = (v: unknown) => { try { return typeof v === 'string' && new URL(v).protocol === 'https:'; } catch { return false; } };
  if (c.units !== undefined && c.units !== 'us' && c.units !== 'metric') bad('"units" is "us" or "metric"');
  if (c.by !== undefined && (typeof c.by?.name !== 'string' || !c.by.name || (c.by.url !== undefined && !web(c.by.url)))) bad('"by" needs a name, and its "url" must be an https address');
  if (c.home !== undefined && !web(c.home)) bad('"home" must be an https address');
  if (c.repo !== undefined && !web(c.repo)) bad('"repo" must be an https address');
  const n = c.newsletter;
  if (n !== undefined && (!web(n?.action) || typeof n.label !== 'string' || !n.label || (n.tag !== undefined && !/^[a-z0-9-]+$/.test(n.tag)) || (n.credit !== undefined && !(Array.isArray(n.credit) && typeof n.credit[0] === 'string' && web(n.credit[1]))))) bad('"newsletter" needs an https "action" and a "label"; "tag" is lowercase letters, digits and hyphens; "credit" is [text, https address]');
  if (c.credit !== undefined && typeof c.credit !== 'boolean') bad('"credit" is true or false');
  if (c.gtm !== undefined && !(typeof c.gtm === 'string' && /^GTM-[A-Z0-9]+$/.test(c.gtm))) bad('"gtm" is a Tag Manager container id, like "GTM-ABC1234"');
  const at = c.text?.attribution;
  if (at !== undefined && !(Array.isArray(at) && at.every((x: unknown) => (typeof x === 'string' && x) || (Array.isArray(x) && typeof x[0] === 'string' && x[0] && web(x[1]))))) bad('"text.attribution" is a list of strings and [text, https address] pairs');
  for (const f of c.transit ?? []) {
    const r = f?.rails; if (r === undefined) continue;
    if (typeof r !== 'object' || r === null) bad(`"transit" "${f.id}": "rails" must be an object`);
    if (r.model !== undefined && typeof r.model !== 'string') bad(`"transit" "${f.id}": "rails.model" is a model name`);
    if (r.wire !== undefined && typeof r.wire !== 'boolean') bad(`"transit" "${f.id}": "rails.wire" is true or false`);
    if (r.delayS !== undefined && !num(r.delayS, 10, 300)) bad(`"transit" "${f.id}": "rails.delayS" is between 10 and 300 seconds`);
    if (r.vehicles !== undefined) { try { new RegExp(r.vehicles); } catch { bad(`"transit" "${f.id}": "rails.vehicles" is not a regular expression`); } }
  }
  for (const f of c.transit ?? []) {
    if (f?.key !== undefined && !/^[A-Z][A-Z0-9_]*$/.test(f.key)) bad(`"transit" "${f.id}": "key" names a secret in .env, like METROLINX_KEY`);
    for (const k of f?.consists ?? []) {
      let ok = Array.isArray(k) && typeof k[1] === 'string' && Number.isInteger(k[2]) && k[2] > 0 && k[2] <= 16;
      try { new RegExp(k[0]); } catch { ok = false; }
      if (!ok) bad(`"transit" "${f.id}": "consists" entries are [route pattern, model, cars from 1 to 16]`);
    }
  }
  if (c.ships !== undefined && (typeof c.ships !== 'object' || Object.values(c.ships).some((v) => typeof v !== 'string'))) bad('"ships" maps a kind of ship to a model name, such as { "cargo": "bulk" }');
  if (c.seasons !== undefined && !['north', 'south', 'evergreen'].includes(c.seasons)) bad('"seasons" is "north", "south" or "evergreen"');
  return c as City;
}

export const CITY: City = read();

/** The page's tags for a city's Tag Manager container: /datalayer.js sets up the queue (the policy allows no inline script), then the container loads. */
export const tagHead = (c: City) => (c.gtm ? `<script src="/datalayer.js"></script><script async src="https://www.googletagmanager.com/gtm.js?id=${c.gtm}"></script>` : '');

/** The page's content security policy: the city's signup form, and Tag Manager's hosts when it has a container. */
export function csp(c: City): string {
  const g = c.gtm ? ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'] : [];
  return [`default-src 'self'`, `script-src 'self' https://static.cloudflareinsights.com${c.gtm ? ' https://www.googletagmanager.com' : ''}`, `worker-src 'self' blob:`, `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:${g.slice(1).map((h) => ' ' + h).join('')}`, `media-src 'self'`, `font-src 'self' data:`, `connect-src 'self' https://cloudflareinsights.com${g.slice(1).map((h) => ' ' + h).join('')}`,
    `frame-ancestors 'self'`, `base-uri 'none'`, `form-action ${c.newsletter ? new URL(c.newsletter.action).origin : "'none'"}`].join('; ');
}
