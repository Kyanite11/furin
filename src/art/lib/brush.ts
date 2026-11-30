// Brush strokes as paths with pressure, played back over time and emitted as
// capsule segments for a stamping shader. Coordinates are "frame units":
// x in [0, aspect], y in [0, 1], y up.

export interface PathPoint { x: number; y: number; p: number }

export interface StrokeSpec {
  pts: PathPoint[];        // sampled path; p = pressure 0..1
  size: number;            // radius at p = 1, frame units
  ink: number;             // ink concentration 0..1 (diluted grey .. full black)
  water: number;           // how wet the brush is 0..1.5
  dry: number;             // base dryness 0..1 (bristle breakup)
  dryTail: number;         // extra dryness toward the end of the stroke
  duration: number;        // seconds
  accent?: boolean;        // pigment goes to the accent channel
  shape?: 0 | 1 | 2;       // 0 capsule, 1 seal box, 2 ridge wash
  seed: number;
  /** easing of travel: 0 linear, 1 strong ease-in-out (brush accelerates then slows) */
  ease?: number;
}

export interface Segment {
  x0: number; y0: number; x1: number; y1: number;
  r0: number; r1: number;
  ink: number; water: number; dry: number;
  seed: number; a0: number; a1: number;
  accent: number; shape: number;
}

/** Catmull-Rom through control points, resampled at ~`step` spacing. Pressure is interpolated too. */
export function spline(ctrl: PathPoint[], step = 0.004): PathPoint[] {
  if (ctrl.length < 2) return ctrl.slice();
  const out: PathPoint[] = [];
  const P = (i: number) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const n = Math.max(2, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: cr(p0.x, p1.x, p2.x, p3.x), y: cr(p0.y, p1.y, p2.y, p3.y), p: p1.p + (p2.p - p1.p) * t });
    }
  }
  out.push({ ...ctrl[ctrl.length - 1] });
  return out;
}

/** Multiply pressure along the path by a profile f(s), s in 0..1. */
export function profile(pts: PathPoint[], f: (s: number) => number) {
  const n = pts.length - 1 || 1;
  pts.forEach((q, i) => (q.p *= f(i / n)));
  return pts;
}

export function pathLength(pts: PathPoint[]) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return L;
}

/** A stroke being drawn. */
export class LiveStroke {
  s = 0;            // progress 0..1 along arc length
  done = false;
  private cum: number[] = [0];
  private L: number;
  private t = 0;
  private lastPt: PathPoint;
  private lastA = 0;
  /** live modulation set by the artwork every frame */
  pressureMod = 1;
  constructor(public spec: StrokeSpec) {
    const p = spec.pts;
    for (let i = 1; i < p.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y));
    this.L = Math.max(1e-6, this.cum[this.cum.length - 1]);
    this.lastPt = { ...p[0] };
  }
  get length() { return this.L; }

  private at(a: number): PathPoint {
    const c = this.cum, p = this.spec.pts;
    let lo = 0, hi = c.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] < a) lo = m; else hi = m; }
    const span = c[hi] - c[lo] || 1;
    const t = Math.min(1, Math.max(0, (a - c[lo]) / span));
    return { x: p[lo].x + (p[hi].x - p[lo].x) * t, y: p[lo].y + (p[hi].y - p[lo].y) * t, p: p[lo].p + (p[hi].p - p[lo].p) * t };
  }

  /** Advance by dt seconds and push the new segments into `out`. */
  advance(dt: number, out: Segment[], maxSegs: number) {
    if (this.done) return;
    const sp = this.spec;
    this.t = Math.min(1, this.t + dt / Math.max(0.05, sp.duration));
    const e = sp.ease ?? 0.6;
    const eased = this.t < 0.5 ? 2 * this.t * this.t : 1 - Math.pow(-2 * this.t + 2, 2) / 2;
    const target = (1 - e) * this.t + e * eased;
    const a1 = target * this.L;
    const span = a1 - this.lastA;
    if (span <= 1e-6 && this.t < 1) return;
    // subdivide: each segment no longer than ~0.5 radius
    const r = sp.size * Math.max(0.15, this.lastPt.p);
    let n = Math.ceil(span / Math.max(0.0015, r * 0.5));
    n = Math.max(1, Math.min(n, maxSegs - out.length));
    if (n <= 0) return;
    const speed = span / Math.max(dt, 1e-3); // frame units per second
    for (let k = 1; k <= n; k++) {
      const a = this.lastA + (span * k) / n;
      const q = this.at(a);
      const s = a / this.L;
      const load = 1 - 0.55 * s; // brush runs out of ink along the stroke
      const dry = Math.min(1, sp.dry + sp.dryTail * s * s + Math.max(0, speed - 0.6) * 0.25);
      const pm = this.pressureMod;
      out.push({
        x0: this.lastPt.x, y0: this.lastPt.y, x1: q.x, y1: q.y,
        r0: sp.size * this.lastPt.p * pm, r1: sp.size * q.p * pm,
        ink: sp.ink * (0.55 + 0.45 * load), water: sp.water * (0.4 + 0.6 * load),
        dry, seed: sp.seed, a0: this.lastA, a1: a,
        accent: sp.accent ? 1 : 0, shape: sp.shape ?? 0,
      });
      this.lastPt = q;
      this.lastA = a;
    }
    this.s = this.lastA / this.L;
    if (this.t >= 1 && this.lastA >= this.L - 1e-6) this.done = true;
  }
}
