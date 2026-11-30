// Aurora — curtains of light over a still lake. Along the curtain, left to
// right, runs the spectrum from bass to treble: each part of the curtain rises
// and brightens with its band, so the sky plays the music like a keyboard.
// The curtains fold and drift slowly; the lake mirrors them.

import { PRELUDE, blit, type Program } from '../gl/core';
import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const CURTAIN = PRELUDE + `
uniform float uAspect, uTime, uGain;
uniform float uSpec[${SPEC_N}];
uniform vec3 uLow, uHigh;
float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)} - 0.001;
  int i = int(fx);
  float t = fx - float(i);
  return mix(uSpec[i], uSpec[min(i + 1, ${SPEC_N - 1})], t * t * (3.0 - 2.0 * t));
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float hz = 0.3;
  if (p.y < hz) { fragColor = vec4(0.0); return; }
  float acc = 0.0;
  vec3 col = vec3(0.0);
  // two curtains, the far one higher and fainter
  for (int c = 0; c < 2 + uZero_; c++) {
    float fc = float(c);
    // the curtain's foot: a slow fold across the sky
    float x = vUv.x;
    float foot = 0.47 + 0.1 * fc + 0.06 * sin(x * 5.0 + uTime * 0.11 + fc * 2.0) + 0.04 * (fbm(vec2(x * 3.0 + fc * 7.0, uTime * 0.05), 3) - 0.5);
    // which part of the spectrum this stretch of curtain plays
    float s = clamp(x + 0.03 * sin(uTime * 0.2 + fc), 0.0, 1.0);
    float v = spec(pow(s, 1.1));
    v = smoothstep(0.08, 0.95, v);
    float h = 0.025 + 0.42 * v * v;
    float above = p.y - foot;
    // bright, sharp lower edge; rays fade upward over the band's height
    float body = above > 0.0 ? exp(-above / max(h, 0.02)) : exp(above * 60.0) * 0.6;
    // vertical rays shimmer along the curtain
    float rays = 0.55 + 0.45 * vnoise(vec2(x * 140.0 + fc * 13.0, uTime * 0.6 + above * 2.0));
    rays *= 0.7 + 0.3 * vnoise(vec2(x * 23.0 - uTime * 0.3, fc));
    float e = body * rays * (0.06 + 1.5 * v * v) * (fc == 0.0 ? 1.0 : 0.5);
    // green low in the curtain, the high fringe toward the second colour
    vec3 cc = mix(uLow, uHigh, smoothstep(0.0, 0.25, above / (0.4 + h)));
    col += cc * e;
  }
  fragColor = vec4(col * uGain, 1.0);
}`;

const SHOW = PRELUDE + `
uniform sampler2D uSrc;
uniform vec3 uBg, uSky, uLand;
uniform float uAspect, uTime;
uniform float uExposure;
void main() {
  float hz = 0.3;
  vec2 uv = vUv;
  vec3 light;
  if (uv.y >= hz) light = texture(uSrc, uv).rgb;
  else {
    // the lake: a mirror, darkened and slightly stirred
    float d = hz - uv.y;
    vec2 m = vec2(uv.x + 0.0015 * sin(uv.y * 160.0 + uTime * 0.8) * (d * 6.0), hz + d * 1.15);
    light = texture(uSrc, m).rgb * 0.55 * (1.0 - d * 1.4);
  }
  vec2 p = vec2(uv.x * uAspect, uv.y);
  // night sky: deeper overhead, a little lighter near the horizon
  vec3 sky = mix(uSky, uBg, smoothstep(hz, 1.0, uv.y));
  // stars, sparser low down
  vec2 sp = p * 260.0;
  float st = step(0.9975, hash12(floor(sp))) * smoothstep(0.1, 0.5, length(fract(sp) - 0.5)) ;
  st = step(0.9975, hash12(floor(sp))) * (1.0 - smoothstep(0.05, 0.35, length(fract(sp) - 0.5)));
  sky += st * 0.5 * smoothstep(hz + 0.05, 0.8, uv.y);
  vec3 c = sky + light * uExposure;
  // a dark ridge on the far shore, and its reflection
  float yy = uv.y >= hz ? uv.y : hz + (hz - uv.y) * 1.15;
  float land = 0.0;
  if (yy < hz + 0.1) {
    float ridge = hz + 0.035 + 0.05 * fbm(vec2(p.x * 1.4, 3.0), 4) * smoothstep(0.0, 0.6, abs(uv.x - 0.42) * 2.0);
    land = smoothstep(ridge + 0.0015, ridge - 0.0015, yy);
  }
  c = mix(c, uLand, land * (uv.y >= hz ? 1.0 : 0.85));
  // spruces on the near shore frame the lake: a back row, hazier, and a front row
  float edgeL = smoothstep(0.34, 0.02, p.x), edgeR = smoothstep(uAspect - 0.34, uAspect - 0.02, p.x);
  float edge = max(edgeL, edgeR);
  float ground = smoothstep(0.03 + 0.02 * fbm(vec2(p.x * 4.0, 7.0), 2), 0.0, uv.y) * edge;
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
      float ty = (uv.y - 0.012) / th;                       // 0 at the foot .. 1 at the tip
      if (ty < 0.0 || ty > 1.0) continue;
      // tiers of drooping branches: each tier wide at its bottom, tucked in at its top
      float nt = 7.0 + floor(hash12(vec2(seed, 4.0)) * 4.0);
      float tier = fract(ty * nt);
      float cone = (1.0 - ty) * th * 0.3;
      float halfW = cone * (0.55 + 0.45 * (1.0 - tier)) + 0.0015;
      halfW *= 0.85 + 0.3 * vnoise(vec2(uv.y * 160.0, seed));   // ragged branch tips
      float trunk = step(ty, 0.12) * step(abs(p.x - cxp), 0.0016 + th * 0.012);
      float t = max(step(abs(p.x - cxp), halfW) * step(0.03, ty), trunk);
      if (row == 0) back = max(back, t); else front = max(front, t);
    }
  }
  c = mix(c, mix(uLand, sky, 0.35), max(back, ground * 0.0) * 0.9);
  c = mix(c, uLand * 0.55, max(front, ground));
  // highlights roll off softly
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
  constructor(ctx: ArtContext) {
    super(ctx, 'aurora', palettes[0], 64, SHOW);
    this.pCurtain = ctx.program('aurora.curtain', CURTAIN);
  }
  protected warp(f: Frame): Warp {
    const a = f.audio;
    // light lingers and rises a little, like a real curtain's afterglow
    return { zoom: 1, rot: 0, dx: 0, dy: 0.004 + 0.008 * a.energySlow, flow: 0.006, flowScale: 2, keep: this.keep(f), soften: 0.2, cx: this.aspect / 2, cy: 0.3 };
  }
  private keep(f: Frame) { return 0.002 + 0.05 * (f.params.glow ?? 0.5); }
  protected draw(f: Frame) {
    const a = f.audio;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.04, 0.25);
    const lively = 0.4 + f.shared.lively * 1.2;
    const lo = this.col(1), hi = this.col(2);
    this.pCurtain.use().f('uAspect', this.aspect).f('uTime', this.t * (0.6 + f.shared.speed * 0.4))
      .fv('uSpec', this.sm).f('uGain', (0.45 + 0.35 * lively) * (1 - Math.pow(this.keep(f), Math.max(f.dt, 1e-4))))
      .f('uLow', lo[0], lo[1], lo[2]).f('uHigh', hi[0], hi[1], hi[2]);
    blit(this.ctx.gl, this.fb.read);
    // now and then a bright hit sends a shooting star across the sky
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
      const hi = this.col(2);
      const fade = Math.sin(Math.PI * Math.max(0, m.life));
      this.line([x0, y0, this.px * 0.9, fade * 0.9, m.x, m.y, this.px * 1.2, fade], [1, 1, 1], hi, 0.9, 4, 0);
      if (m.life <= 0) this.meteor = null;
    }
  }
  protected bg(): [number, number, number] { return this.col(0); }
  // the show pass needs the sky and land colours too
  protected showExtra() {
    const sky = this.col(3), land = this.col(4);
    this.pShow.f('uSky', sky[0], sky[1], sky[2]).f('uLand', land[0], land[1], land[2]).f('uAspect', this.aspect).f('uTime', this.t);
  }
}

export const aurora: ArtworkDef = {
  id: 'aurora',
  name: 'Aurora',
  collection: 'Cosmos',
  blurb: 'Curtains of light over a still lake. Left to right the curtain is the spectrum: each band rises and glows as it plays.',
  palettes,
  roles: ['Zenith', 'Curtain', 'Fringe', 'Horizon', 'Land'],
  tint: 1,
  controls: [
    { id: 'glow', label: 'Afterglow', hint: 'How long the light lingers', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.05, bloom: 0.1, vignette: 0.2, lift: [0.002, 0.003, 0.005], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Aurora(ctx),
  variants: [{ name: 'Boreal', palette: 'boreal' }, { name: 'Rose', palette: 'rose', params: { glow: 0.8 } }, { name: 'Ice', palette: 'ice', params: { glow: 0.3 } }, { name: 'Ember', palette: 'ember', params: { glow: 0.6 } }],
};
