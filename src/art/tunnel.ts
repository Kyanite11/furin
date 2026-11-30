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
];

class Tunnel extends FlowArt {
  private sm = new Float32Array(64);
  private pts: number[] = [];
  private spin = 0;
  private kickPrev = 0;
  private hit = 0;
  constructor(ctx: ArtContext) { super(ctx, 'tunnel', palettes[0]); }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const speed = f.params.speed ?? 0.5;
    return {
      // the music drives you down the tunnel; silence lets you drift
      zoom: 1.12 + (0.5 + 1.6 * a.energyFast * lively) * (0.4 + speed),
      rot: 0.05 + 0.3 * (a.centroid - 0.5) * lively,
      dx: 0, dy: 0,
      flow: 0.015, flowScale: 3,
      keep: 0.02 + 0.2 * (f.params.trail ?? 0.5),
      soften: 0.12,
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
    const cx = this.aspect / 2, cy = 0.5;
    const R0 = 0.07 + 0.03 * (f.params.size ?? 0.5);
    const depth = 0.07 * lively;
    const M = 128;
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
        const r = R0 + v * depth;
        const x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
        if (i) len += Math.hypot(x - px0, y - py0);
        px0 = x; py0 = y;
        pts.push(x, y, hw, alpha);
      }
      this.line(pts, ca, cb, 0.85, 4, 1 / Math.max(len, 1e-3));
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
    { id: 'speed', label: 'Speed', hint: 'How fast the tunnel carries you', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long rings stay visible as they fly past', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'size', label: 'Ring size', hint: 'Size of the newest ring', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.04, bloom: 0.09, vignette: 0.22, lift: [0.003, 0.003, 0.005], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Tunnel(ctx),
};
