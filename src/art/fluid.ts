// Fluid — dye in moving water, a real Navier-Stokes fluid simulation (stable
// fluids: advection, vorticity confinement, pressure projection). Four emitter
// formations (Ring swirl, Twin colliding jets, Center fountain, Shear streams)
// pour color and stir the fluid in sync with the spectrum and beats.

import { PRELUDE, PingPong, Target, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const NE = 16;   // emitters

const ADVECT = PRELUDE + `
uniform sampler2D uVel, uSrc;
uniform vec2 uTexel;
uniform float uDt, uDiss;
void main() {
  vec2 v = texture(uVel, vUv).xy;
  vec2 p = vUv - v * uDt * uTexel;
  vec4 c = texture(uSrc, p) * uDiss;
  if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0);
  fragColor = c;
}`;
const SPLAT = PRELUDE + `
uniform sampler2D uSrc;
uniform float uAspect;
uniform int uN;
uniform vec4 uP[${NE}];   // x, y (uv), radius, strength
uniform vec4 uC[${NE}];   // value to add (velocity xy or dye rgb)
void main() {
  vec4 c = texture(uSrc, vUv);
  vec2 q = vec2(vUv.x * uAspect, vUv.y);
  for (int i = 0; i < uN + uZero_; i++) {
    vec2 d = q - vec2(uP[i].x * uAspect, uP[i].y);
    c += uC[i] * exp(-dot(d, d) / max(uP[i].z, 1e-6)) * uP[i].w;
  }
  fragColor = c;
}`;
const CURL = PRELUDE + `
uniform sampler2D uVel;
uniform vec2 uTexel;
void main() {
  float l = texture(uVel, vUv - vec2(uTexel.x, 0.0)).y, r = texture(uVel, vUv + vec2(uTexel.x, 0.0)).y;
  float b = texture(uVel, vUv - vec2(0.0, uTexel.y)).x, t = texture(uVel, vUv + vec2(0.0, uTexel.y)).x;
  fragColor = vec4(0.5 * (r - l - t + b), 0.0, 0.0, 1.0);
}`;
const VORT = PRELUDE + `
uniform sampler2D uVel, uCurl;
uniform vec2 uTexel;
uniform float uDt, uK;
void main() {
  float l = texture(uCurl, vUv - vec2(uTexel.x, 0.0)).x, r = texture(uCurl, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uCurl, vUv - vec2(0.0, uTexel.y)).x, t = texture(uCurl, vUv + vec2(0.0, uTexel.y)).x;
  float c = texture(uCurl, vUv).x;
  vec2 f = 0.5 * vec2(abs(t) - abs(b), abs(r) - abs(l));
  f = f / (length(f) + 1e-5) * uK * c * vec2(1.0, -1.0);
  vec2 v = texture(uVel, vUv).xy + f * uDt;
  fragColor = vec4(v, 0.0, 1.0);
}`;
const DIV = PRELUDE + `
uniform sampler2D uVel;
uniform vec2 uTexel;
void main() {
  float l = texture(uVel, vUv - vec2(uTexel.x, 0.0)).x, r = texture(uVel, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uVel, vUv - vec2(0.0, uTexel.y)).y, t = texture(uVel, vUv + vec2(0.0, uTexel.y)).y;
  fragColor = vec4(0.5 * (r - l + t - b), 0.0, 0.0, 1.0);
}`;
const PRESS = PRELUDE + `
uniform sampler2D uP, uDiv;
uniform vec2 uTexel;
void main() {
  float l = texture(uP, vUv - vec2(uTexel.x, 0.0)).x, r = texture(uP, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uP, vUv - vec2(0.0, uTexel.y)).x, t = texture(uP, vUv + vec2(0.0, uTexel.y)).x;
  fragColor = vec4((l + r + b + t - texture(uDiv, vUv).x) * 0.25, 0.0, 0.0, 1.0);
}`;
const GRAD = PRELUDE + `
uniform sampler2D uP, uVel;
uniform vec2 uTexel;
void main() {
  float l = texture(uP, vUv - vec2(uTexel.x, 0.0)).x, r = texture(uP, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uP, vUv - vec2(0.0, uTexel.y)).x, t = texture(uP, vUv + vec2(0.0, uTexel.y)).x;
  vec2 v = texture(uVel, vUv).xy - 0.5 * vec2(r - l, t - b);
  fragColor = vec4(v, 0.0, 1.0);
}`;
const SHOW = PRELUDE + `
uniform sampler2D uDye;
uniform vec3 uBg;
uniform float uPaper;
void main() {
  vec3 d = max(texture(uDye, vUv).rgb, vec3(0.0));
  // dark ground: luminous dye adds; paper ground: optical absorption darkens paper like real ink in water
  vec3 lightC = uBg + d / (1.0 + max(d - 0.72, 0.0) * 0.85);
  vec3 inkC = uBg * exp(-d * 1.45);
  fragColor = vec4(mix(lightC, inkC, uPaper), 1.0);
}`;

const palettes: Palette[] = [
  // background, low dye, mid dye, high dye
  { id: 'night', name: 'Nebula', colors: ['#05040a', '#ff7a4a', '#c45cff', '#4ad6ff'], dark: true },
  { id: 'ink', name: 'Ink on paper', colors: ['#efe8da', '#1d3557', '#b5442b', '#2a6f62'] },
  { id: 'gold', name: 'Gold leaf', colors: ['#0a0806', '#ffb347', '#ffe0a3', '#c46a2b'], dark: true },
  { id: 'sea', name: 'Deep sea', colors: ['#02080c', '#2fe0c0', '#2f7dff', '#d0f8ff'], dark: true },
];

class Fluid implements ArtworkInstance {
  private vel!: PingPong; private dye!: PingPong; private prs!: PingPong;
  private div!: Target; private curl!: Target;
  private pA: Program; private pS: Program; private pC: Program; private pV: Program;
  private pD: Program; private pP: Program; private pG: Program; private pShow: Program;
  private w = 0; private h = 0; private aspect = 1.6;
  private pal = palettes[0];
  private lastPaper = -1;
  private sm = new Float32Array(SPEC_N);
  private kickPrev = 0;
  private spin = 0;
  private pv = new Float32Array(NE * 4); private cv = new Float32Array(NE * 4);
  private pd = new Float32Array(NE * 4); private cd = new Float32Array(NE * 4);
  constructor(private ctx: ArtContext) {
    this.pA = ctx.program('fluid.advect', ADVECT);
    this.pS = ctx.program('fluid.splat', SPLAT);
    this.pC = ctx.program('fluid.curl', CURL);
    this.pV = ctx.program('fluid.vort', VORT);
    this.pD = ctx.program('fluid.div', DIV);
    this.pP = ctx.program('fluid.press', PRESS);
    this.pG = ctx.program('fluid.grad', GRAD);
    this.pShow = ctx.program('fluid.show', SHOW);
  }
  resize(w: number, h: number, pxPerCss: number) {
    const gl = this.ctx.gl;
    this.aspect = w / h;
    const scale = this.ctx.preview ? 0.25 : [0.3, 0.38, 0.45, 0.5][this.ctx.tier] ?? 0.38;
    const k = Math.min(1, scale / Math.max(0.5, pxPerCss) * 1.25);
    const sw = Math.max(64, Math.round(w * k)), sh = Math.max(64, Math.round(h * k));
    if (sw === this.w && sh === this.h) return;
    this.w = sw; this.h = sh;
    const fl = this.ctx.caps.floatRT;
    for (const t of [this.vel, this.dye, this.prs]) t?.dispose();
    this.div?.dispose(); this.curl?.dispose();
    this.vel = new PingPong(gl, sw, sh, fl); this.vel.clear();
    this.prs = new PingPong(gl, sw, sh, fl); this.prs.clear();
    // dye at a higher resolution than the velocity: crisper filaments
    this.dye = new PingPong(gl, Math.round(sw * 2), Math.round(sh * 2), fl); this.dye.clear();
    this.div = new Target(gl, sw, sh, fl);
    this.curl = new Target(gl, sw, sh, fl);
  }
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const dt = Math.min(f.dt, 0.033) * f.motion;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    this.spin += dt * (0.05 + 0.25 * a.energySlow) * (f.params.swirl ?? 0.5) * 2;
    const tx = 1 / this.w, ty = 1 / this.h;
    const c = this.pal.colors.map(lin);
    const paper = this.pal.dark ? 0 : 1;
    // Clear dye when flipping between dark additive mode and light ink-absorption mode
    if (this.lastPaper !== -1 && this.lastPaper !== paper) {
      this.dye.clear();
    }
    this.lastPaper = paper;

    const mode = Math.round(f.params.mode ?? 0);
    const inkParam = f.params.ink ?? 0.5;
    for (let i = 0; i < NE; i++) {
      const u = i / NE;
      const m = u <= 0.5 ? u * 2 : (1 - u) * 2;
      const k0 = Math.min(SPEC_N - 4, Math.floor(m * (SPEC_N - 4)));
      const v = (this.sm[k0] + this.sm[k0 + 1] + this.sm[k0 + 2] + this.sm[k0 + 3]) / 4;
      const vFloor = 0.16 + v; // gentle ambient flow even during quiet passages
      let x = 0.5, y = 0.5, vx = 0, vy = 0;

      if (mode === 0) {
        // 0: Ring swirl — emitters around a circle pushing inward & tangentially
        const R = 0.39;
        const th = -Math.PI / 2 + u * Math.PI * 2 + this.spin;
        x = 0.5 + Math.cos(th) * R / this.aspect;
        y = 0.5 + Math.sin(th) * R;
        const ix = -Math.cos(th), iy = -Math.sin(th);
        const sx = -iy, sy = ix;
        vx = ix * 0.8 + sx * 0.55;
        vy = iy * 0.8 + sy * 0.55;
      } else if (mode === 1) {
        // 1: Twin colliding jets — left & right streams slamming into the center
        const right = i >= NE / 2;
        const lu = (i % (NE / 2) + 0.5) / (NE / 2);
        const spread = (lu - 0.5) * 0.42;
        const sway = Math.sin(this.spin * 1.4 + lu * 3.1) * 0.08;
        x = right ? 0.86 : 0.14;
        y = 0.5 + spread + sway;
        vx = right ? -1.15 : 1.15;
        vy = -spread * 0.9 + Math.cos(this.spin * 1.7 + i) * 0.28;
      } else if (mode === 2) {
        // 2: Center vortex bloom — spiraling outward from the heart
        const R = 0.09 + 0.05 * Math.sin(this.spin * 1.3 + u * 6.28);
        const th = u * Math.PI * 2 + this.spin * 1.6;
        x = 0.5 + Math.cos(th) * R / this.aspect;
        y = 0.5 + Math.sin(th) * R;
        const ox = Math.cos(th), oy = Math.sin(th);
        vx = ox * 0.9 - oy * 0.65;
        vy = oy * 0.9 + ox * 0.65;
      } else {
        // 3: Opposing shear currents — horizontal ribbons flowing across each other
        const top = i % 2 === 0;
        const lu = (Math.floor(i / 2) + 0.5) / (NE / 2);
        x = top ? 0.12 + lu * 0.76 : 0.88 - lu * 0.76;
        y = top ? 0.64 + Math.sin(this.spin + lu * 4) * 0.08 : 0.36 - Math.sin(this.spin + lu * 4) * 0.08;
        vx = top ? 1.05 : -1.05;
        vy = (top ? -0.35 : 0.35) * Math.sin(lu * 6.28 + this.spin * 2);
      }

      const force = (vFloor * vFloor * 1.9 + (kickHit ? 1.45 * a.kick : 0)) * lively * 8500;
      this.pv.set([x, y, 0.00055, 1], i * 4);
      this.cv.set([vx * force * dt, vy * force * dt, 0, 0], i * 4);

      // color by register: low, mid, high
      const col = m < 0.5
        ? c[1].map((q, j) => q + (c[2][j] - q) * m * 2)
        : c[2].map((q, j) => q + (c[3][j] - q) * (m - 0.5) * 2);
      // On light paper, splat optical absorption (1 - col) so dark inks paint lushly onto warm cream paper
      const dyeRgb = paper > 0.5
        ? [Math.max(0.06, 1 - col[0]) * 1.75, Math.max(0.06, 1 - col[1]) * 1.75, Math.max(0.06, 1 - col[2]) * 1.75]
        : col;
      const amt = (0.04 + v * v * 1.15) * dt * 10.5 * (0.65 + inkParam * 1.1);
      this.pd.set([x, y, 0.00032 + 0.00045 * v, 1], i * 4);
      this.cd.set([dyeRgb[0] * amt, dyeRgb[1] * amt, dyeRgb[2] * amt, 0], i * 4);
    }
    // 1. splat velocity and dye
    this.pS.use().tex('uSrc', this.vel.read.tex).f('uAspect', this.aspect).i('uN', NE).v4('uP', this.pv).v4('uC', this.cv);
    blit(gl, this.vel.write); this.vel.swap();
    this.pS.use().tex('uSrc', this.dye.read.tex).f('uAspect', this.aspect).i('uN', NE).v4('uP', this.pd).v4('uC', this.cd);
    blit(gl, this.dye.write); this.dye.swap();
    // 2. vorticity confinement: keeps the small swirls alive
    this.pC.use().tex('uVel', this.vel.read.tex).f('uTexel', tx, ty);
    blit(gl, this.curl);
    this.pV.use().tex('uVel', this.vel.read.tex).tex('uCurl', this.curl.tex).f('uTexel', tx, ty).f('uDt', dt).f('uK', 4 + 14 * (f.params.swirl ?? 0.5));
    blit(gl, this.vel.write); this.vel.swap();
    // 3. pressure projection: water can't be squeezed
    this.pD.use().tex('uVel', this.vel.read.tex).f('uTexel', tx, ty);
    blit(gl, this.div);
    this.prs.clear();
    const iters = this.ctx.preview ? 8 : 18;
    for (let i = 0; i < iters; i++) {
      this.pP.use().tex('uP', this.prs.read.tex).tex('uDiv', this.div.tex).f('uTexel', tx, ty);
      blit(gl, this.prs.write); this.prs.swap();
    }
    this.pG.use().tex('uP', this.prs.read.tex).tex('uVel', this.vel.read.tex).f('uTexel', tx, ty);
    blit(gl, this.vel.write); this.vel.swap();
    // 4. advect velocity, then dye
    this.pA.use().tex('uVel', this.vel.read.tex).tex('uSrc', this.vel.read.tex).f('uTexel', tx, ty).f('uDt', dt).f('uDiss', 0.995);
    blit(gl, this.vel.write); this.vel.swap();
    const fade = Math.pow(0.5, dt / (2.5 + 8.5 * (f.params.linger ?? 0.5)));
    this.pA.use().tex('uVel', this.vel.read.tex).tex('uSrc', this.dye.read.tex).f('uTexel', tx, ty).f('uDt', dt).f('uDiss', fade);
    blit(gl, this.dye.write); this.dye.swap();
    // show
    this.pShow.use().tex('uDye', this.dye.read.tex).v3('uBg', c[0]).f('uPaper', paper);
    blit(gl, out);
  }
  dispose() {
    for (const t of [this.vel, this.dye, this.prs]) t?.dispose();
    this.div?.dispose(); this.curl?.dispose();
  }
}

export const fluid: ArtworkDef = {
  id: 'fluid',
  name: 'Fluid',
  collection: 'Signal',
  blurb: 'Real Navier-Stokes fluid ink stirred by the music: swirling rings, colliding jets, blooming vortices, or opposing currents.',
  palettes,
  roles: ['Water', 'Low', 'Mid', 'High'],
  tint: 2,
  controls: [
    { id: 'mode', label: 'Current', hint: 'Emitter geometry stirring the fluid', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Ring', 'Twin jets', 'Vortex', 'Shear'][Math.round(v)] ?? '' },
    { id: 'swirl', label: 'Swirl', hint: 'How much the water curls into eddies', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'ink', label: 'Dye', hint: 'How much color each band pours', min: 0, max: 1, step: 0.01, default: 0.55 },
    { id: 'linger', label: 'Linger', hint: 'How long the color stays before it clears', min: 0, max: 1, step: 0.01, default: 0.55 },
  ],
  finish: { grain: 0.04, bloom: 0.06, vignette: 0.2, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Fluid(ctx),
  variants: [
    { name: 'Nebula Ring', params: { mode: 0, swirl: 0.55, ink: 0.55, linger: 0.55 }, palette: 'night' },
    { name: 'Ink on Paper', params: { mode: 0, swirl: 0.45, ink: 0.72, linger: 0.7 }, palette: 'ink' },
    { name: 'Twin Jets', params: { mode: 1, swirl: 0.65, ink: 0.65, linger: 0.6 }, palette: 'sea' },
    { name: 'Gold Vortex', params: { mode: 2, swirl: 0.85, ink: 0.6, linger: 0.65 }, palette: 'gold' },
    { name: 'Shear Drift', params: { mode: 3, swirl: 0.35, ink: 0.65, linger: 0.85 }, palette: 'night' },
  ],
};
