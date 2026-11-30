// Corridor — Tunnel’s rectilinear cousin, after a printed line poster.
// Frames (box, archway, diamond or twin portals) stream toward you, their
// edges bent by the spectrum; beats alternate between two inks.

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
    const twist = f.params.twist ?? 0;
    this.sway += f.dt * 0.05;
    return {
      zoom: 1.35 + (0.5 + 1.6 * a.energyFast * lively) * (0.4 + (f.params.speed ?? 0.5)),
      rot: twist * 0.65,
      swirl: twist * 0.35,
      dx: 0, dy: 0, flow: 0, flowScale: 1,
      keep: 0.06 + 0.24 * (f.params.trail ?? 0.5),
      soften: 0,
      cx: this.aspect / 2 + 0.05 * Math.sin(this.sway) * this.aspect,
      cy: 0.5 + 0.04 * Math.sin(this.sway * 0.7),
      glow: 0.08,
    };
  }
  private v(u: number) {
    const fk = Math.min(1, Math.max(0, u)) * (SPEC_N - 1.001), k = Math.floor(fk), t = fk - k;
    return this.sm[k] * (1 - t) + this.sm[k + 1] * t;
  }
  private drawRect(cx: number, cy: number, W: number, H: number, amp: number, hw: number, col: number[]) {
    const pts = this.pts;
    pts.length = 0;
    const N = 36;
    for (let i = 0; i <= N; i++) { const u = i / N; pts.push(cx - W + 2 * W * u, cy - H - this.v(u * 0.3) * amp, hw, 1); }
    for (let i = 1; i <= N; i++) { const u = i / N; pts.push(cx + W + this.v(0.3 + u * 0.35) * amp, cy - H + 2 * H * u, hw, 1); }
    for (let i = 1; i <= N; i++) { const u = i / N; pts.push(cx + W - 2 * W * u, cy + H + this.v(0.65 + u * 0.35) * amp, hw, 1); }
    for (let i = 1; i <= N; i++) { const u = i / N; pts.push(cx - W - this.v(0.65 - u * 0.35) * amp, cy + H - 2 * H * u, hw, 1); }
    pts.push(pts[0], pts[1], hw, 1, pts[4], pts[5], hw, 1);
    this.line(pts, col, col, 1.25, 2, 0);
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) this.ink = 1 - this.ink;
    this.gap += f.dt;
    if (this.gap < 0.068) return;
    this.gap = 0;

    const cx = this.aspect / 2 + 0.05 * Math.sin(this.sway) * this.aspect;
    const cy = 0.5 + 0.04 * Math.sin(this.sway * 0.7);
    const W = 0.11 * this.aspect / 1.6, H = 0.075;
    const amp = 0.032 * lively;
    const hw = this.px * 1.2;
    const shape = Math.round(f.params.shape ?? 0);
    const c1 = this.ink ? this.col(2) : this.col(1);
    const c2 = this.ink ? this.col(1) : this.col(2);

    if (shape === 0) {
      // Classic rectilinear box corridor
      this.drawRect(cx, cy, W, H, amp, hw, c1);
    } else if (shape === 1) {
      // Vaulted archway: flat bass floor + semicircular spectrum dome
      const pts = this.pts;
      pts.length = 0;
      const N = 36;
      const base = cy - H * 0.95;
      const springY = cy - H * 0.1;
      // Floor
      for (let i = 0; i <= N; i++) { const u = i / N; pts.push(cx - W * 0.85 + 1.7 * W * u, base - this.v(u * 0.25) * amp, hw, 1); }
      // Right vertical pier
      for (let i = 1; i <= 12; i++) { const u = i / 12; pts.push(cx + W * 0.85 + this.v(0.25 + u * 0.15) * amp, base + (springY - base) * u, hw, 1); }
      // Semicircular arch crown
      for (let i = 1; i <= 56; i++) {
        const u = i / 56;
        const th = u * Math.PI;
        const band = 0.4 + 0.6 * Math.sin(th);
        const rx = W * 0.85 + this.v(band) * amp;
        const ry = H * 1.15 + this.v(band) * amp;
        pts.push(cx + Math.cos(th) * rx, springY + Math.sin(th) * ry, hw, 1);
      }
      // Left vertical pier
      for (let i = 1; i <= 12; i++) { const u = i / 12; pts.push(cx - W * 0.85 - this.v(0.4 - u * 0.15) * amp, springY - (springY - base) * u, hw, 1); }
      pts.push(pts[0], pts[1], hw, 1);
      this.line(pts, c1, c1, 1.25, 2, 0);
    } else if (shape === 2) {
      // Diamond portal: rotated lozenge with spectrum flexing each facet
      const pts = this.pts;
      pts.length = 0;
      const R = H * 1.45;
      const corners: [number, number][] = [[0, -R], [R * 1.25, 0], [0, R], [-R * 1.25, 0]];
      const N = 28;
      for (let e = 0; e < 4; e++) {
        const [x0, y0] = corners[e], [x1, y1] = corners[(e + 1) % 4];
        const nx = (y1 - y0), ny = -(x1 - x0);
        const nl = Math.hypot(nx, ny);
        for (let i = e === 0 ? 0 : 1; i <= N; i++) {
          const u = i / N;
          const b = (e * 0.25 + u * 0.25);
          const d = this.v(b) * amp * 1.1;
          pts.push(cx + x0 + (x1 - x0) * u + (nx / nl) * d, cy + y0 + (y1 - y0) * u + (ny / nl) * d, hw, 1);
        }
      }
      pts.push(pts[0], pts[1], hw, 1);
      this.line(pts, c1, c1, 1.25, 2, 0);
    } else {
      // Twin portals: side-by-side paired doorways in complementary inks
      const gap = W * 0.72;
      this.drawRect(cx - gap, cy, W * 0.52, H * 1.15, amp * 0.85, hw, c1);
      this.drawRect(cx + gap, cy, W * 0.52, H * 1.15, amp * 0.85, hw, c2);
    }
  }
}

export const corridor: ArtworkDef = {
  id: 'corridor',
  name: 'Corridor',
  collection: 'Poster',
  blurb: 'Tunnel’s architectural cousin. Rectangles, arches, diamonds or twin portals stream toward you, bent by the spectrum; beats alternate inks.',
  palettes,
  roles: ['Background', 'Ink one', 'Ink two'],
  tint: 1,
  controls: [
    { id: 'shape', label: 'Portal', hint: 'Geometry of the receding frames', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Box', 'Archway', 'Diamond', 'Twin'][Math.round(v)] ?? '' },
    { id: 'twist', label: 'Twist', hint: 'Rotation as frames rush past', min: -0.5, max: 0.5, step: 0.01, default: 0 },
    { id: 'speed', label: 'Speed', hint: 'How fast the corridor carries you', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long the frames stay visible', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.07, bloom: 0.04, vignette: 0.22, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Corridor(ctx),
  variants: [
    { name: 'Print box', params: { shape: 0, twist: 0, speed: 0.5, trail: 0.5 }, palette: 'print' },
    { name: 'Vaulted arch', params: { shape: 1, twist: 0, speed: 0.42, trail: 0.72 }, palette: 'bone' },
    { name: 'Twisting diamond', params: { shape: 2, twist: 0.28, speed: 0.65, trail: 0.65 }, palette: 'night' },
    { name: 'Twin portals', params: { shape: 3, twist: 0, speed: 0.55, trail: 0.55 }, palette: 'jade' },
    { name: 'Spiral box', params: { shape: 0, twist: -0.35, speed: 0.7, trail: 0.8 }, palette: 'bone' },
  ],
};
