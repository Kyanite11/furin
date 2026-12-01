// Kaleidoscope — the picture is folded into mirrored wedges around the centre.
// Inside one wedge the music draws: the spectrum as a glowing curve, its peaks
// as beads, and the waveform as a fine thread; the feedback carries everything
// outward and turns it, so the whole mandala grows out of what you just heard.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { PRELUDE } from '../gl/core';
import { env, SPEC_N, WAVE_N } from '../audio/features';

// the show pass folds the frame into 2N mirrored wedges
const SHOW = PRELUDE + `
uniform sampler2D uSrc;
uniform vec3 uBg;
uniform float uExposure, uAspect, uFolds, uTurn;
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y) - vec2(uAspect * 0.5, 0.5);
  float r = length(p);
  float a = atan(p.y, p.x) + uTurn;
  float seg = 3.14159265 / uFolds;
  a = mod(a, 2.0 * seg);
  a = abs(a - seg);                 // mirror every other wedge
  vec2 q = vec2(cos(a), sin(a)) * r + vec2(uAspect * 0.5, 0.5);
  vec3 c = texture(uSrc, vec2(q.x / uAspect, q.y)).rgb * uExposure;
  c = uBg + c / (1.0 + max(c - 0.6, 0.0) * 0.8);
  // a soft dark centre so it doesn't burn white
  c = mix(uBg, c, smoothstep(0.0, 0.05, r));
  fragColor = vec4(c, 1.0);
}`;

const palettes: Palette[] = [
  // background, curve, beads, thread
  { id: 'temple', name: 'Temple', colors: ['#0a0607', '#ffb05a', '#ff5e7a', '#fff0d0'], dark: true },
  { id: 'glass', name: 'Stained glass', colors: ['#05060c', '#5fb8ff', '#ff8f4a', '#c79bff'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#040907', '#4fe0a8', '#f4d58c', '#e8fff4'], dark: true },
  { id: 'mono', name: 'Moonstone', colors: ['#060607', '#e8e2d6', '#9fb0c8', '#ffffff'], dark: true },
];

class Kaleido extends FlowArt {
  private sm = new Float32Array(SPEC_N);
  private pts: number[] = [];
  private turn = 0;
  private kickPrev = 0;
  private folds = 6;
  constructor(ctx: ArtContext) { super(ctx, 'kaleido', palettes[0], 16384, SHOW); }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    // things drift outward from the centre and turn slowly
    return { zoom: 1.06 + (0.15 + 0.5 * a.energyFast * lively) * (0.4 + (f.params.flow ?? 0.5)), rot: 0.08 * (f.params.spin ?? 0.5) * 2 - 0.04,
      dx: 0, dy: 0, flow: 0.01, flowScale: 3, keep: 0.02 + 0.2 * (f.params.trail ?? 0.5), soften: 0.08 };
  }
  protected showExtra() {
    this.pShow.f('uAspect', this.aspect).f('uFolds', this.folds).f('uTurn', this.turn);
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    this.folds = Math.round(f.params.folds ?? 6);
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    this.turn += f.dt * 0.03;
    const cx = this.aspect / 2, cy = 0.5;
    const seg = Math.PI / this.folds;
    // the source wedge spans angles 0..seg; draw radially: bass near the centre
    const c1 = this.col(1), c2 = this.col(2), c3 = this.col(3);
    const pts = this.pts;
    // 1. the spectrum as a curve across the wedge, rising toward the edge with loudness
    pts.length = 0;
    for (let i = 0; i <= 80; i++) {
      const u = i / 80;
      const k = Math.min(SPEC_N - 1, Math.floor(u * (SPEC_N - 1)));
      const v = this.sm[k];
      const r = 0.06 + 0.36 * u;
      const ang = seg * (0.15 + 0.7 * v * lively * 0.8);
      pts.push(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, this.px * (1 + 1.2 * v), 0.4 + 0.6 * v);
    }
    this.line(pts, c1, c1, 0.7, 4, 0);
    // 2. beads where the bands peak, sized by loudness
    for (let b = 0; b < 8; b++) {
      const k = Math.floor((b + 0.5) / 8 * SPEC_N);
      const v = this.sm[k];
      if (v < 0.25) continue;
      const r = 0.08 + 0.34 * (b / 8);
      const ang = seg * 0.55;
      const s = 0.003 + 0.01 * v * v * lively;
      pts.length = 0;
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
      pts.push(x - s, y, s, v, x + s, y, s, v);
      this.line(pts, c2, c2, 0.8, 3, 0);
    }
    // 3. on each beat, the waveform as a fine thread along the wedge's edge
    if (kickHit || (f.params.thread ?? 0.5) > 0.7) {
      pts.length = 0;
      for (let i = 0; i < 96; i++) {
        const u = i / 95;
        const w = a.wave[Math.floor(u * (WAVE_N - 1))];
        const r = 0.05 + 0.4 * u;
        const ang = seg * (0.9 + 0.08 * w);
        pts.push(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, this.px * 0.8, 0.8);
      }
      this.line(pts, c3, c3, 0.8, 2, 0);
    }
  }
}

export const kaleido: ArtworkDef = {
  id: 'kaleido',
  name: 'Kaleidoscope',
  collection: 'Cosmos',
  blurb: 'Mirrored wedges around the center. In one wedge the music draws its spectrum, its peaks and its wave; the mirrors make a mandala that flows outward.',
  palettes,
  roles: ['Background', 'Curve', 'Beads', 'Thread'],
  tint: 1,
  controls: [
    { id: 'folds', label: 'Mirrors', hint: 'How many mirrored wedges', min: 3, max: 12, step: 1, default: 6, format: (v) => String(Math.round(v) * 2) },
    { id: 'flow', label: 'Flow', hint: 'How fast the pattern streams outward', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'spin', label: 'Spin', hint: 'Which way and how fast it turns', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long the pattern lingers', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'thread', label: 'Thread', hint: 'Low: the wave thread appears on beats. High: always', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.1, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Kaleido(ctx),
  variants: [
    { name: 'Six', params: { folds: 6 }, palette: 'temple' },
    { name: 'Rose window', params: { folds: 12, flow: 0.3, trail: 0.7 }, palette: 'glass' },
    { name: 'Triad', params: { folds: 3, flow: 0.7, spin: 0.8 }, palette: 'jade' },
    { name: 'Lace', params: { folds: 8, thread: 0.9, trail: 0.35 }, palette: 'mono' },
    { name: 'Mandorla', params: { folds: 5, flow: 0.15, spin: 0.2, trail: 0.85 }, palette: 'glass' },
    { name: 'Snow crystal', params: { folds: 6, thread: 1, flow: 0.1, spin: 0.15, trail: 0.2 }, palette: 'mono' },
  ],
};
