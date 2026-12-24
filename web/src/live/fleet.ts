import * as THREE from 'three';
import { MOVING, type Entity, type EntityKind } from '../../../shared/model.ts';
import { toX, toZ } from '../../../shared/geo.ts';
import { U } from '../engine/env.ts';
import type { Engine } from '../engine/engine.ts';
import { Batch, FLEX, MODELS } from './models.ts';
import { Replay, TrackNet, type TracksFile } from './rails.ts';
import { consistOf, consistSources, trainOf } from './consists.ts';
import { CITY, type Rails } from '../../../shared/city.ts';
import { COMMON_FRAG, COMMON_VERT } from '../engine/env.ts';

import { Path } from './path.ts';
import { aircraftClass } from './aircraft.ts';
import { COAST_MS, Flight, FlightClock, FLIGHT_DELAY_MS } from './flight.ts';
export { Path };
export interface RailRoute { color: string; name: string; type: string; lines: Path[] }
/** Rendered state of one moving thing. Displayed position chases observed fixes; it never invents new ones. */
export interface Track { /** aircraft: banked into its turn; ms past its last report, carried on along its course */ bank?: number; coast?: number; e: Entity; kind: EntityKind; x: number; y: number; z: number; hd: number; path: Path | null; s: number; s0: number; s1: number; x0: number; z0: number; y0: number; x1: number; z1: number; y1: number; t0: number; T: number; sgn: number; lastFix: number; gap: number; u: number; vx: number; vz: number; vy: number; seed: number; color: THREE.Color; model: string; born: number; trail: Float32Array; tn: number; ti: number; tt: number; fade: number; speed: number; fixes: number }
const DR = new Set<EntityKind>(['aircraft', 'helicopter', 'vessel']);
/** A parked plane waits while its live self is still drawn (aircraft are drawn 30 s behind, and finish after they drop out). */
export const parkedHidden = (e: Entity, drawn: (id: string) => boolean) => !!e.props.parked && drawn(String(e.props.live));
/** Feeds whose streetcars run on their rails, replayed behind the present (city.json transit[].rails). */
const RAILS = new Map<string, Rails>((CITY.transit ?? []).filter((f) => f.rails).map((f) => ['transit-' + f.id, f.rails!]));
/** Feeds that say which train runs each route (city.json transit[].consists). */
const CONSISTS = new Map((CITY.transit ?? []).filter((f) => f.consists).flatMap((f) => consistSources(f.id).map((s) => [s, f.consists!]) as [string, [string, string, number][]][]));

/** The model an aircraft is drawn as: its class (aircraft.ts) */
export const aircraftModel = (type = '', cat = ''): string => aircraftClass(type, cat);
/** The surface a ship floats on: the tide at sea, or the water's own height where it stands above the sea (a lake). */
export const waterY = (tide: number, ground: number) => Math.max(tide, ground);
/** Compress altitude so cruising traffic stays inside the diorama while approaches remain true. */
export const skyY = (alt: number) => (alt < 250 ? alt : 250 + (alt - 250) * 0.22);
const AIRLINE: [RegExp, string][] = [[/^JBU/, '#1b4f9c'], [/^DAL|^EDV/, '#a3132f'], [/^AAL|^RPA|^ENY|^JIA|^PDT/, '#2f66a8'], [/^UAL/, '#12418c'], [/^SWA/, '#e0a526'], [/^NKS/, '#e5c419'], [/^FFT/, '#2c7a4b'], [/^KAP/, '#2a6ca0'], [/^BAW/, '#1f3c7d'], [/^DLH/, '#1b2f5f'], [/^AFR/, '#2a3f8f'], [/^EIN/, '#1d8a6b'], [/^ICE/, '#173a72'], [/^UAE/, '#b4232c'], [/^QTR/, '#6b2140'], [/^THY/, '#b3202b'], [/^FDX/, '#5b2c86'], [/^UPS/, '#5c3b1e'], [/^ACA|^JZA/, '#b3202b'], [/^VIR/, '#a8182f'], [/^KLM/, '#2f9fd0'], [/^TAP/, '#2e8a4e'], [/^SAS/, '#23357a'], [/^IBE/, '#c8872a'], [/^HAL/, '#5b2a7a'], [/^ASA/, '#1d4f72']];

export class Fleet {
  tracks = new Map<string, Track>(); net: TrackNet | null = null; tracksFile: TracksFile | null = null; private replays = new Map<string, Replay>(); /** each aircraft's queue of reports, drawn FLIGHT_DELAY_MS behind */ private flights = new Map<string, Flight>(); private flightClock = new FlightClock(); private lastFrame = 0; private dying = new Set<string>(); rail: Record<string, RailRoute> = {}; bus: Record<string, Path[]> = {}; group = new THREE.Group(); private batch = new Map<string, Batch>(); hidden = new Set<string>(); selected: string | null = null; hover: string | null = null; trails = true; xray = 0; playback = 1; lines: THREE.Group = new THREE.Group(); private dots: THREE.Points; private dotN = 0; private trailMesh: THREE.LineSegments; private wake: THREE.InstancedMesh; private wakeN = 0; visible: Track[] = []; show: (t: Track) => boolean = () => true; stationsY = new Map<string, number>();
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private V = new THREE.Vector3(); private S = new THREE.Vector3(); private o = { x: 0, y: 0, z: 0, tx: 0, tz: 0, u: 0 };
  constructor(private en: Engine) {
    this.group.matrixAutoUpdate = false; en.scene.add(this.group); const N = 3000, g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['col', 4]] as const) { const a = new THREE.BufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    this.dots = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, uniforms: { ...U }, vertexShader: 'attribute vec4 col; varying vec4 vC; void main(){ vC=col; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_Position.z-=.0006*gl_Position.w; gl_PointSize=8.; }', fragmentShader: 'precision highp float; uniform float uLamps; varying vec4 vC; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=length(p); if(d>1.) discard; float a=smoothstep(1.,.6,d); float r=smoothstep(.62,.5,d); vec3 c=mix(vec3(.98,.97,.94),vC.rgb,r); gl_FragColor=vec4(c*(1.+uLamps*1.6*r),a*vC.a); }' })); this.dots.frustumCulled = false; this.dots.renderOrder = 45; this.group.add(this.dots);
    const tg = new THREE.BufferGeometry(), TN = 40000; for (const [k, n] of [['position', 3], ['col', 4]] as const) { const a = new THREE.BufferAttribute(new Float32Array(TN * n), n); a.setUsage(THREE.DynamicDrawUsage); tg.setAttribute(k, a); }
    this.trailMesh = new THREE.LineSegments(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U }, vertexShader: 'attribute vec4 col; varying vec4 vC; void main(){ vC=col; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'precision highp float; uniform float uLamps; varying vec4 vC; void main(){ gl_FragColor=vec4(vC.rgb*(1.+uLamps*.8),vC.a); }' })); this.trailMesh.frustumCulled = false; this.trailMesh.renderOrder = 44; this.group.add(this.trailMesh);
    const wg = new THREE.PlaneGeometry(1, 1); wg.rotateX(-Math.PI / 2); wg.translate(0, 0, 0.5); this.wake = new THREE.InstancedMesh(wg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U }, vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=vec2(position.x*2.,position.z); vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; gl_Position.z-=.0002*gl_Position.w; }', fragmentShader: COMMON_FRAG + 'varying vec2 vU; varying vec3 vW; void main(){ float x=abs(vU.x),t=vU.y; float arm=exp(-pow((x-.12-t*.8)/(.05+t*.12),2.))*(1.-t); float core=exp(-pow(x/(.16+t*.2),2.))*exp(-t*3.); float n=.45+.8*noise(vW.xz*.05); float a=(arm*.5+core*.65)*n*smoothstep(0.,.03,t); gl_FragColor=vec4(vec3(.85,.9,.92)*(uSunCol*.28+uSkyCol*.9+uLamps*.02),a*.62); }' }), 128); this.wake.frustumCulled = false; this.wake.renderOrder = 6; this.group.add(this.wake); en.scene.add(this.lines);
  }
  async load() {
    const d = await (await fetch('city/shapes.json?v=' + this.en.city.version)).json();
    for (const [id, r] of Object.entries<any>(d.rail)) this.rail[id] = { ...r, lines: r.lines.map((l: number[]) => new Path(Float32Array.from(l))) };
    for (const [id, ls] of Object.entries<any>(d.bus)) this.bus[id] = ls.map((l: number[]) => { const n = (l.length - 1) / 3, p = new Float32Array(n * 4); for (let i = 0; i < n; i++) { p[i * 4] = l[1 + i * 3]; p[i * 4 + 1] = l[2 + i * 3]; p[i * 4 + 2] = l[3 + i * 3]; } return new Path(p, l[0]); });
    this.buildLines(); for (const t of this.tracks.values()) this.snap(t, t.x1, t.z1);
    if (RAILS.size) { const r = await fetch('city/tracks.json?v=' + this.en.city.version).catch(() => null); if (r?.ok) { this.tracksFile = (await r.json()) as TracksFile; this.net = new TrackNet(this.tracksFile); } }
  }
  /** Is this vehicle replayed on its rails? Only live, only light rail of a feed that asks for it. */
  private onRails(e: Entity, dur?: number) { return dur === undefined && this.playback === 1 && e.kind === 'lightrail' && RAILS.has(e.source); }
  /** queue an aircraft's report (y: altitude in metres, -2 on the ground) */
  private fly(e: Entity, x: number, z: number, y: number) { (this.flights.get(e.id) ?? this.flights.set(e.id, new Flight()).get(e.id)!).push({ t: e.t, x, z, y, hd: e.heading, v: e.speed, vr: Number(e.props.vr ?? 0) || 0 }); }
  private delayOf(e: Entity) { return (RAILS.get(e.source)?.delayS ?? 90) * 1000; }
  private fixOf(e: Entity, recorded = false) { return { t: e.t, x: toX(e.lon), z: toZ(e.lat), hd: e.heading, stopped: e.props.status === 'stopped', recorded }; }
  /** The minutes before the page opened, from the history recording, so streetcars replayed behind the present show at once. */
  async prefill() {
    if (!RAILS.size) return; const now = Date.now(), from = now - Math.max(...[...RAILS.values()].map((r) => r.delayS ?? 90)) * 1000 - 120e3;
    for (let b = Math.floor(from / 300e3); b <= Math.floor(now / 300e3); b++) {
      const r = await fetch(`/api/history/block?b=${b}`).catch(() => null); if (!r?.ok) continue;
      for (const f of (await r.json()) as { t: number; rows: [string, string, number, number, number, number, number, string, string][] }[]) {
        if (f.t < from) continue;
        for (const [id, kind, lat, lon, , hd] of f.rows) {
          if (kind !== 'lightrail' || !RAILS.has(id.split(':')[0])) continue;
          const rp = this.replays.get(id) ?? this.replays.set(id, new Replay()).get(id)!, x = toX(lon), z = toZ(lat), l = rp.fixes.filter((g) => g.recorded).at(-1);
          if (!l || Math.hypot(l.x - x, l.z - z) > 0.5) rp.push({ t: f.t, x, z, hd: hd < 0 ? undefined : hd, stopped: false, recorded: true });
        }
      }
    }
  }
  /** Route ribbons: quiet on the surface, dashed and x-rayed where they run underground. */
  private buildLines() {
    const P: number[] = [], C: number[] = [], A: number[] = [], Pu: number[] = [], Cu: number[] = [], Au: number[] = []; const W = 1;
    for (const r of Object.values(this.rail)) { const k = new THREE.Color(r.color), sv = r.type === 'ferry'; for (const l of r.lines) { const p = l.p; for (let i = 0; i < l.n - 1; i++) { const a = i * 4, b = a + 4, dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, u = p[a + 3] === 1 || p[b + 3] === 1, O = u ? Pu : P, K = u ? Cu : C, Q = u ? Au : A; const q = (e: number, sd: number, s: number) => { O.push(p[e], p[e + 2] + (sv ? 0.8 : 1.2), p[e + 1]); K.push(k.r, k.g, k.b); Q.push(nx * sd * W, nz * sd * W, s, sv ? 1 : r.type === 'commuter' ? 2 : r.type === 'silverline' ? 3 : 0); }; q(a, 1, l.s[i]); q(a, -1, l.s[i]); q(b, 1, l.s[i + 1]); q(b, 1, l.s[i + 1]); q(a, -1, l.s[i]); q(b, -1, l.s[i + 1]); } } }
    const mk = (p: number[], c: number[], a: number[], under: boolean) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('ex', new THREE.Float32BufferAttribute(a, 4)); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: !under, uniforms: { ...U, uMpp: { value: 1 }, uUnder: { value: under ? 1 : 0 } }, vertexShader: 'attribute vec3 col; attribute vec4 ex; uniform float uMpp; varying vec3 vC; varying float vS,vK; void main(){ float w=max(ex.w==1.?1.:1.6,uMpp*(ex.w==1.?.5:ex.w==2.?.9:ex.w==3.?.8:1.25)); vC=col; vS=ex.z; vK=ex.w; vec3 p=position; p.xz+=ex.xy*w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); gl_Position.z-=.0007*gl_Position.w; }', fragmentShader: 'precision highp float; uniform float uMpp,uUnder,uLamps,uXray; varying vec3 vC; varying float vS,vK; void main(){ float a=smoothstep(.35,2.6,uMpp)*.55; if(uUnder>.5){ float d=step(.45,fract(vS/(uMpp*9.))); a=mix(a*.30*mix(.12,1.,d),.95,uXray); } else a=max(a,uXray*.9); if(vK==1.){ float d=step(.5,fract(vS/(uMpp*10.))); a*=.1*d*(1.-.6*uLamps); } if(vK==2.) a*=.75; vec3 col=vK==1.?mix(vC,vec3(.72,.86,.92),.55):vC; gl_FragColor=vec4(col*(1.+uLamps*(vK==1.?-.5:.12)+uXray*.6),a); }' })); m.frustumCulled = false; m.renderOrder = under ? 38 : 20; this.lines.add(m); };
    mk(P, C, A, false); mk(Pu, Cu, Au, true);
  }
  set(e: Entity, dur?: number) {
    if (!MOVING.has(e.kind)) return; const now = performance.now(), x = toX(e.lon), z = toZ(e.lat), air = e.kind === 'aircraft' || e.kind === 'helicopter'; let t = this.tracks.get(e.id); const ground = air && e.props.onGround === true, y = air ? (ground ? -2 : Math.max(0, e.alt ?? 0)) : -1;
    if (!t) { t = { e, kind: e.kind, x, y: 0, z, hd: e.heading ?? 0, path: null, s: 0, s0: 0, s1: 0, x0: x, z0: z, y0: y, x1: x, z1: z, y1: y, t0: now, T: 1, sgn: 1, lastFix: e.t, gap: 8000, u: 0, vx: 0, vz: 0, vy: 0, seed: Math.random(), color: new THREE.Color(), model: '', born: now, trail: new Float32Array(0), tn: 0, ti: 0, tt: 0, fade: 0, speed: e.speed ?? 0, fixes: 1 }; this.tracks.set(e.id, t); this.style(t); if (this.onRails(e, dur)) { (this.replays.get(e.id) ?? this.replays.set(e.id, new Replay()).get(e.id)!).push(this.fixOf(e)); return; } this.snap(t, x, z); t.s = t.s0 = t.s1; if (air && !e.props.parked) { this.fly(e, x, z, y); if (y >= 0) t.y = skyY(y); } if (!e.props.parked) return; }
    t.e = e; this.style(t); t.speed = e.speed ?? t.speed;
    if (this.onRails(e, dur)) { this.dying.delete(e.id); (this.replays.get(e.id) ?? this.replays.set(e.id, new Replay()).get(e.id)!).push(this.fixOf(e)); t.lastFix = e.t; return; }
    // a parked plane stands on the ground where it was last reported, off the flight clock
    // already on the ground and fully drawn, so the hand-off from the live plane shows no rise or fade
    if (e.props.parked) { this.dying.delete(e.id); this.flights.delete(e.id); t.x = t.x1 = x; t.z = t.z1 = z; t.y = this.en.city.height(x, z) + 0.1; t.y1 = -2; t.vx = t.vz = t.vy = 0; t.hd = e.heading ?? t.hd; t.lastFix = e.t; t.speed = 0; t.fade = 1; return; }
    if (e.t === t.lastFix && x === t.x1 && z === t.z1) return; const g = Math.max(800, e.t - t.lastFix); t.gap = t.gap * 0.6 + Math.min(g, 30000) * 0.4; t.lastFix = e.t; t.fixes++;
    if (DR.has(e.kind)) { if (air) { this.dying.delete(e.id); this.fly(e, x, z, y); } const v = e.speed ?? 0, h = ((e.heading ?? t.hd) * Math.PI) / 180; t.vx = Math.sin(h) * v; t.vz = -Math.cos(h) * v; t.vy = Number(e.props.vr ?? 0) || 0; t.x1 = x; t.z1 = z; t.y1 = y; t.t0 = now; t.T = dur ?? Math.min(2500, t.gap); t.x0 = t.x; t.z0 = t.z; t.y0 = t.y; return; }
    const ox = t.x, oz = t.z; t.x0 = ox; t.z0 = oz; t.x1 = x; t.z1 = z; t.t0 = now; t.T = dur ?? Math.min(22000, Math.max(3000, t.gap * 1.08)); const op = t.path; this.snap(t, x, z); if (t.path && t.path === op) { t.s0 = t.s; const ds = t.s1 - t.s0; if (Math.abs(ds) > 2500) t.s0 = t.s1; else if (Math.abs(ds) > 12) t.sgn = Math.sign(ds); } else if (t.path) { const [s, d] = t.path.project(ox, oz); t.s0 = d < 260 ? s : t.s1; t.s = t.s0; const ds = t.s1 - t.s0; if (Math.abs(ds) > 2500) t.s0 = t.s1; else if (Math.abs(ds) > 6) t.sgn = Math.sign(ds); }
    if (Math.hypot(x - ox, z - oz) > 4000) { t.x = t.x0 = x; t.z = t.z0 = z; }
  }
  private snap(t: Track, x: number, z: number) {
    const r = String(t.e.props.route ?? ''), rr = this.rail[r], list = rr ? rr.lines : this.bus[r]; if (!list || t.kind === 'shuttle') { t.path = null; return; } const lim = rr ? (rr.type === 'ferry' ? 500 : 130) : 42, dir = t.e.props.dir as number; let best: Path | null = null, bd = Infinity, bs = 0;
    for (const p of list) { const [s, d] = p.project(x, z, p === t.path ? t.s : -1); let k = d + (p === t.path ? -14 : 0) + (p.dir >= 0 && p.dir !== dir ? 9 : 0); if (k < bd) { bd = k; best = p; bs = s; } } if (!best || bd > lim) { t.path = null; return; }
    const fresh = t.path !== best; t.path = best; t.s1 = bs; if (fresh) { const o = best.at(bs, this.o); if (t.fixes <= 1 || !t.sgn) { if (best.dir >= 0) t.sgn = best.dir === dir ? 1 : -1; else { const h = ((t.e.heading ?? t.hd) * Math.PI) / 180; t.sgn = o.tx * Math.sin(h) - o.tz * Math.cos(h) >= 0 ? 1 : -1; } } }
  }
  private style(t: Track) {
    const e = t.e, p = e.props, cs = String(p.callsign ?? ''); let c = String(p.color ?? '');
    switch (e.kind) { case 'subway': { const cs = consistOf(String(p.route ?? ''), CONSISTS.get(e.source)); t.model = cs ? trainOf(cs.model, cs.cars, (k) => k in MODELS)?.[0][0] ?? 'subway' : 'subway'; break; } case 'lightrail': { const cs = consistOf(String(p.route ?? ''), CONSISTS.get(e.source)), m = RAILS.get(e.source)?.model; t.model = cs ? trainOf(cs.model, cs.cars, (k) => k in MODELS)?.[0][0] ?? 'trolley' : m === 'flexity' ? 'flexA' : m && MODELS[m] ? m : 'trolley'; break; } case 'commuter': { const cs = consistOf(String(p.route ?? ''), CONSISTS.get(e.source)); t.model = cs ? trainOf(cs.model, cs.cars, (k) => k in MODELS)?.[0][0] ?? 'coach' : 'coach'; c ||= '#80276C'; break; } case 'amtrak': t.model = 'coach'; c ||= '#1c5c8c'; break; case 'bus': t.model = 'bus'; c ||= '#FFC72C'; break; case 'silverline': t.model = 'artic'; c = '#8a959c'; break; case 'shuttle': t.model = 'shuttle'; c ||= '#b5653a'; break; case 'ferry': t.model = 'ferry'; c = '#2f86a6'; break; case 'helicopter': t.model = 'heli'; c ||= '#c25b3a'; break; case 'aircraft': t.model = aircraftModel(String(p.type ?? ''), String(p.category ?? '')); c = AIRLINE.find(([r]) => r.test(cs))?.[1] ?? c; c ||= '#7d8a94'; break;
      case 'vessel': t.model = ({ cargo: 'container', container: 'container', tanker: 'tanker', tug: 'tug', pilot: 'boat', passenger: 'ferry', ferry: 'ferry', cruise: 'cruise', sailing: 'sail', fishing: 'fishing', research: 'fishing' } as any)[String(p.class)] ?? 'boat'; { const m = CITY.ships?.[String(p.class)]; if (m && MODELS[m]) t.model = m; } c ||= ({ cargo: '#3a5a7a', container: '#3a5a7a', tanker: '#9a4a38', tug: '#c98a2b', cruise: '#2f6da8', sailing: '#e8dcc0', fishing: '#3d7d78' } as any)[String(p.class)] ?? '#56707f'; break; }
    if (c) t.color.set(c);
  }
  drop(id: string) { if ((this.replays.has(id) || this.flights.has(id)) && this.playback === 1) { this.dying.add(id); return; } this.tracks.delete(id); this.replays.delete(id); this.flights.delete(id); if (this.selected === id) this.selected = null; }
  clear() { this.tracks.clear(); this.replays.clear(); this.flights.clear(); this.dying.clear(); }
  pos(id: string): THREE.Vector3 | null { const t = this.tracks.get(id); return t ? new THREE.Vector3(t.x, t.y, t.z) : null; }
  private b(k: string, ghost: boolean) { const key = k + (ghost ? '!' : ''); let b = this.batch.get(key); if (!b) this.batch.set(key, (b = new Batch(MODELS[k].geo, ghost, this.group, (o) => this.en.casters.push(o)))); return b; }
  /** visual exaggeration so miniatures stay legible as the view widens */
  scaleOf(t: Track, mpp: number): number { const L = t.kind === 'vessel' ? Math.max(8, Number(t.e.props.length) || 20) : t.model === 'flexA' ? FLEX.len : MODELS[t.model].len, air = t.kind === 'aircraft' || t.kind === 'helicopter'; const px = air ? (t.model === 'ga' || t.model === 'heli' ? 14 : 22) : t.kind === 'ferry' ? 20 : t.kind === 'vessel' ? 15 : t.kind === 'bus' || t.kind === 'shuttle' ? 9.5 : t.kind === 'commuter' || t.kind === 'amtrak' ? 11 : 10; return Math.max(1, Math.min((px * mpp) / L, air ? 46 : 16)); }
  update(now: number, dt: number, skew: number) {
    const mpp = this.en.mpp, city = this.en.city, o = this.o, fr = this.en.frustum, sph = new THREE.Sphere(); this.visible.length = 0; this.dotN = 0; this.wakeN = 0; const dp = this.dots.geometry.getAttribute('position') as THREE.BufferAttribute, dc = this.dots.geometry.getAttribute('col') as THREE.BufferAttribute, dotA = Math.min(1, Math.max(0, (mpp - 4.5) / 6)), srv = Date.now() + skew, tide = U.uTide.value;
    const tp = this.trailMesh.geometry.getAttribute('position') as THREE.BufferAttribute, tc = this.trailMesh.geometry.getAttribute('col') as THREE.BufferAttribute; let tn = 0;
    for (const m of this.lines.children as THREE.Mesh[]) (m.material as THREE.ShaderMaterial).uniforms.uMpp.value = mpp;
    const flightAt = this.flightClock.tick(srv - FLIGHT_DELAY_MS, this.lastFrame ? now - this.lastFrame : 0); this.lastFrame = now;
    for (const t of this.tracks.values()) {
      if (parkedHidden(t.e, (id) => this.tracks.has(id) || this.dying.has(id))) continue;
      const rp = this.replays.get(t.e.id);
      if (rp && this.playback === 1) {
        const at = srv - this.delayOf(t.e);
        if (this.dying.has(t.e.id) && rp.ended(at)) { this.tracks.delete(t.e.id); this.replays.delete(t.e.id); this.dying.delete(t.e.id); continue; }
        const a = this.net ? rp.at(at, this.net) : null; if (!a) continue;
        if ('path' in a) { t.path = a.path; t.s0 = t.s1 = a.s; t.sgn = a.sgn; }
        else { const h = ((t.e.heading ?? t.hd) * Math.PI) / 180, L = FLEX.len; t.path = new Path(Float32Array.from([a.x - Math.sin(h) * L, a.z + Math.cos(h) * L, -1, 0, a.x, a.z, -1, 0])); t.s0 = t.s1 = t.path.len; t.sgn = 1; }
        t.t0 = now - 1; t.T = 1;
      }
      const k = Math.min(1, (now - t.t0) / t.T), px = t.x, pz = t.z; let pitch = 0, bank = 0;
      const fl = this.playback === 1 ? this.flights.get(t.e.id) : undefined, p = fl?.at(flightAt);
      if (fl && this.dying.has(t.e.id) && (!p || p.coast >= COAST_MS)) { this.tracks.delete(t.e.id); this.flights.delete(t.e.id); this.dying.delete(t.e.id); continue; }
      if (p) {   // an aircraft, from its queue of reports: smooth between them, on along its course past the last
        const dh = ((((p.hd - t.hd) % 360) + 540) % 360) - 180; t.x = p.x; t.z = p.z; t.hd = p.hd; t.coast = p.coast;
        t.bank = (t.bank ?? 0) + (Math.max(-0.4, Math.min(0.4, (dh / Math.max(dt, 1e-3)) * 0.13)) - (t.bank ?? 0)) * (1 - Math.exp(-dt * 3)); bank = t.bank;
        const g = Math.max(0, city.height(t.x, t.z)), ty = p.y === -2 ? g + 0.1 : Math.max(g + 0.1, skyY(p.y)); t.y += (ty - t.y) * (1 - Math.exp(-dt * 2.5)); pitch = p.y === -2 ? 0 : Math.max(-0.12, Math.min(0.25, p.vy * 0.016)); if (p.y === -2) bank = 0;
      } else if (DR.has(t.kind)) {
        const age = Math.min(25, Math.max(0, (this.playback !== 1 ? 0 : (srv - t.lastFix) / 1000))), tx = t.x1 + t.vx * age, tz = t.z1 + t.vz * age, e = 1 - Math.exp(-dt * (this.playback !== 1 ? 5 : 1.6)); if (Math.hypot(tx - t.x, tz - t.z) > 6000) { t.x = tx; t.z = tz; } if (this.playback !== 1) { t.x = t.x0 + (t.x1 - t.x0) * k; t.z = t.z0 + (t.z1 - t.z0) * k; } else { t.x += t.vx * dt; t.z += t.vz * dt; t.x += (tx - t.x) * e; t.z += (tz - t.z) * e; }
        const hd = t.e.heading ?? t.hd, dh = ((((hd - t.hd) % 360) + 540) % 360) - 180; t.hd += dh * (1 - Math.exp(-dt * 2)); bank = Math.max(-0.4, Math.min(0.4, dh * 0.03));
        if (t.kind === 'vessel') t.y = waterY(tide, city.height(t.x, t.z)) + Math.sin(now * 0.001 + t.seed * 9) * 0.12; else { const alt = t.y1 === -2 ? -2 : t.y1 + t.vy * age, g = Math.max(0, city.height(t.x, t.z)), ty = alt === -2 ? g + 0.1 : Math.max(g + 0.1, skyY(alt)); t.y += (ty - t.y) * (1 - Math.exp(-dt * 1.2)); pitch = alt === -2 ? 0 : Math.max(-0.12, Math.min(0.25, t.vy * 0.016)); if (alt === -2) bank = 0; }
      } else if (t.path) {
        t.s = t.s0 + (t.s1 - t.s0) * k; t.path.at(t.s, o); t.x = o.x; t.z = o.z; t.y = o.y === -1 ? city.height(o.x, o.z) + 0.25 : t.kind === 'ferry' ? waterY(tide, city.height(o.x, o.z)) : o.y; t.u = o.u; let hd = Math.atan2(o.tx * t.sgn, -o.tz * t.sgn) * 57.2958; const dh = ((((hd - t.hd) % 360) + 540) % 360) - 180; t.hd += dh * (1 - Math.exp(-dt * 7));
      } else { t.x = t.x0 + (t.x1 - t.x0) * k; t.z = t.z0 + (t.z1 - t.z0) * k; t.u = 0; t.y = t.kind === 'ferry' ? waterY(tide, city.height(t.x, t.z)) : Math.max(city.height(t.x, t.z), 0) + 0.25; const mv = Math.hypot(t.x1 - t.x0, t.z1 - t.z0); const hd = mv > 8 ? Math.atan2(t.x1 - t.x0, -(t.z1 - t.z0)) * 57.2958 : (t.e.heading ?? t.hd); const dh = ((((hd - t.hd) % 360) + 540) % 360) - 180; t.hd += dh * (1 - Math.exp(-dt * 3)); }
      if (!this.show(t)) continue; t.fade = Math.min(1, t.fade + dt * 1.5); const sc = this.scaleOf(t, mpp), model = MODELS[t.model]; const air = t.kind === 'aircraft' || t.kind === 'helicopter';
      if (this.trails && (air || t.kind === 'ferry' || t.kind === 'vessel')) { const dtm = air ? 700 : 2500, cap = air ? 110 : 90; if (now - t.tt > dtm / Math.max(1, this.playback)) { t.tt = now; if (Math.hypot(px - t.x, pz - t.z) < 3000 && (t.tn === 0 || Math.hypot(t.trail[((t.ti + cap - 1) % cap) * 3] - t.x, t.trail[((t.ti + cap - 1) % cap) * 3 + 2] - t.z) > (air ? 18 : 5))) { if (!t.trail.length) t.trail = new Float32Array(cap * 3); t.trail.set([t.x, t.y + (air ? 2 * sc : 0.8), t.z], t.ti * 3); t.ti = (t.ti + 1) % cap; t.tn = Math.min(cap, t.tn + 1); } } const L = t.tn; if (L > 1 && (!t.e.props.onGround || !air)) { let lx = t.x, ly = t.y + (air ? 2 * sc : 0.8), lz = t.z; for (let i = 1; i <= L && tn < 39990; i++) { const j = ((t.ti - i + cap) % cap) * 3, a = (1 - i / (L + 1)) ** 1.5 * (t.e.id === this.selected ? 0.95 : 0.42) * t.fade; if (Math.hypot(lx - t.trail[j], lz - t.trail[j + 2]) < 2500) { tp.setXYZ(tn, lx, ly, lz); tp.setXYZ(tn + 1, t.trail[j], t.trail[j + 1], t.trail[j + 2]); tc.setXYZW(tn, 0.95, 0.95, 0.92, a); tc.setXYZW(tn + 1, 0.95, 0.95, 0.92, a * 0.95); tn += 2; } lx = t.trail[j]; ly = t.trail[j + 1]; lz = t.trail[j + 2]; } } }
      sph.center.set(t.x, t.y, t.z); sph.radius = model.len * sc * 6; if (!fr.intersectsSphere(sph)) continue; this.visible.push(t); const sel = t.e.id === this.selected ? 1 : t.e.id === this.hover ? 0.6 : 0, ghost = t.u === 1;
      if (dotA > 0.01 && !air && this.dotN < 3000) { dp.setXYZ(this.dotN, t.x, t.y + 4 * sc, t.z); dc.setXYZW(this.dotN++, t.color.r, t.color.g, t.color.b, dotA * t.fade * (t.kind === 'bus' ? 0.75 : 1) * (ghost ? 0.6 : 1)); }
      if (t.path && (this.rail[String(t.e.props.route)] || rp) && t.kind !== 'ferry' && t.kind !== 'silverline') this.consist(t, sc, sel, ghost);
      else { const sx = t.kind === 'vessel' ? (Math.max(8, Number(t.e.props.length) || 20) / model.len) * sc : sc; this.E.set(pitch, (-t.hd * Math.PI) / 180, -bank); this.Q.setFromEuler(this.E); this.V.set(t.x, t.y, t.z); this.S.setScalar(sx * t.fade); this.M.compose(this.V, this.Q, this.S); this.b(t.model, ghost).add(this.M, t.color, t.seed, sel); }
      if ((t.kind === 'vessel' || t.kind === 'ferry') && this.wakeN < 128) { const v = t.kind === 'ferry' ? (t.path ? Math.abs(t.s1 - t.s0) / (t.T / 1000) : Math.hypot(t.x1 - t.x0, t.z1 - t.z0) / (t.T / 1000)) : t.speed; if (v > 1 && k < 1.01) { const L = model.len * sc * (t.kind === 'vessel' ? (Math.max(8, Number(t.e.props.length) || 20) / model.len) : 1); this.E.set(0, (-t.hd * Math.PI) / 180, 0); this.Q.setFromEuler(this.E); this.V.set(t.x, waterY(tide, city.height(t.x, t.z)) + 0.25, t.z); this.S.set(L * 1.5, 1, L * Math.min(6, 1.5 + v * 0.45)); this.M.compose(this.V, this.Q, this.S); this.wake.setMatrixAt(this.wakeN++, this.M); } }
    }
    for (const b of this.batch.values()) b.flush(); for (const a of [dp, dc]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.dotN * a.itemSize); a.needsUpdate = this.dotN > 0; } this.dots.geometry.setDrawRange(0, this.dotN); this.dots.visible = this.dotN > 0; for (const a of [tp, tc]) { a.clearUpdateRanges(); a.addUpdateRange(0, tn * a.itemSize); a.needsUpdate = tn > 0; } this.trailMesh.geometry.setDrawRange(0, tn); this.trailMesh.visible = tn > 0; this.wake.count = this.wakeN; this.wake.visible = this.wakeN > 0; this.wake.instanceMatrix.needsUpdate = this.wakeN > 0;
  }
  /** Multi-car trains bend along the track. */
  private consist(t: Track, sc: number, sel: number, ghost: boolean) {
    if (t.model === 'flexA') { // five modules of their own lengths, the car's middle at the reported place, each module on the curve
      const p = t.path!, o = this.o; let from = -FLEX.len / 2;
      for (const [k, l] of FLEX.modules) { const s = t.s - t.sgn * (from + l / 2) * sc; from += l; p.at(s, o); let { x, y, z } = o; const over = s < 0 ? s : s > p.len ? s - p.len : 0; x += o.tx * over; z += o.tz * over; if (y === -1) y = this.en.city.height(x, z) + 0.25; this.E.set(0, Math.atan2(-o.tx * t.sgn, -o.tz * t.sgn), 0); this.Q.setFromEuler(this.E); this.V.set(x, y, z); this.S.setScalar(sc * t.fade); this.M.compose(this.V, this.Q, this.S); this.b(k, ghost || o.u === 1).add(this.M, t.color, t.seed, sel); }
      return;
    }
    const cs = t.kind === 'commuter' || t.kind === 'subway' || t.kind === 'lightrail' ? consistOf(String(t.e.props.route ?? ''), CONSISTS.get(t.e.source)) : undefined;
    if (cs) { // the train as it is made up, front to back; far out, its first cars and the last
      const all = trainOf(cs.model, cs.cars, (k) => k in MODELS) ?? [['coach', false] as [string, boolean]], cars = sc > 3 && all.length > 4 ? [...all.slice(0, 3), all[all.length - 1]] : all, p = t.path!, o = this.o; let from = 0;
      for (const [k, rev] of cars) { const l = MODELS[k].len, s = t.s - t.sgn * (from + l / 2) * sc; from += l + 0.6; p.at(s, o); let { x, y, z } = o; const over = s < 0 ? s : s > p.len ? s - p.len : 0; x += o.tx * over; z += o.tz * over; if (y === -1) y = this.en.city.height(x, z) + 0.25; this.E.set(0, Math.atan2(-o.tx * t.sgn, -o.tz * t.sgn) + (rev ? Math.PI : 0), 0); this.Q.setFromEuler(this.E); this.V.set(x, y, z); this.S.setScalar(sc * t.fade); this.M.compose(this.V, this.Q, this.S); this.b(k, ghost || o.u === 1).add(this.M, t.color, t.seed, sel); }
      return;
    }
    const p = t.path!, o = this.o, rawCars = Number(t.e.props.cars) || 1, cars = t.kind === 'subway' ? Math.max(rawCars, t.e.props.route === 'Blue' || t.e.props.route === 'Red' || t.e.props.route === 'Orange' ? 6 : 1) : t.kind === 'lightrail' ? Math.min(2, Math.max(1, rawCars)) : 6, shown = sc > 3 ? Math.min(cars, t.kind === 'lightrail' ? 2 : 4) : cars, M = t.kind === 'commuter' || t.kind === 'amtrak' ? 'coach' : t.model, step = (MODELS[M].len + 0.8) * sc;
    for (let i = 0; i < shown; i++) { const s = t.s - t.sgn * step * (i - (sc > 3 ? (shown - 1) / 2 : 0)); p.at(s, o); let { x, y, z } = o; const over = s < 0 ? s : s > p.len ? s - p.len : 0; x += o.tx * over; z += o.tz * over; const sl = t.sgn; this.E.set(0, Math.atan2(-o.tx * sl, -o.tz * sl) + 0, 0); this.Q.setFromEuler(this.E); this.V.set(x, y, z); this.S.setScalar(sc * t.fade); this.M.compose(this.V, this.Q, this.S); this.b(i === 0 && M === 'coach' ? 'loco' : M, ghost || o.u === 1).add(this.M, t.color, t.seed, sel); }
  }
  /** nearest visible thing to a screen point */
  pick(px: number, py: number, cam: THREE.Camera, w: number, h: number, r = 18): Track | null { let best: Track | null = null, bd = r * r; const v = this.V, mpp = this.en.mpp; for (const t of this.visible) { v.set(t.x, t.y + 1.5 * this.scaleOf(t, mpp), t.z).project(cam); const dx = ((v.x + 1) / 2) * w - px, dy = ((1 - v.y) / 2) * h - py, d = dx * dx + dy * dy; if (d < bd && v.z < 1) { bd = d; best = t; } } return best; }
}
