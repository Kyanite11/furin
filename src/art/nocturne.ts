// Nocturne — a night painting in thick, rhythmic dashes, in the manner of
// the post-impressionists. Every stroke follows the painting's own currents:
// the sky is painted along the contours of one stream function (long wind
// currents, a great vortex, and a ring around every star and the moon), so
// the brushwork swirls and rings the stars by itself, and its light and dark
// bands run with the strokes.
//
// The music: each star belongs to a band; its halo widens, brightens and is
// repainted while that band plays, so you can watch the music move across
// the sky star by star. A kick feeds the moon's halo; loudness turns the
// vortex and quickens the painter; brightness warms the night.
//
// Scenes (variants change the composition): Village with a cypress, River
// with lights trembling in the water, Wheatfield under a great moon.

import { PRELUDE, Target, blit, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { paperGlsl, blendAlpha, blendOff } from './lib/gfx';
import { Rng } from '../lib/rng';
import { env, SPEC_N } from '../audio/features';

const STARS = 9;

const SCENE = `
uniform vec3 uC0, uC1, uC2, uC3, uC4, uC5;
uniform float uTime, uAspect, uSwirl, uWarm;
uniform int uScene;
uniform vec4 uStar[${STARS}];   // x, y, halo radius, brightness
uniform vec4 uMoon;             // x, y, radius, halo
float h1(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), u.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), u.x), u.y);
}
float horizon(float x) {
  if (uScene == 1) return 0.43 + 0.012 * sin(x * 5.0);
  if (uScene == 2) return 0.4 + 0.035 * sin(x * 2.3 + 0.8) + 0.015 * sin(x * 7.1);
  return 0.34 + 0.07 * sin(x * 2.6 + 2.2) + 0.03 * sin(x * 6.3 + 1.0) + 0.05 * smoothstep(0.6, 1.4, (1.0 - x / uAspect) * 1.4);
}
// a cypress: a tall dark flame (−1 outside .. 1 deep inside)
float cypress(vec2 p, float cx, float top, float w) {
  float t = clamp(p.y / top, 0.0, 1.0);
  float half_ = w * pow(1.0 - t, 0.75) * (0.55 + 0.45 * smoothstep(0.0, 0.25, t));
  float off = 0.012 * sin(p.y * 17.0 + uTime * 0.15) + 0.006 * sin(p.y * 41.0);
  float d = half_ - abs(p.x - cx - off);
  return p.y > top ? -1.0 : d / max(w, 1e-3);
}
float cypressAll(vec2 p) {
  if (uScene == 0) return cypress(p, uAspect * 0.8, 0.9, 0.07);
  if (uScene == 2) return max(cypress(p, uAspect * 0.86, 0.78, 0.06), cypress(p, uAspect * 0.93, 0.62, 0.045));
  return -1.0;
}
// the sky's stream function: strokes run along its contours
float psi(vec2 p) {
  float s = p.y + 0.05 * sin(p.x * 2.2 + 0.6 + uTime * 0.05) + 0.03 * sin(p.x * 4.1 - uTime * 0.04 + p.y * 2.0);
  // a great vortex, turning with the music
  vec2 v = vec2(uAspect * (uScene == 2 ? 0.55 : 0.47), 0.72);
  s += 0.16 * uSwirl * log(length(p - v) + 0.02);
  vec2 v2 = vec2(uAspect * (uScene == 1 ? 0.22 : 0.3), 0.8);
  s -= 0.07 * uSwirl * log(length(p - v2) + 0.02);
  for (int i = 0; i < ${STARS} + uZero_; i++) s += (0.006 + 5.0 * uStar[i].z) * log(length(p - uStar[i].xy) + 0.004);
  s += (0.035 + 2.5 * uMoon.w) * log(length(p - uMoon.xy) + 0.01);
  return s;
}
vec2 psiGrad(vec2 p) {
  float e = 0.002;
  return vec2(psi(p + vec2(e, 0.0)) - psi(p - vec2(e, 0.0)), psi(p + vec2(0.0, e)) - psi(p - vec2(0.0, e))) / (2.0 * e);
}
float isWater(vec2 p) { return uScene == 1 && p.y < horizon(p.x) - 0.01 && p.y > 0.09 + 0.02 * sin(p.x * 3.0) ? 1.0 : 0.0; }

vec3 skyCol(vec2 p) {
  float ps = psi(p);
  // bands of lighter blue streaming along the currents
  float band = n2(vec2(ps * 22.0, p.x * 1.3 + ps * 3.0));
  float cur = smoothstep(0.45, 0.85, band);
  vec3 deep = mix(uC0, uC0 * vec3(0.9, 0.95, 1.15), 1.0 - uWarm);
  vec3 c = mix(deep, uC1, 0.12 + 0.55 * cur * smoothstep(0.3, 0.9, p.y));
  c = mix(c, mix(uC1, uC5, 0.5), 0.25 * smoothstep(0.75, 0.95, band) * (0.5 + uWarm));
  // stars: a hot core and concentric halo rings
  for (int i = 0; i < ${STARS} + uZero_; i++) {
    vec4 s = uStar[i];
    float d = length(p - s.xy);
    float R = s.z * 9.0 + 0.008;
    if (d < R) {
      float t = d / R;
      float ring = 0.5 + 0.5 * cos(t * 3.0 * 6.2832);
      vec3 halo = mix(mix(uC2, uC5, 0.35 * ring), uC1, t * 0.7);
      c = mix(c, halo, (1.0 - t) * (0.35 + 0.65 * s.w) * (0.55 + 0.45 * ring));
    }
    c = mix(c, mix(uC2, vec3(1.0, 0.97, 0.85), 0.45), smoothstep(0.012 + 0.006 * s.w, 0.004, d));
  }
  // the moon: a crescent in a ring of light
  float dm = length(p - uMoon.xy);
  float MR = uMoon.z * (2.2 + 2.5 * uMoon.w * 20.0);
  if (dm < MR) {
    float t = dm / MR;
    float ring = 0.5 + 0.5 * cos(t * 4.0 * 6.2832);
    c = mix(c, mix(uC2, uC4, 0.3 * ring), (1.0 - t) * 0.75 * (0.6 + 0.4 * ring));
  }
  float crescent = smoothstep(uMoon.z, uMoon.z * 0.9, dm) * smoothstep(uMoon.z * 0.78, uMoon.z * 0.95, length(p - uMoon.xy - vec2(uMoon.z * 0.42, uMoon.z * 0.2)));
  c = mix(c, mix(uC2, uC4, 0.25), crescent);
  return c;
}

vec3 scene(vec2 p) {
  float hz = horizon(p.x);
  float cy = cypressAll(p);
  if (cy > 0.0) return mix(uC3 * 0.55, mix(uC3, uC5, 0.35), smoothstep(0.0, 1.0, n2(p * vec2(40.0, 14.0))) * (0.4 + 0.6 * (1.0 - cy)));
  if (p.y >= hz) return skyCol(p);
  if (uScene == 1) {
    if (isWater(p) > 0.5) {
      // the river: sky reflected and broken by ripples; lights tremble in long vertical strokes
      vec2 m = vec2(p.x + 0.01 * sin(p.y * 60.0 + uTime * 0.6), 2.0 * hz - p.y);
      vec3 c = mix(uC0, skyCol(vec2(m.x, min(m.y, 0.98))), 0.55) * 0.8;
      for (int i = 0; i < 7 + uZero_; i++) {
        float lx = uAspect * (0.12 + 0.13 * float(i)) + 0.02 * sin(float(i) * 7.0);
        float w = 0.008 * (1.0 + 0.6 * sin(p.y * 40.0 + float(i) + uTime * 0.8));
        float a = smoothstep(w, 0.0, abs(p.x - lx)) * smoothstep(0.05, hz, p.y);
        c = mix(c, mix(uC4, uC2, 0.4), a * 0.85);
      }
      return c;
    }
    // the far bank and the near bank
    if (p.y > 0.3) {
      vec3 c = mix(uC3, uC0, 0.35);
      float lights = step(0.75, n2(vec2(p.x * 60.0, 3.0))) * smoothstep(hz - 0.03, hz - 0.012, p.y) * step(p.y, hz - 0.005);
      return mix(c, uC4, lights);
    }
    return mix(uC3, uC5 * 0.6, 0.3 * n2(p * 20.0));
  }
  // land: dark hills, a village at their foot, then the field
  float hill2 = hz - 0.06 - 0.03 * sin(p.x * 4.0 + 2.0);
  vec3 c = mix(uC3, uC0, 0.45 + 0.2 * n2(p * vec2(8.0, 30.0)));
  if (uScene == 0 && p.y < hill2 + 0.035 && p.y > hill2 - 0.07 && p.x > uAspect * 0.18 && p.x < uAspect * 0.68) {
    // houses: little blocks with roofs and lit windows
    vec2 q = vec2((p.x - uAspect * 0.18) / 0.045, (p.y - hill2 + 0.07) / 0.03);
    vec2 id = floor(q);
    vec2 f = fract(q);
    float hh = 0.35 + 0.6 * h1(id + 3.0);
    if (f.y < hh && h1(id) > 0.25) {
      c = mix(uC3, uC1 * 0.45, 0.35);
      vec2 wv = fract(vec2(f.x * 3.0, f.y / hh * 2.0));
      if (wv.x > 0.35 && wv.x < 0.7 && wv.y > 0.35 && wv.y < 0.7 && h1(id + floor(vec2(f.x * 3.0, f.y / hh * 2.0)) * 7.0) > 0.4) c = mix(uC4, uC2, 0.3);
    }
  }
  if (p.y < hill2 - 0.07 || uScene == 2) {
    // the field: rows of strokes in olive and ochre, catching moonlight
    float row = n2(vec2(p.x * 5.0 + p.y * 9.0, p.y * 40.0));
    c = mix(mix(uC3, uC5, 0.55), mix(uC4, uC2, 0.35) * 0.75, smoothstep(0.35, 0.9, row) * (uScene == 2 ? 0.8 : 0.45));
    c *= 0.65 + 0.4 * smoothstep(0.0, hz, p.y);
  }
  return c;
}

float flowAngle(vec2 p) {
  float hz = horizon(p.x);
  float cy = cypressAll(p);
  if (cy > -0.15) return 1.5708 + 0.5 * sin(p.y * 22.0 + p.x * 9.0);
  if (p.y >= hz - 0.005) {
    vec2 g = psiGrad(p);
    return atan(g.y, g.x) + 1.5708;   // along the contour
  }
  if (isWater(p) > 0.5) return abs(fract(p.x * 7.6) - 0.5) < 0.08 ? 1.5708 : 0.05 * sin(p.y * 30.0);
  // hills follow their slope; the field runs in curving rows
  float slope = (horizon(p.x + 0.01) - horizon(p.x - 0.01)) / 0.02;
  if (p.y > hz - 0.12) return atan(slope);
  return 0.35 * sin(p.x * 3.0 + p.y * 5.0) + 0.25 * (p.x / uAspect - 0.5);
}
`;

const VERT = `#version 300 es
precision highp float;
uniform highp int uZero_;
uniform float uSeed, uSize, uAlpha;
uniform vec4 uFocus;
${SCENE}
out vec2 vLocal;
out vec3 vCol;
out float vSeed;
float hh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  int k = gl_VertexID % 6;
  vec2 c = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : -1.0, k == 2 || k == 4 || k == 5 ? 1.0 : -1.0);
  float id = float(gl_InstanceID);
  vec2 p = vec2(hh(vec2(id, uSeed)) * (uAspect + 0.1) - 0.05, hh(vec2(uSeed, id * 1.37)) * 1.1 - 0.05);
  if (uFocus.w > 0.5) {
    // a burst around a point: rings outward like the halo it repaints
    float ra = sqrt(hh(vec2(id * 0.73, uSeed + 2.0))) * uFocus.z;
    float an = hh(vec2(uSeed + 4.0, id * 0.91)) * 6.2832;
    p = uFocus.xy + vec2(cos(an), sin(an)) * ra;
  }
  float s = uSize * mix(0.7, 1.3, hh(vec2(id * 0.7, uSeed * 1.3)));
  float ang = flowAngle(p) + (hh(vec2(id, 3.1 + uSeed)) - 0.5) * 0.16;
  // short, thick, parallel dashes
  float len = s * mix(2.2, 3.6, hh(vec2(uSeed * 0.3, id)));
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 nrm = vec2(-dir.y, dir.x);
  float bend = (hh(vec2(id, 7.7 + uSeed)) - 0.5) * 0.8;
  vec2 pos = p + dir * c.x * len * 0.5 + nrm * (c.y * s * 0.5 + (c.x * c.x - 0.4) * bend * s * 0.5);
  vLocal = c;
  vec3 col = scene(p);
  // each dash is mixed a little differently on the palette
  float jv = (hh(vec2(id, uSeed + 9.0)) - 0.5) * 0.36;
  vec3 jh = (vec3(hh(vec2(id, 1.0 + uSeed)), hh(vec2(id, 2.0 + uSeed)), hh(vec2(id, 4.0 + uSeed))) - 0.5) * 0.16;
  vCol = max(col * (1.0 + jv) + jh * col, 0.0);
  vSeed = hh(vec2(id, uSeed * 2.0)) * 50.0;
  gl_Position = vec4(pos.x / uAspect * 2.0 - 1.0, pos.y * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = PRELUDE.replace('in vec2 vUv;', 'in vec2 vLocal;\nin vec3 vCol;\nin float vSeed;') + `
uniform float uAlpha;
void main() {
  vec2 l = vLocal;
  // a loaded dash: square-ish, slightly ragged ends, bristle ridges along its length
  float ex = max(abs(l.x) - 0.6, 0.0) / 0.4;
  float d = length(vec2(ex, l.y));
  float rag = 0.16 * (vnoise(vec2(l.x * 4.0, l.y * 3.0) + vSeed) - 0.4);
  float a = smoothstep(1.0, 0.82, d + rag);
  float br = vnoise(vec2(l.y * 11.0 + vSeed, l.x * 0.7)) * 0.7 + vnoise(vec2(l.y * 27.0 - vSeed, l.x)) * 0.3;
  a *= 0.7 + 0.3 * smoothstep(0.2, 0.6, br);
  // impasto: a ridge of light along one side, a shade along the other
  float ridge = vnoise(vec2(l.y * 11.0 + vSeed + 0.2, l.x * 0.7)) - vnoise(vec2(l.y * 11.0 + vSeed - 0.2, l.x * 0.7));
  vec3 col = vCol * (1.0 + ridge * 0.25 + 0.06 * l.y);
  fragColor = vec4(col, a * uAlpha);
}`;

const SHOW = PRELUDE + paperGlsl(2) + `
uniform sampler2D uAcc;
uniform float uPx;
void main() {
  vec3 c = texture(uAcc, vUv).rgb;
  vec3 canvas = paperTex(gl_FragCoord.xy / uPx, 2.0);
  c *= 0.96 + 0.07 * canvas.r;
  fragColor = vec4(c, 1.0);
}`;

const palettes: Palette[] = [
  // night sky, current light, star yellow, earth & cypress, window ochre, green accent
  { id: 'cobalt', name: 'Cobalt night', colors: ['#14244f', '#5f86c4', '#f2d35c', '#1a2a22', '#e8a83a', '#7fb89a'], dark: true },
  { id: 'river', name: 'Gaslight river', colors: ['#10203f', '#4f78ae', '#f5d97a', '#1c2433', '#f0a845', '#6c98b0'], dark: true },
  { id: 'harvest', name: 'Harvest moon', colors: ['#1c2347', '#6a7fb8', '#f6c95a', '#2b2a1e', '#d9a441', '#8aa05a'], dark: true },
  { id: 'violet', name: 'Violet hour', colors: ['#1f1a44', '#7a74c2', '#f4dc8a', '#1e1f2c', '#e9b06a', '#9bb8c8'], dark: true },
];

class Nocturne implements ArtworkInstance {
  private acc!: Target;
  private pStroke: Program;
  private pShow: Program;
  private vao: WebGLVertexArrayObject;
  private w = 0; private h = 0; private px = 1;
  private pal = palettes[0];
  private rng = new Rng();
  private primed = 0;
  private lastScene = -1;
  private time = Math.random() * 100;
  private stars = new Float32Array(STARS * 4);
  private home: number[][] = [];
  private lv = new Float32Array(STARS);
  private moonHalo = 0;
  private swirl = 0.6;
  private warm = 0.5;
  private kickPrev = 0;
  constructor(private ctx: ArtContext) {
    this.pStroke = ctx.program('nocturne.stroke', FRAG, VERT);
    this.pShow = ctx.program('nocturne.show', SHOW);
    this.vao = ctx.gl.createVertexArray()!;
  }
  resize(w: number, h: number, pxPerCss: number) {
    if (w === this.w && h === this.h) return;
    const gl = this.ctx.gl;
    const old = this.acc;
    this.acc = new Target(gl, w, h, this.ctx.caps.floatRT);
    this.acc.clear(0.03, 0.05, 0.12, 1);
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
  // (called every frame while palettes glide: never restart the underpainting here)
  setPalette(p: Palette) { this.pal = p; }
  /** Star positions for a scene: scattered over the sky, away from the moon and the vortex. */
  private placeStars(scene: number, A: number) {
    const r = new Rng(17 + scene * 31);
    this.home = [];
    const moon = this.moonPos(scene, A);
    let tries = 0;
    while (this.home.length < STARS && tries++ < 400) {
      const x = r.range(0.05, 0.95) * A, y = r.range(scene === 1 ? 0.52 : 0.5, 0.95);
      if (Math.hypot(x - moon[0], y - moon[1]) < 0.16) continue;
      if (this.home.some((s) => Math.hypot(s[0] - x, s[1] - y) < 0.15)) continue;
      if (scene === 0 && Math.abs(x - A * 0.8) < 0.09) continue;
      this.home.push([x, y]);
    }
    // bass stars low in the sky, treble stars high
    this.home.sort((p, q) => p[1] - q[1]);
  }
  private moonPos(scene: number, A: number) {
    return scene === 2 ? [A * 0.3, 0.74] : scene === 1 ? [A * 0.78, 0.86] : [A * 0.2, 0.83];
  }
  private strokes(f: Frame, scene: number, count: number, size: number, alpha: number, focus?: [number, number, number]) {
    if (count < 1) return;
    const gl = this.ctx.gl;
    const c = this.pal.colors.map(lin);
    const moon = this.moonPos(scene, f.aspect);
    const p = this.pStroke.use();
    p.f('uSeed', this.rng.next() * 1000).f('uSize', size).f('uAlpha', alpha).f('uAspect', f.aspect)
      .i('uScene', scene).f('uTime', this.time).f('uSwirl', this.swirl).f('uWarm', this.warm)
      .v3('uC0', c[0]).v3('uC1', c[1]).v3('uC2', c[2]).v3('uC3', c[3]).v3('uC4', c[4]).v3('uC5', c[5])
      .v4('uStar', this.stars)
      .f('uMoon', moon[0], moon[1], scene === 2 ? 0.055 : 0.04, 0.004 + 0.01 * this.moonHalo)
      .f('uFocus', focus ? focus[0] : 0, focus ? focus[1] : 0, focus ? focus[2] : 0, focus ? 1 : 0);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.round(count));
    gl.bindVertexArray(null);
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const A = f.aspect;
    const lively = 0.4 + f.shared.lively * 1.2;
    const scene = Math.round(f.params.scene ?? 0);
    if (scene !== this.lastScene) { this.primed = 0; this.placeStars(scene, A); }
    this.lastScene = scene;
    // the sky turns slowly; the music leans on it rather than shaking it
    // and when the music stops, the night holds still
    const awake = 1 - (f.rest ?? 0);
    this.time += f.dt * (0.12 + 0.65 * a.energySlow) * awake;
    this.swirl = env(this.swirl, (0.35 + 0.9 * a.energySlow * lively) * (0.4 + 1.2 * (f.params.swirl ?? 0.5)), f.realDt, 1.5, 4);
    this.warm = env(this.warm, a.centroid, f.realDt, 1.5, 3);
    // stars: each listens to one band
    for (let i = 0; i < STARS; i++) {
      const k0 = Math.floor((i / STARS) * (SPEC_N - 8)), k1 = Math.floor(((i + 1) / STARS) * (SPEC_N - 8)) + 4;
      let v = 0;
      for (let k = k0; k < k1; k++) v = Math.max(v, a.spectrum[k]);
      this.lv[i] = env(this.lv[i], v, f.realDt, 0.6, 2.2);   // halos swell and fade over seconds
      const [x, y] = this.home[i] ?? [0, 0];
      const lvl = Math.min(1, this.lv[i] * lively);
      this.stars.set([x, y, 0.0022 + 0.0075 * lvl * (f.params.halo ?? 0.6), lvl], i * 4);
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    this.moonHalo = Math.max(this.moonHalo * Math.exp(-f.realDt / 2.5), kickHit ? Math.min(1, this.moonHalo + 0.25 + 0.2 * a.kick) : 0);

    const ss = f.params.stroke ?? 0.6;
    // the painter works at the pace of the phrase, not of each hit
    const pace = (0.08 + 1.2 * a.energySlow * lively) * (f.params.pace ?? 1) * f.motion * awake;
    this.acc.bind();
    blendAlpha(gl);
    if (this.primed < 3) {
      // the underpainting: broad first, then finer, all following the currents
      this.strokes(f, scene, 1800 * A, 0.05 * ss, 1);
      this.strokes(f, scene, 4000 * A, 0.026 * ss, 0.95);
      this.strokes(f, scene, 9000 * A, 0.014 * ss, 1);
      this.primed++;
    }
    // continuous repainting is a glaze: translucent strokes that settle in instead of popping
    this.strokes(f, scene, 12 * A * pace, 0.03 * ss, 0.5);
    this.strokes(f, scene, 60 * A * pace, 0.017 * ss, 0.55);
    // halos are repainted while their band plays: the music moves across the sky
    for (let i = 0; i < STARS; i++) {
      const s = this.stars.subarray(i * 4, i * 4 + 4);
      const n = 26 * s[3] * s[3] * lively * awake * f.dt * 60 / 4;
      if (n >= 1) this.strokes(f, scene, n, 0.012 * ss, 0.5, [s[0], s[1], s[2] * 9 + 0.02]);
    }
    if (this.moonHalo * awake > 0.05) {
      const m = this.moonPos(scene, A);
      this.strokes(f, scene, 24 * this.moonHalo, 0.014 * ss, 0.5, [m[0], m[1], 0.16]);
    }
    if (a.bigMoment) this.strokes(f, scene, 500 * A, 0.02 * ss, 0.6);
    blendOff(gl);
    this.pShow.use().tex('uAcc', this.acc.tex).f('uPx', this.px);
    blit(gl, out);
  }
  dispose() { this.acc?.dispose(); this.ctx.gl.deleteVertexArray(this.vao); }
}

export const nocturne: ArtworkDef = {
  id: 'nocturne',
  name: 'Nocturne',
  collection: 'Painterly',
  blurb: 'A swirling night painted in thick dashes. Each star belongs to a band: its halo widens and is repainted while that band plays.',
  palettes,
  roles: ['Night sky', 'Currents', 'Starlight', 'Earth & cypress', 'Lamplight', 'Green accent'],
  tint: 2,
  controls: [
    { id: 'scene', label: 'Scene', hint: 'What lies under the night sky', min: 0, max: 2, step: 1, default: 0, format: (v) => ['Village', 'River', 'Wheatfield'][Math.round(v)] ?? '' },
    { id: 'swirl', label: 'Swirl', hint: 'How strongly the sky turns', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'halo', label: 'Star halos', hint: 'How far a star’s light spreads when its band plays', min: 0, max: 1, step: 0.01, default: 0.6 },
    { id: 'stroke', label: 'Stroke size', hint: 'Size of the brush dashes', min: 0.4, max: 1.4, step: 0.01, default: 0.6 },
    { id: 'pace', label: 'Brush pace', hint: 'How quickly the painter reworks the canvas', min: 0.3, max: 2, step: 0.01, default: 1 },
  ],
  finish: { grain: 0.03, bloom: 0.05, vignette: 0.2, lift: [0.004, 0.005, 0.01], gain: [1, 0.99, 0.97], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Nocturne(ctx),
  variants: [
    { name: 'Village', params: { scene: 0, swirl: 0.55 }, palette: 'cobalt' },
    { name: 'River', params: { scene: 1, swirl: 0.35, halo: 0.75 }, palette: 'river' },
    { name: 'Wheatfield', params: { scene: 2, swirl: 0.7, stroke: 0.7 }, palette: 'harvest' },
    { name: 'Violet hour', params: { scene: 0, swirl: 0.85, halo: 0.5, stroke: 0.5 }, palette: 'violet' },
  ],
};
