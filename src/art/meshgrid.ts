// Mesh — a wireframe sheet floating in the dark, after VIZZ's mesh grids. The
// sheet is a grid of lines; the music raises it from the centre outward, bass
// at the heart and treble at the rim, like a membrane struck from below.
// Each beat sends a ring wave racing across it. The camera circles slowly.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const N = 44;

const palettes: Palette[] = [
  // background, low lines, high lines
  { id: 'violet', name: 'Violet', colors: ['#06040c', '#ff7ad8', '#7a8cff'], dark: true },
  { id: 'teal', name: 'Teal', colors: ['#030809', '#5ff0d0', '#2f6fff'], dark: true },
  { id: 'amber', name: 'Amber', colors: ['#080604', '#ffb35a', '#ff5a3c'], dark: true },
  { id: 'paper', name: 'Blueprint', colors: ['#0b1626', '#d9ecff', '#6fa8ff'], dark: true },
];

class Mesh extends FlowArt {
  private sm = new Float32Array(SPEC_N);
  private waves: number[] = [];
  private kickPrev = 0;
  private yaw = 0;
  private pts: number[] = [];
  private hgt = new Float32Array(N * N);
  constructor(ctx: ArtContext) { super(ctx, 'mesh', palettes[0], 32768); }
  protected warp(f: Frame): Warp { return { zoom: 1, rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1, keep: 0.0003 + 0.03 * (f.params.trail ?? 0.3), soften: 0.2 }; }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit && this.waves.length < 5) this.waves.push(0);
    this.waves = this.waves.map((w) => w + f.dt * 0.9).filter((w) => w < 1.6);
    this.yaw += f.dt * (0.04 + 0.12 * (f.params.orbit ?? 0.5)) * f.motion;
    const pitch = 0.5 + 0.35 * (f.params.pitch ?? 0.5) + 0.05 * Math.sin(this.t * 0.07);
    const amp = 0.35 * lively * (0.5 + (f.params.height ?? 0.5));
    // heights: radial spectrum + travelling beat rings + a gentle swell
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / (N - 1) * 2 - 1, z = j / (N - 1) * 2 - 1;
      const r = Math.min(1, Math.hypot(x, z));
      const fk = r * (SPEC_N - 1.001), k = Math.floor(fk), t = fk - k;
      const v = this.sm[k] * (1 - t) + this.sm[Math.min(SPEC_N - 1, k + 1)] * t;
      let h = v * v * (1 - r * 0.5) * amp;
      for (const w of this.waves) h += 0.08 * lively * Math.exp(-Math.pow((r - w) * 9, 2)) * (1 - w / 1.6);
      h += 0.015 * Math.sin(x * 3 + this.t * 0.7) * Math.cos(z * 3 - this.t * 0.5);
      this.hgt[j * N + i] = h * (1 - Math.pow(r, 6));
    }
    const A = this.aspect, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const D = 2.8;
    const proj = (x: number, y: number, z: number): [number, number, number] => {
      const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
      // looking down at the sheet: far rows rise up the screen
      const y2 = y * cp + z1 * sp, z2 = -y * sp + z1 * cp;
      const s = 1 / (D + z2);
      return [A / 2 + x1 * s * 0.85, 0.42 + y2 * s * 0.85, z2];
    };
    const lo = this.col(1), hi = this.col(2);
    const line = (get: (t: number) => [number, number, number], n: number, c: number[]) => {
      const pts = this.pts;
      pts.length = 0;
      for (let t = 0; t < n; t++) {
        const [x, y, z] = get(t);
        const [sx, syy, sz] = proj(x, y, z);
        const h = y;
        pts.push(sx, syy, this.px * (0.8 + 2 * Math.max(0, h)), Math.max(0.1, 0.55 - sz * 0.3) + Math.max(0, h) * 2.5);
      }
      this.line(pts, c, c, 0.26, 1.4, 0);
    };
    for (let j = 0; j < N; j += 1) {
      const z = j / (N - 1) * 2 - 1;
      const cmix = Math.abs(z);
      line((i) => [i / (N - 1) * 2 - 1, this.hgt[j * N + i], z], N, lo.map((v, k) => v + (hi[k] - v) * cmix));
    }
    if ((f.params.cross ?? 1) > 0.5) for (let i = 0; i < N; i += 1) {
      const x = i / (N - 1) * 2 - 1;
      const cmix = Math.abs(x);
      line((j) => [x, this.hgt[j * N + i], j / (N - 1) * 2 - 1], N, lo.map((v, k) => v + (hi[k] - v) * cmix));
    }
  }
}

export const mesh: ArtworkDef = {
  id: 'mesh',
  name: 'Mesh',
  collection: 'Signal',
  blurb: 'A wireframe sheet floating in the dark. The music raises it from the centre, bass at the heart and treble at the rim; beats race across it as rings.',
  palettes,
  roles: ['Background', 'Centre lines', 'Rim lines'],
  tint: 1,
  controls: [
    { id: 'height', label: 'Height', hint: 'How far the music lifts the sheet', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'cross', label: 'Weave', hint: 'Lines in one direction, or a full grid', min: 0, max: 1, step: 1, default: 1, format: (v) => (v > 0.5 ? 'Grid' : 'Lines') },
    { id: 'trail', label: 'Trail', hint: 'How much its light lingers', min: 0, max: 1, step: 0.01, default: 0.3 },
    { id: 'orbit', label: 'Orbit', hint: 'How fast the camera circles the sheet', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
    { id: 'pitch', label: 'Angle', hint: 'How steeply you look down on it', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
  ],
  finish: { grain: 0.045, bloom: 0.1, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Mesh(ctx),
  variants: [
    { name: 'Grid', params: { cross: 1 }, palette: 'violet' },
    { name: 'Lines', params: { cross: 0, height: 0.7 }, palette: 'teal' },
    { name: 'Blueprint', params: { cross: 1, pitch: 0.9, orbit: 0.2 }, palette: 'paper' },
    { name: 'Low sweep', params: { cross: 0, pitch: 0.1, orbit: 0.8, trail: 0.6 }, palette: 'amber' },
  ],
};
