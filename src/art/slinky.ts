// Slinky — after the deco posters with tubes of offset shapes. Each ring is
// a moment of the music: its size is how loud that moment was, and its offset
// follows the melody. Arrange them as a diagonal tube, twin braid, helix coil
// or concentric stack over flat poster fields of colour.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { RIBBON_FRAG_HEAD, RIBBON_VERT, Ribbon, blendAlpha, blendOff } from './lib/gfx';
import { env } from '../audio/features';

const N = 64;

const FIELDS = PRELUDE + `
uniform float uAspect;
uniform int uPath;
uniform vec3 uA, uB, uC, uD;
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 c = p - vec2(uAspect * 0.5, 0.5);
  vec3 col;
  if (uPath == 3) {
    // Concentric Swiss poster discs behind the stack
    float r = length(c);
    col = r < 0.22 ? uC : r < 0.42 ? uB : r < 0.68 ? uD : uA;
  } else if (uPath == 2) {
    // Vertical architectural stripes for the helix
    float s = c.x;
    col = s < -0.35 ? uA : s < 0.0 ? uB : s < 0.35 ? uC : uD;
  } else {
    // Flat fields cut on a 40-degree diagonal, like the poster's bands
    vec2 n = normalize(vec2(1.0, 1.2));
    float s = dot(c, n);
    col = s < -0.28 ? uA : s < -0.05 ? uB : s < 0.22 ? uC : uD;
  }
  col *= 0.97 + 0.05 * fbm(p * 6.0, 3);
  fragColor = vec4(col, 1.0);
}`;
const LINE = RIBBON_FRAG_HEAD + `
uniform float uPx;
uniform vec3 uCol;
void main() { fragColor = vec4(uCol, ribbonCoverage(uPx) * vData.z); }`;

const palettes: Palette[] = [
  // fields 1-4, near rings, far rings
  { id: 'poster', name: 'Poster', colors: ['#16161a', '#474552', '#e8221b', '#e3c98d', '#d9d6cf', '#e8c98a'] },
  { id: 'night', name: 'Night', colors: ['#0d0f14', '#1d2330', '#2f3b52', '#121418', '#f2e6cc', '#ff7a4a'], dark: true },
  { id: 'cream', name: 'Cream', colors: ['#f1e6cf', '#e3cfa8', '#d4482d', '#2c3e50', '#1c1b1a', '#d4482d'] },
  { id: 'mint', name: 'Mint', colors: ['#0b1412', '#1d3a34', '#e8f4ee', '#2a5c52', '#e8f4ee', '#7fe0c0'], dark: true },
];

class Slinky implements ArtworkInstance {
  private pF: Program; private pL: Program;
  private ribbon: Ribbon;
  private pal = palettes[0];
  private hist: { r: number; o: number; b: number }[] = [];
  private acc = 0;
  private lv = 0; private off = 0;
  private h = 1;
  private pts: number[] = [];
  private t = 0;
  constructor(private ctx: ArtContext) {
    this.pF = ctx.program('slinky.fields', FIELDS);
    this.pL = ctx.program('slinky.line', LINE, RIBBON_VERT);
    this.ribbon = new Ribbon(ctx.gl, 16384);
  }
  resize(_w: number, h: number) { this.h = h; }
  setPalette(p: Palette) { this.pal = p; }
  private drawLoop(cx: number, cy: number, r: number, sq: number, rot: number, shape: number, px: number, lw: number, alpha: number, col: number[], A: number) {
    const pts = this.pts;
    pts.length = 0;
    const ca = Math.cos(rot), sa = Math.sin(rot);
    if (shape === 0) {
      // Smooth circle / ellipse
      const segs = 80;
      for (let k = 0; k <= segs; k++) {
        const th = (k / segs) * Math.PI * 2;
        const ex = Math.cos(th) * r, ey = Math.sin(th) * r * sq;
        pts.push(cx + ex * ca - ey * sa, cy + ex * sa + ey * ca, px * lw, alpha);
      }
    } else if (shape === 1) {
      // Deco square (rotated along path)
      const s = r * 0.85;
      const verts: [number, number][] = [[-s, -s * sq], [s, -s * sq], [s, s * sq], [-s, s * sq], [-s, -s * sq]];
      for (const [ex, ey] of verts) pts.push(cx + ex * ca - ey * sa, cy + ex * sa + ey * ca, px * lw, alpha);
    } else {
      // Sharp diamond / hexagon
      const sides = 6;
      for (let k = 0; k <= sides; k++) {
        const th = (k / sides) * Math.PI * 2;
        const ex = Math.cos(th) * r, ey = Math.sin(th) * r * sq;
        pts.push(cx + ex * ca - ey * sa, cy + ex * sa + ey * ca, px * lw, alpha);
      }
    }
    this.ribbon.reset();
    this.ribbon.line(pts, px, 0);
    this.pL.use().f('uAspect', A).f('uPx', px).f('uCol', col[0], col[1], col[2]);
    this.ribbon.draw();
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    this.t += f.dt;
    this.lv = env(this.lv, a.energyFast, f.realDt, 0.05, 0.3);
    this.off = env(this.off, (a.centroid - 0.5) * 1.2 - (a.bands[0] + a.bands[1]) * 0.3, f.realDt, 0.15, 0.4);

    this.acc += f.dt;
    const step = 0.085 - 0.04 * (f.params.speed ?? 0.5);
    while (this.acc > step) {
      this.acc -= step;
      this.hist.unshift({ r: 0.52 + 0.58 * this.lv * lively, o: this.off, b: a.bands[0] });
      if (this.hist.length > N) this.hist.length = N;
    }
    const path = Math.round(f.params.path ?? 0);
    const shape = Math.round(f.params.shape ?? 0);

    const c = this.pal.colors.map(lin);
    this.pF.use().f('uAspect', f.aspect).i('uPath', path).v3('uA', c[0]).v3('uB', c[1]).v3('uC', c[2]).v3('uD', c[3]);
    blit(gl, out);
    out.bind();
    blendAlpha(gl);

    const px = 1 / Math.max(1, this.h);
    const A = f.aspect;
    const R = 0.24 * (0.65 + 0.65 * (f.params.size ?? 0.5));
    const bend = 0.12 * Math.sin(this.t * 0.09);

    for (let i = this.hist.length - 1; i >= 0; i--) {
      const h = this.hist[i];
      const u = i / (N - 1);
      const col = c[4].map((x, j) => x + (c[5][j] - x) * u);
      const lw = i === 0 ? 1.5 : 0.95;
      const alpha = 1 - u * 0.52;

      if (path === 0) {
        // Diagonal tube
        const dirX = 0.62, dirY = 0.78, len = 0.76;
        const cx = A * 0.36 + dirX * len * u * 0.9 - dirY * (h.o * 0.07 + bend * u * u);
        const cy = 0.34 + dirY * len * u * 0.62 + dirX * (h.o * 0.07 + bend * u * u);
        this.drawLoop(cx, cy, R * h.r, 0.82, 0.66, shape, px, lw, alpha, col, A);
      } else if (path === 1) {
        // Twin braided tubes crossing across the frame
        const xBase = A * (0.14 + 0.72 * u);
        const wave = Math.sin(u * Math.PI * 2.5 + this.t * 0.45) * 0.16;
        const offset = h.o * 0.06;
        const colB = c[5].map((x, j) => x + (c[4][j] - x) * u);
        this.drawLoop(xBase, 0.5 + wave + offset, R * 0.68 * h.r, 0.86, u * 1.4, shape, px, lw, alpha, col, A);
        this.drawLoop(xBase, 0.5 - wave - offset, R * 0.68 * h.r, 0.86, -u * 1.4, shape, px, lw, alpha, colB, A);
      } else if (path === 2) {
        // Ascending spiral helix
        const ang = u * Math.PI * 3.2 + this.t * 0.35;
        const rad = 0.14 + 0.12 * Math.sin(u * Math.PI) + h.b * 0.05;
        const cx = A * 0.5 + Math.cos(ang) * rad * 1.45;
        const cy = 0.12 + 0.76 * u + Math.sin(ang) * 0.04;
        this.drawLoop(cx, cy, R * 0.72 * h.r, 0.58, ang * 0.25, shape, px, lw, alpha, col, A);
      } else {
        // Concentric depth stack radiating from center
        const scale = 0.22 + 1.35 * (1 - u);
        const cx = A * 0.5 + h.o * 0.09 * u;
        const cy = 0.5 + Math.sin(this.t * 0.25 + u * 3) * 0.03 * u;
        this.drawLoop(cx, cy, R * 0.95 * scale * (0.65 + 0.45 * h.r), 1.0, u * 0.55 + this.t * 0.06, shape, px, lw, alpha, col, A);
      }
    }
    blendOff(gl);
  }
  dispose() { this.ribbon.dispose(); }
}

export const slinky: ArtworkDef = {
  id: 'slinky',
  name: 'Slinky',
  collection: 'Poster',
  blurb: 'A poster study of stacked shapes over flat color fields: diagonal tubes, twin braids, spiral helices or concentric stacks shaped by the music.',
  palettes,
  roles: ['Field 1', 'Field 2', 'Field 3', 'Field 4', 'Near rings', 'Far rings'],
  tint: 2,
  controls: [
    { id: 'path', label: 'Form', hint: 'How the stack travels across the poster', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Diagonal', 'Twin braid', 'Helix', 'Concentric'][Math.round(v)] ?? '' },
    { id: 'shape', label: 'Ring', hint: 'Shape of each stacked ring', min: 0, max: 2, step: 1, default: 0, format: (v) => ['Circle', 'Square', 'Hexagon'][Math.round(v)] ?? '' },
    { id: 'size', label: 'Size', hint: 'How large the rings are', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'speed', label: 'Pace', hint: 'How quickly new rings join the stack', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.07, bloom: 0, vignette: 0.14, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Slinky(ctx),
  variants: [
    { name: 'Poster tube', params: { path: 0, shape: 0, size: 0.5, speed: 0.5 }, palette: 'poster' },
    { name: 'Twin braid', params: { path: 1, shape: 0, size: 0.55, speed: 0.65 }, palette: 'night' },
    { name: 'Helix coil', params: { path: 2, shape: 2, size: 0.6, speed: 0.55 }, palette: 'cream' },
    { name: 'Square stack', params: { path: 3, shape: 1, size: 0.5, speed: 0.45 }, palette: 'mint' },
    { name: 'Deco column', params: { path: 0, shape: 1, size: 0.62, speed: 0.4 }, palette: 'cream' },
  ],
};
