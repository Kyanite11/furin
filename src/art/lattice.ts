// Lattice — after the deco posters with woven shells of crossing circles. A
// ring of circles, each tilted a little further round an axis, weaves a
// lattice shell in front of a flat disc. Every circle is a band of the music:
// it swells as its band plays, so the weave bulges where the sound is. Small
// planets ride thin orbits around it, as fast as the music moves.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { RIBBON_FRAG_HEAD, RIBBON_VERT, Ribbon, blendAlpha, blendOff } from './lib/gfx';
import { env, SPEC_N } from '../audio/features';

const CIRCLES = 36;

const BG = PRELUDE + `
uniform float uAspect, uDiscR;
uniform vec2 uDisc;
uniform vec3 uBg, uDiscC, uLine;
uniform vec4 uOrb;     // two orbit angles, two radii
float ring(vec2 p, vec2 c, float r, float w) { return smoothstep(w + 0.0012, w - 0.0012, abs(length(p - c) - r)); }
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec3 col = uBg * (0.97 + 0.05 * fbm(p * 6.0, 3));
  vec2 c = vec2(uAspect * 0.5, 0.5);
  // the flat disc behind the shell, slightly below centre as in the poster
  col = mix(col, uDiscC * (0.96 + 0.06 * fbm(p * 8.0 + 2.0, 3)), smoothstep(uDiscR + 0.0015, uDiscR - 0.0015, length(p - uDisc)));
  // thin orbits with their planets
  for (int i = 0; i < 2; i++) {
    float r = i == 0 ? uOrb.z : uOrb.w;
    float a = i == 0 ? uOrb.x : uOrb.y;
    vec2 oc = c + vec2(0.0, 0.08);
    col = mix(col, uLine, ring(p, oc, r, 0.0008) * 0.8);
    vec2 pp = oc + vec2(cos(a), sin(a)) * r;
    col = mix(col, i == 0 ? uLine : uDiscC, smoothstep(0.011, 0.009, length(p - pp)));
  }
  fragColor = vec4(col, 1.0);
}`;
const LINE = RIBBON_FRAG_HEAD + `
uniform float uPx;
uniform vec3 uCol;
void main() { fragColor = vec4(uCol, ribbonCoverage(uPx) * vData.z); }`;

const palettes: Palette[] = [
  // background, disc, lattice, orbit lines
  { id: 'dusk', name: 'Dusk', colors: ['#3a3647', '#f39a1f', '#f3e9d6', '#f3e9d6'], dark: true },
  { id: 'deco', name: 'Deco', colors: ['#e9dcc0', '#d4482d', '#1e2a36', '#1e2a36'] },
  { id: 'navy', name: 'Navy', colors: ['#16233a', '#f2c14e', '#f4ecdc', '#f2c14e'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#2a1a22', '#e86a7a', '#ffe8d6', '#ffe8d6'], dark: true },
];

class Lattice implements ArtworkInstance {
  private pB: Program; private pL: Program;
  private ribbon: Ribbon;
  private pal = palettes[0];
  private lv = new Float32Array(CIRCLES);
  private spin = 0; private orbA = 0.3; private orbB = 2.5;
  private h = 1;
  private pts: number[] = [];
  constructor(private ctx: ArtContext) {
    this.pB = ctx.program('lattice.bg', BG);
    this.pL = ctx.program('lattice.line', LINE, RIBBON_VERT);
    this.ribbon = new Ribbon(ctx.gl, 16384);
  }
  resize(_w: number, h: number) { this.h = h; }
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let i = 0; i < CIRCLES; i++) {
      const m = i < CIRCLES / 2 ? i / (CIRCLES / 2) : (CIRCLES - i) / (CIRCLES / 2);   // mirrored around the shell
      const k = Math.min(SPEC_N - 2, Math.floor(m * (SPEC_N - 2)));
      this.lv[i] = env(this.lv[i], (a.spectrum[k] + a.spectrum[k + 1]) * 0.5, f.realDt, 0.04, 0.25);
    }
    this.spin += f.dt * (0.06 + 0.25 * a.energySlow * lively) * f.motion;
    this.orbA += f.dt * (0.1 + 0.6 * a.bands[1] * lively);
    this.orbB -= f.dt * (0.07 + 0.5 * a.bands[4] * lively);
    const A = f.aspect, cx = A / 2, cy = 0.6;
    const c = this.pal.colors.map(lin);
    const discR = 0.2 * (0.95 + 0.12 * (a.bands[0] + a.bands[1]) * 0.5 * lively);
    this.pB.use().f('uAspect', A).f('uDiscR', discR).f('uDisc', cx, 0.33)
      .v3('uBg', c[0]).v3('uDiscC', c[1]).v3('uLine', c[3]).f('uOrb', this.orbA, this.orbB, 0.34, 0.27);
    blit(gl, out);
    out.bind();
    blendAlpha(gl);
    const px = 1 / Math.max(1, this.h);
    const R = 0.3 * (0.8 + 0.4 * (f.params.size ?? 0.5));
    // each circle is the same ring turned a little further about a tilted axis:
    // together they weave a lattice bowl, as in the poster
    for (let i = 0; i < CIRCLES; i++) {
      const phi = this.spin + (i / CIRCLES) * Math.PI * 2;
      const r = R * (0.9 + 0.35 * this.lv[i] * lively);
      const pts = this.pts;
      pts.length = 0;
      for (let k = 0; k <= 96; k++) {
        const th = (k / 96) * Math.PI * 2;
        // a small circle on the bowl's rim, standing at 60 degrees, swept around the vertical axis
        const lx = Math.cos(th) * r * 0.55 + r * 0.5, ly = Math.sin(th) * r * 0.55;
        const x = lx * Math.cos(phi), z = lx * Math.sin(phi), y = ly - r * 0.2;
        // we look at the bowl from a little above: tilt the whole thing toward us
        const tilt = 0.45;
        const y2 = y * Math.cos(tilt) + z * Math.sin(tilt), z2 = -y * Math.sin(tilt) + z * Math.cos(tilt);
        pts.push(cx + x, cy + y2, px * 0.9, 0.45 + 0.55 * (z2 / r * 0.5 + 0.5));
      }
      this.ribbon.reset();
      this.ribbon.line(pts, px, 0);
      this.pL.use().f('uAspect', A).f('uPx', px).f('uCol', c[2][0], c[2][1], c[2][2]);
      this.ribbon.draw();
    }
    blendOff(gl);
  }
  dispose() { this.ribbon.dispose(); }
}

export const lattice: ArtworkDef = {
  id: 'lattice',
  name: 'Lattice',
  collection: 'Poster',
  blurb: 'A woven shell of crossing circles above a flat disc. Each circle is a band and swells as it plays; small planets ride the orbits.',
  palettes,
  roles: ['Background', 'Disc', 'Lattice', 'Orbits'],
  tint: 1,
  controls: [
    { id: 'size', label: 'Size', hint: 'Size of the shell', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.07, bloom: 0, vignette: 0.14, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Lattice(ctx),
  variants: [{ name: 'Dusk', palette: 'dusk' }, { name: 'Deco', palette: 'deco' }, { name: 'Navy', palette: 'navy', params: { size: 0.8 } }, { name: 'Rose', palette: 'rose', params: { size: 0.3 } }],
};
