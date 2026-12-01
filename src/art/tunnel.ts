// Tunnel — the spectrum drawn as a ring at the centre, every frame. The past
// rings stream outward toward you, so you travel down a tunnel made of the
// music you just heard. Bass sits at the bottom of the ring and highs at the
// top (pitch is height); each beat's ring is drawn a little stronger and
// travels outward as a visible wave.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env } from '../audio/features';

const palettes: Palette[] = [
  // background, low (bass), high (treble)
  { id: 'dusk', name: 'Dusk', colors: ['#0b0810', '#ff9a62', '#b98cff'], dark: true },
  { id: 'deep', name: 'Deep field', colors: ['#04060c', '#5fb8ff', '#e3f0ff'], dark: true },
  { id: 'ember', name: 'Ember', colors: ['#0d0706', '#ff5a3c', '#ffd28a'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#050b0a', '#2fd6a0', '#e8ffd9'], dark: true },
  { id: 'gold', name: 'Gilded', colors: ['#0a0806', '#e6a855', '#f6efe0'], dark: true },
];

class Tunnel extends FlowArt {
  private sm = new Float32Array(64);
  private pts: number[] = [];
  private spin = 0;
  private driftT = 0;
  private kickPrev = 0;
  private hit = 0;
  constructor(ctx: ArtContext) { super(ctx, 'tunnel', palettes[0]); }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const speed = f.params.speed ?? 0.5;
    const warpMode = Math.round(f.params.warp ?? 0);
    this.driftT += f.dt * (0.28 + 0.25 * a.energySlow);
    const cx = this.aspect / 2 + (warpMode === 3 ? Math.sin(this.driftT) * 0.12 * this.aspect : 0);
    const cy = 0.5 + (warpMode === 3 ? Math.cos(this.driftT * 0.77) * 0.1 : 0);
    return {
      // the music drives you down the tunnel; silence lets you drift
      zoom: 1.12 + (0.5 + 1.6 * a.energyFast * lively) * (0.4 + speed),
      rot: 0.05 + 0.3 * (a.centroid - 0.5) * lively + 1.6 * (f.params.twist ?? 0),
      dx: 0, dy: 0,
      flow: warpMode === 3 ? 0.055 : 0.015,
      flowScale: warpMode === 3 ? 2.4 : 3,
      keep: 0.02 + 0.22 * (f.params.trail ?? 0.5),
      soften: 0.12,
      swirl: warpMode === 1 ? (0.42 + 0.45 * a.energySlow) : 0,
      ripple: warpMode === 2 ? (0.045 + 0.05 * a.energyFast * lively) : 0,
      rippleFreq: 20,
      cx, cy,
      glow: 0.22,
    };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const N = 64;
    for (let k = 0; k < N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.12);
    const kickHit = a.kick > 0.4 && a.kick > this.kickPrev + 0.12;
    this.kickPrev = a.kick;
    this.hit = kickHit ? 1 : this.hit * Math.exp(-f.realDt / 0.06);
    this.spin += f.dt * 0.04;
    const warpMode = Math.round(f.params.warp ?? 0);
    const cx = this.aspect / 2 + (warpMode === 3 ? Math.sin(this.driftT) * 0.12 * this.aspect : 0);
    const cy = 0.5 + (warpMode === 3 ? Math.cos(this.driftT * 0.77) * 0.1 : 0);
    const R0 = 0.07 + 0.035 * (f.params.size ?? 0.5);
    const depth = 0.072 * lively;
    const M = 128;
    const shape = Math.round(f.params.shape ?? 0);
    const sides = Math.round(f.params.sides ?? 6);
    const hw = this.px * (1.1 + 1.4 * this.hit);
    const alpha = 0.55 + 0.45 * this.hit;
    // colour: bass end warm, treble end cool; the whole ring leans with the music's brightness
    const lo = this.col(1), hi = this.col(2);
    const c = a.centroid;
    const ca = lo.map((x, i) => x + (hi[i] - x) * c * 0.35);
    const cb = lo.map((x, i) => x + (hi[i] - x) * (0.65 + c * 0.35));
    // two mirrored halves, each from the bass at the bottom to the highs at the top
    for (const side of [1, -1]) {
      const pts = this.pts;
      pts.length = 0;
      let len = 0, px0 = 0, py0 = 0;
      for (let i = 0; i <= M; i++) {
        const m = i / M;
        const th = -Math.PI / 2 + side * m * Math.PI + this.spin;
        const fk = Math.pow(m, 1.15) * (N - 1.001);
        const k0 = Math.floor(fk), t = fk - k0;
        const v = this.sm[k0] * (1 - t) + this.sm[Math.min(N - 1, k0 + 1)] * t;
        // the ring's shape: circle, polygon, web, dots, star or harmonic
        let shapeK = 1;
        if (shape === 1 || shape === 2) {
          const seg = (Math.PI * 2) / sides;
          const u = ((th - this.spin + 100 * Math.PI) % seg) - seg / 2;
          shapeK = Math.cos(Math.PI / sides) / Math.cos(u);
        } else if (shape === 4) {
          // star polygon: alternating crisp peaks and recessed valleys
          const seg = (Math.PI * 2) / sides;
          const u = Math.abs((((th - this.spin + 100 * Math.PI) % seg) / seg) * 2 - 1);
          shapeK = 0.68 + 0.56 * u;
        }
        const r = R0 * shapeK + v * depth;
        const x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
        if (i) len += Math.hypot(x - px0, y - py0);
        px0 = x; py0 = y;
        pts.push(x, y, hw, shape === 3 ? alpha * (Math.abs(Math.sin(m * Math.PI * 24)) > 0.55 ? 1 : 0) : alpha);
      }
      this.line(pts, ca, cb, 0.85, 4, 1 / Math.max(len, 1e-3));
    }
    if (shape === 2 || shape === 4) {
      // web / star: radial spokes from every corner that stream into long luminous rails
      for (let k = 0; k < sides; k++) {
        const th = this.spin + (k / sides) * Math.PI * 2;
        const m = Math.abs(((th + Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) / Math.PI;
        const kk = Math.min(N - 1, Math.floor(Math.pow(1 - m, 1.15) * (N - 1)));
        const r0 = R0 * (shape === 4 ? 1.24 : 1) + this.sm[kk] * depth, r1 = r0 * 1.38;
        const pts = this.pts;
        pts.length = 0;
        pts.push(cx + Math.cos(th) * r0, cy + Math.sin(th) * r0, this.px * 0.9, 0.72, cx + Math.cos(th) * r1, cy + Math.sin(th) * r1, this.px * 0.9, 0.18);
        this.line(pts, cb, ca, 0.7, 3, 0);
      }
    }
    if (shape === 5) {
      // harmonic mode: a fine inner waveform ring nested inside the spectrum tunnel
      const pts = this.pts;
      pts.length = 0;
      const W = a.wave.length;
      const rIn = R0 * 0.62;
      const wAmp = 0.022 * lively;
      for (let i = 0; i <= 160; i++) {
        const u = i / 160;
        const th = u * Math.PI * 2 - this.spin * 1.6;
        const wi = Math.floor(u * (W - 1));
        const r = rIn + a.wave[wi] * wAmp;
        pts.push(cx + Math.cos(th) * r, cy + Math.sin(th) * r, this.px * 0.9, 0.75);
      }
      this.line(pts, cb, ca, 0.7, 3, 0);
    }
  }
}

export const tunnel: ArtworkDef = {
  id: 'tunnel',
  name: 'Tunnel',
  collection: 'Cosmos',
  blurb: 'The spectrum as a ring, every frame. You travel down a tunnel of what you just heard; beats roll outward as waves.',
  palettes,
  roles: ['Background', 'Low', 'High'],
  tint: 1,
  controls: [
    { id: 'shape', label: 'Shape', hint: 'The shape of each ring', min: 0, max: 5, step: 1, default: 0, format: (v) => ['Circle', 'Polygon', 'Web', 'Dots', 'Star', 'Harmonic'][Math.round(v)] ?? '' },
    { id: 'warp', label: 'Warp field', hint: 'How space bends as rings stream past', min: 0, max: 3, step: 1, default: 0, format: (v) => ['Clean', 'Vortex', 'Ripple', 'Drift'][Math.round(v)] ?? '' },
    { id: 'sides', label: 'Sides', hint: 'Corners of polygon, web and star rings', min: 3, max: 12, step: 1, default: 6, format: (v) => String(Math.round(v)) },
    { id: 'speed', label: 'Speed', hint: 'How fast the tunnel carries you', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long rings stay visible as they fly past', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'size', label: 'Ring size', hint: 'Size of the newest ring', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'twist', label: 'Twist', hint: 'How much the tunnel turns as it carries you', min: -0.5, max: 0.5, step: 0.01, default: 0 },
  ],
  finish: { grain: 0.04, bloom: 0.09, vignette: 0.22, lift: [0.003, 0.003, 0.005], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Tunnel(ctx),
  variants: [
    { name: 'Classic', params: { shape: 0, warp: 0, twist: 0, speed: 0.5, trail: 0.5 }, palette: 'dusk' },
    { name: 'Vortex', params: { shape: 0, warp: 1, twist: 0.12, speed: 0.55, trail: 0.78 }, palette: 'gold' },
    { name: 'Hexagon', params: { shape: 1, warp: 0, sides: 6, twist: 0.05 }, palette: 'deep' },
    { name: 'Starlight', params: { shape: 4, warp: 1, sides: 7, twist: -0.08, trail: 0.65 }, palette: 'ember' },
    { name: 'Web', params: { shape: 2, warp: 0, sides: 9, twist: 0.12, trail: 0.42 }, palette: 'jade' },
    { name: 'Harmonic', params: { shape: 5, warp: 2, twist: 0.04, speed: 0.45, trail: 0.68 }, palette: 'dusk' },
    { name: 'Pulse dots', params: { shape: 3, warp: 3, twist: -0.1, trail: 0.45 }, palette: 'deep' },
    { name: 'Square Corridor', params: { shape: 1, warp: 0, sides: 4, twist: 0, size: 0.58, speed: 0.55, trail: 0.68 }, palette: 'gold' },
  ],
};
