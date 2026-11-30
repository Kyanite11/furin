// Cymatics — sand on a vibrating plate. The sand gathers on the lines where
// the plate stands still (Chladni figures): the dominant pitch picks the
// pattern, low notes simple, high notes intricate, and the figures melt into
// one another as the music moves. Loudness makes the grains dance; a beat
// shakes the sand loose and it settles back onto the lines.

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
uniform vec3 uPlate, uRim, uSand, uBg;
float chladni(vec2 p, vec2 nm) {
  float n = nm.x, m = nm.y;
  return cos(n * 3.14159 * p.x) * cos(m * 3.14159 * p.y) - cos(m * 3.14159 * p.x) * cos(n * 3.14159 * p.y);
}
void main() {
  vec2 p = (vec2(vUv.x * uAspect, vUv.y) - vec2(uAspect * 0.5, 0.5)) / 0.42;
  float r = length(p);
  vec3 col = uBg;
  if (r < 1.12) {
    // the plate: dark brushed metal, a soft rim
    float brushed = 0.92 + 0.08 * vnoise(vec2(atan(p.y, p.x) * 40.0, r * 3.0));
    vec3 plate = uPlate * brushed * (1.0 - 0.25 * r * r);
    float rim = smoothstep(1.0, 1.04, r) * smoothstep(1.12, 1.06, r);
    col = mix(col, plate, smoothstep(1.1, 1.08, r));
    col += uRim * rim * 0.5;
    if (r < 1.0) {
      // the standing wave: the sand rests where it is zero
      vec2 q = p * 0.98;
      float f = mix(chladni(q, uA), chladni(q, uB), uMix) + uOver * chladni(q, uC) * 0.35;
      // shaking blurs the lines; dancing grains jitter
      float jitter = (vnoise(q * 34.0 + uTime * 1.5) - 0.5) * uDance * 0.06;
      float w = 0.05 + 0.35 * uShake;
      // shaken sand spreads thinner, never brighter: the light stays even
      float dens = exp(-pow((f + jitter) / w, 2.0)) * (0.05 / w);
      // grains: speckle the sand so it reads as particles, not paint
      float g = hash12(floor(gl_FragCoord.xy * 0.75) + 13.0);
      float grain = smoothstep(1.0 - dens * 0.95, 1.0 - dens * 0.95 + 0.08, g);
      float haze = dens * 0.25 * (1.0 - uShake * 0.5);
      col = mix(col, uSand, clamp(grain * 0.95 + haze, 0.0, 1.0) * smoothstep(1.0, 0.97, r));
    }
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
    // the dominant pitch: where the spectrum's weight sits (bass low, treble high)
    let sw = 0, sx = 0;
    for (let k = 0; k < a.spectrum.length; k++) { const v = a.spectrum[k] ** 3; sw += v; sx += v * k; }
    const centre = sw > 1e-4 ? sx / sw / a.spectrum.length : this.pitch;
    this.pitch = env(this.pitch, 0.6 * centre + 0.4 * a.centroid, f.realDt, 0.6, 0.6);
    const range = 0.4 + 0.6 * (f.params.range ?? 0.6);
    const want = Math.max(0, Math.min(MODES.length - 1, Math.round(this.pitch * (MODES.length - 1) * range)));
    // figures melt into one another, never faster than every 1.5 s
    this.hold -= f.realDt;
    if (this.mix >= 1 && want !== this.cur && this.hold <= 0) { this.next = want; this.mix = 0; this.hold = 1.5; }
    if (this.mix < 1) {
      this.mix = Math.min(1, this.mix + f.realDt / 1.2);
      if (this.mix >= 1) this.cur = this.next;
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    this.shake = kickHit ? Math.max(this.shake, 0.35 + 0.4 * a.kick * lively) : this.shake * Math.exp(-f.realDt / 0.35);
    this.dance = env(this.dance, a.energyFast * lively, f.realDt, 0.05, 0.3);
    this.over = env(this.over, a.snap * lively, f.realDt, 0.03, 0.4);
    const A = MODES[this.cur], B = MODES[this.mix < 1 ? this.next : this.cur];
    const C = MODES[Math.min(MODES.length - 1, this.cur + 3)];
    const c = this.pal.colors.map(lin);
    this.p.use().f('uAspect', f.aspect).f('uTime', f.time)
      .f('uShake', this.shake).f('uDance', this.dance).f('uMix', this.mix * this.mix * (3 - 2 * this.mix)).f('uOver', this.over)
      .f('uA', A[0], A[1]).f('uB', B[0], B[1]).f('uC', C[0], C[1])
      .v3('uBg', c[0]).v3('uPlate', c[1]).v3('uRim', c[2]).v3('uSand', c[3]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const cymatics: ArtworkDef = {
  id: 'cymatics',
  name: 'Cymatics',
  collection: 'Signal',
  blurb: 'Sand on a vibrating plate. The pitch picks the figure, simple low, intricate high; loudness makes the grains dance, beats shake them loose.',
  palettes,
  roles: ['Background', 'Plate', 'Rim', 'Sand'],
  tint: 3,
  controls: [
    { id: 'range', label: 'Intricacy', hint: 'How intricate the figures can become', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  finish: { grain: 0.04, bloom: 0.04, vignette: 0.24, lift: [0.003, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Cymatics(ctx),
};
