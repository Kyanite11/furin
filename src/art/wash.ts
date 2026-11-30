// Wash — a watercolour landscape painted by the music, using the layered-glaze
// method: every wash is dozens of faint, slightly deformed copies of one shape,
// so its edges soften and bloom like real pigment on wet paper. The painting
// grows in the order a painter works: a sky wash, distant hills, nearer hills,
// then reeds and a few birds. Each wash is laid on a phrase of the music; its
// height and spread come from the band it belongs to (bass paints the near,
// heavy land, treble the sky and far hills). Old work slowly fades as new
// layers glaze over it.

import { PRELUDE, Target, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { paperGlsl } from './lib/gfx';
import { Rng } from '../lib/rng';
import { env, SPEC_N } from '../audio/features';

// one faint layer of a deformed polygon, drawn as a triangle fan into the density buffer
const POLY_V = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
uniform float uAspect;
void main() { gl_Position = vec4(aPos.x / uAspect * 2.0 - 1.0, aPos.y * 2.0 - 1.0, 0.0, 1.0); }`;
const POLY_F = PRELUDE.replace('in vec2 vUv;', '') + `
uniform vec3 uDens;     // optical density to add (per channel)
uniform float uSeed;
void main() {
  // a texture mask per layer: some patches of the layer stay empty, like pigment granulating
  float m = smoothstep(0.35, 0.65, vnoise(gl_FragCoord.xy * 0.035 + uSeed));
  fragColor = vec4(uDens * (0.35 + 0.65 * m), 1.0);
}`;
const FADE = PRELUDE + `
uniform float uK;
void main() { fragColor = vec4(vec3(uK), 1.0); }`;
const SHOW = PRELUDE + paperGlsl(0) + `
uniform sampler2D uD;
uniform vec3 uPaper;
uniform float uPx;
void main() {
  vec3 d = texture(uD, vUv).rgb;
  vec2 q = gl_FragCoord.xy / uPx;
  vec3 tex = paperTex(q, 0.0);
  // pigment settles deeper into the hollows of cold-press paper
  vec3 dens = d * (0.82 + 0.4 * (1.0 - tex.r));
  vec3 col = uPaper * (0.955 + 0.07 * tex.r) * exp(-dens);
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // paper, sky, far hills, near hills, reeds/foreground, accent (sun, birds)
  { id: 'dawn', name: 'Dawn', colors: ['#f3eee3', '#e8b9a0', '#9aa6c6', '#5a6e8a', '#36413a', '#e07a4a'] },
  { id: 'lake', name: 'Lake', colors: ['#f2efe6', '#a9c4d6', '#7a9a8a', '#3f5f5a', '#28342e', '#d9a24a'] },
  { id: 'autumn', name: 'Autumn', colors: ['#f4ede0', '#f0c890', '#c4785a', '#7a4a3a', '#3a2a22', '#a8322a'] },
  { id: 'ink', name: 'Ink wash', colors: ['#f1ece2', '#c9c6bf', '#8c8a86', '#4f4e4c', '#22211f', '#a8322a'] },
];

interface Job { pts: number[]; dens: number[]; layers: number; done: number; spread: number; seed: number; band?: number }

class Wash implements ArtworkInstance {
  private acc!: Target;
  private pP: Program; private pF: Program; private pS: Program;
  private vao: WebGLVertexArrayObject; private buf: WebGLBuffer;
  private verts = new Float32Array(4096 * 2);
  private w = 0; private h = 0; private px = 1; private aspect = 1.6;
  private pal = palettes[0];
  private rng = new Rng();
  private jobs: Job[] = [];
  private stage = 0;                // which part of the landscape comes next
  private wait = 2;
  private sm = new Float32Array(SPEC_N);
  private kickPrev = 0;
  private sceneAge = 0;
  constructor(private ctx: ArtContext) {
    this.pP = ctx.program('wash.poly', POLY_F, POLY_V);
    this.pF = ctx.program('wash.fade', FADE);
    this.pS = ctx.program('wash.show', SHOW);
    const gl = ctx.gl;
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);
  }
  resize(w: number, h: number, pxPerCss: number) {
    if (w === this.w && h === this.h) return;
    const gl = this.ctx.gl;
    const old = this.acc;
    this.acc = new Target(gl, w, h, this.ctx.caps.floatRT);
    this.acc.clear(0, 0, 0, 1);
    if (old) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.acc.fbo);
      gl.blitFramebuffer(0, 0, old.w, old.h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      old.dispose();
    }
    this.w = w; this.h = h; this.px = pxPerCss; this.aspect = w / h;
  }
  setPalette(p: Palette) { this.pal = p; }
  private density(hex: string, k: number) { return lin(hex).map((x) => -Math.log(Math.max(x, 0.03)) * k); }
  /** Recursive midpoint deformation (Hobbs): each edge split, the midpoint nudged by a Gaussian. */
  private deform(pts: number[], depth: number, amt: number, open = false): number[] {
    let p = pts;
    for (let d = 0; d < depth; d++) {
      const out: number[] = [];
      const n = p.length / 3;
      for (let i = 0; i < n; i++) {
        if (open && i === n - 1) { out.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); break; }
        const j = (i + 1) % n;
        const ax = p[i * 3], ay = p[i * 3 + 1], av = p[i * 3 + 2];
        const bx = p[j * 3], by = p[j * 3 + 1], bv = p[j * 3 + 2];
        out.push(ax, ay, av);
        const len = Math.hypot(bx - ax, by - ay);
        const v = (av + bv) * 0.5;
        // open lines (band edges) only move up and down, so the fill below never folds over itself
        out.push((ax + bx) / 2 + (open ? 0 : this.rng.gauss() * len * amt * v), (ay + by) / 2 + this.rng.gauss() * len * amt * v * (open ? 0.55 : 1), v * 0.9);
      }
      p = out;
    }
    return p;
  }
  /** A wash: a base shape that will be glazed on in many faint, deformed layers. */
  private queue(pts: number[], colour: string, strength: number, layers: number, spread: number, band?: number) {
    // each vertex carries its own variance: soft edges deform more
    const base: number[] = [];
    for (let i = 0; i < pts.length; i += 2) base.push(pts[i], pts[i + 1], 1);
    const firm = this.deform(base, 2, 0.35 * spread, band !== undefined);
    this.jobs.push({ pts: firm, dens: this.density(colour, strength / layers), layers, done: 0, spread, seed: this.rng.next() * 100, band });
  }
  /** A band of land from x0 to x1: a ridgeline whose height comes from the music, filled down to `bottom`. */
  private land(y: number, height: number, bottom: number, rough: number, colour: string, strength: number, layers: number) {
    const A = this.aspect;
    const pts: number[] = [];
    const N = 14;
    const shape = this.rng.next() * 10;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      // the ridge: the current spectrum lifts it, left = bass, right = treble
      const k = Math.min(SPEC_N - 1, Math.floor(u * (SPEC_N - 1)));
      const ridge = y + height * (0.35 + 0.65 * this.sm[k]) * (0.6 + 0.4 * Math.sin(u * 5 + shape)) + (this.rng.next() - 0.5) * rough;
      pts.push(-0.05 + (A + 0.1) * u, ridge);
    }
    // a band: the ridge is deformed, and filled down to the bottom edge
    this.queue(pts, colour, strength, layers, 1, bottom);
  }
  private nextPiece(f: Frame) {
    const c = this.pal.colors;
    const A = this.aspect, r = this.rng;
    const lively = 0.4 + f.shared.lively * 1.2;
    const L = Math.round(14 + 20 * (f.params.layers ?? 0.5));
    switch (this.stage) {
      case 0: {
        // the sky wash: a broad soft band across the top
        const y0 = 0.45 + r.next() * 0.1;
        const sky: number[] = [];
        for (let i = 0; i <= 10; i++) sky.push(-0.05 + (A + 0.1) * i / 10, y0 + 0.03 * Math.sin(i * 1.3 + r.next() * 6));
        this.queue(sky, c[1], 0.7, L, 0.9, 1.05);
        // sometimes a sun
        if (r.chance(0.6)) {
          const sx = A * (0.25 + 0.5 * r.next()), sy = 0.68 + 0.12 * r.next(), sr = 0.05 + 0.03 * r.next();
          const pts: number[] = [];
          for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2; pts.push(sx + Math.cos(t) * sr, sy + Math.sin(t) * sr); }
          this.queue(pts, c[5], 0.9, L, 0.6);
        }
        break;
      }
      case 1: this.land(0.4, 0.12 * lively, 0.0, 0.02, c[2], 0.9, L); break;   // far hills, cool and pale
      case 2: this.land(0.3, 0.1 * lively, 0.0, 0.03, c[3], 1.1, L); break;    // nearer hills
      case 3: this.land(0.12, 0.08 * lively, -0.05, 0.03, c[4], 1.3, L); break; // the foreground bank
      default: {
        // details: reeds along the foreground, or a few birds in the sky
        if (r.chance(0.7)) {
          const x0 = A * r.next();
          for (let i = 0; i < 5 + r.int(0, 5); i++) {
            const x = x0 + r.gauss() * 0.06, hgt = 0.08 + 0.1 * r.next() * lively, lean = r.gauss() * 0.02, w = 0.004;
            this.queue([x - w, 0.1, x + w, 0.1, x + lean + w * 0.3, 0.1 + hgt, x + lean - w * 0.3, 0.1 + hgt], c[4], 1.4, Math.round(L * 0.5), 0.3);
          }
        } else {
          const bx = A * (0.2 + 0.6 * r.next()), by = 0.65 + 0.2 * r.next();
          for (let i = 0; i < 2 + r.int(0, 3); i++) {
            const x = bx + r.gauss() * 0.06, y = by + r.gauss() * 0.04, s = 0.012 + 0.008 * r.next();
            this.queue([x - s, y + s * 0.4, x, y, x + s, y + s * 0.4, x, y + s * 0.15], c[4], 1.5, Math.round(L * 0.4), 0.2);
          }
        }
      }
    }
    this.stage++;
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.2, 1.2);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    this.sceneAge += f.dt;
    // a new wash on a phrase (an onset after a pause in the work), never while one is still being glazed
    this.wait -= f.dt;
    const pace = 0.5 + (f.params.pace ?? 0.5);
    if (this.jobs.length === 0 && this.wait <= 0 && a.silence < 0.6 && (a.onset || kickHit || this.wait < -4)) {
      this.nextPiece(f);
      this.wait = (2.5 + 3 * (1 - a.energySlow)) / pace;
      // after a full landscape and some details, let it fade and begin again
      if (this.stage > 9) this.stage = 0;
    }
    // the old painting slowly fades as new glazes go over it
    this.acc.bind();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    const half = 70 + 80 * (f.params.keep ?? 0.5);
    this.pF.use().f('uK', Math.pow(0.5, f.dt / half));
    blit(gl, this.acc);
    // glaze: a few layers per frame of the current wash, each freshly deformed
    gl.blendFunc(gl.ONE, gl.ONE);
    const perFrame = Math.max(1, Math.round(3 * pace * (0.6 + a.energyFast)));
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (let n = 0; n < perFrame && this.jobs.length; n++) {
      const job = this.jobs[0];
      const band = job.band !== undefined;
      const layer = this.deform(job.pts, 3, 0.18 * job.spread, band);
      const m = layer.length / 3;
      let o = 0;
      if (band) {
        // a strip from the deformed ridge to the band's far edge (any ridge shape fills correctly)
        for (let i = 0; i < m && o < this.verts.length - 4; i++) {
          this.verts[o++] = layer[i * 3]; this.verts[o++] = layer[i * 3 + 1];
          this.verts[o++] = layer[i * 3]; this.verts[o++] = job.band!;
        }
      } else {
        // small convex shapes: a fan from the centroid
        let cx = 0, cy = 0;
        for (let i = 0; i < m; i++) { cx += layer[i * 3]; cy += layer[i * 3 + 1]; }
        cx /= m; cy /= m;
        this.verts[o++] = cx; this.verts[o++] = cy;
        for (let i = 0; i <= m && o < this.verts.length - 2; i++) { const j = i % m; this.verts[o++] = layer[j * 3]; this.verts[o++] = layer[j * 3 + 1]; }
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.verts, 0, o);
      this.pP.use().f('uAspect', this.aspect).f('uDens', job.dens[0], job.dens[1], job.dens[2]).f('uSeed', job.seed + job.done * 3.1);
      gl.drawArrays(band ? gl.TRIANGLE_STRIP : gl.TRIANGLE_FAN, 0, o / 2);
      job.done++;
      if (job.done >= job.layers) this.jobs.shift();
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    this.pS.use().tex('uD', this.acc.tex).v3('uPaper', lin(this.pal.colors[0])).f('uPx', this.px);
    blit(gl, out);
  }
  dispose() {
    this.acc?.dispose();
    this.ctx.gl.deleteBuffer(this.buf);
    this.ctx.gl.deleteVertexArray(this.vao);
  }
}

export const wash: ArtworkDef = {
  id: 'wash',
  name: 'Wash',
  collection: 'Painterly',
  blurb: 'A watercolour landscape painted by the music in soft glazes: sky, far hills, near hills, then reeds and birds. The music shapes every ridge.',
  palettes,
  roles: ['Paper', 'Sky', 'Far hills', 'Near hills', 'Foreground', 'Sun and birds'],
  tint: 3,
  controls: [
    { id: 'pace', label: 'Pace', hint: 'How quickly the painting grows', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'layers', label: 'Softness', hint: 'More glaze layers make softer, deeper washes', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'keep', label: 'Keep', hint: 'How long the painting stays before it fades away', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.03, bloom: 0, vignette: 0.1, lift: [0.003, 0.003, 0.002], gain: [1, 0.995, 0.985], gamma: 1, saturation: 0.97 },
  ambientFps: 30,
  create: (ctx) => new Wash(ctx),
};
