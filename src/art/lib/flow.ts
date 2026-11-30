// The feedback engine: the idea behind MilkDrop, done with restraint.
//
// Every frame the previous frame is carried forward through a smooth warp
// (zoom, turn, drift, a gentle curl of noise), dimmed a little, and the new
// shape of the music is drawn on top. The newest shape is always crisp and
// legible; its history streams away behind it, which is what makes it
// hypnotic. Pieces subclass FlowArt and decide the warp and what to draw.

import { PRELUDE, PingPong, blit, type Program, type Target } from '../../gl/core';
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
}

const WARP = PRELUDE + `
uniform sampler2D uPrev;
uniform float uAspect, uTime, uDt;
uniform float uZoom, uRot, uFlow, uFlowScale, uKeep, uSoften;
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
  // step backwards in time: where did this pixel come from one frame ago?
  float z = pow(uZoom, uDt);
  float a = -uRot * uDt;
  p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p / z;
  p -= uDrift * uDt;
  vec2 q = p + uC;
  q -= curl(q * uFlowScale + uTime * 0.05) * uFlow * uDt;
  vec2 uv = vec2(q.x / uAspect, q.y);
  vec3 c = texture(uPrev, uv).rgb;
  if (uSoften > 0.0) {
    vec3 s = texture(uPrev, uv + vec2(uTexel.x, 0.0)).rgb + texture(uPrev, uv - vec2(uTexel.x, 0.0)).rgb
           + texture(uPrev, uv + vec2(0.0, uTexel.y)).rgb + texture(uPrev, uv - vec2(0.0, uTexel.y)).rgb;
    c = mix(c, s * 0.25, uSoften);
  }
  // outside the old frame there is nothing to carry
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  fragColor = vec4(c * pow(uKeep, uDt) * inside, 1.0);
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

const SHOW = PRELUDE + `
uniform sampler2D uSrc;
uniform vec3 uBg;
uniform float uExposure;
void main() {
  vec3 c = texture(uSrc, vUv).rgb * uExposure;
  // light added over a background, rolled off softly so highlights never clip harshly
  c = uBg + c / (1.0 + max(c - 0.6, 0.0) * 0.8);
  fragColor = vec4(c, 1.0);
}`;

export abstract class FlowArt implements ArtworkInstance {
  protected fb!: PingPong;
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
    this.ribbon = new Ribbon(ctx.gl, maxVerts);
    this.pal = palette;
  }
  resize(w: number, h: number, pxPerCss: number) {
    if (w === this.w && h === this.h) return;
    this.fb?.dispose();
    this.fb = new PingPong(this.ctx.gl, w, h, this.ctx.caps.floatRT);
    this.fb.clear();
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
      .f('uTexel', 1 / this.w, 1 / this.h);
    blit(gl, this.fb.write);
    this.fb.swap();
    // 2. draw the music as it is now
    this.fb.read.bind();
    blendAdd(gl);
    this.draw(f);
    blendOff(gl);
    // 3. show it
    const bg = this.bg();
    this.pShow.use().tex('uSrc', this.fb.read.tex).f('uBg', bg[0], bg[1], bg[2]).f('uExposure', this.exposure(f));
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
    this.ribbon.dispose();
  }
}
