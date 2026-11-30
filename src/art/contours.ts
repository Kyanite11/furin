// Contours — a topographic map drawn in fine lines. A chain of hills runs
// across it, bass on the left to treble on the right; each hill rises as its
// band plays, so the map grows rings of contour where the music is. Beats
// send a ripple across the terrain; the land beneath drifts slowly.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const HILLS = 14;

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uRip, uRipX, uSpacing;
uniform vec4 uHill[${HILLS}];     // x, y, height, width
uniform vec3 uPaper, uLow, uHigh, uMajor;
uniform float uDarkPaper;
float height(vec2 p) {
  // slow-moving underlying land
  float h = (fbm(p * 1.3 + vec2(uTime * 0.01, -uTime * 0.007), 4) - 0.5) * 0.5;
  for (int i = 0; i < ${HILLS} + uZero_; i++) {
    vec4 H = uHill[i];
    vec2 d = p - H.xy;
    h += H.z * exp(-dot(d, d) / (H.w * H.w));
  }
  // a beat ripples outward across the land
  if (uRip > 0.0) {
    float d = length(p - vec2(uRipX, 0.5));
    h += 0.06 * exp(-pow((d - uRip) * 7.0, 2.0)) * (1.0 - uRip / 1.6);
  }
  return h;
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float h = height(p);
  float s = h / uSpacing;
  float fw = fwidth(s);
  float line = 1.0 - smoothstep(fw * 0.6, fw * 1.6, min(fract(s), 1.0 - fract(s)));
  // every fifth line is an index contour, a little heavier
  float s5 = s / 5.0;
  float fw5 = fwidth(s5);
  float major = 1.0 - smoothstep(fw5 * 0.9, fw5 * 2.2, min(fract(s5), 1.0 - fract(s5)));
  vec3 ink = mix(uLow, uHigh, clamp(h * 1.4 + 0.3, 0.0, 1.0));
  // a faint hypsometric tint between the lines
  vec3 col = mix(uPaper, ink, 0.05 + 0.08 * clamp(h + 0.4, 0.0, 1.0));
  col = mix(col, ink, line * 0.75);
  col = mix(col, uMajor, major * 0.85);
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // paper, low ink, high ink, index line
  { id: 'night', name: 'Night survey', colors: ['#0b0c0e', '#4f7fa8', '#e6c48a', '#f2ede2'], dark: true },
  { id: 'paper', name: 'Field map', colors: ['#efe8da', '#8a6a4a', '#3d5a6c', '#2a2622'] },
  { id: 'ember', name: 'Ember', colors: ['#0d0807', '#a23b2a', '#ffcf8a', '#ffe9cc'], dark: true },
  { id: 'mint', name: 'Mint', colors: ['#06100e', '#2c7a6a', '#c9ffe9', '#e9fff8'], dark: true },
];

class Contours implements ArtworkInstance {
  private p: Program;
  private pal = palettes[0];
  private hills = new Float32Array(HILLS * 4);
  private lv = new Float32Array(HILLS);
  private rip = 0; private ripX = 0;
  private kickPrev = 0;
  constructor(private ctx: ArtContext) { this.p = ctx.program('contours', FRAG); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const A = f.aspect;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let i = 0; i < HILLS; i++) {
      const u = i / (HILLS - 1);
      const k = Math.min(SPEC_N - 3, Math.floor(u * (SPEC_N - 3)));
      const v = (a.spectrum[k] + a.spectrum[k + 1] + a.spectrum[k + 2]) / 3;
      this.lv[i] = env(this.lv[i], v, f.realDt, 0.08, 0.5);
      // a wandering chain of hills across the map
      const x = A * (0.08 + 0.84 * u);
      const y = 0.5 + 0.2 * Math.sin(u * 7.0 + f.time * 0.05) + 0.06 * Math.sin(u * 17.0 - f.time * 0.03);
      this.hills.set([x, y, (0.02 + 0.55 * this.lv[i] * this.lv[i]) * lively, 0.07 + 0.05 * (1 - u)], i * 4);
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit && (this.rip <= 0 || this.rip > 0.6)) { this.rip = 0.01; this.ripX = A * (0.1 + 0.15 * Math.random()); }
    if (this.rip > 0) { this.rip += f.dt * 0.5; if (this.rip > 1.6) this.rip = 0; }
    const c = this.pal.colors.map(lin);
    this.p.use().f('uAspect', A).f('uTime', f.time).f('uRip', this.rip).f('uRipX', this.ripX)
      .f('uSpacing', 0.018 + 0.03 * (1 - (f.params.density ?? 0.5)))
      .v4('uHill', this.hills).v3('uPaper', c[0]).v3('uLow', c[1]).v3('uHigh', c[2]).v3('uMajor', c[3]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const contours: ArtworkDef = {
  id: 'contours',
  name: 'Contours',
  collection: 'Signal',
  blurb: 'A topographic map in fine lines. A chain of hills runs bass to treble, left to right; each rises as its band plays.',
  palettes,
  roles: ['Paper', 'Low ink', 'High ink', 'Index lines'],
  tint: 2,
  controls: [
    { id: 'density', label: 'Line density', hint: 'How closely the contours are drawn', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.04, bloom: 0.03, vignette: 0.2, lift: [0.003, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Contours(ctx),
  variants: [{ name: 'Night survey', palette: 'night' }, { name: 'Field map', palette: 'paper', params: { density: 0.8 } }, { name: 'Ember', palette: 'ember', params: { density: 0.3 } }, { name: 'Mint', palette: 'mint' }],
};
