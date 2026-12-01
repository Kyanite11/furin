// Horizon — retro-future done with restraint: an airbrushed sky, a cut sun,
// flat ridges, a perspective grid that walks with the tempo. Faded print
// colours, heavy grain, no neon.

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
uniform float uWave;      // onset pulse position along the grid (0 = horizon .. 1 = viewer), <0 = none
uniform float uWaveAmp;
uniform float uGrid;      // grid strength
uniform float uSun;       // sun size
uniform float uHaze;
uniform float uLift;      // big-moment glow
uniform vec3 uSkyHi, uSkyLo, uSunCol, uLand, uLines;
uniform float uSunY, uClouds;
uniform vec4 uMeteor;   // x, y, progress (0..1), on
uniform float uSpec[64];  // spectrum, bass at the centre of the skyline
uniform float uKick;      // low hit envelope
uniform float uSnap;      // bright hit envelope
uniform float uEnergy;
uniform float uPalms, uRoad, uSway;
float segD(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
// a palm in silhouette: a curving, tapering trunk and a crown of drooping fronds
float palm(vec2 p, vec2 base, float H, float lean, float sway) {
  float d = 1e3;
  vec2 prev = base;
  for (int i = 1; i <= 7; i++) {
    float t = float(i) / 7.0;
    vec2 q = base + vec2((lean + sway) * t * t * H, t * H);
    d = min(d, segD(p, prev, q) - mix(0.03, 0.017, t) * H);
    prev = q;
  }
  vec2 top = prev;
  // fronds: broad leaves that rise, arch and droop, thick at the stem and feathered along the edge
  for (int k = 0; k < 8; k++) {
    float a = -0.35 + float(k) * 0.55 + sway * 1.5;
    vec2 dir = vec2(cos(a), 0.0);
    float side = abs(cos(a));
    float len = H * (0.5 + 0.06 * sin(float(k) * 2.3));
    vec2 c1 = top + vec2(dir.x * len * 0.5, H * (0.1 + 0.12 * sin(a)));
    vec2 e = top + vec2(dir.x * len * 0.95, -H * (0.08 + 0.2 * side) + H * 0.14 * sin(a));
    vec2 q0 = top;
    for (int j = 1; j <= 6; j++) {
      float t = float(j) / 6.0;
      vec2 q1 = mix(mix(top, c1, t), mix(c1, e, t), t);
      float tm = t - 0.5 / 6.0;
      // a frond is widest mid-way, with a comb of leaflets hanging from its stem
      float w = H * 0.075 * pow(sin(3.14159 * min(tm * 1.1, 1.0)), 0.7);
      vec2 tdir = normalize(q1 - q0), nrm = vec2(-tdir.y, tdir.x);
      if (nrm.y > 0.0) nrm = -nrm;
      float hang = dot(p - q0, nrm);
      float along = dot(p - q0, tdir) / max(length(q1 - q0), 1e-4);
      float comb = 0.25 + 0.75 * smoothstep(0.0, 0.55, fract((tm + along / 6.0) * 15.0 + float(k) * 0.3));
      float ww = hang > 0.0 ? w * comb : w * 0.22;
      d = min(d, segD(p, q0, q1) - max(ww, H * 0.006));
      q0 = q1;
    }
  }
  return d;
}

// smooth spectrum lookup: x 0..1 → bar value (Catmull-free, cosine blend)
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

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float hz = 0.36;
  vec3 col;
  // --- sky: airbrushed, with the slight unevenness of a real spray
  float t = clamp((p.y - hz) / (1.0 - hz), 0.0, 1.0);
  float wob = (fbm(vec2(p.x * 0.6, p.y * 3.0) + 3.1, 3) - 0.5) * 0.08;
  float g = pow(max(clamp(t + wob, 0.0, 1.0), 1e-4), 0.75);
  col = mix(uSkyLo, uSkyHi, g);
  // a band of warm haze hugging the horizon
  col = mix(col, mix(uSkyLo, uSunCol, 0.35), exp(-max(p.y - hz, 0.0) * 18.0) * (0.35 + 0.4 * uHaze));
  // faint stars, high up only
  vec2 sp = p * 140.0;
  float star = step(0.9985, hash12(floor(sp))) * smoothstep(0.45, 0.85, t) * smoothstep(0.42, 0.05, length(fract(sp) - 0.5));
  star *= 0.5 + 0.5 * sin(uTime * (1.0 + hash12(floor(sp) + 3.0) * 2.0) + hash12(floor(sp)) * 6.28);
  col += star * 0.35 * smoothstep(0.35, 0.0, length(uSkyHi));

  // --- sun: flat disc, horizontal cuts growing toward the horizon
  vec2 sc = vec2(uAspect * 0.5, hz + 0.16 + uSunY);
  float R = (0.2 + 0.05 * uSun) * (1.0 + 0.012 * uSunPulse);
  float d = length(p - sc);
  float disc = smoothstep(R + 0.0015, R - 0.0015, d);
  float sy = (p.y - (sc.y - R)) / (2.0 * R); // 0 bottom .. 1 top
  // cuts live in the visible lower part of the disc, thicker toward the horizon
  float vy = (p.y - hz) / (sc.y + R * 0.15 - hz);     // 0 at horizon .. 1 a little above centre
  float band = fract(vy * 6.0 - uStripe);
  float cut = (1.0 - smoothstep(0.0, 1.0, vy)) * 0.7;
  float aaB = fwidth(vy * 6.0) * 1.2;
  float stripes = smoothstep(cut - aaB, cut + aaB, band) + step(1.0, vy);
  disc *= clamp(stripes, 0.0, 1.0);
  vec3 sunCol = mix(uSunCol * 0.92, mix(uSunCol, vec3(1.0), 0.18), sy);
  // soft glow around the sun, restrained
  float glow = exp(-max(d - R, 0.0) * 9.0) * (0.12 + 0.18 * uLift);
  col += mix(uSunCol, uSkyLo, 0.4) * glow * step(hz, p.y);
  col = mix(col, sunCol, disc * step(hz, p.y));

  // --- clouds: long flat airbrushed bands drifting across the sun, poster style
  if (uClouds > 0.0 && p.y > hz) {
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float cy = hz + 0.12 + 0.1 * fi + 0.02 * sin(uTime * 0.03 + fi * 2.0);
      float x = p.x + uTime * (0.006 + 0.004 * fi) + fi * 3.7;
      float thick = (0.006 + 0.008 * fi) * (0.5 + 0.8 * vnoise(vec2(x * 1.3, fi * 7.0)));
      float band = smoothstep(thick, thick * 0.4, abs(p.y - cy + 0.01 * sin(x * 2.0)));
      float gaps = smoothstep(0.35, 0.55, vnoise(vec2(x * 0.9, fi * 3.1)));
      vec3 cc = mix(uSkyLo, uSunCol, 0.25 - 0.08 * fi);
      col = mix(col, cc, band * gaps * uClouds * (0.75 - 0.15 * fi));
    }
  }
  // --- a shooting star now and then
  if (uMeteor.w > 0.5) {
    vec2 a0 = uMeteor.xy, dir = normalize(vec2(-1.0, -0.42));
    vec2 head = a0 + dir * uMeteor.z * 0.45;
    vec2 d = p - head;
    float along = dot(d, -dir), across = abs(d.x * dir.y - d.y * dir.x);
    float tail = step(0.0, along) * exp(-along * 18.0) * smoothstep(0.0025, 0.0, across);
    col += mix(uSunCol, vec3(1.0), 0.6) * tail * sin(3.14159 * uMeteor.z) * 0.9;
  }
  // --- ridges: two flat layers, the far one lost in haze
  // the far range is the music: a mirrored spectrum, bass under the sun,
  // treble out to the edges, carved into the ridge so it stays a landscape
  float sx = abs(p.x - sc.x) / (uAspect * 0.5);
  float sxx = pow(max(sx, 1e-4), 0.8);
  float sv = spec(sxx);
  // rugged relief rides on the bars, so the range reads as mountains, not a chart
  float rug = ridgeLine(abs(p.x - sc.x) * 1.6, 5.1, 0.55, 2.4);
  float peak = sv * (0.35 + 0.75 * rug);
  float far = hz + 0.012 + ridgeLine(p.x, 3.7, 0.05, 1.3) * (0.6 + 0.4 * sv) + peak * 0.19 * (1.0 - 0.55 * sx);
  float nearR = hz - 0.005 + ridgeLine(p.x + 9.0, 7.3, 0.06, 2.2) * (0.6 + 0.4 * smoothstep(0.0, uAspect, abs(p.x - sc.x) * 2.0));
  vec3 farCol = mix(uLand, uSkyLo, 0.55 + 0.2 * uHaze);
  vec3 nearCol = mix(uLand, uSkyLo, 0.22);
  col = mix(col, farCol, smoothstep(far + 0.0015, far - 0.0015, p.y) * step(hz, p.y));
  col = mix(col, nearCol, smoothstep(nearR + 0.0015, nearR - 0.0015, p.y) * step(hz, p.y));

  // --- ground and grid
  vec3 palmCol = mix(uLand * 0.55, uSkyLo, 0.08);
  if (p.y < hz) {
    float depth = hz - p.y;                    // 0 at horizon
    float z = 0.12 / max(depth, 1e-4);         // distance into the scene
    vec3 ground = mix(mix(uLand, uSkyLo, 0.25), uLand, smoothstep(0.0, 0.25, depth));
    col = ground;
    vec2 w = vec2((p.x - sc.x) * z * 7.0, z * 1.6 + uScroll);
    vec2 gw = fwidth(w);
    vec2 gl = abs(fract(w - 0.5) - 0.5) / max(gw, 1e-4);
    float line = 1.0 - min(min(gl.x, gl.y), 1.0);
    // pulse travelling toward the viewer on onsets
    float pz = mix(8.0, 0.2, uWave);
    float pulse = uWave >= 0.0 ? exp(-abs(z - pz) * 1.4) * uWaveAmp : 0.0;
    float fade = smoothstep(0.0, 0.08, depth);
    float far2 = exp(-z * 0.12);
    col = mix(col, uLines, min(1.0, line * fade * (0.2 + 0.25 * uGrid + pulse * 0.5) * (0.35 + 0.65 * far2)));
    // the road: a darker lane running to the sun, its edge lines and centre dashes walking with the grid
    if (uRoad > 0.01) {
      float rx = abs(w.x);
      float lane = smoothstep(1.02 + gw.x, 1.02 - gw.x, rx);
      col = mix(col, ground * 0.62, lane * uRoad * 0.85);
      float edge = 1.0 - smoothstep(0.0, gw.x * 1.5, abs(rx - 0.96));
      col = mix(col, uLines, edge * fade * uRoad * 0.75 * (0.35 + 0.65 * far2));
      float dash = (1.0 - smoothstep(0.0, gw.x * 1.5, rx - 0.035)) * step(0.5, fract(w.y * 0.5));
      col = mix(col, mix(uLines, uSunCol, 0.5), dash * fade * uRoad * (0.35 + 0.65 * far2));
    }
    // sun reflection: a soft vertical smear on the ground
    float refl = exp(-abs(p.x - sc.x) * 9.0) * exp(-depth * 7.0) * 0.22;
    col += uSunCol * refl;
    // haze where the ground meets the sky
    col = mix(col, mix(uSkyLo, uSunCol, 0.25), exp(-depth * 40.0) * (0.5 + 0.3 * uHaze));
  }
  // palms framing the view, standing on the near ground and leaning in; the bass sways them a little
  if (uPalms > 0.01) {
    float aaP = fwidth(p.y) * 1.2;
    float sw = uSway;
    float d1 = palm(p, vec2(uAspect * 0.07, hz - 0.2), 0.5, 0.18, sw);
    float d2 = palm(p, vec2(uAspect * 0.19, hz - 0.08), 0.32, 0.1, sw * 0.8);
    float d3 = palm(p, vec2(uAspect * 0.94, hz - 0.16), 0.44, -0.2, -sw * 0.9);
    float dd = min(min(d1, d2), d3);
    if (uPalms < 0.5) dd = min(d1, d3);
    col = mix(col, palmCol, (1.0 - smoothstep(-aaP, aaP, dd)) * min(1.0, uPalms * 2.0));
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
  private meteor = -1; private meteorNext = 12; private mx = 0; private my = 0;
  private pal = palettes[0];
  private w = 1; private h = 1;
  constructor(private ctx: ArtContext) { this.p = ctx.program('horizon', FRAG); }
  resize(w: number, h: number) { this.w = w; this.h = h; }
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    // tempo walks the grid; energy leans on it
    const bpm = a.tempoConfidence > 0.3 ? a.tempo : 84;
    // the grid runs with the music and all but stops when it rests
    this.scroll += f.dt * (bpm / 60) * (0.06 + 0.5 * a.energySlow * lively) * f.motion;
    this.stripe += f.dt * (0.02 + 0.5 * a.energyFast * lively) * f.motion;
    this.pulse = env(this.pulse, a.bands[0] * 0.6 + a.bands[1] * 0.4, f.realDt, 0.08, 0.6);
    if (a.onset && a.onsetStrength > 0.15 && (this.wave < 0 || this.wave > 0.45)) { this.wave = 0; this.waveAmp = 0.35 + 0.6 * a.onsetStrength * f.shared.lively; }
    if (this.wave >= 0) { this.wave += f.realDt * 0.7; if (this.wave > 1) this.wave = -1; }
    this.lift = env(this.lift, a.bigMoment ? 1 : 0, f.realDt, 0.15, 3);
    // the sun sinks and rises again over a few minutes
    this.clock += f.dt;
    const sunY = (f.params.sunset ?? 0.5) * (-0.06 + 0.06 * Math.cos(this.clock * 0.02));
    // a shooting star every so often, a little sooner on a big moment
    this.meteorNext -= f.dt;
    if (this.meteor < 0 && (this.meteorNext <= 0 || (a.bigMoment && this.meteorNext < 15))) { this.meteor = 0; this.mx = f.aspect * (0.55 + 0.4 * Math.random()); this.my = 0.75 + 0.2 * Math.random(); this.meteorNext = 25 + Math.random() * 35; }
    if (this.meteor >= 0) { this.meteor += f.realDt / 1.1; if (this.meteor > 1) this.meteor = -1; }
    const c = this.pal.colors;
    this.p.use().f('uSunY', sunY).f('uClouds', f.params.clouds ?? 0.6).f('uMeteor', this.mx, this.my, Math.max(0, this.meteor), this.meteor >= 0 ? 1 : 0);
    this.p.use()
      .f('uRes', this.w, this.h).f('uAspect', f.aspect).f('uTime', f.time)
      .f('uScroll', this.scroll).f('uSunPulse', this.pulse * lively).f('uStripe', this.stripe)
      .f('uWave', this.wave).f('uWaveAmp', this.waveAmp * (1 - Math.max(0, this.wave)))
      .f('uPalms', f.params.palms ?? 0.7).f('uRoad', f.params.road ?? 0)
      .f('uSway', 0.03 * Math.sin(f.time * 0.5) + 0.015 * Math.sin(f.time * 1.3) + 0.04 * Math.min(1, a.kick * lively))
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
  blurb: 'An airbrushed dusk. The far range is the spectrum; the grid runs with the beat.',
  palettes,
  roles: ['Sky high', 'Sky low', 'Sun', 'Land', 'Lines'],
  tint: 2,
  controls: [
    { id: 'grid', label: 'Grid', hint: 'How strongly the grid lines show', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'sun', label: 'Sun', hint: 'Size of the sun', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'clouds', label: 'Clouds', hint: 'Long flat clouds drifting across the sun', min: 0, max: 1, step: 0.01, default: 0.6 },
    { id: 'palms', label: 'Palms', hint: 'Palm silhouettes framing the view (two, three, or none)', min: 0, max: 1, step: 0.01, default: 0.7 },
    { id: 'road', label: 'Road', hint: 'A road running to the sun across the grid', min: 0, max: 1, step: 0.01, default: 0 },
    { id: 'sunset', label: 'Sunset', hint: 'How far the sun sinks and rises over the minutes', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
    { id: 'haze', label: 'Haze', hint: 'Warm haze along the horizon', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.06, bloom: 0.05, vignette: 0.2, lift: [0.012, 0.008, 0.014], gain: [1, 0.98, 0.95], gamma: 1, saturation: 0.9 },
  ambientFps: 30,
  create: (ctx) => new Horizon(ctx),
  variants: [{ name: 'Faded print', palette: 'faded' }, { name: 'Desert noon', palette: 'desert', params: { clouds: 0.2, haze: 0.8 } }, { name: 'Teal hour', palette: 'teal', params: { grid: 0.9, clouds: 0.8 } }, { name: 'Mono', palette: 'mono', params: { sun: 0.9, clouds: 0, palms: 0 } }, { name: 'Outrun', palette: 'faded', params: { road: 1, palms: 1, grid: 0.7 } }, { name: 'Open plain', palette: 'teal', params: { palms: 0, road: 0, clouds: 0.4 } }],
};
