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
uniform float uSpec[24];  // spectrum, bass at the centre of the skyline
uniform float uKick;      // low hit envelope
uniform float uSnap;      // bright hit envelope
uniform float uEnergy;

// smooth spectrum lookup: x 0..1 → bar value (Catmull-free, cosine blend)
float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * 22.999;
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
  float g = pow(clamp(t + wob, 0.0, 1.0), 0.75);
  col = mix(uSkyLo, uSkyHi, g);
  // a band of warm haze hugging the horizon
  col = mix(col, mix(uSkyLo, uSunCol, 0.35), exp(-max(p.y - hz, 0.0) * 18.0) * (0.35 + 0.4 * uHaze));
  // faint stars, high up only
  vec2 sp = p * 140.0;
  float star = step(0.9985, hash12(floor(sp))) * smoothstep(0.45, 0.85, t) * smoothstep(0.42, 0.05, length(fract(sp) - 0.5));
  star *= 0.5 + 0.5 * sin(uTime * (1.0 + hash12(floor(sp) + 3.0) * 2.0) + hash12(floor(sp)) * 6.28);
  col += star * (0.3 + 0.9 * uSnap) * smoothstep(0.35, 0.0, length(uSkyHi));

  // --- sun: flat disc, horizontal cuts growing toward the horizon
  vec2 sc = vec2(uAspect * 0.5, hz + 0.16);
  float R = (0.2 + 0.05 * uSun) * (1.0 + 0.035 * uSunPulse + 0.05 * uKick);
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
  float glow = exp(-max(d - R, 0.0) * (9.0 - 3.0 * uEnergy)) * (0.1 + 0.18 * uLift + 0.12 * uEnergy + 0.2 * uKick);
  col += mix(uSunCol, uSkyLo, 0.4) * glow * step(hz, p.y);
  col = mix(col, sunCol, disc * step(hz, p.y));

  // --- ridges: two flat layers, the far one lost in haze
  // the far range is the music: a mirrored spectrum, bass under the sun,
  // treble out to the edges, carved into the ridge so it stays a landscape
  float sx = abs(p.x - sc.x) / (uAspect * 0.5);
  float sxx = pow(sx, 0.8);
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
    col = mix(col, uLines, min(1.0, line * fade * (0.18 + 0.25 * uGrid + pulse + 0.55 * uKick + 0.2 * uEnergy) * (0.35 + 0.65 * far2)));
    // sun reflection: a soft vertical smear on the ground
    float refl = exp(-abs(p.x - sc.x) * (9.0 - 4.0 * uEnergy)) * exp(-depth * 7.0) * (0.18 + 0.25 * uEnergy + 0.3 * uKick);
    col += uSunCol * refl;
    // haze where the ground meets the sky
    col = mix(col, mix(uSkyLo, uSunCol, 0.25), exp(-depth * 40.0) * (0.5 + 0.3 * uHaze));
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
    this.scroll += f.dt * (bpm / 60) * (0.04 + 0.8 * a.energyFast * lively + 0.6 * a.kick) * f.motion;
    this.stripe += f.dt * (0.02 + 0.5 * a.energyFast * lively) * f.motion;
    this.pulse = env(this.pulse, a.bands[0] * 0.6 + a.bands[1] * 0.4, f.realDt, 0.08, 0.6);
    if (a.onset && a.onsetStrength > 0.15 && (this.wave < 0 || this.wave > 0.45)) { this.wave = 0; this.waveAmp = 0.35 + 0.6 * a.onsetStrength * f.shared.lively; }
    if (this.wave >= 0) { this.wave += f.realDt * 0.7; if (this.wave > 1) this.wave = -1; }
    this.lift = env(this.lift, a.bigMoment ? 1 : 0, f.realDt, 0.15, 3);
    const c = this.pal.colors;
    this.p.use()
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
  collection: 'Retro-future',
  blurb: 'An airbrushed dusk. The far range is the spectrum; the grid runs with the beat.',
  palettes,
  roles: ['Sky high', 'Sky low', 'Sun', 'Land', 'Lines'],
  tint: 2,
  controls: [
    { id: 'grid', label: 'Grid', hint: 'How strongly the grid lines show', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'sun', label: 'Sun', hint: 'Size of the sun', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'haze', label: 'Haze', hint: 'Warm haze along the horizon', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { pulse: 0.7, grain: 0.06, bloom: 0.05, vignette: 0.2, lift: [0.012, 0.008, 0.014], gain: [1, 0.98, 0.95], gamma: 1, saturation: 0.9 },
  ambientFps: 30,
  create: (ctx) => new Horizon(ctx),
};
