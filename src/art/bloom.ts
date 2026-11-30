// Bloom — illustrated flowers like a gouache botanical plate. They open with
// musical phrases and close in quiet; strong moments loosen petals that drift
// away on the wind. Cherry, peony or lotus.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { Instances, QUAD_VERT_HEAD, blendAlpha, blendOff } from './lib/gfx';
import { Rng, clamp, noise1 } from '../lib/rng';
import { env } from '../audio/features';

const PETAL_GLSL = `
// local petal coords: u along the petal from its base (0..1), v across (-1..1 at the widest)
float petalShape(float u, float v, float type, float ruffle, float seed) {
  float w;
  if (type < 0.5) {        // cherry: rounded with a notch at the tip
    w = pow(max(sin(3.14159 * clamp(u * 0.92, 0.0, 1.0)), 0.0), 0.55) * (0.75 + 0.25 * u);
    float notch = smoothstep(0.14, 0.0, abs(v)) * smoothstep(0.86, 1.0, u) * 0.18;
    u += notch;
  } else if (type < 1.5) { // peony: broad, ruffled edge
    w = pow(max(sin(3.14159 * clamp(u, 0.0, 1.0)), 0.0), 0.45);
    w *= 1.0 + ruffle * 0.12 * (sin(v * 9.0 + seed * 7.0) * 0.5 + sin(v * 4.3 + seed * 13.0) * 0.35);
  } else {                 // lotus: long and pointed
    w = pow(max(sin(3.14159 * clamp(u, 0.0, 1.0)), 0.0), 0.8) * (1.0 - 0.35 * u);
  }
  // outside the petal's length: clearly outside (rounded ends)
  float ends = min(u, 1.0 - u);
  return min(w - abs(v), ends * 2.0);   // > 0 inside
}
`;

const FRAG = PRELUDE + PETAL_GLSL + `
uniform float uAspect, uPx, uTime;
uniform vec4 uF[3];   // x, y, radius, rotation
uniform vec4 uG[3];   // open 0..1, type, petals, tremble
uniform int uCount;
uniform vec3 uBg, uPetal, uPetalTip, uCenter, uStem, uDeep;
uniform float uBranch;

vec4 over(vec4 top, vec4 under) { return vec4(top.rgb * top.a + under.rgb * under.a * (1.0 - top.a), top.a + under.a * (1.0 - top.a)); }

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 q = gl_FragCoord.xy / uPx;
  vec3 pt = vec3(vnoise(q * 0.09) * 0.7 + vnoise(q * 0.03) * 0.3, 0.0, vnoise(q * 0.6));
  // ground: soft, slightly uneven gouache wash
  vec3 bg = uBg * (0.93 + 0.1 * fbm(p * 2.0, 3)) * (0.985 + 0.03 * pt.r);
  float shadow = 0.0;
  vec4 acc = vec4(0.0);
  float aa = fwidth(p.y) * 1.2;
  // branch (cherry): a dark, slightly knotted line from the first flower to the frame edge
  if (uBranch > 0.5 && uCount > 0) {
    vec2 a = uF[0].xy, b = vec2(uF[0].x < uAspect * 0.5 ? -0.1 : uAspect + 0.1, uF[0].y + 0.35);
    vec2 ba = b - a;
    float t = clamp(dot(p - a, ba) / dot(ba, ba), 0.0, 1.0);
    float bend = sin(t * 3.0) * 0.04;
    vec2 cp = a + ba * t + vec2(-ba.y, ba.x) * bend / length(ba);
    float r = mix(0.006, 0.016, t) * (1.0 + 0.25 * vnoise(vec2(t * 30.0, 1.0)));
    float d = length(p - cp) - r;
    float m = smoothstep(aa, -aa, d);
    vec3 bc = uStem * (0.8 + 0.4 * vnoise(p * 80.0));
    acc = over(vec4(bc, m), acc);
    shadow = max(shadow, smoothstep(0.03, 0.0, d) * 0.25);
  }
  for (int f = 0; f < uCount + uZero_; f++) {
    vec4 F = uF[f], G = uG[f];
    vec2 c = F.xy;
    float R = F.z;
    float open = G.x;
    float type = G.y;
    float n = G.z;
    vec2 d0 = p - c;
    d0.y /= 0.8;   // seen slightly from the side
    float dist = length(d0);
    // leaves behind peony and lotus
    if (type > 0.5) {
      for (int k = 0; k < 2 + uZero_; k++) {
        float la = (type > 1.5 ? -1.9 : -2.3) + float(k) * (type > 1.5 ? 3.5 : 1.9) + F.w * 0.1;
        vec2 ld = vec2(cos(la), sin(la));
        vec2 lp = vec2(dot(d0, ld), dot(d0, vec2(-ld.y, ld.x)));
        float LL = R * 1.55, LW = LL * 0.3;
        float lsd = petalShape(lp.x / LL, lp.y / LW, 2.0, 0.0, float(k)) * LW;
        float lm = smoothstep(-aa, aa, lsd);
        // leaf: darker at the edge, a pale midrib and side veins
        float lu = lp.x / LL, lv = lp.y / LW;
        vec3 lc = mix(uStem * 0.75, uStem * 1.3, smoothstep(0.0, 1.0, lu)) * (0.95 + 0.05 * sin(lp.x * 140.0) * sin(lp.y * 90.0));
        lc = mix(lc, lc * 0.78, smoothstep(0.0, LW * 0.25, -lsd + LW * 0.25) * 0.0 + smoothstep(LW * 0.2, 0.0, lsd) * 0.6);
        lc = mix(lc, lc * 1.35 + 0.02, smoothstep(0.006, 0.0, abs(lp.y)) * step(0.02, lu));
        float sv = smoothstep(0.08, 0.0, abs(fract((lu - abs(lv) * 0.35) * 7.0) - 0.5)) * smoothstep(0.05, 0.3, abs(lv)) * 0.5;
        lc = mix(lc, lc * 1.18, sv * step(0.05, lu));
        acc = over(vec4(lc, lm), acc);
      }
    }
    if (dist > R * 1.25) { shadow = max(shadow, smoothstep(R * 1.5, R * 0.9, dist) * 0.18); continue; }
    int rings = type > 0.5 && type < 1.5 ? 3 : (type > 1.5 ? 2 : 1);
    for (int ring = 0; ring < rings + uZero_; ring++) {
      float rk = float(ring);
      float ringScale = 1.0 - rk * 0.24;
      float L = R * ringScale * mix(0.45, 1.0, open);
      float W = L * (type < 0.5 ? 0.5 : (type < 1.5 ? 0.55 : 0.32)) * mix(0.7, 1.0, open);
      float rot = F.w + rk * 0.45;
      int np = int(n) + (ring > 0 ? -1 : 0);
      for (int i = 0; i < np + uZero_; i++) {
        float fi = float(i);
        float seed = fi * 1.618 + rk * 3.7 + float(f) * 9.1;
        float a = rot + fi * 6.2831 / float(np) + (fract(sin(seed) * 43758.5) - 0.5) * 0.25 + sin(uTime * 3.0 + seed) * G.w * 0.05;
        vec2 dir = vec2(cos(a), sin(a));
        // closed flowers cup inward: petals shorten and lean toward the centre
        vec2 lp = vec2(dot(d0, dir), dot(d0, vec2(-dir.y, dir.x)));
        float u = lp.x / L;
        float v = lp.y / W;
        float sd = petalShape(u, v, type, 1.0, seed) * W;
        float m = smoothstep(-aa, aa, sd);
        // contact shadow: each petal darkens what lies just beneath its edge
        float cs = smoothstep(W * 0.16, 0.0, -sd) * (1.0 - m);
        acc.rgb *= 1.0 - 0.22 * cs * acc.a;
        if (m <= 0.0) continue;
        // gouache shading: deep at the base, lighter to the tip, a darker rim and fine veins
        vec3 col = mix(uDeep, uPetal, smoothstep(0.0, 0.35, u));
        col = mix(col, uPetalTip, smoothstep(0.45, 1.0, u) * 0.8);
        col *= 0.92 + 0.08 * (1.0 - rk * 0.3);
        float vein = (0.5 + 0.5 * sin(v * 11.0 + sin(u * 6.0 + seed) * 1.5)) * smoothstep(0.1, 0.5, u) * (1.0 - u);
        col *= 1.0 - 0.05 * vein;
        // translucent, lighter edges; each petal its own slightly different tone
        float rim = smoothstep(0.0, W * 0.12, sd);
        col = mix(mix(col, uPetalTip, 0.45), col, rim);
        col *= 0.94 + 0.1 * fract(sin(seed * 12.9) * 4375.5);
        col *= 0.97 + 0.06 * hash12(floor(lp * 520.0) + seed);
        acc = over(vec4(col, m), acc);
      }
    }
    // centre: a soft disc and a ring of stamens
    float cr = R * (type > 1.5 ? 0.16 : 0.1) * mix(0.8, 1.0, open);
    float cm = smoothstep(cr + aa, cr - aa, dist);
    vec3 cc = mix(uCenter * 0.7, uCenter, vnoise(d0 * 400.0));
    if (type > 1.5) cc = mix(uCenter, uPetal, 0.3) * (0.9 + 0.2 * step(0.5, fract(atan(d0.y, d0.x) * 3.0)));
    acc = over(vec4(cc, cm), acc);
    float ang = atan(d0.y, d0.x);
    float st = smoothstep(0.75, 1.0, cos(ang * 14.0 + float(f))) * smoothstep(cr * 2.4, cr * 1.6, dist) * step(cr, dist) * open * step(type, 1.5);
    acc = over(vec4(uCenter * 0.6, st * 0.8), acc);
    float tip = smoothstep(0.004, 0.0, abs(dist - cr * 2.3)) * step(0.82, cos(ang * 14.0 + float(f))) * open * step(type, 1.5);
    acc = over(vec4(uCenter, tip), acc);
    shadow = max(shadow, smoothstep(R * 1.3, R * 0.6, dist) * 0.22);
  }
  vec3 col = bg * (1.0 - shadow * 0.35);
  col = mix(col, acc.rgb / max(acc.a, 1e-4), acc.a);
  fragColor = vec4(col, 1.0);
}`;

// drifting petals
const PVERT = QUAD_VERT_HEAD + `
out vec2 vL; out vec4 vD;
void main() {
  vec2 c = cornerOf(gl_VertexID);
  // aA: x, y, size, rot ; aB: flip, shade, alpha, type
  float s = aA.z;
  vec2 dir = vec2(cos(aA.w), sin(aA.w));
  vec2 nrm = vec2(-dir.y, dir.x);
  float flip = aB.x;
  vec2 pos = aA.xy + dir * c.x * s + nrm * c.y * s * 0.6 * flip;
  vL = c; vD = aB;
  gl_Position = toClip(pos);
}`;
const PFRAG = PRELUDE.replace('in vec2 vUv;', 'in vec2 vL;\nin vec4 vD;') + PETAL_GLSL + `
uniform vec3 uPetal, uPetalTip, uDeep;
void main() {
  float u = vL.x * 0.5 + 0.5;
  float sd = petalShape(u, vL.y / 0.95, vD.w, 1.0, 3.0);
  float m = smoothstep(-0.03, 0.03, sd);
  vec3 col = mix(mix(uDeep, uPetal, smoothstep(0.0, 0.35, u)), uPetalTip, smoothstep(0.5, 1.0, u) * 0.7) * vD.y;
  fragColor = vec4(col, m * vD.z);
}`;

const palettes: Palette[] = [
  // ground, petal, petal tip, centre, stem, deep
  { id: 'sakura', name: 'Sakura', colors: ['#ece6dc', '#efc2c8', '#fbecec', '#c98b4a', '#3f2f2a', '#d68b9a'] },
  { id: 'peony', name: 'Peony', colors: ['#e9e2d6', '#c95f6f', '#f0b7b9', '#e3b04f', '#4a5a3f', '#8e2c3f'] },
  { id: 'lotus', name: 'Lotus pond', colors: ['#24302f', '#ecc6cc', '#fbf1ef', '#e2c15f', '#2f4a3c', '#c97f92'], dark: true },
  { id: 'night', name: 'Night garden', colors: ['#16161d', '#d8d2e6', '#f6f2fb', '#c8a65a', '#2d2b38', '#8e86a8'], dark: true },
];

interface FlowerS { x: number; y: number; r: number; rot: number; open: number; lag: number; tremble: number }
interface PetalP { x: number; y: number; vx: number; vy: number; rot: number; spin: number; flip: number; fs: number; s: number; shade: number; life: number }

class Bloom implements ArtworkInstance {
  private p: Program; private pp: Program;
  private inst: Instances;
  private flowers: FlowerS[] = [];
  private petals: PetalP[] = [];
  private rng = new Rng();
  private pal = palettes[0];
  private px = 1; private aspect = 1.6;
  private ua = new Float32Array(12); private ub = new Float32Array(12);
  private type = -1;
  private t = 0;
  private kickPrev = 0;
  constructor(private ctx: ArtContext) {
    this.p = ctx.program('bloom', FRAG);
    this.pp = ctx.program('bloom.petal', PFRAG, PVERT);
    this.inst = new Instances(ctx.gl, 80, 2);
  }
  private side = 0;
  resize(w: number, h: number, pxPerCss: number) {
    this.px = pxPerCss;
    const A = w / h;
    // quality steps resize the target every few seconds: keep the composition
    const moved = Math.abs(A - this.aspect) / this.aspect > 0.04;
    this.aspect = A;
    if (this.type < 0 || moved) this.layout(this.type < 0 ? 0 : this.type);
  }
  setPalette(p: Palette) { this.pal = p; }
  private layout(type: number) {
    this.type = type;
    const A = this.aspect, r = this.rng;
    if (!this.side) this.side = r.sign();
    const side = this.side;
    const cx = A * (0.5 + side * 0.16);
    if (type === 0) {
      // a small spray of cherry blossoms on a branch
      this.flowers = [
        { x: cx, y: 0.55, r: 0.16, rot: r.next() * 6, open: 0.5, lag: 0, tremble: 0 },
        { x: cx + side * 0.2, y: 0.68, r: 0.11, rot: r.next() * 6, open: 0.5, lag: 0.6, tremble: 0 },
        { x: cx - side * 0.12, y: 0.36, r: 0.09, rot: r.next() * 6, open: 0.5, lag: 1.2, tremble: 0 },
      ];
    } else if (type === 1) {
      this.flowers = [
        { x: cx, y: 0.48, r: 0.3, rot: r.next() * 6, open: 0.5, lag: 0, tremble: 0 },
        { x: cx - side * 0.42, y: 0.24, r: 0.12, rot: r.next() * 6, open: 0.3, lag: 1.5, tremble: 0 },
      ];
    } else {
      this.flowers = [
        { x: cx, y: 0.5, r: 0.27, rot: Math.PI / 2, open: 0.5, lag: 0, tremble: 0 },
        { x: cx - side * 0.45, y: 0.32, r: 0.13, rot: Math.PI / 2 + 0.3, open: 0.4, lag: 1.0, tremble: 0 },
      ];
    }
  }
  private release(f: FlowerS, n: number, wind: number) {
    for (let i = 0; i < n && this.petals.length < 40; i++) {
      const a = this.rng.next() * 6.28;
      this.petals.push({
        x: f.x + Math.cos(a) * f.r * 0.85, y: f.y + Math.sin(a) * f.r * 0.85,
        vx: (0.02 + this.rng.next() * 0.05) * wind, vy: this.rng.range(-0.01, 0.03),
        rot: a, spin: this.rng.range(-1.5, 1.5), flip: this.rng.next() * 6, fs: this.rng.range(1.5, 3.5),
        s: Math.min(0.034, f.r * this.rng.range(0.12, 0.17)), shade: this.rng.range(0.85, 1.05), life: 1,
      });
    }
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    this.t += f.dt;
    const type = Math.round(f.params.flower ?? 0);
    if (type !== this.type) this.layout(type);
    const wind = f.params.wind ?? 0.5;
    const lively = 0.4 + f.shared.lively * 1.2;
    // flowers open with the phrase, each a little behind the other
    for (const fl of this.flowers) {
      // closed buds at rest; music opens them, loud passages open them wide
      const target = clamp(0.12 + 0.55 * a.energySlow + 0.45 * a.energyFast * (0.5 + 0.5 * f.shared.lively) + 0.06 * noise1(this.t * 0.05 + fl.lag, 5), 0.1, 1);
      fl.open = env(fl.open, target, f.realDt, 0.5 + fl.lag * 0.3, 2.5 + fl.lag);
      fl.tremble = env(fl.tremble, Math.max(a.snap, a.onset ? a.onsetStrength : 0) * lively, f.realDt, 0.03, 0.35);
      fl.rot += f.dt * 0.01 * (fl.lag + 1) * f.motion;
    }
    // every strong hit lets a petal or two go; big moments release a flurry
    this.kickPrev = this.kickPrev ?? 0;
    const kickHit = a.kick > 0.45 && a.kick > this.kickPrev + 0.15;
    this.kickPrev = a.kick;
    if (a.bigMoment) this.release(this.rng.pick(this.flowers), this.rng.int(8, 14), 0.8 + wind);
    else if ((kickHit || (a.onset && a.onsetStrength > 0.4)) && this.rng.chance(0.4 * lively)) this.release(this.rng.pick(this.flowers), 1, 0.5 + wind);
    // petals drift: gravity, flutter, a gust on every hit
    const gust = (a.onsetEnv * 0.6 + a.kick) * (0.4 + wind) * 0.08;
    for (const p of this.petals) {
      p.flip += p.fs * f.dt;
      const lift = Math.sin(p.flip) * 0.02;
      p.vx += (0.012 * wind + gust + (noise1(this.t * 0.3 + p.rot, 9) - 0.5) * 0.03 - p.vx * 0.6) * f.dt;
      p.vy += (-0.03 + lift - p.vy * 0.8) * f.dt;
      p.x += p.vx * f.dt * f.motion; p.y += p.vy * f.dt * f.motion;
      p.rot += p.spin * f.dt;
      p.life -= f.dt / 14;
      if (p.y < -0.1 || p.x > this.aspect + 0.15 || p.x < -0.15) p.life = 0;
    }
    this.petals = this.petals.filter((p) => p.life > 0);

    const c = this.pal.colors.map(lin);
    const n = this.flowers.length;
    const petals = Math.round(f.params.petals ?? (type === 0 ? 5 : type === 1 ? 9 : 8));
    for (let i = 0; i < 3; i++) {
      const fl = this.flowers[i];
      if (!fl) continue;
      this.ua.set([fl.x, fl.y, fl.r * (1 + (0.035 * a.kick + 0.015 * a.energyFast) * lively * f.motion), fl.rot], i * 4);
      this.ub.set([fl.open, type, type === 0 ? 5 : petals, fl.tremble], i * 4);
    }
    this.p.use().f('uAspect', f.aspect).f('uPx', this.px).f('uTime', this.t).i('uCount', n)
      .v4('uF', this.ua).v4('uG', this.ub)
      .v3('uBg', c[0]).v3('uPetal', c[1]).v3('uPetalTip', c[2]).v3('uCenter', c[3]).v3('uStem', c[4]).v3('uDeep', c[5])
      .f('uBranch', type === 0 ? 1 : 0);
    blit(gl, out);
    // drifting petals over the top
    const d = this.inst.data;
    let k = 0;
    for (const p of this.petals) {
      const o = k * 8;
      d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.s; d[o + 3] = p.rot;
      d[o + 4] = Math.cos(p.flip); d[o + 5] = p.shade * (0.85 + 0.15 * Math.abs(Math.cos(p.flip))); d[o + 6] = 0.95 * Math.min(1, p.life * 4); d[o + 7] = type === 1 ? 1 : type === 2 ? 2 : 0;
      k++;
    }
    if (k) {
      out.bind();
      blendAlpha(gl);
      this.pp.use().f('uAspect', f.aspect).v3('uPetal', c[1]).v3('uPetalTip', c[2]).v3('uDeep', c[5]);
      this.inst.draw(k);
      blendOff(gl);
    }
  }
  dispose() { this.inst.dispose(); }
}

export const bloom: ArtworkDef = {
  id: 'bloom',
  name: 'Bloom',
  collection: 'Nature',
  blurb: 'Buds that open with the music, breathe on the beat and let petals go on every hit.',
  palettes,
  roles: ['Ground', 'Petal', 'Petal tip', 'Centre', 'Stem', 'Petal base'],
  tint: 1,
  controls: [
    { id: 'flower', label: 'Flower', hint: 'Cherry, peony or lotus', min: 0, max: 2, step: 1, default: 0, format: (v) => ['Cherry', 'Peony', 'Lotus'][Math.round(v)] ?? '' },
    { id: 'petals', label: 'Petal count', hint: 'Petals per ring on peony and lotus', min: 6, max: 14, step: 1, default: 9, format: (v) => String(Math.round(v)) },
    { id: 'wind', label: 'Wind', hint: 'How far loose petals travel', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { pulse: 0.8, grain: 0.03, bloom: 0.05, vignette: 0.14, lift: [0.004, 0.003, 0.004], gain: [1, 0.99, 0.98], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Bloom(ctx),
};
