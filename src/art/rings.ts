// Rings — a ringed planet whose rings are the spectrum: bass on the innermost
// ringlets, treble on the outermost. Each ringlet glows with its band; every
// beat sends a density wave rippling outward through the rings. The planet
// turns slowly; its shadow falls across the rings.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const MAXW = 6;

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uTilt, uSpin, uZoom, uRoll;
uniform vec2 uPan;
uniform vec4 uMoons;   // two moons: angle, radius ; angle, radius
uniform float uSpec[${SPEC_N}];
uniform float uWave[${MAXW}];   // radius of each travelling wave (0 = none)
uniform vec3 uSpace, uPlanet, uBand, uRingLo, uRingHi, uSun;
float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)} - 0.001;
  int i = int(fx);
  float t = fx - float(i);
  return mix(uSpec[i], uSpec[min(i + 1, ${SPEC_N - 1})], t * t * (3.0 - 2.0 * t));
}
// rings in their own plane: r in planet radii; returns colour (rgb) and opacity (a)
vec4 ringAt(float r) {
  float r0 = 1.35, r1 = 2.55;
  if (r < r0 || r > r1) return vec4(0.0);
  float u = (r - r0) / (r1 - r0);                 // 0 inner (bass) .. 1 outer (treble)
  float v = spec(u);
  // fine ringlets and a couple of gaps give it structure even when quiet
  float fine = 0.55 + 0.45 * vnoise(vec2(r * 90.0, 1.7)) * vnoise(vec2(r * 23.0, 4.1));
  float gap = smoothstep(0.0, 0.012, abs(u - 0.62)) * smoothstep(0.0, 0.006, abs(u - 0.31));
  float edge = smoothstep(0.0, 0.02, u) * smoothstep(1.0, 0.97, u);
  // density waves from the beat
  float w = 0.0;
  for (int i = 0; i < ${MAXW}; i++) {
    float wr = uWave[i];
    if (wr <= 0.0) continue;
    float d = r - wr;
    w += exp(-d * d * 260.0) * (0.6 + 0.4 * sin(d * 120.0)) * smoothstep(r1 + 0.2, r0, wr);
  }
  float dens = fine * gap * edge * (0.1 + 1.4 * v * v + 0.8 * w);
  vec3 col = mix(uRingLo, uRingHi, u) * (0.3 + 1.3 * v) + uSun * w * 0.4;
  return vec4(col * dens, clamp(dens * 1.4, 0.0, 0.95));
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 c = vec2(uAspect * 0.5, 0.5) + uPan;
  float R = 0.19 * uZoom;
  vec2 q = (p - c) / R;                          // in planet radii
  // a slight roll of the whole system
  float roll = uRoll;
  q = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * q;
  vec3 col = uSpace;
  // stars
  vec2 sp = (p - uPan * 0.35) * 300.0;   // stars move a little with the camera (parallax)
  col += step(0.9985, hash12(floor(sp))) * (1.0 - smoothstep(0.05, 0.35, length(fract(sp) - 0.5))) * 0.55;
  col += uBand * 0.03 * exp(-length(q) * 0.5);
  // ring plane coordinates: the ring is a tilted disc, so y is foreshortened
  // the camera may pass through the ring plane: keep the sign, never divide by zero
  float st0 = sin(uTilt);
  float st = sign(st0 + 1e-6) * max(abs(st0), 0.035);
  vec2 rp = vec2(q.x, q.y / st);
  float r = length(rp);
  vec4 ring = ringAt(r);
  // the planet's shadow across the rings (sun from the upper left)
  vec2 sunDir = normalize(vec2(-0.8, 0.45));
  float along = dot(rp, -sunDir);
  float perp = abs(rp.x * sunDir.y - rp.y * sunDir.x);
  float inShadow = step(0.0, along) * (1.0 - smoothstep(0.97, 1.03, perp));
  ring.rgb *= 1.0 - 0.85 * inShadow;
  bool front = q.y / st < 0.0;                    // the near half of the ring passes in front
  float pd = length(q);
  // back half of the ring, behind the planet
  if (!front) col = mix(col, ring.rgb / max(ring.a, 1e-3), ring.a);
  if (pd < 1.0) {
    // the planet: a lit sphere with soft bands
    float z = sqrt(1.0 - pd * pd);
    vec3 n = vec3(q, z);
    vec3 L = normalize(vec3(-0.8, 0.45, 0.55));
    float lam = max(dot(n, L), 0.0);
    float lat = q.y + 0.05 * sin(q.x * 3.0 + uSpin);
    float bands = 0.5 + 0.5 * sin(lat * 16.0 + vnoise(vec2(q.x * 2.0 + uSpin, lat * 8.0)) * 2.0);
    vec3 surf = mix(uPlanet, uBand, bands * 0.6);
    vec3 pc = surf * (0.04 + 1.05 * lam) + uSun * pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 24.0) * 0.08;
    // the ring's shadow on the planet: a dark band where the ring blocks the sun
    float limb = smoothstep(1.0, 0.985, pd);
    col = mix(col, pc, limb);
  }
  if (front) col = mix(col, ring.rgb / max(ring.a, 1e-3), ring.a);
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // space, planet, planet bands, inner ring, outer ring, sunlight
  { id: 'sand', name: 'Sandstone', colors: ['#05060a', '#c9a77c', '#8a6a4a', '#e8c79a', '#9fb4d8', '#fff2dc'], dark: true },
  { id: 'ice', name: 'Ice giant', colors: ['#03060a', '#7fb2c9', '#3f6f8a', '#cfe6f2', '#8fa0ff', '#eef8ff'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#07050a', '#c98a8a', '#7a4a5a', '#f2c4b0', '#c9a0ff', '#fff0e6'], dark: true },
  { id: 'mono', name: 'Silver', colors: ['#050505', '#a8a49c', '#5e5b55', '#e6e1d6', '#b8b4ab', '#ffffff'], dark: true },
];

class Rings implements ArtworkInstance {
  private p: Program;
  private sm = new Float32Array(SPEC_N);
  private waves = new Float32Array(MAXW);
  private kickPrev = 0;
  private spin = 0;
  private cam = 0;
  private moon = [0.4, 2.1];
  private pal = palettes[0];
  constructor(private ctx: ArtContext) { this.p = ctx.program('rings', FRAG); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.18);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) {
      const free = this.waves.findIndex((w) => w <= 0);
      if (free >= 0) this.waves[free] = 1.3;
    }
    for (let i = 0; i < MAXW; i++) {
      if (this.waves[i] <= 0) continue;
      this.waves[i] += f.dt * (0.55 + 0.6 * a.energySlow);
      if (this.waves[i] > 2.8) this.waves[i] = 0;
    }
    this.spin += f.dt * 0.03;
    // the camera breathes: a slow drift in, out and around over tens of seconds
    this.cam += f.dt;
    // a slow orbit: in and out, rolling, drifting across the frame, and (with Orbit
    // up) rising over the rings and dipping below them through the ring plane
    const orbit = f.params.orbit ?? 0.5;
    const zoom = 1 + (0.08 + 0.18 * orbit) * Math.sin(this.cam * 0.05) + 0.04 * Math.sin(this.cam * 0.021 + 1);
    const roll = -0.18 + (0.06 + 0.4 * orbit) * Math.sin(this.cam * 0.031);
    const panX = orbit * 0.12 * f.aspect * Math.sin(this.cam * 0.017 + 2), panY = orbit * 0.06 * Math.sin(this.cam * 0.023);
    this.moon[0] += f.dt * (0.08 + 0.12 * a.energySlow);
    this.moon[1] += f.dt * (0.05 + 0.08 * a.energySlow);
    const c = this.pal.colors.map(lin);
    const base = 0.2 + 0.25 * (f.params.tilt ?? 0.5);
    const tilt = base * (1 - orbit) * (1 + 0.12 * Math.sin(this.cam * 0.083 + 2)) + orbit * (base * 0.4 + 0.55 * Math.sin(this.cam * 0.027));
    this.p.use().f('uAspect', f.aspect).f('uTime', f.time).f('uTilt', tilt).f('uSpin', this.spin).f('uZoom', zoom).f('uRoll', roll).f('uPan', panX, panY).f('uMoons', this.moon[0], 3.3, this.moon[1], 4.3)
      .fv('uSpec', this.sm).fv('uWave', this.waves)
      .v3('uSpace', c[0]).v3('uPlanet', c[1]).v3('uBand', c[2]).v3('uRingLo', c[3]).v3('uRingHi', c[4]).v3('uSun', c[5]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const rings: ArtworkDef = {
  id: 'rings',
  name: 'Rings',
  collection: 'Cosmos',
  blurb: 'A ringed planet whose rings are the spectrum: bass on the inner ringlets, treble on the outer. Beats ripple outward.',
  palettes,
  roles: ['Space', 'Planet', 'Bands', 'Inner ring', 'Outer ring', 'Sunlight'],
  tint: 3,
  controls: [
    { id: 'orbit', label: 'Orbit', hint: 'How far the camera wanders around the planet, even through the ring plane', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
    { id: 'tilt', label: 'Tilt', group: 'camera', hint: 'How open the rings are to you', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.05, bloom: 0.08, vignette: 0.22, lift: [0.003, 0.003, 0.005], gain: [1, 1, 1], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Rings(ctx),
  variants: [{ name: 'Sandstone', palette: 'sand' }, { name: 'Ice giant', palette: 'ice', params: { orbit: 0.9 } }, { name: 'Edge-on', palette: 'mono', params: { orbit: 0, tilt: 0.05 } }, { name: 'From above', palette: 'rose', params: { orbit: 0.2, tilt: 1 } }],
};
