// Embers — sparks thrown up from a line of coals, laid out like a keyboard:
// bass on the left, treble on the right. Each band throws sparks in proportion
// to how loud it plays, so the fire shows the spectrum; every beat is an
// updraft that lifts the whole column; the sparks curl in a smoky flow and
// leave glowing trails as they cool.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { Instances, QUAD_VERT_HEAD } from './lib/gfx';
import { PRELUDE, type Program } from '../gl/core';
import { Rng, noise1 } from '../lib/rng';
import { SPEC_N } from '../audio/features';

const MAX = 5000;

const VERT = QUAD_VERT_HEAD + `
out vec2 vL; out float vHeat;
void main() {
  vec2 c = cornerOf(gl_VertexID);
  // aA: x, y, vx, vy ; aB: size, heat
  vec2 v = aA.zw;
  float sp = length(v);
  vec2 dir = sp > 1e-5 ? v / sp : vec2(0.0, 1.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float s = aB.x;
  // stretched along the motion: a short streak, not a dot
  float len = s + sp * 0.6;
  vec2 pos = aA.xy + dir * c.x * len + nrm * c.y * s;
  vL = c; vHeat = aB.y;
  gl_Position = toClip(pos);
}`;

const FRAG = PRELUDE.replace('in vec2 vUv;', 'in vec2 vL;\nin float vHeat;') + `
uniform vec3 uHot, uCool;
void main() {
  float d = length(vL);
  float a = exp(-d * d * 3.5) * smoothstep(1.0, 0.7, d);
  // hot sparks are pale and bright; cooling ones redden and dim
  vec3 col = mix(uCool, uHot, vHeat) * vHeat * (0.35 + 1.1 * vHeat);
  fragColor = vec4(col * a, 1.0);
}`;

const palettes: Palette[] = [
  // background, hot, cool
  { id: 'fire', name: 'Fire', colors: ['#080504', '#ffe2a8', '#ff4a1c'], dark: true },
  { id: 'blue', name: 'Blue flame', colors: ['#03050a', '#d9f2ff', '#3b6dff'], dark: true },
  { id: 'gold', name: 'Gold leaf', colors: ['#070605', '#fff1c7', '#c98a2b'], dark: true },
  { id: 'sakura', name: 'Sakura', colors: ['#09060a', '#fff0f4', '#e86a92'], dark: true },
];

class Embers extends FlowArt {
  private inst: Instances;
  private pSpark: Program;
  private rng = new Rng();
  private x = new Float32Array(MAX); private y = new Float32Array(MAX);
  private vx = new Float32Array(MAX); private vy = new Float32Array(MAX);
  private heat = new Float32Array(MAX); private size = new Float32Array(MAX); private ph = new Float32Array(MAX);
  private n = 0;
  private carry = new Float32Array(SPEC_N);
  private lift = 0;
  private kickPrev = 0;
  constructor(ctx: ArtContext) {
    super(ctx, 'embers', palettes[0], 64);
    this.inst = new Instances(ctx.gl, MAX, 2);
    this.pSpark = ctx.program('embers.spark', FRAG, VERT);
  }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    // trails rise with the heat and drift in the smoke
    return { zoom: 1.0, rot: 0, dx: 0, dy: 0.01, flow: 0.03 + 0.05 * a.energyFast, flowScale: 4,
      keep: 0.0003 + 0.006 * (f.params.trail ?? 0.5), soften: 0.3 };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const dt = Math.min(f.dt, 0.05);
    const lively = 0.4 + f.shared.lively * 1.2;
    const A = this.aspect;
    // a beat is an updraft that lifts the whole column
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) this.lift = Math.max(this.lift, 0.5 + 0.5 * a.kick);
    this.lift *= Math.exp(-dt / 0.35);
    // each band throws sparks from its place along the coals, as many as it is loud
    const rate = (f.params.amount ?? 0.5) * 2.2 * lively;
    const margin = A * 0.08;
    for (let k = 0; k < SPEC_N; k++) {
      const v = a.spectrum[k];
      this.carry[k] += dt * rate * 7 * v * v * v;
      while (this.carry[k] >= 1) {
        this.carry[k] -= 1;
        if (this.n >= MAX) break;
        const i = this.n++;
        this.x[i] = margin + (A - 2 * margin) * ((k + this.rng.next()) / SPEC_N);
        this.y[i] = 0.06 + this.rng.next() * 0.02;
        this.vx[i] = this.rng.range(-0.06, 0.06);
        this.vy[i] = (0.05 + 0.2 * v) * (0.5 + this.rng.next());
        this.heat[i] = 0.8 + 0.2 * this.rng.next();
        const big = this.rng.chance(0.08);
        this.size[i] = (big ? 0.004 + 0.003 * this.rng.next() : 0.0012 + 0.0018 * this.rng.next()) * (0.8 + 0.6 * v);
        this.ph[i] = this.rng.next() * 40;
      }
    }
    // move: buoyancy, a swirling flow, drag, cooling
    const t = this.t;
    const swirl = 0.6 + 0.9 * a.energyFast;
    for (let i = 0; i < this.n; i++) {
      const px = this.x[i], py = this.y[i];
      const ang = (noise1(px * 3.1 + t * 0.2, 11) + noise1(py * 3.7 - t * 0.17 + this.ph[i] * 0.05, 12)) * 6.283;
      // tumbling: each spark wanders on its own as it rises
      const wob = Math.sin(t * 3 + this.ph[i]) * 0.25;
      this.vx[i] += (Math.cos(ang) * swirl * 0.5 + wob - this.vx[i] * 1.4) * dt;
      this.vy[i] += (Math.sin(ang) * swirl * 0.25 + (0.03 + this.heat[i] * 0.08) + this.lift * 0.7 - this.vy[i] * 1.0) * dt;
      this.x[i] = px + this.vx[i] * dt;
      this.y[i] = py + this.vy[i] * dt;
      this.heat[i] -= dt * (0.22 + 0.1 * (1 - a.energySlow));
      if (this.heat[i] <= 0 || this.y[i] > 1.05 || this.x[i] < -0.05 || this.x[i] > A + 0.05) {
        // swap-remove
        const j = --this.n;
        this.x[i] = this.x[j]; this.y[i] = this.y[j]; this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j];
        this.heat[i] = this.heat[j]; this.size[i] = this.size[j]; this.ph[i] = this.ph[j];
        i--;
      }
    }
    const d = this.inst.data;
    for (let i = 0; i < this.n; i++) {
      const o = i * 8;
      d[o] = this.x[i]; d[o + 1] = this.y[i]; d[o + 2] = this.vx[i] * dt; d[o + 3] = this.vy[i] * dt;
      d[o + 4] = this.size[i]; d[o + 5] = Math.max(0, this.heat[i]) * (0.75 + 0.25 * Math.sin(t * 23 + this.ph[i] * 7));
    }
    const hot = this.col(1), cool = this.col(2);
    // the bed of coals: two embers per band, glowing and flickering with its level
    let o2 = this.n;
    for (let k = 0; k < SPEC_N; k++) {
      const v = a.spectrum[k];
      for (let j = 0; j < 2; j++) {
        if (o2 >= MAX) break;
        const seed = k * 2 + j;
        const o = o2 * 8;
        const jx = Math.sin(seed * 12.9898) * 0.5 + 0.5;
        d[o] = margin + (A - 2 * margin) * ((k + 0.25 + 0.5 * j + 0.2 * (jx - 0.5)) / SPEC_N);
        d[o + 1] = 0.04 + 0.022 * (Math.sin(seed * 78.233) * 0.5 + 0.5);
        d[o + 2] = 0; d[o + 3] = 0;
        d[o + 4] = (A - 2 * margin) / SPEC_N * (0.9 + 0.8 * jx);
        const flick = 0.8 + 0.2 * Math.sin(t * (5 + 3 * jx) + seed);
        d[o + 5] = Math.min(0.62, (0.02 + 0.62 * v * v * v) * flick);
        o2++;
      }
    }
    this.pSpark.use().f('uAspect', A).f('uHot', hot[0], hot[1], hot[2]).f('uCool', cool[0], cool[1], cool[2]);
    this.inst.draw(o2);
  }
  dispose() { super.dispose(); this.inst.dispose(); }
}

export const embers: ArtworkDef = {
  id: 'embers',
  name: 'Embers',
  collection: 'Cosmos',
  blurb: 'Sparks from a line of coals laid out like a keyboard, bass to treble. Each band throws sparks as loud as it plays; beats are updrafts.',
  palettes,
  roles: ['Background', 'Hot', 'Cooling'],
  tint: 1,
  controls: [
    { id: 'amount', label: 'Sparks', hint: 'How many sparks the music throws', min: 0, max: 1, step: 0.01, default: 0.72 },
    { id: 'trail', label: 'Trail', hint: 'How long sparks leave a glow behind', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.05, bloom: 0.12, vignette: 0.22, lift: [0.004, 0.002, 0.001], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Embers(ctx),
  variants: [{ name: 'Fire', palette: 'fire' }, { name: 'Blue flame', palette: 'blue', params: { amount: 0.8, trail: 0.3 } }, { name: 'Gold leaf', palette: 'gold', params: { amount: 0.3, trail: 0.9 } }, { name: 'Sakura', palette: 'sakura', params: { amount: 0.6 } }],
};
