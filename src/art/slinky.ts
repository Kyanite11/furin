// Slinky — after the deco posters with tubes of offset circles. Each circle is
// a moment of the music: its size is how loud that moment was, and its offset
// along the tube follows the melody (brightness pulls it up, bass pushes it
// down). The newest circle is at the front; older ones stack back along a
// diagonal into a tube, over flat fields of colour.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { RIBBON_FRAG_HEAD, RIBBON_VERT, Ribbon, blendAlpha, blendOff } from './lib/gfx';
import { env } from '../audio/features';

const N = 56;

const FIELDS = PRELUDE + `
uniform float uAspect;
uniform vec3 uA, uB, uC, uD;
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  // flat fields cut on a 40-degree diagonal, like the poster's bands
  vec2 n = normalize(vec2(1.0, 1.2));
  float s = dot(p - vec2(uAspect * 0.5, 0.5), n);
  vec3 col = s < -0.28 ? uA : s < -0.05 ? uB : s < 0.22 ? uC : uD;
  col *= 0.97 + 0.05 * fbm(p * 6.0, 3);
  fragColor = vec4(col, 1.0);
}`;
const LINE = RIBBON_FRAG_HEAD + `
uniform float uPx;
uniform vec3 uCol;
void main() { fragColor = vec4(uCol, ribbonCoverage(uPx) * vData.z); }`;

const palettes: Palette[] = [
  // fields 1-4, near circles, far circles
  { id: 'poster', name: 'Poster', colors: ['#16161a', '#474552', '#e8221b', '#e3c98d', '#d9d6cf', '#e8c98a'] },
  { id: 'night', name: 'Night', colors: ['#0d0f14', '#1d2330', '#2f3b52', '#121418', '#f2e6cc', '#ff7a4a'], dark: true },
  { id: 'cream', name: 'Cream', colors: ['#f1e6cf', '#e3cfa8', '#d4482d', '#2c3e50', '#1c1b1a', '#d4482d'] },
  { id: 'mint', name: 'Mint', colors: ['#0b1412', '#1d3a34', '#e8f4ee', '#2a5c52', '#e8f4ee', '#7fe0c0'], dark: true },
];

class Slinky implements ArtworkInstance {
  private pF: Program; private pL: Program;
  private ribbon: Ribbon;
  private pal = palettes[0];
  private hist: { r: number; o: number }[] = [];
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
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    this.t += f.dt;
    this.lv = env(this.lv, a.energyFast, f.realDt, 0.05, 0.3);
    this.off = env(this.off, (a.centroid - 0.5) * 1.2 - (a.bands[0] + a.bands[1]) * 0.3, f.realDt, 0.15, 0.4);
    // a new circle every ~70 ms (quicker when the music is lively)
    this.acc += f.dt;
    const step = 0.09 - 0.04 * (f.params.speed ?? 0.5);
    while (this.acc > step) {
      this.acc -= step;
      this.hist.unshift({ r: 0.55 + 0.55 * this.lv * lively, o: this.off });
      if (this.hist.length > N) this.hist.length = N;
    }
    const c = this.pal.colors.map(lin);
    this.pF.use().f('uAspect', f.aspect).v3('uA', c[0]).v3('uB', c[1]).v3('uC', c[2]).v3('uD', c[3]);
    blit(gl, out);
    out.bind();
    blendAlpha(gl);
    const px = 1 / Math.max(1, this.h);
    const A = f.aspect;
    const R = 0.25 * (0.7 + 0.6 * (f.params.size ?? 0.5));
    // the tube runs from front (lower left) to back (upper right), bending slowly
    const dir = [0.62, 0.78];
    const len = 0.75;
    const bend = 0.12 * Math.sin(this.t * 0.07);
    for (let i = this.hist.length - 1; i >= 0; i--) {
      const h = this.hist[i];
      const u = i / (N - 1);                         // 0 front .. 1 back
      const cx = A * 0.36 + dir[0] * len * u * 0.9 - dir[1] * (h.o * 0.06 + bend * u * u);
      const cy = 0.36 + dir[1] * len * u * 0.6 + dir[0] * (h.o * 0.06 + bend * u * u);
      const r = R * h.r;
      // seen at an angle: each circle is an ellipse squashed along the tube
      const sq = 0.82;
      const pts = this.pts;
      pts.length = 0;
      for (let k = 0; k <= 96; k++) {
        const th = (k / 96) * Math.PI * 2;
        const ex = Math.cos(th) * r, ey = Math.sin(th) * r * sq;
        const rx = ex * 0.78 - ey * 0.62, ry = ex * 0.62 + ey * 0.78;
        pts.push(cx + rx, cy + ry, px * (i === 0 ? 1.4 : 0.9), 1 - u * 0.55);
      }
      const col = c[4].map((x, j) => x + (c[5][j] - x) * u);
      this.ribbon.reset();
      this.ribbon.line(pts, px, 0);
      this.pL.use().f('uAspect', A).f('uPx', px).f('uCol', col[0], col[1], col[2]);
      this.ribbon.draw();
    }
    blendOff(gl);
  }
  dispose() { this.ribbon.dispose(); }
}

export const slinky: ArtworkDef = {
  id: 'slinky',
  name: 'Slinky',
  collection: 'Poster',
  blurb: 'A tube of circles over flat colour fields. Each circle is a moment: its size how loud it was, its offset where the melody went.',
  palettes,
  roles: ['Field 1', 'Field 2', 'Field 3', 'Field 4', 'Near circles', 'Far circles'],
  tint: 2,
  controls: [
    { id: 'size', label: 'Size', hint: 'How large the circles are', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'speed', label: 'Pace', hint: 'How quickly new circles join the tube', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.07, bloom: 0, vignette: 0.14, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Slinky(ctx),
  variants: [{ name: 'Poster', palette: 'poster' }, { name: 'Night', palette: 'night', params: { size: 0.7 } }, { name: 'Cream', palette: 'cream', params: { speed: 0.8 } }, { name: 'Mint', palette: 'mint', params: { size: 0.3 } }],
};
