// Deco — a moving poster in the manner of the retro-futurist and art-deco
// prints: flat fields of colour, crisp shapes, heavy grain. Every element is
// a band of the music, so the composition itself is the spectrum:
//   Sunburst  — concentric arcs rising from a corner; each arc sweeps as far
//               as its band plays
//   Blinds    — a retro sun cut into horizontal bands; each slit opens with
//               its band, bass at the bottom and treble at the top
//   Steps     — a deco staircase climbing the poster; each step rises with
//               its band, under a slow moon
//   Fan       — rays fanning from a half sun on the horizon; each ray reaches
//               as far as its band
// Beats turn a thin orbit ring around the composition. Nothing flashes: the
// shapes themselves move.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const NB = 16;

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uTurn;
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

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float A = uAspect;
  vec3 col = uBg;
  // a diagonal field behind every composition, like the poster bands
  float diag = dot(p - vec2(A * 0.5, 0.5), normalize(vec2(1.0, -0.8)));
  col = put(col, uField, fill(diag - 0.18));

  if (uForm == 0) {
    // SUNBURST: arcs from the lower left corner
    vec2 o = vec2(A * 0.1, 0.06);
    vec2 q = p - o;
    float r = length(q), ang = atan(q.y, q.x);           // 0 .. PI/2 across the arc
    col = put(col, uA, fill(r - 0.16));                   // the sun in the corner
    for (int i = 0; i < 12 + uZero_; i++) {
      float fi = float(i);
      float v = band((fi + 0.5) / 12.0);
      float R = 0.22 + fi * 0.062;
      float thick = 0.009 + 0.022 * v;
      float sweep = (0.12 + 0.88 * smoothstep(0.02, 0.85, v)) * PI * 0.5;
      float ringD = abs(r - R) - thick;
      float angD = (ang - sweep) * r;                      // cut the arc where its band stops
      float d = max(ringD, max(angD, -q.y));
      vec3 c = mod(fi, 3.0) < 1.0 ? uInk : mod(fi, 3.0) < 2.0 ? uA : uBc;
      col = put(col, c, fill(d));
    }
  } else if (uForm == 1) {
    // BLINDS: a striped sun whose slits open with the bands
    vec2 c = vec2(A * 0.6, 0.53);
    float R = 0.31;
    // the sun's shadow, offset like a print registered slightly off; the slits open onto the paper
    vec3 paper = col;
    col = put(col, uInk, fill(circle(p, c + vec2(-0.03, -0.024), R)) * 0.85);
    float inside = fill(circle(p, c, R));
    float y = (p.y - (c.y - R)) / (2.0 * R);              // 0 bottom .. 1 top of the sun
    float k = clamp(floor(y * 14.0), 0.0, 13.0);
    float v = band((k + 0.5) / 14.0);
    float f = fract(y * 14.0);
    float gap = 0.04 + 0.42 * v;                          // louder band, wider slit
    float slitD = (abs(f - 0.5) - gap * 0.5) * (2.0 * R / 14.0);   // < 0 inside the slit
    vec3 sun = mix(uA, uBc, smoothstep(0.0, 1.0, y));
    col = put(col, sun, inside * fill(-slitD));
    col = put(col, paper, inside * fill(slitD));
    // an orbit ring around the sun, turned by the beats
    vec2 rp = p - c;
    float cr = cos(uTurn), sr = sin(uTurn);
    rp = mat2(cr, -sr, sr, cr) * rp;
    float ell = length(rp * vec2(1.0, 3.2)) - R * 1.32;
    float front = step(0.0, -rp.y);                       // the near half crosses in front
    float ring = fill(abs(ell) - 0.004);
    col = put(col, uInk, ring * max(front, 1.0 - inside));
  } else if (uForm == 2) {
    // STEPS: a staircase rising to the right, each step a band
    col = put(col, uBc, fill(circle(p, vec2(A * 0.78, 0.78 + 0.02 * sin(uTime * 0.05)), 0.09)));   // the moon
    float base = 0.14;
    for (int i = 0; i < 12 + uZero_; i++) {
      float fi = float(i);
      float v = band((fi + 0.5) / 12.0);
      float x = A * 0.1 + fi * A * 0.067;
      float h = 0.04 + fi * 0.035 + 0.22 * v;
      vec2 hc = vec2(A * 0.029, h * 0.5);
      col = put(col, uInk, fill(box(p, vec2(x + 0.012, base + hc.y - 0.012), hc)) * 0.85);   // shadow
      vec3 c = mod(fi, 2.0) < 1.0 ? uA : uBc;
      col = put(col, c, fill(box(p, vec2(x, base + hc.y), hc)));
    }
    col = put(col, uInk, fill(abs(p.y - base) - 0.003));
  } else {
    // FAN: rays from a half sun on the horizon
    vec2 o = vec2(A * 0.5, 0.16);
    vec2 q = p - o;
    float r = length(q), ang = atan(q.y, q.x);           // 0 (right) .. PI (left)
    float n = 22.0;
    float k = clamp(floor(ang / PI * n), 0.0, n - 1.0);
    float v = band(abs((k + 0.5) / n - 0.5) * 2.0);       // bass in the middle, treble at the sides
    float a0 = (k + 0.5) / n * PI;
    float wedge = abs(ang - a0) * r - 0.011 * r * 6.0 * (0.4 + 0.6 * v) * 0.5;
    float reach = 0.26 + 0.5 * v;
    float d = max(wedge, max(r - reach, 0.2 - r));
    vec3 c = mod(k, 2.0) < 1.0 ? uA : uBc;
    col = put(col, c, fill(d) * step(0.0, q.y));
    // the half sun with its rings
    float sun = max(r - 0.19, -q.y);
    col = put(col, uInk, fill(sun));
    float rings = abs(fract(r / 0.038 + uTime * 0.05) - 0.5) - 0.18;
    col = put(col, uA, fill(sun) * fill(rings * 0.038) * 0.9);
    col = put(col, uInk, fill(abs(q.y) - 0.003));
  }
  // print texture: paper tooth and slight ink mottle
  col *= 0.965 + 0.05 * fbm(p * 7.0, 3);
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // background, field, colour A, colour B, ink
  { id: 'cream', name: 'Cream', colors: ['#efe4cc', '#e2d0aa', '#d4482d', '#2c4a6b', '#1c1b1a'] },
  { id: 'midnight', name: 'Midnight', colors: ['#121722', '#1c2434', '#f2c46d', '#e8743b', '#efe4cc'], dark: true },
  { id: 'teal', name: 'Lagoon', colors: ['#e8e1cf', '#bfd3c9', '#1f6f6b', '#e0a43a', '#1b2a2a'] },
  { id: 'rose', name: 'Rosewood', colors: ['#2a1a1f', '#3a2228', '#f0a3a0', '#f2e3c6', '#120c0e'], dark: true },
  { id: 'swiss', name: 'Swiss', colors: ['#f2f0ea', '#e4e1d8', '#e02a1f', '#141414', '#141414'] },
];

class Deco implements ArtworkInstance {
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
    this.p.use().f('uAspect', f.aspect).f('uTime', f.time).f('uTurn', this.turn * 0.3 + 0.25)
      .i('uForm', Math.round(f.params.form ?? 0)).fv('uB', this.b)
      .v3('uBg', c[0]).v3('uField', c[1]).v3('uA', c[2]).v3('uBc', c[3]).v3('uInk', c[4]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const deco: ArtworkDef = {
  id: 'deco',
  name: 'Deco',
  collection: 'Poster',
  blurb: 'A moving deco poster where every shape is a band: sunburst arcs, a striped sun whose blinds open, a staircase, a fan of rays.',
  palettes,
  roles: ['Paper', 'Field', 'Color A', 'Color B', 'Ink'],
  tint: 2,
  controls: [
    { id: 'form', label: 'Composition', hint: 'Which poster', min: 0, max: 3, step: 1, default: 1, format: (v) => ['Sunburst', 'Blinds', 'Steps', 'Fan'][Math.round(v)] ?? '' },
  ],
  finish: { grain: 0.075, bloom: 0, vignette: 0.12, lift: [0.004, 0.004, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Deco(ctx),
  variants: [
    { name: 'Striped sun', params: { form: 1 }, palette: 'cream' },
    { name: 'Sunburst', params: { form: 0 }, palette: 'midnight' },
    { name: 'Staircase', params: { form: 2 }, palette: 'teal' },
    { name: 'Fan', params: { form: 3 }, palette: 'rose' },
    { name: 'Swiss sun', params: { form: 1 }, palette: 'swiss' },
    { name: 'Swiss fan', params: { form: 3 }, palette: 'swiss' },
  ],
};
