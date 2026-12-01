// Rain — a pond at night. Every hit in the music is a drop: low hits land as
// heavy drops near you, bright hits as small drops far out on the water (pitch
// is height), and loudness is a fine drizzle. The rings spread, cross and
// catch the moonlight, so you can watch the rhythm write itself on the water.

import { PRELUDE, Target, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { Rng } from '../lib/rng';

const MAXD = 16;

// The water is simulated in screen space (its texels are square on screen), and perspective is
// built into the wave equation itself: waves travel slower with distance and slower still in the
// vertical direction, so every ring is a flat ellipse that shrinks and flattens toward the far
// shore, exactly as a ring on a pond looks from a low bank.
const SIM = PRELUDE + `
uniform sampler2D uH;
uniform vec2 uTexel;
uniform float uDamp, uTexAsp;
uniform int uN;
uniform vec4 uDrop[${MAXD}];   // x, y (water uv: 0 near .. 1 far), radius, strength
float flat_(float v) { return mix(0.42, 0.07, pow(v, 0.7)); }
void main() {
  vec2 c = texture(uH, vUv).rg;
  float l = texture(uH, vUv - vec2(uTexel.x, 0.0)).r;
  float r = texture(uH, vUv + vec2(uTexel.x, 0.0)).r;
  float d = texture(uH, vUv - vec2(0.0, uTexel.y)).r;
  float u = texture(uH, vUv + vec2(0.0, uTexel.y)).r;
  float m = mix(1.0, 0.22, vUv.y);              // wave speed: slower in the distance
  float cx = 0.5 * m, cy = 0.5 * m * flat_(vUv.y);
  float h = (2.0 * c.r - c.g + cx * (l + r - 2.0 * c.r) + cy * (u + d - 2.0 * c.r)) * uDamp;
  for (int i = 0; i < uN + uZero_; i++) {
    vec4 D = uDrop[i];
    // a drop is a small flat ellipse on screen, smaller in the distance
    vec2 q = (vUv - D.xy) * vec2(1.0, uTexAsp);
    q /= D.z * (1.0 - 0.72 * D.y) * vec2(1.0, sqrt(flat_(D.y)));
    h -= D.w * exp(-dot(q, q));
  }
  fragColor = vec4(h, c.r, 0.0, 1.0);
}`;

const SHOW = PRELUDE + `
uniform sampler2D uH;
uniform vec2 uTexel;
uniform float uAspect, uTime, uMoonX, uRain;
uniform vec3 uDeep, uSky, uMoon, uMist;
const float HZ = 0.84;
float trees(float x) {
  // a far treeline: a soft ridge with the points of pines
  float h = 0.018 + 0.02 * fbm(vec2(x * 3.0, 1.3), 3);
  float pines = pow(vnoise(vec2(x * 55.0, 2.0)), 3.0) * 0.035 + pow(vnoise(vec2(x * 23.0, 5.0)), 4.0) * 0.03;
  return h + pines;
}
// screen → water plane: we look across the pond, so far water (top) is compressed
vec2 plane(vec2 uv) {
  float z = 1.0 / (1.0 - 0.8 * uv.y);           // 1 at the bottom .. 5 at the top
  return vec2(0.5 + (uv.x - 0.5) * z * 0.42, (z - 1.0) / 4.0);
}
vec3 rainLayer(vec2 uv, float cols, float rows, float speed, float amt, float seed) {
  vec2 p = vec2(uv.x * uAspect + uv.y * 0.12, uv.y);
  vec2 g = vec2(p.x * cols, p.y * rows + uTime * speed + seed);
  vec2 c = floor(g);
  float h = hash12(c + seed);
  float on = step(1.0 - amt, h);
  float x = abs(fract(g.x) - (0.2 + 0.6 * hash12(c + 7.0)));
  float y = fract(g.y + h * 3.0);
  float streak = smoothstep(0.07, 0.0, x) * smoothstep(0.0, 0.3, y) * smoothstep(0.75, 0.35, y);
  return mix(uMist, uMoon, 0.3) * streak * on;
}
vec3 rainStreaks(vec2 uv) {
  // falling rain in the air, in two depths (fine and far, longer and near); more of it when it's loud
  return rainLayer(uv, 140.0, 9.0, 11.0, 0.1 + uRain * 0.3, 0.0) * 0.1
       + rainLayer(uv, 55.0, 3.5, 7.5, 0.03 + uRain * 0.2, 17.0) * 0.14;
}
// clouds drifting across the sky, thicker in some places than others
float clouds(vec2 p) {
  float c = fbm(vec2(p.x * 1.3 - uTime * 0.018, p.y * 5.0 + 3.0), 4);
  c += 0.35 * fbm(vec2(p.x * 3.1 - uTime * 0.031, p.y * 9.0 - 1.0), 3);
  return smoothstep(0.55, 1.05, c);
}
void main() {
  if (vUv.y >= HZ) {
    // the sky above the far shore: the moon, a few stars, the treeline
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    vec3 col = mix(uMist * 0.9, uSky, smoothstep(HZ, 1.0, vUv.y));
    vec2 mc = vec2(uMoonX * uAspect, 0.935);
    float md = length(p - mc);
    float cl = clouds(p);
    vec2 sp = p * 260.0;
    col += step(0.998, hash12(floor(sp))) * (1.0 - smoothstep(0.05, 0.35, length(fract(sp) - 0.5))) * 0.35 * (1.0 - cl);
    col = mix(col, uMoon, smoothstep(0.024, 0.021, md) * (1.0 - 0.7 * cl));
    col += uMoon * exp(-max(md - 0.022, 0.0) * 30.0) * 0.18 * (1.0 - 0.5 * cl);
    // the clouds: dark bodies with moonlit edges where they pass near the moon
    vec3 cloudCol = mix(uSky * 0.75 + uMist * 0.15, uMoon * 0.55, exp(-md * 9.0) * 0.8);
    col = mix(col, cloudCol, cl * 0.85);
    float t = trees(vUv.x);
    col = mix(col, uDeep * 0.7, smoothstep(HZ + t + 0.0015, HZ + t - 0.0015, vUv.y));
    fragColor = vec4(col, 1.0);
    return;
  }
  vec2 wuv = vec2(vUv.x, vUv.y / HZ);
  vec2 pu = wuv;
  float hl = texture(uH, pu - vec2(uTexel.x, 0.0)).r, hr = texture(uH, pu + vec2(uTexel.x, 0.0)).r;
  float hd = texture(uH, pu - vec2(0.0, uTexel.y)).r, hu = texture(uH, pu + vec2(0.0, uTexel.y)).r;
  // the water's real slope: rings are squashed on screen, so their vertical slope is gentler in the world
  float fl = sqrt(mix(0.42, 0.07, pow(wuv.y, 0.7)));
  float persp = 1.0 / mix(1.0, 0.3, wuv.y);
  vec3 n = normalize(vec3((hl - hr) * 2.2 * persp, (hd - hu) * 2.2 * persp * fl, 1.0));
  // a gentle swell that never stops, so the moon's path glitters even between drops
  float sw = wuv.y * wuv.y;
  float zf = 1.0 / (1.0 - 0.85 * wuv.y);            // a rough depth, for the swell's scale
  n = normalize(n + vec3(sin(zf * 9.0 + pu.x * 30.0 / zf + uTime * 1.6) * 0.012 + sin(pu.x * 90.0 / zf - uTime * 2.3) * 0.006,
                         cos(zf * 14.0 - uTime * 1.9) * 0.01, 0.0) * sw);
  // camera low over the water looking toward the far shore
  vec3 v = normalize(vec3((vUv.x - 0.5) * uAspect * 0.6, 1.0, -mix(0.9, 0.12, wuv.y)));
  vec3 rd = reflect(v, n);
  vec3 md = normalize(vec3((uMoonX - 0.5) * 0.8, 1.0, 0.16));
  float mdot = max(dot(rd, md), 0.0);
  // the sky in the water: mist low, dark overhead; the moon a glade broken by ripples
  vec3 sky = mix(uMist, uSky, smoothstep(0.05, 0.6, rd.z));
  // the drifting clouds, mirrored
  float below0 = HZ - vUv.y;
  float clR = clouds(vec2(vUv.x * uAspect + n.x * 0.08, HZ + below0 * 0.55 + 0.02));
  sky = mix(sky, uSky * 0.8 + uMist * 0.1, clR * 0.6);
  float moon = (pow(mdot, 700.0) * 3.5 + pow(mdot, 40.0) * 0.05) * (1.0 - 0.6 * clouds(vec2(uMoonX * uAspect, 0.935)));
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(-v, n), 0.0), 4.0);
  vec3 col = mix(uDeep, sky, fres) + uMoon * moon * fres;
  // near ripples catch a soft light from behind the viewer, so low hits read too
  float slope = 1.0 - n.z;
  col += mix(uMist, uMoon, 0.35) * sqrt(clamp(slope / 0.05, 0.0, 1.0)) * (1.0 - wuv.y) * 0.16;
  // the treeline mirrored in the water, broken by the ripples
  float below = HZ - vUv.y;
  float tr = trees(vUv.x + n.x * 0.05);
  col = mix(col, uDeep * 0.55, smoothstep(tr * 1.1 + 0.002, tr * 1.1 - 0.002, below + n.y * 0.01) * 0.8);
  // mist sits on the far water
  float drift = fbm(vec2(vUv.x * 3.0 * uAspect - uTime * 0.04, wuv.y * 6.0), 3);
  col = mix(col, uMist * 0.8, smoothstep(0.7, 1.0, wuv.y) * (0.3 + 0.35 * drift));
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // deep water, sky, moon, mist
  { id: 'moon', name: 'Moonlit', colors: ['#05080c', '#1b2638', '#fff1d6', '#3a4658'], dark: true },
  { id: 'lantern', name: 'Lanterns', colors: ['#080605', '#2a1d18', '#ffb36b', '#4a3428'], dark: true },
  { id: 'dawn', name: 'Dawn', colors: ['#0b0d14', '#56506e', '#ffd6c2', '#9a8aa0'], dark: true },
  { id: 'jade', name: 'Jade pool', colors: ['#03100d', '#14352e', '#d9fff0', '#2a5248'], dark: true },
];

class Rain implements ArtworkInstance {
  private a!: Target; private b!: Target;
  private pSim: Program; private pShow: Program;
  private w = 0; private h = 0; private aspect = 1.6;
  private pal = palettes[0];
  private rng = new Rng();
  private drops = new Float32Array(MAXD * 4);
  private queue: number[][] = [];
  private kickPrev = 0; private snapPrev = 0;
  private drizzle = 0;
  private t = 0;
  constructor(private ctx: ArtContext) {
    this.pSim = ctx.program('rain.sim', SIM);
    this.pShow = ctx.program('rain.show', SHOW);
  }
  resize(w: number, h: number, pxPerCss: number) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.aspect = w / h;
    // the wave grid runs at a fixed physical scale so ripples look the same on any screen
    const k = Math.min(1, (this.ctx.preview ? 0.45 : 0.6) / Math.max(pxPerCss, 1e-3));
    // texels square on screen over the water (the lower 84% of the frame)
    const sw = Math.max(64, Math.round(w * k)), sh = Math.max(32, Math.round(h * 0.84 * k));
    this.texAsp = sh / sw;
    this.a?.dispose(); this.b?.dispose();
    this.a = new Target(this.ctx.gl, sw, sh, this.ctx.caps.floatRT);
    this.b = new Target(this.ctx.gl, sw, sh, this.ctx.caps.floatRT);
    this.a.clear(); this.b.clear();
  }
  setPalette(p: Palette) { this.pal = p; }
  /** y: 0 near .. 1 far (on the water plane). */
  private drop(y: number, size: number, strength: number) {
    this.queue.push([this.rng.range(0.03, 0.97), Math.min(0.97, y), size * 0.006, strength]);
  }
  private texAsp = 0.5;
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    this.t += f.dt;
    const lively = 0.4 + f.shared.lively * 1.2;
    const size = f.params.size ?? 0.5;
    // low hits: heavy drops in the foreground
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) this.drop(this.rng.range(0.02, 0.16), 1.2 + 0.8 * size, 0.25 + 0.25 * a.kick * lively);
    // bright hits: small drops far out
    const snapHit = a.snap > 0.35 && a.snap > this.snapPrev + 0.1;
    this.snapPrev = a.snap;
    if (snapHit) this.drop(this.rng.range(0.35, 0.7), 0.8 + 0.5 * size, 0.35 + 0.3 * a.snap * lively);
    // other notes land where their pitch puts them
    if (a.onset && !kickHit && !snapHit) this.drop(0.04 + 0.5 * a.centroid + this.rng.range(-0.04, 0.04), 1.0 + 0.8 * size, 0.25 + 0.35 * a.onsetStrength * lively);
    // loudness is a fine drizzle all over
    this.drizzle += f.dt * (0.5 + 22 * a.energyFast * a.energyFast * lively) * (f.params.drizzle ?? 0.5);
    while (this.drizzle >= 1) { this.drizzle -= 1; this.drop(this.rng.range(0.0, 0.8), 0.5, 0.08 + 0.08 * this.rng.next()); }

    // run the waves at a steady 60 steps per second
    const steps = Math.max(2, Math.min(6, Math.round(f.dt * 120)));
    const damp = 0.986 + 0.008 * (f.params.calm ?? 0.5);
    for (let s = 0; s < steps; s++) {
      const n = s === 0 ? Math.min(MAXD, this.queue.length) : 0;
      for (let i = 0; i < n; i++) this.drops.set(this.queue[i], i * 4);
      if (n) this.queue.splice(0, n);
      this.pSim.use().tex('uH', this.a.tex).f('uTexel', 1 / this.a.w, 1 / this.a.h).f('uTexAsp', this.texAsp)
        .f('uDamp', damp).i('uN', n);
      if (n) this.pSim.v4('uDrop', this.drops);
      blit(gl, this.b);
      const tmp = this.a; this.a = this.b; this.b = tmp;
    }
    const c = this.pal.colors.map(lin);
    this.pShow.use().tex('uH', this.a.tex).f('uTexel', 1 / this.a.w, 1 / this.a.h).f('uAspect', this.aspect)
      .f('uTime', this.t).f('uMoonX', 0.62).f('uRain', Math.min(1, f.audio.energyFast * (0.3 + (f.params.drizzle ?? 0.5))))
      .v3('uDeep', c[0]).v3('uSky', c[1]).v3('uMoon', c[2]).v3('uMist', c[3]);
    blit(gl, out);
  }
  dispose() { this.a?.dispose(); this.b?.dispose(); }
}

export const rain: ArtworkDef = {
  id: 'rain',
  name: 'Rain',
  collection: 'Landscape',
  blurb: 'A pond at night. Every hit is a drop: low hits near you, bright hits far out; loudness is the drizzle.',
  palettes,
  roles: ['Deep water', 'Sky', 'Moon', 'Mist'],
  tint: 2,
  controls: [
    { id: 'size', label: 'Drop size', hint: 'How big each drop is', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'drizzle', label: 'Drizzle', hint: 'How much fine rain loudness brings', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'calm', label: 'Calm water', hint: 'How long ripples last', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.08, vignette: 0.24, lift: [0.003, 0.004, 0.006], gain: [1, 1, 1], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Rain(ctx),
  variants: [{ name: 'Moonlit', palette: 'moon' }, { name: 'Lanterns', palette: 'lantern', params: { drizzle: 0.8 } }, { name: 'Dawn', palette: 'dawn', params: { size: 0.8, calm: 0.9 } }, { name: 'Jade pool', palette: 'jade', params: { drizzle: 0.2, calm: 0.2 } }],
};
