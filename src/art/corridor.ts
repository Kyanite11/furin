// Corridor — the Tunnel's rectilinear cousin, after a printed line poster.
// Every frame draws a rectangular frame at the far end of a corridor; the
// feedback carries the frames toward you. Each frame's edges are bent by the
// spectrum, bass along the floor and treble along the ceiling, and the colour
// alternates between two inks, beat by beat.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const palettes: Palette[] = [
  // background, ink one, ink two
  { id: 'print', name: 'Print', colors: ['#2a2a2c', '#8ee8f0', '#ff3b2f'], dark: true },
  { id: 'bone', name: 'Bone', colors: ['#1b1a18', '#efe3c6', '#d9822b'], dark: true },
  { id: 'night', name: 'Night', colors: ['#0a0b12', '#7aa2ff', '#e6e9ff'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#0b1210', '#58e0b0', '#f2d38a'], dark: true },
];

class Corridor extends FlowArt {
  private sm = new Float32Array(SPEC_N);
  private pts: number[] = [];
  private kickPrev = 0;
  private ink = 0;
  private sway = 0;
  private gap = 0;
  constructor(ctx: ArtContext) { super(ctx, 'corridor', palettes[0]); }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    // the corridor carries you forward; its vanishing point drifts slowly
    this.sway += f.dt * 0.05;
    return { zoom: 1.35 + (0.5 + 1.6 * a.energyFast * lively) * (0.4 + (f.params.speed ?? 0.5)), rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1,
      keep: 0.06 + 0.22 * (f.params.trail ?? 0.5), soften: 0,
      cx: this.aspect / 2 + 0.05 * Math.sin(this.sway) * this.aspect, cy: 0.5 + 0.04 * Math.sin(this.sway * 0.7) };
  }
  private v(u: number) {
    const fk = Math.min(1, Math.max(0, u)) * (SPEC_N - 1.001), k = Math.floor(fk), t = fk - k;
    return this.sm[k] * (1 - t) + this.sm[k + 1] * t;
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) this.ink = 1 - this.ink;
    // a new frame every ~70 ms: separate, crisp lines rather than a smear
    this.gap += f.dt;
    if (this.gap < 0.07) return;
    this.gap = 0;
    const cx = this.aspect / 2 + 0.05 * Math.sin(this.sway) * this.aspect, cy = 0.5 + 0.04 * Math.sin(this.sway * 0.7);
    const W = 0.11 * this.aspect / 1.6, H = 0.075;
    const amp = 0.03 * lively;
    const pts = this.pts;
    pts.length = 0;
    const hw = this.px * 1.2;
    const N = 40;
    // floor (bass, left to right), right wall, ceiling (treble, right to left), left wall
    for (let i = 0; i <= N; i++) { const u = i / N; pts.push(cx - W + 2 * W * u, cy - H - this.v(u * 0.3) * amp, hw, 1); }
    for (let i = 1; i <= N; i++) { const u = i / N; pts.push(cx + W + this.v(0.3 + u * 0.35) * amp, cy - H + 2 * H * u, hw, 1); }
    for (let i = 1; i <= N; i++) { const u = i / N; pts.push(cx + W - 2 * W * u, cy + H + this.v(0.65 + u * 0.35) * amp, hw, 1); }
    for (let i = 1; i <= N; i++) { const u = i / N; pts.push(cx - W - this.v(0.65 - u * 0.35) * amp, cy + H - 2 * H * u, hw, 1); }
    pts.push(pts[0], pts[1], hw, 1, pts[4], pts[5], hw, 1);
    const c = this.ink ? this.col(2) : this.col(1);
    this.line(pts, c, c, 1.25, 2, 0);
  }
}

export const corridor: ArtworkDef = {
  id: 'corridor',
  name: 'Corridor',
  collection: 'Poster',
  blurb: 'Tunnel’s rectilinear cousin. Frames stream toward you, their floor bent by the bass and their ceiling by the treble; beats switch the ink.',
  palettes,
  roles: ['Background', 'Ink one', 'Ink two'],
  tint: 1,
  controls: [
    { id: 'speed', label: 'Speed', hint: 'How fast the corridor carries you', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long the frames stay visible', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.07, bloom: 0.04, vignette: 0.22, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Corridor(ctx),
  variants: [{ name: 'Print', palette: 'print' }, { name: 'Bone', palette: 'bone', params: { speed: 0.3, trail: 0.8 } }, { name: 'Night', palette: 'night', params: { speed: 0.8 } }, { name: 'Jade', palette: 'jade' }],
};
