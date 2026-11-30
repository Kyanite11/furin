// Corona — a total eclipse in four atmospheric forms: classic Totality rays,
// Diamond Ring bead with diffraction cross, Magnetic Dipole polar streamers,
// and an outer Ice Halo ring. The spectrum shapes the corona around the limb;
// beats throw rose prominences.

import { PRELUDE, blit, type Program } from '../gl/core';
import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const MAXP = 6;

const RAYS = PRELUDE + `
uniform float uAspect, uTime, uGain, uR;
uniform int uStyle;
uniform float uSpec[${SPEC_N}];
uniform vec4 uProm[${MAXP}];     // angle, life (0..1), size, seed
uniform vec3 uCorona, uRose;
float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)};
  int i = min(int(fx), ${SPEC_N - 2});
  float t = clamp(fx - float(i), 0.0, 1.0);
  return mix(uSpec[i], uSpec[i + 1], t * t * (3.0 - 2.0 * t));
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y) - vec2(uAspect * 0.5, 0.5);
  float r = length(p);
  float a = atan(p.y, p.x);
  float m = clamp(1.0 - abs(mod(a + 1.5708, 6.2832) - 3.1416) / 3.1416, 0.0, 1.0);   // 0 bottom .. 1 top
  float v = spec(pow(max(m, 1e-5), 1.1));
  float reach = 0.03 + 0.32 * v * v;
  float d = max(r - uR, 0.0);

  // Style-specific coronal architecture
  float rays = 0.45 + 0.55 * vnoise(vec2(a * 70.0, d * 6.0 - uTime * 0.2)) * vnoise(vec2(a * 23.0 + 4.0, d * 2.0));
  if (uStyle == 2) {
    // Magnetic dipole: sweeping equatorial wings + fine polar plumes
    float ca = abs(cos(a));
    float sa = abs(sin(a));
    float wing = pow(max(ca, 1e-4), 1.6);
    float plume = sa * sa * sa * (0.4 + 0.6 * vnoise(vec2(a * 110.0, d * 8.0)));
    reach *= (0.55 + 1.15 * wing + 0.35 * plume);
    rays *= (0.7 + 0.7 * wing + 0.5 * plume);
  }
  float cor = exp(-d / max(reach, 0.01)) * rays * (0.25 + 1.2 * v) * step(uR, r);
  vec3 col = uCorona * cor;
  // Bright thin inner corona right at the limb
  col += uCorona * exp(-d * 90.0) * 0.62 * step(uR, r);

  if (uStyle == 1) {
    // Diamond Ring: brilliant luminous bead at upper-right limb with delicate 4-point diffraction spikes
    float beadA = 0.65 + 0.06 * sin(uTime * 0.12);
    vec2 bp = vec2(cos(beadA), sin(beadA)) * (uR + 0.002);
    vec2 dp = p - bp;
    float bd = length(dp);
    float bead = exp(-bd * 55.0) * 1.45 + exp(-bd * 14.0) * 0.35;
    float sp1 = exp(-abs(dp.x) * 140.0) * exp(-abs(dp.y) * 6.5);
    float sp2 = exp(-abs(dp.y) * 140.0) * exp(-abs(dp.x) * 6.5);
    float sp3 = exp(-abs(dp.x + dp.y) * 110.0) * exp(-abs(dp.x - dp.y) * 9.0) * 0.5;
    float sp4 = exp(-abs(dp.x - dp.y) * 110.0) * exp(-abs(dp.x + dp.y) * 9.0) * 0.5;
    col += mix(uCorona, vec3(1.0), 0.55) * (bead + (sp1 + sp2 + sp3 + sp4) * (0.45 + 0.65 * v));
  }

  if (uStyle == 3) {
    // Outer atmospheric 22-degree ice halo ring modulated by the spectrum
    float haloR = uR * 2.15 + 0.035 * v;
    float hd = abs(r - haloR);
    float hd1 = hd / 0.011;
    float hd2 = hd / 0.045;
    float ring = exp(-(hd1 * hd1)) * (0.28 + 0.95 * v);
    float outerSoft = exp(-(hd2 * hd2)) * 0.16;
    col += mix(uCorona, uRose, 0.35) * (ring + outerSoft);
  }

  // Prominences: rose arcs thrown up on the beat
  for (int i = 0; i < ${MAXP}; i++) {
    vec4 P = uProm[i];
    if (P.y <= 0.0) continue;
    float da = abs(mod(a - P.x + 3.1416, 6.2832) - 3.1416) * r;
    float h = P.z * (1.0 - P.y * 0.3);
    float dw = da / (0.012 + 0.01 * P.z * 8.0);
    float arc = exp(-(dw * dw)) * exp(-d / max(h, 0.003)) * step(uR, r);
    col += uRose * arc * P.y * 1.45;
  }
  fragColor = vec4(max(col * uGain, vec3(0.0)), 1.0);
}`;

const SHOW = PRELUDE + `
uniform sampler2D uSrc;
uniform vec3 uBg, uSky;
uniform float uAspect, uR, uExposure, uTime;
uniform vec3 uRoseC;
vec3 starLayer(vec2 q, float scale, float thr, float size, float seed) {
  vec2 sp = q * scale;
  vec2 cell = floor(sp);
  float h = hash12(cell + seed);
  if (h < thr) return vec3(0.0);
  vec2 o = vec2(hash12(cell + seed + 7.0), hash12(cell + seed + 13.0)) - 0.5;
  float d = length(fract(sp) - 0.5 - o * 0.6);
  float tw = 0.65 + 0.35 * sin(uTime * (0.5 + h * 1.5) + h * 60.0);
  vec3 tint = mix(vec3(1.0, 0.86, 0.72), vec3(0.75, 0.85, 1.0), hash12(cell + seed + 3.0));
  return tint * (1.0 - smoothstep(0.0, size, d)) * tw;
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y) - vec2(uAspect * 0.5, 0.5);
  float r = length(p);
  vec3 sky = mix(uSky, uBg, smoothstep(-0.5, 0.5, p.y));
  float rot = uTime * 0.004;
  vec2 q = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * p;
  float bdAxis = dot(q, normalize(vec2(0.45, 1.0))) / 0.16;
  float band = exp(-(bdAxis * bdAxis));
  float dust = fbm(q * 5.0 + 3.0, 5);
  sky += mix(uSky, vec3(0.75, 0.72, 0.85), 0.5) * band * smoothstep(0.35, 0.75, dust) * 0.09;
  sky += starLayer(q, 380.0, 0.9975, 0.12, 0.0) * 0.35 * (1.0 + band * 2.0);
  sky += starLayer(q, 160.0, 0.996, 0.16, 50.0) * 0.5;
  sky += starLayer(q, 60.0, 0.993, 0.11, 90.0) * 0.8;
  vec2 v1 = vec2(-0.42, 0.21), v2 = vec2(0.37, -0.16);
  sky += vec3(1.0, 0.95, 0.85) * exp(-length(p - v1) * 260.0) * 1.6 + vec3(1.0, 0.95, 0.85) * exp(-length(p - v1) * 30.0) * 0.04;
  sky += uRoseC * exp(-length(p - v2) * 300.0) * 1.1;
  vec3 c = sky + texture(uSrc, vUv).rgb * uExposure;
  float disc = smoothstep(uR + 0.0015, uR - 0.0015, r);
  c = mix(c, uBg * 0.6, disc);
  c = c / (1.0 + max(c - 0.75, 0.0) * 0.9);
  fragColor = vec4(c, 1.0);
}`;

const palettes: Palette[] = [
  // zenith, corona, prominence, horizon glow
  { id: 'totality', name: 'Totality', colors: ['#03040a', '#f3ecff', '#ff6f8e', '#1b2440'], dark: true },
  { id: 'gold', name: 'Gold', colors: ['#060403', '#ffd9a0', '#ff5a3c', '#2a1c12'], dark: true },
  { id: 'ice', name: 'Ice', colors: ['#020509', '#cdeaff', '#9d7bff', '#0e2236'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#07040a', '#ffd6e6', '#ff8a5c', '#2a1430'], dark: true },
];

class Corona extends FlowArt {
  private pRays: Program;
  private sm = new Float32Array(SPEC_N);
  private prom = new Float32Array(MAXP * 4);
  private kickPrev = 0;
  private lastR = 0.145;
  constructor(ctx: ArtContext) {
    super(ctx, 'corona', palettes[0], 64, SHOW);
    this.pRays = ctx.program('corona.rays', RAYS);
  }
  private R(f: Frame) { return 0.11 + 0.06 * (f.params.size ?? 0.5); }
  private keep(f: Frame) { return 0.002 + 0.06 * (f.params.trail ?? 0.5); }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    const style = Math.round(f.params.style ?? 0);
    return {
      zoom: 1.04 + 0.08 * a.energySlow,
      rot: style === 2 ? 0.005 : 0.015,
      swirl: style === 0 ? 0.06 : 0,
      dx: 0, dy: 0, flow: 0.004, flowScale: 3, keep: this.keep(f), soften: 0.15,
    };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.04, 0.25);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) {
      for (let i = 0; i < MAXP; i++) if (this.prom[i * 4 + 1] <= 0) {
        this.prom.set([Math.random() * Math.PI * 2, 1, 0.01 + 0.032 * a.kick * lively, Math.random()], i * 4);
        break;
      }
    }
    for (let i = 0; i < MAXP; i++) {
      const o = i * 4;
      if (this.prom[o + 1] > 0) this.prom[o + 1] = Math.max(0, this.prom[o + 1] - f.realDt / 1.6);
    }
    const c1 = this.col(1), c2 = this.col(2);
    const gain = (0.5 + 0.4 * lively) * (1 - Math.pow(this.keep(f), Math.max(f.dt, 1e-4)));
    this.pRays.use().f('uAspect', this.aspect).f('uTime', this.t).f('uGain', gain).f('uR', this.R(f))
      .i('uStyle', Math.round(f.params.style ?? 0))
      .fv('uSpec', this.sm).v4('uProm', this.prom)
      .f('uCorona', c1[0], c1[1], c1[2]).f('uRose', c2[0], c2[1], c2[2]);
    blit(this.ctx.gl, this.fb.read);
  }
  protected showExtra() {
    const sky = this.col(3);
    this.pShow.f('uSky', sky[0], sky[1], sky[2]).f('uAspect', this.aspect).f('uR', this.lastR).f('uTime', this.t).f('uRoseC', 1, 0.75, 0.6);
  }
  render(f: Frame, out: import('../gl/core').Target) {
    this.lastR = this.R(f);
    super.render(f, out);
  }
}

export const corona: ArtworkDef = {
  id: 'corona',
  name: 'Corona',
  collection: 'Cosmos',
  blurb: 'A total eclipse in four forms: full totality, diamond ring, magnetic dipole plumes or an outer ice halo. Beats throw rose prominences.',
  palettes,
  roles: ['Zenith', 'Corona', 'Prominences', 'Horizon'],
  tint: 2,
  controls: [
    { id: 'style', label: 'Phase', hint: 'Form of the eclipse corona', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Totality', 'Diamond ring', 'Dipole', 'Ice halo'][Math.round(v)] ?? '' },
    { id: 'size', label: 'Size', hint: 'Size of the eclipsed sun', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long the light lingers as it drifts out', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.12, vignette: 0.22, lift: [0.002, 0.002, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Corona(ctx),
  variants: [
    { name: 'Totality', params: { style: 0, size: 0.5, trail: 0.5 }, palette: 'totality' },
    { name: 'Diamond ring', params: { style: 1, size: 0.58, trail: 0.65 }, palette: 'gold' },
    { name: 'Magnetic dipole', params: { style: 2, size: 0.42, trail: 0.72 }, palette: 'rose' },
    { name: 'Ice halo', params: { style: 3, size: 0.38, trail: 0.48 }, palette: 'ice' },
    { name: 'Large totality', params: { style: 0, size: 0.85, trail: 0.35 }, palette: 'gold' },
  ],
};
