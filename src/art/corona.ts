// Corona — a total eclipse. Around the black disc of the moon, the sun's
// corona streams out in fine rays; how far each part reaches is the spectrum,
// bass below and treble above. Beats throw small rose prominences from the
// rim. The light drifts outward and turns slowly, as it does in long exposures.

import { PRELUDE, blit, type Program } from '../gl/core';
import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const MAXP = 6;

const RAYS = PRELUDE + `
uniform float uAspect, uTime, uGain, uR;
uniform float uSpec[${SPEC_N}];
uniform vec4 uProm[${MAXP}];     // angle, life (0..1), size, seed
uniform vec3 uCorona, uRose;
float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)} - 0.001;
  int i = int(fx);
  float t = fx - float(i);
  return mix(uSpec[i], uSpec[min(i + 1, ${SPEC_N - 1})], t * t * (3.0 - 2.0 * t));
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y) - vec2(uAspect * 0.5, 0.5);
  float r = length(p);
  float a = atan(p.y, p.x);
  // around the disc: bass at the bottom rising through the mids to the highs at the top
  float m = 1.0 - abs(mod(a + 1.5708, 6.2832) - 3.1416) / 3.1416;   // 0 bottom .. 1 top
  float v = spec(pow(m, 1.1));
  float reach = 0.03 + 0.32 * v * v;
  float d = max(r - uR, 0.0);
  // fine rays, combed outward
  float rays = 0.45 + 0.55 * vnoise(vec2(a * 70.0, d * 6.0 - uTime * 0.2)) * vnoise(vec2(a * 23.0 + 4.0, d * 2.0));
  float cor = exp(-d / reach) * rays * (0.25 + 1.2 * v) * step(uR, r);
  vec3 col = uCorona * cor;
  // the inner corona: a bright thin ring right at the limb
  col += uCorona * exp(-d * 90.0) * 0.6 * step(uR, r);
  // prominences: rose arcs thrown up on the beat
  for (int i = 0; i < ${MAXP}; i++) {
    vec4 P = uProm[i];
    if (P.y <= 0.0) continue;
    float da = abs(mod(a - P.x + 3.1416, 6.2832) - 3.1416) * r;
    float h = P.z * (1.0 - P.y * 0.3);
    float arc = exp(-pow(da / (0.012 + 0.01 * P.z * 8.0), 2.0)) * exp(-d / max(h, 0.003)) * step(uR, r);
    col += uRose * arc * P.y * 1.4;
  }
  fragColor = vec4(col * uGain, 1.0);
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
  // a little colour: warm and cool stars
  vec3 tint = mix(vec3(1.0, 0.86, 0.72), vec3(0.75, 0.85, 1.0), hash12(cell + seed + 3.0));
  return tint * (1.0 - smoothstep(0.0, size, d)) * tw;
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y) - vec2(uAspect * 0.5, 0.5);
  float r = length(p);
  // a deep twilight sky, brighter low on the horizon as during totality
  vec3 sky = mix(uSky, uBg, smoothstep(-0.5, 0.5, p.y));
  // the sky turns very slowly
  float rot = uTime * 0.004;
  vec2 q = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * p;
  // a faint Milky Way: a diagonal band of mottled light and dust
  float band = exp(-pow(dot(q, normalize(vec2(0.45, 1.0))) / 0.16, 2.0));
  float dust = fbm(q * 5.0 + 3.0, 5);
  sky += mix(uSky, vec3(0.75, 0.72, 0.85), 0.5) * band * smoothstep(0.35, 0.75, dust) * 0.09;
  sky += starLayer(q, 380.0, 0.9975, 0.12, 0.0) * 0.35 * (1.0 + band * 2.0);
  sky += starLayer(q, 160.0, 0.996, 0.16, 50.0) * 0.5;
  sky += starLayer(q, 60.0, 0.993, 0.11, 90.0) * 0.8;
  // two bright planets near the sun, as during a real totality
  vec2 v1 = vec2(-0.42, 0.21), v2 = vec2(0.37, -0.16);
  sky += vec3(1.0, 0.95, 0.85) * exp(-length(p - v1) * 260.0) * 1.6 + vec3(1.0, 0.95, 0.85) * exp(-length(p - v1) * 30.0) * 0.04;
  sky += uRoseC * exp(-length(p - v2) * 300.0) * 1.1;
  vec3 c = sky + texture(uSrc, vUv).rgb * uExposure;
  // the moon: perfectly black, with the faintest earthshine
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
  constructor(ctx: ArtContext) {
    super(ctx, 'corona', palettes[0], 64, SHOW);
    this.pRays = ctx.program('corona.rays', RAYS);
  }
  private R(f: Frame) { return 0.12 + 0.05 * (f.params.size ?? 0.5); }
  private keep(f: Frame) { return 0.002 + 0.05 * (f.params.trail ?? 0.5); }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    return { zoom: 1.04 + 0.08 * a.energySlow, rot: 0.015, dx: 0, dy: 0, flow: 0.004, flowScale: 3, keep: this.keep(f), soften: 0.15 };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.04, 0.25);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) {
      for (let i = 0; i < MAXP; i++) if (this.prom[i * 4 + 1] <= 0) {
        this.prom.set([Math.random() * Math.PI * 2, 1, 0.01 + 0.03 * a.kick * lively, Math.random()], i * 4);
        break;
      }
    }
    for (let i = 0; i < MAXP; i++) {
      const o = i * 4;
      if (this.prom[o + 1] > 0) this.prom[o + 1] = Math.max(0, this.prom[o + 1] - f.realDt / 1.6);
    }
    const c1 = this.col(1), c2 = this.col(2);
    // brightness per frame chosen so the trail settles at a steady level
    const gain = (0.5 + 0.4 * lively) * (1 - Math.pow(this.keep(f), Math.max(f.dt, 1e-4)));
    this.pRays.use().f('uAspect', this.aspect).f('uTime', this.t).f('uGain', gain).f('uR', this.R(f))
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
  private lastR = 0.145;
}

export const corona: ArtworkDef = {
  id: 'corona',
  name: 'Corona',
  collection: 'Cosmos',
  blurb: 'A total eclipse. The corona reaches as far as each band plays, bass below, treble above; beats throw rose prominences from the rim.',
  palettes,
  roles: ['Zenith', 'Corona', 'Prominences', 'Horizon'],
  tint: 2,
  controls: [
    { id: 'size', label: 'Size', hint: 'Size of the eclipsed sun', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long the light lingers as it drifts out', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.12, vignette: 0.22, lift: [0.002, 0.002, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Corona(ctx),
  variants: [{ name: 'Totality', palette: 'totality' }, { name: 'Gold', palette: 'gold', params: { size: 0.3, trail: 0.8 } }, { name: 'Ice', palette: 'ice', params: { size: 0.8 } }, { name: 'Rose', palette: 'rose', params: { trail: 0.2 } }],
};
