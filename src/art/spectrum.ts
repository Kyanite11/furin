// Spectrum — the classic analyser, made with care. Bars of the spectrum, bass
// on the left, each with a peak cap that falls slowly after a loud moment. Four
// layouts: LED segments (like the hi-fi meters of the eighties), smooth bars,
// a mirrored hall with a reflection in a dark floor, and a circle.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const FRAG = PRELUDE + `
uniform float uAspect, uMode, uBars, uSeg, uTime;
uniform float uV[${SPEC_N}];
uniform float uPk[${SPEC_N}];
uniform vec3 uBg, uLo, uMid, uHi, uCap;
float bar(float x) {
  float fx = clamp(x, 0.0, 0.9999) * uBars;
  float i = floor(fx);
  // each bar reads its share of the 64 bands
  float k = (i + 0.5) / uBars * ${SPEC_N.toFixed(1)};
  int ki = int(min(k, ${(SPEC_N - 1).toFixed(1)}));
  return uV[ki];
}
float peak(float x) {
  float fx = clamp(x, 0.0, 0.9999) * uBars;
  float k = (floor(fx) + 0.5) / uBars * ${SPEC_N.toFixed(1)};
  return uPk[int(min(k, ${(SPEC_N - 1).toFixed(1)}))];
}
vec3 ramp(float h) { return h < 0.5 ? mix(uLo, uMid, h * 2.0) : mix(uMid, uHi, h * 2.0 - 1.0); }
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec3 col = uBg;
  float mode = uMode;
  if (mode < 2.5) {
    // the bar field: a centred panel
    float x0 = uAspect * 0.08, x1 = uAspect * 0.92;
    float u = (p.x - x0) / (x1 - x0);
    float base = mode > 1.5 ? 0.5 : 0.18, H = mode > 1.5 ? 0.36 : 0.66;
    float y = mode > 1.5 ? abs(p.y - base) / H : (p.y - base) / H;
    bool refl = mode > 1.5 && p.y < base;
    if (u > 0.0 && u < 1.0 && y >= 0.0 && y < 1.08) {
      float fx = u * uBars;
      float cell = fract(fx);
      float gap = smoothstep(0.08, 0.14, cell) * smoothstep(0.92, 0.86, cell);
      float v = bar(u), pk = peak(u);
      float lit;
      if (mode < 0.5) {
        // LED segments: lit up to the level, dim ghosts above
        float sy = y * uSeg;
        float sc = fract(sy);
        float seg = smoothstep(0.1, 0.18, sc) * smoothstep(0.9, 0.82, sc);
        float on = step(floor(sy) + 0.5, v * uSeg);
        lit = seg * gap * (on + 0.07);
        col = mix(col, ramp(floor(sy) / uSeg), lit);
        float capRow = floor(pk * uSeg);
        col = mix(col, uCap, seg * gap * step(capRow, floor(sy)) * step(floor(sy), capRow) * step(0.03, pk));
      } else {
        // smooth bars with a soft top, and a thin cap line
        float aa = fwidth(y) * 1.5;
        lit = gap * smoothstep(v + aa, v - aa, y);
        vec3 c = ramp(y) * (0.55 + 0.45 * y);
        if (refl) c *= 0.35 * (1.0 - y);
        col = mix(col, c, lit);
        col = mix(col, uCap * (refl ? 0.3 : 1.0), gap * smoothstep(aa * 2.0, 0.0, abs(y - pk - 0.012)) * step(0.03, pk));
      }
    }
    // the floor of the hall: a faint grid receding
    if (mode > 1.5 && p.y < base) col += uMid * 0.04 * smoothstep(0.0, base, p.y);
  } else {
    // the circle: bars radiating from a ring, bass at the bottom, mirrored
    vec2 c = vec2(uAspect * 0.5, 0.5);
    vec2 d = p - c;
    float r = length(d);
    float a = atan(d.x, -d.y);                       // 0 at the bottom
    float m = abs(a) / 3.14159;                       // 0 bottom .. 1 top
    float R0 = 0.17;
    float fx = m * uBars;
    float cell = fract(fx);
    float gap = smoothstep(0.1, 0.2, cell) * smoothstep(0.9, 0.8, cell);
    float v = bar(m), pk = peak(m);
    float y = (r - R0) / 0.28;
    float aa = fwidth(y) * 1.5;
    float lit = gap * smoothstep(v + aa, v - aa, y) * step(0.0, y);
    col = mix(col, ramp(y) * (0.6 + 0.4 * y), lit);
    col = mix(col, uCap, gap * smoothstep(aa * 2.0, 0.0, abs(y - pk - 0.02)) * step(0.03, pk));
    col = mix(col, uMid * 0.5, smoothstep(0.003, 0.0, abs(r - R0 + 0.01)));
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // background, low, mid, high, peak cap
  { id: 'hifi', name: 'Hi-fi', colors: ['#0d0c0a', '#7fd36a', '#f2c14e', '#ff5b3a', '#f4efe6'], dark: true },
  { id: 'amber', name: 'Amber', colors: ['#0d0906', '#7a3a12', '#e08a2e', '#ffd28a', '#fff4dc'], dark: true },
  { id: 'dusk', name: 'Dusk', colors: ['#0b0910', '#5a4fd6', '#d46ad8', '#ffb38a', '#f4ecff'], dark: true },
  { id: 'paper', name: 'Paper', colors: ['#efe8da', '#2a3d52', '#b5442b', '#e0a13a', '#1c1b1a'] },
];

class Spectrum implements ArtworkInstance {
  private p: Program;
  private v = new Float32Array(SPEC_N);
  private pk = new Float32Array(SPEC_N);
  private hold = new Float32Array(SPEC_N);
  private pal = palettes[0];
  constructor(private ctx: ArtContext) { this.p = ctx.program('spectrum', FRAG); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const lively = 0.5 + f.shared.lively;
    const fall = 0.25 + 0.6 * (f.params.fall ?? 0.5);
    for (let k = 0; k < SPEC_N; k++) {
      const t = Math.min(1, a.spectrum[k] * lively * 0.9);
      this.v[k] = env(this.v[k], t, f.realDt, 0.02, 0.08 + 0.2 * (f.params.smooth ?? 0.4));
      // peak caps: hold for a moment, then fall
      if (this.v[k] >= this.pk[k]) { this.pk[k] = this.v[k]; this.hold[k] = 0.35; }
      else if ((this.hold[k] -= f.realDt) <= 0) this.pk[k] = Math.max(this.v[k], this.pk[k] - f.realDt * fall);
    }
    const c = this.pal.colors.map(lin);
    this.p.use().f('uAspect', f.aspect).f('uTime', f.time).f('uMode', Math.round(f.params.mode ?? 0))
      .f('uBars', Math.round(f.params.bars ?? 32)).f('uSeg', 18)
      .fv('uV', this.v).fv('uPk', this.pk)
      .v3('uBg', c[0]).v3('uLo', c[1]).v3('uMid', c[2]).v3('uHi', c[3]).v3('uCap', c[4]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const spectrum: ArtworkDef = {
  id: 'spectrum',
  name: 'Spectrum',
  collection: 'Signal',
  blurb: 'The classic analyzer, made with care: bars from bass to treble with peak caps that fall slowly. LED, smooth, a mirrored hall, or a circle.',
  palettes,
  roles: ['Background', 'Low', 'Mid', 'High', 'Peak cap'],
  tint: 2,
  controls: [
    { id: 'mode', label: 'Style', hint: 'How the bars are drawn', min: 0, max: 3, step: 1, default: 0, format: (v) => ['LED', 'Bars', 'Hall', 'Circle'][Math.round(v)] ?? '' },
    { id: 'bars', label: 'Bars', hint: 'How many bars', min: 12, max: 64, step: 1, default: 32, format: (v) => String(Math.round(v)) },
    { id: 'smooth', label: 'Smoothing', hint: 'How smoothly the bars fall back', min: 0, max: 1, step: 0.01, default: 0.4 },
    { id: 'fall', label: 'Peak fall', hint: 'How quickly the peak caps drop', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.08, vignette: 0.2, lift: [0.003, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Spectrum(ctx),
  variants: [
    { name: 'LED meter', params: { mode: 0, bars: 32 }, palette: 'hifi' },
    { name: 'Amber LED', params: { mode: 0, bars: 24 }, palette: 'amber' },
    { name: 'Bars', params: { mode: 1, bars: 48, smooth: 0.6 }, palette: 'dusk' },
    { name: 'Hall', params: { mode: 2, bars: 40 }, palette: 'dusk' },
    { name: 'Circle', params: { mode: 3, bars: 48 }, palette: 'hifi' },
    { name: 'Print', params: { mode: 1, bars: 28 }, palette: 'paper' },
  ],
};
