// Wave — the music drawn as one line across the middle, and every past moment
// drifting outward from it, up and down, like ripples leaving a string. The
// result is a stack of warped parallel lines, in the manner of a printed
// poster: bass in the middle of each line, treble out toward the ends.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const LINES = 34;
const PTS = 140;

const palettes: Palette[] = [
  // background, centre line, outer lines
  { id: 'dawn', name: 'Dawn', colors: ['#0d0f1e', '#ffd2b0', '#8a7fd6'], dark: true },
  { id: 'outer', name: 'Outer', colors: ['#0e0b0a', '#ff5a36', '#c2361b'], dark: true },
  { id: 'cream', name: 'Cream', colors: ['#14120f', '#f3e6c8', '#9c8a66'], dark: true },
  { id: 'cyan', name: 'Signal', colors: ['#07090b', '#9ff0ff', '#2f7fa0'], dark: true },
  { id: 'gold', name: 'Gold', colors: ['#0c0906', '#ffcf6a', '#a3642a'], dark: true },
];

class Wave extends FlowArt {
  private hist: Float32Array[] = [];
  private head = 0;
  private acc = 0;
  private cur = new Float32Array(SPEC_N);
  private pts: number[] = [];
  constructor(ctx: ArtContext) {
    super(ctx, 'wave', palettes[0]);
    for (let i = 0; i < LINES; i++) this.hist.push(new Float32Array(SPEC_N));
  }
  protected warp(f: Frame): Warp {
    // Trails: the past streams outward from the centre line and lingers as haze
    const tr = f.params.trails ?? 0;
    const p = this.persp;
    return { zoom: 1 + 0.35 * tr, rot: 0, dx: 0, dy: 0, flow: 0.01 * tr, flowScale: 3, keep: tr > 0.01 ? 0.004 + 0.12 * tr * tr : 0, soften: 0.25 * tr,
      cx: this.aspect / 2, cy: 0.5 - 0.1 * p };
  }
  private persp = 0;
  private shape(spec: Float32Array, u: number) {
    // bass in the middle of the line, treble toward both ends; Catmull-Rom between bars
    const m = Math.abs(u - 0.5) * 2;
    const fk = Math.pow(m, 1.2) * (SPEC_N - 1.001);
    const k1 = Math.floor(fk), t = fk - k1;
    const p0 = spec[Math.max(0, k1 - 1)], p1 = spec[k1], p2 = spec[Math.min(SPEC_N - 1, k1 + 1)], p3 = spec[Math.min(SPEC_N - 1, k1 + 2)];
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.cur[k] = env(this.cur[k], a.spectrum[k], f.realDt, 0.02, 0.1);
    const step = 0.03 + 0.07 * (1 - (f.params.speed ?? 0.5));
    this.acc += f.dt;
    while (this.acc >= step) {
      this.acc -= step;
      this.head = (this.head + 1) % LINES;
      this.hist[this.head].set(this.cur);
    }
    const frac = this.acc / step;
    const A = this.aspect, margin = A * 0.08;
    const amp = (0.16 + 0.22 * (f.params.height ?? 0.5)) * lively;
    const glow = f.params.glow ?? 0.3;
    // with trails each frame only adds a little, so the haze settles instead of burning out
    const tr = f.params.trails ?? 0;
    const trailK = tr > 0.01 ? Math.min(1, (1 - Math.pow(0.004 + 0.12 * tr * tr, Math.max(f.dt, 1e-4))) * 3.5) : 1;
    // Perspective: lay the stack down like a landscape, the far lines higher and narrower
    this.persp = f.params.persp ?? 0;
    const gap = 0.42 / LINES;
    const c1 = this.col(1), c2 = this.col(2);
    for (let side = -1; side <= 1; side += 2) {
      for (let j = LINES - 1; j >= 0; j--) {
        const spec = j === 0 ? this.cur : this.hist[(this.head - (j - 1) + LINES * 2) % LINES];
        const d = j === 0 ? 0 : (j - 1 + frac) / LINES;          // 0 centre .. 1 outermost
        if (j === 0 && side > 0) continue;                       // the centre line is drawn once
        const y0 = 0.5 + side * (j === 0 ? 0 : (j - 1 + frac + 1) * gap);
        // each ring of the ripple carries its moment outward, flattening as it goes
        const k = amp * (1 - d * 0.65);
        const pts = this.pts;
        pts.length = 0;
        // below the centre line is a reflection, as if on still water: dimmer, finer, shimmering
        const mirror = side < 0 && j > 0;
        for (let i = 0; i < PTS; i++) {
          const u = i / (PTS - 1);
          const taper = Math.sin(Math.PI * u);
          // softened peaks: a little blur across neighbours, rounded tops
          const sv = (this.shape(spec, Math.max(0, u - 0.012)) + 2 * this.shape(spec, u) + this.shape(spec, Math.min(1, u + 0.012))) / 4;
          const v = Math.pow(Math.max(0, sv - 0.1) * 1.15, 1.25);
          const shimmer = mirror ? 0.0025 * d * Math.sin(u * 46 + this.t * 1.7 + j) : 0;
          const y = y0 + (j === 0 ? 1 : side) * v * k * taper * (j === 0 ? 0.6 : mirror ? 0.8 : 1) + shimmer;
          // the line's ends fade out instead of stopping
          const endFade = Math.min(1, u / 0.07, (1 - u) / 0.07);
          pts.push(margin + (A - 2 * margin) * u, y, this.px * (j === 0 ? 2.4 : mirror ? 1.3 : 1.9), endFade * endFade);
        }
        const fade = (j === 0 ? 1 : Math.pow(1 - d, 1.1) * (1 - Math.max(0, d - 0.8) * 5)) * (mirror ? 0.42 : 1);
        const c = c1.map((x, i) => x + (c2[i] - x) * Math.min(1, d * 1.4));
        if (this.persp > 0.001) {
          // tilt the plane: lines above the centre recede, those below come toward you
          const pp = this.persp;
          for (let i = 0; i < pts.length; i += 4) {
            const dy = pts[i + 1] - 0.5;
            // only the upper half recedes; the lower half is a mirror lying in front, kept gentle
            const z = 1 + pp * 1.6 * Math.max(-0.2, dy * 2.2);
            pts[i] = A / 2 + (pts[i] - A / 2) / z;
            pts[i + 1] = 0.5 - 0.1 * pp + dy / z * (1 - 0.25 * pp);
            pts[i + 2] /= Math.max(0.6, z);
          }
        }
        this.line(pts, c, c, Math.max(0, fade) * (j === 0 ? 1.1 : 0.8) * trailK, j === 0 ? 4 + 10 * glow : 8 * glow, 0);
      }
    }
  }
}

export const wave: ArtworkDef = {
  id: 'wave',
  name: 'Wave',
  collection: 'Signal',
  blurb: 'The music as one line across the middle; every past moment drifts upward from it like ripples leaving a string, reflected below as if on still water.',
  palettes,
  roles: ['Background', 'Center line', 'Outer lines'],
  tint: 1,
  controls: [
    { id: 'speed', label: 'Speed', hint: 'How fast the moments drift outward', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'height', label: 'Height', hint: 'How far the lines swing', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'glow', label: 'Glow', hint: 'A soft halo around every line', min: 0, max: 1, step: 0.01, default: 0.3 },
    { id: 'trails', label: 'Trails', hint: 'Lines leave glowing trails that stream outward, like Tunnel', min: 0, max: 1, step: 0.01, default: 0 },
    { id: 'persp', label: 'Perspective', hint: 'Lay the lines down like a landscape seen from above', min: 0, max: 1, step: 0.01, default: 0, group: 'camera' },
  ],
  finish: { grain: 0.06, bloom: 0.05, vignette: 0.2, lift: [0.004, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Wave(ctx),
  variants: [
    { name: 'Dawn', params: { glow: 0.3, trails: 0, persp: 0 }, palette: 'dawn' },
    { name: 'Print', params: { glow: 0.1, trails: 0, persp: 0 }, palette: 'outer' },
    { name: 'Haze', params: { glow: 0.8, trails: 0.55, persp: 0 }, palette: 'cyan' },
    { name: 'Landscape', params: { glow: 0.35, trails: 0, persp: 0.85, height: 0.7 }, palette: 'gold' },
    { name: 'Afterglow', params: { glow: 0.6, trails: 0.85, persp: 0.3, speed: 0.7 }, palette: 'outer' },
    { name: 'Cream', params: { glow: 0.2, trails: 0.2, persp: 0.5 }, palette: 'cream' },
  ],
};
