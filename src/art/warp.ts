// Warp — a starfield streaming toward you. Loudness is speed; each beat is a
// surge forward. The field is mapped like the Tunnel: stars below the centre
// belong to the bass, stars above to the treble, and each star shines as
// brightly as its band is playing. A calm version of the jump to light speed.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp as W } from './lib/flow';
import { Instances, QUAD_VERT_HEAD } from './lib/gfx';
import { PRELUDE, type Program } from '../gl/core';
import { env, SPEC_N } from '../audio/features';

const MAX = 3000;

const VERT = QUAD_VERT_HEAD + `
out vec2 vL; out vec3 vC;
void main() {
  vec2 c = cornerOf(gl_VertexID);
  // aA: head xy, tail xy ; aB: size, brightness, band (0..1)
  vec2 h = aA.xy, t = aA.zw;
  vec2 d = h - t;
  float len = length(d);
  vec2 dir = len > 1e-6 ? d / len : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float s = aB.x;
  vec2 mid = (h + t) * 0.5;
  vec2 pos = mid + dir * c.x * (len * 0.5 + s) + nrm * c.y * s;
  vL = vec2(c.x * (len * 0.5 + s) / s, c.y);
  vC = vec3(aB.y, aB.z, len / s);
  gl_Position = toClip(pos);
}`;

const FRAG = PRELUDE.replace('in vec2 vUv;', 'in vec2 vL;\nin vec3 vC;') + `
uniform vec3 uLow, uHigh;
void main() {
  // a capsule: round ends, soft across
  float halfLen = max(vC.z * 0.5, 0.0);
  float x = max(abs(vL.x) - halfLen, 0.0);
  float d = length(vec2(x, vL.y));
  float a = exp(-d * d * 3.0) * smoothstep(1.0, 0.6, d);
  // long streaks spread their light thinner
  a /= 1.0 + halfLen * 0.25;
  vec3 col = mix(uLow, uHigh, vC.y) * vC.x;
  fragColor = vec4(col * a, 1.0);
}`;

const palettes: Palette[] = [
  // background, low (bass), high (treble), centre glow
  { id: 'deep', name: 'Deep space', colors: ['#020308', '#ffb27a', '#bcd7ff', '#2a2050'], dark: true },
  { id: 'mono', name: 'Starlight', colors: ['#030304', '#f6efe2', '#ffffff', '#20202a'], dark: true },
  { id: 'nebula', name: 'Nebula', colors: ['#06030a', '#ff6fa8', '#7fe0ff', '#3a1450'], dark: true },
  { id: 'gold', name: 'Gold', colors: ['#050403', '#ffcf7a', '#fff4dc', '#3a2a10'], dark: true },
];

class Warp extends FlowArt {
  private inst: Instances;
  private pStar: Program;
  private x = new Float32Array(MAX); private y = new Float32Array(MAX); private z = new Float32Array(MAX);
  private band = new Float32Array(MAX);
  private speed = 0.1;
  private kickPrev = 0;
  private sm = new Float32Array(SPEC_N);
  constructor(ctx: ArtContext) {
    super(ctx, 'warp', palettes[0], 64);
    this.inst = new Instances(ctx.gl, MAX, 2);
    this.pStar = ctx.program('warp.star', FRAG, VERT);
    for (let i = 0; i < MAX; i++) this.spawn(i, Math.random());
  }
  private spawn(i: number, z = 1) {
    // avoid the exact centre so nothing sits still in the middle
    const ang = Math.random() * Math.PI * 2;
    const r = 0.04 + Math.sqrt(Math.random()) * 1.6;
    this.x[i] = Math.cos(ang) * r; this.y[i] = Math.sin(ang) * r; this.z[i] = 0.05 + z * 0.95;
    // which band this star belongs to: by angle, bass below, treble above (mirrored)
    const up = (Math.sin(ang) + 1) * 0.5;
    this.band[i] = up;
  }
  protected warp(f: Frame): W {
    // a faint trail streams outward, like light smeared by speed
    return { zoom: 1 + this.speed * 0.9, rot: 0.01, dx: 0, dy: 0, flow: 0, flowScale: 1, keep: 0.0005 + 0.01 * (f.params.trail ?? 0.4), soften: 0.15 };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    // loudness is speed; a beat surges forward
    const want = (0.04 + 0.5 * a.energyFast * a.energyFast * lively) * (0.4 + (f.params.speed ?? 0.5) * 1.2) + (kickHit ? 0.25 * lively : 0);
    this.speed = kickHit ? Math.max(this.speed, want) : env(this.speed, want, f.realDt, 0.15, 0.6);
    const dt = Math.min(f.dt, 0.05) * f.motion;
    const A = this.aspect, cx = A / 2, cy = 0.5;
    const fov = 0.42;
    const d = this.inst.data;
    for (let i = 0; i < MAX; i++) {
      const z0 = this.z[i];
      let z1 = z0 - this.speed * dt;
      if (z1 < 0.03) { this.spawn(i); z1 = this.z[i]; }
      this.z[i] = z1;
      const hx = cx + this.x[i] / z1 * fov, hy = cy + this.y[i] / z1 * fov;
      // the tail: where the star was a moment ago (longer at speed)
      const zt = Math.min(1.2, z1 + this.speed * 0.05 + 0.002);
      const tx = cx + this.x[i] / zt * fov, ty = cy + this.y[i] / zt * fov;
      const b = this.band[i];
      const k = Math.min(SPEC_N - 1, Math.floor(Math.pow(b, 1.2) * (SPEC_N - 1)));
      const v = this.sm[k];
      const near = Math.min(1, (1 - z1) * 1.4);
      const o = i * 8;
      d[o] = hx; d[o + 1] = hy; d[o + 2] = tx; d[o + 3] = ty;
      d[o + 4] = this.px * (0.7 + 2.2 * near * near);
      d[o + 5] = (0.08 + 1.4 * v * v) * near * (z1 > 0.95 ? (1 - z1) * 20 : 1);
      d[o + 6] = b;
    }
    const lo = this.col(1), hi = this.col(2);
    this.pStar.use().f('uAspect', A).f('uLow', lo[0], lo[1], lo[2]).f('uHigh', hi[0], hi[1], hi[2]);
    this.inst.draw(MAX);
  }
  protected bg(): [number, number, number] { return this.col(0); }
  dispose() { super.dispose(); this.inst.dispose(); }
}

export const warp: ArtworkDef = {
  id: 'warp',
  name: 'Warp',
  collection: 'Cosmos',
  blurb: 'A starfield streaming toward you. Loudness is speed, each beat a surge; stars below shine with the bass, above with the treble.',
  palettes,
  roles: ['Background', 'Low', 'High', 'Glow'],
  tint: 1,
  controls: [
    { id: 'speed', label: 'Speed', hint: 'How fast you travel', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How much light smears behind the stars', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  finish: { grain: 0.04, bloom: 0.1, vignette: 0.24, lift: [0.002, 0.002, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Warp(ctx),
};
