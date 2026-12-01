// Light Fall — luminous threads pouring through space: a single waterfall,
// twin cascades, an arching fountain or a swaying silk curtain. Each thread
// belongs to a band of the spectrum and sends bright pulses along its path on hits.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const PTS = 56;

const palettes: Palette[] = [
  // background, centre colour, edge colour, pulse
  { id: 'neon', name: 'Night falls', colors: ['#04040a', '#ff4fd8', '#3fd0ff', '#ffffff'], dark: true },
  { id: 'gold', name: 'Gold', colors: ['#070503', '#ffb347', '#ff6a3d', '#fff1cf'], dark: true },
  { id: 'glacier', name: 'Glacier', colors: ['#03070b', '#8fd8ff', '#2f6fff', '#eefaff'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#030806', '#5ff0b8', '#2f9a8a', '#f0fff6'], dark: true },
];

class LightFall extends FlowArt {
  private sm = new Float32Array(SPEC_N);
  private pulses: { k: number; t: number; s: number }[] = [];
  private kickPrev = 0; private snapPrev = 0;
  private pts: number[] = [];
  private flowT = 0;
  constructor(ctx: ArtContext) { super(ctx, 'lightfall', palettes[0], 32768); }
  protected warp(f: Frame): Warp {
    const form = Math.round(f.params.form ?? 0);
    return {
      zoom: form === 2 ? 1.015 : 1,
      rot: 0, dx: 0,
      dy: form === 2 ? 0.008 : -0.02,
      flow: form === 3 ? 0.02 : 0, flowScale: 2.5,
      keep: 0.002 + 0.025 * (f.params.trail ?? 0.4),
      soften: 0.14,
      glow: 0.2,
    };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.2);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    const snapHit = a.snap > 0.35 && a.snap > this.snapPrev + 0.1;
    this.kickPrev = a.kick; this.snapPrev = a.snap;
    if (kickHit) for (let i = 0; i < 6; i++) this.pulses.push({ k: Math.floor(Math.random() * 12), t: 0, s: 0.7 + 0.3 * a.kick });
    if (snapHit) for (let i = 0; i < 4; i++) this.pulses.push({ k: 38 + Math.floor(Math.random() * 26), t: 0, s: 0.6 + 0.4 * a.snap });
    const flowSpeed = (0.25 + 0.9 * a.energyFast * lively) * (0.4 + (f.params.speed ?? 0.5) * 1.2);
    for (const p of this.pulses) p.t += f.dt * flowSpeed * 0.9;
    this.pulses = this.pulses.filter((p) => p.t < 1.2);
    this.flowT += f.dt * flowSpeed;

    const A = this.aspect, cx = A / 2;
    const form = Math.round(f.params.form ?? 0);
    const threads = Math.round(28 + 76 * (f.params.density ?? 0.7));
    const spread = 0.2 + 0.28 * (f.params.width ?? 0.5);
    const c1 = this.col(1), c2 = this.col(2), c3 = this.col(3);
    const gainScale = Math.sqrt(80 / threads);

    for (let n = 0; n < threads; n++) {
      const u = (n + 0.5) / threads;
      const m = form === 3 ? u : Math.abs(u - 0.5) * 2;
      const k = Math.min(SPEC_N - 1, Math.floor(Math.pow(m, 1.1) * (SPEC_N - 1)));
      const v = this.sm[k];
      const side = u - 0.5;
      const pts = this.pts;
      pts.length = 0;
      let pulse = 0;
      for (const p of this.pulses) if (Math.abs(p.k - k) < 2) pulse = Math.max(pulse, p.s);

      for (let i = 0; i < PTS; i++) {
        const t = i / (PTS - 1);
        let xx = 0, yy = 0, wFac = 1, aFac = 1;

        if (form === 0) {
          // Single waterfall pouring from above and fanning across the floor
          const xTop = cx + side * spread * A * 0.5;
          const xEnd = cx + side * A * 1.7;
          yy = 1.05 - 1.11 * t;
          const out = Math.pow(t, 2.6 - 1.2 * Math.abs(side));
          xx = xTop + (xEnd - xTop) * out + Math.sin(this.flowT * 0.3 + u * 6.0) * 0.005 * (1 - out);
          wFac = 0.8 + 1.4 * out;
          aFac = 0.35 + 0.65 * out;
        } else if (form === 1) {
          // Twin cascades pouring from left and right arches, meeting in the valley
          const right = n >= threads / 2;
          const localU = right ? (n - threads / 2 + 0.5) / (threads / 2) : (n + 0.5) / (threads / 2);
          const localSide = localU - 0.5;
          const anchorX = cx + (right ? 0.28 : -0.28) * A;
          const xTop = anchorX + localSide * spread * A * 0.32;
          const xEnd = anchorX + localSide * A * 0.95 + (right ? -0.1 : 0.1) * A;
          yy = 1.04 - 1.1 * t;
          const out = Math.pow(t, 2.3);
          xx = xTop + (xEnd - xTop) * out + Math.sin(this.flowT * 0.4 + localU * 5.0) * 0.006 * (1 - out);
          wFac = 0.85 + 1.25 * out;
          aFac = 0.35 + 0.65 * out;
        } else if (form === 2) {
          // Luminous fountain rising from the floor and arching gracefully outward
          const jetX = cx + side * spread * A * 0.16;
          const landX = cx + side * A * 1.18;
          const peak = 0.56 + 0.38 * (1 - m * 0.45) + 0.14 * v * lively;
          xx = jetX + (landX - jetX) * Math.pow(t, 1.15);
          yy = -0.02 + 4 * peak * t * (1 - t);
          wFac = 0.75 + 1.2 * Math.sin(t * Math.PI);
          aFac = 0.25 + 0.75 * Math.sin(t * Math.PI);
        } else {
          // Draped silk curtain hanging across the full width, rippling in waves
          const baseX = A * (0.04 + 0.92 * u);
          const wave = Math.sin(t * 5.0 - this.flowT * 1.1 + u * 9.0) * (0.015 + 0.03 * v * lively) * t;
          xx = baseX + wave;
          yy = 1.04 - 1.08 * t;
          wFac = 0.85 + 0.7 * t;
          aFac = 0.2 + 0.8 * Math.sin(t * Math.PI * 0.92);
        }

        let bright = 0.05 + 1.4 * v * v;
        for (const p of this.pulses) if (Math.abs(p.k - k) < 2) bright += p.s * Math.exp(-Math.pow((t - p.t) * 14, 2)) * 2;
        pts.push(xx, yy, this.px * wFac * gainScale, Math.min(1.6, bright) * aFac);
      }

      const c = c1.map((x, i) => x + (c2[i] - x) * m);
      const cc = pulse > 0 ? c.map((x, i) => x + (c3[i] - x) * pulse * 0.3) : c;
      this.line(pts, cc, cc, 0.16 * gainScale, 2, 0);
    }
  }
}

export const lightfall: ArtworkDef = {
  id: 'lightfall',
  name: 'Light Fall',
  collection: 'Cosmos',
  blurb: 'Luminous threads pouring as a waterfall, twin cascades, fountain or draped curtain. Each thread glows with its band and carries beat pulses.',
  palettes,
  roles: ['Background', 'Center (bass)', 'Edges (treble)', 'Pulses'],
  tint: 1,
  controls: [
    { id: 'form', label: 'Form', hint: 'How the threads flow through the frame', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Waterfall', 'Twin falls', 'Fountain', 'Curtain'][Math.round(v)] ?? '' },
    { id: 'density', label: 'Threads', hint: 'How many streams of light', min: 0, max: 1, step: 0.01, default: 0.7 },
    { id: 'speed', label: 'Flow', hint: 'How fast the light pours', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'width', label: 'Width', hint: 'Spread of the source', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How much the light lingers', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  finish: { grain: 0.045, bloom: 0.12, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new LightFall(ctx),
  variants: [
    { name: 'Waterfall', params: { form: 0, density: 0.75, width: 0.5, trail: 0.4 }, palette: 'neon' },
    { name: 'Twin Cascades', params: { form: 1, density: 0.7, width: 0.45, speed: 0.6 }, palette: 'glacier' },
    { name: 'Gold Fountain', params: { form: 2, density: 0.6, width: 0.35, trail: 0.65 }, palette: 'gold' },
    { name: 'Jade Curtain', params: { form: 3, density: 0.85, speed: 0.45, trail: 0.55 }, palette: 'jade' },
    { name: 'Sparse Veil', params: { form: 0, density: 0.2, width: 0.2, trail: 0.75 }, palette: 'gold' },
    { name: 'Light Rain', params: { form: 3, density: 1, width: 1, speed: 0.85, trail: 0.15 }, palette: 'glacier' },
    { name: 'Slow Fountain', params: { form: 2, density: 0.9, width: 0.8, speed: 0.2, trail: 0.85 }, palette: 'jade' },
    { name: 'Neon Twins', params: { form: 1, density: 0.35, width: 0.15, speed: 0.35, trail: 0.9 }, palette: 'neon' },
  ],
};
