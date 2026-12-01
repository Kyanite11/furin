// Ferrofluid — a drop of magnetic liquid held in a field, glossy and black,
// under two studio lights. Its surface stands up in spikes on an even
// (spherical Fibonacci) lattice and every spike is a band of the spectrum:
// treble crowns the top, bass rises from the bottom, so you can see where in
// the music the energy is by where the liquid bristles. A beat sends a wave
// climbing through the spikes; the bass makes the whole drop swell and slump.
//
// Raymarched in one pass. The surface is |p| − (R + spikes(dir)), with each
// spike a concave cone around its lattice point (found in O(1) with the
// inverse spherical Fibonacci mapping, Keinert et al. 2015).

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const MAXN = 256;

const FRAG = PRELUDE + `
uniform sampler2D uH;     // spike heights, by lattice index
uniform float uDome;
uniform float uDome0;   // 1 when the spikes are a lattice (tips can glow)
uniform vec4 uLobe[12];   // molten form: lobe direction, height
uniform float uAspect, uTime, uN, uW, uSharp, uYaw, uTilt, uZoom, uBulge, uWobble, uHmax, uSteps;
uniform vec3 uBg, uLiquid, uKey, uRim, uGlow;
const float PI = 3.14159265, PHI = 1.61803398875;

// nearest point of an n-point spherical Fibonacci lattice: (index, distance)
vec2 inverseSF(vec3 p, float n) {
  float m = 1.0 - 1.0 / n;
  float phi = min(atan(p.y, p.x), PI);
  float cosTheta = p.z;
  float k = max(2.0, floor(log(n * PI * sqrt(5.0) * (1.0 - cosTheta * cosTheta)) / log(PHI * PHI)));
  float Fk = pow(PHI, k) / sqrt(5.0);
  vec2 F = vec2(floor(Fk + 0.5), floor(Fk * PHI + 0.5));
  vec2 ka = 2.0 * F / n;
  vec2 kb = 2.0 * PI * (fract((F + 1.0) * PHI) - (PHI - 1.0));
  mat2 iB = mat2(ka.y, -ka.x, kb.y, -kb.x) / (ka.y * kb.x - ka.x * kb.y);
  vec2 c = floor(iB * vec2(phi, cosTheta - m));
  float d = 8.0, j = 0.0;
  for (int s = 0; s < 4; s++) {
    vec2 uv = vec2(float(s - 2 * (s / 2)), float(s / 2));
    float i = clamp(dot(F, uv + c), 0.0, n - 1.0);
    float ph = 2.0 * PI * fract(i * PHI);
    float ct = m - 2.0 * i / n;
    float st = sqrt(max(0.0, 1.0 - ct * ct));
    vec3 q = vec3(cos(ph) * st, sin(ph) * st, ct);
    float sd = dot(q - p, q - p);
    if (sd < d) { d = sd; j = i; }
  }
  return vec2(j, sqrt(d));
}

vec3 toObj(vec3 p) {
  float cy = cos(uYaw), sy = sin(uYaw), ct = cos(uTilt), st = sin(uTilt);
  p = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);
  return vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
}

float gTip = 0.0;   // how high the spike under the last sample stands (0..1)
float map(vec3 p, out float prof) {
  vec3 q = toObj(p);
  float r = length(q);
  vec3 n = q / max(r, 1e-4);
  // the molten drop: a slow, low wobble
  float wob = uWobble * sin(3.0 * n.x + uTime * 0.7) * sin(2.0 * n.y + uTime * 0.53) * sin(2.5 * n.z - uTime * 0.61);
  if (uDome > 0.5) {
    // molten: a smooth sum of twelve soft lobes, one per band group (no lattice, so no creases)
    float s = 0.0;
    for (int i = 0; i < 12; i++) { float d = max(dot(n, uLobe[i].xyz), 0.0); d *= d; d *= d; s += uLobe[i].w * d * d; }
    prof = clamp(s * 2.0, 0.0, 1.0);
    return r - (1.0 + uBulge + wob + s);
  }
  // pole on the vertical axis: index 0 at the top
  vec2 sf = inverseSF(vec3(n.x, n.z, n.y), uN);
  float h = texelFetch(uH, ivec2(int(sf.x), 0), 0).r;
  float pr = clamp(1.0 - sf.y / uW, 0.0, 1.0);
  prof = pr;
  gTip = clamp(h / max(uHmax, 1e-3), 0.0, 1.0);
  // spikes are concave cones; the molten form has soft domes instead
  float shape = mix(pow(pr, uSharp), pr * pr * (3.0 - 2.0 * pr), uDome);
  return r - (1.0 + uBulge + wob + h * shape);
}
float mapD(vec3 p) { float pr; return map(p, pr); }

vec3 normalAt(vec3 p) {
  const vec2 e = vec2(1.0, -1.0) * 0.0018;
  return normalize(e.xyy * mapD(p + e.xyy) + e.yyx * mapD(p + e.yyx) + e.yxy * mapD(p + e.yxy) + e.xxx * mapD(p + e.xxx));
}

// a dark studio: a large warm softbox up and to the left, a cool strip to the right, a faint floor
float rect(vec3 d, vec3 k, vec2 size, float soft) {
  float f = dot(d, k);
  if (f <= 0.0) return 0.0;
  vec3 u = normalize(cross(k, vec3(0.0, 1.0, 0.0)));
  vec3 v = cross(u, k);
  vec2 q = vec2(dot(d, u), dot(d, v)) / f;
  vec2 m = smoothstep(size, size - soft, abs(q));
  return m.x * m.y;
}
vec3 studio(vec3 d) {
  vec3 c = mix(uBg * 0.5, uGlow * 0.9, smoothstep(-0.3, 0.9, d.y)) * 0.32;
  c += uKey * rect(d, normalize(vec3(-0.55, 0.62, 0.56)), vec2(0.62, 0.42), 0.18) * 2.6;
  c += uRim * rect(d, normalize(vec3(0.9, 0.05, -0.2)), vec2(0.09, 0.9), 0.05) * 1.8;
  c += uRim * 0.5 * rect(d, normalize(vec3(-0.85, -0.05, -0.45)), vec2(0.06, 0.7), 0.04);
  c += uKey * 0.05 * exp(-abs(d.y + 0.05) * 14.0);
  return c;
}

void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  vec3 ro = vec3(0.0, 0.0, 5.6 / uZoom);
  vec3 rd = normalize(vec3(p, -1.75));
  // the backdrop: a soft pool of light behind the drop
  vec3 bg = uBg + uGlow * exp(-length(p - vec2(0.0, 0.04)) * 2.4) * 0.85;
  bg *= 1.0 - 0.25 * smoothstep(0.2, 0.9, length(p));
  // bounding sphere
  float Rb = 1.0 + uBulge + uWobble + uHmax + 0.02;
  float b = dot(ro, rd), cc = dot(ro, ro) - Rb * Rb, disc = b * b - cc;
  vec3 col = bg;
  if (disc > 0.0) {
    float t = max(0.0, -b - sqrt(disc)), tEnd = -b + sqrt(disc);
    float best = 1e9, bestT = t, prof = 0.0;
    bool hit = false;
    // the field is steep near spikes: take careful steps
    // the surface lies wholly inside this shell, so a ray outside it may safely jump to it
    float shell = 1.0 + uBulge + uWobble + uHmax + 0.03;
    for (int i = 0; i < 160 + uZero_; i++) {
      if (float(i) >= uSteps) break;
      vec3 pos = ro + rd * t;
      float pr;
      float d = map(pos, pr);
      float ratio = d / t;
      if (ratio < best) { best = ratio; bestT = t; }
      if (d < 0.0012 * t) { hit = true; prof = pr; break; }
      t += max(d * 0.32, length(pos) - shell);
      if (t > tEnd) break;
    }
    // silhouette anti-aliasing: a near miss still covers part of the pixel
    float pix = 1.6 / (1.75 * 900.0);
    float cover = hit ? 1.0 : 1.0 - smoothstep(0.0, pix * 1.5, best);
    if (cover > 0.0) {
      float tt = hit ? t : bestT;
      vec3 pos = ro + rd * tt;
      vec3 n = normalAt(pos);
      { float pr; map(pos, pr); prof = pr; }   // (also refreshes gTip at the surface)
      float ndv = max(dot(n, -rd), 0.0);
      float fres = 0.06 + 0.94 * pow(1.0 - ndv, 5.0);
      vec3 refl = studio(reflect(rd, n));
      // valleys between spikes see less of the room
      float ao = 0.55 + 0.45 * smoothstep(0.0, 0.7, prof);
      float diff = max(dot(n, normalize(vec3(-0.55, 0.62, 0.56))), 0.0);
      vec3 s = uLiquid * (0.12 + 0.5 * diff) * ao + refl * mix(0.32, 1.0, fres) * mix(0.7, 1.0, ao);
      // charged tips: a spike whose band is playing glows faintly at its point
      s += uRim * pow(prof, 7.0) * gTip * gTip * 0.9 * uDome0;
      col = mix(col, s, cover);
    }
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // backdrop, liquid, key light, rim light, backdrop glow
  { id: 'studio', name: 'Studio', colors: ['#0c0b0a', '#0a0908', '#ffe6c8', '#9cbcff', '#2c241d'], dark: true },
  { id: 'gold', name: 'Gilded', colors: ['#0d0a06', '#241606', '#ffd28a', '#ff8c50', '#3a2812'], dark: true },
  { id: 'mercury', name: 'Mercury', colors: ['#0a0b0d', '#3a3e44', '#f2f5ff', '#9ad2ff', '#1e252c'], dark: true },
  { id: 'paper', name: 'Ink on paper', colors: ['#e6dfd2', '#0b0a09', '#fff8ec', '#b9a78c', '#f3eee4'] },
  { id: 'oil', name: 'Oil', colors: ['#08070a', '#07060a', '#ffb3d6', '#6fe0cf', '#231a28'], dark: true },
];

class Ferrofluid implements ArtworkInstance {
  private p: Program;
  private tex: WebGLTexture;
  private h = new Float32Array(MAXN);
  private sm = new Float32Array(SPEC_N);
  private pal = palettes[0];
  private yaw = 0;
  private waves: number[] = [];
  private kickPrev = 0;
  private bulge = 0;
  private pulse = 0;
  private ripple = 0;
  private jitter = new Float32Array(MAXN);
  private lobes = new Float32Array(48);
  constructor(private ctx: ArtContext) {
    this.p = ctx.program('ferrofluid', FRAG);
    const gl = ctx.gl;
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, MAXN, 1, 0, gl.RED, gl.FLOAT, null);
    for (let i = 0; i < MAXN; i++) this.jitter[i] = Math.random();
  }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.06, 0.4);
    const form = Math.round(f.params.form ?? 0);
    // lattice: Sphere 130, Urchin 240, Molten 34, Crown 150
    const N = [130, 240, 34, 150][form] ?? 130;
    const sharp = [1.75, 2.2, 1.25, 1.9][form] ?? 1.75;
    const tall = (0.55 + 0.9 * (f.params.spikes ?? 0.5)) * ([0.36, 0.42, 0.3, 0.44][form] ?? 0.36);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit && this.waves.length < 3) this.waves.push(0);
    // a magnetic pulse: each kick pulls the spikes in for a moment, and they spring back out
    this.pulse = kickHit ? Math.min(1, this.pulse + 0.7 * a.kick + 0.2) : this.pulse * Math.exp(-f.realDt / 0.22);
    // a slow ripple travels around the drop, so the field is never still
    this.ripple += f.dt * (0.6 + 1.2 * a.energySlow) * f.motion;
    this.waves = this.waves.map((w) => w + f.dt * 0.9).filter((w) => w < 1.3);
    let bass = 0;
    for (let k = 0; k < 8; k++) bass += this.sm[k] / 8;
    this.bulge = env(this.bulge, bass * lively, f.realDt, 0.12, 0.6);
    let hmax = 0;
    for (let i = 0; i < N; i++) {
      // index 0 is the top of the drop: treble there, bass at the bottom
      const z = 1 - (2 * i + 1) / N;           // height on the drop, 1 top .. −1 bottom
      const u = 0.5 - 0.5 * z;                 // 0 top .. 1 bottom
      const fk = (1 - u) * (SPEC_N - 1.001);
      const k0 = Math.floor(fk), t = fk - k0;
      const v = this.sm[k0] * (1 - t) + this.sm[Math.min(SPEC_N - 1, k0 + 1)] * t;
      // a beat climbs from the bottom
      let w = 0;
      for (const wv of this.waves) { const d = (1 - u) - wv; w += Math.exp(-d * d * 60) * (1 - wv / 1.3); }
      // the lattice point's longitude, for the travelling ripple
      const lon = ((i * 2.399963) % (Math.PI * 2));
      const rip = 0.5 + 0.5 * Math.sin(lon * 3 - this.ripple * 1.4 + z * 2.5);
      let h = (tall * (0.12 + 0.88 * Math.min(1.2, v * lively * 1.1)) * (0.75 + 0.3 * this.jitter[i] + 0.25 * rip) + 0.07 * w) * (1 - 0.6 * this.pulse);
      if (form === 3) h *= Math.exp(-z * z * 9) * 1.15 + 0.06;   // crown: spikes ring the equator
      this.h[i] = h;
      hmax = Math.max(hmax, h);
    }
    if (form === 2) {
      // twelve icosahedron directions, each lifted by a slice of the spectrum (treble on top)
      const t = (1 + Math.sqrt(5)) / 2;
      const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
      V.forEach((v, i) => {
        const l = Math.hypot(v[0], v[1], v[2]);
        const y = v[1] / l;
        const fk = (0.5 + 0.5 * y) * (SPEC_N - 4);
        const k = Math.floor(fk);
        const val = (this.sm[k] + this.sm[k + 1] + this.sm[k + 2] + this.sm[k + 3]) / 4;
        let w = 0;
        for (const wv of this.waves) { const d = (0.5 + 0.5 * y) - wv; w += Math.exp(-d * d * 30) * (1 - wv / 1.3); }
        this.lobes.set([v[0] / l, v[1] / l, v[2] / l, tall * (0.25 + 1.1 * Math.min(1.2, val * lively)) + 0.08 * w], i * 4);
        hmax = Math.max(hmax, this.lobes[i * 4 + 3] * 1.6);
      });
      this.p.use().v4('uLobe', this.lobes);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, 1, gl.RED, gl.FLOAT, this.h, 0);
    this.yaw += f.dt * (0.06 + 0.12 * a.energySlow * lively) * f.motion;
    const W = (form === 2 ? 0.46 : 0.5) * Math.sqrt((4 * Math.PI) / N);
    const zoom = 0.7 + 0.8 * (f.params.zoom ?? 0.5);
    const c = this.pal.colors.map(lin);
    this.p.use().tex('uH', this.tex).f('uAspect', f.aspect).f('uTime', f.time)
      .f('uN', N).f('uW', W).f('uSharp', sharp).f('uDome', form === 2 ? 1 : 0).f('uDome0', form === 2 ? 0 : 1)
      .f('uYaw', this.yaw + f.orbit.yaw).f('uTilt', 0.18 + 0.5 * ((f.params.tilt ?? 0.4) - 0.5) + 0.16 * Math.sin(f.time * 0.07) + f.orbit.pitch)
      .f('uZoom', zoom).f('uBulge', -0.04 + 0.08 * this.bulge).f('uWobble', form === 2 ? 0.07 + 0.05 * this.bulge : 0.02)
      .f('uHmax', hmax + 0.08).f('uSteps', this.ctx.tier >= 2 ? 150 : 96)
      .v3('uBg', c[0]).v3('uLiquid', c[1]).v3('uKey', c[2]).v3('uRim', c[3]).v3('uGlow', c[4]);
    blit(gl, out);
  }
  dispose() { this.ctx.gl.deleteTexture(this.tex); }
}

export const ferrofluid: ArtworkDef = {
  id: 'ferrofluid',
  name: 'Ferrofluid',
  collection: 'Form',
  blurb: 'A drop of black magnetic liquid under studio lights. Every spike is a band: treble crowns the top, bass rises from below.',
  palettes,
  roles: ['Backdrop', 'Liquid', 'Key light', 'Rim light', 'Backdrop glow'],
  tint: 2,
  controls: [
    { id: 'form', label: 'Form', hint: 'How the liquid stands up in the field', min: 0, max: 3, step: 1, default: 0, format: (v) => ['Sphere', 'Urchin', 'Molten', 'Crown'][Math.round(v)] ?? '' },
    { id: 'spikes', label: 'Spike height', hint: 'How far the spikes reach when their band plays', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'zoom', label: 'Zoom', hint: 'How close the camera sits', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
    { id: 'tilt', label: 'Elevation', hint: 'Look from level or from above', min: 0, max: 1, step: 0.01, default: 0.4, group: 'camera' },
  ],
  finish: { grain: 0.04, bloom: 0.06, vignette: 0.2, lift: [0.002, 0.002, 0.002], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Ferrofluid(ctx),
  drift: 0.5,
  draggable: true,
  variants: [
    { name: 'Sphere', params: { form: 0, spikes: 0.5 }, palette: 'studio' },
    { name: 'Urchin', params: { form: 1, spikes: 0.6, zoom: 0.4 }, palette: 'mercury' },
    { name: 'Molten', params: { form: 2, spikes: 0.7, zoom: 0.42 }, palette: 'gold' },
    { name: 'Crown', params: { form: 3, spikes: 0.6, tilt: 0.65 }, palette: 'oil' },
    { name: 'Ink drop', params: { form: 0, spikes: 0.45, zoom: 0.45 }, palette: 'paper' },
  ],
};
