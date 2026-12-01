// Horizon — a meditative, atmospheric dusk landscape: layered airbrushed sky,
// subtle high-altitude harmonic veil, a cut sun that slowly breathes, three
// parallax mountain ranges sculpted by the spectrum, and either a gliding
// perspective grid, a softly rippled mirror lake, or both blended together.

import { PRELUDE, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import type { Target } from '../gl/core';
import { env } from '../audio/features';

const FRAG = PRELUDE + `
uniform vec2 uRes;
uniform float uAspect;
uniform float uTime;
uniform float uScroll;
uniform float uSunPulse;
uniform float uStripe;
uniform float uWave;
uniform float uWaveAmp;
uniform float uGrid;
uniform float uSun;
uniform float uHaze;
uniform float uLift;
uniform int uSurface; // 0 = hybrid (water + grid), 1 = mirror lake, 2 = classic grid
uniform vec3 uSkyHi, uSkyLo, uSunCol, uLand, uLines;
uniform float uSunY, uClouds;
uniform vec4 uMeteor;
uniform float uSpec[64];
uniform float uKick;
uniform float uSnap;
uniform float uEnergy;

float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * 62.999;
  int i = int(fx);
  float a = uSpec[i], b = uSpec[i + 1];
  float t = fx - float(i);
  return mix(a, b, t * t * (3.0 - 2.0 * t));
}

float ridgeLine(float x, float seed, float amp, float fr) {
  float h = 0.0, a = amp, f = fr;
  for (int i = 0; i < 4 + uZero_; i++) {
    h += a * (1.0 - abs(2.0 * vnoise(vec2(x * f + seed, seed)) - 1.0));
    a *= 0.48; f *= 2.1;
  }
  return h;
}

// Compute sky + sun + clouds + 3-layer mountains at a point p (also used for water reflection!)
vec3 evalSkyAndMountains(vec2 p, float hz, vec2 sc, float R, bool reflectPass) {
  float t = clamp((p.y - hz) / (1.0 - hz), 0.0, 1.0);
  float wob = (fbm(vec2(p.x * 0.6, p.y * 3.0) + 3.1, 3) - 0.5) * 0.07;
  float g = pow(max(clamp(t + wob, 0.0, 1.0), 1e-4), 0.75);
  vec3 col = mix(uSkyLo, uSkyHi, g);

  // Warm atmospheric horizon band + gentle upper harmonic sky-veil reacting to treble
  col = mix(col, mix(uSkyLo, uSunCol, 0.36), exp(-max(p.y - hz, 0.0) * 16.0) * (0.36 + 0.42 * uHaze));
  float sx = clamp(abs(p.x - sc.x) / (uAspect * 0.5), 0.0, 1.0);
  float trebleV = spec(0.55 + 0.45 * sx);
  float veil = fbm(vec2(p.x * 1.4 - uTime * 0.025, p.y * 5.0 + uTime * 0.01), 3);
  col += mix(uLines, uSunCol, 0.45) * smoothstep(0.45, 0.82, veil) * smoothstep(0.15, 0.75, t) * (1.0 - t) * (0.04 + 0.14 * trebleV * trebleV);

  // Subtle twinkling dusk stars in the upper sky
  if (!reflectPass) {
    vec2 sp = p * 145.0;
    float star = step(0.9982, hash12(floor(sp))) * smoothstep(0.42, 0.85, t) * smoothstep(0.42, 0.05, length(fract(sp) - 0.5));
    star *= 0.5 + 0.5 * sin(uTime * (1.0 + hash12(floor(sp) + 3.0) * 2.2) + hash12(floor(sp)) * 6.28);
    col += star * 0.38 * smoothstep(0.42, 0.0, length(uSkyHi));
  }

  // Cut retro-futurist sun with soft atmospheric halo & warm crepuscular bloom
  float d = length(p - sc);
  float disc = smoothstep(R + 0.0018, R - 0.0018, d);
  float sy = clamp((p.y - (sc.y - R)) / max(2.0 * R, 1e-4), 0.0, 1.0);
  float vy = (p.y - hz) / max(sc.y + R * 0.18 - hz, 1e-4);
  float band = fract(vy * 6.0 - uStripe);
  float cut = (1.0 - smoothstep(0.0, 1.0, vy)) * 0.65;
  float aaB = max(fwidth(vy * 6.0) * 1.2, 0.015);
  float stripes = smoothstep(cut - aaB, cut + aaB, band) + step(1.0, vy);
  disc *= clamp(stripes, 0.0, 1.0);
  vec3 sunCol = mix(uSunCol * 0.90, mix(uSunCol, vec3(1.0), 0.22), sy);
  float glow = exp(-max(d - R, 0.0) * 7.5) * (0.16 + 0.14 * uEnergy + 0.18 * uLift);
  float outerHalo = exp(-max(d - R, 0.0) * 2.8) * (0.05 + 0.06 * uHaze);
  col += mix(uSunCol, uSkyLo, 0.35) * (glow + outerHalo);
  col = mix(col, sunCol, disc);

  // Drifting airbrushed dusk clouds illuminated on their undersides by the sun
  if (uClouds > 0.01) {
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float cy = hz + 0.13 + 0.105 * fi + 0.018 * sin(uTime * 0.035 + fi * 2.1);
      float x = p.x + uTime * (0.007 + 0.004 * fi) + fi * 3.7;
      float thick = (0.007 + 0.008 * fi) * (0.55 + 0.75 * vnoise(vec2(x * 1.25, fi * 7.0)));
      float cBand = smoothstep(thick, thick * 0.35, abs(p.y - cy + 0.011 * sin(x * 1.9)));
      float gaps = smoothstep(0.32, 0.56, vnoise(vec2(x * 0.85, fi * 3.1)));
      float underLit = exp(-abs(p.x - sc.x) * 2.4) * smoothstep(cy + thick, cy - thick, p.y);
      vec3 cc = mix(uSkyLo, uSunCol, 0.22 - 0.05 * fi + 0.45 * underLit);
      col = mix(col, cc, cBand * gaps * uClouds * (0.72 - 0.14 * fi));
    }
  }

  // Occasional shooting star
  if (!reflectPass && uMeteor.w > 0.5) {
    vec2 a0 = uMeteor.xy, dir = normalize(vec2(-1.0, -0.42));
    vec2 head = a0 + dir * uMeteor.z * 0.45;
    vec2 dm = p - head;
    float along = dot(dm, -dir), across = abs(dm.x * dir.y - dm.y * dir.x);
    float tail = step(0.0, along) * exp(-along * 18.0) * smoothstep(0.0025, 0.0, across);
    col += mix(uSunCol, vec3(1.0), 0.6) * tail * sin(3.14159 * uMeteor.z) * 0.9;
  }

  // Three parallax mountain layers: distant misted peaks, music-sculpted range, near foothills
  float sxx = pow(max(sx, 1e-4), 0.8);
  float sv = spec(sxx);
  float svHi = spec(clamp(sxx * 0.6 + 0.35, 0.0, 1.0));
  float rug1 = ridgeLine(abs(p.x - sc.x) * 1.5, 5.1, 0.55, 2.3);
  float rug2 = ridgeLine(p.x * 0.9 + 14.0, 2.3, 0.5, 1.6);

  float farPeak = hz + 0.035 + ridgeLine(p.x * 0.8 + 4.0, 1.7, 0.075, 1.1) + svHi * 0.12 * (0.4 + 0.6 * rug2);
  float midPeak = hz + 0.012 + ridgeLine(p.x, 3.7, 0.048, 1.35) * (0.65 + 0.35 * sv) + sv * (0.35 + 0.72 * rug1) * 0.21 * (1.0 - 0.48 * sx);
  float nearPeak = hz - 0.004 + ridgeLine(p.x + 9.0, 7.3, 0.052, 2.3) * (0.62 + 0.38 * smoothstep(0.0, uAspect, abs(p.x - sc.x) * 2.0));

  vec3 farCol = mix(uLand, mix(uSkyLo, uSunCol, 0.25), 0.68 + 0.16 * uHaze);
  vec3 midCol = mix(uLand, uSkyLo, 0.44 + 0.16 * uHaze);
  vec3 nearCol = mix(uLand, uSkyLo, 0.16);
  // Subtle sunlit rim along the crest of the mid spectrum mountains
  float rim = smoothstep(0.012, 0.0, abs(p.y - midPeak)) * exp(-abs(p.x - sc.x) * 1.8) * (0.18 + 0.35 * sv);

  col = mix(col, farCol, smoothstep(farPeak + 0.002, farPeak - 0.002, p.y));
  col = mix(col, midCol, smoothstep(midPeak + 0.0018, midPeak - 0.0018, p.y));
  col += uSunCol * rim * step(nearPeak, p.y);
  col = mix(col, nearCol, smoothstep(nearPeak + 0.0016, nearPeak - 0.0016, p.y));
  return col;
}

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float hz = 0.38;
  vec2 sc = vec2(uAspect * 0.5, hz + 0.17 + uSunY);
  float R = (0.19 + 0.055 * uSun) * (1.0 + 0.014 * uSunPulse);

  vec3 col;
  if (p.y >= hz) {
    col = evalSkyAndMountains(p, hz, sc, R, false);
  } else {
    float depth = hz - p.y;
    float z = 0.12 / max(depth, 1e-4);
    vec3 ground = mix(mix(uLand, uSkyLo, 0.22), uLand * 0.78, smoothstep(0.0, 0.28, depth));

    // Gently rippled mirror lake reflecting the sun, clouds, and music-sculpted mountains
    float waterMix = uSurface == 1 ? 0.92 : uSurface == 0 ? 0.65 : 0.18;
    float rip1 = sin(z * 5.5 - uTime * 1.2 + p.x * 7.0) * 0.0045;
    float rip2 = (vnoise(vec2(p.x * 18.0, z * 2.8 - uScroll * 0.9)) - 0.5) * 0.012;
    float ripAmp = smoothstep(0.0, 0.12, depth) * (1.0 + 0.4 * uEnergy);
    vec2 rp = vec2(p.x + (rip1 + rip2) * ripAmp * 2.2, hz + depth * 1.08 + rip1 * ripAmp);
    vec3 refl = evalSkyAndMountains(rp, hz, sc, R, true);
    // Shimmering sun-path glints dancing across the water surface
    float sunX = exp(-abs(p.x - sc.x) * (7.5 - 2.5 * smoothstep(0.0, 0.35, depth)));
    float glint = smoothstep(0.62, 0.96, vnoise(vec2(p.x * 42.0, z * 4.2 - uTime * 1.6)));
    refl += uSunCol * sunX * (0.14 + 0.38 * glint * (0.6 + 0.8 * uEnergy)) * exp(-depth * 3.8);

    col = mix(ground, mix(ground, refl, 0.72), waterMix);

    // Perspective tempo grid (full in Classic/Hybrid, faint horizon shimmer in Lake Mirror)
    float gridStrength = uSurface == 1 ? uGrid * 0.16 : uSurface == 2 ? uGrid : uGrid * 0.65;
    if (gridStrength > 0.01) {
      vec2 w = vec2((p.x - sc.x) * z * 7.0, z * 1.6 + uScroll);
      vec2 gw = fwidth(w);
      vec2 gl = abs(fract(w - 0.5) - 0.5) / max(gw, 1e-4);
      float line = 1.0 - min(min(gl.x, gl.y), 1.0);
      float pz = mix(8.5, 0.25, uWave);
      float pulse = uWave >= 0.0 ? exp(-abs(z - pz) * 1.4) * uWaveAmp : 0.0;
      float fade = smoothstep(0.0, 0.07, depth);
      float far2 = exp(-z * 0.12);
      col = mix(col, uLines, min(1.0, line * fade * (0.16 + 0.32 * gridStrength + pulse * 0.55) * (0.35 + 0.65 * far2)));
    }
    // Soft glowing horizon mist seam
    col = mix(col, mix(uSkyLo, uSunCol, 0.28), exp(-depth * 34.0) * (0.48 + 0.32 * uHaze));
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // sky high, sky low, sun, land, lines
  { id: 'faded', name: 'Faded print', colors: ['#2e2a45', '#dc9b7c', '#f2d3a0', '#1d1a26', '#b88a8e'], dark: true },
  { id: 'desert', name: 'Desert', colors: ['#5f8295', '#e7c79d', '#f7efe0', '#5e4334', '#d9a87e'], dark: true },
  { id: 'teal', name: 'Teal hour', colors: ['#163640', '#94b8a6', '#f0dcb1', '#10232a', '#6f9f97'], dark: true },
  { id: 'mono', name: 'Mono', colors: ['#1d1d1c', '#8c8981', '#ebe6db', '#131313', '#77746d'], dark: true },
];

class Horizon implements ArtworkInstance {
  private p: Program;
  private scroll = 0;
  private stripe = 0;
  private wave = -1;
  private waveAmp = 0;
  private pulse = 0;
  private lift = 0;
  private clock = 0;
  private meteor = -1; private meteorNext = 10; private mx = 0; private my = 0;
  private pal = palettes[0];
  private w = 1; private h = 1;
  constructor(private ctx: ArtContext) { this.p = ctx.program('horizon', FRAG); }
  resize(w: number, h: number) { this.w = w; this.h = h; }
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const bpm = a.tempoConfidence > 0.3 ? a.tempo : 84;
    this.scroll += f.dt * (bpm / 60) * (0.08 + 0.52 * a.energySlow * lively) * f.motion;
    this.stripe += f.dt * (0.02 + 0.45 * a.energyFast * lively) * f.motion;
    this.pulse = env(this.pulse, a.bands[0] * 0.6 + a.bands[1] * 0.4, f.realDt, 0.08, 0.6);
    if (a.onset && a.onsetStrength > 0.15 && (this.wave < 0 || this.wave > 0.45)) {
      this.wave = 0;
      this.waveAmp = 0.35 + 0.6 * a.onsetStrength * f.shared.lively;
    }
    if (this.wave >= 0) { this.wave += f.realDt * 0.7; if (this.wave > 1) this.wave = -1; }
    this.lift = env(this.lift, a.bigMoment ? 1 : 0, f.realDt, 0.15, 3);
    this.clock += f.dt;
    const sunY = (f.params.sunset ?? 0.5) * (-0.06 + 0.06 * Math.cos(this.clock * 0.035));
    this.meteorNext -= f.dt;
    if (this.meteor < 0 && (this.meteorNext <= 0 || (a.bigMoment && this.meteorNext < 15))) {
      this.meteor = 0;
      this.mx = f.aspect * (0.55 + 0.4 * Math.random());
      this.my = 0.75 + 0.2 * Math.random();
      this.meteorNext = 20 + Math.random() * 30;
    }
    if (this.meteor >= 0) { this.meteor += f.realDt / 1.1; if (this.meteor > 1) this.meteor = -1; }
    const c = this.pal.colors;
    this.p.use()
      .f('uSunY', sunY).f('uClouds', f.params.clouds ?? 0.65)
      .f('uMeteor', this.mx, this.my, Math.max(0, this.meteor), this.meteor >= 0 ? 1 : 0)
      .i('uSurface', Math.round(f.params.surface ?? 0))
      .f('uRes', this.w, this.h).f('uAspect', f.aspect).f('uTime', f.time)
      .f('uScroll', this.scroll).f('uSunPulse', this.pulse * lively).f('uStripe', this.stripe)
      .f('uWave', this.wave).f('uWaveAmp', this.waveAmp * (1 - Math.max(0, this.wave)))
      .f('uGrid', f.params.grid ?? 0.5).f('uSun', f.params.sun ?? 0.5).f('uHaze', f.params.haze ?? 0.5).f('uLift', this.lift)
      .fv('uSpec', a.spectrum).f('uKick', a.kick * lively).f('uSnap', a.snap * lively).f('uEnergy', a.energyFast * lively)
      .v3('uSkyHi', lin(c[0])).v3('uSkyLo', lin(c[1])).v3('uSunCol', lin(c[2])).v3('uLand', lin(c[3])).v3('uLines', lin(c[4]));
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const horizon: ArtworkDef = {
  id: 'horizon',
  name: 'Horizon',
  collection: 'Landscape',
  blurb: 'A meditative dusk of three mountain ranges sculpted by the spectrum, cut sun, drifting clouds, and a shimmering reflected lake or tempo grid.',
  palettes,
  roles: ['Sky high', 'Sky low', 'Sun', 'Land', 'Lines'],
  tint: 2,
  controls: [
    { id: 'surface', label: 'Surface', hint: 'Reflected lake, tempo grid, or both blended', min: 0, max: 2, step: 1, default: 0, format: (v) => ['Hybrid', 'Lake', 'Grid'][Math.round(v)] ?? '' },
    { id: 'grid', label: 'Grid', hint: 'How strongly the perspective grid shows', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'sun', label: 'Sun', hint: 'Size of the sun', min: 0, max: 1, step: 0.01, default: 0.55 },
    { id: 'clouds', label: 'Clouds', hint: 'Long flat clouds drifting across the sun', min: 0, max: 1, step: 0.01, default: 0.65 },
    { id: 'sunset', label: 'Sunset', hint: 'How far the sun drifts over time', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
    { id: 'haze', label: 'Haze', hint: 'Warm atmospheric haze along the horizon', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.06, bloom: 0.06, vignette: 0.2, lift: [0.012, 0.008, 0.014], gain: [1, 0.98, 0.95], gamma: 1, saturation: 0.92 },
  ambientFps: 30,
  create: (ctx) => new Horizon(ctx),
  variants: [
    { name: 'Lake Dusk', params: { surface: 0, grid: 0.45, sun: 0.55, clouds: 0.65, haze: 0.5 }, palette: 'faded' },
    { name: 'Still Mirror', params: { surface: 1, grid: 0.15, sun: 0.72, clouds: 0.75, haze: 0.6 }, palette: 'teal' },
    { name: 'Desert Grid', params: { surface: 2, grid: 0.85, sun: 0.5, clouds: 0.25, haze: 0.75 }, palette: 'desert' },
    { name: 'Monolith', params: { surface: 1, grid: 0.0, sun: 0.9, clouds: 0.2, haze: 0.4 }, palette: 'mono' },
  ],
};
