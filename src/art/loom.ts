// Loom — string art that the music weaves. Pins stand around a frame and a
// thread runs from every pin to another chosen by a rule; as the rule's
// number slowly drifts, the threads sweep through cardioids, nephroids and
// roses (the envelope the straight threads trace is the curve you see). Every
// pin is a band of the spectrum: its thread lights as its band plays, so the
// figure brightens exactly where the music has energy. A beat nudges the rule
// on and the whole figure turns into its next shape.
//
// Forms (structure, not colour):
//   Circle — the times table: pin i is tied to pin i × k
//   Star   — curve stitching: each pin is tied to a pin further round, and the
//            louder its band the further the thread reaches
//   Square — the times table on a square frame: parabolic curve stitching
//   Twin   — two rings, the outer pin i tied to the inner pin i × k

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const palettes: Palette[] = [
  // background, low threads, mid threads, high threads, pins
  { id: 'linen', name: 'Linen', colors: ['#0b0a08', '#e9b46a', '#f3e6cf', '#8fb8d8', '#6b5d4a'], dark: true },
  { id: 'indigo', name: 'Indigo', colors: ['#060814', '#6f8dff', '#e6e2ff', '#ff9ec7', '#3d4470'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#03090a', '#3fd2b0', '#e2fff6', '#f2c46d', '#2c5650'], dark: true },
  { id: 'ember', name: 'Ember', colors: ['#0b0605', '#ff6a3a', '#ffd9a0', '#ff9ec7', '#704030'], dark: true },
  { id: 'silver', name: 'Silver', colors: ['#08090b', '#c8ced8', '#ffffff', '#9fb0c8', '#4a505a'], dark: true },
];

class Loom extends FlowArt {
  private sm = new Float32Array(SPEC_N);
  private k = 2;
  private kTo = 2;
  private kickPrev = 0;
  private hit = 0;
  private spin = 0;
  private reach = new Float32Array(512);
  private pts: number[] = [];
  constructor(ctx: ArtContext) { super(ctx, 'loom', palettes[0], 65536); }

  protected warp(f: Frame): Warp {
    const trail = f.params.trail ?? 0.4;
    // the last few figures linger as faint ghosts while the rule drifts on
    return { zoom: 1.0, rot: 0.01, dx: 0, dy: 0, flow: 0.0015, flowScale: 2, keep: 0.002 + 0.08 * trail * trail, soften: 0.03, haze: 0.4, glow: 0.12 };
  }

  /** Where pin i of n sits (frame units). */
  private pin(form: number, i: number, n: number, cx: number, cy: number, R: number, inner = false): [number, number] {
    const u = ((i % n) + n) % n / n;
    if (form === 2) {
      // around a square, starting at the top left and going clockwise
      const s = u * 4, side = Math.floor(s), t = s - side;
      const h = R * 0.92;
      if (side === 0) return [cx - h + 2 * h * t, cy + h];
      if (side === 1) return [cx + h, cy + h - 2 * h * t];
      if (side === 2) return [cx + h - 2 * h * t, cy - h];
      return [cx - h, cy - h + 2 * h * t];
    }
    const th = Math.PI / 2 - u * Math.PI * 2 + this.spin;
    const r = inner ? R * 0.42 : R;
    return [cx + Math.cos(th) * r, cy + Math.sin(th) * r];
  }

  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.04, 0.3);
    const form = Math.round(f.params.form ?? 0);
    const N = Math.round(f.params.threads ?? 200);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    this.hit = kickHit ? 1 : this.hit * Math.exp(-f.realDt / 0.3);
    // the rule drifts on its own, faster when the music is lively; each beat pushes it a little further
    const drift = f.params.drift ?? 0.5;
    this.kTo += f.dt * (0.006 + 0.03 * drift) * (0.4 + 1.2 * a.energySlow * lively) * f.motion;
    if (kickHit) this.kTo += 0.04 * drift * lively;
    this.k += (this.kTo - this.k) * (1 - Math.exp(-f.realDt * 1.5));
    this.spin += f.dt * 0.01 * f.motion;

    const cx = this.aspect / 2, cy = 0.5;
    const R = 0.42 * (0.7 + 0.6 * (f.params.size ?? 0.5));
    const hw = this.px * (0.35 + 0.5 * (f.params.weight ?? 0.4));
    // each pin's band: mirrored, bass at the top, treble at the bottom (so the figure stays symmetric)
    const level = (i: number) => {
      const u = i / N;
      const m = u <= 0.5 ? u * 2 : (1 - u) * 2;
      const fk = m * (SPEC_N - 2);
      const k0 = Math.floor(fk), t = fk - k0;
      return Math.min(1.2, (this.sm[k0] * (1 - t) + this.sm[k0 + 1] * t) * lively * 1.2);
    };
    // the threads, batched by register so each group gets its own colour
    const groups: number[][] = [[], [], []];
    for (let i = 0; i < N; i++) {
      const v = level(i);
      let j: number;
      if (form === 1) {
        // curve stitching: the louder the band, the further round the thread reaches
        this.reach[i] += ((0.18 + 0.3 * v + 0.12 * Math.sin(this.k * 0.7)) * N - this.reach[i]) * Math.min(1, f.realDt * 3);
        j = i + this.reach[i];
      } else j = i * this.k;
      const p0 = this.pin(form, i, N, cx, cy, R);
      const p1 = form === 3 ? this.pin(0, Math.round(j), N, cx, cy, R, true) : this.pin(form, Math.round(j), N, cx, cy, R);
      const al = 0.05 + 0.75 * Math.pow(v, 1.3) + 0.12 * this.hit;
      const u = i / N, m = u <= 0.5 ? u * 2 : (1 - u) * 2;
      const g = m < 0.33 ? 0 : m < 0.66 ? 1 : 2;
      groups[g].push(p0[0], p0[1], hw, al, p1[0], p1[1], hw, al);
    }
    const cols = [this.col(1), this.col(2), this.col(3)];
    for (let g = 0; g < 3; g++) {
      const arr = groups[g];
      if (!arr.length) continue;
      const c = cols[g];
      this.pLine.use().f('uAspect', this.aspect).f('uPx', this.px).f('uColA', c[0], c[1], c[2]).f('uColB', c[0], c[1], c[2]).f('uAlongScale', 0)
        .f('uSoft', 0).f('uGain', 0.9);
      this.ribbon.reset();
      for (let q = 0; q < arr.length; q += 8) this.ribbon.line(arr.slice(q, q + 8), this.px, 0);
      this.ribbon.draw();
    }
    // the pins: small marks around the frame
    const pc = this.col(4);
    const pins = this.pts;
    pins.length = 0;
    this.pLine.use().f('uColA', pc[0], pc[1], pc[2]).f('uColB', pc[0], pc[1], pc[2]).f('uSoft', 0).f('uGain', 1);
    this.ribbon.reset();
    for (let i = 0; i < N; i += 2) {
      const [x, y] = this.pin(form, i, N, cx, cy, R);
      const dx = x - cx, dy = y - cy, L = Math.hypot(dx, dy) || 1;
      const s = this.px * 3;
      this.ribbon.line([x, y, this.px * 0.6, 0.8, x + dx / L * s, y + dy / L * s, this.px * 0.6, 0.8], this.px, 0);
    }
    this.ribbon.draw();
  }
}

export const loom: ArtworkDef = {
  id: 'loom',
  name: 'Loom',
  collection: 'Line',
  blurb: 'String art the music weaves: threads between pins sweep through cardioids and roses, and every pin lights as its band plays.',
  palettes,
  roles: ['Background', 'Low threads', 'Mid threads', 'High threads', 'Pins'],
  tint: 1,
  controls: [
    { id: 'form', label: 'Frame', hint: 'How the pins are set and threaded', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Circle', 'Star', 'Square', 'Twin'][Math.round(v)] ?? '' },
    { id: 'threads', label: 'Threads', hint: 'How many pins and threads', min: 90, max: 360, step: 1, default: 200, format: (v) => String(Math.round(v)) },
    { id: 'drift', label: 'Drift', hint: 'How quickly the figure turns into its next shape', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'weight', label: 'Weight', hint: 'Thread thickness', min: 0, max: 1, step: 0.01, default: 0.4 },
    { id: 'trail', label: 'Trail', hint: 'How long past figures linger', min: 0, max: 1, step: 0.01, default: 0.4 },
    { id: 'size', label: 'Size', hint: 'How large the frame is', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.1, vignette: 0.22, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Loom(ctx),
  variants: [
    { name: 'Cardioid', params: { form: 0, threads: 200, drift: 0.45 }, palette: 'linen' },
    { name: 'Star stitch', params: { form: 1, threads: 160, drift: 0.5 }, palette: 'indigo' },
    { name: 'Square', params: { form: 2, threads: 240, drift: 0.4 }, palette: 'jade' },
    { name: 'Twin rings', params: { form: 3, threads: 220, drift: 0.5 }, palette: 'ember' },
    { name: 'Fine silk', params: { form: 0, threads: 360, drift: 0.3, weight: 0.15 }, palette: 'silver' },
    { name: 'Bold star', params: { form: 1, threads: 100, drift: 0.65, weight: 0.8 }, palette: 'ember' },
  ],
};
