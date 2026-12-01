// Orbits — a moving deco poster. Two flat colour fields split on a diagonal,
// a large vermilion disc, thin orbit rings. Small planets ride the rings at
// speeds set by their bands (bass slow and heavy, treble quick and light),
// and two curve-stitched fans of straight lines, one cream and one ink, reshape
// their sweeping envelope with the spectrum: every stitch is a band.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { RIBBON_FRAG_HEAD, RIBBON_VERT, Ribbon, blendAlpha, blendOff } from './lib/gfx';
import { env, SPEC_N } from '../audio/features';

const FIELDS = PRELUDE + `
uniform float uAspect, uTime, uDiscR, uSplit;
uniform vec3 uA, uB, uDisc, uLight;
uniform vec4 uOrb[3];   // ring radius, planet angle, planet size, band level
uniform vec4 uBeat[4];  // expanding beat rings: radius, alpha
float ring(vec2 p, vec2 c, float r, float w) { return smoothstep(w + 0.0012, w - 0.0012, abs(length(p - c) - r)); }
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 c = vec2(uAspect * 0.5, 0.5);
  // two flat fields split on a diagonal that leans a little with the music
  vec2 n = normalize(vec2(1.0, uSplit));
  float side = dot(p - c, n);
  vec3 col = mix(uA, uB, smoothstep(-0.001, 0.001, side));
  // printed paper: faint mottling
  col *= 0.97 + 0.05 * fbm(p * 6.0, 3);
  // the disc, and two outline circles offset above and below it
  float dd = length(p - c);
  col = mix(col, uDisc * (0.96 + 0.06 * fbm(p * 9.0 + 3.0, 3)), smoothstep(uDiscR + 0.0015, uDiscR - 0.0015, dd));
  col = mix(col, uLight, ring(p, c + vec2(0.0, 0.13), uDiscR * 1.1, 0.0011) * 0.9);
  col = mix(col, uLight, ring(p, c - vec2(0.0, 0.15), uDiscR * 0.95, 0.0011) * 0.7);
  // orbit rings with their planets
  // rings sent out by the beat
  for (int i = 0; i < 4; i++) {
    vec4 b = uBeat[i];
    if (b.y <= 0.0) continue;
    col = mix(col, uLight, ring(p, c, b.x, 0.0012) * b.y);
  }
  for (int i = 0; i < 3; i++) {
    vec4 o = uOrb[i];
    // each orbit is a band group: its line thickens as the group plays
    col = mix(col, uLight, ring(p, c, o.x, 0.0007 + 0.0035 * o.w) * (0.55 + 0.45 * o.w));
    vec2 pp = c + vec2(cos(o.y), sin(o.y)) * o.x;
    float d = length(p - pp);
    col = mix(col, uLight, smoothstep(o.z + 0.0015, o.z - 0.0015, d));
    col = mix(col, uA, smoothstep(o.z * 0.45 + 0.0012, o.z * 0.45 - 0.0012, d) * (i == 0 ? 1.0 : 0.0));
  }
  fragColor = vec4(col, 1.0);
}`;

const LINE = RIBBON_FRAG_HEAD + `
uniform float uPx;
uniform vec3 uCol;
void main() {
  fragColor = vec4(uCol, ribbonCoverage(uPx) * vData.z);
}`;

const palettes: Palette[] = [
  // field A, field B, disc, light line, ink line
  { id: 'deco', name: 'Deco', colors: ['#2e4a63', '#e2c89c', '#e4482d', '#f6ecda', '#1e2a36'] },
  { id: 'dusk', name: 'Dusk', colors: ['#3a3647', '#f1d58c', '#f39a1f', '#f3e9d6', '#262331'], dark: true },
  { id: 'mars', name: 'Mars', colors: ['#1d1e21', '#c4552f', '#e8d6a8', '#f2e6cc', '#141416'], dark: true },
  { id: 'swiss', name: 'Swiss', colors: ['#c93a1a', '#efe6d4', '#1c1b1a', '#fbf4e6', '#1c1b1a'] },
];

class Orbits implements ArtworkInstance {
  private pF: Program; private pL: Program;
  private ribbon: Ribbon;
  private pal = palettes[0];
  private sm = new Float32Array(SPEC_N);
  private ang = [0.3, 2.1, 4.0];
  private orb = new Float32Array(12);
  private fanA = 0; private fanB = 0;
  private beats = new Float32Array(16);
  private kickPrev = 0;
  private h = 1; private split = -0.45;
  private pts: number[] = [];
  constructor(private ctx: ArtContext) {
    this.pF = ctx.program('orbits.fields', FIELDS);
    this.pL = ctx.program('orbits.line', LINE, RIBBON_VERT);
    this.ribbon = new Ribbon(ctx.gl, 8192);
  }
  resize(_w: number, h: number) { this.h = h; }
  setPalette(p: Palette) { this.pal = p; }
  private band(lo: number, hi: number) {
    let s = 0;
    for (let k = lo; k < hi; k++) s += this.sm[k];
    return s / (hi - lo);
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.04, 0.2);
    const A = f.aspect, cx = A / 2, cy = 0.5;
    // the disc breathes with the bass: the clearest element in the poster carries the beat
    const bass = this.band(0, 10);
    const R = 0.2 * (0.92 + 0.22 * bass * lively);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) for (let i = 0; i < 4; i++) if (this.beats[i * 4 + 1] <= 0) { this.beats.set([R, 0.9], i * 4); break; }
    for (let i = 0; i < 4; i++) {
      if (this.beats[i * 4 + 1] <= 0) continue;
      this.beats[i * 4] += f.dt * 0.25;
      this.beats[i * 4 + 1] -= f.dt * 0.55;
    }
    // planets: bass on the inner ring, slow and heavy; treble on the outer, quick and light
    const groups = [[0, 14], [14, 36], [36, 64]];
    const radii = [0.29, 0.35, 0.41];
    const sizes = [0.022, 0.013, 0.008];
    for (let i = 0; i < 3; i++) {
      const v = this.band(groups[i][0], groups[i][1]);
      this.ang[i] += f.dt * (0.04 + (0.6 + i * 0.5) * v * v * lively) * (i % 2 ? -1 : 1) * f.motion;
      this.orb.set([radii[i], this.ang[i], sizes[i] * (0.7 + 0.9 * v), Math.min(1, v * 1.3)], i * 4);
    }
    this.split = env(this.split, -0.45 + 0.25 * (a.centroid - 0.5), f.realDt, 3, 3);
    const c = this.pal.colors.map(lin);
    this.pF.use().f('uAspect', A).f('uTime', f.time).f('uDiscR', R).f('uSplit', this.split)
      .v3('uA', c[0]).v3('uB', c[1]).v3('uDisc', c[2]).v3('uLight', c[3]).v4('uOrb', this.orb).v4('uBeat', this.beats);
    blit(gl, out);

    // curve stitching: a line from each point on one circle to a point further
    // round another; the envelope of the lines is a curve. Each stitch is a band
    // and reaches as far as that band plays.
    out.bind();
    blendAlpha(gl);
    const px = 1 / Math.max(1, this.h);
    this.fanA += f.dt * 0.03 * f.motion;
    this.fanB -= f.dt * 0.025 * f.motion;
    const fan = (cA: number[], rA: number, rB: number, a0: number, sweep: number, twist: number, col: number[], lift: number) => {
      const pts = this.pts;
      const N = SPEC_N;
      for (let k = 0; k < N; k++) {
        const u = k / (N - 1);
        const v = this.sm[k];
        const t1 = a0 + u * sweep;
        const t2 = t1 + twist;
        const x1 = cA[0] + Math.cos(t1) * rA, y1 = cA[1] + Math.sin(t1) * rA;
        const x2 = cA[0] + Math.cos(t2) * rB, y2 = cA[1] + Math.sin(t2) * rB;
        // the stitch reaches as far as its band plays
        const reach = 0.12 + 0.88 * Math.min(1, v * 1.7 * lively);
        pts.length = 0;
        pts.push(x1, y1, px * 0.9, 0.95, x1 + (x2 - x1) * reach, y1 + (y2 - y1) * reach, px * 0.9, 0.95);
        this.ribbon.reset();
        this.ribbon.line(pts, px, 0);
        this.pL.use().f('uAspect', A).f('uPx', px).f('uCol', col[0], col[1], col[2]);
        this.ribbon.draw();
      }
    };
    fan([cx, cy], R * 0.98, 0.5, Math.PI * 0.95 + this.fanA, Math.PI * 0.9, 1.9 + 0.3 * a.energySlow, c[3], 0);
    fan([cx, cy], R * 0.98, 0.46, -Math.PI * 0.1 + this.fanB, Math.PI * 0.8, -1.7 - 0.3 * a.energySlow, c[4], 0.1);
    blendOff(gl);
  }
  dispose() { this.ribbon.dispose(); }
}

export const orbits: ArtworkDef = {
  id: 'orbits',
  name: 'Orbits',
  collection: 'Poster',
  blurb: 'A moving deco poster. The disc breathes with the bass; each orbit thickens and its planet runs as its band plays; every stitch in the fans reaches as far as its band. Beats send rings out.',
  palettes,
  roles: ['Field', 'Second field', 'Disc', 'Light line', 'Ink line'],
  tint: 2,
  controls: [],
  finish: { grain: 0.07, bloom: 0, vignette: 0.12, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Orbits(ctx),
  variants: [
    { name: 'Deco Print', palette: 'deco' },
    { name: 'Dusk Gold', palette: 'dusk' },
    { name: 'Mars Nocturne', palette: 'mars' },
    { name: 'Swiss Poster', palette: 'swiss' },
  ],
};
