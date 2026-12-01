// Cymatics — standing waves on vibrating metal plates (round, square, hexagonal
// or twin coupled plates). The dominant pitch picks the Chladni figure, simple
// low, intricate high; loudness moves the grains and beats send soft ripples.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env } from '../audio/features';

// mode pairs (n, m), simple to intricate
const MODES: [number, number][] = [
  [1, 2], [1, 3], [2, 3], [1, 4], [2, 5], [3, 4], [1, 5], [3, 5], [2, 7], [4, 5], [3, 7], [1, 7], [5, 6], [4, 7], [5, 8], [6, 7],
];

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uShake, uDance, uMix;
uniform vec2 uA, uB, uC;     // current, next, and an overtone mode
uniform float uOver;
uniform int uPlateShape, uRenderMode;
uniform vec3 uPlate, uRim, uSand, uBg;

float chladni(vec2 p, vec2 nm) {
  float n = nm.x, m = nm.y;
  return cos(n * 3.14159 * p.x) * cos(m * 3.14159 * p.y) - cos(m * 3.14159 * p.x) * cos(n * 3.14159 * p.y);
}

// Signed distance to the plate boundary (<= 0 inside plate of unit radius)
float plateSdf(vec2 p, int shape) {
  if (shape == 1) {
    // Square plate with subtly chamfered corners
    vec2 d = abs(p) - vec2(0.92);
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.05;
  }
  if (shape == 2) {
    // Regular hexagonal plate
    vec2 q = abs(p);
    float h = max(dot(q, normalize(vec2(1.0, 1.73205))), q.x);
    return h - 0.94;
  }
  return length(p) - 1.0;
}

vec3 renderPlate(vec2 p, int shape, vec2 mA, vec2 mB, vec2 mC, vec3 bgCol) {
  float sd = plateSdf(p, shape);
  float r = length(p);
  vec3 col = bgCol;
  if (sd < 0.14) {
    float brushed = 0.92 + 0.08 * vnoise(vec2(atan(p.y, p.x) * 40.0, r * 3.0));
    vec3 plate = uPlate * brushed * (1.0 - 0.22 * r * r);
    float px = max(fwidth(sd), 0.002);
    col = mix(col, plate, smoothstep(0.06 + px, 0.06 - px, sd));
    float lip = 1.0 - smoothstep(0.0, px * 1.6, abs(sd - 0.045));
    float bevel = smoothstep(0.0, 0.04, sd) * smoothstep(0.06, 0.045, sd);
    col = mix(col, uRim * 0.35, bevel * 0.6);
    col += uRim * lip * 0.55;
    if (sd < 0.0) {
      vec2 q = p * 0.96;
      float f = mix(chladni(q, mA), chladni(q, mB), uMix) + uOver * chladni(q, mC) * 0.25;
      float rr = length(q);
      float ripple = uShake * 0.05 * sin(rr * 18.0 - uShake * 6.0) * exp(-pow((rr - (1.0 - uShake)) * 4.0, 2.0));
      float drift = (vnoise(q * 22.0 + uTime * 0.6) - 0.5) * uDance * 0.035;
      float fe = f + ripple + drift;
      float aa = fwidth(fe);
      float sand = 0.0;
      if (uRenderMode == 0) {
        float w = 0.045 + aa * 1.5;
        float dens = exp(-pow(fe / w, 2.0));
        float g = vnoise(gl_FragCoord.xy * 0.9);
        sand = dens * (0.78 + 0.22 * g) + dens * dens * 0.15;
      } else {
        // Multi-contour harmonic relief: primary nodal line + delicate secondary overtone rings
        float w0 = 0.038 + aa * 1.4;
        float primary = exp(-pow(fe / w0, 2.0));
        float contours = exp(-pow(fract(abs(fe) * 2.2 + 0.5) - 0.5, 2.0) / (0.008 + aa * 0.12)) * 0.38 * smoothstep(1.2, 0.1, abs(fe));
        float g = vnoise(gl_FragCoord.xy * 0.85);
        sand = (primary + contours) * (0.82 + 0.18 * g);
      }
      col = mix(col, uSand, clamp(sand, 0.0, 1.0) * smoothstep(0.0, -0.035, sd));
    }
  }
  return col;
}

void main() {
  vec2 c = vec2(vUv.x * uAspect, vUv.y) - vec2(uAspect * 0.5, 0.5);
  vec3 col = uBg;
  if (uPlateShape == 3) {
    // Twin coupled plates: left driven by current mode, right by overtone harmonic
    float sc = min(0.32, uAspect * 0.21);
    float sep = sc * 1.18;
    vec2 pL = (c + vec2(sep, 0.0)) / sc;
    vec2 pR = (c - vec2(sep, 0.0)) / sc;
    col = renderPlate(pL, 0, uA, uB, uC, col);
    col = renderPlate(pR, 0, uC, uA, uB, col);
  } else {
    vec2 p = c / 0.42;
    col = renderPlate(p, uPlateShape, uA, uB, uC, col);
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // background, plate, rim, sand
  { id: 'iron', name: 'Iron', colors: ['#09090a', '#17181b', '#6d6a64', '#efe6d2'], dark: true },
  { id: 'brass', name: 'Brass', colors: ['#0b0907', '#2a2116', '#b8925a', '#fff1d6'], dark: true },
  { id: 'indigo', name: 'Indigo', colors: ['#06070d', '#10162a', '#5a6aa8', '#dfe8ff'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#050908', '#0f1f1b', '#5f9a86', '#e8fff4'], dark: true },
];

class Cymatics implements ArtworkInstance {
  private p: Program;
  private pal = palettes[0];
  private cur = 0; private next = 0; private mix = 1;
  private shake = 0; private dance = 0; private over = 0;
  private hold = 0;
  private kickPrev = 0;
  private pitch = 0.3;
  constructor(private ctx: ArtContext) { this.p = ctx.program('cymatics', FRAG); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    let sw = 0, sx = 0;
    for (let k = 0; k < a.spectrum.length; k++) { const v = a.spectrum[k] ** 3; sw += v; sx += v * k; }
    const centre = sw > 1e-4 ? sx / sw / a.spectrum.length : this.pitch;
    this.pitch = env(this.pitch, 0.6 * centre + 0.4 * a.centroid, f.realDt, 0.6, 0.6);
    const range = 0.4 + 0.6 * (f.params.range ?? 0.6);
    const want = Math.max(0, Math.min(MODES.length - 1, Math.round(this.pitch * (MODES.length - 1) * range)));
    this.hold -= f.realDt;
    if (this.mix >= 1 && want !== this.cur && this.hold <= 0) { this.next = want; this.mix = 0; this.hold = 3.5; }
    if (this.mix < 1) {
      this.mix = Math.min(1, this.mix + f.realDt / 2.6);
      if (this.mix >= 1) this.cur = this.next;
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    this.shake = kickHit ? Math.max(this.shake, 0.5 + 0.4 * a.kick * lively) : Math.max(0, this.shake - f.realDt / 1.1);
    this.dance = env(this.dance, a.energyFast * lively, f.realDt, 0.05, 0.3);
    this.over = env(this.over, a.snap * lively, f.realDt, 0.03, 0.4);
    const A = MODES[this.cur], B = MODES[this.mix < 1 ? this.next : this.cur];
    const C = MODES[Math.min(MODES.length - 1, this.cur + 3)];
    const c = this.pal.colors.map(lin);
    this.p.use().f('uAspect', f.aspect).f('uTime', f.time)
      .f('uShake', this.shake).f('uDance', this.dance).f('uMix', this.mix * this.mix * (3 - 2 * this.mix)).f('uOver', this.over)
      .f('uA', A[0], A[1]).f('uB', B[0], B[1]).f('uC', C[0], C[1])
      .i('uPlateShape', Math.round(f.params.plate ?? 0))
      .i('uRenderMode', Math.round(f.params.mode ?? 0))
      .v3('uBg', c[0]).v3('uPlate', c[1]).v3('uRim', c[2]).v3('uSand', c[3]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const cymatics: ArtworkDef = {
  id: 'cymatics',
  name: 'Cymatics',
  collection: 'Signal',
  blurb: 'Sand on vibrating round, square, hexagonal or twin metal plates. Pitch selects the Chladni resonance; beats send ripples through the grains.',
  palettes,
  roles: ['Background', 'Plate', 'Rim', 'Sand'],
  tint: 3,
  controls: [
    { id: 'plate', label: 'Plate', hint: 'Geometry of the vibrating metal plate', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Round', 'Square', 'Hexagon', 'Twin'][Math.round(v)] ?? '' },
    { id: 'mode', label: 'Drawing', hint: 'Fine nodal sand or harmonic relief contours', min: 0, max: 1, step: 1, default: 0, format: (v) => ['Sand', 'Relief'][Math.round(v)] ?? '' },
    { id: 'range', label: 'Intricacy', hint: 'How intricate the figures can become', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  finish: { grain: 0.085, bloom: 0.04, vignette: 0.24, lift: [0.003, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Cymatics(ctx),
  variants: [
    { name: 'Iron disc', params: { plate: 0, mode: 0, range: 0.6 }, palette: 'iron' },
    { name: 'Square plate', params: { plate: 1, mode: 0, range: 0.75 }, palette: 'brass' },
    { name: 'Twin plates', params: { plate: 3, mode: 0, range: 0.65 }, palette: 'indigo' },
    { name: 'Hex relief', params: { plate: 2, mode: 1, range: 0.8 }, palette: 'jade' },
    { name: 'Brass contours', params: { plate: 0, mode: 1, range: 0.95 }, palette: 'brass' },
  ],
};
