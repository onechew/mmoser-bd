/**
 * An aircraft drawn from a queue of its reports instead of chasing the newest one. It is shown FLIGHT_DELAY_MS behind
 * the present, so the moment drawn always has several reports on each side (they come every 4 to 6 s), and it moves on
 * a curve through them. Where it points and how fast it goes at each report come from the reports around it (the way
 * it actually flew), not from the heading that report gives; each report is also pulled halfway to the line between its
 * neighbours, which evens out reports whose timing wobbles. Past the last report (the feed is late or down) it carries
 * on along its course, its turn easing out, for up to COAST_MS.
 */
export const FLIGHT_DELAY_MS = 30_000;
export const COAST_MS = 60_000;
/** how many reports are kept: enough to reach well behind the moment drawn */
const KEEP = 16;
/** faster than any aircraft (m/s): a jump like this is a different aircraft or a bad report, so the queue starts over */
const JUMP = 450;
/** a turn in progress when reports stop eases out over this many seconds, at most at a standard rate turn (3°/s) */
const TURN_EASE = 20, TURN_MAX = 3;
/** reports further apart than this (s) are not used to judge each other's way */
const NEAR = 30;
/** a reported heading within this many degrees of the way the reports go is averaged with it; further off, it is taken
 *  to be wrong and the way is used */
export const HEADING_TOLERANCE = 15;

/** A velocity turned halfway to the reported heading, when that is within HEADING_TOLERANCE of it. */
function balance(vx: number, vz: number, hd: number | null | undefined): [number, number] {
  const sp = Math.hypot(vx, vz); if (hd == null || sp < 0.5) return [vx, vz];
  const way = Math.atan2(vx, -vz) / R, d = wrap(hd - way); if (Math.abs(d) > HEADING_TOLERANCE) return [vx, vz];
  const h = (way + d / 2) * R; return [Math.sin(h) * sp, -Math.cos(h) * sp];
}

/** One report, in scene metres: heading in degrees (0 north, 90 east), speed and climb in m/s; y is the altitude in
 *  metres, or -2 on the ground. */
export interface FlightFix { t: number; x: number; z: number; y: number; hd?: number | null; v?: number | null; vr?: number | null }
/** Where the aircraft is drawn: heading and climb as it moves there, and how long past its last report it has coasted. */
export interface FlightAt { x: number; z: number; y: number; hd: number; vy: number; coast: number }
/** A report as the curve uses it: its place (evened out) and its velocity (m/s), judged from the reports around it. */
interface Node { t: number; x: number; z: number; y: number; vx: number; vz: number; vy: number; ground: boolean; hd: number }

const R = Math.PI / 180;
const wrap = (d: number) => ((((d % 360) + 540) % 360) - 180);
const vel = (f: FlightFix): [number, number] | null => (f.hd == null || f.v == null ? null : [Math.sin(f.hd * R) * f.v, -Math.cos(f.hd * R) * f.v]);

export class Flight {
  fixes: FlightFix[] = [];
  private nodes: Node[] = [];

  push(f: FlightFix) {
    const F = this.fixes;
    if (F.some((g) => g.t === f.t || (g.x === f.x && g.z === f.z && g.y === f.y && Math.abs(g.t - f.t) < 15e3))) return;   // a report seen again
    const l = F.at(-1);
    if (l && f.t > l.t && Math.hypot(f.x - l.x, f.z - l.z) / Math.max(1, (f.t - l.t) / 1000) > JUMP) F.length = 0;
    let i = F.length; while (i > 0 && F[i - 1].t > f.t) i--;
    F.splice(i, 0, f);
    if (F.length > KEEP) F.splice(0, F.length - KEEP);
    this.nodes = F.map((_, k) => this.node(k));
  }

  /** a report's place and velocity, from its neighbours where it has them within NEAR seconds */
  private node(i: number): Node {
    const F = this.fixes, f = F[i], a = F[i - 1], b = F[i + 1], ground = f.y === -2;
    const both = a && b && (f.t - a.t) / 1000 < NEAR && (b.t - f.t) / 1000 < NEAR;
    let x = f.x, z = f.z, y = f.y, vx: number, vz: number, vy: number;
    if (both) {
      const span = (b.t - a.t) / 1000, k = (f.t - a.t) / (b.t - a.t);
      [vx, vz] = balance((b.x - a.x) / span, (b.z - a.z) / span, f.hd);
      x = (f.x + a.x + (b.x - a.x) * k) / 2; z = (f.z + a.z + (b.z - a.z) * k) / 2;   // halfway to the line between its neighbours
      const air = !ground && a.y !== -2 && b.y !== -2;
      vy = air ? (b.y - a.y) / span : 0; if (air) y = (f.y + a.y + (b.y - a.y) * k) / 2;
    } else {
      // an end of the queue: the way to its neighbour, at its reported speed, balanced with its reported heading
      const g = a ?? b, s = g ? (f.t - g.t) / 1000 : 0, v = vel(f);
      if (g && Math.abs(s) < NEAR && Math.hypot(f.x - g.x, f.z - g.z) > 1) {
        const cx = (f.x - g.x) / s, cz = (f.z - g.z) / s, k = f.v != null ? f.v / Math.hypot(cx, cz) : 1;
        [vx, vz] = balance(cx * k, cz * k, f.hd);
      } else [vx, vz] = v ?? [0, 0];
      vy = ground ? 0 : f.vr ?? 0;
    }
    const sp = Math.hypot(vx, vz);
    return { t: f.t, x, z, y, vx, vz, vy, ground, hd: sp > 0.5 ? (Math.atan2(vx, -vz) / R + 360) % 360 : f.hd ?? 0 };
  }

  /** Where it is at time t (ms, the feed's clock), or null with no reports. */
  at(t: number): FlightAt | null {
    const N = this.nodes; if (!N.length) return null;
    const A = N[0], L = N[N.length - 1];
    if (t <= A.t) {   // before the first report: back along its course, so a new aircraft is already flying
      const s = Math.max(-30, (t - A.t) / 1000);
      return { x: A.x + A.vx * s, z: A.z + A.vz * s, y: A.y, hd: A.hd, vy: 0, coast: 0 };
    }
    if (t >= L.t) return this.coast(t);
    let i = N.length - 2; while (i > 0 && N[i].t > t) i--;
    return between(N[i], N[i + 1], t);
  }

  /** Past the last report: on along its course, at its speed and climb, its turn (from the last reports) easing out. */
  private coast(t: number): FlightAt {
    const N = this.nodes, L = N[N.length - 1], P = N.length > 1 ? N[N.length - 2] : null, ms = Math.min(t - L.t, COAST_MS), s = ms / 1000, v = Math.hypot(L.vx, L.vz);
    const w = P ? Math.max(-TURN_MAX, Math.min(TURN_MAX, wrap(L.hd - P.hd) / Math.max(1, (L.t - P.t) / 1000))) : 0;
    const head = (q: number) => L.hd + w * TURN_EASE * (1 - Math.exp(-q / TURN_EASE));
    let x = L.x, z = L.z;
    if (!w) { x += L.vx * s; z += L.vz * s; }
    else for (let q = 0; q < s; q += 1) { const d = Math.min(1, s - q), h = head(q + d / 2) * R; x += Math.sin(h) * v * d; z -= Math.cos(h) * v * d; }
    return { x, z, y: L.ground ? -2 : Math.max(0, L.y + L.vy * s), hd: ((head(s) % 360) + 360) % 360, vy: L.vy, coast: ms };
  }
}

/** Between two reports: a cubic curve through both, leaving each at its own velocity (Hermite). A velocity that points
 *  away from where the aircraft went next gives way to the straight line between them. */
function between(A: Node, B: Node, t: number): FlightAt {
  const T = (B.t - A.t) / 1000, u = (t - A.t) / (B.t - A.t), cx = B.x - A.x, cz = B.z - A.z, len = Math.hypot(cx, cz);
  const tangent = (n: Node): [number, number] => {
    if (T > 60) return [cx, cz];
    let mx = n.vx * T, mz = n.vz * T; if (len > 1 && mx * cx + mz * cz <= 0) return [cx, cz];
    const m = Math.hypot(mx, mz), cap = 1.5 * len; if (m > cap) { mx *= cap / m; mz *= cap / m; }
    return [mx, mz];
  };
  const [ax, az] = tangent(A), [bx, bz] = tangent(B), u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const d00 = 6 * u2 - 6 * u, d10 = 3 * u2 - 4 * u + 1, d01 = -6 * u2 + 6 * u, d11 = 3 * u2 - 2 * u;
  const x = h00 * A.x + h10 * ax + h01 * B.x + h11 * bx, z = h00 * A.z + h10 * az + h01 * B.z + h11 * bz;
  const dx = d00 * A.x + d10 * ax + d01 * B.x + d11 * bx, dz = d00 * A.z + d10 * az + d01 * B.z + d11 * bz;
  // standing still (at a gate): turn between the headings instead
  const hd = Math.hypot(dx, dz) / T > 0.5 ? Math.atan2(dx, -dz) / R : A.hd + wrap(B.hd - A.hd) * u;
  let y: number, vy = 0;
  if (A.ground && B.ground) y = -2;
  else if (A.ground || B.ground) y = u < 0.5 ? A.y : B.y;   // taking off or landing: the fleet eases between ground and air
  else {
    const dy = B.y - A.y, cap = Math.max(30, 2 * Math.abs(dy)), m = (n: Node) => Math.max(-cap, Math.min(cap, n.vy * T)), ma = m(A), mb = m(B);
    y = h00 * A.y + h10 * ma + h01 * B.y + h11 * mb; vy = (d00 * A.y + d10 * ma + d01 * B.y + d11 * mb) / T;
  }
  return { x, z, y, hd: ((hd % 360) + 360) % 360, vy, coast: 0 };
}

/**
 * The time aircraft are drawn at: it runs exactly with the frames and drifts at most 5% toward the server's time, so
 * network jitter in that time never makes an aircraft jump. Far off (a tab that slept), it jumps to it.
 */
export class FlightClock {
  private t: number | null = null;
  /** target: the server's time less the delay; elapsedMs: real time since the last frame (not the engine's capped dt) */
  tick(target: number, elapsedMs: number): number {
    const step = elapsedMs;
    if (this.t == null || Math.abs(target - this.t - step) > 5000) return (this.t = target);
    const err = target - (this.t + step);
    return (this.t += step + Math.max(-step * 0.05, Math.min(step * 0.05, err)));
  }
}
