// Binary — two stars in orbit around each other, each sending its music out
// as rings of light. The larger star sings the bass, the smaller one the
// treble: each emits a ring whose outline is its half of the spectrum, and the
// rings stream outward through the feedback, crossing and interfering like
// gravitational waves. Beats send a brighter ring; loudness tightens the orbit.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { Instances, QUAD_VERT_HEAD } from './lib/gfx';
import { PRELUDE, type Program } from '../gl/core';
import { env, SPEC_N } from '../audio/features';

const STAR_V = QUAD_VERT_HEAD + `
out vec2 vL; out vec3 vC;
void main() {
  vec2 c = cornerOf(gl_VertexID);
  vL = c; vC = aB.xyz;
  gl_Position = toClip(aA.xy + c * aA.z);
}`;
const STAR_F = PRELUDE.replace('in vec2 vUv;', 'in vec2 vL;\nin vec3 vC;') + `
void main() {
  float d = length(vL);
  // a hot core, a soft corona and four faint diffraction spikes
  float core = smoothstep(0.16, 0.0, d);
  float glow = exp(-d * 6.0) * 0.3;
  float spikes = (exp(-abs(vL.x) * 60.0) + exp(-abs(vL.y) * 60.0)) * exp(-d * 3.0) * 0.25;
  vec3 col = mix(vC, vec3(1.0), core) * (core * 1.5 + glow + spikes);
  fragColor = vec4(col * smoothstep(1.0, 0.8, d), 1.0);
}`;

const palettes: Palette[] = [
  // background, big star, small star
  { id: 'twin', name: 'Twin suns', colors: ['#05040a', '#ffb56b', '#8fc8ff'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#08040a', '#ff7aa8', '#ffe2b0'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#030807', '#5ff0b8', '#f0ffe0'], dark: true },
  { id: 'mono', name: 'Silver', colors: ['#050505', '#f1ece2', '#9fb0c8'], dark: true },
];

class Binary extends FlowArt {
  private inst: Instances;
  private pStar: Program;
  private ang = 0;
  private sm = new Float32Array(SPEC_N);
  private kickPrev = 0; private snapPrev = 0;
  private hitA = 0; private hitB = 0;
  private pts: number[] = [];
  private gapA = 0; private gapB = 0.04;
  constructor(ctx: ArtContext) {
    super(ctx, 'binary', palettes[0], 16384);
    this.inst = new Instances(ctx.gl, 2, 2);
    this.pStar = ctx.program('binary.star', STAR_F, STAR_V);
  }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    // the rings stream outward from the barycentre
    return { zoom: 1.25 + 0.45 * a.energyFast * (0.4 + f.shared.lively * 1.2), rot: 0.03, dx: 0, dy: 0, flow: 0.006, flowScale: 2.5,
      keep: 0.03 + 0.3 * (f.params.trail ?? 0.5), soften: 0.03 };
  }
  private ring(cx: number, cy: number, r0: number, lo: number, hi: number, depth: number, hw: number, alpha: number, c: number[]) {
    const M = 160;
    const pts = this.pts;
    pts.length = 0;
    for (let i = 0; i <= M; i++) {
      const u = i / M;
      const th = u * Math.PI * 2;
      // mirrored around the ring: its band range runs bottom to top on both sides
      const m = u <= 0.5 ? u * 2 : (1 - u) * 2;
      const fk = lo + m * (hi - lo - 1.001);
      const k0 = Math.floor(fk), t = fk - k0;
      const v = this.sm[k0] * (1 - t) + this.sm[k0 + 1] * t;
      const r = r0 + v * depth;
      pts.push(cx + Math.cos(th - Math.PI / 2) * r, cy + Math.sin(th - Math.PI / 2) * r, hw, alpha);
    }
    this.line(pts, c, c, 0.8, 4, 0);
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    const snapHit = a.snap > 0.35 && a.snap > this.snapPrev + 0.1;
    this.kickPrev = a.kick; this.snapPrev = a.snap;
    this.hitA = kickHit ? 1 : this.hitA * Math.exp(-f.realDt / 0.08);
    this.hitB = snapHit ? 1 : this.hitB * Math.exp(-f.realDt / 0.06);
    // the orbit: faster and tighter when loud (like a pair spiralling in)
    const sep = (0.16 + 0.06 * (1 - a.energySlow)) * (0.6 + 0.8 * (f.params.orbit ?? 0.5));
    this.ang += f.dt * (0.35 + 1.1 * a.energySlow * lively) * (0.5 + (f.params.speed ?? 0.5));
    const cx = this.aspect / 2, cy = 0.5;
    // the heavier star sits closer to the barycentre
    const ax = cx + Math.cos(this.ang) * sep * 0.38, ay = cy + Math.sin(this.ang) * sep * 0.38 * 0.8;
    const bx = cx - Math.cos(this.ang) * sep, by = cy - Math.sin(this.ang) * sep * 0.8;
    const c1 = this.col(1), c2 = this.col(2);
    const half = SPEC_N / 2;
    // a wave front every ~80 ms (and on every hit), so separate rings travel outward
    this.gapA += f.dt; this.gapB += f.dt;
    const emitA = kickHit || this.gapA > 0.08, emitB = snapHit || this.gapB > 0.08;
    if (emitA) this.gapA = 0;
    if (emitB) this.gapB = 0;
    if (emitA) this.ring(ax, ay, 0.07, 0, half, 0.07 * lively, this.px * (1 + 1.4 * this.hitA), 0.55 + 0.45 * this.hitA, c1);
    if (emitB) this.ring(bx, by, 0.05, half, SPEC_N, 0.06 * lively, this.px * (0.9 + 1.2 * this.hitB), 0.5 + 0.5 * this.hitB, c2);
    // the stars themselves, on top
    const d = this.inst.data;
    d.set([ax, ay, 0.035 + 0.01 * a.bands[1], 0, c1[0], c1[1], c1[2], 0, bx, by, 0.024 + 0.008 * a.bands[4], 0, c2[0], c2[1], c2[2], 0]);
    this.pStar.use().f('uAspect', this.aspect);
    this.inst.draw(2);
  }
  dispose() { super.dispose(); this.inst.dispose(); }
}

export const binary: ArtworkDef = {
  id: 'binary',
  name: 'Binary',
  collection: 'Cosmos',
  blurb: 'Two stars in orbit, each sending its music out as rings: the larger sings the bass, the smaller the treble. The waves cross as they stream away.',
  palettes,
  roles: ['Background', 'Bass star', 'Treble star'],
  tint: 1,
  controls: [
    { id: 'speed', label: 'Orbit speed', hint: 'How fast the stars circle each other', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'orbit', label: 'Separation', hint: 'How far apart the stars orbit', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How far the waves travel before fading', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.12, vignette: 0.24, lift: [0.002, 0.002, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Binary(ctx),
  variants: [{ name: 'Twin suns', palette: 'twin' }, { name: 'Close pair', palette: 'rose', params: { orbit: 0.1, speed: 0.8 } }, { name: 'Wide orbit', palette: 'jade', params: { orbit: 1, speed: 0.3, trail: 0.8 } }, { name: 'Silver', palette: 'mono', params: { trail: 0.3 } }],
};
