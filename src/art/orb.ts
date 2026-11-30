// Orb — a wireframe globe in slow rotation. Each latitude ring is a band of
// the spectrum, bass at the south pole and treble at the north: a ring swells
// outward and ripples as its band plays. Each beat sends a wave climbing from
// pole to pole. The far side of the globe is dimmer, so it reads as 3D.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const RINGS = 26;
const SEG = 120;
const MER = 12;

const palettes: Palette[] = [
  // background, south (bass), north (treble)
  { id: 'ember', name: 'Ember', colors: ['#0a0708', '#ff8a5c', '#ffe7c2'], dark: true },
  { id: 'glacier', name: 'Glacier', colors: ['#04070b', '#58a6ff', '#e9f6ff'], dark: true },
  { id: 'orchid', name: 'Orchid', colors: ['#09060b', '#c77dff', '#ffd6f0'], dark: true },
  { id: 'gold', name: 'Gold', colors: ['#080705', '#c9a24a', '#fff4d1'], dark: true },
];

class Orb extends FlowArt {
  private lv = new Float32Array(RINGS);
  private yaw = 0;
  private waves: number[] = [];
  private kickPrev = 0;
  private pts: number[] = [];
  constructor(ctx: ArtContext) { super(ctx, 'orb', palettes[0]); }
  protected warp(f: Frame): Warp {
    return { zoom: 1.015, rot: 0.02, dx: 0, dy: 0, flow: 0.004, flowScale: 2, keep: 0.0002 + 0.006 * (f.params.trail ?? 0.4), soften: 0.2 };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1);
      const k = Math.min(SPEC_N - 2, Math.floor(u * (SPEC_N - 2)));
      const v = (a.spectrum[k] + a.spectrum[k + 1]) * 0.5;
      this.lv[i] = env(this.lv[i], v, f.realDt, 0.04, 0.2);
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit && this.waves.length < 4) this.waves.push(0);
    this.waves = this.waves.map((w) => w + f.dt * 1.3).filter((w) => w < 1.3);
    this.yaw += f.dt * (0.12 + 0.35 * a.energySlow * lively) * f.motion;
    const tilt = 0.38 + 0.08 * Math.sin(this.t * 0.07);
    const ct = Math.cos(tilt), stl = Math.sin(tilt);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const cx0 = this.aspect / 2, cy0 = 0.5;
    const R = 0.3 * (f.params.size ?? 1);
    const amt = 0.22 * lively;
    // radius of the globe at latitude index i (fractional) and longitude phi
    const radius = (fi: number, phi: number) => {
      const i0 = Math.max(0, Math.min(RINGS - 1, Math.floor(fi))), i1 = Math.min(RINGS - 1, i0 + 1), t = fi - i0;
      const v = this.lv[i0] * (1 - t) + this.lv[i1] * t;
      const u = fi / (RINGS - 1);
      let w = 0;
      for (const wv of this.waves) { const d = u - wv; w += Math.exp(-d * d * 120) * (1 - wv / 1.3); }
      const ripple = 0.55 + 0.45 * Math.sin(phi * (3 + Math.round(u * 5)) + this.t * (1.5 + 3 * u));
      return 1 + amt * v * v * ripple + 0.09 * w;
    };
    const project = (x: number, y: number, z: number): [number, number, number] => {
      // yaw about the vertical axis, then tilt toward the viewer
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      const y2 = y * ct - z1 * stl, z2 = y * stl + z1 * ct;
      const persp = 3.2 / (3.2 - z2);
      return [cx0 + x1 * R * persp, cy0 + y2 * R * persp, z2];
    };
    const lo = this.col(1), hi = this.col(2);
    const hw = this.px * 1.1;
    // latitude rings: one band each
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1);
      const lat = -Math.PI / 2 * 0.92 + u * Math.PI * 0.92;
      const pts = this.pts;
      pts.length = 0;
      for (let j = 0; j <= SEG; j++) {
        const phi = (j / SEG) * Math.PI * 2;
        const r = radius(i, phi);
        const x = Math.cos(lat) * Math.cos(phi) * r, y = Math.sin(lat) * r, z = Math.cos(lat) * Math.sin(phi) * r;
        const [sx, syy, sz] = project(x, y, z);
        // the far side is dimmer
        pts.push(sx, syy, hw, 0.2 + 0.8 * (0.5 + 0.5 * sz / 1.2));
      }
      const c = lo.map((x, k) => x + (hi[k] - x) * u);
      this.line(pts, c, c, 0.16 + 0.7 * this.lv[i] * this.lv[i], 2.5, 0);
    }
    // meridians: faint, for structure
    for (let m = 0; m < MER; m++) {
      const phi = (m / MER) * Math.PI * 2;
      const pts = this.pts;
      pts.length = 0;
      for (let j = 0; j <= 60; j++) {
        const fi = (j / 60) * (RINGS - 1);
        const u = fi / (RINGS - 1);
        const lat = -Math.PI / 2 * 0.92 + u * Math.PI * 0.92;
        const r = radius(fi, phi);
        const [sx, syy, sz] = project(Math.cos(lat) * Math.cos(phi) * r, Math.sin(lat) * r, Math.cos(lat) * Math.sin(phi) * r);
        pts.push(sx, syy, hw * 0.8, 0.12 + 0.35 * (0.5 + 0.5 * sz / 1.2));
      }
      this.line(pts, lo, hi, 0.25, 0, 1 / 0.9);
    }
  }
}

export const orb: ArtworkDef = {
  id: 'orb',
  name: 'Orb',
  collection: 'Signal',
  blurb: 'A turning wireframe globe. Each latitude ring is a band, bass at the south pole, treble at the north; beats climb from pole to pole.',
  palettes,
  roles: ['Background', 'South (bass)', 'North (treble)'],
  tint: 1,
  controls: [
    { id: 'size', label: 'Size', hint: 'Size of the globe', min: 0.6, max: 1.4, step: 0.01, default: 1 },
    { id: 'trail', label: 'Trail', hint: 'How long its light lingers', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  finish: { grain: 0.045, bloom: 0.1, vignette: 0.22, lift: [0.003, 0.003, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Orb(ctx),
  variants: [{ name: 'Ember', palette: 'ember' }, { name: 'Glacier', palette: 'glacier', params: { size: 1.2, trail: 0.7 } }, { name: 'Orchid', palette: 'orchid', params: { size: 0.8, trail: 0.2 } }, { name: 'Gold', palette: 'gold', params: { trail: 0.9 } }],
};
