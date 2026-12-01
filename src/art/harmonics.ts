// Harmonics — the music as one luminous mathematical curve. The curve is a sum
// of turning circles (epicycles): the first and largest is the bass, and each
// further circle is a band of the spectrum turning faster, so the curve grows
// lobes and fine ripples exactly where the music has energy. With symmetry S
// every harmonic is 1 ± kS times the base, so the figure is always an S-fold
// rosette. Past figures linger, turn and melt into haze behind the newest one.
//
// Forms (variants change behaviour, not just colour):
//   Rosette   — the closed epicycle curve, slowly breathing
//   Lissajous — an oscilloscope figure whose x:y ratio is the interval
//               between the two strongest pitches (3:2 a fifth, 5:4 a third…)
//   Machine   — the rosette drawn by a visible chain of circles and arms
//   Nautilus  — every past rosette sinks inward and turns, into a shell

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N, WAVE_N } from '../audio/features';

const K = 7;            // epicycles: base + 6 band harmonics
const PTS = 2400;       // points around the closed curve

const palettes: Palette[] = [
  // background, curve start, curve end, machine
  { id: 'brass', name: 'Brass', colors: ['#0b0906', '#e9b46a', '#fff1d6', '#8a7254'], dark: true },
  { id: 'phosphor', name: 'Phosphor', colors: ['#04080a', '#4fd8c2', '#e6fff8', '#3d6c68'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#0a0609', '#ff8aa6', '#ffe2cc', '#7a5462'], dark: true },
  { id: 'cobalt', name: 'Cobalt', colors: ['#05060c', '#6f8dff', '#f0e6ff', '#4f5a86'], dark: true },
  { id: 'ember', name: 'Ember', colors: ['#0b0605', '#ff6a3a', '#ffd9a0', '#80503a'], dark: true },
];

// spectrum ranges for the six band harmonics (low-mid … air)
const BANDS: [number, number][] = [[6, 12], [12, 19], [19, 27], [27, 36], [36, 46], [46, 63]];

/** Small-integer ratio closest to x (p/q with p,q ≤ 6). */
function ratio(x: number): [number, number] {
  let best: [number, number] = [1, 1], err = 1e9;
  for (let q = 1; q <= 6; q++) for (let p = q; p <= 6; p++) {
    const e = Math.abs(p / q - x) * (1 + 0.08 * (p + q));
    if (e < err) { err = e; best = [p, q]; }
  }
  return best;
}

class Harmonics extends FlowArt {
  private amp = new Float32Array(K);
  private phase = new Float32Array(K);
  private sm = new Float32Array(SPEC_N);
  private pts: number[] = [];
  private kickPrev = 0;
  private twist = 0;
  private hit = 0;
  private spin = 0;
  private pen = 0;
  // Lissajous: current and previous ratio, crossfading
  private lr: [number, number] = [3, 2];
  private lrOld: [number, number] = [3, 2];
  private lrMix = 1;
  private lrHold = 0;
  private delta = 0;
  private wsm = new Float32Array(WAVE_N);
  constructor(ctx: ArtContext) {
    super(ctx, 'harmonics', palettes[0], 65536);
    for (let k = 0; k < K; k++) this.phase[k] = Math.random() * Math.PI * 2;
  }
  private get form() { return Math.round(this.params.form ?? 0); }
  private params: Record<string, number> = {};

  protected warp(f: Frame): Warp {
    this.params = f.params;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const trail = f.params.trail ?? 0.5;
    if (this.form === 3) {
      // nautilus: the past sinks inward and turns, a shell of rosettes
      return { zoom: 1 / (1.12 + 0.35 * a.energyFast * lively), rot: 0.16 + 0.2 * a.energySlow * lively, dx: 0, dy: 0,
        flow: 0.002, flowScale: 2, keep: 0.04 + 0.3 * trail, soften: 0.05, haze: 0.5, glow: 0.2 };
    }
    if (this.form === 2) {
      // machine: a still drafting table, the pen's recent path lingers in place
      return { zoom: 1.0, rot: 0, dx: 0, dy: 0, flow: 0.002, flowScale: 2, keep: 0.002 + 0.06 * trail * trail, soften: 0.03, haze: 0.3, glow: 0.14 };
    }
    // the past drifts gently outward and turns, melting into haze
    // (spaced far enough apart that echoes read as fine nested lines, not a thick tube)
    return { zoom: 1.1 + 0.1 * a.energyFast * lively, rot: 0.05 + 0.06 * a.energySlow, dx: 0, dy: 0,
      flow: 0.003, flowScale: 2.5, keep: 0.002 + 0.05 * trail * trail, soften: 0.04, haze: 0.6, glow: 0.12 };
  }

  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.05, 0.35);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    this.hit = kickHit ? 1 : this.hit * Math.exp(-f.realDt / 0.25);
    // a beat gives the figure a small twist, which eases out
    if (kickHit) this.twist += 0.35 * lively;
    const tw = this.twist * Math.min(1, f.realDt * 2.5);
    this.twist -= tw;
    this.spin += f.dt * 0.04 * f.motion;

    const cx = this.aspect / 2, cy = 0.5;
    const size = 0.38 * (0.75 + 0.5 * (f.params.size ?? 0.5));
    const S = Math.round(f.params.sym ?? 5);
    const c1 = this.col(1), c2 = this.col(2), c3 = this.col(3);
    const hw = this.px * (0.45 + 0.9 * (f.params.weight ?? 0.4)) * (1 + 0.4 * this.hit);

    // amplitudes: bass → the base circle; each band → one harmonic
    let bass = 0;
    for (let k = 0; k < 6; k++) bass = Math.max(bass, this.sm[k]);
    this.amp[0] = 0.56 + 0.16 * bass * lively;
    for (let i = 0; i < 6; i++) {
      const [k0, k1] = BANDS[i];
      let v = 0;
      for (let k = k0; k <= k1; k++) v += this.sm[k];
      v /= (k1 - k0 + 1);
      // higher harmonics are finer ripples; a quiet floor keeps the figure alive
      this.amp[i + 1] = (0.07 + 0.5 * v * lively) / Math.pow(1 + i, 0.75);
    }
    for (let k = 0; k < K; k++) this.phase[k] += f.dt * (0.05 + 0.04 * k) * (k % 2 ? 1 : -1) * f.motion;

    if (this.form === 1) { this.lissajous(f, cx, cy, size, hw, c1, c2); return; }

    // harmonic numbers: 1, 1+S, 1−S, 1+2S, 1−2S, 1+3S, 1−3S
    const n = [1, 1 + S, 1 - S, 1 + 2 * S, 1 - 2 * S, 1 + 3 * S, 1 - 3 * S];
    const rot = this.spin + tw;
    const pts = this.pts;
    pts.length = 0;
    const texture = f.params.texture ?? 0.3;
    const w = this.smoothWave(a.wave);
    const isMachine = this.form === 2;
    if (isMachine) this.pen += f.dt * 0.12 * f.motion;
    const penTh = this.pen % (Math.PI * 2);
    for (let j = 0; j <= PTS; j++) {
      const th = (j / PTS) * Math.PI * 2;
      let x = 0, y = 0;
      for (let k = 0; k < K; k++) {
        const ang = n[k] * th + this.phase[k] * (k ? 1 : 0) + rot;
        x += this.amp[k] * Math.cos(ang);
        y += this.amp[k] * Math.sin(ang);
      }
      // the sound's own texture as a fine ripple along the curve
      const r = Math.hypot(x, y) + 1e-6;
      const ws = w[Math.floor((j / PTS) * (WAVE_N - 1))] * 0.05 * texture * lively;
      x += (x / r) * ws; y += (y / r) * ws;
      // the machine's curve is faint except just behind the pen, where the ink is fresh
      let al = 0.85;
      if (isMachine) { const behind = ((penTh - th) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); al = 0.22 + 0.78 * Math.exp(-behind / 0.9); }
      pts.push(cx + x * size, cy + y * size, hw, al);
    }
    this.line(pts, c1, c2, 0.42 + 0.25 * this.hit, 2.4, 0.25);

    if (this.form === 2) this.machine(f, n, rot, cx, cy, size, c3);
  }

  /** A gently low-passed copy of the (phase-locked) waveform. */
  private smoothWave(w: Float32Array) {
    const s = this.wsm;
    let p = w[0];
    for (let i = 0; i < WAVE_N; i++) { p += (w[i] - p) * 0.25; s[i] = p; }
    return s;
  }

  /** The chain of circles drawing the curve: the pen travels, the arms turn. */
  private machine(f: Frame, n: number[], rot: number, cx: number, cy: number, size: number, c3: [number, number, number]) {
    const th = this.pen % (Math.PI * 2);
    const hw = this.px * 0.8;
    // order: largest circle first, as a real linkage would be built
    const order = Array.from({ length: K }, (_, k) => k).sort((p, q) => this.amp[q] - this.amp[p]);
    let x = 0, y = 0;
    const arm: number[] = [cx, cy, hw, 0.5];
    for (const k of order) {
      const R = this.amp[k];
      if (R * size < this.px * 3) continue;
      // the circle this arm turns on
      const circ: number[] = [];
      const M = Math.max(24, Math.round(160 * R));
      for (let i = 0; i <= M; i++) {
        const u = (i / M) * Math.PI * 2;
        circ.push(cx + (x + R * Math.cos(u)) * size, cy + (y + R * Math.sin(u)) * size, hw * 0.8, 0.45);
      }
      this.line(circ, c3, c3, 0.9, 0, 0);
      const ang = n[k] * th + this.phase[k] * (k ? 1 : 0) + rot;
      x += R * Math.cos(ang); y += R * Math.sin(ang);
      arm.push(cx + x * size, cy + y * size, hw, 0.9);
    }
    this.line(arm, c3, c3, 1.4, 0, 0);
    // the pen tip
    const px = cx + x * size, py = cy + y * size, r = this.px * 5;
    const dot: number[] = [];
    for (let i = 0; i <= 16; i++) { const u = (i / 16) * Math.PI * 2; dot.push(px + r * Math.cos(u), py + r * Math.sin(u), this.px * 1.4, 1); }
    this.line(dot, this.col(2), this.col(2), 1.2, 3, 0);
  }

  /** x:y frequency ratio from the two strongest pitches, crossfading when it changes. */
  private lissajous(f: Frame, cx: number, cy: number, size: number, hw: number, c1: [number, number, number], c2: [number, number, number]) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    // two strongest peaks (local maxima) in the tonal range
    let b1 = -1, b2 = -1, v1 = 0, v2 = 0;
    for (let k = 4; k < 52; k++) {
      const v = this.sm[k];
      if (v < this.sm[k - 1] || v < this.sm[k + 1]) continue;
      if (v > v1) { b2 = b1; v2 = v1; b1 = k; v1 = v; } else if (v > v2 && Math.abs(k - b1) > 2) { b2 = k; v2 = v; }
    }
    this.lrHold -= f.realDt;
    if (b1 >= 0 && b2 >= 0 && v2 > 0.12 && this.lrHold <= 0 && this.lrMix >= 1) {
      const hz = (k: number) => 40 * Math.pow(350, (k + 0.5) / SPEC_N);
      const r = ratio(Math.max(hz(b1), hz(b2)) / Math.min(hz(b1), hz(b2)));
      if (r[0] !== this.lr[0] || r[1] !== this.lr[1]) { this.lrOld = this.lr; this.lr = r; this.lrMix = 0; this.lrHold = 2.5; }
    }
    this.lrMix = Math.min(1, this.lrMix + f.realDt / 1.6);
    this.delta += f.dt * (0.08 + 0.25 * a.energySlow * lively) * f.motion;
    const draw = (r: [number, number], alpha: number) => {
      if (alpha < 0.01) return;
      const [p, q] = r;
      const pts = this.pts;
      pts.length = 0;
      const M = 1600;
      const amp = size * (0.85 + 0.1 * a.energyFast * lively);
      const w = this.smoothWave(a.wave);
      const texture = f.params.texture ?? 0.3;
      for (let j = 0; j <= M; j++) {
        const t = (j / M) * Math.PI * 2;
        const ws = 1 + w[Math.floor((j / M) * (WAVE_N - 1))] * 0.08 * texture * lively;
        const x = Math.sin(p * t + this.delta) * ws, y = Math.sin(q * t) * ws;
        pts.push(cx + x * amp * 1.05, cy + y * amp * 0.95, hw, alpha * 0.85);
      }
      this.line(pts, c1, c2, 0.42 + 0.25 * this.hit, 2.4, 0.2);
    };
    const e = this.lrMix * this.lrMix * (3 - 2 * this.lrMix);
    draw(this.lrOld, 1 - e);
    draw(this.lr, e);
  }
}

export const harmonics: ArtworkDef = {
  id: 'harmonics',
  name: 'Harmonics',
  collection: 'Signal',
  blurb: 'One luminous curve woven from turning circles: bass draws the great circle, each band a faster harmonic, so the music grows lobes and ripples.',
  palettes,
  roles: ['Background', 'Curve start', 'Curve end', 'Machine'],
  tint: 1,
  controls: [
    { id: 'form', label: 'Form', hint: 'How the curve is made', min: 0, max: 3, step: 1, default: 0, format: (v) => ['Rosette', 'Lissajous', 'Machine', 'Nautilus'][Math.round(v)] ?? '' },
    { id: 'sym', label: 'Symmetry', hint: 'How many lobes the rosette repeats', min: 3, max: 12, step: 1, default: 5, format: (v) => String(Math.round(v)) },
    { id: 'texture', label: 'Texture', hint: 'How much of the sound wave ripples along the curve', min: 0, max: 1, step: 0.01, default: 0.3 },
    { id: 'size', label: 'Size', hint: 'Size of the figure', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'weight', label: 'Line weight', hint: 'Thickness of the curve', min: 0, max: 1, step: 0.01, default: 0.4 },
    { id: 'trail', label: 'Trail', hint: 'How long past figures linger', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.1, vignette: 0.22, lift: [0.003, 0.0025, 0.002], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Harmonics(ctx),
  variants: [
    { name: 'Rosette', params: { form: 0, sym: 5, texture: 0.3, trail: 0.5 }, palette: 'brass' },
    { name: 'Lissajous', params: { form: 1, texture: 0.25, trail: 0.55, weight: 0.3 }, palette: 'phosphor' },
    { name: 'Machine', params: { form: 2, sym: 3, texture: 0.15, trail: 0.4, size: 0.45 }, palette: 'brass' },
    { name: 'Nautilus', params: { form: 3, sym: 7, texture: 0.2, trail: 0.4, size: 0.6 }, palette: 'rose' },
    { name: 'Snowflake', params: { form: 0, sym: 12, texture: 0.5, trail: 0.3, weight: 0.25 }, palette: 'cobalt' },
  ],
};
