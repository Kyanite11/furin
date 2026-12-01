// Ferrofluid — a pool of black magnetic liquid on a steel plate under studio
// lights. A magnet below pulls its surface up into sharp spikes on a hexagonal
// lattice (the Rosensweig pattern), and every ring of spikes is a band of the
// music: bass stands up in the middle, treble at the rim, so you can see where
// in the spectrum the energy is by where the liquid bristles. A kick sends a
// ring wave out through the spikes; the slow ripple never stops.
//
// Raymarched as a heightfield in one pass: the pool's profile plus, for each
// point, the spike of its nearest hexagonal cell (found in O(1)). The softboxes
// are fixed in the room, so their long reflections slide over the liquid as
// the camera drifts.
//
// Forms: Pool (a round dome), Crown (a ring of liquid), Field (a wide flat
// film), Mound (spikes climbing a steel cone).

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';
import { FerroSphere } from './ferrosphere';

const NB = 24;   // rings of spikes, centre to rim

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uYaw, uTilt, uZoom, uPulse, uHmax, uSpace, uSlow;
uniform int uForm, uSteps, uSS;
uniform float uSpec[${NB}];
uniform vec4 uRip;
uniform vec3 uBg, uLiquid, uKey, uRim, uGlow;

float spec(float b) {
  float fx = clamp(b, 0.0, 1.0) * ${(NB - 1).toFixed(1)};
  int i = int(min(fx, ${(NB - 2).toFixed(1)}));
  float t = fx - float(i);
  return mix(uSpec[i], uSpec[i + 1], t);
}
// the pool's own shape (no spikes), and how far out the spikes may stand
float extent() { return uForm == 2 ? 1.55 : uForm == 1 ? 1.05 : uForm == 3 ? 0.95 : 1.0; }
float base(float r) {
  // (edges are rounded like a meniscus, never vertical walls, which a heightfield march can't hold)
  if (uForm == 1) { float d = (r - 0.68) / 0.34; return min(0.12 * sqrt(max(0.0, 1.0 - d * d)), (1.0 - abs(d)) * 0.25); }
  if (uForm == 2) return 0.035 * smoothstep(1.6, 1.3, r);
  if (uForm == 3) return 0.5 * pow(max(0.0, 1.0 - r / 0.9), 1.25) + 0.03 * smoothstep(0.95, 0.85, r);
  return min(0.17 * sqrt(max(0.0, 1.0 - r * r)), (1.0 - r) * 0.5);
}
// where spikes grow, 0..1 (they shrink toward the liquid's edge)
float growth(float r) {
  if (uForm == 1) return smoothstep(0.3, 0.12, abs(r - 0.68));
  if (uForm == 2) return smoothstep(1.5, 1.15, r);
  if (uForm == 3) return smoothstep(0.92, 0.7, r);
  return smoothstep(0.96, 0.7, r);
}
// band of a spike at radius r: bass in the middle (or the inner edge of the crown), treble at the rim
float bandAt(float r) {
  if (uForm == 1) return clamp((r - 0.4) / 0.56, 0.0, 1.0);
  return clamp(r / (extent() * 0.92), 0.0, 1.0);
}
// nearest hexagonal lattice point (pointy-top axial rounding)
vec2 hexCenter(vec2 p) {
  vec2 q = vec2(p.x * 0.57735 * 2.0 / uSpace, p.y / uSpace - p.x * 0.57735 / uSpace);
  // cube rounding
  vec3 c = vec3(q.x, q.y, -q.x - q.y);
  vec3 rc = floor(c + 0.5);
  vec3 d = abs(rc - c);
  if (d.x > d.y && d.x > d.z) rc.x = -rc.y - rc.z;
  else if (d.y > d.z) rc.y = -rc.x - rc.z;
  return vec2(rc.x * uSpace * 0.866025, (rc.y + rc.x * 0.5) * uSpace);
}
float spikeH(vec2 c) {
  float r = length(c);
  float g = growth(r);
  if (g <= 0.0) return 0.0;
  float v = spec(bandAt(r));
  float jit = 0.85 + 0.3 * hash12(c * 31.7);
  // the slow ripple that runs round the pool, and the kick rings travelling outward
  float ang = atan(c.y, c.x);
  float slow = 0.88 + 0.12 * sin(ang * 3.0 - uSlow + r * 6.0);
  float rings = 0.0;
  for (int k = 0; k < 4; k++) { float rr = uRip[k]; if (rr > 0.0) rings += exp(-(r - rr) * (r - rr) * 90.0) * (1.0 - rr / 1.7); }
  // a wide range, so loud bands clearly stand up out of the quiet ones
  return uHmax * g * (0.06 + 1.15 * pow(v, 1.5)) * jit * slow * (1.0 + 0.55 * rings) * (1.0 - 0.45 * uPulse);
}
float height(vec2 p) {
  float r = length(p);
  vec2 c = hexCenter(p);
  float H = spikeH(c);
  // each spike ends inside its own cell (no crease where cells meet) and has a softly rounded tip,
  // so its highlight doesn't sparkle
  float d = sqrt(dot(p - c, p - c) + uSpace * uSpace * 0.004) / (uSpace * 0.5);
  float prof = H > 0.0 ? pow(max(0.0, 1.0 - d), 1.7) : 0.0;
  return base(r) + H * prof;
}
vec3 envLight(vec3 d) {
  // a studio: a dim sweep, a big key softbox above left, a tall rim strip behind right, a bright horizon line
  float az = atan(d.x, d.z), el = asin(clamp(d.y, -1.0, 1.0));
  vec3 e = uBg * 0.5 + uGlow * 0.6 * smoothstep(-0.3, 0.5, d.y);
  vec2 k = vec2(az - 0.85, el - 0.72);
  float key = smoothstep(0.14, 0.0, max(abs(k.x) - 0.5, abs(k.y) - 0.17));   // feathered: crisp-edged highlights shimmer
  vec2 rmb = vec2(az + 2.3, el - 0.28);
  float rim = smoothstep(0.1, 0.0, max(abs(rmb.x) - 0.08, abs(rmb.y) - 0.42));
  float hor = exp(-abs(el - 0.04) * 60.0) * 0.35;
  return e + uKey * key * 3.2 + uRim * rim * 2.2 + uKey * hor;
}
float gPix = 0.001;   // one pixel's angle, set in main
vec3 shade(vec2 sp) {
  // the camera orbits the pool
  float D = 4.6 / uZoom;
  vec3 tgt = vec3(0.0, uForm == 3 ? 0.22 : 0.1, 0.0);
  vec3 ro = tgt + D * vec3(sin(uYaw) * cos(uTilt), sin(uTilt), cos(uYaw) * cos(uTilt));
  vec3 fw = normalize(tgt - ro);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 rd = normalize(fw * 1.9 + rt * sp.x + up * sp.y);

  // backdrop: a studio sweep, lighter behind the pool
  vec3 col = mix(uBg * 0.8, uBg + uGlow * 0.35, smoothstep(-0.5, 0.25, sp.y) * (1.0 - smoothstep(0.1, 0.9, length(sp * vec2(0.6, 1.0)))));
  // the steel plate at y = 0
  float tf = rd.y < -1e-4 ? -ro.y / rd.y : 1e9;
  float R = extent();
  float top = uHmax + 0.55;
  // the liquid: march the heightfield inside its bounding cylinder
  float t0 = 0.0, t1 = min(tf, D * 2.5);
  float th = rd.y < -1e-4 ? (top - ro.y) / rd.y : 0.0;
  t0 = max(t0, th);
  bool hit = false;
  float t = t0, tPrev = t0;
  // (the last sample is always taken exactly at the plate: stepping past it used to skip the
  // liquid's thin edge in blocks of pixels, which showed as a stair-stepped rim)
  float near = 1e9, nearT = t0;   // closest miss, for soft silhouette coverage
  for (int i = 0; i < uSteps + uZero_; i++) {
    float tc = min(t, t1);
    vec3 p = ro + rd * tc;
    float dh = p.y - height(p.xz);
    bool onPool = dot(p.xz, p.xz) < (R + 0.12) * (R + 0.12);
    // only the liquid counts as a hit: the bare plate around it is shaded below
    if (dh < 0.0007 * tc && onPool) { hit = true; t = tc; break; }
    if (onPool && p.y > 0.002 && dh / tc < near) { near = dh / tc; nearT = tc; }
    if (tc >= t1) break;
    tPrev = tc;
    t = tc + max(dh * 0.3, 0.0012 * tc);
  }
  // a ray that only just missed the liquid's edge still covers part of its pixel
  float cover = hit ? 1.0 : 1.0 - smoothstep(0.0, gPix * 1.5, near);
  if (!hit && cover > 0.01) { hit = true; t = nearT; tPrev = nearT; }
  // what lies behind the liquid: the plate (with the liquid's contact shadow) or the backdrop
  if (tf < 1e8) {
    vec3 pp = ro + rd * tf;
    float r = length(pp.xz);
    // satin steel: the room's glow and a soft sheen from the key light, no mirror images
    float sheen = exp(-length(pp.xz - vec2(-0.9, -0.5) * R) * 1.2) * 0.12;
    vec3 plate = uBg * 0.95 + uGlow * 0.12 + uKey * sheen;
    float shadow = smoothstep(R * 1.1, R * 0.95, r);
    plate = mix(plate, uLiquid * 0.6 + uBg * 0.25, shadow * 0.6);
    float far = smoothstep(2.0, 6.0, tf - D * 0.6);
    col = mix(plate, col, far);
  }
  if (hit) {
    // refine between the last two samples
    float a = tPrev, b = t;
    for (int k = 0; k < 6; k++) { float m = 0.5 * (a + b); vec3 q = ro + rd * m; if (q.y - height(q.xz) > 0.0) a = m; else b = m; }
    t = b;
    vec3 p = ro + rd * t;
    float e = 0.0035;
    vec3 n = normalize(vec3(height(p.xz - vec2(e, 0.0)) - height(p.xz + vec2(e, 0.0)), 2.0 * e,
                            height(p.xz - vec2(0.0, e)) - height(p.xz + vec2(0.0, e))));
    vec3 v = -rd;
    float fres = 0.05 + 0.95 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    vec3 refl = envLight(reflect(rd, n));
    float diff = max(dot(n, normalize(vec3(-0.5, 0.8, 0.3))), 0.0);
    vec3 lc = uLiquid * (0.25 + 0.6 * diff) + refl * mix(0.22, 1.0, fres);
    // the liquid darkens where it meets the plate
    lc *= 0.55 + 0.45 * smoothstep(0.0, 0.05, p.y);
    col = mix(col, lc, cover);
  }
  return col / (1.0 + max(col - 0.8, 0.0) * 0.8);
}
void main() {
  vec2 sp = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  // two samples per pixel on a rotated grid: smooth silhouettes and spike edges
  vec2 px = vec2(dFdx(sp.x), dFdy(sp.y));
  gPix = abs(px.y) / 1.9;
  vec3 col;
  if (uSS > 1) col = 0.5 * (shade(sp + px * vec2(0.25, -0.25)) + shade(sp + px * vec2(-0.25, 0.25)));
  else col = shade(sp);
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // backdrop, liquid, key light, rim light, backdrop glow
  { id: 'studio', name: 'Studio', colors: ['#0c0b0a', '#0a0908', '#ffe6c8', '#9cbcff', '#2c241d'], dark: true },
  { id: 'gold', name: 'Gilded', colors: ['#0d0a06', '#241606', '#ffd28a', '#ff8c50', '#3a2812'], dark: true },
  { id: 'mercury', name: 'Mercury', colors: ['#0a0b0d', '#3a3e44', '#f2f5ff', '#9ad2ff', '#1e252c'], dark: true },
  { id: 'paper', name: 'Ink on paper', colors: ['#d9d1c3', '#0b0a09', '#fffaf0', '#8a7a62', '#efe9de'] },
  { id: 'oil', name: 'Oil', colors: ['#08070a', '#07060a', '#ffb3d6', '#6fe0cf', '#231a28'], dark: true },
];

class Ferrofluid implements ArtworkInstance {
  private p: Program;
  private sm = new Float32Array(SPEC_N);
  private bands = new Float32Array(NB);
  private pal = palettes[0];
  private yaw = 0.6;
  private rips = [-1, -1, -1, -1];
  private kickPrev = 0;
  private pulse = 0;
  private slow = 0;
  private drop: FerroSphere;
  constructor(private ctx: ArtContext) { this.p = ctx.program('ferrofluid', FRAG); this.drop = new FerroSphere(ctx); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; this.drop.setPalette(p); }
  render(f: Frame, out: Target) {
    const form0 = Math.round(f.params.form ?? 0);
    // Sphere and Molten: the drop held in the field (its own renderer)
    if (form0 >= 4) { this.drop.render({ ...f, params: { ...f.params, form: form0 === 4 ? 0 : 2 } }, out); return; }
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.05, 0.35);
    for (let i = 0; i < NB; i++) {
      const fk = (i / (NB - 1)) * (SPEC_N - 2);
      const k0 = Math.floor(fk), t = fk - k0;
      this.bands[i] = Math.min(1.2, (this.sm[k0] * (1 - t) + this.sm[k0 + 1] * t) * lively * 1.15);
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    // each kick: the spikes duck for a moment (the field pulses), and a ring wave runs outward
    this.pulse = kickHit ? Math.min(1, this.pulse + 0.5 * a.kick + 0.15) : this.pulse * Math.exp(-f.realDt / 0.2);
    if (kickHit) { const i = this.rips.findIndex((r) => r < 0); if (i >= 0) this.rips[i] = 0.02; }
    this.rips = this.rips.map((r) => (r < 0 ? r : r + f.dt * 1.1 > 1.7 ? -1 : r + f.dt * 1.1));
    this.slow += f.dt * (0.5 + 1.2 * a.energySlow) * f.motion;
    this.yaw += f.dt * (0.04 + 0.08 * a.energySlow * lively) * f.motion;
    const form = Math.round(f.params.form ?? 0);
    const hmax = (0.12 + 0.3 * (f.params.spikes ?? 0.5)) * (form === 2 ? 0.8 : 1);
    const zoom = (0.75 + 0.75 * (f.params.zoom ?? 0.5)) * (f.orbit.zoom ?? 1);
    const tilt = 0.28 + 0.75 * (f.params.tilt ?? 0.4) + 0.6 * f.orbit.pitch;
    const c = this.pal.colors.map(lin);
    this.p.use().f('uAspect', f.aspect).f('uTime', f.time).i('uForm', form)
      .f('uYaw', this.yaw + f.orbit.yaw).f('uTilt', Math.max(0.12, Math.min(1.35, tilt))).f('uZoom', zoom)
      .f('uPulse', this.pulse).f('uHmax', hmax).f('uSpace', form === 2 ? 0.1 : 0.088).f('uSlow', this.slow)
      .i('uSteps', this.ctx.preview ? 70 : this.ctx.tier >= 2 ? 130 : 90).i('uSS', this.ctx.preview || this.ctx.tier < 2 ? 1 : 2)
      .fv('uSpec', this.bands).f('uRip', this.rips[0], this.rips[1], this.rips[2], this.rips[3])
      .v3('uBg', c[0]).v3('uLiquid', c[1]).v3('uKey', c[2]).v3('uRim', c[3]).v3('uGlow', c[4]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const ferrofluid: ArtworkDef = {
  id: 'ferrofluid',
  name: 'Ferrofluid',
  collection: 'Form',
  blurb: 'Black magnetic liquid under studio lights, pulled up into spikes: a pool, a crown, a field, a mound, or a drop held in the field. Every ring of spikes is a band.',
  palettes,
  roles: ['Backdrop', 'Liquid', 'Key light', 'Rim light', 'Backdrop glow'],
  tint: 2,
  controls: [
    { id: 'form', label: 'Form', hint: 'The shape of the liquid', min: 0, max: 5, step: 1, default: 0, format: (v) => ['Pool', 'Crown', 'Field', 'Mound', 'Sphere', 'Molten'][Math.round(v)] ?? '' },
    { id: 'spikes', label: 'Spike height', hint: 'How far the spikes reach when their band plays', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'zoom', label: 'Zoom', hint: 'How close the camera sits', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
    { id: 'tilt', label: 'Elevation', hint: 'Look from the plate or from above', min: 0, max: 1, step: 0.01, default: 0.4, group: 'camera' },
  ],
  finish: { grain: 0.04, bloom: 0.06, vignette: 0.2, lift: [0.002, 0.002, 0.002], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Ferrofluid(ctx),
  drift: 0.5,
  draggable: true,
  variants: [
    { name: 'Pool', params: { form: 0, spikes: 0.55, zoom: 0.5, tilt: 0.4 }, palette: 'studio' },
    { name: 'Crown', params: { form: 1, spikes: 0.6, zoom: 0.5, tilt: 0.5 }, palette: 'gold' },
    { name: 'Field', params: { form: 2, spikes: 0.5, zoom: 0.55, tilt: 0.28 }, palette: 'mercury' },
    { name: 'Mound', params: { form: 3, spikes: 0.6, zoom: 0.5, tilt: 0.35 }, palette: 'oil' },
    { name: 'Ink on paper', params: { form: 0, spikes: 0.5, zoom: 0.5, tilt: 0.55 }, palette: 'paper' },
    { name: 'Low field', params: { form: 2, spikes: 0.7, zoom: 0.75, tilt: 0.12 }, palette: 'studio' },
    { name: 'Sphere', params: { form: 4, spikes: 0.5, zoom: 0.5, tilt: 0.4 }, palette: 'mercury' },
    { name: 'Molten', params: { form: 5, spikes: 0.7, zoom: 0.42, tilt: 0.4 }, palette: 'gold' },
  ],
};
