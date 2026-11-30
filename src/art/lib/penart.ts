// Shared base for artworks that draw lines into a persistent sheet:
// an accumulation target (R: channel 1, G: channel 2), a slow fade, a baked
// paper, and a ribbon to draw with. Subclasses decide what to draw and how
// to show it.

import { PRELUDE, Target, blit, type Program } from '../../gl/core';
import type { ArtContext, ArtworkInstance, Frame, Palette } from '../types';
import { Ribbon, paperGlsl } from './gfx';

const FADE = PRELUDE + `
uniform vec4 uK;
void main() { fragColor = uK; }`;

export function paperProgram(kind: 0 | 1 | 2 | 3, extra = '') {
  return PRELUDE + paperGlsl(kind) + `
uniform float uPx;
uniform float uSeed;
void main() {
  vec2 q = gl_FragCoord.xy / uPx + uSeed * 31.0;
  vec3 t = paperTex(q, ${kind.toFixed(1)});
  float a = 0.0;
  ${extra}
  fragColor = vec4(t, a);
}`;
}

export abstract class PenArt implements ArtworkInstance {
  protected acc!: Target;
  protected paper!: Target;
  protected ribbon: Ribbon;
  protected pFade: Program;
  protected pPaper: Program;
  protected w = 0;
  protected h = 0;
  protected pxPerCss = 1;
  protected pal: Palette;
  private paperDirty = true;
  protected seed = Math.random() * 50;
  constructor(protected ctx: ArtContext, name: string, paperSrc: string, palette: Palette, maxVerts = 8192) {
    this.pFade = ctx.program(`${name}.fade`, FADE);
    this.pPaper = ctx.program(`${name}.paper`, paperSrc);
    this.ribbon = new Ribbon(ctx.gl, maxVerts);
    this.pal = palette;
  }
  resize(w: number, h: number, pxPerCss: number) {
    if (w === this.w && h === this.h) return;
    const gl = this.ctx.gl;
    const old = this.acc;
    this.acc = new Target(gl, w, h, this.ctx.caps.floatRT);
    this.acc.clear();
    if (old) { this.copy(old, this.acc); old.dispose(); }
    this.paper?.dispose();
    this.paper = new Target(gl, w, h, false);
    this.w = w; this.h = h; this.pxPerCss = pxPerCss;
    this.paperDirty = true;
  }
  /** Keep the drawing through quality changes. */
  private copy(from: Target, to: Target) {
    const gl = this.ctx.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fbo);
    gl.blitFramebuffer(0, 0, from.w, from.h, 0, 0, to.w, to.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  setPalette(p: Palette) { this.pal = p; }
  protected prepare() {
    if (this.paperDirty) {
      this.pPaper.use().f('uPx', this.pxPerCss).f('uSeed', this.seed);
      blit(this.ctx.gl, this.paper);
      this.paperDirty = false;
    }
  }
  /** Multiply the sheet by k per channel (fade). */
  protected fade(k: [number, number, number, number]) {
    const gl = this.ctx.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    this.pFade.use().f('uK', k[0], k[1], k[2], k[3]);
    blit(gl, this.acc);
    gl.disable(gl.BLEND);
  }
  /** Frame units per device pixel of the target. */
  protected get px() { return 1 / Math.max(1, this.h); }
  abstract render(f: Frame, out: Target): void;
  dispose() {
    this.acc?.dispose();
    this.paper?.dispose();
    this.ribbon.dispose();
  }
}
