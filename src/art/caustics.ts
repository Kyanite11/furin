// Caustics — looking down through shallow water at a sunlit floor. The water
// is a real wave simulation: the music drops stones into it (a kick is a
// heavy stone near the middle, a snare or hat a small drop further out,
// sustained treble a fine rain), and the ripples spread, cross and reflect
// from the edges. Sunlight bending through the moving surface gathers into
// the bright netted lines of caustics on the floor, split faintly into
// colour at their edges. A few petals float on the surface, their shadows
// drifting over the floor.
//
// The caustics are computed the way light does it: a fine grid of rays is
// refracted through the surface, each ray lands on the floor, and the light
// in each landed triangle is its original area over its landed area
// (after Evan Wallace's WebGL Water). Three passes, one per colour channel,
// with slightly different refractive indices.

import { PRELUDE, PingPong, Target, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { blendAdd, blendOff } from './lib/gfx';
import { env } from '../audio/features';

const MAXD = 8;
const PETALS = 6;
const GX = 300, GY = 170;  // ray grid

const SIM = PRELUDE + `
uniform sampler2D uS;
uniform vec2 uTexel;
uniform float uDamp;
void main() {
  vec4 info = texture(uS, vUv);
  vec2 dx = vec2(uTexel.x, 0.0), dy = vec2(0.0, uTexel.y);
  float avg = (texture(uS, vUv - dx).r + texture(uS, vUv + dx).r + texture(uS, vUv - dy).r + texture(uS, vUv + dy).r) * 0.25;
  info.g += (avg - info.r) * 2.0;
  info.g *= uDamp;
  info.r += info.g;
  info.r *= 0.9992;
  if (any(isnan(info)) || any(isinf(info))) info = vec4(0.0);
  fragColor = vec4(clamp(info.rg, -1.0, 1.0), 0.0, 1.0);
}`;

const DROP = PRELUDE + `
uniform sampler2D uS;
uniform vec4 uDrop[${MAXD}];   // x, y (frame units), radius, strength
uniform int uNDrop;
uniform float uAspect;
void main() {
  vec4 info = texture(uS, vUv);
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  for (int i = 0; i < ${MAXD} + uZero_; i++) {
    if (i >= uNDrop) break;
    vec4 d = uDrop[i];
    float x = max(0.0, 1.0 - length(p - d.xy) / d.z);
    x = 0.5 - cos(x * 3.14159265) * 0.5;
    info.r += x * d.w;
  }
  fragColor = info;
}`;

// shared: the surface slope (simulation + a breath of wind)
const SLOPE = `
uniform sampler2D uS;
uniform vec2 uSimTexel;
uniform float uAspect, uAmp, uTime, uWind;
vec2 slope(vec2 uv) {
  float hx = texture(uS, uv + vec2(uSimTexel.x, 0.0)).r - texture(uS, uv - vec2(uSimTexel.x, 0.0)).r;
  float hy = texture(uS, uv + vec2(0.0, uSimTexel.y)).r - texture(uS, uv - vec2(0.0, uSimTexel.y)).r;
  vec2 g = vec2(hx / (2.0 * uSimTexel.x * uAspect), hy / (2.0 * uSimTexel.y)) * uAmp;
  vec2 p = vec2(uv.x * uAspect, uv.y);
  // a gentle swell: seven small waves from different directions, enough to keep a fine
  // caustic net moving over the whole floor (slope of A·sin(k·p − ωt) is A·k·cos)
  vec2 sw = vec2(0.0);
  for (int i = 0; i < 7 + uZero_; i++) {
    float fi = float(i);
    float ang = fi * 2.39996 + 0.4;
    vec2 d = vec2(cos(ang), sin(ang));
    float k = 27.0 + fi * 10.0;
    float A = 0.0019 * pow(0.86, fi);
    sw += d * (A * k) * cos(dot(p, d) * k - uTime * (0.9 + 0.12 * fi) * sqrt(k / 27.0) + fi * 1.7);
  }
  return g + sw * uWind;
}`;

const CAUSTIC_V = `#version 300 es
precision highp float;
uniform highp int uZero_;
layout(location=0) in vec2 aUv;
${SLOPE}
uniform float uDepth, uEta;
uniform vec3 uL;
out vec2 vOld;
out vec2 vNew;
void main() {
  vec2 p = vec2(aUv.x * uAspect, aUv.y);
  vec2 g = slope(clamp(aUv, 0.0, 1.0));
  vec3 n = normalize(vec3(-g, 1.0));
  vec3 r = refract(uL, n, uEta);
  vec3 r0 = refract(uL, vec3(0.0, 0.0, 1.0), uEta);
  vec2 q = p + (r.xy / -r.z - r0.xy / -r0.z) * uDepth;
  vOld = p; vNew = q;
  gl_Position = vec4(q.x / uAspect * 2.0 - 1.0, q.y * 2.0 - 1.0, 0.0, 1.0);
}`;

const CAUSTIC_F = `#version 300 es
precision highp float;
in vec2 vOld;
in vec2 vNew;
out vec4 fragColor;
void main() {
  // light carried by this patch of rays: its area before over its area after refraction
  vec2 ox = dFdx(vOld), oy = dFdy(vOld), nx = dFdx(vNew), ny = dFdy(vNew);
  float a0 = abs(ox.x * oy.y - ox.y * oy.x);
  float a1 = abs(nx.x * ny.y - nx.y * ny.x);
  float I = a0 / max(a1, 1e-12);
  fragColor = vec4(vec3(min(I, 10.0)), 1.0);
}`;

const SHOW = PRELUDE + SLOPE + `
uniform sampler2D uC;
uniform float uDepth, uFloor;
uniform vec4 uPetal[${PETALS}];   // x, y, angle, size (size 0 = none)
uniform vec2 uShadow;
uniform vec3 uLight0, uDark, uWater, uSun, uPetalCol;

// the floor, in frame units
vec3 floorAt(vec2 p) {
  float m = fbm(p * 6.0, 4);
  if (uFloor < 0.5) {
    // fine sand with soft ripple marks and a few darker grains
    float rip = sin(p.y * 46.0 + fbm(p * 2.5, 3) * 7.0 + p.x * 6.0) * 0.5 + 0.5;
    float grain = hash12(floor(p * 900.0));
    float mott = fbm(p * 2.2 + 7.0, 4);
    return mix(uDark, uLight0, 0.62 + 0.18 * mott + 0.12 * rip * rip - 0.1 * step(0.97, grain) + 0.04 * (grain - 0.5));
  } else if (uFloor < 1.5) {
    // pool tiles
    vec2 t = p / 0.072;
    vec2 f = fract(t), id = floor(t);
    float grout = smoothstep(0.035, 0.06, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    vec3 tile = mix(uLight0, uLight0 * 0.9, hash12(id)) * (0.96 + 0.06 * m);
    return mix(uDark, tile, grout);
  } else if (uFloor < 2.5) {
    // river pebbles: rounded stones in a dark bed
    vec2 t = p * 13.0;
    vec2 i = floor(t), f = fract(t);
    float d1 = 9.0, d2 = 9.0; vec2 cid = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash22(i + g) * 0.8 + 0.1;
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; cid = i + g; } else if (d < d2) d2 = d;
    }
    float edge = smoothstep(0.02, 0.16, d2 - d1);
    float dome = 1.0 - d1 * 0.9;
    vec3 stone = mix(uDark * 1.6, uLight0, 0.25 + 0.6 * hash12(cid)) * (0.6 + 0.5 * dome) * (0.9 + 0.2 * m);
    return mix(uDark * 0.5, stone, edge);
  }
  // washi paper
  float fib = fbm(vec2(p.x * 40.0, p.y * 6.0), 3);
  return mix(uDark, uLight0, 0.82 + 0.1 * m + 0.08 * fib);
}

// a petal: a rounded teardrop with a small notch at its broad end
float petal(vec2 p, vec4 P, float blur) {
  if (P.w <= 0.0) return 0.0;
  vec2 q = p - P.xy;
  float c = cos(P.z), s = sin(P.z);
  q = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) / P.w;
  float w = 0.55 * (1.0 - 0.45 * smoothstep(-1.0, 1.0, q.x));
  float d = length(vec2(q.x, q.y / max(w, 0.05))) - 1.0;
  d = max(d, -(length(q - vec2(1.05, 0.0)) - 0.22));
  return 1.0 - smoothstep(-blur, blur, d);
}

void main() {
  vec2 g = slope(vUv);
  // looking straight down, the floor appears shifted by the surface slope
  vec2 fuv = vUv - g * uDepth * 0.18 * vec2(1.0 / uAspect, 1.0);
  vec2 fp = vec2(fuv.x * uAspect, fuv.y);
  vec3 alb = floorAt(fp);
  vec3 caus = texture(uC, fuv).rgb;
  // petal shadows: soft, offset away from the sun
  float sh = 0.0;
  for (int i = 0; i < ${PETALS} + uZero_; i++) sh = max(sh, petal(fp + uShadow, uPetal[i], 0.25));
  vec3 light = uSun * (0.26 + 0.74 * caus * (1.0 - 0.75 * sh));
  // clear, shallow water: only a light tint, a little deeper toward the frame's far edge
  vec3 col = alb * light * mix(vec3(1.0), uWater, 0.55 + 0.15 * vUv.y);
  // the surface: a faint sky sheen and sun glints on ripple crests
  vec3 n = normalize(vec3(-g, 1.0));
  vec3 rv = reflect(vec3(0.0, 0.0, -1.0), n);
  float glint = pow(max(dot(rv, normalize(vec3(0.25, 0.35, 1.0))), 0.0), 2400.0);
  col += uSun * glint * 0.7;
  // petals on the water
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  for (int i = 0; i < ${PETALS} + uZero_; i++) {
    float a = petal(p, uPetal[i], 0.04);
    if (a > 0.0) {
      vec2 q = p - uPetal[i].xy;
      float c = cos(uPetal[i].z), s = sin(uPetal[i].z);
      vec2 lq = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) / uPetal[i].w;
      // pale at the base, coloured toward the notched tip; fine veins fanning out; a soft curl of light
      float tip = smoothstep(-0.9, 1.0, lq.x);
      float vein = 0.95 + 0.05 * sin(atan(lq.y, lq.x + 1.2) * 38.0);
      vec3 pc = mix(mix(uPetalCol, vec3(1.0), 0.65), uPetalCol, tip) * uSun * vein;
      pc *= 0.86 + 0.18 * smoothstep(0.5, -0.4, lq.y) + 0.06 * fbm(lq * 6.0, 2);
      col = mix(col, pc, a * 0.92);
    }
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // floor light, floor dark, water tint, sunlight, petal
  { id: 'shallows', name: 'Shallows', colors: ['#e0cca6', '#9c8462', '#cfe9e4', '#fff1d8', '#f2a7b6'] },
  { id: 'pool', name: 'Pool', colors: ['#dfeceb', '#6f8f92', '#7fd0e0', '#fff6e6', '#ffd27a'] },
  { id: 'stream', name: 'Stream', colors: ['#8a8478', '#1e1d1a', '#9bc7b8', '#ffe9c8', '#e8b04a'] },
  { id: 'moon', name: 'Moonlit', colors: ['#3d4a5c', '#10141c', '#6f9ab8', '#c8d8ff', '#e9e2f6'], dark: true },
  { id: 'washi', name: 'Washi', colors: ['#efe7d8', '#b9ab92', '#c9d9e6', '#fff8ea', '#c74a3a'] },
];

interface Petal { x: number; y: number; a: number; s: number; vx: number; vy: number; va: number }

class Caustics implements ArtworkInstance {
  private pSim: Program;
  private pDrop: Program;
  private pCaus: Program;
  private pShow: Program;
  private sim!: PingPong;
  private caus!: Target;
  private vao: WebGLVertexArrayObject;
  private ibo: WebGLBuffer;
  private vbo: WebGLBuffer;
  private nIdx: number;
  private w = 0; private h = 0; private aspect = 1.6;
  private pal = palettes[0];
  private drops: number[][] = [];
  private acc = 0;
  private kickPrev = 0; private snapPrev = 0;
  private rainAcc = 0;
  private home = [0.8, 0.5];
  private petals: Petal[] = [];
  private petalBuf = new Float32Array(PETALS * 4);
  private dropBuf = new Float32Array(MAXD * 4);
  private ambientT = 0;
  private wind = 0;
  constructor(private ctx: ArtContext) {
    this.pSim = ctx.program('caustics.sim', SIM);
    this.pDrop = ctx.program('caustics.drop', DROP);
    this.pCaus = ctx.program('caustics.rays', CAUSTIC_F, CAUSTIC_V);
    this.pShow = ctx.program('caustics.show', SHOW);
    const gl = ctx.gl;
    // the ray grid, a little larger than the frame so its edges never show
    const v = new Float32Array((GX + 1) * (GY + 1) * 2);
    let o = 0;
    for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) { v[o++] = -0.04 + 1.08 * i / GX; v[o++] = -0.04 + 1.08 * j / GY; }
    const idx = new Uint32Array(GX * GY * 6);
    o = 0;
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const a = j * (GX + 1) + i, b = a + 1, c = a + GX + 1, d = c + 1;
      idx[o++] = a; idx[o++] = b; idx[o++] = c; idx[o++] = b; idx[o++] = d; idx[o++] = c;
    }
    this.nIdx = idx.length;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    this.ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }
  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.aspect = w / h;
    this.sim?.dispose();
    this.caus?.dispose();
    const sh = this.ctx.preview ? 120 : 220;
    const sw = Math.round(sh * this.aspect);
    this.sim = new PingPong(this.ctx.gl, sw, sh, true);
    this.sim.clear();
    this.caus = new Target(this.ctx.gl, w, h, this.ctx.caps.floatRT);
    if (!this.petals.length) for (let i = 0; i < PETALS; i++) this.petals.push(this.newPetal(true));
  }
  setPalette(p: Palette) { this.pal = p; }
  private newPetal(anywhere: boolean): Petal {
    return {
      x: anywhere ? Math.random() * this.aspect : -0.06, y: Math.random(),
      a: Math.random() * Math.PI * 2, s: 0.034 + 0.018 * Math.random(),
      vx: 0.006 + 0.006 * Math.random(), vy: (Math.random() - 0.5) * 0.004, va: (Math.random() - 0.5) * 0.15,
    };
  }
  private drop(x: number, y: number, r: number, s: number) {
    if (this.drops.length < MAXD) this.drops.push([x, y, r, s]);
    // petals are pushed away from where it lands
    for (const p of this.petals) {
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) + 1e-4;
      const push = Math.max(0, 1 - d / (r * 5)) * s * 1.2;
      p.vx += (dx / d) * push; p.vy += (dy / d) * push; p.va += (Math.random() - 0.5) * push * 20;
    }
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const A = this.aspect;
    const lively = 0.4 + f.shared.lively * 1.2;
    const amt = f.params.drops ?? 0.5;
    // where the stones fall wanders slowly
    this.home[0] = A * (0.5 + 0.22 * Math.sin(f.time * 0.031));
    this.home[1] = 0.5 + 0.2 * Math.sin(f.time * 0.023 + 1.0);
    const kickHit = a.kick > 0.32 && a.kick > this.kickPrev + 0.1;
    const snapHit = a.snap > 0.3 && a.snap > this.snapPrev + 0.1;
    this.kickPrev = a.kick; this.snapPrev = a.snap;
    const rnd = (s: number) => (Math.random() - 0.5) * s;
    if (kickHit) this.drop(this.home[0] + rnd(0.25), this.home[1] + rnd(0.25), 0.035 + 0.035 * a.kick, (0.012 + 0.018 * a.kick * lively) * (0.4 + amt));
    if (snapHit) {
      const n = 1 + (Math.random() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) this.drop(Math.random() * A, Math.random(), 0.014 + 0.01 * a.snap, (0.005 + 0.007 * a.snap) * (0.4 + amt));
    }
    if (a.bigMoment) this.drop(this.home[0], this.home[1], 0.09, 0.035 * (0.4 + amt));
    // a fine rain while the treble sings
    let hi = 0;
    for (let k = 44; k < 64; k++) hi += a.spectrum[k] / 20;
    this.rainAcc += f.dt * 28 * (f.params.rain ?? 0.3) * Math.max(0, hi - 0.08) * lively;
    while (this.rainAcc > 1) { this.rainAcc -= 1; this.drop(Math.random() * A, Math.random(), 0.008, 0.0028); }
    // with nothing playing, now and then a drop from the trees
    this.ambientT -= f.dt;
    if (!f.listening && this.ambientT <= 0) { this.ambientT = 1.5 + Math.random() * 3; this.drop(Math.random() * A, Math.random(), 0.02 + 0.03 * Math.random(), 0.006); }
    this.wind = env(this.wind, (0.55 + 0.6 * a.energySlow * lively) * (0.4 + 1.2 * (f.params.swell ?? 0.5)), f.realDt, 1.5, 3);

    // 1. the water: apply drops, then step the wave equation at a steady rate
    gl.disable(gl.BLEND);
    const texel = [1 / this.sim.w, 1 / this.sim.h];
    if (this.drops.length) {
      this.dropBuf.fill(0);
      this.drops.forEach((d, i) => this.dropBuf.set(d, i * 4));
      this.pDrop.use().tex('uS', this.sim.read.tex).v4('uDrop', this.dropBuf).i('uNDrop', this.drops.length).f('uAspect', A);
      blit(gl, this.sim.write);
      this.sim.swap();
      this.drops.length = 0;
    }
    this.acc += Math.min(f.dt, 0.1) * 90 * (0.6 + 0.8 * (f.params.speed ?? 0.5));
    let steps = 0;
    while (this.acc >= 1 && steps < 5) {
      this.acc -= 1; steps++;
      this.pSim.use().tex('uS', this.sim.read.tex).f('uTexel', texel[0], texel[1]).f('uDamp', 0.996);
      blit(gl, this.sim.write);
      this.sim.swap();
    }
    if (steps >= 5) this.acc = 0;

    // 2. caustics: refract the ray grid onto the floor, once per colour
    const depth = 0.08 + 0.32 * (f.params.depth ?? 0.5);
    const amp = 2.4;
    const L = [0.18, 0.26, -1];
    const ll = Math.hypot(L[0], L[1], L[2]);
    this.caus.clear(0, 0, 0, 1);
    blendAdd(gl);
    gl.bindVertexArray(this.vao);
    const pc = this.pCaus.use().tex('uS', this.sim.read.tex).f('uSimTexel', texel[0], texel[1]).f('uAspect', A)
      .f('uAmp', amp).f('uTime', f.time).f('uWind', this.wind).f('uDepth', depth).f('uL', L[0] / ll, L[1] / ll, L[2] / ll);
    const etas = [1 / 1.325, 1 / 1.333, 1 / 1.342];
    for (let c = 0; c < 3; c++) {
      gl.colorMask(c === 0, c === 1, c === 2, false);
      pc.f('uEta', etas[c]);
      gl.drawElements(gl.TRIANGLES, this.nIdx, gl.UNSIGNED_INT, 0);
    }
    gl.colorMask(true, true, true, true);
    gl.bindVertexArray(null);
    blendOff(gl);

    // 3. petals drift on the current
    const np = Math.round(f.params.petals ?? 3);
    for (let i = 0; i < PETALS; i++) {
      const p = this.petals[i];
      p.x += (p.vx + 0.004 * Math.sin(f.time * 0.2 + i)) * f.dt * f.motion;
      p.y += (p.vy + 0.003 * Math.cos(f.time * 0.17 + i * 2.1)) * f.dt * f.motion;
      p.a += p.va * f.dt * f.motion;
      const damp = Math.exp(-f.dt * 0.6);
      p.vx = 0.006 + (p.vx - 0.006) * damp; p.vy *= damp; p.va = p.va * damp + (1 - damp) * 0.05 * Math.sign(p.va || 1);
      if (p.x > A + 0.08 || p.y < -0.08 || p.y > 1.08) Object.assign(p, this.newPetal(false));
      this.petalBuf.set([p.x, p.y, p.a, i < np ? p.s : 0], i * 4);
    }

    // 4. the view from above
    const c = this.pal.colors.map(lin);
    this.pShow.use().tex('uS', this.sim.read.tex).tex('uC', this.caus.tex)
      .f('uSimTexel', texel[0], texel[1]).f('uAspect', A).f('uAmp', amp).f('uTime', f.time).f('uWind', this.wind)
      .f('uDepth', depth).f('uFloor', Math.round(f.params.floor ?? 0)).v4('uPetal', this.petalBuf)
      .f('uShadow', -L[0] / -L[2] * depth * 0.6, -L[1] / -L[2] * depth * 0.6)
      .v3('uLight0', c[0]).v3('uDark', c[1]).v3('uWater', c[2]).v3('uSun', c[3]).v3('uPetalCol', c[4]);
    blit(gl, out);
  }
  dispose() {
    const gl = this.ctx.gl;
    this.sim?.dispose();
    this.caus?.dispose();
    gl.deleteVertexArray(this.vao);
    gl.deleteBuffer(this.vbo);
    gl.deleteBuffer(this.ibo);
  }
}

export const caustics: ArtworkDef = {
  id: 'caustics',
  name: 'Caustics',
  collection: 'Landscape',
  blurb: 'Sunlight netted through shallow water onto the floor. Kicks drop stones, snares and hats drop small drops, treble brings rain.',
  palettes,
  roles: ['Floor', 'Floor shadow', 'Water', 'Sunlight', 'Petals'],
  tint: 2,
  controls: [
    { id: 'floor', label: 'Floor', hint: 'What lies under the water', min: 0, max: 3, step: 1, default: 0, format: (v) => ['Sand', 'Tiles', 'Pebbles', 'Paper'][Math.round(v)] ?? '' },
    { id: 'drops', label: 'Stones', hint: 'How hard the music strikes the water', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'rain', label: 'Rain', hint: 'How much fine rain the treble brings', min: 0, max: 1, step: 0.01, default: 0.3 },
    { id: 'swell', label: 'Swell', hint: 'How much the surface moves between drops', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'depth', label: 'Depth', hint: 'Deeper water draws looser, larger caustics', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'petals', label: 'Petals', hint: 'Petals floating on the surface', min: 0, max: 6, step: 1, default: 3, format: (v) => String(Math.round(v)) },
    { id: 'speed', label: 'Ripple speed', hint: 'How fast the ripples travel', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.035, bloom: 0.05, vignette: 0.22, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 0.97 },
  ambientFps: 30,
  create: (ctx) => new Caustics(ctx),
  variants: [
    { name: 'Shallows', params: { floor: 0, petals: 3 }, palette: 'shallows' },
    { name: 'Pool', params: { floor: 1, petals: 0, depth: 0.65, rain: 0.15 }, palette: 'pool' },
    { name: 'Stream', params: { floor: 2, petals: 4, depth: 0.35 }, palette: 'stream' },
    { name: 'Moonlit', params: { floor: 2, petals: 2, depth: 0.55, speed: 0.35 }, palette: 'moon' },
    { name: 'Washi', params: { floor: 3, petals: 5, depth: 0.45, rain: 0.5 }, palette: 'washi' },
  ],
};
