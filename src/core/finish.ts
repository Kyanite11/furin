// Shared finishing pass: crossfade → soft bloom → grade → tone → vignette →
// grain → dither. See ART-DIRECTION.md §2.

import { PRELUDE, Target, blit, type GL, type Program } from '../gl/core';
import type { FinishParams } from '../art/types';

const MIX = PRELUDE + `
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uT;
void main() {
  vec3 a = texture(uA, vUv).rgb;
  vec3 b = texture(uB, vUv).rgb;
  fragColor = vec4(mix(a, b, uT), 1.0);
}`;

const DOWN = PRELUDE + `
uniform sampler2D uSrc;
uniform vec2 uTexel;
void main() {
  vec2 o = uTexel;
  vec3 c = texture(uSrc, vUv + vec2(-o.x, -o.y)).rgb + texture(uSrc, vUv + vec2(o.x, -o.y)).rgb
         + texture(uSrc, vUv + vec2(-o.x, o.y)).rgb + texture(uSrc, vUv + vec2(o.x, o.y)).rgb;
  fragColor = vec4(c * 0.25, 1.0);
}`;

const UP = PRELUDE + `
uniform sampler2D uSrc;
uniform sampler2D uBase;
uniform vec2 uTexel;
void main() {
  vec2 o = uTexel;
  vec3 c = texture(uSrc, vUv).rgb * 4.0
    + (texture(uSrc, vUv + vec2(o.x, 0.0)).rgb + texture(uSrc, vUv - vec2(o.x, 0.0)).rgb
    +  texture(uSrc, vUv + vec2(0.0, o.y)).rgb + texture(uSrc, vUv - vec2(0.0, o.y)).rgb) * 2.0
    + texture(uSrc, vUv + o).rgb + texture(uSrc, vUv - o).rgb
    + texture(uSrc, vUv + vec2(o.x, -o.y)).rgb + texture(uSrc, vUv + vec2(-o.x, o.y)).rgb;
  fragColor = vec4(c / 16.0 + texture(uBase, vUv).rgb, 1.0);
}`;

const FINAL = PRELUDE + `
uniform sampler2D uSrc;
uniform sampler2D uBloom;
uniform float uBloomAmt;
uniform float uGrain;
uniform float uVignette;
uniform vec3 uLift;
uniform vec3 uGain;
uniform float uGamma;
uniform float uSat;
uniform float uGrainSeed;
uniform float uGrainScale;
uniform vec2 uRes;
uniform float uFadeBlack;
uniform float uCrt;
vec3 toSrgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  // The finish never reacts to the music. Only things inside the picture do.
  vec2 uv = vUv;
  float edge = 1.0;
  if (uCrt > 0.001) {
    // curved glass: a gentle barrel, and the picture's corners rounded off
    vec2 q = uv * 2.0 - 1.0;
    q *= 1.0 + uCrt * 0.045 * vec2(q.y * q.y, q.x * q.x);
    uv = q * 0.5 + 0.5;
    vec2 e = smoothstep(vec2(1.0), vec2(0.985), abs(q));
    edge = e.x * e.y;
  }
  vec3 c = texture(uSrc, uv).rgb;
  if (uCrt > 0.001) {
    // a hint of beam convergence error
    vec2 o = vec2(0.6 / uRes.x, 0.0) * uCrt;
    c = vec3(texture(uSrc, uv + o).r, c.g, texture(uSrc, uv - o).b);
  }
  if (uBloomAmt > 0.0) {
    vec3 b = texture(uBloom, uv).rgb / 4.0;
    c = mix(c, max(c, b), min(1.0, uBloomAmt * 3.0)) + b * uBloomAmt * 0.6;
  }
  // grade in linear light
  c = c * uGain + uLift * (1.0 - c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  // soft shoulder: highlights roll off instead of clipping
  c = c / (1.0 + max(c - 0.82, 0.0) * 1.4);
  c = pow(max(c, 0.0), vec3(uGamma));
  // vignette, elliptical and gentle
  vec2 v = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float vig = 1.0 - uVignette * smoothstep(0.35, 1.15, length(v) * 1.1);
  c *= vig;
  c *= 1.0 - uFadeBlack;
  if (uCrt > 0.001) {
    // scanlines (bright lines bloom wider) and an aperture-grille phosphor mask
    float px = max(1.0, uRes.y / 540.0);
    float line = 0.5 + 0.5 * cos(gl_FragCoord.y / px * 3.14159265);
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float scan = mix(1.0, mix(0.55, 1.0, line), uCrt * (1.0 - 0.6 * smoothstep(0.2, 1.0, lum)));
    float m = mod(floor(gl_FragCoord.x / px), 3.0);
    vec3 mask = mix(vec3(1.0), m < 1.0 ? vec3(1.12, 0.92, 0.92) : m < 2.0 ? vec3(0.92, 1.12, 0.92) : vec3(0.92, 0.92, 1.12), uCrt * 0.8);
    c *= scan * mask * (1.0 + 0.18 * uCrt) * edge;
  }
  vec3 s = toSrgb(c);
  // grain: zero-mean, strongest in the mid-tones, at film cadence
  vec2 gp = floor(gl_FragCoord.xy / uGrainScale);
  float g = hash12(gp + uGrainSeed * 61.7) + hash12(gp * 1.37 - uGrainSeed * 13.1) - 1.0;
  float ls = dot(s, vec3(0.299, 0.587, 0.114));
  float resp = 0.35 + 2.6 * ls * (1.0 - ls);
  s += g * uGrain * resp;
  // dither to 8 bits
  s += (ign(gl_FragCoord.xy + uGrainSeed * 5.0) - 0.5) / 255.0;
  fragColor = vec4(s, 1.0);
}`;

export class Finisher {
  private pMix: Program;
  private pDown: Program;
  private pUp: Program;
  private pFinal: Program;
  comp: Target | null = null;
  private chain: Target[] = [];
  private up: Target[] = [];
  private w = 0;
  private h = 0;
  constructor(private gl: GL, private float: boolean, program: (n: string, s: string) => Program) {
    this.pMix = program('finish.mix', MIX);
    this.pDown = program('finish.down', DOWN);
    this.pUp = program('finish.up', UP);
    this.pFinal = program('finish.final', FINAL);
  }
  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.comp?.dispose();
    for (const t of this.chain) t.dispose();
    for (const t of this.up) t.dispose();
    this.comp = new Target(this.gl, w, h, this.float);
    this.chain = [];
    this.up = [];
    let cw = w, ch = h;
    for (let i = 0; i < 5; i++) {
      cw = Math.max(1, cw >> 1); ch = Math.max(1, ch >> 1);
      this.chain.push(new Target(this.gl, cw, ch, this.float));
      if (i < 4) this.up.push(new Target(this.gl, cw, ch, this.float));
    }
  }

  /**
   * Render A (and B, mixed by t) to the canvas with finishing.
   * Finish params are interpolated between fa and fb by t.
   */
  run(a: Target, b: Target | null, t: number, fa: FinishParams, fb: FinishParams | null, time: number, grainScale: number, fadeBlack: number) {
    const gl = this.gl;
    let src = a;
    if (b && t > 0.001) {
      this.pMix.use().tex('uA', a.tex).tex('uB', b.tex).f('uT', t);
      blit(gl, this.comp);
      src = this.comp!;
    }
    const L = (x: number, y: number) => (fb ? x + (y - x) * t : x);
    const fbb = fb ?? fa;
    const bloom = L(fa.bloom, fbb.bloom);
    let bloomTex = src.tex;
    if (bloom > 0.001) {
      let prev = src;
      for (const c of this.chain) {
        this.pDown.use().tex('uSrc', prev.tex).f('uTexel', 0.5 / prev.w, 0.5 / prev.h);
        blit(gl, c);
        prev = c;
      }
      // upsample and accumulate: up[i] = tent(lower) + chain[i]
      let lo = this.chain[this.chain.length - 1];
      for (let i = this.up.length - 1; i >= 0; i--) {
        this.pUp.use().tex('uSrc', lo.tex).tex('uBase', this.chain[i].tex).f('uTexel', 1 / lo.w, 1 / lo.h);
        blit(gl, this.up[i]);
        lo = this.up[i];
      }
      bloomTex = this.up[0].tex;
    }
    const p = this.pFinal.use();
    p.tex('uSrc', src.tex).tex('uBloom', bloomTex).f('uBloomAmt', bloom)
      .f('uGrain', L(fa.grain, fbb.grain)).f('uVignette', L(fa.vignette, fbb.vignette))
      .f('uLift', L(fa.lift[0], fbb.lift[0]), L(fa.lift[1], fbb.lift[1]), L(fa.lift[2], fbb.lift[2]))
      .f('uGain', L(fa.gain[0], fbb.gain[0]), L(fa.gain[1], fbb.gain[1]), L(fa.gain[2], fbb.gain[2]))
      .f('uGamma', L(fa.gamma, fbb.gamma)).f('uSat', L(fa.saturation, fbb.saturation))
      .f('uGrainSeed', Math.floor(time * 24) % 997).f('uGrainScale', grainScale)
      .f('uRes', this.w, this.h).f('uFadeBlack', fadeBlack).f('uCrt', L(fa.crt ?? 0, fbb.crt ?? 0));
    blit(gl, null);
  }

  dispose() {
    this.comp?.dispose();
    for (const t of this.chain) t.dispose();
    for (const t of this.up) t.dispose();
  }
}
