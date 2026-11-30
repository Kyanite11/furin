// Strings — resonant strings arranged as a harp, vertical loom, radial fan or
// crossed weave. Each string vibrates with its slice of the spectrum; beats
// pluck the bass strings and bright hits pluck the high ones, leaving a warm
// phosphor envelope of motion.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { SPEC_N } from '../audio/features';

const MAX_N = 28;
const PTS = 112;

const palettes: Palette[] = [
  // background, low strings, high strings
  { id: 'brass', name: 'Brass', colors: ['#0b0907', '#e0a15a', '#f4ecdf'], dark: true },
  { id: 'silver', name: 'Silver', colors: ['#07080a', '#9fb2c8', '#ffffff'], dark: true },
  { id: 'koto', name: 'Koto', colors: ['#0d0807', '#d96b4a', '#f2d7a6'], dark: true },
  { id: 'aqua', name: 'Aqua', colors: ['#03090b', '#2fb7b0', '#d9fff7'], dark: true },
];

class Strings extends FlowArt {
  private amp = new Float32Array(MAX_N);
  private pluck = new Float32Array(MAX_N);
  private ph = new Float32Array(MAX_N);
  private kickPrev = 0; private snapPrev = 0;
  private pts: number[] = [];
  constructor(ctx: ArtContext) {
    super(ctx, 'strings', palettes[0]);
    for (let i = 0; i < MAX_N; i++) this.ph[i] = Math.random() * 6.28;
  }
  protected warp(f: Frame): Warp {
    // a short phosphor trail: the string blurs into the envelope of its motion
    return { zoom: 1, rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1, keep: 0.0002 + 0.012 * (f.params.blur ?? 0.5), soften: 0.1 };
  }
  private drawString(x0: number, y0: number, x1: number, y1: number, s: number, u: number, ampl: number, hw: number, col: number[]) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.max(1e-4, Math.hypot(dx, dy));
    const nx = -dy / len, ny = dx / len;
    const mode = u < 0.35 ? 1 : u < 0.7 ? 2 : 3;
    const pts = this.pts;
    pts.length = 0;
    const alpha = 0.2 + 0.8 * Math.min(1, this.amp[s] * 1.8);
    for (let i = 0; i < PTS; i++) {
      const t = i / (PTS - 1);
      const shape = Math.sin(Math.PI * t * mode) * Math.sin(this.ph[s])
        + 0.35 * Math.sin(Math.PI * t * (mode + 1)) * Math.sin(this.ph[s] * 1.7 + 1);
      const disp = shape * ampl;
      pts.push(x0 + dx * t + nx * disp, y0 + dy * t + ny * disp, hw, alpha);
    }
    this.line(pts, col, col, 0.32 + 0.48 * Math.min(1, this.amp[s] * 1.5), 4, 0);
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const dt = f.realDt;
    const A = this.aspect;
    const N = Math.max(6, Math.min(MAX_N, Math.round(f.params.count ?? 16)));
    const layout = Math.round(f.params.layout ?? 0);

    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    const snapHit = a.snap > 0.35 && a.snap > this.snapPrev + 0.1;
    this.kickPrev = a.kick; this.snapPrev = a.snap;
    if (kickHit) for (let i = 0; i < Math.min(4, N); i++) this.pluck[i] = Math.max(this.pluck[i], (0.9 - i * 0.18) * a.kick);
    if (snapHit) { const i = N - 1 - Math.floor(Math.random() * Math.min(6, N)); this.pluck[i] = Math.max(this.pluck[i], 0.8 * a.snap); }

    const lo = this.col(1), hi = this.col(2);
    const marginX = A * 0.06, marginY = 0.08;
    const thickScale = Math.sqrt(16 / N);

    for (let s = 0; s < N; s++) {
      const u = N > 1 ? s / (N - 1) : 0.5;
      const k0 = Math.floor(u * (SPEC_N - 3));
      const v = (a.spectrum[k0] + a.spectrum[k0 + 1] + a.spectrum[k0 + 2]) / 3;
      this.pluck[s] *= Math.exp(-dt / (0.5 - 0.3 * u));
      const target = Math.max(v * v, this.pluck[s]);
      this.amp[s] += (target - this.amp[s]) * (1 - Math.exp(-dt / (target > this.amp[s] ? 0.03 : 0.25)));
      const w = 28 + 72 * u;
      this.ph[s] += dt * w;

      const ampl = this.amp[s] * (0.048 - 0.024 * u) * lively * Math.min(1.4, thickScale);
      const hw = this.px * (1.85 - 1.2 * u) * Math.min(1.5, thickScale);
      const c = lo.map((x, i) => x + (hi[i] - x) * u);

      if (layout === 0) {
        // Horizontal harp: bass at bottom, treble at top
        const y0 = 0.1 + 0.8 * Math.pow(u, 0.92);
        this.drawString(marginX, y0, A - marginX, y0, s, u, ampl, hw, c);
      } else if (layout === 1) {
        // Vertical koto loom: bass on left, treble on right
        const x0 = A * (0.1 + 0.8 * Math.pow(u, 0.94));
        this.drawString(x0, marginY, x0, 1 - marginY, s, u, ampl * 1.1, hw, c);
      } else if (layout === 2) {
        // Cathedral fan: strings anchor on a lower bridge and fan outward to the arc above
        const ang = (-0.42 + 0.84 * u) * Math.PI;
        const bx = A * 0.5 + (u - 0.5) * A * 0.22;
        const by = 0.06;
        const r = 0.88;
        this.drawString(bx, by, A * 0.5 + Math.sin(ang) * r * 0.95, 0.1 + Math.cos(ang) * r, s, u, ampl * 0.95, hw, c);
      } else {
        // Crossed weave: bass/low-mids horizontal, upper-mids/treble vertical
        const half = Math.max(2, Math.floor(N / 2));
        if (s < half) {
          const uh = s / Math.max(1, half - 1);
          const y0 = 0.14 + 0.72 * uh;
          this.drawString(marginX, y0, A - marginX, y0, s, u, ampl, hw, c);
        } else {
          const uv = (s - half) / Math.max(1, N - half - 1);
          const x0 = A * (0.14 + 0.72 * uv);
          this.drawString(x0, marginY, x0, 1 - marginY, s, u, ampl, hw, c);
        }
      }
    }
  }
}

export const strings: ArtworkDef = {
  id: 'strings',
  name: 'Strings',
  collection: 'Signal',
  blurb: 'Resonant strings arranged as a harp, loom, fan or crossed weave. Each vibrates with its band; beats and bright hits pluck them.',
  palettes,
  roles: ['Background', 'Low strings', 'High strings'],
  tint: 1,
  controls: [
    { id: 'layout', label: 'Arrangement', hint: 'How the strings are strung across the frame', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Harp', 'Loom', 'Fan', 'Weave'][Math.round(v)] ?? '' },
    { id: 'count', label: 'Strings', hint: 'Number of resonant strings', min: 6, max: 28, step: 2, default: 16, format: (v) => String(Math.round(v)) },
    { id: 'blur', label: 'Blur', hint: 'How much each string blurs into its vibration', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.09, vignette: 0.22, lift: [0.004, 0.003, 0.002], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Strings(ctx),
  variants: [
    { name: 'Brass harp', params: { layout: 0, count: 16, blur: 0.5 }, palette: 'brass' },
    { name: 'Koto loom', params: { layout: 1, count: 12, blur: 0.35 }, palette: 'koto' },
    { name: 'Cathedral fan', params: { layout: 2, count: 22, blur: 0.75 }, palette: 'silver' },
    { name: 'Silk weave', params: { layout: 3, count: 20, blur: 0.65 }, palette: 'aqua' },
    { name: 'Bass sextet', params: { layout: 0, count: 6, blur: 0.85 }, palette: 'brass' },
    { name: 'Fine chime', params: { layout: 1, count: 28, blur: 0.25 }, palette: 'silver' },
  ],
};
