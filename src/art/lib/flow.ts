// The feedback engine: the idea behind MilkDrop, done with restraint.
//
// Every frame the previous frame is carried forward through a smooth warp
// (zoom, turn, drift, a gentle curl of noise), dimmed a little, and the new
// shape of the music is drawn on top. The newest shape is always crisp and
// legible; its history streams away behind it, which is what makes it
// hypnotic. Pieces subclass FlowArt and decide the warp and what to draw.

import { PRELUDE, PingPong, Target, blit, type Program } from '../../gl/core';
import type { ArtContext, ArtworkInstance, Frame, Palette } from '../types';
import { RIBBON_FRAG_HEAD, RIBBON_VERT, Ribbon, blendAdd, blendAlpha, blendOff } from './gfx';
import { lin } from '../types';

export interface Warp {
  /** Scale per second about the centre (>1 streams outward). */
  zoom: number;
  /** Radians per second. */
  rot: number;
  /** Drift per second in frame-height units. */
  dx: number;
  dy: number;
  /** Strength (frame units per second) and scale of a slow curl-noise flow. */
  flow: number;
  flowScale: number;
  /** Fraction of brightness kept per second (0.05 = trails die in ~1 s). */
  keep: number;
  /** Centre of the zoom/turn in frame units (default the middle). */
  cx?: number;
  cy?: number;
  /** A little softening of the trail each frame, 0..1. */
  soften?: number;
  /** ProjectM-style radial vortex swirl (radians per second per unit radius). */
  swirl?: number;
  /** ProjectM-style radial wave ripple strength (frame units per second). */
  ripple?: number;
  /** Frequency of the radial ripple (default 18). */
  rippleFreq?: number;
  /** Extra soft atmospheric glow in the default show pass (0..1, default 0.16). */
  glow?: number;
  /**
   * ProjectM-style haze: each frame the carried-forward past is mixed toward
   * its own blur, so trails melt into soft mist as they age while the newest
   * marks stay crisp. Fraction per second, 0..~3 (default 0).
   */
  haze?: number;
}

// A small blur pyramid (blur1 = 1/2, blur2 = 1/4, blur3 = 1/8 resolution) built
// from the feedback buffer once a frame, after the new marks are drawn. The
// show pass samples it for glow; the next frame's warp samples it for haze.
// 13-tap downsample (Jimenez, "Next generation post processing in COD:AW"):
// smooth, no blockiness, no ghost taps.
const PYR_DOWN = PRELUDE + `
uniform sampler2D uSrc;
uniform vec2 uTexel;
void main() {
  vec2 o = uTexel;
  vec3 a = texture(uSrc, vUv + vec2(-2.0, -2.0) * o).rgb, b = texture(uSrc, vUv + vec2(0.0, -2.0) * o).rgb, c = texture(uSrc, vUv + vec2(2.0, -2.0) * o).rgb;
  vec3 d = texture(uSrc, vUv + vec2(-2.0, 0.0) * o).rgb, e = texture(uSrc, vUv).rgb, f = texture(uSrc, vUv + vec2(2.0, 0.0) * o).rgb;
  vec3 g = texture(uSrc, vUv + vec2(-2.0, 2.0) * o).rgb, h = texture(uSrc, vUv + vec2(0.0, 2.0) * o).rgb, i = texture(uSrc, vUv + vec2(2.0, 2.0) * o).rgb;
  vec3 j = texture(uSrc, vUv + vec2(-1.0, -1.0) * o).rgb, k = texture(uSrc, vUv + vec2(1.0, -1.0) * o).rgb;
  vec3 l = texture(uSrc, vUv + vec2(-1.0, 1.0) * o).rgb, m = texture(uSrc, vUv + vec2(1.0, 1.0) * o).rgb;
  vec3 s = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  if (any(isnan(s)) || any(isinf(s))) s = vec3(0.0);
  fragColor = vec4(min(s, vec3(12.0)), 1.0);
}`;

/** GLSL helpers for shaders that read the pyramid: a 9-tap tent upsample keeps the coarse levels smooth. */
export const BLUR_GLSL = `
uniform sampler2D uBlur1, uBlur2, uBlur3;
uniform vec2 uBlurTexel1, uBlurTexel2, uBlurTexel3;
vec3 tent(sampler2D t, vec2 uv, vec2 o) {
  return (texture(t, uv).rgb * 4.0
    + (texture(t, uv + vec2(o.x, 0.0)).rgb + texture(t, uv - vec2(o.x, 0.0)).rgb + texture(t, uv + vec2(0.0, o.y)).rgb + texture(t, uv - vec2(0.0, o.y)).rgb) * 2.0
    + texture(t, uv + o).rgb + texture(t, uv - o).rgb + texture(t, uv + vec2(o.x, -o.y)).rgb + texture(t, uv + vec2(-o.x, o.y)).rgb) / 16.0;
}
vec3 blur1(vec2 uv) { return texture(uBlur1, uv).rgb; }
vec3 blur2(vec2 uv) { return tent(uBlur2, uv, uBlurTexel2); }
vec3 blur3(vec2 uv) { return tent(uBlur3, uv, uBlurTexel3); }
`;

const WARP = PRELUDE + `
uniform sampler2D uPrev, uHaze;
uniform float uHazeAmt;
uniform float uAspect, uTime, uDt;
uniform float uZoom, uRot, uFlow, uFlowScale, uKeep, uSoften;
uniform float uSwirl, uRipple, uRippleFreq;
uniform vec2 uDrift, uC, uTexel;
// curl of a 2D noise potential: divergence-free, so the flow swirls instead of pooling
vec2 curl(vec2 p) {
  float e = 0.05;
  float n1 = vnoise(p + vec2(0.0, e)), n2 = vnoise(p - vec2(0.0, e));
  float n3 = vnoise(p + vec2(e, 0.0)), n4 = vnoise(p - vec2(e, 0.0));
  return vec2(n1 - n2, n4 - n3) / (2.0 * e);
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y) - uC;
  float r = length(p);
  // step backwards in time: where did this pixel come from one frame ago?
  float z = pow(max(uZoom, 1e-4), uDt);
  // non-uniform per-pixel swirl & radial ripple (MilkDrop / ProjectM warp fields)
  float a = -(uRot + uSwirl * (0.35 + r * 1.4)) * uDt;
  float cA = cos(a), sA = sin(a);
  p = mat2(cA, -sA, sA, cA) * p / z;
  if (abs(uRipple) > 1e-4 && r > 1e-4) {
    float wave = sin(r * uRippleFreq - uTime * 2.2) * uRipple * uDt;
    p -= (p / r) * wave;
  }
  p -= uDrift * uDt;
  vec2 q = p + uC;
  if (uFlow > 1e-4) q -= curl(q * uFlowScale + uTime * 0.05) * uFlow * uDt;
  vec2 uv = vec2(q.x / uAspect, q.y);
  vec3 c = texture(uPrev, uv).rgb;
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
  if (uSoften > 0.0) {
    // diagonal 4-tap filter avoids axis-aligned streaking on curved trails
    vec2 d = uTexel * 0.85;
    vec3 s1 = texture(uPrev, uv + vec2(d.x, d.y)).rgb;
    vec3 s2 = texture(uPrev, uv + vec2(-d.x, d.y)).rgb;
    vec3 s3 = texture(uPrev, uv + vec2(d.x, -d.y)).rgb;
    vec3 s4 = texture(uPrev, uv + vec2(-d.x, -d.y)).rgb;
    if (any(isnan(s1)) || any(isinf(s1))) s1 = c;
    if (any(isnan(s2)) || any(isinf(s2))) s2 = c;
    if (any(isnan(s3)) || any(isinf(s3))) s3 = c;
    if (any(isnan(s4)) || any(isinf(s4))) s4 = c;
    c = mix(c, (s1 + s2 + s3 + s4) * 0.25, uSoften);
  }
  if (uHazeAmt > 0.0) {
    // the past melts toward its own blur (the newest marks were drawn after the last pyramid, so they stay crisp)
    vec3 hz = texture(uHaze, uv).rgb;
    if (!(any(isnan(hz)) || any(isinf(hz)))) c = mix(c, hz, uHazeAmt);
  }
  // smooth border fade so zooming/drifting never cuts a hard edge
  vec2 e = uTexel * 3.0;
  float inside = smoothstep(0.0, e.x, uv.x) * smoothstep(0.0, e.x, 1.0 - uv.x)
               * smoothstep(0.0, e.y, uv.y) * smoothstep(0.0, e.y, 1.0 - uv.y);
  // keep = 0 means no trail at all (pow of a tiny clamp would still keep ~80% a frame)
  vec3 outC = max(c, vec3(0.0)) * (uKeep <= 0.0 ? 0.0 : pow(max(uKeep, 1e-6), uDt)) * inside;
  fragColor = vec4(min(outC, vec3(12.0)), 1.0);
}`;

/** Lines: a crisp anti-aliased core, or (uSoft = 1) a soft halo profile for glow. */
export const GLOW_LINE = RIBBON_FRAG_HEAD + `
uniform float uPx, uSoft, uGain, uAlongScale;
uniform vec3 uColA, uColB;
void main() {
  float x = abs(vData.x);
  float core = ribbonCoverage(uPx);
  float soft = exp(-x * x * 3.0);
  float a = mix(core, soft, uSoft);
  vec3 col = mix(uColA, uColB, clamp(vData.y * uAlongScale, 0.0, 1.0));
  fragColor = vec4(col * a * vData.z * uGain, 1.0);
}`;

const SHOW = PRELUDE + BLUR_GLSL + `
uniform sampler2D uSrc;
uniform vec3 uBg;
uniform float uExposure, uGlow;
uniform vec2 uTexel;
void main() {
  vec3 c = texture(uSrc, vUv).rgb * uExposure;
  if (uGlow > 0.001) {
    // a close halo, a wider bloom and a faint atmospheric breath, from the pyramid
    vec3 h = blur1(vUv) * 0.5 + blur2(vUv) * 0.32 + blur3(vUv) * 0.18;
    c += h * uExposure * uGlow;
  }
  // light added over a background, rolled off softly so highlights never clip harshly
  c = uBg + c / (1.0 + max(c - 0.62, 0.0) * 0.85);
  fragColor = vec4(c, 1.0);
}`;

export abstract class FlowArt implements ArtworkInstance {
  protected fb!: PingPong;
  /** blur1, blur2, blur3 of the feedback buffer (1/2, 1/4, 1/8 resolution), rebuilt every frame. */
  protected pyr: Target[] = [];
  private pDown: Program;
  protected w = 0;
  protected h = 0;
  protected pxPerCss = 1;
  protected aspect = 1.6;
  protected pal: Palette;
  protected pWarp: Program;
  protected pShow: Program;
  protected pLine: Program;
  protected ribbon: Ribbon;
  protected t = 0;
  constructor(protected ctx: ArtContext, name: string, palette: Palette, maxVerts = 16384, show = SHOW) {
    this.pWarp = ctx.program(`${name}.warp`, WARP);
    this.pShow = ctx.program(`${name}.show`, show);
    this.pLine = ctx.program(`${name}.line`, GLOW_LINE, RIBBON_VERT);
    this.pDown = ctx.program('flow.pyramid', PYR_DOWN);
    this.ribbon = new Ribbon(ctx.gl, maxVerts);
    this.pal = palette;
  }
  resize(w: number, h: number, pxPerCss: number) {
    if (w === this.w && h === this.h) return;
    this.fb?.dispose();
    this.fb = new PingPong(this.ctx.gl, w, h, this.ctx.caps.floatRT);
    this.fb.clear();
    for (const t of this.pyr) t.dispose();
    this.pyr = [];
    let bw = w, bh = h;
    for (let i = 0; i < 3; i++) {
      bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1);
      const t = new Target(this.ctx.gl, bw, bh, this.ctx.caps.floatRT);
      t.clear();
      this.pyr.push(t);
    }
    this.w = w; this.h = h; this.pxPerCss = pxPerCss; this.aspect = w / h;
  }
  setPalette(p: Palette) { this.pal = p; }
  /** Frame units per device pixel. */
  protected get px() { return 1 / Math.max(1, this.h); }
  protected col(i: number) { return lin(this.pal.colors[i] ?? this.pal.colors[0]); }

  protected abstract warp(f: Frame): Warp;
  /** Draw new marks into the current target (already bound, additive blending on). */
  protected abstract draw(f: Frame): void;
  protected bg(): [number, number, number] { return this.col(0); }
  protected exposure(_f: Frame) { return 1; }
  /** Extra uniforms for a custom show shader. */
  protected showExtra() {}

  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    this.t += f.dt;
    const wp = this.warp(f);
    // 1. carry the past forward
    this.pWarp.use().tex('uPrev', this.fb.read.tex)
      .f('uAspect', this.aspect).f('uTime', this.t).f('uDt', Math.max(f.dt, 1e-4))
      .f('uZoom', wp.zoom).f('uRot', wp.rot).f('uDrift', wp.dx, wp.dy)
      .f('uFlow', wp.flow).f('uFlowScale', wp.flowScale).f('uKeep', wp.keep)
      .f('uC', wp.cx ?? this.aspect / 2, wp.cy ?? 0.5).f('uSoften', wp.soften ?? 0)
      .f('uSwirl', wp.swirl ?? 0).f('uRipple', wp.ripple ?? 0).f('uRippleFreq', wp.rippleFreq ?? 18)
      .f('uTexel', 1 / this.w, 1 / this.h)
      .tex('uHaze', this.pyr[0].tex).f('uHazeAmt', Math.min(0.9, (wp.haze ?? 0) * Math.max(f.dt, 1e-4)));
    blit(gl, this.fb.write);
    this.fb.swap();
    // 2. draw the music as it is now
    this.fb.read.bind();
    blendAdd(gl);
    this.draw(f);
    blendOff(gl);
    // 3. blur pyramid of what is now on the canvas
    let src: Target = this.fb.read;
    for (const t of this.pyr) {
      this.pDown.use().tex('uSrc', src.tex).f('uTexel', 1 / src.w, 1 / src.h);
      blit(gl, t);
      src = t;
    }
    // 4. show it
    const bg = this.bg();
    const [b1, b2, b3] = this.pyr;
    this.pShow.use().tex('uSrc', this.fb.read.tex).f('uBg', bg[0], bg[1], bg[2])
      .f('uExposure', this.exposure(f)).f('uGlow', wp.glow ?? 0.16).f('uTexel', 1 / this.w, 1 / this.h)
      .tex('uBlur1', b1.tex).tex('uBlur2', b2.tex).tex('uBlur3', b3.tex)
      .f('uBlurTexel1', 1 / b1.w, 1 / b1.h).f('uBlurTexel2', 1 / b2.w, 1 / b2.h).f('uBlurTexel3', 1 / b3.w, 1 / b3.h);
    this.showExtra();
    blit(gl, out);
  }

  /**
   * Draw a polyline. pts: [x, y, halfWidth, alpha] per point (frame units, x in 0..aspect).
   * Colour runs from colA to colB along the line (arc length × alongScale).
   * glow > 0 adds a soft halo `glow` times wider than the line.
   */
  protected line(pts: ArrayLike<number>, colA: ArrayLike<number>, colB: ArrayLike<number>, gain = 1, glow = 0, alongScale = 0) {
    const p = this.pLine.use().f('uAspect', this.aspect).f('uPx', this.px)
      .f('uColA', colA[0], colA[1], colA[2]).f('uColB', colB[0], colB[1], colB[2]).f('uAlongScale', alongScale);
    if (glow > 0) {
      const wide = Array.from(pts);
      for (let i = 2; i < wide.length; i += 4) wide[i] *= glow;
      this.ribbon.reset();
      this.ribbon.line(wide, this.px, 0);
      p.f('uSoft', 1).f('uGain', gain * 0.22);
      this.ribbon.draw();
    }
    this.ribbon.reset();
    this.ribbon.line(pts, this.px, 0);
    p.f('uSoft', 0).f('uGain', gain);
    this.ribbon.draw();
  }
  protected alpha() { blendAlpha(this.ctx.gl); }
  protected add() { blendAdd(this.ctx.gl); }

  dispose() {
    this.fb?.dispose();
    for (const t of this.pyr) t.dispose();
    this.ribbon.dispose();
  }
}
