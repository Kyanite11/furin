// Currents — lines that draw themselves. Hundreds of pens drift through a
// slowly turning flow field and leave their paths behind, so the picture is
// a living engraving of streamlines that keeps redrawing itself. Every pen
// belongs to a band of the spectrum and moves only as fast as its band plays:
// loud bands draw long, bright strokes, quiet ones barely move. A beat turns
// the whole field a little, and the next strokes bend with it.
//
// Forms (structure, not colour):
//   Drift   — a broad curl-noise current
//   Vortex  — streams spiralling round a calm centre
//   Rivers  — horizontal streams braiding left to right, bass at the bottom
//   Petals  — a radial field with lobes, a slowly turning flower of strokes

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const PENS = 700;
const BANDS = 16;

const palettes: Palette[] = [
  // background, low, mid, high
  { id: 'night', name: 'Night ink', colors: ['#07080b', '#5f8dff', '#e9e4ff', '#ffb38a'], dark: true },
  { id: 'gold', name: 'Gold leaf', colors: ['#0a0806', '#c98a3a', '#ffe7b8', '#fff6e8'], dark: true },
  { id: 'sea', name: 'Sea glass', colors: ['#03090b', '#2fb8a8', '#d8fff4', '#8fc8ff'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#0b0709', '#ff7aa0', '#ffe0d0', '#b9a2ff'], dark: true },
];

class Currents extends FlowArt {
  private sm = new Float32Array(SPEC_N);
  private lv = new Float32Array(BANDS);
  private x = new Float32Array(PENS); private y = new Float32Array(PENS);
  private life = new Float32Array(PENS);
  private turn = 0; private turnTo = 0;
  private kickPrev = 0;
  private z = Math.random() * 10;
  private seg: number[][] = [[], [], []];
  constructor(ctx: ArtContext) {
    super(ctx, 'currents', palettes[0], 65536);
    for (let i = 0; i < PENS; i++) this.respawn(i, 1.6);
  }
  private respawn(i: number, A: number) {
    this.x[i] = Math.random() * A; this.y[i] = Math.random();
    this.life[i] = 2 + Math.random() * 6;
  }
  protected warp(f: Frame): Warp {
    const trail = f.params.trail ?? 0.6;
    // a long memory: strokes stay and fade slowly, so the field reads as an engraving
    return { zoom: 1.0, rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1, keep: 0.45 + 0.5 * trail, soften: 0.01, glow: 0.1 };
  }
  /** The field's direction at (x, y). */
  private angle(form: number, x: number, y: number) {
    const A = this.aspect, cx = A / 2, cy = 0.5;
    const s = 1.6 + 2.4 * (this.params.scale ?? 0.5);
    const n = this.noise2(x * s, y * s + this.z);
    if (form === 1) {
      const dx = x - cx, dy = y - cy;
      return Math.atan2(dy, dx) + Math.PI / 2 + 0.35 + (n - 0.5) * 1.2 + this.turn;
    }
    if (form === 2) return (n - 0.5) * 1.6 + 0.25 * Math.sin(y * 9 + this.z) + this.turn * 0.3;
    if (form === 3) {
      const dx = x - cx, dy = y - cy;
      const th = Math.atan2(dy, dx);
      return th + 0.6 * Math.sin(th * 5 + this.turn * 2) + (n - 0.5) * 0.8;
    }
    return n * Math.PI * 4 + this.turn;
  }
  private noise2(x: number, y: number) {
    // smooth 2D value noise (cheap, CPU side)
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const h = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  private params: Record<string, number> = {};

  protected draw(f: Frame) {
    this.params = f.params;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.25);
    for (let b = 0; b < BANDS; b++) {
      const k0 = Math.floor((b / BANDS) * SPEC_N), k1 = Math.floor(((b + 1) / BANDS) * SPEC_N);
      let v = 0;
      for (let k = k0; k < k1; k++) v += this.sm[k];
      this.lv[b] = Math.min(1.2, (v / (k1 - k0)) * lively * 1.2);
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) this.turnTo += (Math.random() < 0.5 ? -1 : 1) * 0.25 * lively;
    this.turn += (this.turnTo - this.turn) * (1 - Math.exp(-f.realDt * 1.2));
    this.z += f.dt * 0.03 * f.motion;

    const form = Math.round(f.params.form ?? 0);
    const A = this.aspect;
    const speed = 0.06 + 0.14 * (f.params.speed ?? 0.5);
    const hw = this.px * (0.35 + 0.6 * (f.params.weight ?? 0.35));
    const dt = Math.min(f.dt, 0.05) * f.motion;
    for (const s of this.seg) s.length = 0;
    for (let i = 0; i < PENS; i++) {
      // rivers: pens keep to their band's height (bass at the bottom); elsewhere bands are scattered
      const b = form === 2 ? Math.min(BANDS - 1, Math.max(0, Math.floor(this.y[i] * BANDS))) : i % BANDS;
      const v = this.lv[b];
      const x0 = this.x[i], y0 = this.y[i];
      const th = this.angle(form, x0, y0);
      const sp = speed * (0.08 + 1.1 * v * v);
      const x1 = x0 + Math.cos(th) * sp * dt, y1 = y0 + Math.sin(th) * sp * dt;
      this.x[i] = x1; this.y[i] = y1;
      this.life[i] -= dt;
      const al = Math.min(1, 0.12 + 0.9 * v) * Math.min(1, this.life[i]);
      if (al > 0.02) {
        const g = b < BANDS * 0.33 ? 0 : b < BANDS * 0.66 ? 1 : 2;
        this.seg[g].push(x0, y0, hw, al, x1, y1, hw, al);
      }
      if (this.life[i] <= 0 || x1 < -0.02 || x1 > A + 0.02 || y1 < -0.02 || y1 > 1.02) this.respawn(i, A);
    }
    const cols = [this.col(1), this.col(2), this.col(3)];
    for (let g = 0; g < 3; g++) {
      const arr = this.seg[g];
      if (!arr.length) continue;
      const c = cols[g];
      this.pLine.use().f('uAspect', this.aspect).f('uPx', this.px).f('uColA', c[0], c[1], c[2]).f('uColB', c[0], c[1], c[2]).f('uAlongScale', 0)
        .f('uSoft', 0).f('uGain', 1.05);
      this.ribbon.reset();
      for (let q = 0; q < arr.length; q += 8) this.ribbon.line(arr.slice(q, q + 8), this.px, 0);
      this.ribbon.draw();
    }
  }
}

export const currents: ArtworkDef = {
  id: 'currents',
  name: 'Currents',
  collection: 'Line',
  blurb: 'Lines that draw themselves: hundreds of pens drift through a turning current, each moving only as fast as its band plays.',
  palettes,
  roles: ['Background', 'Low', 'Mid', 'High'],
  tint: 2,
  controls: [
    { id: 'form', label: 'Current', hint: 'The shape of the flow', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Drift', 'Vortex', 'Rivers', 'Petals'][Math.round(v)] ?? '' },
    { id: 'speed', label: 'Speed', hint: 'How fast the pens travel', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'scale', label: 'Scale', hint: 'Broad sweeping currents or fine eddies', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'weight', label: 'Weight', hint: 'Line thickness', min: 0, max: 1, step: 0.01, default: 0.35 },
    { id: 'trail', label: 'Trail', hint: 'How long the strokes stay', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  finish: { grain: 0.05, bloom: 0.06, vignette: 0.22, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Currents(ctx),
  variants: [
    { name: 'Drift', params: { form: 0, speed: 0.5, scale: 0.45 }, palette: 'night' },
    { name: 'Vortex', params: { form: 1, speed: 0.55, scale: 0.5 }, palette: 'gold' },
    { name: 'Rivers', params: { form: 2, speed: 0.6, scale: 0.4 }, palette: 'sea' },
    { name: 'Petals', params: { form: 3, speed: 0.5, scale: 0.5 }, palette: 'rose' },
  ],
};
