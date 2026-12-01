// Lattice — mid-century retro-futurist poster sculptures of crossing woven
// circles above a flat solar disc. Four structural forms: Woven Bowl,
// Hourglass Spire, Crown Halo, and Double Helix Weave. Each circle belongs
// to a band of the spectrum and swells as it plays.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { RIBBON_FRAG_HEAD, RIBBON_VERT, Ribbon, blendAlpha, blendOff } from './lib/gfx';
import { env, SPEC_N } from '../audio/features';

const CIRCLES = 36;

const BG = PRELUDE + `
uniform float uAspect, uDiscR;
uniform vec2 uDisc, uOrbC;
uniform vec3 uBg, uDiscC, uLine;
uniform vec4 uOrb;     // two orbit angles, two radii
float ring(vec2 p, vec2 c, float r, float w) { return smoothstep(w + 0.0012, w - 0.0012, abs(length(p - c) - r)); }
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec3 col = uBg * (0.97 + 0.05 * fbm(p * 6.0, 3));
  col = mix(col, uDiscC * (0.96 + 0.06 * fbm(p * 8.0 + 2.0, 3)), smoothstep(uDiscR + 0.0015, uDiscR - 0.0015, length(p - uDisc)));
  for (int i = 0; i < 2; i++) {
    float r = i == 0 ? uOrb.z : uOrb.w;
    float a = i == 0 ? uOrb.x : uOrb.y;
    col = mix(col, uLine, ring(p, uOrbC, r, 0.0008) * 0.8);
    vec2 pp = uOrbC + vec2(cos(a), sin(a)) * r;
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
      const m = i < CIRCLES / 2 ? i / (CIRCLES / 2) : (CIRCLES - i) / (CIRCLES / 2);
      const k = Math.min(SPEC_N - 2, Math.floor(m * (SPEC_N - 2)));
      this.lv[i] = env(this.lv[i], (a.spectrum[k] + a.spectrum[k + 1]) * 0.5, f.realDt, 0.04, 0.25);
    }
    this.spin += f.dt * (0.06 + 0.25 * a.energySlow * lively) * f.motion;
    this.orbA += f.dt * (0.1 + 0.6 * a.bands[1] * lively);
    this.orbB -= f.dt * (0.07 + 0.5 * a.bands[4] * lively);

    const form = Math.round(f.params.form ?? 0);
    const A = f.aspect, cx = A / 2;
    const cy = form === 0 ? 0.6 : 0.5;
    const discY = form === 0 ? 0.33 : 0.5;
    const orbCY = form === 0 ? 0.58 : 0.5;
    const c = this.pal.colors.map(lin);
    const discR = (form === 2 ? 0.16 : 0.20) * (0.95 + 0.12 * (a.bands[0] + a.bands[1]) * 0.5 * lively);

    this.pB.use().f('uAspect', A).f('uDiscR', discR).f('uDisc', cx, discY).f('uOrbC', cx, orbCY)
      .v3('uBg', c[0]).v3('uDiscC', c[1]).v3('uLine', c[3]).f('uOrb', this.orbA, this.orbB, 0.38, 0.29);
    blit(gl, out);

    out.bind();
    blendAlpha(gl);
    const px = 1 / Math.max(1, this.h);
    const R = 0.3 * (0.75 + 0.5 * (f.params.size ?? 0.5)) * (f.orbit.zoom ?? 1);
    const count = form === 2 ? 42 : CIRCLES;

    const cyw = Math.cos(f.orbit.yaw * 0.8), syw = Math.sin(f.orbit.yaw * 0.8);
    const pitchOff = f.orbit.pitch * 0.6;
    for (let i = 0; i < count; i++) {
      const phi = this.spin + (i / count) * Math.PI * 2;
      const v = this.lv[i % CIRCLES];
      const r = R * (0.88 + 0.36 * v * lively);
      const pts = this.pts;
      pts.length = 0;

      for (let k = 0; k <= 96; k++) {
        const th = (k / 96) * Math.PI * 2;
        let x = 0, y = 0, z = 0;
        let tilt = 0.45;

        if (form === 0) {
          // 0: Woven Bowl (classic tilted shell above the solar disc)
          const lx = Math.cos(th) * r * 0.55 + r * 0.5;
          const ly = Math.sin(th) * r * 0.55;
          x = lx * Math.cos(phi); z = lx * Math.sin(phi); y = ly - r * 0.2;
          tilt = 0.45;
        } else if (form === 1) {
          // 1: Hourglass Spire — vertical pinched hyperbolic weave flaring top & bottom
          const h = Math.sin(th) * r * 1.12;
          const waist = 0.22 + 0.68 * Math.pow(Math.abs(Math.sin(th)), 1.35);
          const lx = Math.cos(th) * r * waist;
          const twist = phi + Math.sin(th) * 0.85;
          x = lx * Math.cos(twist); z = lx * Math.sin(twist); y = h;
          tilt = 0.22;
        } else if (form === 2) {
          // 2: Crown Halo — wide circular eclipse wreath of tilted rings framing the central disc
          const ringR = r * 0.42;
          const ringOff = r * 0.72;
          const lx = ringOff + Math.cos(th) * ringR * 0.62;
          const ly = Math.sin(th) * ringR;
          const lz = Math.cos(th) * ringR * 0.78;
          x = lx * Math.cos(phi) - lz * Math.sin(phi);
          z = lx * Math.sin(phi) + lz * Math.cos(phi);
          y = ly;
          tilt = 1.15;
        } else {
          // 3: Möbius weave: each loop is a flat ellipse standing on a ring around the axis; going once
          // round, the ellipses turn half a turn about their own centres, so together they trace a
          // one-sided Möbius band (the loops never pass through the middle)
          const u = Math.cos(th) * r * 0.36, w = Math.sin(th) * r * 0.1;
          const tw = (phi - this.spin) * 0.5 + this.spin * 0.35;
          const ru = u * Math.cos(tw) - w * Math.sin(tw);
          const rv = u * Math.sin(tw) + w * Math.cos(tw);
          const lx = r * 0.78 + ru;
          x = lx * Math.cos(phi); z = lx * Math.sin(phi); y = rv;
          tilt = 0.62;
        }

        // the viewer's camera: drifting (or dragged) yaw about the vertical axis, and a little more or less tilt
        { const xr = x * cyw - z * syw; z = x * syw + z * cyw; x = xr; }
        tilt += pitchOff;
        const y2 = y * Math.cos(tilt) + z * Math.sin(tilt);
        const z2 = -y * Math.sin(tilt) + z * Math.cos(tilt);
        pts.push(cx + x, cy + y2, px * 0.9, 0.42 + 0.58 * Math.max(0, Math.min(1, z2 / (r * 1.2) * 0.5 + 0.5)));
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
  blurb: 'Retro-futurist woven sculptures of crossing circles above a flat solar disc: Woven Bowl, Hourglass Spire, Crown Halo, or Mobius Weave.',
  palettes,
  roles: ['Background', 'Disc', 'Lattice', 'Orbits'],
  tint: 1,
  controls: [
    { id: 'form', label: 'Sculpture', hint: 'Woven geometric structure', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Bowl', 'Hourglass', 'Crown', 'Mobius'][Math.round(v)] ?? '' },
    { id: 'size', label: 'Scale', hint: 'Size of the woven sculpture', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.07, bloom: 0, vignette: 0.14, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Lattice(ctx),
  drift: 0.5,
  draggable: true,
  variants: [
    { name: 'Woven Bowl', params: { form: 0, size: 0.5 }, palette: 'dusk' },
    { name: 'Hourglass Spire', params: { form: 1, size: 0.55 }, palette: 'deco' },
    { name: 'Crown Halo', params: { form: 2, size: 0.62 }, palette: 'navy' },
    { name: 'Mobius Weave', params: { form: 3, size: 0.52 }, palette: 'rose' },
  ],
};
