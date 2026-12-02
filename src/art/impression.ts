// Impression — a living oil painting in four distinct Monet-inspired worlds:
// 0: Giverny (lily pond & weeping willows), 1: Sunset Sea (Soleil Levant harbor),
// 2: River Poplars (tall swaying vertical trunks & reflections), and
// 3: Twilight Haystacks (golden dusk hills & sculptural stacks).
// Broad underpainting and fine directional impasto strokes continuously repaint
// the canvas as the music moves the light, ripples, and breeze.

import { PRELUDE, Target, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { paperGlsl, blendAlpha, blendOff } from './lib/gfx';
import { Rng, noise1 } from '../lib/rng';
import { env } from '../audio/features';

const SCENE = `
uniform vec3 uC0, uC1, uC2, uC3, uC4, uC5;
uniform float uTime, uWarm, uAspect, uGlint, uSunX, uBright;
uniform int uScene;
uniform vec2 uWorld;
uniform vec4 uRip[4];
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
  float b = fract(sin(dot(i + vec2(1, 0), vec2(127.1, 311.7))) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0, 1), vec2(127.1, 311.7))) * 43758.5453);
  float d = fract(sin(dot(i + vec2(1, 1), vec2(127.1, 311.7))) * 43758.5453);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float f3(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 3.1) * 0.3 + n2(p * 4.3 - 1.7) * 0.15; }

float padField(vec2 p) {
  float persp = 1.0 + (1.0 - p.y) * 1.4;
  vec2 q = vec2(p.x * 3.2 * persp, p.y * 13.0 * persp) + vec2(uTime * 0.01, 0.0) + uWorld * vec2(4.0, 9.0);
  return f3(q);
}

vec3 scene(vec2 p) {
  float t = uTime;
  vec3 col;

  if (uScene == 1) {
    // 1: SUNSET SEA (Impression, Soleil Levant) — misty harbor sky, glowing sun, shimmering impasto water
    float hz = 0.52;
    vec2 sc = vec2(uSunX, hz + 0.15 + 0.02 * sin(t * 0.08));
    if (p.y >= hz) {
      float ty = clamp((p.y - hz) / (1.0 - hz), 0.0, 1.0);
      col = mix(uC1, uC0, smoothstep(0.0, 0.9, ty));
      float mist = f3(vec2(p.x * 1.8 - t * 0.02, p.y * 5.0) + uWorld * 1.5);
      col = mix(col, mix(uC1, uC5, 0.45), smoothstep(0.35, 0.8, mist) * (1.0 - ty) * 0.65);
      // Distant harbor mist silhouettes along the horizon
      float harb = hz + 0.03 + 0.06 * f3(vec2(p.x * 3.5 + uWorld.x * 2.0, 2.0));
      col = mix(col, mix(uC0, uC2, 0.55), smoothstep(harb + 0.01, harb - 0.01, p.y) * 0.55);
      // Incandescent setting sun
      float sd = length(p - sc);
      col += uC5 * exp(-sd * 5.5) * (0.35 + 0.25 * uBright);
      col = mix(col, mix(uC4, vec3(1.0, 0.96, 0.82), 0.35), smoothstep(0.072, 0.056, sd));
    } else {
      // Shimmering sea waves reflecting sky and broken orange-gold sun path
      float depth = (hz - p.y) / hz;
      col = mix(mix(uC1, uC0, 0.45), uC0 * 0.82, smoothstep(0.0, 0.85, depth));
      float wave = f3(vec2(p.x * 5.0 + t * 0.06, depth * 18.0 - t * 0.12) + uWorld * 2.0);
      col = mix(col, uC2, smoothstep(0.55, 0.82, wave) * 0.5);
      float colDx = (p.x - sc.x) / (0.06 + 0.14 * depth);
      float sunPath = exp(-(colDx * colDx));
      float dash = smoothstep(0.35, 0.78, n2(vec2(p.x * 16.0, p.y * 55.0 + t * 1.8)));
      col = mix(col, mix(uC4, uC5, 0.45 + 0.3 * dash), clamp(sunPath * (0.35 + 0.75 * dash) * (0.65 + 0.55 * uBright + 0.5 * uGlint), 0.0, 0.95));
      for (int i = 0; i < 4; i++) {
        vec4 r = uRip[i];
        if (r.w <= 0.0) continue;
        vec2 d = (p - r.xy) * vec2(1.0, 3.0);
        col = mix(col, uC5 * 1.15, clamp(exp(-abs(length(d) - r.z * 0.18) * 42.0) * r.w, 0.0, 0.8));
      }
    }
  } else if (uScene == 2) {
    // 2: RIVER POPLARS — rhythmic tall vertical trunks & golden-green canopies mirrored in a calm river
    float hz = 0.36;
    float py = p.y >= hz ? p.y : hz + (hz - p.y) * 1.15;
    float isWater = step(p.y, hz);
    float ty = clamp((py - hz) / (1.0 - hz), 0.0, 1.0);
    col = mix(uC1, mix(uC0, uC1, 0.45), ty);
    float clouds = f3(vec2(p.x * 1.6 - t * 0.015, py * 4.5) + uWorld * 1.8);
    col = mix(col, uC5, smoothstep(0.52, 0.82, clouds) * 0.5);
    // Row of slender vertical poplar trees swaying softly
    float sway = sin(t * 0.25 + p.x * 2.0) * 0.015 * max(0.0, py - hz);
    float tx = (p.x + uWorld.x * 0.6 + sway) * 5.2;
    float tc = floor(tx), tf = fract(tx) - 0.5;
    float seed = h1(tc * 13.7);
    float off = (seed - 0.5) * 0.28;
    float trunk = smoothstep(0.048, 0.02, abs(tf - off)) * smoothstep(0.92, 0.85, py);
    float leafW = (0.24 + 0.14 * seed) * smoothstep(hz + 0.04, hz + 0.22, py) * (0.75 + 0.35 * sin(py * 18.0 + seed * 10.0));
    float foliage = smoothstep(leafW, leafW * 0.45, abs(tf - off)) * smoothstep(0.96, 0.82, py) * smoothstep(0.28, 0.72, f3(vec2(tx * 2.2, py * 14.0)));
    vec3 treeCol = mix(uC2, mix(uC3, uC5, 0.45 * uWarm), smoothstep(0.4, 0.85, n2(vec2(tx * 3.0, py * 10.0))));
    col = mix(col, uC2 * 0.75, trunk * 0.9);
    col = mix(col, treeCol, foliage * 0.92);
    // Bank edge & river shimmer
    float bank = smoothstep(0.025, 0.0, abs(p.y - hz));
    col = mix(col, uC3 * 0.75, bank * 0.75);
    if (isWater > 0.5) {
      float rip = sin(p.y * 85.0 + t * 1.4 + p.x * 6.0) * 0.5 + 0.5;
      col = mix(col * 0.82, uC0, 0.22 + 0.14 * rip);
      col += uC5 * smoothstep(0.75, 0.95, n2(vec2(p.x * 30.0, p.y * 120.0 + t * 2.0))) * (0.18 + 0.45 * uGlint);
    }
  } else if (uScene == 3) {
    // 3: TWILIGHT HAYSTACKS — golden dusk sky, rolling autumn field, two sculptural haystacks catching sunset light
    float hz = 0.42;
    if (p.y >= hz) {
      float ty = clamp((p.y - hz) / (1.0 - hz), 0.0, 1.0);
      col = mix(uC5, uC0, smoothstep(0.0, 0.85, ty));
      float cl = f3(vec2(p.x * 1.8 + t * 0.018, p.y * 6.0) + uWorld * 1.5);
      col = mix(col, uC4, smoothstep(0.45, 0.82, cl) * 0.65);
      float hill = hz + 0.06 + 0.055 * f3(vec2(p.x * 2.2 + uWorld.x, 4.0));
      col = mix(col, mix(uC0, uC2, 0.6), smoothstep(hill + 0.01, hill - 0.01, p.y));
    } else {
      float depth = (hz - p.y) / hz;
      col = mix(uC3, uC2 * 0.85, smoothstep(0.0, 0.9, depth));
      float rows = f3(vec2(p.x * 6.0 + uWorld.x * 2.0, depth * 22.0));
      col = mix(col, uC4, smoothstep(0.55, 0.85, rows) * 0.45 * (1.0 - depth * 0.5));
    }
    // Two iconic sculptural Monet haystacks (conical roof over rounded body) with warm sunset rim
    for (int i = 0; i < 2; i++) {
      vec2 hc = i == 0 ? vec2(uAspect * 0.38, 0.28) : vec2(uAspect * 0.68, 0.35);
      float sc = i == 0 ? 1.0 : 0.72;
      vec2 q = (p - hc) / sc;
      float body = smoothstep(0.18, 0.16, abs(q.x)) * smoothstep(-0.02, 0.0, q.y) * smoothstep(0.16, 0.14, q.y);
      float coneW = max(0.0, 0.21 * (1.0 - (q.y - 0.13) / 0.18));
      float roof = smoothstep(coneW + 0.015, coneW - 0.01, abs(q.x)) * smoothstep(0.12, 0.14, q.y) * smoothstep(0.32, 0.30, q.y);
      float stack = clamp(body + roof, 0.0, 1.0);
      float sunSide = smoothstep(-0.14, 0.12, q.x);
      vec3 sCol = mix(uC2 * 0.78, mix(uC3, uC5, 0.62 + 0.2 * uBright), sunSide);
      col = mix(col, sCol, stack);
    }
    col += uC5 * smoothstep(0.84, 0.98, n2(p * 34.0 + t * 1.4)) * (0.15 + 0.55 * uGlint);
  } else {
    // 0: GIVERNY (LILY POND) — deep water, willow reflections, lily pads, blossoms & shimmering sun column
    col = mix(uC0, mix(uC0, uC1, 0.5), smoothstep(0.0, 1.0, p.y));
    float sky = f3(vec2(p.x * 1.6 + t * 0.012, p.y * 7.0) + uWorld * 1.7);
    col = mix(col, uC1, smoothstep(0.5, 0.78, sky) * (0.35 + 0.5 * p.y));
    float wil = f3(vec2(p.x * 4.0, p.y * 0.8 + t * 0.005) + uWorld * 2.3);
    col = mix(col, uC2, smoothstep(0.52, 0.72, wil) * smoothstep(0.15, 0.95, p.y) * 0.85);
    for (int i = 0; i < 4; i++) {
      vec4 r = uRip[i];
      if (r.w <= 0.0) continue;
      vec2 d = (p - r.xy) * vec2(1.0, 2.6);
      float ring = exp(-abs(length(d) - r.z * 0.16) * 45.0) * r.w;
      col = mix(col, mix(uC1, uC5, 0.35) * 1.15, clamp(ring, 0.0, 0.85));
    }
    float colDx = (p.x - uSunX) / (0.12 + 0.18 * (1.0 - p.y));
    float colm = exp(-(colDx * colDx));
    float spark = smoothstep(0.72, 0.95, n2(vec2(p.x * 38.0, p.y * 140.0) + uTime * 3.0));
    col = mix(col, mix(uC5, vec3(1.0), 0.35), clamp(colm * (0.25 * uBright + spark * (0.35 + 1.2 * uGlint)), 0.0, 0.9));
    float pad = padField(p);
    float onPad = smoothstep(0.645, 0.665, pad);
    float lit = smoothstep(0.66, 0.78, pad) * (0.5 + 0.5 * n2(p * 30.0));
    vec3 padCol = mix(mix(uC2, uC3, 0.55), mix(uC3, uC5, 0.25), lit);
    col = mix(col, padCol, onPad);
    vec2 fg = vec2(p.x * 14.0, p.y * 38.0);
    vec2 fc = floor(fg), ff = fract(fg) - 0.5;
    float has = step(0.86, h1(dot(fc + floor(uWorld * 9.0), vec2(1.0, 57.0)))) * smoothstep(0.7, 0.73, padField((fc + 0.5) / vec2(14.0, 38.0)));
    float fl = has * smoothstep(0.32, 0.18, length(ff * vec2(1.0, 0.75)));
    col = mix(col, mix(uC4, vec3(1.0), 0.25 * smoothstep(0.2, 0.0, length(ff - vec2(-0.05, 0.08)))), fl);
  }

  col *= mix(vec3(0.93, 0.98, 1.07), vec3(1.07, 1.0, 0.88), uWarm);
  col = mix(col, uC5, 0.06 * uWarm);
  return col;
}

float flowAngle(vec2 p) {
  if (uScene == 1) {
    // Sunset Sea: sweeping sky brushstrokes above, horizontal shimmer strokes on water below
    return p.y > 0.52 ? (n2(p * 2.5 + uTime * 0.02) - 0.5) * 1.1 : (n2(p * 6.0) - 0.5) * 0.35;
  }
  if (uScene == 2) {
    // River Poplars: tall vertical strokes on trees & vertical reflections in the river
    return p.y > 0.36 ? 1.5708 + (n2(p * 6.0) - 0.5) * 0.45 : (n2(p * 8.0) - 0.5) * 0.4;
  }
  if (uScene == 3) {
    // Twilight Haystacks: sweeping sky, angled sculptural strokes on the stacks
    return (n2(p * 4.0 + uTime * 0.02) - 0.5) * 1.2;
  }
  float wil = f3(vec2(p.x * 4.0, p.y * 0.8 + uTime * 0.005) + uWorld * 2.3);
  float pad = padField(p);
  float a = (n2(p * 3.0 + uTime * 0.02) - 0.5) * 0.7;
  a = mix(a, 1.5708 + (n2(p * 9.0) - 0.5) * 0.4, smoothstep(0.55, 0.7, wil) * smoothstep(0.2, 0.9, p.y));
  a = mix(a, (n2(p * 15.0) - 0.5) * 1.6, smoothstep(0.6, 0.68, pad));
  return a;
}
`;

const VERT = `#version 300 es
precision highp float;
uniform float uSeed, uSize, uAlpha;
uniform vec4 uFocus;
${SCENE}
out vec2 vLocal;
out vec3 vCol;
out float vSeed;
flat out float vFam;
float hh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  int k = gl_VertexID % 6;
  vec2 c = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : -1.0, k == 2 || k == 4 || k == 5 ? 1.0 : -1.0);
  float id = float(gl_InstanceID);
  vec2 p = vec2(hh(vec2(id, uSeed)) * (uAspect + 0.1) - 0.05, hh(vec2(uSeed, id * 1.37)) * 1.1 - 0.05);
  if (uFocus.w > 0.5) {
    float ra = sqrt(hh(vec2(id * 0.73, uSeed + 2.0))) * uFocus.z;
    float an = hh(vec2(uSeed + 4.0, id * 0.91)) * 6.2832;
    p = uFocus.xy + vec2(cos(an), sin(an) * 0.8) * ra;
  }
  float s = uSize * mix(0.6, 1.4, hh(vec2(id * 0.7, uSeed * 1.3)));
  float ang = flowAngle(p) + (hh(vec2(id, 3.1 + uSeed)) - 0.5) * 0.35;
  float fam = floor(hh(vec2(id * 1.7, uSeed + 11.0)) * 4.0);
  float r1 = hh(vec2(uSeed * 0.3, id));
  float len = s * (fam == 0.0 ? mix(1.1, 1.9, r1) : fam == 1.0 ? mix(2.2, 3.6, r1) : fam == 2.0 ? mix(3.8, 6.5, r1) : mix(2.6, 4.6, r1));
  s *= fam == 0.0 ? 1.15 : fam == 2.0 ? 0.62 : fam == 3.0 ? 0.9 : 1.0;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 nrm = vec2(-dir.y, dir.x);
  float bend = (hh(vec2(id, 7.7 + uSeed)) - 0.5) * (fam == 1.0 ? 2.4 : fam == 2.0 ? 1.8 : 0.9);
  vec2 pos = p + dir * c.x * len * 0.5 + nrm * (c.y * s * 0.5 + (c.x * c.x - 0.4) * bend * s * 0.5);
  vLocal = c;
  vec3 col = scene(p);
  float jv = (hh(vec2(id, uSeed + 9.0)) - 0.5) * 0.22;
  vec3 jh = (vec3(hh(vec2(id, 1.0 + uSeed)), hh(vec2(id, 2.0 + uSeed)), hh(vec2(id, 4.0 + uSeed))) - 0.5) * 0.06;
  vCol = max(col * (1.0 + jv) + jh * col, 0.0);
  vSeed = hh(vec2(id, uSeed * 2.0)) * 50.0;
  vFam = fam;
  gl_Position = vec4(pos.x / uAspect * 2.0 - 1.0, pos.y * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = PRELUDE.replace('in vec2 vUv;', 'in vec2 vLocal;\nin vec3 vCol;\nin float vSeed;\nflat in float vFam;') + `
uniform float uAlpha;
void main() {
  vec2 l = vLocal;
  float fam = vFam;
  float taper = fam == 0.0 ? 1.0 - 0.25 * l.x * l.x
              : fam == 1.0 ? 1.0 - 0.78 * smoothstep(-0.4, 1.0, l.x)
              : fam == 2.0 ? 0.3 + 0.7 * (1.0 - l.x * l.x)
              : 1.0 - 0.35 * smoothstep(-0.2, 1.0, l.x);
  float rnd = fam == 0.0 ? 0.35 : 0.55;
  float ex = max(abs(l.x) - rnd, 0.0) / (1.0 - rnd);
  float d = length(vec2(ex, l.y / max(taper, 0.05)));
  float ragA = fam == 3.0 ? 0.22 : fam == 0.0 ? 0.16 : 0.1;
  float rag = ragA * (vnoise(vec2(l.x * 5.0, l.y * 3.0) + vSeed) - 0.3) + 0.05 * vnoise(vec2(l.x * 17.0, l.y * 9.0) - vSeed);
  float end = smoothstep(1.0, 0.8, d + rag);
  float br = vnoise(vec2(l.y * 9.0 + vSeed, l.x * 0.6)) * 0.7 + vnoise(vec2(l.y * 23.0 - vSeed, l.x)) * 0.3;
  float dry = fam == 3.0 ? smoothstep(-0.6, 1.0, l.x) * 0.75 : fam == 2.0 ? smoothstep(0.2, 1.0, l.x) * 0.4 : 0.0;
  float a = end * (0.62 + 0.38 * smoothstep(0.25, 0.65, br)) * smoothstep(dry - 0.05, dry + 0.12, br + 0.25);
  float ridge = vnoise(vec2(l.y * 9.0 + vSeed + 0.15, l.x * 0.6)) - vnoise(vec2(l.y * 9.0 + vSeed - 0.15, l.x * 0.6));
  vec3 col = vCol * (1.0 + ridge * 0.18 + (1.0 - abs(l.y)) * 0.04);
  fragColor = vec4(col, a * uAlpha);
}`;

const SHOW = PRELUDE + paperGlsl(2) + `
uniform sampler2D uAcc;
uniform float uPx;
void main() {
  vec3 c = texture(uAcc, vUv).rgb;
  vec2 q = gl_FragCoord.xy / uPx;
  vec3 canvas = paperTex(q, 2.0);
  c *= 0.965 + 0.06 * canvas.r;
  fragColor = vec4(c, 1.0);
}`;

const palettes: Palette[] = [
  // deep water/sky, sky light, foliage/shadow, midtone, blossom/sun, warm light
  { id: 'giverny', name: 'Giverny', colors: ['#2c3c69', '#a8c0d6', '#24402f', '#5d7a43', '#e8a7b4', '#e6c389'], dark: true },
  { id: 'thames', name: 'Soleil Levant', colors: ['#35445c', '#a9b5be', '#283645', '#5d6b7a', '#f26a3d', '#f5b878'], dark: true },
  { id: 'poplars', name: 'Poplars', colors: ['#4b6e86', '#cfdbe0', '#354f30', '#7d9a55', '#f2e2b5', '#e7d29a'], dark: true },
  { id: 'haystack', name: 'Haystacks', colors: ['#4a3e5e', '#e8c58f', '#6b4832', '#b38642', '#f0d49a', '#f09e58'], dark: true },
];

class Impression implements ArtworkInstance {
  private acc!: Target;
  private pStroke: Program;
  private pShow: Program;
  private vao: WebGLVertexArrayObject;
  private w = 0; private h = 0; private px = 1;
  private pal = palettes[0];
  private rng = new Rng();
  private warm = 0.5;
  private rip: number[] = new Array(16).fill(0);
  private ripI = 0;
  private primed = 0;
  private lastScene = -1;
  private time = Math.random() * 100;
  private world = [Math.random() * 10, Math.random() * 10];
  private wAng = Math.random() * 6.28;
  private glint = 0; private bright = 0; private sunX = 0.5;
  private fx = 0.5; private fy = 0.4; private fAng = 0;
  private kickPrev = 0;
  constructor(private ctx: ArtContext) {
    this.pStroke = ctx.program('impression.stroke', FRAG, VERT);
    this.pShow = ctx.program('impression.show', SHOW);
    this.vao = ctx.gl.createVertexArray()!;
  }
  resize(w: number, h: number, pxPerCss: number) {
    if (w === this.w && h === this.h) return;
    const gl = this.ctx.gl;
    const old = this.acc;
    this.acc = new Target(gl, w, h, this.ctx.caps.floatRT);
    this.acc.clear(0.2, 0.22, 0.3, 1);
    if (old) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.acc.fbo);
      gl.blitFramebuffer(0, 0, old.w, old.h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      old.dispose();
    } else this.primed = 0;
    this.w = w; this.h = h; this.px = pxPerCss;
  }
  setPalette(p: Palette) { this.pal = p; }
  private strokes(f: Frame, sceneId: number, count: number, size: number, alpha: number, focus?: [number, number, number]) {
    if (count <= 0) return;
    const gl = this.ctx.gl;
    const c = this.pal.colors.map(lin);
    const p = this.pStroke.use();
    p.f('uSeed', this.rng.next() * 1000).f('uSize', size).f('uAlpha', alpha).f('uAspect', f.aspect)
      .i('uScene', sceneId)
      .f('uTime', this.time).f('uWarm', this.warm).f('uWorld', this.world[0], this.world[1])
      .v3('uC0', c[0]).v3('uC1', c[1]).v3('uC2', c[2]).v3('uC3', c[3]).v3('uC4', c[4]).v3('uC5', c[5] ?? c[1])
      .v4('uRip', new Float32Array(this.rip))
      .f('uFocus', focus ? focus[0] : 0, focus ? focus[1] : 0, focus ? focus[2] : 0, focus ? 1 : 0)
      .f('uGlint', this.glint).f('uSunX', this.sunX).f('uBright', this.bright);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.round(count));
    gl.bindVertexArray(null);
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const sceneId = Math.round(f.params.scene ?? 0);
    // Switching Monet scenes smoothly triggers a fresh expressive underpainting sweep
    if (this.lastScene !== -1 && this.lastScene !== sceneId) this.primed = 0;
    this.lastScene = sceneId;

    // the painter works only while there is music (or in Ambient): paused, the canvas holds still
    const awake = 1 - (f.rest ?? 0);
    this.time += f.dt * (0.12 + 1.4 * a.energySlow) * awake;
    const wander = (f.params.wander ?? 0.5);
    this.wAng += f.dt * 0.03 * (noise1(this.time * 0.02, 41) - 0.5);
    const ws = f.dt * 0.006 * wander * (0.12 + 1.4 * a.energySlow) * awake;
    this.world[0] += Math.cos(this.wAng) * ws; this.world[1] += Math.sin(this.wAng) * ws;
    this.warm = env(this.warm, a.centroid, f.realDt, 1.2, 2.5);
    this.glint = Math.max(this.glint * Math.exp(-f.realDt / 0.22), a.snap * lively);
    this.bright = env(this.bright, a.energyFast * lively, f.realDt, 0.1, 0.6);
    this.sunX = f.aspect * (0.58 + 0.1 * Math.sin(this.time * 0.015));

    for (let i = 0; i < 4; i++) {
      const o = i * 4;
      if (this.rip[o + 3] > 0) { this.rip[o + 2] += f.dt; this.rip[o + 3] *= Math.pow(0.5, f.dt / 1.0); if (this.rip[o + 3] < 0.02) this.rip[o + 3] = 0; }
    }
    const kickHit = a.kick > 0.38 && a.kick > this.kickPrev + 0.12;
    this.kickPrev = a.kick;
    if (kickHit || (a.onset && a.onsetStrength > 0.35 && a.centroid < 0.5)) {
      const o = (this.ripI++ % 4) * 4;
      this.rip[o] = this.rng.range(0.1, f.aspect - 0.1);
      this.rip[o + 1] = this.rng.range(0.08, 0.48);
      this.rip[o + 2] = 0;
      this.rip[o + 3] = 0.5 + 0.5 * Math.max(a.kick, a.onsetStrength) * lively;
    }

    const detail = 0.5 + f.shared.detail;
    const k = (f.params.strokes ?? 0.85);
    const area = f.aspect;
    const ss = f.params.stroke ?? 0.6;
    this.acc.bind();
    blendAlpha(gl);
    if (this.primed < 3) {
      this.strokes(f, sceneId, 1600 * area, 0.065 * ss, 0.95);
      this.strokes(f, sceneId, 3000 * area, 0.032 * ss, 0.9);
      this.strokes(f, sceneId, 4000 * area, 0.017 * ss, 0.9);
      this.primed++;
    }
    // quiet passages get a stroke here and there, loud ones a flurry
    const pace = (0.02 + 2.1 * Math.pow(Math.max(0, a.energyFast), 1.7) * lively) * k * f.motion * awake;
    this.fAng += f.dt * (noise1(this.time * 0.2, 4) - 0.5) * 3;
    const fs = 0.05 + 0.25 * a.energyFast;
    this.fx += Math.cos(this.fAng) * fs * f.dt; this.fy += Math.sin(this.fAng) * fs * f.dt * 0.7;
    if (this.fx < 0.15 || this.fx > f.aspect - 0.15 || this.fy < 0.1 || this.fy > 0.85) this.fAng += Math.PI * 0.6 * f.dt * 4;
    this.fx = Math.min(f.aspect - 0.1, Math.max(0.1, this.fx)); this.fy = Math.min(0.9, Math.max(0.08, this.fy));

    this.strokes(f, sceneId, 5 * area * pace, 0.06 * ss, 0.7);
    this.strokes(f, sceneId, 26 * area * pace * detail, 0.028 * ss, 0.85);
    this.strokes(f, sceneId, 125 * area * pace * detail, 0.016 * ss, 0.9);
    if (a.bigMoment) this.strokes(f, sceneId, 900 * area, 0.022 * ss, 0.85);
    blendOff(gl);
    this.pShow.use().tex('uAcc', this.acc.tex).f('uPx', this.px);
    blit(gl, out);
  }
  dispose() { this.acc?.dispose(); this.ctx.gl.deleteVertexArray(this.vao); }
}

export const impression: ArtworkDef = {
  id: 'impression',
  name: 'Impression',
  collection: 'Painterly',
  blurb: 'Living Monet-inspired oil paintings built stroke-by-stroke with the music: Giverny lily pond, sunset harbor, river poplars, or twilight haystacks.',
  palettes,
  roles: ['Deep water', 'Sky light', 'Foliage', 'Midtone', 'Blossom / Sun', 'Warm light'],
  tint: 4,
  controls: [
    { id: 'scene', label: 'Scene', hint: 'Painted landscape motif', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Giverny', 'Sunset Sea', 'Poplars', 'Haystacks'][Math.round(v)] ?? '' },
    { id: 'stroke', label: 'Stroke size', hint: 'Size of the impasto brush strokes', min: 0.3, max: 1.6, step: 0.01, default: 0.6 },
    { id: 'strokes', label: 'Brush pace', hint: 'How rapidly the painter reworks the canvas', min: 0.3, max: 2, step: 0.01, default: 0.85 },
    { id: 'wander', label: 'Wander', hint: 'How quickly the painted motif drifts', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.03, bloom: 0.04, vignette: 0.16, lift: [0.006, 0.006, 0.01], gain: [1, 0.99, 0.97], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Impression(ctx),
  variants: [
    { name: 'Giverny Pond', params: { scene: 0, stroke: 0.6, strokes: 0.85, wander: 0.5 }, palette: 'giverny' },
    { name: 'Sunset Sea', params: { scene: 1, stroke: 0.55, strokes: 0.95, wander: 0.4 }, palette: 'thames' },
    { name: 'River Poplars', params: { scene: 2, stroke: 0.62, strokes: 0.85, wander: 0.7 }, palette: 'poplars' },
    { name: 'Haystacks', params: { scene: 3, stroke: 0.78, strokes: 0.75, wander: 0.35 }, palette: 'haystack' },
  ],
};
