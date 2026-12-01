// Cymatics — real sand on a vibrating metal plate. Tens of thousands of grains
// lie on the plate; while the music plays the plate rings in a Chladni mode
// picked by the dominant pitch (simple when low, intricate when high), and
// every grain hops as hard as its spot on the plate vibrates. Grains on the
// still nodal lines stay put; everywhere else they are thrown about and drift
// toward the stillness, so the figure gathers itself out of the sand. Louder
// music shakes harder and the sand moves faster; when the music stops the
// grains settle and stay exactly where they are; when the pitch moves to a new
// mode, the sand visibly migrates to the new figure. Beats make it jump.
//
// The grains live in a float texture (position per texel) updated by a
// fragment pass, and are drawn as one batch of points.

import { PRELUDE, PingPong, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env } from '../audio/features';

// mode pairs (n, m), simple to intricate
const MODES: [number, number][] = [
  [1, 2], [1, 3], [2, 3], [1, 4], [2, 5], [3, 4], [1, 5], [3, 5], [2, 7], [4, 5], [3, 7], [1, 7], [5, 6], [4, 7], [5, 8], [6, 7],
];

const COMMON = `
uniform vec2 uA, uB, uC;
uniform float uMix, uOver;
uniform int uPlateShape;
float chladni(vec2 p, vec2 nm) {
  float n = nm.x, m = nm.y;
  return cos(n * 3.14159 * p.x) * cos(m * 3.14159 * p.y) - cos(m * 3.14159 * p.x) * cos(n * 3.14159 * p.y);
}
// the plate's vibration at p (plate units, radius 1); the right-hand twin rings in the overtone
float field(vec2 p, float id) {
  vec2 q = p * 0.96;
  vec2 a = id > 0.5 ? uC : uA, b = id > 0.5 ? uA : uB, c = id > 0.5 ? uB : uC;
  return mix(chladni(q, a), chladni(q, b), uMix) + uOver * chladni(q, c) * 0.25;
}
float plateSdf(vec2 p, int shape) {
  if (shape == 1) { vec2 d = abs(p) - vec2(0.92); return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.05; }
  if (shape == 2) { vec2 q = abs(p); return max(dot(q, normalize(vec2(1.0, 1.73205))), q.x) - 0.94; }
  return length(p) - 1.0;
}
`;

// grain update: positions in plate units, plate id in z
const SIM = PRELUDE + COMMON + `
uniform sampler2D uPos;
uniform float uAmp, uHop, uDt, uTime, uInit;
void main() {
  ivec2 ci = ivec2(gl_FragCoord.xy);
  float id = (uPlateShape == 3) ? float(ci.x % 2) : 0.0;
  int shape = uPlateShape == 3 ? 0 : uPlateShape;
  vec4 s = texelFetch(uPos, ci, 0);
  vec2 p = s.xy;
  if (uInit > 0.5 || abs(s.z - id) > 0.25) {
    // scatter the sand evenly over the plate
    vec2 h = hash22(gl_FragCoord.xy * 1.37 + 11.0);
    float r = sqrt(h.x) * 0.97, t = h.y * 6.28318;
    p = vec2(cos(t), sin(t)) * r;
    if (shape == 1) p = (h * 2.0 - 1.0) * 0.93;
    fragColor = vec4(p, id, 1.0);
    return;
  }
  float e = 0.004;
  float f = field(p, id);
  vec2 g = vec2(field(p + vec2(e, 0.0), id) - field(p - vec2(e, 0.0), id), field(p + vec2(0.0, e), id) - field(p - vec2(0.0, e), id)) / (2.0 * e);
  float gLen = length(g) + 1e-4;
  float shake = min(abs(f), 1.2);
  // slide toward the still line, and hop about in proportion to how hard this spot vibrates
  vec2 slide = -sign(f) * g / gLen * min(abs(f) / gLen, 0.05) * uAmp * 4.0 * uDt;
  vec2 j = hash22(gl_FragCoord.xy + fract(uTime * 13.7) * 917.0) - 0.5;
  vec2 hop = j * uAmp * (0.0045 + 0.03 * shake) * (1.0 + 4.0 * uHop) * min(uDt * 60.0, 2.0);
  p += slide + hop;
  // keep it on the plate: grains that bounce off the edge land back just inside
  if (plateSdf(p, shape) > -0.02) {
    for (int k = 0; k < 6; k++) { if (plateSdf(p, shape) > -0.02) p *= 0.97; }
  }
  fragColor = vec4(p, id, 1.0);
}`;

// the plate itself (no sand): brushed metal, a bevelled lip
const PLATE = PRELUDE + COMMON + `
uniform float uAspect, uScale, uSep;
uniform vec3 uPlate, uRim, uBg;
vec3 renderPlate(vec2 p, int shape, vec3 col) {
  float sd = plateSdf(p, shape);
  float r = length(p);
  if (sd > 0.14) return col;
  float brushed = 0.92 + 0.08 * vnoise(vec2(atan(p.y, p.x) * 40.0, r * 3.0));
  vec3 plate = uPlate * brushed * (1.0 - 0.22 * r * r);
  float px = max(fwidth(sd), 0.002);
  col = mix(col, plate, smoothstep(0.06 + px, 0.06 - px, sd));
  float lip = 1.0 - smoothstep(0.0, px * 1.6, abs(sd - 0.045));
  float bevel = smoothstep(0.0, 0.04, sd) * smoothstep(0.06, 0.045, sd);
  col = mix(col, uRim * 0.35, bevel * 0.6);
  return col + uRim * lip * 0.55;
}
void main() {
  vec2 c = vec2(vUv.x * uAspect, vUv.y) - vec2(uAspect * 0.5, 0.5);
  vec3 col = uBg;
  if (uPlateShape == 3) {
    col = renderPlate((c + vec2(uSep, 0.0)) / uScale, 0, col);
    col = renderPlate((c - vec2(uSep, 0.0)) / uScale, 0, col);
  } else col = renderPlate(c / uScale, uPlateShape, col);
  fragColor = vec4(col, 1.0);
}`;

const GRAIN_V = `#version 300 es
precision highp float;
uniform sampler2D uPos;
uniform int uW;
uniform float uAspect, uScale, uSep, uPt;
uniform int uPlateShape;
out float vShade;
void main() {
  int i = gl_VertexID;
  vec4 s = texelFetch(uPos, ivec2(i % uW, i / uW), 0);
  vec2 centre = vec2(uAspect * 0.5, 0.5);
  if (uPlateShape == 3) centre.x += s.z > 0.5 ? uSep : -uSep;
  vec2 w = centre + s.xy * uScale;
  gl_Position = vec4(w.x / uAspect * 2.0 - 1.0, w.y * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = uPt;
  vShade = fract(sin(float(i) * 12.9898) * 43758.5453);
}`;
const GRAIN_F = PRELUDE.replace('in vec2 vUv;', 'in float vShade;') + `
uniform vec3 uSand;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q);
  // a tiny lit grain: brighter on its upper side, each one a slightly different tone
  float a = smoothstep(0.5, 0.25, d);
  vec3 c = uSand * (0.72 + 0.4 * vShade) * (1.0 + 0.25 * (-q.y - q.x));
  fragColor = vec4(c, a * 0.85);
}`;

const palettes: Palette[] = [
  // background, plate, rim, sand
  { id: 'iron', name: 'Iron', colors: ['#09090a', '#17181b', '#6d6a64', '#efe6d2'], dark: true },
  { id: 'brass', name: 'Brass', colors: ['#0b0907', '#2a2116', '#b8925a', '#fff1d6'], dark: true },
  { id: 'indigo', name: 'Indigo', colors: ['#06070d', '#10162a', '#5a6aa8', '#dfe8ff'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#050908', '#0f1f1b', '#5f9a86', '#e8fff4'], dark: true },
];

class Cymatics implements ArtworkInstance {
  private pSim: Program; private pPlate: Program; private pGrain: Program;
  private pos!: PingPong;
  private side = 0;
  private vao: WebGLVertexArrayObject;
  private pal = palettes[0];
  private cur = 0; private next = 0; private mix = 1;
  private amp = 0; private hop = 0; private over = 0;
  private hold = 0;
  private kickPrev = 0;
  private pitch = 0.3;
  private init = true;
  private lastShape = -1;
  private h = 1;
  constructor(private ctx: ArtContext) {
    this.pSim = ctx.program('cymatics.sim', SIM);
    this.pPlate = ctx.program('cymatics.plate', PLATE);
    this.pGrain = ctx.program('cymatics.grain', GRAIN_F, GRAIN_V);
    this.vao = ctx.gl.createVertexArray()!;
  }
  resize(_w: number, h: number) {
    this.h = h;
    const side = this.ctx.preview ? 96 : [180, 220, 256, 288][this.ctx.tier] ?? 220;
    if (side === this.side) return;
    this.side = side;
    this.pos?.a.dispose(); this.pos?.b.dispose();
    this.pos = new PingPong(this.ctx.gl, side, side, true, false, true);
    this.init = true;
  }
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    let sw = 0, sx = 0;
    for (let k = 0; k < a.spectrum.length; k++) { const v = a.spectrum[k] ** 3; sw += v; sx += v * k; }
    const centre = sw > 1e-4 ? sx / sw / a.spectrum.length : this.pitch;
    this.pitch = env(this.pitch, 0.6 * centre + 0.4 * a.centroid, f.realDt, 0.6, 0.6);
    const range = 0.4 + 0.6 * (f.params.range ?? 0.6);
    const want = Math.max(0, Math.min(MODES.length - 1, Math.round(this.pitch * (MODES.length - 1) * range)));
    this.hold -= f.realDt;
    // a new figure only now and then, and only while the music is there to drive it
    if (this.mix >= 1 && want !== this.cur && this.hold <= 0 && a.silence < 0.5) { this.next = want; this.mix = 0; this.hold = 6; }
    if (this.mix < 1) {
      this.mix = Math.min(1, this.mix + f.realDt / 3);
      if (this.mix >= 1) this.cur = this.next;
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    // the plate rings as loud as the music; silence leaves the sand lying still
    this.amp = env(this.amp, Math.min(1.2, a.energyFast * lively * 1.3) * (1 - a.silence), f.realDt, 0.08, 0.5);
    this.hop = kickHit ? Math.min(1, this.hop + 0.6 * a.kick * lively) : this.hop * Math.exp(-f.realDt / 0.15);
    this.over = env(this.over, a.snap * lively, f.realDt, 0.03, 0.4);
    const A = MODES[this.cur], B = MODES[this.mix < 1 ? this.next : this.cur];
    const C = MODES[Math.min(MODES.length - 1, this.cur + 3)];
    const shape = Math.round(f.params.plate ?? 0);
    if (shape !== this.lastShape) { this.init = true; this.lastShape = shape; }
    const mixS = this.mix * this.mix * (3 - 2 * this.mix);
    const setModes = (p: Program) => p.f('uA', A[0], A[1]).f('uB', B[0], B[1]).f('uC', C[0], C[1]).f('uMix', mixS).f('uOver', this.over).i('uPlateShape', shape);
    // 1. move the sand (two half steps for smoother motion)
    const dt = Math.min(f.dt, 0.05) * f.motion;
    for (let s = 0; s < 2; s++) {
      setModes(this.pSim.use().tex('uPos', this.pos.read.tex)).f('uAmp', this.amp).f('uHop', this.hop)
        .f('uDt', dt * 0.5).f('uTime', f.time + s * 0.37).f('uInit', this.init ? 1 : 0);
      blit(gl, this.pos.write); this.pos.swap();
      this.init = false;
    }
    // 2. the plate
    const twin = shape === 3;
    const scale = twin ? Math.min(0.32, f.aspect * 0.21) : 0.42;
    const sep = twin ? scale * 1.18 : 0;
    const c = this.pal.colors.map(lin);
    setModes(this.pPlate.use()).f('uAspect', f.aspect).f('uScale', scale).f('uSep', sep)
      .v3('uBg', c[0]).v3('uPlate', c[1]).v3('uRim', c[2]);
    blit(gl, out);
    // 3. the grains, one batch of points
    out.bind();
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const pt = Math.max(1.4, this.h / 620);
    this.pGrain.use().tex('uPos', this.pos.read.tex).i('uW', this.side).f('uAspect', f.aspect).f('uScale', scale).f('uSep', sep)
      .f('uPt', pt).i('uPlateShape', shape).v3('uSand', c[3]);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.POINTS, 0, this.side * this.side);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }
  dispose() {
    this.pos?.a.dispose(); this.pos?.b.dispose();
    this.ctx.gl.deleteVertexArray(this.vao);
  }
}

export const cymatics: ArtworkDef = {
  id: 'cymatics',
  name: 'Cymatics',
  collection: 'Flow',
  blurb: 'Real sand on a vibrating plate: the music shakes it, the grains gather on the still lines of the figure its pitch rings, and they lie still when the music stops.',
  palettes,
  roles: ['Background', 'Plate', 'Rim', 'Sand'],
  tint: 3,
  controls: [
    { id: 'plate', label: 'Plate', hint: 'Geometry of the vibrating metal plate', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Round', 'Square', 'Hexagon', 'Twin'][Math.round(v)] ?? '' },
    { id: 'range', label: 'Intricacy', hint: 'How intricate the figures can become', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  finish: { grain: 0.06, bloom: 0.04, vignette: 0.24, lift: [0.003, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Cymatics(ctx),
  variants: [
    { name: 'Iron disc', params: { plate: 0, range: 0.6 }, palette: 'iron' },
    { name: 'Square plate', params: { plate: 1, range: 0.75 }, palette: 'brass' },
    { name: 'Twin plates', params: { plate: 3, range: 0.65 }, palette: 'indigo' },
    { name: 'Hexagon', params: { plate: 2, range: 0.8 }, palette: 'jade' },
  ],
};
