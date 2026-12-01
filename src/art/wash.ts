// Wash — a fluid wet-on-wet watercolor landscape painted continuously by the
// music. Soft, overlapping glazes bloom organically into cold-press paper:
// sky washes, distant ridges, nearer hills, mist, reeds, and birds emerge
// smoothly over time rather than popping in abruptly.

import { PRELUDE, Target, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { paperGlsl } from './lib/gfx';
import { Rng } from '../lib/rng';
import { env, SPEC_N } from '../audio/features';

const POLY_V = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
uniform float uAspect;
void main() { gl_Position = vec4(aPos.x / uAspect * 2.0 - 1.0, aPos.y * 2.0 - 1.0, 0.0, 1.0); }`;
const POLY_F = PRELUDE.replace('in vec2 vUv;', '') + `
uniform vec3 uDens;     // optical density to add (per channel)
uniform float uSeed;
void main() {
  // soft organic granulation & wet pigment pooling
  float n1 = vnoise(gl_FragCoord.xy * 0.025 + uSeed);
  float n2 = vnoise(gl_FragCoord.xy * 0.075 - uSeed * 0.7);
  float m = smoothstep(0.22, 0.78, n1 * 0.65 + n2 * 0.35);
  fragColor = vec4(uDens * (0.28 + 0.72 * m), 1.0);
}`;
const FADE = PRELUDE + `
uniform float uK;
void main() { fragColor = vec4(vec3(uK), 1.0); }`;
const RIDGE_N = 24;
const SHOW = PRELUDE + paperGlsl(0) + `
uniform sampler2D uD;
uniform vec3 uPaper;
uniform float uPx, uAspect, uPencil, uLineW;
uniform float uRidge[${RIDGE_N}];
void main() {
  vec3 d = texture(uD, vUv).rgb;
  vec2 q = gl_FragCoord.xy / uPx;
  vec3 tex = paperTex(q, 0.0);
  // pigment settles deeper into the hollows of cold-press paper
  vec3 dens = d * (0.82 + 0.38 * (1.0 - tex.r));
  vec3 col = uPaper * (0.955 + 0.07 * tex.r) * exp(-dens);
  // the pencil underdrawing: where the next hill will go, moving live with the spectrum;
  // on the next note the painter lays the wash along it
  float fx = clamp((vUv.x * uAspect + 0.05) / (uAspect + 0.1), 0.0, 1.0) * ${(RIDGE_N - 1).toFixed(1)};
  int i = int(min(fx, ${(RIDGE_N - 2).toFixed(1)}));
  float t = fx - float(i);
  float ry = mix(uRidge[i], uRidge[i + 1], t * t * (3.0 - 2.0 * t));
  float dist = abs(vUv.y - ry);
  float graphite = (0.55 + 0.45 * vnoise(q * 0.35)) * smoothstep(0.25, 0.7, vnoise(vec2(vUv.x * 40.0, 3.0)));
  col *= 1.0 - uPencil * 0.42 * graphite * (1.0 - smoothstep(uLineW * 0.4, uLineW * 1.4, dist));
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // paper, sky, far hills, near hills, reeds/foreground, accent (sun, birds)
  { id: 'dawn', name: 'Dawn', colors: ['#f3eee3', '#e8b9a0', '#9aa6c6', '#5a6e8a', '#36413a', '#e07a4a'] },
  { id: 'lake', name: 'Lake', colors: ['#f2efe6', '#a9c4d6', '#7a9a8a', '#3f5f5a', '#28342e', '#d9a24a'] },
  { id: 'autumn', name: 'Autumn', colors: ['#f4ede0', '#f0c890', '#c4785a', '#7a4a3a', '#3a2a22', '#a8322a'] },
  { id: 'ink', name: 'Sumi wash', colors: ['#f1ece2', '#c9c6bf', '#8c8a86', '#4f4e4c', '#22211f', '#a8322a'] },
];

interface Job {
  pts: number[];
  dens: number[];
  layers: number;
  done: number;
  spread: number;
  seed: number;
  band?: number;
}

class Wash implements ArtworkInstance {
  private acc!: Target;
  private pP: Program; private pF: Program; private pS: Program;
  private vao: WebGLVertexArrayObject; private buf: WebGLBuffer;
  private verts = new Float32Array(4096 * 2);
  private w = 0; private h = 0; private px = 1; private aspect = 1.6;
  private pal = palettes[0];
  private rng = new Rng();
  private jobs: Job[] = [];
  private stage = 0;
  private ridge = new Float32Array(RIDGE_N);
  private nextShape = Math.random() * 10;
  private wait = 0.15;
  private glazeAcc = 0;
  private sm = new Float32Array(SPEC_N);
  private kickPrev = 0;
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
    // 32-bit: the slow per-frame fade below would otherwise run many times too fast on half floats
    // (blending into 32-bit float needs EXT_float_blend)
    this.acc = new Target(gl, w, h, this.ctx.caps.floatRT, true, gl.CLAMP_TO_EDGE, !!gl.getExtension('EXT_float_blend'));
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
        out.push(
          (ax + bx) / 2 + (open ? 0 : this.rng.gauss() * len * amt * v),
          (ay + by) / 2 + this.rng.gauss() * len * amt * v * (open ? 0.52 : 1),
          v * 0.9,
        );
      }
      p = out;
    }
    return p;
  }
  private queue(pts: number[], color: string, strength: number, layers: number, spread: number, band?: number) {
    const base: number[] = [];
    for (let i = 0; i < pts.length; i += 2) base.push(pts[i], pts[i + 1], 1);
    const firm = this.deform(base, 2, 0.34 * spread, band !== undefined);
    this.jobs.push({ pts: firm, dens: this.density(color, strength / layers), layers, done: 0, spread, seed: this.rng.next() * 100, band });
  }
  private land(y: number, height: number, bottom: number, rough: number, color: string, strength: number, layers: number) {
    const A = this.aspect;
    const pts: number[] = [];
    const N = 14;
    // the ridge follows the pencil line that has been tracing the music
    const shape = this.nextShape;
    this.nextShape = this.rng.next() * 10;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const k = Math.min(SPEC_N - 1, Math.floor(u * (SPEC_N - 1)));
      const ridge = y + height * (0.35 + 0.65 * this.sm[k]) * (0.6 + 0.4 * Math.sin(u * 5 + shape)) + (this.rng.next() - 0.5) * rough;
      pts.push(-0.05 + (A + 0.1) * u, ridge);
    }
    this.queue(pts, color, strength, layers, 1.05, bottom);
  }
  private nextPiece(f: Frame) {
    const c = this.pal.colors;
    const A = this.aspect, r = this.rng;
    const lively = 0.4 + f.shared.lively * 1.2;
    // Many whisper-thin layers so washes bloom continuously into wet paper instead of popping in
    const L = Math.round(32 + 34 * (f.params.layers ?? 0.55));
    switch (this.stage) {
      case 0: {
        const y0 = 0.44 + r.next() * 0.1;
        const sky: number[] = [];
        for (let i = 0; i <= 10; i++) sky.push(-0.05 + (A + 0.1) * i / 10, y0 + 0.03 * Math.sin(i * 1.3 + r.next() * 6));
        this.queue(sky, c[1], 0.65, L, 1.0, 1.05);
        if (r.chance(0.65)) {
          const sx = A * (0.25 + 0.5 * r.next()), sy = 0.68 + 0.12 * r.next(), sr = 0.048 + 0.028 * r.next();
          const pts: number[] = [];
          // a round sun: many points and little deformation, so its glazes soften the edge instead of faceting it
          for (let i = 0; i < 40; i++) { const t = (i / 40) * Math.PI * 2; pts.push(sx + Math.cos(t) * sr, sy + Math.sin(t) * sr); }
          this.queue(pts, c[5], 0.85, Math.round(L * 0.9), 0.22);
        }
        break;
      }
      case 1: this.land(0.42, 0.12 * lively, 0.0, 0.02, c[2], 0.85, L); break;
      case 2: this.land(0.29, 0.10 * lively, 0.0, 0.028, c[3], 1.02, L); break;
      case 3: this.land(0.13, 0.08 * lively, -0.05, 0.028, c[4], 1.18, L); break;
      default: {
        if (r.chance(0.68)) {
          const x0 = A * (0.1 + 0.8 * r.next());
          for (let i = 0; i < 4 + r.int(0, 4); i++) {
            const x = x0 + r.gauss() * 0.055, hgt = 0.08 + 0.1 * r.next() * lively, lean = r.gauss() * 0.022, w = 0.0038;
            this.queue([x - w, 0.08, x + w, 0.08, x + lean + w * 0.3, 0.08 + hgt, x + lean - w * 0.3, 0.08 + hgt], c[4], 1.15, Math.round(L * 0.55), 0.35);
          }
        } else {
          const bx = A * (0.2 + 0.6 * r.next()), by = 0.64 + 0.2 * r.next();
          for (let i = 0; i < 2 + r.int(0, 3); i++) {
            const x = bx + r.gauss() * 0.055, y = by + r.gauss() * 0.04, s = 0.011 + 0.007 * r.next();
            this.queue([x - s, y + s * 0.4, x, y, x + s, y + s * 0.4, x, y + s * 0.15], c[4], 1.25, Math.round(L * 0.45), 0.25);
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

    // Continuously queue overlapping soft washes so the painting breathes fluidly without awkward pauses
    this.wait -= f.dt;
    const pace = 0.45 + (f.params.pace ?? 0.5);
    if (this.jobs.length < 2 && this.wait <= 0 && a.silence < 0.7 && (a.onset || kickHit || this.wait < -0.6)) {
      this.nextPiece(f);
      this.wait = (1.1 + 1.4 * (1 - a.energySlow)) / pace;
      if (this.stage > 8) this.stage = 0;
    }

    // Old pigment softly lifts back into the paper
    this.acc.bind();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    const half = 48 + 75 * (f.params.keep ?? 0.5);
    this.pF.use().f('uK', Math.pow(0.5, f.dt / half));
    blit(gl, this.acc);

    // Fluid wet-on-wet glazing: spread whisper-thin layers gently over time rather than dumping in a burst
    gl.blendFunc(gl.ONE, gl.ONE);
    this.glazeAcc += f.dt * (16 + 22 * pace * (0.5 + a.energySlow));
    const steps = Math.min(3, Math.floor(this.glazeAcc));
    this.glazeAcc -= steps;

    if (steps > 0 && this.jobs.length) {
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      for (let s = 0; s < steps && this.jobs.length; s++) {
        // Interleave active jobs smoothly so wet washes bloom concurrently
        const jobIdx = s % this.jobs.length;
        const job = this.jobs[jobIdx];
        const band = job.band !== undefined;
        // Progressive soft wet bleed: early layers slightly tighter, later layers bloom slightly wider
        const prog = job.done / Math.max(1, job.layers);
        const bleed = (0.14 + 0.12 * prog) * job.spread;
        const layer = this.deform(job.pts, 3, bleed, band);
        const m = layer.length / 3;
        let o = 0;
        if (band) {
          for (let i = 0; i < m && o < this.verts.length - 4; i++) {
            this.verts[o++] = layer[i * 3]; this.verts[o++] = layer[i * 3 + 1];
            this.verts[o++] = layer[i * 3]; this.verts[o++] = job.band!;
          }
        } else {
          let cx = 0, cy = 0;
          for (let i = 0; i < m; i++) { cx += layer[i * 3]; cy += layer[i * 3 + 1]; }
          cx /= m; cy /= m;
          this.verts[o++] = cx; this.verts[o++] = cy;
          for (let i = 0; i <= m && o < this.verts.length - 2; i++) {
            const j = i % m;
            this.verts[o++] = layer[j * 3]; this.verts[o++] = layer[j * 3 + 1];
          }
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.verts, 0, o);
        // Bell-curve opacity per layer so each wash eases in and out like pigment diffusing in water
        const envK = 0.45 + 0.85 * Math.sin(prog * Math.PI);
        this.pP.use().f('uAspect', this.aspect)
          .f('uDens', job.dens[0] * envK, job.dens[1] * envK, job.dens[2] * envK)
          .f('uSeed', job.seed + job.done * 2.7);
        gl.drawArrays(band ? gl.TRIANGLE_STRIP : gl.TRIANGLE_FAN, 0, o / 2);
        job.done++;
        if (job.done >= job.layers) this.jobs.splice(jobIdx, 1);
      }
      gl.bindVertexArray(null);
    }

    gl.disable(gl.BLEND);
    // the pencil line for the next hill
    const ns = this.stage >= 1 && this.stage <= 3 ? this.stage : 1;
    const [ry, rh] = ns === 1 ? [0.42, 0.12] : ns === 2 ? [0.29, 0.1] : [0.13, 0.08];
    const livelyK = 0.4 + f.shared.lively * 1.2;
    for (let i = 0; i < RIDGE_N; i++) {
      const u = i / (RIDGE_N - 1);
      const k = Math.min(SPEC_N - 1, Math.floor(u * (SPEC_N - 1)));
      this.ridge[i] = ry + rh * livelyK * (0.35 + 0.65 * this.sm[k]) * (0.6 + 0.4 * Math.sin(u * 5 + this.nextShape));
    }
    this.pS.use().tex('uD', this.acc.tex).v3('uPaper', lin(this.pal.colors[0])).f('uPx', this.px)
      .f('uAspect', this.aspect).fv('uRidge', this.ridge).f('uPencil', a.silence > 0.6 ? 0 : 1).f('uLineW', 2.2 / Math.max(1, this.h));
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
  blurb: 'A wet-on-wet watercolor landscape blooming softly in layered glazes: sky, distant hills, reeds, and birds shaped by the music.',
  palettes,
  roles: ['Paper', 'Sky', 'Far hills', 'Near hills', 'Foreground', 'Sun and birds'],
  tint: 3,
  controls: [
    { id: 'pace', label: 'Pace', hint: 'How quickly new washes bloom into the paper', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'layers', label: 'Softness', hint: 'More glaze layers create softer, mistier edges', min: 0, max: 1, step: 0.01, default: 0.55 },
    { id: 'keep', label: 'Keep', hint: 'How long earlier washes linger before fading', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.03, bloom: 0, vignette: 0.1, lift: [0.003, 0.003, 0.002], gain: [1, 0.995, 0.985], gamma: 1, saturation: 0.97 },
  ambientFps: 30,
  create: (ctx) => new Wash(ctx),
  variants: [
    { name: 'Dawn Mist', params: { pace: 0.5, layers: 0.65, keep: 0.5 }, palette: 'dawn' },
    { name: 'Still Lake', params: { pace: 0.35, layers: 0.8, keep: 0.7 }, palette: 'lake' },
    { name: 'Autumn Ridge', params: { pace: 0.65, layers: 0.45, keep: 0.45 }, palette: 'autumn' },
    { name: 'Sumi Wash', params: { pace: 0.45, layers: 0.72, keep: 0.6 }, palette: 'ink' },
  ],
};
