// Feathers — soft feathers falling and drifting with real flutter physics.
// Gusts arrive with the music; near feathers are large and out of focus.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { Instances, QUAD_VERT_HEAD, blendAlpha, blendOff } from './lib/gfx';
import { Rng, clamp, noise1 } from '../lib/rng';

const BG = PRELUDE + `
uniform float uAspect, uTime;
uniform vec3 uTop, uBottom, uGlow;
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec3 col = mix(uBottom, uTop, smoothstep(0.0, 1.0, vUv.y + (fbm(p * 1.5 + uTime * 0.01, 3) - 0.5) * 0.15));
  // far, out-of-focus shapes give the air some depth
  for (int i = 0; i < 6 + uZero_; i++) {
    float fi = float(i);
    vec2 c = vec2(fract(sin(fi * 12.7) * 437.5) * uAspect, fract(sin(fi * 7.3) * 917.1 + uTime * 0.004 * (1.0 + fi * 0.2)));
    float r = 0.08 + 0.1 * fract(sin(fi * 3.1) * 73.1);
    col = mix(col, uGlow, smoothstep(r, r * 0.2, length(p - c)) * 0.07);
  }
  fragColor = vec4(col, 1.0);
}`;

const VERT = QUAD_VERT_HEAD + `
out vec2 vL; out vec4 vB; out vec4 vC; out vec2 vQ;
void main() {
  vec2 c = cornerOf(gl_VertexID);
  vQ = c;
  // aA: x, y, length, angle ; aB: blur, curl, shade, seed ; aC: roll, alpha, barred, width
  vec2 dir = vec2(cos(aA.w), sin(aA.w));
  vec2 nrm = vec2(-dir.y, dir.x);
  float L = aA.z;
  float W = L * aC.w * (0.78 + 0.22 * abs(aC.x));
  float pad = 1.0 + aB.x * 1.8;     // blurred feathers need room to spread
  vec2 pos = aA.xy + dir * c.x * L * 0.5 * pad + nrm * c.y * W * 0.5 * pad * 1.6;
  vL = c * vec2(pad, pad * 1.6);
  vB = aB; vC = aC;
  gl_Position = toClip(pos);
}`;

const FRAG = PRELUDE.replace('in vec2 vUv;', 'in vec2 vL;\nin vec4 vB;\nin vec4 vC;\nin vec2 vQ;') + `
uniform vec3 uBase, uTip, uShaft;
uniform float uSheen;
uniform float uKind;   // 0 feathers, 1 leaves, 2 petals

// A leaf: pointed at both ends, a midrib and paired veins, a short stalk.
vec4 leaf(float x, float y, float blur, float seed, float shade, float roll) {
  float s = clamp((x + 0.9) / 1.85, 0.0, 1.0);
  float soft = 0.02 + blur * 0.3;
  float w = 0.44 * pow(max(sin(3.14159 * pow(s, 0.85)), 0.0), 0.75);
  float ser = (vnoise(vec2(x * 22.0, seed)) - 0.5) * 0.04;
  float ay = abs(y);
  float body = smoothstep(w + soft, w - soft * 0.5, ay + ser) * step(-0.92, x);
  float rib = smoothstep(0.02 + soft, 0.0, ay) * step(-1.0, x) * step(x, 0.85);
  // veins: paired, angled toward the tip
  float vu = (x - ay * 1.3) * 7.0 + seed;
  float vein = (1.0 - smoothstep(0.0, 0.12, abs(fract(vu) - 0.5))) * smoothstep(0.03, 0.1, ay) * (1.0 - blur);
  float stalk = smoothstep(0.015 + soft, 0.0, ay) * step(-1.0, x) * step(x, -0.85);
  vec3 col = mix(uBase, uTip, smoothstep(0.0, 1.0, s + (vnoise(vec2(x * 3.0, y * 3.0) + seed) - 0.5) * 0.6));
  col *= shade * (0.92 + 0.08 * vnoise(vec2(x * 30.0, y * 30.0) + seed));
  col = mix(col, uShaft, (rib * 0.6 + vein * 0.25) * body);
  // the two halves fold slightly along the midrib: one catches the light, one is in shade
  col *= 1.0 + 0.16 * sign(y) * roll - 0.08 * smoothstep(0.0, w, ay);
  float a = max(body, stalk);
  col = mix(col, uShaft * 0.8, stalk * (1.0 - body));
  return vec4(col, a);
}
// A cherry petal: narrow at the base, broad and notched at the tip.
vec4 petal(float x, float y, float blur, float seed, float shade, float roll) {
  float s = clamp((x + 1.0) * 0.5, 0.0, 1.0);
  float soft = 0.02 + blur * 0.3;
  // obovate: narrow claw at the base, broad rounded blade, a small notch at the tip
  float w = 0.55 * pow(s, 0.45) * sqrt(max(1.0 - pow(s, 3.0) * 0.55, 0.0));
  float ay = abs(y);
  float notch = smoothstep(0.92, 1.0, s) * smoothstep(0.06, 0.0, ay) * 0.12;
  float body = smoothstep(w + soft, w - soft * 0.5, ay) * smoothstep(1.0 + soft, 0.96, s + notch) * step(0.0, s);
  vec3 col = mix(uShaft, mix(uBase, uTip, smoothstep(0.2, 1.0, s)), smoothstep(0.0, 0.3, s));
  // fine veins radiating from the base
  float vein = 0.5 + 0.5 * sin(atan(y, s + 0.15) * 40.0 + seed);
  col *= shade * (0.95 + 0.05 * vein);
  // a cupped petal: light falls across it as it turns; thin and a little translucent at the rim
  float cup = clamp(y / max(w, 1e-3), -1.0, 1.0);
  col *= 0.86 + 0.24 * clamp(0.5 + 0.5 * cup * roll, 0.0, 1.0);
  col = mix(col, uTip * 1.05, smoothstep(0.6, 1.0, abs(cup)) * 0.25);
  return vec4(col, body * (0.88 + 0.12 * (1.0 - abs(cup))));
}
// A contour feather, base (x = -1) to tip (x = 1): a bare quill, a rachis that
// tapers to the tip, closed vanes of fine barbs angled toward the tip, a few
// splits where barbs have parted, and loose down near the base.
void main() {
  float x = vL.x, y = vL.y;
  float blur = vB.x;
  if (uKind > 0.5) {
    vec4 r = uKind < 1.5 ? leaf(x, y * 1.15, blur, vB.w, vB.z, vC.x) : petal(x * 1.1, y * 0.7, blur, vB.w, vB.z, vC.x);
    r.a *= smoothstep(1.0, 0.85, max(abs(vQ.x), abs(vQ.y)));
    fragColor = vec4(r.rgb, r.a * vC.y);
    return;
  }
  float seed = vB.w;
  float sgn = vC.x < 0.0 ? -1.0 : 1.0;
  float soft = 0.025 + blur * 0.35;
  // the rachis bows a little
  float ry = vB.y * (x * x - 1.0) * 0.12;
  float dy = (y - ry) * sgn;
  float s = clamp((x + 0.82) / 1.82, 0.0, 1.0);          // 0 where the vane starts .. 1 tip
  // vane outline: narrow leading vane, broad trailing vane, a rounded tip
  float prof = pow(max(sin(3.14159 * pow(s, 0.72)), 0.0), 0.55) * (1.0 - 0.18 * s);
  float wv = (dy > 0.0 ? 0.46 : 0.27) * prof;
  float ady = abs(dy);
  float rel = min(ady / max(wv, 1e-3), 1.5);                          // 0 at the shaft .. 1 at the vane edge
  // barbs run from the shaft toward the tip at ~35 degrees, curving slightly outward
  float bu = (x - ady * 1.45 - ady * ady * 0.9) * 46.0 + seed;
  float fw = fwidth(bu);
  float barb = 1.0 - smoothstep(0.0, 0.5 + fw, abs(fract(bu) - 0.5) * 2.0 - 0.35);
  barb = mix(barb, 0.5, clamp(fw * 0.6 + blur * 2.5, 0.0, 1.0));
  // ragged edge where barb ends fray
  float edgeN = (vnoise(vec2(bu * 0.5, seed)) - 0.5) * 0.12 * wv;
  float vane = smoothstep(wv + soft, wv - soft * 0.5, ady + edgeN) * smoothstep(-0.86 - soft, -0.78, x) * smoothstep(1.0 + soft, 0.94, x);
  // splits: two or three barb gaps opening from the edge inward
  float sp = 0.0;
  for (int i = 0; i < 3 + uZero_; i++) {
    float fi = float(i);
    float at = (fract(sin(seed * 7.1 + fi * 13.7) * 341.7) * 0.9 - 0.3) * 46.0 + seed;
    float side = fract(sin(seed * 3.3 + fi * 5.1) * 97.3) > 0.5 ? 1.0 : -1.0;
    if (sign(dy) != side) continue;
    float open = smoothstep(0.25, 0.95, rel) * (0.5 + 0.5 * rel);
    sp = max(sp, (1.0 - smoothstep(0.0, 0.9 + fw * 2.0, abs(bu - at) - 0.2)) * open);
  }
  vane *= 1.0 - sp * (1.0 - blur);
  // down: loose, wavy fibres at the base of the vane, half transparent
  float dz = smoothstep(-0.25, -0.75, x);
  float fib = vnoise(vec2(bu * 0.9, ady * 20.0 + seed)) * vnoise(vec2(x * 40.0 + seed, ady * 60.0));
  float downOutline = smoothstep(wv * 1.25 + 0.06 + soft, wv * 0.6, ady + (vnoise(vec2(x * 9.0, seed + 2.0)) - 0.5) * 0.12);
  float down = dz * downOutline * smoothstep(0.08, 0.45, fib + 0.2) * smoothstep(-0.95, -0.78, x);
  vane *= 1.0 - dz * 0.75;
  // translucent toward the edges, denser along the shaft
  float body = vane * (0.62 + 0.38 * (1.0 - rel * rel)) * (0.8 + 0.2 * barb);
  float a = max(body, down * 0.5);
  // rachis and the bare quill below the vane
  float rw = mix(0.026, 0.006, smoothstep(-1.0, 1.0, x)) + soft * 0.4;
  float shaft = smoothstep(rw, rw * 0.4, abs(y - ry)) * smoothstep(-1.02, -0.97, x) * smoothstep(1.0, 0.9, x);
  vec3 col = mix(uBase, uTip, smoothstep(0.15, 1.0, s));
  col *= 0.9 + 0.16 * barb;
  col = mix(col, col * 0.84, rel * 0.45);
  if (vC.z > 0.5) col *= 0.8 + 0.2 * smoothstep(0.3, 0.55, fract(x * 3.0 + ady * 0.8 + seed));  // owl bars
  col = mix(col, uBase * 1.04, down * (1.0 - vane));
  // sheen: light catches the vane when the feather rolls toward it (and with the highs)
  col += uSheen * vB.z * 0.18 * smoothstep(0.2, 0.9, 1.0 - rel) * abs(vC.x) * vane;
  col *= vB.z;
  col = mix(col, uShaft, shaft * 0.85);
  a = max(a, shaft * (x < -0.82 ? 0.55 : 0.9));
  a *= smoothstep(1.0, 0.8, max(abs(vQ.x), abs(vQ.y)));
  fragColor = vec4(col, a * vC.y);
}`;

const palettes: Palette[] = [
  // sky top, sky bottom, glow, feather base, feather tip, shaft
  { id: 'dove', name: 'Dove', colors: ['#9fadbb', '#d9dcdc', '#f4f1ea', '#f7f5f0', '#9ea3ad', '#e9e5dc'] },
  { id: 'owl', name: 'Owl', colors: ['#e9dfcc', '#d4c1a1', '#fff4de', '#b9935f', '#5e4429', '#efe2c8'] },
  { id: 'heron', name: 'Heron', colors: ['#7f93a3', '#cfd5d5', '#eef0ec', '#d6dbe0', '#4c5664', '#eef0ef'] },
  { id: 'autumn', name: 'Autumn', colors: ['#c9b49a', '#efe2cf', '#fff3df', '#c2552b', '#e6a33a', '#7a3a1c'] },
  { id: 'sakura', name: 'Sakura', colors: ['#a9b8c9', '#e9e6ea', '#fff7f4', '#f4c4cf', '#fff0f2', '#d9819a'] },
  { id: 'ember', name: 'Ember', colors: ['#1b1418', '#4a2a22', '#e09a5c', '#c77a4a', '#f2c98f', '#f6e1c2'], dark: true },
];

interface Fe { x: number; y: number; z: number; vx: number; vy: number; ph: number; w: number; amp: number; L: number; curl: number; shade: number; seed: number; roll: number; rollW: number; width: number; base: number }

class Feathers implements ArtworkInstance {
  private pBg: Program; private p: Program;
  private inst: Instances;
  private fe: Fe[] = [];
  private rng = new Rng();
  private pal = palettes[0];
  private aspect = 1.6;
  private t = 0;
  private gust = { x: 0, y: 0 };
  private sheen = 0;
  constructor(private ctx: ArtContext) {
    this.pBg = ctx.program('feathers.bg', BG);
    this.p = ctx.program('feathers', FRAG, VERT);
    this.inst = new Instances(ctx.gl, 160, 3);
    this.sheen = 0;
  }
  resize(w: number, h: number) { this.aspect = w / h; }
  setPalette(p: Palette) { this.pal = p; }
  private spawn(top: boolean): Fe {
    const r = this.rng;
    const z = r.range(0.6, 2.6);
    return {
      x: r.range(-0.1, this.aspect + 0.1), y: top ? r.range(1.1, 1.4) : r.range(-0.1, 1.1), z,
      vx: 0, vy: 0, ph: r.next() * 6.28, w: r.range(1.4, 2.4), amp: r.range(0.5, 0.9),
      L: r.range(0.08, 0.15) / z, curl: r.range(-0.6, 0.6), shade: r.range(0.88, 1.04), seed: r.next() * 40,
      roll: r.next() * 6.28, rollW: r.range(0.2, 0.7), width: r.range(0.6, 0.8), base: r.range(-0.3, 0.3),
    };
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    this.t += f.dt;
    const want = Math.round(clamp((f.params.count ?? 0.5) * 90 + 20, 10, 150) * (this.ctx.preview ? 0.5 : 1));
    while (this.fe.length < want) this.fe.push(this.spawn(this.t > 2));
    if (this.fe.length > want) this.fe.length = want;
    const wind = f.params.wind ?? 0.5;
    const lively = 0.4 + f.shared.lively * 1.2;
    // gusts arrive on onsets and beats, a sideways push that dies away
    if (a.onset && a.onsetStrength > 0.15) {
      const k = a.onsetStrength * lively * (0.3 + wind) * 0.35;
      this.gust.x += this.rng.range(0.3, 1) * k * (noise1(this.t * 0.1, 3) > 0.5 ? 1 : -1);
      this.gust.y += this.rng.range(0, 0.6) * k;
    }
    // every beat is an updraft that lifts the whole air; bright hits catch the light
    this.gust.y = Math.max(this.gust.y, a.kick * lively * 0.045 * (0.4 + wind));
    this.sheen = Math.max(this.sheen * Math.exp(-f.realDt / 0.25), a.snap * lively);
    // dense music must not stack gusts into a gale
    this.gust.x = clamp(this.gust.x, -0.1, 0.1);
    this.gust.y = clamp(this.gust.y, -0.02, 0.05);
    this.gust.x *= Math.pow(0.5, f.dt / 0.9);
    this.gust.y *= Math.pow(0.5, f.dt / 0.6);
    const breeze = (noise1(this.t * 0.07, 1) - 0.4) * 0.06 * (0.3 + wind) + a.energySlow * 0.02 * wind;
    const focus = 0.9;
    const dof = f.params.dof ?? 0.5;
    for (const e of this.fe) {
      // falling-leaf flutter: a pendulum swing that slows the fall at each end
      e.ph += e.w * f.dt * (0.45 + 1.4 * a.energyFast * lively);
      const sw = Math.sin(e.ph);
      const fall = (0.012 + 0.05 * a.energySlow) * (0.55 + 0.45 * Math.abs(sw)) / Math.sqrt(e.z);
      const tvx = (Math.cos(e.ph) * e.amp * 0.06 + breeze + this.gust.x) / e.z;
      const tvy = -fall + this.gust.y / e.z;
      e.vx += (tvx - e.vx) * Math.min(1, f.dt * 3);
      e.vy += (tvy - e.vy) * Math.min(1, f.dt * 3);
      e.x += e.vx * f.dt * f.motion;
      e.y += e.vy * f.dt * f.motion;
      e.roll += e.rollW * f.dt * (0.6 + Math.abs(this.gust.x) * 6);
      if (e.y < -0.25 || e.y > 1.6 || e.x < -0.35 || e.x > this.aspect + 0.35) Object.assign(e, this.spawn(true));
    }
    // far to near
    const order = this.fe.slice().sort((p, q) => q.z - p.z);
    const d = this.inst.data;
    let k = 0;
    for (const e of order) {
      const o = k * 12;
      const sw = Math.sin(e.ph);
      d[o] = e.x; d[o + 1] = e.y; d[o + 2] = e.L; d[o + 3] = e.base + sw * 0.55 + Math.PI * 0.5 * 0.15;
      const blur = clamp(Math.abs(e.z - focus) * dof * 0.9, 0, 0.9);
      d[o + 4] = blur; d[o + 5] = e.curl; d[o + 6] = e.shade * (e.z > 1.2 ? 0.92 : 1); d[o + 7] = e.seed;
      d[o + 8] = Math.cos(e.roll); d[o + 9] = clamp(1 - blur * 0.55, 0.3, 1) * (e.z > 1.4 ? 0.8 : 1);
      d[o + 10] = this.pal.id === 'owl' ? 1 : 0; d[o + 11] = e.width;
      k++;
    }
    const c = this.pal.colors.map(lin);
    this.pBg.use().f('uAspect', f.aspect).f('uTime', this.t).v3('uTop', c[0]).v3('uBottom', c[1]).v3('uGlow', c[2]);
    blit(gl, out);
    blendAlpha(gl);
    this.p.use().f('uAspect', f.aspect).f('uSheen', this.sheen).f('uKind', Math.round(f.params.kind ?? 0)).v3('uBase', c[3]).v3('uTip', c[4]).v3('uShaft', c[5]);
    this.inst.draw(k);
    blendOff(gl);
  }
  dispose() { this.inst.dispose(); }
}

export const feathers: ArtworkDef = {
  id: 'feathers',
  name: 'Drift',
  collection: 'Painterly',
  blurb: 'Feathers, leaves or petals in moving air. The music is the wind: beats are gusts, loudness quickens the flutter.',
  palettes,
  roles: ['Sky high', 'Sky low', 'Glow', 'Feather', 'Feather tip', 'Shaft'],
  tint: 4,
  controls: [
    { id: 'kind', label: 'Kind', hint: 'Feathers, autumn leaves or cherry petals', min: 0, max: 2, step: 1, default: 0, format: (v) => ['Feathers', 'Leaves', 'Petals'][Math.round(v)] ?? '' },
    { id: 'count', label: 'Count', hint: 'How many feathers are in the air', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'wind', label: 'Wind', hint: 'How hard the music blows', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'dof', label: 'Depth of field', hint: 'How soft near and far feathers are', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.03, bloom: 0.06, vignette: 0.14, lift: [0.004, 0.004, 0.005], gain: [1, 0.995, 0.99], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Feathers(ctx),
};
