// Fluid — dye in moving water, a real Navier-Stokes fluid simulation (stable
// fluids: advection, vorticity confinement, buoyancy, pressure projection).
// Eight currents pour color and stir the water in sync with the spectrum and
// beats: a turning nebula ring, twin colliding jets, a vortex bloom, shear
// streams, rising incense plumes, orbiting pens, ink drops that sink and
// bloom into plumes, and pulses from the heart. Three looks: glowing light,
// lit silk, and suminagashi marbling.

import { PRELUDE, PingPong, Target, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const NE = 16;   // emitters

const ADVECT = PRELUDE + `
uniform sampler2D uVel, uSrc;
uniform vec2 uTexel;
uniform float uDt, uDiss, uCut;
void main() {
  vec2 v = texture(uVel, vUv).xy;
  vec2 p = vUv - v * uDt * uTexel;
  // fade, and clear the faintest haze outright so it never builds into a fog over everything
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
// warm dye rises (smoke), dense dye sinks (ink drops)
const BUOY = PRELUDE + `
uniform sampler2D uVel, uDye;
uniform float uDt, uB;
void main() {
  vec2 v = texture(uVel, vUv).xy;
  float m = dot(max(texture(uDye, vUv).rgb, vec3(0.0)), vec3(0.33));
  v.y += uB * min(m, 2.0) * uDt;
  fragColor = vec4(v, 0.0, 1.0);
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
uniform vec3 uBg, uSheen;
uniform float uPaper, uLook;
uniform vec2 uDyeTexel;
float lum(vec3 c) { return dot(max(c, vec3(0.0)), vec3(0.3, 0.45, 0.25)); }
void main() {
  vec3 d = max(texture(uDye, vUv).rgb, vec3(0.0));
  if (uLook > 1.5) {
    // suminagashi: the dye's density drawn as nested rings of ink, like marbled paper
    float L = lum(d);
    float bands = fract(L * 7.0);
    float fw = fwidth(L * 7.0) * 1.2 + 0.02;
    float ring = smoothstep(0.5 - fw, 0.5, bands) * smoothstep(0.86 + fw, 0.86, bands) * smoothstep(0.015, 0.06, L);
    vec3 tint = d / max(L, 1e-3);
    vec3 inkCol = mix(vec3(0.35), clamp(tint * 0.5, 0.0, 1.0), 0.75);
    vec3 c = uPaper > 0.5 ? mix(uBg, uBg * inkCol * 0.55, ring) : uBg + inkCol * ring * 0.9 + d * 0.06;
    fragColor = vec4(c, 1.0);
    return;
  }
  vec3 base = uPaper > 0.5 ? uBg * exp(-d * 2.4) : uBg + d / (1.0 + max(d - 0.72, 0.0) * 0.85);
  if (uLook > 0.5) {
    // silk: the dye as a lit relief, with a satin sheen along its folds
    vec2 o = uDyeTexel * 1.5;
    float lx = lum(texture(uDye, vUv + vec2(o.x, 0.0)).rgb) - lum(texture(uDye, vUv - vec2(o.x, 0.0)).rgb);
    float ly = lum(texture(uDye, vUv + vec2(0.0, o.y)).rgb) - lum(texture(uDye, vUv - vec2(0.0, o.y)).rgb);
    vec3 n = normalize(vec3(-lx * 5.0, -ly * 5.0, 1.0));
    vec3 l = normalize(vec3(-0.45, 0.55, 0.7));
    float diff = 0.55 + 0.6 * dot(n, l);
    float spec = pow(max(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0), 28.0);
    float there = smoothstep(0.01, 0.12, lum(d));
    base = uPaper > 0.5 ? uBg * exp(-d * 2.4 * diff) + uSheen * spec * there * 0.25
                        : uBg + (d * diff) / (1.0 + max(d - 0.72, 0.0) * 0.85) + uSheen * spec * there * 0.55;
  }
  fragColor = vec4(base, 1.0);
}`;

const palettes: Palette[] = [
  // background, low dye, mid dye, high dye
  { id: 'night', name: 'Nebula', colors: ['#05040a', '#ff7a4a', '#c45cff', '#4ad6ff'], dark: true },
  { id: 'ink', name: 'Ink on paper', colors: ['#efe8da', '#14213d', '#9e2a1e', '#1f5a50'] },
  { id: 'gold', name: 'Gold leaf', colors: ['#0a0806', '#ffb347', '#ffe0a3', '#c46a2b'], dark: true },
  { id: 'sea', name: 'Deep sea', colors: ['#02080c', '#2fe0c0', '#2f7dff', '#d0f8ff'], dark: true },
  { id: 'smoke', name: 'Incense', colors: ['#0b0a09', '#c8b8a2', '#8f7f6a', '#efe4d2'], dark: true },
  { id: 'koi', name: 'Koi', colors: ['#06080b', '#ff6b2c', '#f2efe6', '#d8222a'], dark: true },
  { id: 'aurora', name: 'Aurora', colors: ['#03070a', '#33ffb0', '#3a7bff', '#c86bff'], dark: true },
  { id: 'washi', name: 'Suminagashi', colors: ['#ece6d8', '#1b1b1f', '#2c3f6b', '#7a2a2a'] },
  { id: 'rose', name: 'Rose quartz', colors: ['#0d080b', '#ff9ab0', '#ffd7c2', '#b07cff'], dark: true },
  { id: 'indigo', name: 'Indigo', colors: ['#efe9dc', '#16224f', '#2f5596', '#0c1530'] },
  { id: 'cosmos', name: 'Cosmos', colors: ['#04030a', '#ffe2a8', '#ff7ad9', '#6a5cff'], dark: true },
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
  private pB: Program;
  // ink drops: each a bead of dye sinking through the water
  private drops: { x: number; y: number; vx: number; vy: number; life: number; m: number; s: number }[] = [];
  private dropWait = 0;
  private blotWait = 0;
  private blots: { x: number; y: number; life: number; m: number; s: number; a: number }[] = [];
  private lastMode = -1;
  constructor(private ctx: ArtContext) {
    this.pA = ctx.program('fluid.advect', ADVECT);
    this.pS = ctx.program('fluid.splat', SPLAT);
    this.pC = ctx.program('fluid.curl', CURL);
    this.pV = ctx.program('fluid.vort', VORT);
    this.pD = ctx.program('fluid.div', DIV);
    this.pP = ctx.program('fluid.press', PRESS);
    this.pG = ctx.program('fluid.grad', GRAD);
    this.pShow = ctx.program('fluid.show', SHOW);
    this.pB = ctx.program('fluid.buoy', BUOY);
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
    // a new current starts in clear water
    if (mode !== this.lastMode) { if (this.lastMode >= 0) { this.dye.clear(); this.vel.clear(); } this.lastMode = mode; this.drops = []; this.blots = []; }
    const inkParam = f.params.ink ?? 0.5;
    // ink drops: notes release beads of dye near the top that sink and bloom into plumes
    if (mode === 6) {
      this.dropWait -= dt;
      if ((a.onset || kickHit) && this.dropWait <= 0 && this.drops.length < NE) {
        const m = Math.min(0.999, a.centroid * 0.9 + Math.random() * 0.2);
        this.drops.push({ x: 0.15 + 0.7 * Math.random(), y: 0.9, vx: (Math.random() - 0.5) * 0.15, vy: -(0.5 + 0.8 * a.onsetStrength), life: 0, m, s: 0.6 + 0.8 * Math.max(a.kick, a.onsetStrength) });
        this.dropWait = 0.18;
      }
      for (const d of this.drops) { d.life += dt; d.x += d.vx * dt * 0.1; d.y += d.vy * dt * 0.1; }
      this.drops = this.drops.filter((d) => d.life < 1.6 && d.y > 0.05);
    }
    // inkblots: a beat presses a new blot (two at most at once)
    if (mode === 9) {
      this.blotWait -= dt;
      if ((kickHit || (a.onset && a.onsetStrength > 0.35)) && this.blots.length < 2 && this.blotWait <= 0) {
        this.blotWait = 0.9;
        this.blots.push({ x: 0.2 + 0.24 * Math.random(), y: 0.22 + 0.56 * Math.random(), life: 0, m: Math.min(0.999, Math.random()), s: 0.7 + 0.6 * Math.max(a.kick, a.onsetStrength), a: Math.random() * 6.28 });
      }
      for (const b of this.blots) b.life += dt;
      this.blots = this.blots.filter((b) => b.life < 0.5);
    }
    for (let i = 0; i < NE; i++) {
      const u = i / NE;
      let m = u <= 0.5 ? u * 2 : (1 - u) * 2;
      let k0 = Math.min(SPEC_N - 4, Math.floor(m * (SPEC_N - 4)));
      let v = (this.sm[k0] + this.sm[k0 + 1] + this.sm[k0 + 2] + this.sm[k0 + 3]) / 4;
      let vFloor = 0.16 + v; // gentle ambient flow even during quiet passages
      let x = 0.5, y = 0.5, vx = 0, vy = 0, on = 1, rad = 1;

      if (mode === 0) {
        // 0: Nebula ring: emitters ride a turning ring and push along it, so the dye winds into a
        // rotating ring with arms; beats throw a gust inward across it
        const hole = 0.05 + 0.3 * Math.max(0.5, f.params.ring ?? 0.7);
        const push = hole / 0.3;   // the current slows with the ring, so a smaller one doesn't spin faster
        const R = hole * (1 + 0.1 * Math.sin(this.spin * 0.7 + u * 12.566));
        const th = u * Math.PI * 2 + this.spin * 1.4;
        x = 0.5 + Math.cos(th) * R / this.aspect;
        y = 0.5 + Math.sin(th) * R;
        const inward = kickHit ? 0.9 : 0.12;
        vx = (-Math.sin(th) * 1.1 - Math.cos(th) * inward) * push;
        vy = (Math.cos(th) * 1.1 - Math.sin(th) * inward) * push;
      } else if (mode === 1) {
        // 1: Twin colliding jets: left & right streams slamming into the center
        const right = i >= NE / 2;
        const lu = (i % (NE / 2) + 0.5) / (NE / 2);
        const spread = (lu - 0.5) * 0.42;
        const sway = Math.sin(this.spin * 1.4 + lu * 3.1) * 0.08;
        x = right ? 0.86 : 0.14;
        y = 0.5 + spread + sway;
        vx = right ? -1.15 : 1.15;
        vy = -spread * 0.9 + Math.cos(this.spin * 1.7 + i) * 0.28;
      } else if (mode === 2) {
        // 2: Center vortex bloom: spiraling outward from the heart
        const R = 0.09 + 0.05 * Math.sin(this.spin * 1.3 + u * 6.28);
        const th = u * Math.PI * 2 + this.spin * 1.6;
        x = 0.5 + Math.cos(th) * R / this.aspect;
        y = 0.5 + Math.sin(th) * R;
        const ox = Math.cos(th), oy = Math.sin(th);
        vx = ox * 0.9 - oy * 0.65;
        vy = oy * 0.9 + ox * 0.65;
      } else if (mode === 3) {
        // 3: Opposing shear currents: horizontal ribbons flowing across each other
        const top = i % 2 === 0;
        const lu = (Math.floor(i / 2) + 0.5) / (NE / 2);
        x = top ? 0.12 + lu * 0.76 : 0.88 - lu * 0.76;
        y = top ? 0.64 + Math.sin(this.spin + lu * 4) * 0.08 : 0.36 - Math.sin(this.spin + lu * 4) * 0.08;
        vx = top ? 1.05 : -1.05;
        vy = (top ? -0.35 : 0.35) * Math.sin(lu * 6.28 + this.spin * 2);
      } else if (mode === 4) {
        // 4: Incense: three plumes rising from the floor, low, middle and high registers
        const stick = i % 3;
        m = (stick + 0.5) / 3;
        k0 = [3, 22, 44][stick];
        v = (this.sm[k0] + this.sm[k0 + 2] + this.sm[k0 + 4] + this.sm[k0 + 6]) / 4;
        vFloor = 0.22 + v;
        x = 0.3 + 0.2 * stick + 0.006 * Math.sin(this.spin * 3 + i);
        y = 0.06;
        vx = 0.25 * Math.sin(this.spin * 2.2 + stick * 2);
        vy = 0.55;
        rad = 0.45;
      } else if (mode === 5) {
        // 5: Orbiting pens: four pens trace slow loops through the water, one per register
        const pen = i % 4;
        if (i >= 4) on = 0;
        m = (pen + 0.5) / 4;
        k0 = Math.min(SPEC_N - 4, Math.floor(m * (SPEC_N - 4)));
        v = (this.sm[k0] + this.sm[k0 + 1] + this.sm[k0 + 2] + this.sm[k0 + 3]) / 4;
        vFloor = 0.3 + v;
        const path = (t: number): [number, number] => [
          0.5 + (0.3 + 0.06 * pen) * Math.sin(t * (1 + (pen % 2))) / this.aspect * 1.3,
          0.5 + 0.28 * Math.sin(t * (2 - (pen % 2)) + pen),
        ];
        const t = this.spin * (1.2 + 0.25 * pen) + pen * 1.7;
        [x, y] = path(t);
        // push along the path the pen is drawing
        const [x2, y2] = path(t + 0.01);
        const L = Math.hypot(x2 - x, y2 - y) + 1e-6;
        vx = (x2 - x) / L * 1.2; vy = (y2 - y) / L * 1.2;
        rad = 0.7;
      } else if (mode === 6) {
        // 6: Ink drops: the active beads, falling
        const d = this.drops[i];
        if (!d) on = 0;
        else {
          x = d.x; y = d.y; vx = d.vx; vy = d.vy * 1.4;
          m = d.m;
          v = d.s * Math.max(0, 1 - d.life / 1.2);
          vFloor = v;
          rad = 0.55;
        }
      } else if (mode === 8) {
        // 8: Galaxy: two spiral arms wind out from a bright core, bass at the heart, treble at the arm tips
        const arm = i % 2, j = Math.floor(i / 2);
        m = j / 7;
        k0 = Math.min(SPEC_N - 4, Math.floor(m * (SPEC_N - 4)));
        v = (this.sm[k0] + this.sm[k0 + 1] + this.sm[k0 + 2] + this.sm[k0 + 3]) / 4;
        const r = 0.035 + j * 0.03;
        const th = this.spin * 1.1 + arm * Math.PI + r * 8.5;
        x = 0.5 + Math.cos(th) * r / this.aspect;
        y = 0.5 + Math.sin(th) * r;
        vx = -Math.sin(th) * 0.95 + Math.cos(th) * 0.12;
        vy = Math.cos(th) * 0.95 + Math.sin(th) * 0.12;
        rad = 0.4;
      } else if (mode === 9) {
        // 9: Inkblot: each beat presses a blot of ink into the paper, mirrored left and right like a folded sheet
        const b = this.blots[i >> 3];
        const k = i & 7;
        if (!b) on = 0;
        else {
          const th = ((k & 3) / 4) * Math.PI * 2 + b.a;
          const mir = k >= 4;
          const px = b.x + Math.cos(th) * 0.018 / this.aspect;
          x = mir ? 1 - px : px;
          y = b.y + Math.sin(th) * 0.018;
          vx = Math.cos(th) * (mir ? -1 : 1) * 0.35; vy = Math.sin(th) * 0.35 - 0.05;
          m = b.m;
          v = b.s * Math.max(0, 1 - b.life / 0.5);
          vFloor = v * 0.6;
          rad = 0.7;
        }
      } else if (mode === 10) {
        // 10: Fountain: jets fan up from the floor and fall back, bass in the middle, treble at the sides
        m = Math.abs(u - 0.5) * 2;
        k0 = Math.min(SPEC_N - 4, Math.floor(m * (SPEC_N - 4)));
        v = (this.sm[k0] + this.sm[k0 + 1] + this.sm[k0 + 2] + this.sm[k0 + 3]) / 4;
        const ang = Math.PI / 2 + (u - 0.5) * (1.2 + 0.35 * Math.sin(this.spin * 0.9));
        x = 0.5 + (u - 0.5) * 0.16 / this.aspect;
        y = 0.04;
        vx = Math.cos(ang) * 1.6; vy = Math.sin(ang) * 1.5;
        rad = 0.8;
      } else if (mode === 11) {
        // 11: Waterfall: the spectrum along the top edge, bass at the left and treble at the right; each
        // emitter pours down as its band plays, so the music falls as a curtain of dye
        const lu = (i + 0.5) / NE;
        m = lu;
        k0 = Math.min(SPEC_N - 4, Math.floor(lu * (SPEC_N - 4)));
        v = (this.sm[k0] + this.sm[k0 + 1] + this.sm[k0 + 2] + this.sm[k0 + 3]) / 4;
        vFloor = 0.05 + v;
        x = 0.04 + 0.92 * lu;
        y = 0.97;
        vx = 0.25 * Math.sin(this.spin * 1.7 + lu * 9);
        vy = -1.1;
        rad = 0.7;
      } else {
        // 7: Pulse: the heart bursts outward on every beat, gently breathing between
        const th = u * Math.PI * 2 + this.spin * 0.6;
        x = 0.5 + Math.cos(th) * 0.04 / this.aspect;
        y = 0.5 + Math.sin(th) * 0.04;
        const burst = kickHit ? 2.2 : 0.25;
        vx = Math.cos(th) * burst; vy = Math.sin(th) * burst;
        rad = 0.5;
      }

      const force = on * (vFloor * vFloor * 1.9 + (kickHit && mode !== 7 && mode !== 9 ? 1.45 * a.kick : 0)) * lively * 8500;
      this.pv.set([x, y, 0.00055 * rad, on], i * 4);
      this.cv.set([vx * force * dt, vy * force * dt, 0, 0], i * 4);

      // color by register: low, mid, high
      const col = m < 0.5
        ? c[1].map((q, j) => q + (c[2][j] - q) * m * 2)
        : c[2].map((q, j) => q + (c[3][j] - q) * (m - 0.5) * 2);
      // on light paper, splat optical absorption (1 - col) so dark inks read as dense ink on cream paper
      const dyeRgb = paper > 0.5
        ? [Math.max(0.08, 1 - col[0]) * 2.6, Math.max(0.08, 1 - col[1]) * 2.6, Math.max(0.08, 1 - col[2]) * 2.6]
        : col;
      const amt = on * (0.04 + v * v * 1.15) * dt * 10.5 * (0.65 + inkParam * 1.1) * (mode === 6 ? 2.2 : mode === 9 ? 0.16 : mode === 8 ? 0.45 : mode === 10 ? 1.3 : mode === 11 ? 0.9 : mode === 5 ? 1.6 : mode === 7 ? (kickHit ? 1.2 : 0.25) : 1);
      this.pd.set([x, y, (0.00032 + 0.00045 * v) * rad, on], i * 4);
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
    // buoyancy: incense smoke rises, ink drops sink
    const buoy = mode === 4 ? 2.2 : mode === 6 ? -1.6 : mode === 10 ? -1.1 : mode === 11 ? -0.9 : 0;
    if (buoy) {
      this.pB.use().tex('uVel', this.vel.read.tex).tex('uDye', this.dye.read.tex).f('uDt', dt).f('uB', buoy * (paper > 0.5 ? 0.6 : 1));
      blit(gl, this.vel.write); this.vel.swap();
    }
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
    this.pA.use().tex('uVel', this.vel.read.tex).tex('uSrc', this.vel.read.tex).f('uTexel', tx, ty).f('uDt', dt).f('uDiss', 0.995).f('uCut', 0);
    blit(gl, this.vel.write); this.vel.swap();
    const fade = Math.pow(0.5, dt / (2.5 + 8.5 * (f.params.linger ?? 0.5)));
    this.pA.use().tex('uVel', this.vel.read.tex).tex('uSrc', this.dye.read.tex).f('uTexel', tx, ty).f('uDt', dt).f('uDiss', fade).f('uCut', 0);
    blit(gl, this.dye.write); this.dye.swap();
    // show
    const sheen = c[3].map((q) => 0.6 + 0.4 * q);
    this.pShow.use().tex('uDye', this.dye.read.tex).v3('uBg', c[0]).f('uPaper', paper)
      .f('uLook', Math.round(f.params.look ?? 0)).v3('uSheen', sheen).f('uDyeTexel', 1 / this.dye.w, 1 / this.dye.h);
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
  collection: 'Flow',
  blurb: 'Dye in moving water, a real fluid simulation the music stirs: nebula rings, galaxies, incense smoke, sinking ink drops, inkblots, fountains, marbled paper.',
  palettes,
  roles: ['Water', 'Low', 'Mid', 'High'],
  tint: 2,
  controls: [
    { id: 'mode', label: 'Current', hint: 'Emitter geometry stirring the fluid', min: 0, max: 11, step: 1, default: 0, hidden: true, format: (v) => ['Ring', 'Twin jets', 'Vortex', 'Shear', 'Incense', 'Pens', 'Ink drops', 'Pulse', 'Galaxy', 'Inkblot', 'Fountain', 'Waterfall'][Math.round(v)] ?? '' },
    { id: 'look', label: 'Look', hint: 'Glowing light, lit silk, or marbled rings', min: 0, max: 2, step: 1, default: 0, format: (v) => ['Glow', 'Silk', 'Marbled'][Math.round(v)] ?? '' },
    { id: 'ring', label: 'Ring center', hint: 'How wide the dark center of the ring is', min: 0.5, max: 1, step: 0.01, default: 0.7, when: (p) => Math.round(p.mode ?? 0) === 0 },
    { id: 'swirl', label: 'Swirl', hint: 'How much the water curls into eddies', min: 0, max: 1, step: 0.01, default: 0.6 },
    { id: 'ink', label: 'Dye', hint: 'How much color each band pours', min: 0, max: 1, step: 0.01, default: 0.75 },
    { id: 'linger', label: 'Linger', hint: 'How long the color stays before it clears', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  finish: { grain: 0.04, bloom: 0.06, vignette: 0.2, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Fluid(ctx),
  variants: [
    { name: 'Nebula Ring', params: { mode: 0, look: 0, swirl: 0.6, ink: 0.75, linger: 0.6 }, palette: 'night' },
    { name: 'Gold Vortex', params: { mode: 2, look: 0, swirl: 0.85, ink: 0.6, linger: 0.65 }, palette: 'gold' },
    { name: 'Incense', params: { mode: 4, look: 1, swirl: 0.55, ink: 0.65, linger: 0.75 }, palette: 'smoke' },
    { name: 'Ink Drops', params: { mode: 6, look: 0, swirl: 0.5, ink: 0.8, linger: 0.8 }, palette: 'ink' },
    { name: 'Koi Pens', params: { mode: 5, look: 1, swirl: 0.6, ink: 0.7, linger: 0.7 }, palette: 'koi' },
    { name: 'Suminagashi', params: { mode: 7, look: 2, swirl: 0.35, ink: 0.7, linger: 0.9 }, palette: 'washi' },
    { name: 'Aurora Silk', params: { mode: 3, look: 1, swirl: 0.4, ink: 0.7, linger: 0.8 }, palette: 'aurora' },
    { name: 'Twin Jets', params: { mode: 1, look: 0, swirl: 0.65, ink: 0.65, linger: 0.6 }, palette: 'sea' },
    { name: 'Rose Pulse', params: { mode: 7, look: 1, swirl: 0.7, ink: 0.7, linger: 0.7 }, palette: 'rose' },
    { name: 'Marbled Nebula', params: { mode: 0, look: 2, swirl: 0.7, ink: 0.7, linger: 0.75 }, palette: 'night' },
    { name: 'Galaxy', params: { mode: 8, look: 0, swirl: 0.55, ink: 0.65, linger: 0.75 }, palette: 'cosmos' },
    { name: 'Inkblot', params: { mode: 9, look: 0, swirl: 0.3, ink: 0.75, linger: 0.85 }, palette: 'ink' },
    { name: 'Fountain', params: { mode: 10, look: 1, swirl: 0.5, ink: 0.65, linger: 0.6 }, palette: 'sea' },
    { name: 'Waterfall', params: { mode: 11, look: 1, swirl: 0.45, ink: 0.6, linger: 0.5 }, palette: 'aurora' },
    { name: 'Indigo Drops', params: { mode: 6, look: 0, swirl: 0.45, ink: 0.8, linger: 0.85 }, palette: 'indigo' },
    { name: 'Marbled Galaxy', params: { mode: 8, look: 2, swirl: 0.5, ink: 0.7, linger: 0.8 }, palette: 'washi' },
  ],
};
