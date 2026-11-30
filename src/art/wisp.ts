// Wisp — glowing lines flying freely through dark space, and a camera that
// follows behind them. Each wisp is a ribbon of light: its head steers through
// a slow 3D flow, loudness drives it faster, every beat makes it swoop, and its
// band of the music sets how brightly and how wide it glows. Several wisps
// fly together, weaving around each other.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';
import { noise1 } from '../lib/rng';

const TAIL = 200;

const palettes: Palette[] = [
  // background, wisp colours…
  { id: 'night', name: 'Night', colors: ['#05060b', '#ffb36b', '#8fd3ff', '#ff7aa2', '#c9f27a', '#b79bff'], dark: true },
  { id: 'gold', name: 'Gold', colors: ['#070604', '#ffd27a', '#ffb050', '#fff1cf', '#e98b4a', '#ffe7a8'], dark: true },
  { id: 'ice', name: 'Ice', colors: ['#03070c', '#cfefff', '#7fc6ff', '#a8b8ff', '#e8fbff', '#6fe3d6'], dark: true },
  { id: 'koi', name: 'Koi', colors: ['#080507', '#ff6a3d', '#ffe2c8', '#ff9b6a', '#ffffff', '#ff4d5e'], dark: true },
];

interface W { p: number[]; v: number[]; tail: number[][]; band: number; seed: number; swoop: number }

class Wisp extends FlowArt {
  private ws: W[] = [];
  private cam = [0, 0, -3];
  private camT = [0, 0, 0];
  private kickPrev = 0;
  private sm = new Float32Array(SPEC_N);
  private pts: number[] = [];
  constructor(ctx: ArtContext) { super(ctx, 'wisp', palettes[0], 32768); }
  private ensure(n: number) {
    while (this.ws.length < n) {
      const i = this.ws.length;
      const p = [Math.sin(i * 2.1) * 0.6, Math.cos(i * 1.3) * 0.4, i * 0.3];
      this.ws.push({ p, v: [0, 0, 0.6], tail: [], band: [0.08, 0.5, 0.82, 0.3, 0.65][i % 5], seed: i * 13.7 + 1, swoop: 0 });
    }
    this.ws.length = n;
  }
  protected warp(f: Frame): Warp {
    // light lingers a moment and drifts back toward the vanishing point, as the camera rushes on
    return { zoom: 0.985, rot: 0, dx: 0, dy: 0, flow: 0.006, flowScale: 2, keep: 0.002 + 0.03 * (f.params.trail ?? 0.5), soften: 0.2 };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const dt = Math.min(f.dt, 0.05) * f.motion;
    this.ensure(Math.round(f.params.count ?? 3));
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.2);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    const speed = (0.5 + 1.8 * a.energyFast * lively) * (0.5 + (f.params.speed ?? 0.5));
    const t = this.t;
    // the wisps steer through a slow 3D flow around a centre that wanders ahead of them
    let cx = 0, cy = 0, cz = 0;
    for (const w of this.ws) {
      const k = Math.min(SPEC_N - 1, Math.floor(w.band * SPEC_N));
      const v = (this.sm[k] + this.sm[Math.min(SPEC_N - 1, k + 1)]) * 0.5;
      if (kickHit && Math.random() < 0.6) w.swoop = 1;
      w.swoop *= Math.exp(-dt / 0.6);
      const s = w.seed;
      // desired direction: forward, with curling turns from smooth noise
      // curling: a slow wander plus a faster sway, and a loop on each swoop
      const ax = (noise1(t * 0.35 + s, 1) - 0.5) * 3.2 + Math.sin(t * 1.3 + s) * 0.9 + Math.sin(t * 4 + s) * w.swoop * 3;
      const ay = (noise1(t * 0.3 + s, 2) - 0.5) * 2.8 + Math.cos(t * 1.1 + s * 1.7) * 0.8 + Math.cos(t * 4 + s) * w.swoop * 3;
      // keep the flock together: a soft pull toward the shared centre line
      const pull = 1.2;
      w.v[0] += (ax - w.p[0] * pull - w.v[0] * 0.9) * dt * 1.6;
      w.v[1] += (ay - w.p[1] * pull - w.v[1] * 0.9) * dt * 1.6;
      w.v[2] = speed * (0.6 + 0.3 * v);
      for (let i = 0; i < 3; i++) w.p[i] += w.v[i] * dt;
      w.tail.unshift([w.p[0], w.p[1], w.p[2], v]);
      if (w.tail.length > TAIL) w.tail.length = TAIL;
      cx += w.p[0]; cy += w.p[1]; cz += w.p[2];
    }
    const n = this.ws.length;
    cx /= n; cy /= n; cz /= n;
    // the camera follows behind the group, swaying gently
    const follow = f.params.follow ?? 0.5;
    this.camT = [cx + 0.15 * Math.sin(t * 0.13), cy + 0.1 * Math.sin(t * 0.17 + 1), cz - (2.0 + 1.6 * (1 - follow))];
    for (let i = 0; i < 3; i++) this.cam[i] += (this.camT[i] - this.cam[i]) * Math.min(1, dt * 2.2);
    const A = this.aspect, fov = 0.9;
    const roll = 0.15 * Math.sin(t * 0.11) * follow;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    this.ws.forEach((w, wi) => {
      const pts = this.pts;
      pts.length = 0;
      for (let i = 0; i < w.tail.length; i++) {
        const q = w.tail[i];
        const z = q[2] - this.cam[2];
        if (z < 0.3) continue;
        // fade out before the tail reaches the lens
        const near = Math.min(1, Math.max(0, (z - 0.3) / 0.7));
        let x = (q[0] - this.cam[0]) / z * fov, y = (q[1] - this.cam[1]) / z * fov;
        const xr = x * cr - y * sr; y = x * sr + y * cr; x = xr;
        const fade = 1 - i / w.tail.length;
        const width = Math.min(0.012, (0.0025 + 0.006 * q[3] * lively) / z);
        pts.push(A / 2 + x, 0.5 + y, Math.max(this.px * 0.8, width * fade), fade * fade * near * (0.5 + 0.8 * q[3]));
      }
      if (pts.length < 8) return;
      const c = this.col(1 + (wi % 5));
      this.line(pts, c, c, 0.8, 5 + 6 * (f.params.glow ?? 0.5), 0);
    });
  }
}

export const wisp: ArtworkDef = {
  id: 'wisp',
  name: 'Wisp',
  collection: 'Signal',
  blurb: 'Lines of light flying freely, and a camera following behind. Loudness drives them faster, beats make them swoop, each glows with its band.',
  palettes,
  roles: ['Background', 'Wisp 1', 'Wisp 2', 'Wisp 3', 'Wisp 4', 'Wisp 5'],
  tint: 1,
  controls: [
    { id: 'count', label: 'Wisps', hint: 'How many lines fly together', min: 1, max: 5, step: 1, default: 3, format: (v) => String(Math.round(v)) },
    { id: 'speed', label: 'Speed', hint: 'How fast they fly', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'glow', label: 'Glow', hint: 'How wide their light spreads', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long their light lingers behind', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'follow', label: 'Follow', hint: 'How closely the camera follows: far and steady, or close and swaying', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
  ],
  finish: { grain: 0.045, bloom: 0.12, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Wisp(ctx),
  variants: [
    { name: 'Trio', params: { count: 3 }, palette: 'night' },
    { name: 'Solo', params: { count: 1, glow: 0.8, trail: 0.7 }, palette: 'gold' },
    { name: 'Flock', params: { count: 5, speed: 0.7, glow: 0.35 }, palette: 'ice' },
    { name: 'Close', params: { count: 2, follow: 1, trail: 0.3 }, palette: 'koi' },
  ],
};
