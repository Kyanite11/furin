// Terrain — a wireframe landscape made of the music, flown over at dusk. Each
// new row of the land is the spectrum as it sounds now (bass in the middle,
// treble out to the sides); the rows travel toward you, so the hills you fly
// over are the last few seconds of the song. Lines run both ways, like a
// surveyor's mesh, and fade into the haze.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { PRELUDE, blit, type Program } from '../gl/core';
import { env, SPEC_N } from '../audio/features';

const ROWS = 48;
const COLS = 72;

const SKY = PRELUDE + `
uniform float uAspect, uHz, uTime;
uniform vec3 uTop, uLow, uSun;
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float t = clamp((vUv.y - uHz) / (1.0 - uHz), 0.0, 1.0);
  vec3 c = mix(uLow, uTop, pow(t, 0.6));
  // a low sun behind the haze
  vec2 sc = vec2(uAspect * 0.5, uHz + 0.1);
  float d = length(p - sc);
  c += uSun * (smoothstep(0.075, 0.072, d) * 0.5 + exp(-d * 6.0) * 0.12) * step(uHz, vUv.y);
  vec2 sp = p * 200.0;
  c += step(0.998, hash12(floor(sp))) * (1.0 - smoothstep(0.05, 0.35, length(fract(sp) - 0.5))) * 0.3 * t;
  fragColor = vec4(c * step(uHz - 0.002, vUv.y) + uLow * 0.25 * step(vUv.y, uHz - 0.002), 1.0);
}`;

const palettes: Palette[] = [
  // sky top, sky low, sun, near lines, far lines
  { id: 'synth', name: 'Dusk', colors: ['#120c24', '#5a2a5e', '#ffc38a', '#ff7ab8', '#7a6ad8'], dark: true },
  { id: 'survey', name: 'Survey', colors: ['#0a0c10', '#1e2a36', '#f4e2b8', '#f4e2b8', '#5f7a96'], dark: true },
  { id: 'mint', name: 'Mint', colors: ['#05100e', '#0f2e2a', '#e8fff4', '#5ff0c0', '#2a7a8a'], dark: true },
  { id: 'ember', name: 'Ember', colors: ['#0c0606', '#3a1410', '#ffd28a', '#ff7a45', '#8a2a3a'], dark: true },
];

class Terrain extends FlowArt {
  private hist: Float32Array[] = [];
  private head = 0;
  private acc = 0;
  private cur = new Float32Array(SPEC_N);
  private pSky: Program;
  private pts: number[] = [];
  private sway = 0;
  constructor(ctx: ArtContext) {
    super(ctx, 'terrain', palettes[0], 32768);
    this.pSky = ctx.program('terrain.sky', SKY);
    for (let i = 0; i < ROWS; i++) this.hist.push(new Float32Array(SPEC_N));
  }
  protected warp(): Warp { return { zoom: 1, rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1, keep: 0 }; }
  private lift(spec: Float32Array, u: number) {
    // bass in the middle, treble to both sides, smooth between bars
    const m = Math.abs(u - 0.5) * 2;
    const fk = Math.pow(m, 1.2) * (SPEC_N - 1.001);
    const k = Math.floor(fk), t = fk - k;
    const v = spec[k] * (1 - t) + spec[Math.min(SPEC_N - 1, k + 1)] * t;
    return Math.max(0, v - 0.1) * (1 - 0.35 * m);
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.cur[k] = env(this.cur[k], a.spectrum[k], f.realDt, 0.03, 0.12);
    const speed = (0.4 + 1.2 * a.energySlow * lively) * (0.4 + (f.params.speed ?? 0.5) * 1.2);
    const step = 0.09 / speed;
    this.acc += f.dt;
    while (this.acc >= step) { this.acc -= step; this.head = (this.head + 1) % ROWS; this.hist[this.head].set(this.cur); }
    const frac = this.acc / step;
    const A = this.aspect;
    // camera: height above the land, a slow sway and bank
    const camH = 0.25 + 0.9 * (f.params.height ?? 0.4);
    this.sway += f.dt * 0.08;
    const sway = (f.params.sway ?? 0.5) * 0.6 * Math.sin(this.sway);
    const bank = (f.params.sway ?? 0.5) * 0.08 * Math.cos(this.sway);
    const hz = 0.58 + 0.05 * camH;
    const amp = (0.6 + 1.0 * (f.params.hills ?? 0.5)) * lively;
    const sky = [this.col(0), this.col(1), this.col(2)];
    this.pSky.use().f('uAspect', A).f('uHz', hz).f('uTime', this.t)
      .f('uTop', sky[0][0], sky[0][1], sky[0][2]).f('uLow', sky[1][0], sky[1][1], sky[1][2]).f('uSun', sky[2][0], sky[2][1], sky[2][2]);
    blit(this.ctx.gl, this.fb.read);
    this.add();
    const near = this.col(3), far = this.col(4);
    // world: x across (-W..W), z depth (1 near .. ROWS far), y up
    const W = 3.2;
    const proj = (x: number, y: number, z: number): [number, number] => {
      const sx = (x - sway) / z, sy = (y - camH) / z;
      const rx = sx * Math.cos(bank) - sy * Math.sin(bank), ry = sx * Math.sin(bank) + sy * Math.cos(bank);
      return [A / 2 + rx * 0.9, hz + ry * 0.9];
    };
    const zOf = (j: number) => 0.6 + (j + 1 - frac) * 0.42;
    const rowSpec = (j: number) => this.hist[(this.head - j + ROWS * 2) % ROWS];
    const fadeOf = (z: number) => Math.max(0, 1 - z / (0.6 + ROWS * 0.42)) ** 1.2;
    // rows (across)
    for (let j = ROWS - 1; j >= 0; j--) {
      const z = zOf(j), spec = rowSpec(j);
      const pts = this.pts; pts.length = 0;
      for (let i = 0; i < COLS; i++) {
        const u = i / (COLS - 1);
        const [x, y] = proj((u - 0.5) * 2 * W, this.lift(spec, u) * amp, z);
        pts.push(x, y, this.px * 1.0, fadeOf(z));
      }
      const c = near.map((v, k) => v + (far[k] - v) * Math.min(1, z / (ROWS * 0.35)));
      this.line(pts, c, c, 0.75, 0, 0);
    }
    // columns (toward the horizon)
    if ((f.params.mesh ?? 1) > 0.5) for (let i = 0; i < COLS; i += 3) {
      const u = i / (COLS - 1);
      const pts = this.pts; pts.length = 0;
      for (let j = 0; j < ROWS; j++) {
        const z = zOf(j);
        const [x, y] = proj((u - 0.5) * 2 * W, this.lift(rowSpec(j), u) * amp, z);
        pts.push(x, y, this.px * 0.8, fadeOf(z) * 0.6);
      }
      this.line(pts, near, far, 0.5, 0, 1.5);
    }
  }
}

export const terrain: ArtworkDef = {
  id: 'terrain',
  name: 'Terrain',
  collection: 'Landscape',
  blurb: 'A wireframe landscape made of the music, flown over at dusk: each new row is the spectrum now, so the hills you cross are the last seconds of the song.',
  palettes,
  roles: ['Sky top', 'Sky low', 'Sun', 'Near lines', 'Far lines'],
  tint: 3,
  controls: [
    { id: 'speed', label: 'Speed', hint: 'How fast you fly', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'hills', label: 'Hills', hint: 'How high the music raises the land', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'mesh', label: 'Mesh', hint: 'Lines toward the horizon too, or rows only', min: 0, max: 1, step: 1, default: 1, format: (v) => (v > 0.5 ? 'Mesh' : 'Rows') },
    { id: 'height', label: 'Height', hint: 'How high the camera flies', min: 0, max: 1, step: 0.01, default: 0.4, group: 'camera' },
    { id: 'sway', label: 'Sway', hint: 'How much the camera drifts and banks', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
  ],
  finish: { grain: 0.05, bloom: 0.08, vignette: 0.22, lift: [0.004, 0.003, 0.006], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Terrain(ctx),
  variants: [
    { name: 'Dusk flight', params: { mesh: 1, height: 0.4 }, palette: 'synth' },
    { name: 'Survey', params: { mesh: 0, height: 0.6, sway: 0.2 }, palette: 'survey' },
    { name: 'Low and fast', params: { mesh: 1, height: 0.1, speed: 0.8, hills: 0.7 }, palette: 'ember' },
    { name: 'High above', params: { mesh: 1, height: 0.9, sway: 0.8 }, palette: 'mint' },
  ],
};
