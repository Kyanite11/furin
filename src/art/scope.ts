// Scope — the sound wave itself, drawn the way an analogue oscilloscope draws
// it in X/Y mode: each sample against the sample a moment later. A pure tone
// is a clean loop, a chord a knot, a drum a scribble. Phosphor persistence
// lets the last few figures drift outward and turn, so the history of the
// music forms slow rings around the newest figure.

import { WAVE_N } from '../audio/features';
import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env } from '../audio/features';

const palettes: Palette[] = [
  // background, line, line end
  { id: 'amber', name: 'Amber', colors: ['#0d0a08', '#ffb15e', '#ff6f61'], dark: true },
  { id: 'phosphor', name: 'Phosphor', colors: ['#060b08', '#8dffb0', '#3fd6c1'], dark: true },
  { id: 'ice', name: 'Ice', colors: ['#06080d', '#cfe6ff', '#7f9cff'], dark: true },
  { id: 'rose', name: 'Rose gold', colors: ['#0c0809', '#ffd2b8', '#e7849a'], dark: true },
];

class Scope extends FlowArt {
  private smooth = new Float32Array(WAVE_N);
  private scale = 0.3;
  private spin = 0;
  private pts: number[] = [];
  private tau = 60;
  private rms = 0.1;
  constructor(ctx: ArtContext) { super(ctx, 'scope', palettes[0]); }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const trail = f.params.trail ?? 0.5;
    return {
      zoom: 1.05 + 0.12 * a.energyFast * lively,
      rot: 0.08 + 0.25 * a.energySlow * lively,
      dx: 0, dy: 0,
      flow: 0.01 + 0.02 * a.energyFast, flowScale: 2.5,
      keep: 0.0005 + 0.03 * trail * trail,
      soften: 0.25,
    };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const w = a.wave;
    // a gentle low-pass removes hiss so the figure reads as curves, not grain
    const s = this.smooth;
    const lp = 0.12 + 0.3 * (f.params.delay ?? 0.4);
    let prev = w[0], prev2 = w[0];
    for (let i = 0; i < WAVE_N; i++) { prev += (w[i] - prev) * lp; prev2 += (prev - prev2) * lp; s[i] = prev2; }
    // X is the wave now, Y the wave a quarter-period of the strongest pitch
    // later: that pitch draws a circle, intervals draw rosettes, chords knots
    let best = 0, bk = 8;
    for (let k = 4; k < 44; k++) { const v = a.spectrum[k] * (1 - k / 90); if (v > best) { best = v; bk = k; } }
    const hz = 40 * Math.pow(350, (bk + 0.5) / a.spectrum.length);
    this.tau = env(this.tau, Math.min(300, Math.max(6, 46000 / (4 * hz))), f.realDt, 0.4, 0.4);
    const tau = Math.round(this.tau);
    let mean = 0, ss = 0;
    for (let i = 0; i < WAVE_N; i++) mean += s[i];
    mean /= WAVE_N;
    for (let i = 0; i < WAVE_N; i++) ss += (s[i] - mean) ** 2;
    const rms = Math.sqrt(ss / WAVE_N) + 1e-4;
    this.rms = env(this.rms, rms, f.realDt, 0.05, 0.4);
    const cx = this.aspect / 2, cy = 0.5;
    // size follows loudness (with a floor so quiet music still shows its shape)
    this.scale = env(this.scale, 0.75 + 0.3 * a.energyFast, f.realDt, 0.1, 0.6);
    this.spin += f.dt * 0.05;
    const ca = Math.cos(this.spin + Math.PI / 4), sa = Math.sin(this.spin + Math.PI / 4);
    const hw = this.px * (0.8 + 0.8 * (f.params.weight ?? 0.5));
    const pts = this.pts;
    pts.length = 0;
    const R = 0.44 * this.scale;
    const g = 0.42 / this.rms;
    // only the newest stretch of the wave: one clear figure, not a tangle
    const span = Math.min(WAVE_N - tau, 560);
    for (let i = WAVE_N - tau - span; i < WAVE_N - tau; i += 2) {
      let rx = (s[i] - mean) * g, ry = (s[i + tau] - mean) * g;
      const tx = rx * ca - ry * sa; ry = rx * sa + ry * ca; rx = tx;
      // a soft limit: loud transients fold into a bright rim instead of
      // streaking off the screen
      const r = Math.hypot(rx, ry) + 1e-6;
      const lim = Math.tanh(r) / r;
      pts.push(cx + rx * lim * R, cy + ry * lim * R, hw, 0.6);
    }
    const c1 = this.col(1), c2 = this.col(2);
    this.line(pts, c1, c2, 0.55, 4, 0.8);
  }
  protected exposure() { return 1; }
}

export const scope: ArtworkDef = {
  id: 'scope',
  name: 'Scope',
  collection: 'Signal',
  blurb: 'The sound wave itself, drawn in phosphor. Tones loop, chords knot, drums scribble.',
  palettes,
  roles: ['Background', 'Line', 'Line end'],
  tint: 1,
  controls: [
    { id: 'trail', label: 'Trail', hint: 'How long the phosphor glows', min: 0, max: 1, step: 0.01, default: 0.3 },
    { id: 'delay', label: 'Detail', hint: 'How much of the high end shows in the figure', min: 0, max: 1, step: 0.01, default: 0.4 },
    { id: 'weight', label: 'Line weight', hint: 'Thickness of the beam', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.04, bloom: 0.1, vignette: 0.2, lift: [0.004, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Scope(ctx),
  variants: [{ name: 'Amber', palette: 'amber' }, { name: 'Phosphor', palette: 'phosphor', params: { trail: 0.7, weight: 0.3 } }, { name: 'Ice', palette: 'ice', params: { delay: 0.8, trail: 0.15 } }, { name: 'Rose', palette: 'rose', params: { weight: 0.9, delay: 0.1 } }],
};
