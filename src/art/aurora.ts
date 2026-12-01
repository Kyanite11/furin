// Aurora — curtains of light over a still lake, fjord peaks, open sea or
// overhead arctic crown. Along each curtain runs the spectrum from bass to
// treble; the curtains fold and drift slowly while the water mirrors them.

import { PRELUDE, blit, type Program } from '../gl/core';
import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const CURTAIN = PRELUDE + `
uniform float uAspect, uTime, uGain;
uniform int uCurtains, uScene;
uniform float uSpec[${SPEC_N}];
uniform vec3 uLow, uHigh;
float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)};
  int i = min(int(fx), ${SPEC_N - 2});
  float t = clamp(fx - float(i), 0.0, 1.0);
  return mix(uSpec[i], uSpec[i + 1], t * t * (3.0 - 2.0 * t));
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float hz = uScene == 3 ? 0.0 : 0.3;
  if (p.y < hz) { fragColor = vec4(0.0); return; }
  vec3 col = vec3(0.0);

  if (uScene == 3) {
    // Overhead Arctic Crown: aurora rays radiating outward from the magnetic zenith
    vec2 center = vec2(uAspect * 0.5, 0.78);
    vec2 dp = p - center;
    float r = length(dp);
    float ang = atan(dp.y, dp.x);
    float m = clamp(abs(mod(ang + 1.5708, 6.2832) - 3.1416) / 3.1416, 0.0, 1.0);
    float v = smoothstep(0.06, 0.95, spec(pow(max(m, 1e-5), 1.1)));
    for (int c = 0; c < 4 + uZero_; c++) {
      if (c >= uCurtains) break;
      float fc = float(c);
      float arcR = 0.14 + 0.14 * fc + 0.06 * sin(ang * 3.0 + uTime * 0.14 + fc * 1.9);
      float d = r - arcR;
      float h = 0.04 + 0.28 * v * v;
      float body = d > 0.0 ? exp(-d / max(h, 0.02)) : exp(d * 38.0) * 0.5;
      float rays = 0.5 + 0.5 * vnoise(vec2(ang * 48.0 + fc * 11.0, r * 5.0 - uTime * 0.35));
      float e = body * rays * (0.07 + 1.45 * v * v) * (1.0 - fc * 0.18);
      vec3 cc = mix(uLow, uHigh, smoothstep(0.0, 0.28, max(d, 0.0) / (0.3 + h)));
      col += cc * e;
    }
    fragColor = vec4(col * uGain, 1.0);
    return;
  }

  for (int c = 0; c < 4 + uZero_; c++) {
    if (c >= uCurtains) break;
    float fc = float(c);
    float x = vUv.x;
    float foot = 0.44 + 0.085 * fc + 0.06 * sin(x * (4.5 + fc * 1.2) + uTime * (0.11 + fc * 0.02) + fc * 2.1)
               + 0.04 * (fbm(vec2(x * 3.0 + fc * 7.0, uTime * 0.05), 3) - 0.5);
    float s = clamp(x + 0.03 * sin(uTime * 0.2 + fc), 0.0, 1.0);
    float v = spec(pow(max(s, 1e-5), 1.1));
    v = smoothstep(0.08, 0.95, v);
    float h = 0.025 + 0.40 * v * v;
    float above = p.y - foot;
    float body = above > 0.0 ? exp(-above / max(h, 0.02)) : exp(above * 60.0) * 0.6;
    float rays = 0.55 + 0.45 * vnoise(vec2(x * 140.0 + fc * 13.0, uTime * 0.6 + above * 2.0));
    rays *= 0.7 + 0.3 * vnoise(vec2(x * 23.0 - uTime * 0.3, fc));
    float weight = 1.0 / (1.0 + fc * 0.55);
    float e = body * rays * (0.06 + 1.5 * v * v) * weight;
    vec3 cc = mix(uLow, uHigh, smoothstep(0.0, 0.25, above / (0.4 + h)));
    col += cc * e;
  }
  fragColor = vec4(col * uGain, 1.0);
}`;

const SHOW = PRELUDE + `
uniform sampler2D uSrc;
uniform vec3 uBg, uSky, uLand;
uniform float uAspect, uTime, uExposure;
uniform int uScene;
void main() {
  float hz = uScene == 3 ? 0.0 : 0.3;
  vec2 uv = vUv;
  vec3 light;
  if (uScene == 3 || uv.y >= hz) light = texture(uSrc, uv).rgb;
  else {
    float d = hz - uv.y;
    vec2 m = vec2(uv.x + 0.0015 * sin(uv.y * 160.0 + uTime * 0.8) * (d * 6.0), hz + d * 1.15);
    light = texture(uSrc, m).rgb * (uScene == 1 ? 0.68 : 0.55) * (1.0 - d * 1.35);
  }
  vec2 p = vec2(uv.x * uAspect, uv.y);
  vec3 sky = mix(uSky, uBg, smoothstep(hz, 1.0, uv.y));
  vec2 sp = p * 260.0;
  float st = step(0.9975, hash12(floor(sp))) * (1.0 - smoothstep(0.05, 0.35, length(fract(sp) - 0.5)));
  sky += st * 0.55 * smoothstep(hz + 0.05, 0.8, uv.y);
  vec3 c = sky + light * uExposure;

  if (uScene == 3) {
    // Overhead crown: silhouette ring of dark pines only along the very bottom rim
    float rim = smoothstep(0.06 + 0.04 * fbm(vec2(p.x * 5.0, 2.0), 3), 0.0, uv.y);
    c = mix(c, uLand * 0.6, rim);
    c = c / (1.0 + max(c - 0.7, 0.0) * 0.9);
    fragColor = vec4(c, 1.0);
    return;
  }

  float yy = uv.y >= hz ? uv.y : hz + (hz - uv.y) * 1.15;
  float land = 0.0;
  if (uScene == 0) {
    // Soft distant shore ridge
    if (yy < hz + 0.1) {
      float ridge = hz + 0.035 + 0.05 * fbm(vec2(p.x * 1.4, 3.0), 4) * smoothstep(0.0, 0.6, abs(uv.x - 0.42) * 2.0);
      land = smoothstep(ridge + 0.0015, ridge - 0.0015, yy);
    }
  } else if (uScene == 2) {
    // Dramatic alpine fjord peaks framing a central water channel
    if (yy < hz + 0.28) {
      float valley = smoothstep(0.04, 0.52, abs(uv.x - 0.5));
      float peak = hz + 0.015 + valley * (0.14 + 0.11 * fbm(vec2(p.x * 2.2, 5.0), 4));
      land = smoothstep(peak + 0.0015, peak - 0.0015, yy);
    }
  } else {
    // Open sea: just a crisp dark horizon line
    land = smoothstep(0.003, 0.0, abs(uv.y - hz)) * 0.35;
  }
  c = mix(c, uLand, land * (uv.y >= hz ? 1.0 : 0.85));

  if (uScene == 0) {
    // Spruces on the near shore framing the lake
    float edgeL = smoothstep(0.34, 0.02, p.x), edgeR = smoothstep(uAspect - 0.34, uAspect - 0.02, p.x);
    float edge = max(edgeL, edgeR);
    // a low bank of land under each stand of trees, sloping down into the lake
    float bank = max(smoothstep(0.46, 0.0, p.x), smoothstep(uAspect - 0.46, uAspect, p.x));
    bank = bank * bank * (0.052 + 0.02 * fbm(vec2(p.x * 4.0, 7.0), 2));
    float aaB = fwidth(uv.y) * 1.2;
    float ground = smoothstep(bank + aaB, bank - aaB, uv.y) * step(0.002, bank);
    // the faintest sheen where the water meets the bank
    c += sky * 0.1 * exp(-abs(uv.y - bank) * 420.0) * step(0.006, bank) * step(bank, uv.y);
    float back = 0.0, front = 0.0;
    for (int row = 0; row < 2; row++) {
      float dens = row == 0 ? 26.0 : 15.0;
      float hmax = row == 0 ? 0.16 : 0.3;
      float cellf = floor(p.x * dens);
      for (int k = -1; k <= 1; k++) {
        float cell = cellf + float(k);
        float seed = cell + float(row) * 57.0;
        float cxp = (cell + 0.25 + 0.5 * hash12(vec2(seed, 3.0))) / dens;
        float e = max(smoothstep(0.34, 0.02, cxp), smoothstep(uAspect - 0.34, uAspect - 0.02, cxp));
        float th = (0.35 + 0.65 * hash12(vec2(seed, 9.0))) * hmax * e;
        if (th < 0.02) continue;
        float tb = max(smoothstep(0.46, 0.0, cxp), smoothstep(uAspect - 0.46, uAspect, cxp));
        float ty = (uv.y - tb * tb * 0.045 + 0.004) / th;
        if (ty < 0.0 || ty > 1.0) continue;
        float nt = 7.0 + floor(hash12(vec2(seed, 4.0)) * 4.0);
        float tier = fract(ty * nt);
        float cone = (1.0 - ty) * th * 0.3;
        float halfW = cone * (0.55 + 0.45 * (1.0 - tier)) + 0.0015;
        halfW *= 0.85 + 0.3 * vnoise(vec2(uv.y * 160.0, seed));
        float trunk = step(ty, 0.12) * step(abs(p.x - cxp), 0.0016 + th * 0.012);
        float t = max(step(abs(p.x - cxp), halfW) * step(0.03, ty), trunk);
        if (row == 0) back = max(back, t); else front = max(front, t);
      }
    }
    c = mix(c, mix(uLand, sky, 0.35), back * 0.9);
    // the bank is a touch lighter at its top edge, so it reads as ground rather than more forest
    vec3 earth = mix(uLand * 0.45, uLand * 0.85 + sky * 0.07, smoothstep(0.0, max(bank, 1e-3), uv.y));
    c = mix(c, earth, ground);
    c = mix(c, uLand * 0.55, front);
  }
  c = c / (1.0 + max(c - 0.7, 0.0) * 0.9);
  fragColor = vec4(c, 1.0);
}`;

const palettes: Palette[] = [
  // background (zenith), low curtain, high fringe, horizon sky, land
  { id: 'boreal', name: 'Boreal', colors: ['#03050a', '#4dffa6', '#b46bff', '#0b1420', '#020304'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#06040a', '#ff7aa8', '#ffd27a', '#1a0f1c', '#030203'], dark: true },
  { id: 'ice', name: 'Ice', colors: ['#03060b', '#7fe7ff', '#e6f3ff', '#0b1726', '#020305'], dark: true },
  { id: 'ember', name: 'Ember', colors: ['#070404', '#ffb057', '#ff4d6d', '#1b0d0a', '#030202'], dark: true },
];

class Aurora extends FlowArt {
  private pCurtain: Program;
  private sm = new Float32Array(SPEC_N);
  private meteor: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
  private snapPrev = 0;
  private meteorCool = 0;
  private lastScene = 0;
  constructor(ctx: ArtContext) {
    super(ctx, 'aurora', palettes[0], 64, SHOW);
    this.pCurtain = ctx.program('aurora.curtain', CURTAIN);
  }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    const scene = Math.round(f.params.scene ?? 0);
    return {
      zoom: scene === 3 ? 1.03 : 1,
      rot: scene === 3 ? 0.015 : 0,
      dx: 0,
      dy: scene === 3 ? 0 : 0.004 + 0.008 * a.energySlow,
      flow: 0.006, flowScale: 2, keep: this.keep(f), soften: 0.2,
      cx: this.aspect / 2, cy: scene === 3 ? 0.78 : 0.3,
    };
  }
  private keep(f: Frame) { return 0.002 + 0.05 * (f.params.glow ?? 0.5); }
  protected draw(f: Frame) {
    const a = f.audio;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.04, 0.25);
    const lively = 0.4 + f.shared.lively * 1.2;
    const lo = this.col(1), hi = this.col(2);
    const curtains = Math.max(1, Math.min(4, Math.round(f.params.curtains ?? 2)));
    const scene = Math.round(f.params.scene ?? 0);
    this.lastScene = scene;
    this.pCurtain.use().f('uAspect', this.aspect).f('uTime', this.t * (0.6 + f.shared.speed * 0.4))
      .i('uCurtains', curtains).i('uScene', scene)
      .fv('uSpec', this.sm).f('uGain', (0.45 + 0.35 * lively) * (1 - Math.pow(this.keep(f), Math.max(f.dt, 1e-4))))
      .f('uLow', lo[0], lo[1], lo[2]).f('uHigh', hi[0], hi[1], hi[2]);
    blit(this.ctx.gl, this.fb.read);
    const snapHit = a.snap > 0.45 && a.snap > this.snapPrev + 0.15;
    this.snapPrev = a.snap;
    this.meteorCool -= f.realDt;
    if (snapHit && !this.meteor && this.meteorCool <= 0 && Math.random() < 0.35) {
      const left = Math.random() < 0.5;
      this.meteor = { x: this.aspect * (left ? 0.15 + 0.3 * Math.random() : 0.55 + 0.3 * Math.random()), y: 0.85 + 0.1 * Math.random(), vx: (left ? 1 : -1) * (0.5 + 0.3 * Math.random()), vy: -0.25 - 0.15 * Math.random(), life: 1 };
      this.meteorCool = 6;
    }
    const m = this.meteor;
    if (m) {
      const x0 = m.x, y0 = m.y;
      m.x += m.vx * f.realDt; m.y += m.vy * f.realDt; m.life -= f.realDt / 0.9;
      const hiC = this.col(2);
      const fade = Math.sin(Math.PI * Math.max(0, m.life));
      this.line([x0, y0, this.px * 0.9, fade * 0.9, m.x, m.y, this.px * 1.2, fade], [1, 1, 1], hiC, 0.9, 4, 0);
      if (m.life <= 0) this.meteor = null;
    }
  }
  protected bg(): [number, number, number] { return this.col(0); }
  protected showExtra() {
    const sky = this.col(3), land = this.col(4);
    this.pShow.f('uSky', sky[0], sky[1], sky[2]).f('uLand', land[0], land[1], land[2])
      .f('uAspect', this.aspect).f('uTime', this.t).i('uScene', this.lastScene);
  }
}

export const aurora: ArtworkDef = {
  id: 'aurora',
  name: 'Aurora',
  collection: 'Landscape',
  blurb: 'Curtains of light over a spruce lake, alpine fjord, open sea or overhead arctic crown. Each band of the spectrum rises and glows as it plays.',
  palettes,
  roles: ['Zenith', 'Curtain', 'Fringe', 'Horizon', 'Land'],
  tint: 1,
  controls: [
    { id: 'scene', label: 'Vantage', hint: 'Landscape framing and sky perspective', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Spruce lake', 'Open sea', 'Fjord', 'Overhead crown'][Math.round(v)] ?? '', group: 'camera' },
    { id: 'curtains', label: 'Curtains', hint: 'How many ribbon layers drape the sky', min: 1, max: 4, step: 1, default: 2, format: (v) => String(Math.round(v)) },
    { id: 'glow', label: 'Afterglow', hint: 'How long the light lingers', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.05, bloom: 0.1, vignette: 0.2, lift: [0.002, 0.003, 0.005], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Aurora(ctx),
  variants: [
    { name: 'Boreal lake', params: { scene: 0, curtains: 2, glow: 0.5 }, palette: 'boreal' },
    { name: 'Fjord peaks', params: { scene: 2, curtains: 3, glow: 0.65 }, palette: 'ice' },
    { name: 'Open sea', params: { scene: 1, curtains: 2, glow: 0.75 }, palette: 'rose' },
    { name: 'Arctic crown', params: { scene: 3, curtains: 3, glow: 0.6 }, palette: 'boreal' },
    { name: 'Ember ridge', params: { scene: 2, curtains: 4, glow: 0.55 }, palette: 'ember' },
  ],
};
