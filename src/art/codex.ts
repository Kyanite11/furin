// Codex — studies in the manner of Leonardo's notebooks: red-chalk construction
// geometry, then sepia pen over it: water volutes, flight curves, hatching, and
// blocks of mirror-script-like marks (abstract, never readable). The music
// paces the pen; phrases start a new study; old ones fade like erased chalk.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type Frame, type Palette } from './types';
import { RIBBON_FRAG_HEAD, RIBBON_VERT, blendAdd } from './lib/gfx';
import { PenArt, paperProgram } from './lib/penart';
import { Rng, clamp } from '../lib/rng';

const PEN = RIBBON_FRAG_HEAD + `
uniform float uPx;
uniform float uChalk;
uniform float uSeed;
void main() {
  float cov = ribbonCoverage(uPx);
  float flow = 0.8 + 0.4 * vnoise(vec2(vData.y * 600.0, uSeed));
  float a = cov * vData.z * flow;
  fragColor = uChalk > 0.5 ? vec4(0.0, a, 0.0, 1.0) : vec4(a, 0.0, 0.0, 1.0);
}`;

// laid paper with foxing and darker edges
const PAPER = paperProgram(1);

const SHOW = PRELUDE + `
uniform sampler2D uAcc;
uniform sampler2D uPaper;
uniform vec3 uBg, uInk, uChalk, uStain;
uniform float uAspect;
uniform float uDark;
void main() {
  vec4 s = texture(uAcc, vUv);
  vec3 pp = texture(uPaper, vUv).rgb;
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  // paper: laid texture, uneven tone, foxing spots, darker toward the edges
  vec3 bg = uBg * (0.94 + 0.1 * pp.r) * (0.985 + 0.02 * pp.g);
  float fox = smoothstep(0.72, 0.9, fbm(p * 7.0 + 3.0, 3)) * 0.5 + smoothstep(0.8, 0.95, vnoise(p * 40.0)) * 0.25;
  bg = mix(bg, bg * uStain, fox * 0.35);
  vec2 e = min(vUv, 1.0 - vUv);
  float edge = 1.0 - smoothstep(0.0, 0.07, min(e.x * uAspect, e.y) + (vnoise(p * 9.0) - 0.5) * 0.03);
  bg = mix(bg, bg * uStain, edge * 0.22);
  // chalk sits only on the paper's peaks: granular
  float chalk = s.g * smoothstep(0.25, 0.75, pp.b + 0.35 * pp.r);
  vec3 col = bg;
  vec3 cr = clamp(uChalk / max(uBg, vec3(1e-3)), vec3(1e-3), vec3(1.0));
  col *= pow(cr, vec3(clamp(chalk * 0.9, 0.0, 1.0)));
  vec3 ir = clamp(uInk / max(uBg, vec3(1e-3)), vec3(1e-3), vec3(1.0));
  float ink = 1.0 - exp(-s.r * 1.3);
  col *= pow(ir, vec3(ink));
  if (uDark > 0.5) {
    col = mix(uBg * (0.9 + 0.15 * pp.r), uInk, ink) + uChalk * chalk * 0.6;
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // paper, ink, chalk, stain
  { id: 'sepia', name: 'Sepia', colors: ['#e9dcbf', '#4a2f1d', '#b0603f', '#c9a676'] },
  { id: 'chalk', name: 'Red chalk', colors: ['#ecdfc6', '#7a3423', '#c0573a', '#cfa47a'] },
  { id: 'silver', name: 'Silverpoint', colors: ['#e4ded0', '#3d3f45', '#8a8d93', '#bdb39c'] },
  { id: 'blueprint', name: 'Blueprint ink', colors: ['#e7e2d4', '#1f3557', '#6a83a8', '#b9ae92'] },
];

interface PenStroke { pts: number[]; chalk: boolean; speed: number; drawn: number; w: number; a: number }

class Codex extends PenArt {
  private pPen: Program;
  private pShow: Program;
  private rng = new Rng();
  private queue: PenStroke[] = [];
  private active: PenStroke | null = null;
  private studies: { x: number; y: number; r: number; age: number }[] = [];
  private wait = 0;
  private t = 0;
  constructor(ctx: ArtContext) {
    super(ctx, 'codex', PAPER, palettes[0], 4096);
    this.pPen = ctx.program('codex.pen', PEN, RIBBON_VERT);
    this.pShow = ctx.program('codex.show', SHOW);
  }

  // ------------------------------------------------------------ studies
  private polyline(fn: (s: number) => [number, number], n: number, w: number, a: number, chalk: boolean, wobble = 0.0012, press?: (s: number) => number): PenStroke {
    const pts: number[] = [];
    const ph = this.rng.next() * 10;
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const [x, y] = fn(s);
      const j = wobble * (Math.sin(s * 23 + ph) * 0.6 + Math.sin(s * 57 + ph * 2) * 0.4);
      const pr = press ? press(s) : 1;
      pts.push(x + j, y - j * 0.7, w * pr, a);
    }
    return { pts, chalk, speed: 1, drawn: 0, w, a };
  }

  private construction(cx: number, cy: number, R: number) {
    const r = this.rng, out: PenStroke[] = [];
    const cw = 0.0011, ca = 0.55;
    // circle by compass, a touch over 360°
    const a0 = r.next() * 6.28;
    out.push(this.polyline((s) => [cx + Math.cos(a0 + s * 6.4) * R, cy + Math.sin(a0 + s * 6.4) * R], 140, cw, ca, true, 0.0006));
    // diameters and a ruled guide
    for (let k = 0; k < r.int(2, 3); k++) {
      const a = a0 + (k * Math.PI) / r.pick([2, 3, 4]);
      out.push(this.polyline((s) => { const t = s * 2 - 1; return [cx + Math.cos(a) * R * 1.12 * t, cy + Math.sin(a) * R * 1.12 * t]; }, 30, cw * 0.9, ca * 0.8, true, 0.0004));
    }
    // inscribed polygon
    const sides = r.pick([3, 4, 6]);
    const pa = r.next() * 6.28;
    out.push(this.polyline((s) => {
      const f = s * sides, i = Math.floor(f), t = f - i;
      const p0 = pa + (i / sides) * 6.283, p1 = pa + ((i + 1) / sides) * 6.283;
      return [cx + R * (Math.cos(p0) * (1 - t) + Math.cos(p1) * t), cy + R * (Math.sin(p0) * (1 - t) + Math.sin(p1) * t)];
    }, sides * 12, cw * 0.8, ca * 0.7, true, 0.0004));
    // proportion ticks along the base
    const by = cy - R * 1.25;
    out.push(this.polyline((s) => [cx - R + s * 2 * R, by], 30, cw * 0.8, ca * 0.6, true, 0.0003));
    for (const t of [0, 0.382, 0.618, 1]) {
      const x = cx - R + t * 2 * R;
      out.push(this.polyline((s) => [x, by - 0.008 + s * 0.016], 3, cw * 0.8, ca * 0.7, true, 0));
    }
    return out;
  }

  private vortex(cx: number, cy: number, R: number) {
    const r = this.rng, out: PenStroke[] = [];
    const pw = 0.00095, pa = 0.9;
    const dir = r.sign();
    const arms = r.int(4, 6);
    for (let k = 0; k < arms; k++) {
      const a0 = (k / arms) * 6.283 + r.range(-0.2, 0.2);
      const turns = r.range(1.6, 2.6);
      const b = r.range(0.16, 0.24);
      out.push(this.polyline((s) => {
        const th = s * turns * 6.283;
        const rr = R * Math.exp(-b * th) * (1 + 0.04 * Math.sin(th * 3));
        return [cx + Math.cos(a0 + dir * th) * rr, cy + Math.sin(a0 + dir * th) * rr * 0.92];
      }, 160, pw, pa, false, 0.0006, (s) => 0.6 + 0.5 * Math.sin(Math.PI * s)));
    }
    // streamlines entering from one side, bending into the eddy
    const side = r.sign();
    for (let k = 0; k < r.int(4, 7); k++) {
      const y0 = cy + R * (0.5 + k * 0.18) * (k % 2 ? 1 : -1) * 0.8;
      out.push(this.polyline((s) => {
        const x = cx + side * R * (2.4 - s * 2.0);
        const pull = s * s;
        const yy = y0 + (cy - y0) * pull * 0.55 + Math.sin(s * 5 + k) * R * 0.05;
        return [x, yy];
      }, 60, pw * 0.8, pa * 0.75, false, 0.0008, (s) => 0.4 + 0.6 * s));
    }
    // hatching on the shadow side of the eddy
    const ha = r.next() * 6.28;
    for (let k = 0; k < 14; k++) {
      const t = k / 13;
      const a = ha + t * 1.6;
      const x = cx + Math.cos(a) * R * 0.75, y = cy + Math.sin(a) * R * 0.75;
      const L = R * 0.18;
      out.push(this.polyline((s) => [x + (s - 0.5) * L * 0.7, y + (s - 0.5) * L], 4, pw * 0.7, pa * 0.6, false, 0.0002));
    }
    return out;
  }

  private flight(cx: number, cy: number, R: number) {
    const r = this.rng, out: PenStroke[] = [];
    const pw = 0.0009, pa = 0.85;
    const dir = r.sign();
    // the wing's leading edge, then feathers fanning from it
    const lead = (s: number): [number, number] => [cx - dir * R * 1.1 + dir * s * R * 2.2, cy + Math.sin(Math.PI * s) * R * 0.55 - s * R * 0.2];
    out.push(this.polyline(lead, 80, pw * 1.2, pa, false, 0.0007));
    for (let k = 0; k < 11; k++) {
      const s = 0.12 + (k / 10) * 0.85;
      const [x, y] = lead(s);
      const L = R * (0.35 + 0.45 * Math.sin(Math.PI * (k / 10)));
      const ang = -Math.PI / 2 - dir * (0.3 + k * 0.07);
      out.push(this.polyline((t) => [x + Math.cos(ang) * L * t + dir * t * t * L * 0.15, y + Math.sin(ang) * L * t], 14, pw * 0.8, pa * 0.8, false, 0.0004, (t) => 1 - 0.6 * t));
    }
    // trajectory: a dashed parabola
    const y0 = cy + R * 1.3;
    for (let k = 0; k < 9; k++) {
      const s0 = k / 9, s1 = s0 + 0.06;
      out.push(this.polyline((t) => { const s = s0 + (s1 - s0) * t; return [cx - R * 1.6 + s * R * 3.2, y0 + Math.sin(Math.PI * s) * R * 0.35]; }, 6, pw * 0.6, pa * 0.6, false, 0));
    }
    return out;
  }

  /** Mirror-script-like marks: rows written right to left. Abstract, unreadable. */
  private annotation(x1: number, y: number, wRow: number, rows: number) {
    const r = this.rng, out: PenStroke[] = [];
    const pw = 0.0006, pa = 0.8;
    const h = 0.011;
    for (let row = 0; row < rows; row++) {
      let x = x1 - r.range(0, 0.01);
      const yy = y - row * h * 2.1;
      const end = x1 - wRow * r.range(0.7, 1);
      while (x > end) {
        // one "word": a few loops and hooks
        const n = r.int(2, 5);
        const pts: [number, number][] = [];
        for (let k = 0; k < n * 3; k++) {
          const u = k / 3;
          pts.push([x - u * h * 0.55 + r.range(-0.002, 0.002), yy + (k % 3 === 1 ? h * r.range(0.3, 1.1) : r.range(-0.002, 0.003))]);
        }
        const word = pts;
        out.push(this.polyline((s) => {
          const f = s * (word.length - 1), i = Math.floor(f), t = f - i;
          const a = word[i], b = word[Math.min(word.length - 1, i + 1)];
          return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        }, n * 9, pw, pa, false, 0.0003));
        x -= n * h * 0.55 + r.range(0.006, 0.012);
      }
    }
    return out;
  }

  private newStudy(f: Frame) {
    const r = this.rng;
    const A = f.aspect;
    // pick a place away from recent studies
    let best = { x: A / 2, y: 0.5 }, bs = -1e9;
    for (let k = 0; k < 14; k++) {
      const x = r.range(A * 0.2, A * 0.8), y = r.range(0.3, 0.7);
      let s = r.next() * 0.1;
      for (const st of this.studies) s -= Math.exp(-st.age / 60) / (0.05 + Math.hypot(x - st.x, y - st.y));
      if (s > bs) { bs = s; best = { x, y }; }
    }
    const R = r.range(0.14, 0.2) * (f.params.scale ?? 1);
    const strokes: PenStroke[] = [];
    if ((f.params.construction ?? 0.6) > 0.05) strokes.push(...this.construction(best.x, best.y, R * 1.05));
    const kind = f.audio.energySlow > 0.55 ? 'flight' : r.chance(0.65) ? 'vortex' : 'flight';
    strokes.push(...(kind === 'vortex' ? this.vortex(best.x, best.y, R) : this.flight(best.x, best.y, R)));
    if ((f.params.annotation ?? 0.6) > 0.05) {
      const side = best.x > A / 2 ? -1 : 1;
      const ax = side > 0 ? best.x + R * 1.5 + 0.18 : best.x - R * 1.5;
      strokes.push(...this.annotation(clamp(ax, 0.2, A - 0.02), best.y + R * 0.6, 0.16, Math.round(3 + 5 * (f.params.annotation ?? 0.6))));
    }
    this.queue.push(...strokes);
    this.studies.push({ ...best, r: R, age: 0 });
    if (this.studies.length > 6) this.studies.shift();
  }

  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    this.prepare();
    this.t += f.dt;
    for (const s of this.studies) s.age += f.dt;
    const keep = Math.pow(0.5, f.dt / 55);
    this.fade([keep, Math.pow(0.5, f.dt / 40), 1, 1]);

    if (!this.active && !this.queue.length) {
      this.wait += f.dt;
      if (!this.studies.length || (a.silence < 0.6 && ((this.wait > 2 && (a.onset || a.bigMoment)) || this.wait > 6))) { this.wait = 0; this.newStudy(f); }
    }
    if (!this.active && this.queue.length) {
      // the next stroke waits for a note, but never long
      this.wait += f.dt;
      if (a.silence < 0.6 && (a.onset || this.wait > 0.5 || this.queue[0].chalk)) { this.active = this.queue.shift()!; this.wait = 0; }
    }
    if (this.active) {
      const st = this.active;
      const n = st.pts.length / 4;
      // pen speed in points per second: the music hurries the hand
      // silence lifts the pen; loudness races it; each beat presses the nib down
      const lively = 0.4 + f.shared.lively * 1.2;
      const pps = a.silence > 0.6 ? 0 : (st.chalk ? 90 : 120) * (0.15 + 2.2 * a.energyFast * lively) * f.motion + 6;
      const from = Math.floor(st.drawn);
      st.drawn = Math.min(n - 1, st.drawn + pps * f.dt);
      const to = Math.floor(st.drawn);
      if (to > from) {
        const seg = st.pts.slice(from * 4, (to + 1) * 4);
        const press = st.chalk ? 1 : 0.65 + 0.45 * a.energyFast * lively + 1.1 * a.kick * lively;
        const wmul = (0.7 + 0.6 * (f.params.weight ?? 0.5)) * press;
        for (let i = 0; i < seg.length; i += 4) seg[i + 2] *= wmul;
        this.ribbon.reset();
        this.ribbon.line(seg, this.px, this.t);
        blendAdd(gl);
        this.acc.bind();
        this.pPen.use().f('uAspect', f.aspect).f('uPx', this.px).f('uChalk', st.chalk ? 1 : 0).f('uSeed', this.seed);
        this.ribbon.draw();
        gl.disable(gl.BLEND);
      }
      if (st.drawn >= n - 1) this.active = null;
    }

    const c = this.pal.colors;
    this.pShow.use().tex('uAcc', this.acc.tex).tex('uPaper', this.paper.tex)
      .v3('uBg', lin(c[0])).v3('uInk', lin(c[1])).v3('uChalk', lin(c[2])).v3('uStain', lin(c[3]))
      .f('uAspect', f.aspect).f('uDark', this.pal.dark ? 1 : 0);
    blit(gl, out);
  }
}

export const codex: ArtworkDef = {
  id: 'codex',
  name: 'Codex',
  collection: 'Line',
  blurb: 'Notebook studies of water and flight. The music moves the pen: loudness races it, beats press the nib.',
  palettes,
  roles: ['Paper', 'Ink', 'Chalk', 'Stain'],
  tint: 2,
  controls: [
    { id: 'construction', label: 'Construction', hint: 'Compass and ruler guides in chalk', min: 0, max: 1, step: 0.01, default: 0.6 },
    { id: 'annotation', label: 'Annotation', hint: 'Blocks of handwriting-like marks', min: 0, max: 1, step: 0.01, default: 0.6 },
    { id: 'weight', label: 'Line weight', hint: 'Thickness of pen and chalk', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { pulse: 0.6, grain: 0.04, bloom: 0, vignette: 0.12, lift: [0.006, 0.004, 0.002], gain: [1, 0.99, 0.96], gamma: 1, saturation: 0.92 },
  ambientFps: 30,
  create: (ctx) => new Codex(ctx),
};
