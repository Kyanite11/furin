// Mandala — Tunnel's sibling. The spectrum is drawn as a rosette of petals
// with eightfold symmetry: bass at the heart of each petal, treble at its tip.
// The feedback pulls every past rosette inward and turns it, so the history
// sinks into a slowly rotating well of petals; each beat draws a stronger one.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const palettes: Palette[] = [
  // background, inner, outer
  { id: 'lotus', name: 'Lotus', colors: ['#09060b', '#ff9ab8', '#ffe1a8'], dark: true },
  { id: 'indigo', name: 'Indigo', colors: ['#04050c', '#6f8cff', '#d6c8ff'], dark: true },
  { id: 'saffron', name: 'Saffron', colors: ['#0a0604', '#ff7a3c', '#ffd98a'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#030907', '#3fe0a8', '#f0fff4'], dark: true },
];

class Mandala extends FlowArt {
  private sm = new Float32Array(SPEC_N);
  private pts: number[] = [];
  private spin = 0;
  private kickPrev = 0;
  private hit = 0;
  constructor(ctx: ArtContext) { super(ctx, 'mandala', palettes[0]); }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    // the past sinks inward and turns
    return { zoom: 1 / (1.18 + 0.6 * a.energyFast * lively), rot: -(0.12 + 0.3 * a.energySlow * lively), dx: 0, dy: 0, flow: 0.005, flowScale: 3,
      keep: 0.03 + 0.25 * (f.params.trail ?? 0.5), soften: 0.1 };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    this.hit = kickHit ? 1 : this.hit * Math.exp(-f.realDt / 0.08);
    this.spin += f.dt * 0.05;
    const folds = Math.round(4 + 8 * (f.params.folds ?? 0.5));
    const cx = this.aspect / 2, cy = 0.5;
    const R = 0.44 * (0.8 + 0.4 * (f.params.size ?? 0.5));
    const M = 64 * folds;
    const pts = this.pts;
    pts.length = 0;
    let len = 0, px = 0, py = 0;
    for (let i = 0; i <= M; i++) {
      const u = i / M;
      const th = u * Math.PI * 2 + this.spin;
      // within each petal: 0 at its edges .. 1 at its tip, mirrored
      const pf = (u * folds) % 1;
      const m = 1 - Math.abs(pf * 2 - 1);
      const fk = m * (SPEC_N - 1.001);
      const k0 = Math.floor(fk), t = fk - k0;
      const v = this.sm[k0] * (1 - t) + this.sm[Math.min(SPEC_N - 1, k0 + 1)] * t;
      // the petal outline: a rose curve swelled by the spectrum
      const r = R * (0.35 + 0.35 * Math.sin(Math.PI * m * 0.5) + 0.55 * v * lively * 0.8);
      const x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
      if (i) len += Math.hypot(x - px, y - py);
      px = x; py = y;
      pts.push(x, y, this.px * (1 + 1.4 * this.hit), 0.6 + 0.4 * this.hit);
    }
    const c1 = this.col(1), c2 = this.col(2);
    const c = a.centroid;
    const ca = c1.map((x, i) => x + (c2[i] - x) * c * 0.5);
    this.line(pts, ca, ca, 0.7, 4, 0);
    // a second, inner rosette in the other colour, turned half a petal
    pts.length = 0;
    for (let i = 0; i <= M; i++) {
      const u = i / M;
      const th = u * Math.PI * 2 - this.spin * 1.3 + Math.PI / folds;
      const pf = (u * folds) % 1;
      const m = 1 - Math.abs(pf * 2 - 1);
      const k0 = Math.floor(m * (SPEC_N - 1.001));
      const v = this.sm[k0];
      const r = R * 0.55 * (0.4 + 0.3 * Math.sin(Math.PI * m * 0.5) + 0.5 * v * lively * 0.8);
      pts.push(cx + Math.cos(th) * r, cy + Math.sin(th) * r, this.px * 0.9, 0.45);
    }
    this.line(pts, c2, c2, 0.5, 3, 0);
    void len;
  }
}

export const mandala: ArtworkDef = {
  id: 'mandala',
  name: 'Mandala',
  collection: 'Cosmos',
  blurb: 'The spectrum as a rosette of petals, bass at each heart, treble at each tip. The past sinks inward and turns.',
  palettes,
  roles: ['Background', 'Petals', 'Inner'],
  tint: 1,
  controls: [
    { id: 'folds', label: 'Petals', hint: 'How many petals in the rosette', min: 0, max: 1, step: 0.125, default: 0.5, format: (v) => String(Math.round(4 + 8 * v)) },
    { id: 'size', label: 'Size', hint: 'Size of the newest rosette', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long the sinking rosettes stay visible', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.04, bloom: 0.1, vignette: 0.24, lift: [0.003, 0.002, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Mandala(ctx),
  variants: [{ name: 'Lotus', palette: 'lotus' }, { name: 'Indigo', palette: 'indigo', params: { folds: 1, trail: 0.8 } }, { name: 'Saffron', palette: 'saffron', params: { folds: 0, size: 0.8 } }, { name: 'Jade', palette: 'jade', params: { folds: 0.75, trail: 0.3 } }],
};
