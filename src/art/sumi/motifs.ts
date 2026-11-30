// Sumi-e motifs. Each returns an ordered list of strokes that the composer
// plays one at a time, paced by the music. Shapes follow the classical
// subjects (bamboo, orchid, plum, ensō, distant mountains) loosely; they are
// abstracted, asymmetric, and never identical twice.

import { profile, spline, type PathPoint, type StrokeSpec } from '../lib/brush';
import { Rng } from '../../lib/rng';

export interface Motif {
  kind: string;
  strokes: StrokeSpec[];
  /** bounding box in frame units, for composition */
  box: [number, number, number, number];
  weight: number;
}

const P = (x: number, y: number, p = 1): PathPoint => ({ x, y, p });

// pressure profiles
const pressIn = (s: number) => Math.min(1, s / 0.08) ** 0.7;
const taperOut = (s: number) => Math.pow(1 - s, 0.6);
const leaf = (s: number) => Math.sin(Math.PI * Math.pow(s, 0.75)) ** 0.8;
const stalk = (s: number) => (s < 0.06 ? 1.15 - s * 2 : s > 0.92 ? 1 + (s - 0.92) * 2.5 : 0.92 + 0.06 * Math.sin(s * 9));

function boxOf(strokes: StrokeSpec[]): [number, number, number, number] {
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9;
  for (const s of strokes) for (const q of s.pts) {
    x0 = Math.min(x0, q.x - s.size); y0 = Math.min(y0, q.y - s.size);
    x1 = Math.max(x1, q.x + s.size); y1 = Math.max(y1, q.y + s.size);
  }
  return [x0, y0, x1, y1];
}

function mk(kind: string, strokes: StrokeSpec[], weight: number): Motif {
  return { kind, strokes, box: boxOf(strokes), weight };
}

export interface MotifInput {
  rng: Rng;
  ax: number; ay: number;  // anchor
  aspect: number;
  scale: number;           // brush size multiplier
  ink: number;             // ink density multiplier
  energy: number;          // 0..1
}

/** Bamboo: a jointed stalk rising out of frame, a twig, and clusters of leaves. */
export function bamboo(m: MotifInput): Motif {
  const { rng, ax, scale } = m;
  const strokes: StrokeSpec[] = [];
  const lean = rng.range(-0.08, 0.08);
  const w = 0.011 * scale * rng.range(0.85, 1.2);
  let y = -0.05;
  const top = rng.range(0.78, 1.08);
  const segs = rng.int(4, 6);
  const segLen = (top - y) / segs;
  const joints: PathPoint[] = [];
  for (let i = 0; i < segs; i++) {
    const y0 = y + 0.006, y1 = y + segLen * rng.range(0.9, 1) - 0.006;
    const x0 = ax + lean * y0, x1 = ax + lean * y1 + rng.range(-0.004, 0.004);
    const bow = rng.range(-0.006, 0.006);
    const pts = profile(spline([P(x0, y0), P((x0 + x1) / 2 + bow, (y0 + y1) / 2), P(x1, y1)], 0.003), stalk);
    strokes.push({ pts, size: w, ink: 0.82 * m.ink, water: 0.55, dry: 0.12, dryTail: 0.25, duration: rng.range(0.45, 0.75), seed: rng.next() * 100, ease: 0.4 });
    joints.push(P(x1, y1 + 0.006));
    y += segLen;
  }
  // joints: short dark ticks
  for (const j of joints.slice(0, -1)) {
    const pts = profile(spline([P(j.x - w * 1.2, j.y - 0.002), P(j.x, j.y + 0.002), P(j.x + w * 1.3, j.y - 0.001)], 0.002), leaf);
    strokes.push({ pts, size: w * 0.42, ink: 0.95 * m.ink, water: 0.25, dry: 0.05, dryTail: 0, duration: 0.18, seed: rng.next() * 100 });
  }
  // leaf clusters from two or three joints
  const side = rng.sign();
  const clusterJoints = joints.slice(1).filter(() => rng.chance(0.55)).slice(0, 3);
  if (!clusterJoints.length) clusterJoints.push(joints[Math.min(joints.length - 1, 2)]);
  for (const j of clusterJoints) {
    const dir = rng.chance(0.75) ? side : -side;
    // twig
    const tx = j.x + dir * rng.range(0.05, 0.1), ty = j.y + rng.range(0.02, 0.07);
    strokes.push({ pts: profile(spline([P(j.x, j.y), P((j.x + tx) / 2, (j.y + ty) / 2 + 0.01), P(tx, ty)], 0.002), taperOut), size: w * 0.32, ink: 0.85 * m.ink, water: 0.3, dry: 0.15, dryTail: 0.3, duration: 0.3, seed: rng.next() * 100 });
    const nLeaves = rng.int(3, 5);
    for (let k = 0; k < nLeaves; k++) {
      const ang = -Math.PI / 2 + dir * (0.35 + k * 0.32 + rng.range(-0.15, 0.15)) + (dir > 0 ? 0 : 0);
      const len = rng.range(0.09, 0.16) * scale;
      const bx = tx + rng.range(-0.008, 0.008), by = ty + rng.range(-0.008, 0.008);
      const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len * 0.8 + len * 0.25;
      const mx = (bx + ex) / 2 + dir * len * 0.08, my = (by + ey) / 2 + len * 0.06;
      strokes.push({ pts: profile(spline([P(bx, by), P(mx, my), P(ex, ey)], 0.002), leaf), size: w * rng.range(0.85, 1.15), ink: m.ink * rng.range(0.5, 0.95), water: rng.range(0.45, 0.8), dry: 0.08, dryTail: 0.45, duration: rng.range(0.22, 0.38), seed: rng.next() * 100, ease: 0.8 });
    }
  }
  return mk('bamboo', strokes, 1.0);
}

/** Orchid: long arcing blades from one base, crossing once (the "phoenix eye"). */
export function orchid(m: MotifInput): Motif {
  const { rng, ax, ay, scale } = m;
  const strokes: StrokeSpec[] = [];
  const n = rng.int(4, 6);
  const dir = rng.sign();
  const baseX = ax, baseY = Math.max(0.02, ay - 0.25);
  for (let i = 0; i < n; i++) {
    const spread = (i - (n - 1) / 2) * 0.32 + rng.range(-0.1, 0.1);
    const len = rng.range(0.28, 0.52) * scale;
    const ang = Math.PI / 2 - spread * 0.9 + dir * 0.25;
    const ex = baseX + Math.cos(ang) * len * 1.25;
    const ey = baseY + Math.sin(ang) * len;
    const droop = rng.range(0.05, 0.16) * dir;
    const pts = spline([
      P(baseX + rng.range(-0.01, 0.01), baseY),
      P(baseX + (ex - baseX) * 0.35 + droop * 0.3, baseY + (ey - baseY) * 0.45),
      P(baseX + (ex - baseX) * 0.7 + droop, baseY + (ey - baseY) * 0.8 + 0.02),
      P(ex + droop * 1.4, ey - rng.range(0.0, 0.1)),
    ], 0.003);
    // thick–thin–thick–thin: the "mantis belly"
    profile(pts, (s) => (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, s * 1.15))) * (0.75 + 0.25 * Math.sin(s * 11 + i)) * Math.pow(1 - s, 0.35) * pressIn(s));
    strokes.push({ pts, size: 0.0085 * scale * rng.range(0.85, 1.15), ink: m.ink * rng.range(0.7, 1), water: 0.5, dry: 0.08, dryTail: 0.7, duration: rng.range(0.7, 1.2), seed: rng.next() * 100, ease: 0.55 });
  }
  // two small flowers: three light petal strokes and a dark dot
  for (let k = 0; k < rng.int(1, 2); k++) {
    const fx = baseX + dir * rng.range(0.04, 0.12), fy = baseY + rng.range(0.12, 0.22);
    for (let p = 0; p < 3; p++) {
      const a = Math.PI / 2 + (p - 1) * 0.9 + rng.range(-0.2, 0.2);
      const L = rng.range(0.03, 0.05) * scale;
      strokes.push({ pts: profile(spline([P(fx, fy), P(fx + Math.cos(a) * L * 0.5, fy + Math.sin(a) * L * 0.55), P(fx + Math.cos(a) * L, fy + Math.sin(a) * L)], 0.0015), leaf), size: 0.008 * scale, ink: m.ink * 0.35, water: 0.9, dry: 0, dryTail: 0.1, duration: 0.25, seed: rng.next() * 100 });
    }
    strokes.push({ pts: [P(fx, fy + 0.004), P(fx + 0.002, fy + 0.006)], size: 0.0035 * scale, ink: m.ink, water: 0.2, dry: 0, dryTail: 0, duration: 0.08, seed: rng.next() * 100 });
  }
  return mk('orchid', strokes, 0.9);
}

/** Plum: a gnarled branch entering from an edge, twigs, blossoms in the accent pigment. */
export function plum(m: MotifInput, edge: -1 | 1): Motif {
  const { rng, aspect, scale } = m;
  const strokes: StrokeSpec[] = [];
  const x0 = edge < 0 ? -0.05 : aspect + 0.05;
  const y0 = rng.range(0.55, 0.92);
  const ctrl: PathPoint[] = [P(x0, y0)];
  let x = x0, y = y0;
  const steps = rng.int(4, 6);
  for (let i = 0; i < steps; i++) {
    x += -edge * rng.range(0.07, 0.13) * scale;
    y += rng.range(-0.09, 0.04);
    ctrl.push(P(x, y, 1 - i / (steps + 1.5)));
  }
  const main = spline(ctrl, 0.003);
  strokes.push({ pts: main, size: 0.017 * scale, ink: 0.85 * m.ink, water: 0.35, dry: 0.35, dryTail: 0.35, duration: rng.range(1.1, 1.6), seed: rng.next() * 100, ease: 0.3 });
  const tips: PathPoint[] = [ctrl[ctrl.length - 1]];
  // twigs, angular
  for (let i = 1; i < ctrl.length - 1; i++) {
    if (!rng.chance(0.7)) continue;
    const c = ctrl[i];
    const up = rng.chance(0.6) ? 1 : -1;
    const t1 = P(c.x - edge * rng.range(0.02, 0.05), c.y + up * rng.range(0.03, 0.07), 0.6);
    const t2 = P(t1.x - edge * rng.range(0.02, 0.05), t1.y + up * rng.range(0.0, 0.05), 0.25);
    strokes.push({ pts: spline([P(c.x, c.y, 0.8), t1, t2], 0.002), size: 0.009 * scale, ink: 0.9 * m.ink, water: 0.25, dry: 0.3, dryTail: 0.4, duration: 0.35, seed: rng.next() * 100, ease: 0.5 });
    tips.push(t2, t1);
  }
  // blossoms: five small separate petals in the accent pigment around a pale centre,
  // a few fine dark stamen flicks; buds are a single dab
  const nb = rng.int(5, 9);
  for (let b = 0; b < nb; b++) {
    const t = rng.pick(tips);
    const bx = t.x + rng.range(-0.025, 0.025), by = t.y + rng.range(-0.025, 0.025);
    const r = rng.range(0.009, 0.013) * scale;
    const rot = rng.next() * 6.28;
    if (rng.chance(0.25)) {
      strokes.push({ pts: [P(bx, by), P(bx + r * 0.15, by + r * 0.1)], size: r * 0.42, ink: 0.75, water: 0.4, dry: 0, dryTail: 0, duration: 0.05, accent: true, seed: rng.next() * 100 });
      continue;
    }
    for (let p = 0; p < 5; p++) {
      const a = rot + (p / 5) * Math.PI * 2 + rng.range(-0.15, 0.15);
      const px = bx + Math.cos(a) * r, py = by + Math.sin(a) * r;
      strokes.push({ pts: [P(px - Math.cos(a) * r * 0.1, py - Math.sin(a) * r * 0.1), P(px + Math.cos(a) * r * 0.15, py + Math.sin(a) * r * 0.15)], size: r * 0.5, ink: rng.range(0.45, 0.7), water: 0.55, dry: 0, dryTail: 0, duration: 0.05, accent: true, seed: rng.next() * 100 });
    }
    for (let k = 0; k < 3; k++) {
      const a = rot + rng.range(0, 6.28);
      const L = r * rng.range(0.45, 0.7);
      strokes.push({ pts: profile([P(bx, by), P(bx + Math.cos(a) * L, by + Math.sin(a) * L)], (s) => 0.4 + 0.6 * s), size: r * 0.07, ink: m.ink * 0.9, water: 0.05, dry: 0, dryTail: 0, duration: 0.05, seed: rng.next() * 100 });
    }
  }
  return mk('plum', strokes, 1.1);
}

/** Ensō: one breath, one circle. The grand gesture. */
export function enso(m: MotifInput): Motif {
  const { rng, ax, ay, scale } = m;
  const R = rng.range(0.2, 0.27) * scale;
  const start = rng.range(-0.6, 0.6) + Math.PI * 0.6;
  const sweep = Math.PI * 2 * rng.range(0.86, 0.95);
  const ctrl: PathPoint[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const a = start - sweep * s;
    const rr = R * (1 + 0.04 * Math.sin(s * 5 + rng.next()) + (s > 0.85 ? (s - 0.85) * 0.25 : 0));
    ctrl.push(P(ax + Math.cos(a) * rr, ay + Math.sin(a) * rr));
  }
  const pts = profile(spline(ctrl, 0.004), (s) => (s < 0.04 ? 0.8 + s * 6 : 1.05 - 0.45 * s) * (0.9 + 0.12 * Math.sin(s * 13)));
  const stroke: StrokeSpec = { pts, size: 0.03 * scale, ink: 0.92 * m.ink, water: 0.6, dry: 0.12, dryTail: 0.85, duration: rng.range(1.8, 2.6), seed: rng.next() * 100, ease: 0.5 };
  return mk('enso', [stroke], 1.6);
}

/** Distant mountains: pale ridge washes, wet, blooming downward into mist. */
export function mountains(m: MotifInput): Motif {
  const { rng, aspect, scale } = m;
  const strokes: StrokeSpec[] = [];
  const layers = rng.int(2, 3);
  const baseY = rng.range(0.22, 0.4);
  const x0 = rng.range(-0.15, aspect * 0.3);
  const x1 = Math.min(aspect + 0.15, x0 + rng.range(aspect * 0.5, aspect * 0.85));
  for (let l = 0; l < layers; l++) {
    // back layers are higher, paler and wider
    const y = baseY + (layers - 1 - l) * 0.07;
    const lx0 = x0 + rng.range(-0.1, 0.12), lx1 = x1 + rng.range(-0.15, 0.1);
    const ctrl: PathPoint[] = [];
    const n = rng.int(6, 9);
    const peaks = rng.int(1, 3);
    const ph = rng.next() * 6.28;
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const env = Math.sin(Math.PI * s);
      const h = env * (0.06 + 0.1 * Math.abs(Math.sin(s * Math.PI * peaks + ph))) * rng.range(0.7, 1.1);
      ctrl.push(P(lx0 + (lx1 - lx0) * s, y + h - Math.pow(1 - env, 2) * 0.1, Math.pow(env, 0.7)));
    }
    const back = layers - 1 - l;
    strokes.push({ pts: spline(ctrl, 0.004), size: rng.range(0.06, 0.1) * scale, ink: m.ink * (0.22 + 0.16 * (1 - back / 2)), water: 1.1, dry: 0, dryTail: 0, duration: rng.range(2.4, 3.4), shape: 2, seed: rng.next() * 100, ease: 0.15 });
  }
  return mk('mountains', strokes, 0.9);
}

/** A fast calligraphic sweep with dry-brush tail, for energetic passages. */
export function sweep(m: MotifInput): Motif {
  const { rng, ax, ay, scale } = m;
  const dir = rng.sign();
  const L = rng.range(0.35, 0.6) * scale;
  const ctrl = [
    P(ax - dir * L * 0.5, ay + rng.range(-0.05, 0.12)),
    P(ax - dir * L * 0.15, ay + rng.range(0.03, 0.12)),
    P(ax + dir * L * 0.2, ay - rng.range(0.03, 0.1)),
    P(ax + dir * L * 0.5, ay + rng.range(-0.02, 0.08)),
  ];
  const pts = profile(spline(ctrl, 0.004), (s) => pressIn(s) * (1 - 0.6 * s));
  return mk('sweep', [{ pts, size: 0.026 * scale, ink: 0.9 * m.ink, water: 0.45, dry: 0.2, dryTail: 0.9, duration: rng.range(0.55, 0.9), seed: rng.next() * 100, ease: 0.7 }], 1.0);
}

/** Moss dots (ten): small clusters of decisive dots. */
export function dots(m: MotifInput): Motif {
  const { rng, ax, ay, scale } = m;
  const strokes: StrokeSpec[] = [];
  const n = rng.int(3, 7);
  for (let i = 0; i < n; i++) {
    const x = ax + rng.gauss() * 0.05, y = ay + rng.gauss() * 0.025;
    const r = rng.range(0.004, 0.009) * scale;
    strokes.push({ pts: [P(x, y), P(x + r * 0.4, y - r * 0.3, 0.7)], size: r, ink: m.ink * rng.range(0.7, 1), water: 0.45, dry: 0, dryTail: 0, duration: 0.07, seed: rng.next() * 100 });
  }
  return mk('dots', strokes, 0.3);
}

/** The artist's seal: a small square in the accent pigment. */
export function seal(m: MotifInput): StrokeSpec {
  const { rng, ax, ay } = m;
  const s = 0.014;
  return { pts: [P(ax, ay), P(ax, ay)], size: s, ink: 0.95, water: 0.1, dry: 0, dryTail: 0, duration: 0.05, accent: true, shape: 1, seed: rng.next() * 100 };
}

/** Splatter droplets near a point. */
export function splatter(rng: Rng, x: number, y: number, amount: number, scale: number, ink: number): StrokeSpec[] {
  const out: StrokeSpec[] = [];
  const n = Math.round(2 + amount * 10);
  const ang = rng.next() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const d = Math.abs(rng.gauss()) * 0.05 * (0.5 + amount);
    const a = ang + rng.gauss() * 0.5;
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    const r = (0.0012 + rng.next() * rng.next() * 0.0045) * scale;
    out.push({ pts: [P(px, py), P(px + Math.cos(a) * r * 0.8, py + Math.sin(a) * r * 0.8, 0.6)], size: r, ink: ink * rng.range(0.6, 1), water: 0.3, dry: 0, dryTail: 0, duration: 0.03, seed: rng.next() * 100 });
  }
  return out;
}
