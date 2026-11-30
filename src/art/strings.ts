// Strings — sixteen strings stacked like a harp: bass strings thick at the
// bottom, treble strings fine at the top. Each string vibrates with its band
// of the spectrum, so every frequency is visibly shaking. Beats pluck the low
// strings, bright hits the high ones; the phosphor trail blurs each string
// into the shape of its vibration, the way a real plucked string looks.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { SPEC_N } from '../audio/features';

const N = 16;
const PTS = 120;

const palettes: Palette[] = [
  // background, low strings, high strings
  { id: 'brass', name: 'Brass', colors: ['#0b0907', '#e0a15a', '#f4ecdf'], dark: true },
  { id: 'silver', name: 'Silver', colors: ['#07080a', '#9fb2c8', '#ffffff'], dark: true },
  { id: 'koto', name: 'Koto', colors: ['#0d0807', '#d96b4a', '#f2d7a6'], dark: true },
  { id: 'aqua', name: 'Aqua', colors: ['#03090b', '#2fb7b0', '#d9fff7'], dark: true },
];

class Strings extends FlowArt {
  private amp = new Float32Array(N);
  private pluck = new Float32Array(N);
  private ph = new Float32Array(N);
  private kickPrev = 0; private snapPrev = 0;
  private pts: number[] = [];
  constructor(ctx: ArtContext) {
    super(ctx, 'strings', palettes[0]);
    for (let i = 0; i < N; i++) this.ph[i] = Math.random() * 6.28;
  }
  protected warp(f: Frame): Warp {
    // a short phosphor trail: the string blurs into the envelope of its motion
    return { zoom: 1, rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1, keep: 0.0002 + 0.008 * (f.params.blur ?? 0.5), soften: 0.1 };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const dt = f.realDt;
    const A = this.aspect;
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    const snapHit = a.snap > 0.35 && a.snap > this.snapPrev + 0.1;
    this.kickPrev = a.kick; this.snapPrev = a.snap;
    if (kickHit) for (let i = 0; i < 4; i++) this.pluck[i] = Math.max(this.pluck[i], (0.9 - i * 0.18) * a.kick);
    if (snapHit) { const i = N - 1 - Math.floor(Math.random() * 6); this.pluck[i] = Math.max(this.pluck[i], 0.8 * a.snap); }
    const lo = this.col(1), hi = this.col(2);
    const margin = A * 0.06;
    for (let s = 0; s < N; s++) {
      const u = s / (N - 1);
      // each string listens to its own slice of the spectrum
      const k0 = Math.floor(u * (SPEC_N - 3)), v = (a.spectrum[k0] + a.spectrum[k0 + 1] + a.spectrum[k0 + 2]) / 3;
      this.pluck[s] *= Math.exp(-dt / (0.5 - 0.3 * u));
      const target = Math.max(v * v, this.pluck[s]);
      this.amp[s] += (target - this.amp[s]) * (1 - Math.exp(-dt / (target > this.amp[s] ? 0.03 : 0.25)));
      // higher strings vibrate faster and in more segments
      const w = 30 + 70 * u;
      this.ph[s] += dt * w;
      const mode = u < 0.35 ? 1 : u < 0.7 ? 2 : 3;
      const y0 = 0.1 + 0.8 * Math.pow(u, 0.92);
      const ampl = this.amp[s] * (0.05 - 0.028 * u) * lively;
      const hw = this.px * (1.9 - 1.3 * u);
      const pts = this.pts;
      pts.length = 0;
      for (let i = 0; i < PTS; i++) {
        const t = i / (PTS - 1);
        const x = margin + (A - 2 * margin) * t;
        const shape = Math.sin(Math.PI * t * mode) * Math.sin(this.ph[s]) + 0.35 * Math.sin(Math.PI * t * (mode + 1)) * Math.sin(this.ph[s] * 1.7 + 1);
        pts.push(x, y0 + shape * ampl, hw, 0.18 + 0.82 * Math.min(1, this.amp[s] * 1.8));
      }
      const c = lo.map((x, i) => x + (hi[i] - x) * u);
      this.line(pts, c, c, 0.32 + 0.45 * Math.min(1, this.amp[s] * 1.5), 4, 0);
    }
  }
}

export const strings: ArtworkDef = {
  id: 'strings',
  name: 'Strings',
  collection: 'Signal',
  blurb: 'Sixteen strings, bass at the bottom, treble at the top. Each vibrates with its band; beats and bright hits pluck them.',
  palettes,
  roles: ['Background', 'Low strings', 'High strings'],
  tint: 1,
  controls: [
    { id: 'blur', label: 'Blur', hint: 'How much each string blurs into its vibration', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.09, vignette: 0.22, lift: [0.004, 0.003, 0.002], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Strings(ctx),
  variants: [{ name: 'Brass', palette: 'brass' }, { name: 'Silver', palette: 'silver', params: { blur: 0.9 } }, { name: 'Koto', palette: 'koto', params: { blur: 0.2 } }, { name: 'Aqua', palette: 'aqua', params: { blur: 0.6 } }],
};
