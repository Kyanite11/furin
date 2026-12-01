// Voyage — moving travel posters for places that don't exist yet: flat fields
// of colour, crisp shapes, a printed margin and heavy grain. Every element is a
// band of the music, so the composition itself is the spectrum:
//   Sunburst  — concentric arcs rising from a corner under a ringed planet;
//               each arc sweeps as far as its band plays
//   Blinds    — a striped sun setting into a flat sea; each slit opens with
//               its band, and the sea's reflection bars answer it
//   Skyline   — a city of stepped towers under a moon; each tower rises with
//               its band and its windows light with the treble
//   Fan       — rays fanning from a half sun on the horizon; each ray reaches
//               as far as its band
// Beats turn a thin orbit ring. Nothing flashes: the shapes themselves move.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const NB = 16;

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uTurn, uDark;
uniform int uForm;
uniform float uB[${NB}];
uniform vec3 uBg, uField, uA, uBc, uInk;
const float PI = 3.14159265;
float band(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(NB - 1).toFixed(1)};
  int i = int(min(fx, ${(NB - 2).toFixed(1)}));
  float t = fx - float(i);
  return mix(uB[i], uB[i + 1], t * t * (3.0 - 2.0 * t));
}
// coverage of a signed distance (negative inside), one pixel of soft edge
float fill(float d) { float w = fwidth(d) * 0.75 + 1e-5; return 1.0 - smoothstep(-w, w, d); }
float circle(vec2 p, vec2 c, float r) { return length(p - c) - r; }
float box(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
vec3 put(vec3 col, vec3 c, float a) { return mix(col, c, clamp(a, 0.0, 1.0)); }
// a ringed planet: the far half of the ring behind the ball, the near half in front
vec3 planet(vec3 col, vec2 p, vec2 c, float r, float tilt, vec3 body, vec3 ring, vec3 shade) {
  vec2 q = p - c;
  float ct = cos(tilt), st = sin(tilt);
  vec2 rq = mat2(ct, -st, st, ct) * q;
  float ell = abs(length(rq * vec2(1.0, 3.6)) - r * 1.75) - r * 0.07;
  col = put(col, ring, fill(ell) * step(0.0, rq.y));
  float ball = fill(length(q) - r);
  col = put(col, body, ball);
  // a flat crescent of shadow, printed as a second colour
  col = put(col, shade, ball * (1.0 - fill(length(q - vec2(-r * 0.32, r * 0.22)) - r * 0.95)));
  col = put(col, ring, fill(ell) * step(rq.y, 0.0));
  return col;
}

void main() {
  float A = uAspect;
  vec2 p = vec2(vUv.x * A, vUv.y);
  // the printed margin: the scene sits inside a paper border with a fine keyline
  float m = 0.045;
  float frameD = box(p, vec2(A * 0.5, 0.5), vec2(A * 0.5 - m, 0.5 - m));
  float inFrame = fill(frameD);
  vec3 paper = uDark > 0.5 ? mix(uBg * 0.85, uInk, 0.03) : mix(uBg, vec3(1.0), 0.25);
  // the sky in flat poster bands: the field above, a middle tone, the ground colour below
  vec3 col = uBg;
  col = put(col, mix(uBg, uField, 0.5), fill(0.6 - p.y));
  col = put(col, uField, fill(0.8 - p.y));
  // stars on dark posters: sparse printed dots
  if (uDark > 0.5) {
    vec2 sp = p * 70.0;
    float h = hash12(floor(sp));
    float st = step(0.94, h) * fill(length(fract(sp) - 0.5) - 0.05 - 0.05 * fract(h * 13.0));
    col = put(col, uInk, st * smoothstep(0.4, 0.65, p.y) * 0.75);
  }

  if (uForm == 0) {
    // SUNBURST: arcs from the lower left corner, under a ringed planet
    col = planet(col, p, vec2(A * 0.74, 0.72), 0.075, -0.35 + uTurn * 0.15, uBc, uInk, mix(uBc, uInk, 0.35));
    vec2 o = vec2(A * 0.1, 0.08);
    vec2 q = p - o;
    float r = length(q), ang = atan(q.y, q.x);
    col = put(col, uA, fill(r - 0.16));
    for (int i = 0; i < 12 + uZero_; i++) {
      float fi = float(i);
      float v = band((fi + 0.5) / 12.0);
      float R = 0.22 + fi * 0.058;
      float thick = 0.008 + 0.02 * v;
      float sweep = (0.12 + 0.88 * smoothstep(0.02, 0.85, v)) * PI * 0.5;
      float ringD = abs(r - R) - thick;
      float angD = (ang - sweep) * r;
      float d = max(ringD, max(angD, -q.y));
      vec3 c = mod(fi, 3.0) < 1.0 ? uInk : mod(fi, 3.0) < 2.0 ? uA : uBc;
      col = put(col, c, fill(d));
    }
  } else if (uForm == 1) {
    // BLINDS: a striped sun setting into a flat sea
    float hz = 0.3;
    vec2 c = vec2(A * 0.58, 0.5);
    float R = 0.27;
    float above = step(hz, p.y);
    vec3 sky = col;
    col = put(col, uInk, fill(circle(p, c + vec2(-0.026, -0.02), R)) * 0.85 * above);
    float inside = fill(circle(p, c, R)) * above;
    float y = (p.y - (c.y - R)) / (2.0 * R);
    float k = clamp(floor(y * 14.0), 0.0, 13.0);
    float v = band((k + 0.5) / 14.0);
    float f = fract(y * 14.0);
    float gap = 0.04 + 0.42 * v;
    float slitD = (abs(f - 0.5) - gap * 0.5) * (2.0 * R / 14.0);
    vec3 sun = mix(uA, uBc, smoothstep(0.0, 1.0, y));
    col = put(col, sun, inside * fill(-slitD));
    col = put(col, sky, inside * fill(slitD));
    // a far headland on the horizon
    float hd = hz + 0.05 * smoothstep(A * 0.04, A * 0.2, p.x) * smoothstep(A * 0.4, A * 0.22, p.x);
    col = put(col, uInk, fill(p.y - hd) * above);
    // the sea: flat, with the sun's reflection as bars that widen with their band
    if (p.y < hz) {
      col = mix(uField, uInk, 0.55);
      float d = (hz - p.y) / hz;                         // 0 at the horizon .. 1 at the bottom
      float row = floor(d * 11.0);
      float fr = fract(d * 11.0);
      float vv = band((row + 0.5) / 11.0);
      float half_ = R * (0.95 - 0.6 * d) * (0.35 + 0.75 * vv);
      float bar = fill(abs(p.x - c.x) - half_) * fill(abs(fr - 0.5) - (0.16 + 0.22 * vv));
      col = put(col, mix(uA, uBc, d), bar);
    }
    col = put(col, uInk, fill(abs(p.y - hz) - 0.0025));
    // the orbit ring, turned by the beats
    vec2 rp = p - c;
    float cr = cos(uTurn), sr = sin(uTurn);
    rp = mat2(cr, -sr, sr, cr) * rp;
    float ell = length(rp * vec2(1.0, 3.2)) - R * 1.32;
    float front = step(0.0, -rp.y);
    col = put(col, uInk, fill(abs(ell) - 0.0035) * max(front, 1.0 - inside) * above);
  } else if (uForm == 2) {
    // SKYLINE: towers rising with their bands, under a ringed moon
    col = planet(col, p, vec2(A * 0.8, 0.76 + 0.015 * sin(uTime * 0.05)), 0.07, 0.25 + uTurn * 0.12, uBc, uA, mix(uBc, uInk, 0.3));
    float base = 0.13;
    for (int i = 0; i < 12 + uZero_; i++) {
      float fi = float(i);
      float v = band((fi + 0.5) / 12.0);
      float x = A * 0.1 + fi * A * 0.067;
      float h = 0.06 + 0.22 * fract(sin(fi * 12.9) * 43.7) + 0.26 * v;
      float w = A * (0.022 + 0.008 * fract(fi * 0.37));
      vec2 hc = vec2(w, h * 0.5);
      vec2 cc = vec2(x, base + hc.y);
      col = put(col, uInk, fill(box(p, cc + vec2(0.012, -0.012), hc)) * 0.85);
      vec3 c = mod(fi, 2.0) < 1.0 ? uA : uBc;
      float tw = fill(box(p, cc, hc));
      // a stepped crown on every third tower
      tw = max(tw, fill(box(p, cc + vec2(0.0, hc.y + 0.012), vec2(w * 0.55, 0.012))) * step(mod(fi, 3.0), 0.5));
      col = put(col, c, tw);
      // windows: a grid that lights with the treble, more of it as the band plays
      vec2 wq = (p - (cc - hc)) / vec2(w * 2.0, h);
      vec2 wg = vec2(wq.x * 3.0, wq.y * h * 38.0);
      float lit = step(hash12(floor(wg) + fi * 7.0), 0.15 + 0.7 * band(0.6 + 0.4 * fract(fi * 0.61)));
      float win = fill(box(fract(wg), vec2(0.5), vec2(0.22, 0.2))) * lit * step(0.02, wq.y) * step(wq.y, 0.97);
      col = put(col, mod(fi, 2.0) < 1.0 ? uBc : uA, fill(box(p, cc, hc)) * win * step(abs(wq.x - 0.5), 0.45));
    }
    col = put(col, uInk, fill(p.y - base));
    col = put(col, mix(uInk, uField, 0.3), fill(abs(p.y - base * 0.55) - 0.002) * 0.7);
  } else {
    // FAN: rays from a half sun on the horizon, over a flat sea
    vec2 o = vec2(A * 0.5, 0.22);
    vec2 q = p - o;
    float r = length(q), ang = atan(q.y, q.x);
    float n = 22.0;
    float k0 = floor(ang / PI * n);
    // each ray is a tapered wedge; evaluate this one and its neighbours so no edge is cut off
    float aaR = fwidth(r) * 1.2 + 1e-5;
    for (int j = -1; j <= 1; j++) {
      float k = clamp(k0 + float(j), 0.0, n - 1.0);
      float v = band(abs((k + 0.5) / n - 0.5) * 2.0);
      float a0 = (k + 0.5) / n * PI;
      float halfA = 0.033 * (0.4 + 0.6 * v);
      float wedge = (abs(ang - a0) - halfA) * r;
      float reach = 0.26 + 0.5 * v;
      float d = max(wedge, max(r - reach, 0.2 - r));
      vec3 c = mod(k, 2.0) < 1.0 ? uA : uBc;
      col = put(col, c, (1.0 - smoothstep(-aaR, aaR, d)) * step(0.0, q.y));
    }
    float sun = max(r - 0.19, -q.y);
    col = put(col, uInk, fill(sun));
    float rings = abs(fract(r / 0.038 + uTime * 0.05) - 0.5) - 0.18;
    col = put(col, uA, fill(sun) * fill(rings * 0.038) * 0.9);
    if (q.y < 0.0) {
      col = mix(uField, uInk, 0.5);
      float d2 = -q.y / o.y;
      float ln = fill(abs(fract(d2 * 9.0 + 0.5) - 0.5) - 0.06 - 0.1 * band(d2));
      col = put(col, uA, ln * fill(abs(q.x) - 0.19 * (1.0 - 0.5 * d2) - 0.08 * band(d2)) * 0.9);
    }
    col = put(col, uInk, fill(abs(q.y) - 0.003));
  }
  // print texture: paper tooth and slight ink mottle
  col *= 0.965 + 0.05 * fbm(p * 7.0, 3);
  col = mix(paper * (0.97 + 0.04 * fbm(p * 9.0, 2)), col, inFrame);
  col = put(col, uInk, fill(abs(frameD) - 0.0016) * 0.75);
  fragColor = vec4(col, 1.0);
}
`;

const palettes: Palette[] = [
  // background, field, colour A, colour B, ink
  { id: 'cream', name: 'Cream', colors: ['#efe4cc', '#e2d0aa', '#d4482d', '#2c4a6b', '#1c1b1a'] },
  { id: 'midnight', name: 'Midnight', colors: ['#121722', '#1c2434', '#f2c46d', '#e8743b', '#efe4cc'], dark: true },
  { id: 'teal', name: 'Lagoon', colors: ['#e8e1cf', '#bfd3c9', '#1f6f6b', '#e0a43a', '#1b2a2a'] },
  { id: 'rose', name: 'Rosewood', colors: ['#2a1a1f', '#3a2228', '#f0a3a0', '#f2e3c6', '#120c0e'], dark: true },
  { id: 'swiss', name: 'Swiss', colors: ['#f2f0ea', '#e4e1d8', '#e02a1f', '#141414', '#141414'] },
];

class Voyage implements ArtworkInstance {
  private p: Program;
  private pal = palettes[0];
  private b = new Float32Array(NB);
  private turn = 0;
  private turnTo = 0;
  private kickPrev = 0;
  constructor(private ctx: ArtContext) { this.p = ctx.program('deco', FRAG); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    // calm bands: posters move with the phrase, not every transient
    for (let i = 0; i < NB; i++) {
      const k0 = Math.floor((i / NB) * SPEC_N), k1 = Math.max(k0 + 1, Math.floor(((i + 1) / NB) * SPEC_N));
      let v = 0;
      for (let k = k0; k < k1; k++) v += a.spectrum[k];
      v = Math.min(1, (v / (k1 - k0)) * lively * 1.15);
      this.b[i] = env(this.b[i], v, f.realDt, 0.09, 0.55);
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) this.turnTo += 0.35;
    this.turn += (this.turnTo - this.turn) * (1 - Math.exp(-f.realDt * 2));
    const c = this.pal.colors.map(lin);
    this.p.use().f('uDark', this.pal.dark ? 1 : 0).f('uAspect', f.aspect).f('uTime', f.time).f('uTurn', this.turn * 0.3 + 0.25)
      .i('uForm', Math.round(f.params.form ?? 0)).fv('uB', this.b)
      .v3('uBg', c[0]).v3('uField', c[1]).v3('uA', c[2]).v3('uBc', c[3]).v3('uInk', c[4]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const deco: ArtworkDef = {
  id: 'deco',
  name: 'Voyage',
  collection: 'Poster',
  blurb: 'Travel posters for places that don\'t exist yet, where every shape is a band: sunburst arcs under a ringed planet, a striped sun setting into the sea, a skyline, a fan of rays.',
  palettes,
  roles: ['Paper', 'Field', 'Color A', 'Color B', 'Ink'],
  tint: 2,
  controls: [
    { id: 'form', label: 'Composition', hint: 'Which poster', min: 0, max: 3, step: 1, default: 1, format: (v) => ['Sunburst', 'Blinds', 'Skyline', 'Fan'][Math.round(v)] ?? '' },
  ],
  finish: { grain: 0.075, bloom: 0, vignette: 0.12, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Voyage(ctx),
  variants: [
    { name: 'Striped sun', params: { form: 1 }, palette: 'cream' },
    { name: 'Sunburst', params: { form: 0 }, palette: 'midnight' },
    { name: 'Skyline', params: { form: 2 }, palette: 'teal' },
    { name: 'Fan', params: { form: 3 }, palette: 'rose' },
    { name: 'Swiss sun', params: { form: 1 }, palette: 'swiss' },
    { name: 'Swiss fan', params: { form: 3 }, palette: 'swiss' },
  ],
};
