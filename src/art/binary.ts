// Binary — two luminous stars in mutual orbit, each radiating smooth harmonic
// gravity waves from its half of the spectrum (the larger sings bass, the
// smaller treble). Smooth spatial filtering and continuous corona emission
// eliminate choppy pulses while beats send bright interfering wave fronts.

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
  // silky hot core, soft atmospheric corona and delicate 4-point diffraction spikes
  float core = smoothstep(0.18, 0.0, d);
  float glow = exp(-d * 5.2) * 0.38 + exp(-d * 2.2) * 0.10;
  float spikes = (exp(-abs(vL.x) * 52.0) + exp(-abs(vL.y) * 52.0)) * exp(-d * 3.2) * 0.22;
  vec3 col = mix(vC, vec3(1.0), core * 0.88) * (core * 1.45 + glow + spikes);
  fragColor = vec4(col * smoothstep(1.0, 0.78, d), 1.0);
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
  private smoothSpec = new Float32Array(SPEC_N);
  private kickPrev = 0; private snapPrev = 0;
  private hitA = 0; private hitB = 0;
  private pts: number[] = [];
  constructor(ctx: ArtContext) {
    super(ctx, 'binary', palettes[0], 24576);
    this.inst = new Instances(ctx.gl, 2, 2);
    this.pStar = ctx.program('binary.star', STAR_F, STAR_V);
  }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    // rings glide outward smoothly from the shared center of mass with gentle orbital swirl
    return {
      zoom: 1.24 + 0.36 * a.energySlow * (0.4 + f.shared.lively * 1.1),
      rot: 0.04,
      swirl: 0.08,
      dx: 0, dy: 0,
      flow: 0.005, flowScale: 2.2,
      keep: 0.05 + 0.34 * (f.params.trail ?? 0.55),
      soften: 0.14,
      glow: 0.24,
    };
  }
  private ring(cx: number, cy: number, r0: number, lo: number, hi: number, depth: number, hw: number, alpha: number, c: number[], phase: number) {
    const M = 180;
    const pts = this.pts;
    pts.length = 0;
    for (let i = 0; i <= M; i++) {
      const u = i / M;
      const th = u * Math.PI * 2;
      // mirrored smoothly around the ring so the seam at 0/2π is C1 continuous
      const m = 0.5 - 0.5 * Math.cos(th);
      const fk = lo + m * (hi - lo - 1.001);
      const k0 = Math.floor(fk), t = fk - k0;
      const st = t * t * (3 - 2 * t);
      const v = this.smoothSpec[k0] * (1 - st) + this.smoothSpec[k0 + 1] * st;
      const harmonic = 1 + 0.04 * Math.sin(th * 3 + phase);
      const r = (r0 + v * depth) * harmonic;
      pts.push(cx + Math.cos(th - Math.PI / 2) * r, cy + Math.sin(th - Math.PI / 2) * r, hw, alpha);
    }
    this.line(pts, c, c, 0.72, 4.5, 0);
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.045, 0.22);
    // 5-tap Gaussian spatial smoothing across spectrum bins so wave contours are silky-smooth, never jagged
    for (let k = 0; k < SPEC_N; k++) {
      const g = (j: number) => this.sm[Math.max(0, Math.min(SPEC_N - 1, j))];
      this.smoothSpec[k] = g(k - 2) * 0.10 + g(k - 1) * 0.22 + g(k) * 0.36 + g(k + 1) * 0.22 + g(k + 2) * 0.10;
    }

    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    const snapHit = a.snap > 0.35 && a.snap > this.snapPrev + 0.1;
    this.kickPrev = a.kick; this.snapPrev = a.snap;
    this.hitA = kickHit ? 1 : this.hitA * Math.exp(-f.realDt / 0.18);
    this.hitB = snapHit ? 1 : this.hitB * Math.exp(-f.realDt / 0.14);

    // Smooth elliptical mutual orbit around barycenter
    const sep = (0.14 + 0.055 * (1 - a.energySlow)) * (0.55 + 0.85 * (f.params.orbit ?? 0.5));
    this.ang += f.dt * (0.32 + 0.95 * a.energySlow * lively) * (0.5 + (f.params.speed ?? 0.5));
    const cx = this.aspect / 2, cy = 0.5;
    const ax = cx + Math.cos(this.ang) * sep * 0.42;
    const ay = cy + Math.sin(this.ang) * sep * 0.42 * 0.82;
    const bx = cx - Math.cos(this.ang) * sep;
    const by = cy - Math.sin(this.ang) * sep * 0.82;
    const c1 = this.col(1), c2 = this.col(2);
    const half = SPEC_N / 2;

    // 1. Delicate luminous gravitational filament arcing softly between the orbiting pair
    const bridgePts = this.pts;
    bridgePts.length = 0;
    const BSEG = 32;
    const midBend = (0.025 + 0.03 * a.energySlow) * Math.sin(this.t * 1.2);
    const nx = -(by - ay), ny = bx - ax;
    for (let i = 0; i <= BSEG; i++) {
      const u = i / BSEG;
      const arch = Math.sin(u * Math.PI);
      const px = ax + (bx - ax) * u + nx * midBend * arch;
      const py = ay + (by - ay) * u + ny * midBend * arch;
      bridgePts.push(px, py, this.px * (0.6 + 1.1 * arch), arch * (0.14 + 0.22 * a.energyFast));
    }
    this.line(bridgePts, c1, c2, 0.5, 4.5, 1.0);

    // 2. Continuous, buttery-smooth harmonic wave emission every frame (eliminates 80ms pop-in stutter)
    const dtScale = Math.min(1.5, Math.max(0.25, f.dt * 60));
    const baseGainA = (0.16 + 0.34 * this.hitA + 0.14 * a.bands[1]) * dtScale;
    const baseGainB = (0.15 + 0.32 * this.hitB + 0.14 * a.bands[4]) * dtScale;
    this.ring(ax, ay, 0.058 + 0.014 * this.hitA, 0, half, 0.075 * lively, this.px * (0.95 + 1.1 * this.hitA), baseGainA, c1, this.ang);
    this.ring(bx, by, 0.042 + 0.012 * this.hitB, half, SPEC_N, 0.062 * lively, this.px * (0.85 + 0.95 * this.hitB), baseGainB, c2, -this.ang * 1.4);

    // Extra crisp harmonic shockwave ring on clear beat transients
    if (kickHit) this.ring(ax, ay, 0.078, 0, half, 0.09 * lively, this.px * 1.8, 0.55, c1, this.ang + 1);
    if (snapHit) this.ring(bx, by, 0.058, half, SPEC_N, 0.075 * lively, this.px * 1.5, 0.5, c2, -this.ang + 2);

    // 3. The twin stars on top
    const d = this.inst.data;
    d.set([
      ax, ay, 0.036 + 0.012 * a.bands[1] + 0.008 * this.hitA, 0, c1[0], c1[1], c1[2], 0,
      bx, by, 0.025 + 0.009 * a.bands[4] + 0.006 * this.hitB, 0, c2[0], c2[1], c2[2], 0,
    ]);
    this.pStar.use().f('uAspect', this.aspect);
    this.inst.draw(2);
  }
  dispose() { super.dispose(); this.inst.dispose(); }
}

export const binary: ArtworkDef = {
  id: 'binary',
  name: 'Binary',
  collection: 'Cosmos',
  blurb: 'Two stars in smooth mutual orbit radiating interfering gravitational waves: the larger sings bass, the smaller treble.',
  palettes,
  roles: ['Background', 'Bass star', 'Treble star'],
  tint: 1,
  controls: [
    { id: 'speed', label: 'Orbit speed', hint: 'How fast the stars circle each other', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'orbit', label: 'Separation', hint: 'How far apart the stars orbit', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How far the waves travel before fading', min: 0, max: 1, step: 0.01, default: 0.55 },
  ],
  finish: { grain: 0.045, bloom: 0.12, vignette: 0.24, lift: [0.002, 0.002, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Binary(ctx),
  variants: [
    { name: 'Twin Suns', params: { speed: 0.5, orbit: 0.5, trail: 0.55 }, palette: 'twin' },
    { name: 'Close Spiral', params: { speed: 0.82, orbit: 0.16, trail: 0.65 }, palette: 'rose' },
    { name: 'Wide Orbit', params: { speed: 0.32, orbit: 0.95, trail: 0.8 }, palette: 'jade' },
    { name: 'Silver Pair', params: { speed: 0.55, orbit: 0.42, trail: 0.35 }, palette: 'mono' },
  ],
};
