// Harmonograph — damped pendulum figures drawn by a fine pen. The music picks
// the frequency ratios and the line weight; phrases start a new figure while
// the old one fades. Ink darkens where lines cross; light adds up.

import { PRELUDE, Target, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { Ribbon, RIBBON_FRAG_HEAD, RIBBON_VERT, paperGlsl, blendAdd, blendOff } from './lib/gfx';
import { Rng, clamp } from '../lib/rng';
import { env } from '../audio/features';

const PEN = RIBBON_FRAG_HEAD + `
uniform float uPx;
uniform float uSeed;
void main() {
  float cov = ribbonCoverage(uPx);
  // a real pen: tiny flow variations along the line
  float flow = 0.85 + 0.3 * vnoise(vec2(vData.y * 900.0, uSeed));
  float a = cov * vData.z * flow;
  fragColor = vec4(a, a * 0.0, 0.0, 1.0);
}`;

const FADE = PRELUDE + `
uniform float uK;
void main() { fragColor = vec4(uK); }`;

const PAPER = PRELUDE + paperGlsl(0) + `
uniform float uPx;
void main() {
  vec2 q = gl_FragCoord.xy / uPx;
  vec3 t = paperTex(q, 0.0);
  fragColor = vec4(t, 1.0);
}`;

const SHOW = PRELUDE + `
uniform sampler2D uAcc;
uniform sampler2D uPaper;
uniform vec3 uBg, uLine, uLine2;
uniform float uDark;
uniform float uWeight;
void main() {
  float d = texture(uAcc, vUv).r * uWeight;
  vec3 pp = texture(uPaper, vUv).rgb;
  float lum = 0.0;
  vec3 col;
  // newest lines warmer, accumulated lines settle into the second colour
  vec3 lc = mix(uLine, uLine2, clamp(d * 0.25, 0.0, 1.0));
  if (uDark > 0.5) {
    vec3 bg = uBg * (0.9 + 0.2 * pp.r);
    col = bg + lc * (1.0 - exp(-d * 1.1)) * 1.15;
  } else {
    vec3 bg = uBg * (0.95 + 0.07 * pp.r) * (0.985 + 0.03 * pp.b);
    vec3 ratio = clamp(lc / max(uBg, vec3(1e-3)), vec3(1e-3), vec3(1.0));
    col = bg * pow(ratio, vec3(1.0 - exp(-d * 0.9)));
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // background, line, settled line
  { id: 'ink', name: 'Ink on paper', colors: ['#ede6d8', '#24272e', '#3b3f52'] },
  { id: 'light', name: 'Light in space', colors: ['#0c0d12', '#f4e7cf', '#8fa6c9'], dark: true },
  { id: 'brass', name: 'Brass', colors: ['#121a17', '#d8b36e', '#9a7a45'], dark: true },
  { id: 'graphite', name: 'Graphite', colors: ['#e9e8e3', '#4a4a48', '#7d7c77'] },
];

// ratio sets from low (simple) to bright (intricate)
const RATIOS: [number, number][] = [[1, 1], [1, 2], [2, 3], [3, 4], [3, 5], [4, 5], [5, 6]];

interface Osc { f: number; p: number; a: number; d: number }

class Harmonograph implements ArtworkInstance {
  private acc!: Target;
  private paper!: Target;
  private pPen: Program; private pFade: Program; private pPaper: Program; private pShow: Program;
  private ribbon: Ribbon;
  private rng = new Rng();
  private x: Osc[] = []; private y: Osc[] = [];
  private t = 0;           // pendulum time
  private last: [number, number] | null = null;
  private along = 0;
  private pal = palettes[0];
  private w = 0; private h = 0; private px = 1;
  private seed = Math.random() * 100;
  private weight = 0.5;
  private figureAge = 0;
  private dirty = true;
  constructor(private ctx: ArtContext) {
    this.pPen = ctx.program('harmonograph.pen', PEN, RIBBON_VERT);
    this.pFade = ctx.program('harmonograph.fade', FADE);
    this.pPaper = ctx.program('harmonograph.paper', PAPER);
    this.pShow = ctx.program('harmonograph.show', SHOW);
    this.ribbon = new Ribbon(ctx.gl, 6000);
    this.newFigure(0.5);
  }
  private newFigure(bright: number) {
    const r = this.rng;
    const [a, b] = RATIOS[clamp(Math.round(bright * (RATIOS.length - 1) + r.gauss() * 0.8), 0, RATIOS.length - 1)];
    const base = r.range(1.6, 2.2);
    const det = r.range(0.002, 0.012) * r.sign();
    // two pendulums per axis (a rotary harmonograph has a third; two is plenty)
    this.x = [
      { f: base * a + det, p: r.next() * 6.28, a: 1, d: r.range(0.004, 0.008) },
      { f: base * b, p: r.next() * 6.28, a: r.range(0.1, 0.35), d: r.range(0.003, 0.01) },
    ];
    this.y = [
      { f: base * b - det * 0.5, p: r.next() * 6.28, a: 1, d: r.range(0.004, 0.008) },
      { f: base * a, p: r.next() * 6.28, a: r.range(0.1, 0.35), d: r.range(0.003, 0.01) },
    ];
    this.t = 0;
    this.amp = 1;
    this.last = null;
    this.figureAge = 0;
  }
  /** Swing amplitude: decays like a real pendulum, and every beat pushes it back out. */
  private amp = 1;
  private shimmer = 0;
  private kickScale = 0;
  private pos(t: number, aspect: number): [number, number] {
    let x = 0, y = 0;
    for (const o of this.x) x += o.a * Math.sin(o.f * t + o.p);
    for (const o of this.y) y += o.a * Math.sin(o.f * t + o.p);
    const k = this.amp * (1 + this.kickScale);
    x *= k; y *= k;
    // bright hits make the pen chatter: a fine ripple on the line
    x += this.shimmer * 0.035 * Math.sin(t * 23.0);
    y += this.shimmer * 0.035 * Math.cos(t * 29.0);
    const s = 0.36 / 1.3;
    return [aspect / 2 + x * s * Math.min(aspect, 1.6) * 0.95, 0.5 + y * s];
  }
  resize(w: number, h: number, pxPerCss: number) {
    if (w === this.w && h === this.h) return;
    const gl = this.ctx.gl;
    const old = this.acc;
    this.acc = new Target(gl, w, h, this.ctx.caps.floatRT);
    this.acc.clear();
    old?.dispose();
    this.paper?.dispose();
    this.paper = new Target(gl, w, h, false);
    this.w = w; this.h = h; this.px = pxPerCss;
    this.dirty = true;
    this.last = null;
  }
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    if (this.dirty) { this.pPaper.use().f('uPx', this.px); blit(gl, this.paper); this.dirty = false; }
    this.figureAge += f.dt;
    // a phrase (big moment) or a spent figure starts anew
    const lively = 0.4 + f.shared.lively * 1.2;
    // the pendulums lose swing on their own; beats push them back out, so the
    // figure breathes outward with the music and spirals in when it rests
    this.amp *= Math.exp(-f.dt * (0.05 + 0.1 * (1 - a.energySlow)));
    this.amp = Math.min(1.08, this.amp + (a.kick * 0.5 + a.energyFast * 0.25) * lively * f.realDt * (1.1 - this.amp) * 1.5);
    this.shimmer = Math.max(this.shimmer * Math.exp(-f.realDt / 0.12), a.snap * lively);
    this.kickScale = a.kick * lively * 0.07 * f.motion;
    const spent = this.amp < 0.12;
    if ((a.bigMoment && this.figureAge > 12) || spent || this.figureAge > 150) this.newFigure(a.centroid);
    this.weight = env(this.weight, 0.25 + 0.6 * a.energyFast * lively + 0.8 * a.kick * lively, f.realDt, 0.03, 0.3);

    // fade the sheet slowly: old figures become ghosts
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    const keep = Math.pow(0.5, f.dt / (this.pal.dark ? 26 : 40));
    this.pFade.use().f('uK', keep);
    blit(gl, this.acc);

    // the pen: advance pendulum time; draw at ~1 point per 0.6 px
    const speed = (0.25 + 2.4 * a.energyFast * lively) * (f.params.speedRatio ?? 1) * f.motion;
    const dtT = f.dt * speed;
    const steps = Math.min(800, Math.max(8, Math.round(dtT * 400)));
    const pts: number[] = [];
    const hw = (0.0006 + 0.0011 * (f.params.weight ?? 0.5)) * (0.6 + 0.9 * this.weight);
    const alpha = (this.pal.dark ? 0.55 : 0.95) * (0.6 + 0.4 * this.weight);
    if (this.last) pts.push(this.last[0], this.last[1], hw, alpha);
    for (let i = 1; i <= steps; i++) {
      const p = this.pos(this.t + (dtT * i) / steps, f.aspect);
      pts.push(p[0], p[1], hw, alpha);
    }
    this.t += dtT;
    this.last = [pts[pts.length - 4], pts[pts.length - 3]];
    this.ribbon.reset();
    this.ribbon.line(pts, 1 / this.h, this.along);
    this.along += dtT;
    blendAdd(gl);
    this.acc.bind();
    this.pPen.use().f('uAspect', f.aspect).f('uPx', 1 / this.h).f('uSeed', this.seed);
    this.ribbon.draw();
    blendOff(gl);

    const c = this.pal.colors;
    this.pShow.use().tex('uAcc', this.acc.tex).tex('uPaper', this.paper.tex)
      .v3('uBg', lin(c[0])).v3('uLine', lin(c[1])).v3('uLine2', lin(c[2] ?? c[1]))
      .f('uDark', this.pal.dark ? 1 : 0).f('uWeight', 1);
    blit(gl, out);
  }
  dispose() { this.acc?.dispose(); this.paper?.dispose(); this.ribbon.dispose(); }
}

export const harmonograph: ArtworkDef = {
  id: 'harmonograph',
  name: 'Harmonograph',
  collection: 'Line',
  blurb: 'Pendulum figures. Beats push the swing out, loudness drives the pen, silence lets it spiral in.',
  palettes,
  roles: ['Ground', 'Line', 'Settled line'],
  tint: 1,
  controls: [
    { id: 'weight', label: 'Line weight', hint: 'Thickness of the pen', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'speedRatio', label: 'Pen speed', hint: 'How fast the pendulums swing', min: 0.4, max: 2, step: 0.01, default: 1 },
  ],
  finish: { pulse: 0.8, grain: 0.04, bloom: 0.06, vignette: 0.16, lift: [0.004, 0.004, 0.006], gain: [1, 1, 1], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Harmonograph(ctx),
};
