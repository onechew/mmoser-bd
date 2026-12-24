import { Path } from './path.ts';

/**
 * Streetcars on their rails. The bake's tracks.json is a network of tram track (tools/bake/tracks.py); each report is
 * placed on the nearest rail that runs the way the car is heading, and the car is replayed some time behind the present,
 * moving between two real reports along the track. Nothing is drawn that was not between two reports.
 */
export interface TracksFile { v: 1; nodes: [number, number][]; /** [a, b, oneway (1 a→b, -1 b→a, 0 both), tunnel, x0, z0, x1, z1, …] */ edges: number[][] }
/** A place on the network: `s` metres from the edge's node a, travelling a→b when `fwd`. */
export interface Snap { edge: number; s: number; fwd: boolean; d: number }
export interface Fix { t: number; x: number; z: number; hd?: number; stopped: boolean; /** from the history recording, timed when the server saw it rather than when it was made */ recorded?: boolean }
type State = number; // edge * 2 + (fwd ? 0 : 1)

/** Sharpest change of direction allowed from one edge to the next (cos 40°), as in the bake. */
const TURN = Math.cos((40 * Math.PI) / 180);
const NEAR = 25, CELL = 50;
const O = { x: 0, y: 0, z: 0, tx: 0, tz: 0, u: 0 };

interface Edge { a: number; b: number; oneway: number; path: Path; /** unit tangents a→b at each end */ t0: [number, number]; t1: [number, number] }

export class TrackNet {
  edges: Edge[] = []; private out = new Map<number, State[]>(); private grid = new Map<string, number[]>();
  constructor(d: TracksFile) {
    for (const r of d.edges) {
      const [a, b, oneway, tunnel] = r, c = r.slice(4), n = c.length / 2, p = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { p[i * 4] = c[i * 2]; p[i * 4 + 1] = c[i * 2 + 1]; p[i * 4 + 2] = -1; p[i * 4 + 3] = tunnel ? 1 : 0; }
      const path = new Path(p), e = this.edges.length, h = Math.min(1, path.len / 2);
      path.at(h, O); const t0: [number, number] = [O.tx, O.tz]; path.at(path.len - h, O); const t1: [number, number] = [O.tx, O.tz];
      this.edges.push({ a, b, oneway, path, t0, t1 });
      (this.out.get(a) ?? this.out.set(a, []).get(a)!).push(e * 2); (this.out.get(b) ?? this.out.set(b, []).get(b)!).push(e * 2 + 1);
      // every cell the edge passes through, stepping at most half a cell, so long straight segments are found in the middle too
      for (let i = 0; i < n - 1; i++) {
        const x0 = c[i * 2], z0 = c[i * 2 + 1], x1 = c[i * 2 + 2], z1 = c[i * 2 + 3], m = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (CELL / 2));
        for (let j = 0; j <= m; j++) {
          const x = x0 + ((x1 - x0) * j) / Math.max(1, m), z = z0 + ((z1 - z0) * j) / Math.max(1, m);
          const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`, l = this.grid.get(k) ?? this.grid.set(k, []).get(k)!; if (l.at(-1) !== e) l.push(e);
        }
      }
    }
  }
  private near(x: number, z: number): Set<number> {
    const out = new Set<number>(), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of this.grid.get(`${cx + i},${cz + j}`) ?? []) out.add(e);
    return out;
  }
  /** The rail a report belongs on: the nearest within 25 m, running the way the car heads, keeping to the rail it was on. */
  snap(x: number, z: number, hd?: number, prev?: Snap | null): Snap | null {
    let best: Snap | null = null, bc = Infinity;
    const hx = hd == null ? 0 : Math.sin((hd * Math.PI) / 180), hz = hd == null ? 0 : -Math.cos((hd * Math.PI) / 180);
    for (const e of this.near(x, z)) {
      const E = this.edges[e], [s, d] = E.path.project(x, z); if (d > NEAR) continue; E.path.at(s, O);
      for (const fwd of [true, false]) {
        const dot = (O.tx * hx + O.tz * hz) * (fwd ? 1 : -1);
        let c = d + (hd != null && dot < 0.5 ? 30 : 0) + ((E.oneway === 1 && !fwd) || (E.oneway === -1 && fwd) ? 1000 : 0);
        if (prev && prev.fwd === fwd) c -= prev.edge === e ? 2 : this.touches(prev.edge, e) ? 1 : 0;
        if (c < bc) { bc = c; best = { edge: e, s, fwd, d }; }
      }
    }
    return best;
  }
  private touches(a: number, b: number) { const A = this.edges[a], B = this.edges[b]; return A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b; }
  at(p: Snap) { this.edges[p.edge].path.at(p.s, O); return { x: O.x, z: O.z }; }
  private len(st: State) { return this.edges[st >> 1].path.len; }
  private endNode(st: State) { const E = this.edges[st >> 1]; return st & 1 ? E.a : E.b; }
  private tin(st: State): [number, number] { const E = this.edges[st >> 1]; return st & 1 ? [-E.t0[0], -E.t0[1]] : E.t1; }
  private tout(st: State): [number, number] { const E = this.edges[st >> 1]; return st & 1 ? [-E.t1[0], -E.t1[1]] : E.t0; }
  private allowed(st: State) { const o = this.edges[st >> 1].oneway; return o === 0 || (o === 1) === !(st & 1); }
  /** The track from one place to another, along the shortest way a streetcar can run, or null beyond maxLen. */
  route(a: Snap, b: Snap, maxLen: number): Path | null {
    const sa: State = a.edge * 2 + (a.fwd ? 0 : 1), sb: State = b.edge * 2 + (b.fwd ? 0 : 1);
    const along = (p: Snap) => (p.fwd ? p.s : this.edges[p.edge].path.len - p.s);
    // the same rail: ahead, or a few metres behind (a stopped car's GPS drifting), is no reason to go round a loop
    if (sa === sb && along(b) >= along(a) - 15) return this.build([[sa, along(a), Math.max(along(a), along(b))]]);
    // Dijkstra over directed edges; dist is to the start of a state
    const dist = new Map<State, number>(), prev = new Map<State, State>(), q: [number, State][] = [];
    const start = this.len(sa) - along(a); let found = false;
    const push = (d: number, st: State, from: State) => { if (d > maxLen || d >= (dist.get(st) ?? Infinity)) return; dist.set(st, d); prev.set(st, from); q.push([d, st]); };
    for (const nx of this.out.get(this.endNode(sa)) ?? []) if (nx >> 1 !== sa >> 1 && this.allowed(nx) && dot(this.tin(sa), this.tout(nx)) >= TURN) push(start, nx, sa);
    while (q.length) {
      q.sort((x, y) => y[0] - x[0]); const [d, st] = q.pop()!; if (d > (dist.get(st) ?? Infinity)) continue;
      if (st === sb) { found = d + along(b) <= maxLen; break; }
      const nd = d + this.len(st);
      for (const nx of this.out.get(this.endNode(st)) ?? []) if (nx >> 1 !== st >> 1 && this.allowed(nx) && dot(this.tin(st), this.tout(nx)) >= TURN) push(nd, nx, st);
    }
    if (!found) return null;
    // the edges between, walking back from the one before b (b may be a itself, after a whole lap)
    const chain: State[] = []; for (let st = prev.get(sb); st !== undefined && st !== sa; st = prev.get(st)) chain.push(st);
    chain.reverse();
    return this.build([[sa, along(a), this.len(sa)], ...chain.map((st): [State, number, number] => [st, 0, this.len(st)]), [sb, 0, along(b)]]);
  }
  /** join pieces [state, from, to] (metres along the direction of travel) into one path */
  private build(pieces: [State, number, number][]): Path {
    const out: number[] = [];
    const put = (x: number, z: number, u: number) => { const n = out.length; if (n && Math.hypot(out[n - 4] - x, out[n - 3] - z) < 0.05) return; out.push(x, z, -1, u); };
    for (const [st, from, to] of pieces) {
      const E = this.edges[st >> 1], p = E.path, L = p.len, raw = (s: number) => (st & 1 ? L - s : s);
      p.at(raw(from), O); put(O.x, O.z, O.u);
      const idx = Array.from({ length: p.n }, (_, i) => i).filter((i) => { const s = st & 1 ? L - p.s[i] : p.s[i]; return s > from && s < to; });
      if (st & 1) idx.reverse();
      for (const i of idx) put(p.p[i * 4], p.p[i * 4 + 1], p.p[i * 4 + 3]);
      p.at(raw(to), O); put(O.x, O.z, O.u);
    }
    if (out.length === 4) out.push(out[0] + 0.01, out[1], -1, out[3]);
    return new Path(Float32Array.from(out));
  }
  /** a path standing still at one place on the track, facing the way of travel */
  hold(p: Snap): { path: Path; s: number; sgn: 1 | -1 } { return { path: this.edges[p.edge].path, s: p.s, sgn: p.fwd ? 1 : -1 }; }
}
const dot = (a: [number, number], b: [number, number]) => a[0] * b[0] + a[1] * b[1];

/** How far along a segment, k from 0 to 1: even, or easing out of and into a stop. Exact at both ends. */
export function ease(k: number, fromRest: boolean, toRest: boolean): number {
  k = Math.min(1, Math.max(0, k));
  return fromRest && toRest ? k * k * (3 - 2 * k) : fromRest ? k * k : toRest ? 1 - (1 - k) * (1 - k) : k;
}

export type Placed = { path: Path; s: number; sgn: 1 | -1 } | { x: number; z: number };
/** One car's recent reports, and where it was at any moment between them. */
export class Replay {
  fixes: Fix[] = []; private snaps = new Map<number, Snap | null>(); private segs = new Map<string, Path | null>();
  push(f: Fix) {
    if (this.fixes.some((g) => g.t === f.t)) return;
    // the recording saw this report up to a poll later than it was made: keep the report's own time
    const same = this.fixes.findIndex((g) => g.recorded !== f.recorded && Math.abs(g.t - f.t) < 30e3 && Math.hypot(g.x - f.x, g.z - f.z) < 1.5); // the recording rounds to about a metre
    if (same >= 0) { if (f.recorded) return; const g = this.fixes.splice(same, 1)[0]; this.snaps.delete(g.t); }
    let i = this.fixes.length; while (i > 0 && this.fixes[i - 1].t > f.t) i--;
    this.fixes.splice(i, 0, f);
    while (this.fixes.length > 12) { const g = this.fixes.shift()!; this.snaps.delete(g.t); }
    // a new report can change the segments around it, and whether a neighbour was a GPS spike: route again (a few ms)
    this.segs.clear();
  }
  get last() { return this.fixes.at(-1); }
  ended(t: number) { const l = this.last; return !l || t > l.t; }
  private snap(i: number, net: TrackNet): Snap | null {
    const f = this.fixes[i]; if (this.snaps.has(f.t)) return this.snaps.get(f.t)!;
    const s = net.snap(f.x, f.z, f.hd, i > 0 ? this.snaps.get(this.fixes[i - 1].t) : null); this.snaps.set(f.t, s); return s;
  }
  /** The reports to replay: all but a lone one off every rail between two on it (a GPS spike). */
  private kept(net: TrackNet): number[] {
    const out: number[] = [], F = this.fixes;
    for (let i = 0; i < F.length; i++) { const s = this.snap(i, net); if (!s && i > 0 && i < F.length - 1 && this.snap(i - 1, net) && this.snap(i + 1, net)) continue; out.push(i); }
    return out;
  }
  /** Where the car was at time t, or null before it has two reports. */
  at(t: number, net: TrackNet): Placed | null {
    const K = this.kept(net), F = this.fixes; if (K.length < 2) return null;
    let j = K.length - 2; while (j > 0 && F[K[j]].t > t) j--;
    const i = K[j], n = K[j + 1], A = F[i], B = F[n], k = Math.min(1, Math.max(0, (t - A.t) / (B.t - A.t)));
    const a = this.snap(i, net), b = this.snap(n, net);
    if (!a || !b) { // off the network: straight, from and to the rail where one end is on it
      const e = ease(k, A.stopped, B.stopped), p = a ? net.at(a) : A, q = b ? net.at(b) : B;
      return { x: p.x + (q.x - p.x) * e, z: p.z + (q.z - p.z) * e };
    }
    const key = `${A.t}:${B.t}`;
    if (!this.segs.has(key)) this.segs.set(key, net.route(a, b, 3 * Math.hypot(B.x - A.x, B.z - A.z) + 300));
    const p = this.segs.get(key);
    if (!p) return net.hold(k >= 1 ? b : a);
    return { path: p, s: ease(k, A.stopped, B.stopped) * p.len, sgn: 1 };
  }
}
