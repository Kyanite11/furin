// Light Fall — a waterfall of light. Threads pour down from above, curve where
// they meet the floor and fan out toward you. Each thread belongs to a band of
// the music (bass in the middle of the fall, treble at its edges): it glows as
// brightly as its band plays, and pulses of light run down it on every hit.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const THREADS = 96;
const PTS = 60;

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
    return { zoom: 1, rot: 0, dx: 0, dy: -0.02, flow: 0, flowScale: 1, keep: 0.002 + 0.02 * (f.params.trail ?? 0.4), soften: 0.15 };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.2);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    const snapHit = a.snap > 0.35 && a.snap > this.snapPrev + 0.1;
    this.kickPrev = a.kick; this.snapPrev = a.snap;
    // pulses of light run down the threads of the band that was hit
    if (kickHit) for (let i = 0; i < 6; i++) this.pulses.push({ k: Math.floor(Math.random() * 10), t: 0, s: 0.7 + 0.3 * a.kick });
    if (snapHit) for (let i = 0; i < 4; i++) this.pulses.push({ k: 40 + Math.floor(Math.random() * 24), t: 0, s: 0.6 + 0.4 * a.snap });
    const flowSpeed = (0.25 + 0.9 * a.energyFast * lively) * (0.4 + (f.params.speed ?? 0.5) * 1.2);
    for (const p of this.pulses) p.t += f.dt * flowSpeed * 0.9;
    this.pulses = this.pulses.filter((p) => p.t < 1.2);
    this.flowT += f.dt * flowSpeed;
    const A = this.aspect, cx = A / 2;
    const top = 1.05, floorY = 0.0;
    const spread = 0.2 + 0.25 * (f.params.width ?? 0.5);
    const c1 = this.col(1), c2 = this.col(2), c3 = this.col(3);
    for (let n = 0; n < THREADS; n++) {
      const u = (n + 0.5) / THREADS;                       // 0..1 across the fall
      const m = Math.abs(u - 0.5) * 2;                      // 0 centre (bass) .. 1 edge (treble)
      const k = Math.min(SPEC_N - 1, Math.floor(Math.pow(m, 1.1) * (SPEC_N - 1)));
      const v = this.sm[k];
      const side = u - 0.5;
      // the fall: a narrow column at the top that bends at the floor and fans out toward the viewer
      const xTop = cx + side * spread * A * 0.5;
      const xEnd = cx + side * A * 1.7;
      const pts = this.pts;
      pts.length = 0;
      let pulse = 0;
      for (const p of this.pulses) if (Math.abs(p.k - k) < 2) pulse = Math.max(pulse, p.s);
      for (let i = 0; i < PTS; i++) {
        const t = i / (PTS - 1);
        // one smooth curve: a narrow column above that splays out toward the bottom edge
        const y = top - (top - floorY + 0.06) * t;
        const out = Math.pow(t, 2.6 - 1.2 * Math.abs(side));
        const xx = xTop + (xEnd - xTop) * out;
        // a slight sway of the whole curtain
        const sway = Math.sin(this.flowT * 0.3 + u * 6.0) * 0.004 * (1 - out);
        // the pulse: a bright bead travelling along the thread
        let bright = 0.05 + 1.4 * v * v;
        for (const p of this.pulses) if (Math.abs(p.k - k) < 2) bright += p.s * Math.exp(-Math.pow((t - p.t) * 14, 2)) * 2;
        pts.push(xx + sway, y, this.px * (0.8 + 1.4 * out), Math.min(1.6, bright) * (0.35 + 0.65 * out));
      }
      const c = c1.map((x, i) => x + (c2[i] - x) * m);
      const cc = pulse > 0 ? c.map((x, i) => x + (c3[i] - x) * pulse * 0.3) : c;
      this.line(pts, cc, cc, 0.16, 2, 0);
    }
  }
}

export const lightfall: ArtworkDef = {
  id: 'lightfall',
  name: 'Light Fall',
  collection: 'Cosmos',
  blurb: 'A waterfall of light. Threads pour down and fan out toward you; each glows with its band, and hits send pulses running down them.',
  palettes,
  roles: ['Background', 'Centre (bass)', 'Edges (treble)', 'Pulses'],
  tint: 1,
  controls: [
    { id: 'speed', label: 'Flow', hint: 'How fast the light pours', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'width', label: 'Width', hint: 'How wide the fall is at the top', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How much the light lingers', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  finish: { grain: 0.045, bloom: 0.12, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new LightFall(ctx),
  variants: [
    { name: 'Night falls', palette: 'neon' },
    { name: 'Gold', palette: 'gold', params: { width: 0.2 } },
    { name: 'Glacier', palette: 'glacier', params: { width: 0.8, trail: 0.7 } },
    { name: 'Jade', palette: 'jade', params: { speed: 0.8 } },
  ],
};
