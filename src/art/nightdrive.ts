// Night Drive — a road at night toward a city whose skyline is the music.
// Each building is a band of the spectrum (bass in the middle, highs out to
// the edges): it rises with its band, and more of its windows light up the
// louder it plays. Every beat sends a streetlamp past you; loudness is speed.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const MAXL = 10;

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uScroll;
uniform float uSpec[${SPEC_N}];
uniform float uLamp[${MAXL}];   // lamp distances (0 = none)
uniform vec3 uSkyHi, uSkyLo, uMoon, uCity, uLight, uRoad;
float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)} - 0.001;
  int i = int(fx);
  return mix(uSpec[i], uSpec[min(i + 1, ${SPEC_N - 1})], fx - float(i));
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float cx = uAspect * 0.5;
  float hz = 0.4;
  vec3 col;
  if (p.y >= hz) {
    // sky: a faded dusk, a pale moon low behind the city
    float t = (p.y - hz) / (1.0 - hz);
    col = mix(uSkyLo, uSkyHi, pow(t, 0.6));
    vec2 mc = vec2(cx + uAspect * 0.12, hz + 0.24);
    float md = length(p - mc);
    col = mix(col, uMoon, smoothstep(0.072, 0.069, md));
    col += uMoon * exp(-max(md - 0.07, 0.0) * 14.0) * 0.12;
    vec2 sp = p * 220.0;
    col += step(0.998, hash12(floor(sp))) * (1.0 - smoothstep(0.05, 0.4, length(fract(sp) - 0.5))) * 0.4 * smoothstep(0.3, 0.9, t);
    // the skyline: one building per band, mirrored about the road
    float bw = uAspect / 56.0;
    float ci = floor((p.x - cx) / bw + 0.5);
    float bx = ci * bw;
    float m = clamp(abs(bx) / (uAspect * 0.5), 0.0, 1.0);
    float v = spec(pow(m, 1.15));
    float seed = hash12(vec2(ci, 7.0));
    float hgt = (0.02 + 0.03 * seed) + v * (0.26 - 0.1 * m) * (0.75 + 0.5 * seed);
    float top = hz + hgt;
    float inX = smoothstep(0.0, 0.0012, bw * 0.5 - abs(p.x - cx - bx) - bw * 0.06);
    if (p.y < top && inX > 0.0) {
      // haze makes the far city lighter at its foot
      vec3 b = mix(uCity, uSkyLo, 0.25 * (1.0 - (p.y - hz) / 0.3));
      // windows: a grid; more come on the louder the band plays
      vec2 wg = vec2((p.x - cx - bx) / bw * 5.0, (p.y - hz) * 240.0);
      vec2 wc = floor(wg), wf = fract(wg);
      float win = step(0.25, wf.x) * step(wf.x, 0.75) * step(0.3, wf.y) * step(wf.y, 0.75) * step(abs(wc.x), 1.6);
      float lit = step(hash12(wc + vec2(ci * 13.1, seed * 91.0)), 0.04 + 0.9 * v * v);
      b = mix(b, uLight * (0.7 + 0.3 * hash12(wc + ci)), win * lit * 0.9);
      col = mix(col, b, inX);
    }
    // a warm glow over the city, brighter where it's loud
    col += uLight * 0.05 * exp(-(p.y - hz) * 14.0) * (0.5 + spec(abs(p.x - cx) / (uAspect * 0.5)));
  } else {
    // ground: a road running to the horizon
    float d = hz - p.y;
    float z = 0.09 / d;
    float wx = (p.x - cx) * z;
    vec3 g = mix(uRoad * 0.6, uSkyLo * 0.35, exp(-d * 18.0));
    float road = step(abs(wx), 0.55);
    vec3 asphalt = uRoad * (0.9 + 0.1 * hash12(floor(vec2(wx * 300.0, z * 80.0))));
    col = mix(g, asphalt, road);
    float fw = fwidth(wx) * 1.5;
    // painted lines: dashes down the middle, solid at the edges
    float dash = step(0.55, fract(z * 0.9 + uScroll));
    float mid = smoothstep(fw + 0.007, 0.007, abs(wx)) * dash;
    float edge = smoothstep(fw + 0.01, 0.01, abs(abs(wx) - 0.52));
    col = mix(col, uMoon * 0.75, (mid + edge) * exp(-z * 0.08));
    // streetlamps: pools of light on the road
    for (int i = 0; i < ${MAXL} + uZero_; i++) {
      float lz = uLamp[i];
      if (lz <= 0.0) continue;
      float fa = smoothstep(12.0, 8.5, lz);
      for (int s = 0; s < 2; s++) {
        float sx = s == 0 ? -0.85 : 0.85;
        // a pool of light of fixed size on the road under each lamp
        vec2 dd = vec2((wx - sx * 0.62) * 5.0, (z - lz) * 2.2);
        col += uLight * 0.14 * fa * exp(-dot(dd, dd)) * exp(-lz * 0.06);
      }
    }
    // the city's glow reflected on the wet road
    float refl = spec(abs(p.x - cx) / (uAspect * 0.5));
    col += uLight * 0.06 * refl * exp(-d * 10.0) * road;
    col = mix(col, uSkyLo * 0.5, exp(-d * 60.0) * 0.6);
  }
  // lamp posts and their lamps, drawn over everything
  for (int i = 0; i < ${MAXL} + uZero_; i++) {
    float lz = uLamp[i];
    if (lz <= 0.0) continue;
    float fa = smoothstep(12.0, 8.5, lz);
    for (int s = 0; s < 2; s++) {
      float sx = s == 0 ? -0.85 : 0.85;
      // a ground point (X, z) projects to (cx + X / z, hz - 0.09 / z)
      float px = cx + sx / lz;
      float baseY = hz - 0.09 / lz;
      float topY = baseY + 0.36 / lz;
      float w = 0.006 / lz + 0.0006;
      float pole = step(abs(p.x - px), w) * step(baseY, p.y) * step(p.y, topY);
      col = mix(col, uCity * 0.6, pole * 0.9 * fa);
      vec2 lp = vec2(cx + sx * 0.66 / lz, topY);
      // the arm reaching over the road
      float arm = step(min(px, lp.x), p.x) * step(p.x, max(px, lp.x)) * step(abs(p.y - topY), w * 0.7);
      col = mix(col, uCity * 0.6, arm * 0.9 * fa);
      float r = length(p - lp);
      col += uLight * fa * (smoothstep(0.006 / lz + 0.002, 0.0, r) * 0.55 + exp(-r * lz * 18.0) * 0.07);
    }
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // sky high, sky low, moon/paint, city, lights, road
  { id: 'dusk', name: 'Dusk', colors: ['#1d1a33', '#c77d7a', '#f4e3c4', '#16131f', '#ffc27a', '#141219'], dark: true },
  { id: 'neon', name: 'Late', colors: ['#0b0b1a', '#3a2550', '#e6dcff', '#0c0a14', '#ff8fd0', '#0c0b12'], dark: true },
  { id: 'teal', name: 'Teal', colors: ['#0c2228', '#5e8f8a', '#efe6c8', '#0b1517', '#ffd58f', '#0d1416'], dark: true },
  { id: 'mono', name: 'Mono', colors: ['#141414', '#6b6863', '#ece7dc', '#0f0f0f', '#f3ead6', '#111111'], dark: true },
];

class NightDrive implements ArtworkInstance {
  private p: Program;
  private sm = new Float32Array(SPEC_N);
  private lamps = new Float32Array(MAXL);
  private scroll = 0;
  private kickPrev = 0;
  private pal = palettes[0];
  constructor(private ctx: ArtContext) { this.p = ctx.program('nightdrive', FRAG); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.04, 0.2);
    // loudness is speed; silence lets the car coast nearly to a stop
    const speed = (0.6 + 9 * a.energyFast * lively) * (0.5 + (f.params.speed ?? 0.5)) * f.motion;
    this.scroll += f.dt * speed * 0.6 * 0.09;
    // every beat a lamp appears far ahead
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) {
      const free = this.lamps.findIndex((z) => z <= 0);
      if (free >= 0) this.lamps[free] = 12;
    }
    for (let i = 0; i < MAXL; i++) {
      if (this.lamps[i] <= 0) continue;
      this.lamps[i] -= f.dt * speed * 0.6;
      if (this.lamps[i] < 0.08) this.lamps[i] = 0;  // gone past the camera, well off screen
    }
    const c = this.pal.colors.map(lin);
    this.p.use().f('uAspect', f.aspect).f('uTime', f.time).f('uScroll', this.scroll / 0.09 * 0.6)
      .fv('uSpec', this.sm).fv('uLamp', this.lamps)
      .v3('uSkyHi', c[0]).v3('uSkyLo', c[1]).v3('uMoon', c[2]).v3('uCity', c[3]).v3('uLight', c[4]).v3('uRoad', c[5]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const nightdrive: ArtworkDef = {
  id: 'nightdrive',
  name: 'Night Drive',
  collection: 'Landscape',
  blurb: 'A road toward a city whose skyline is the spectrum. Louder bands light more windows; every beat a lamp goes by.',
  palettes,
  roles: ['Sky high', 'Sky low', 'Moon', 'City', 'Lights', 'Road'],
  tint: 4,
  controls: [
    { id: 'speed', label: 'Speed', hint: 'How fast you drive', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.06, bloom: 0.08, vignette: 0.22, lift: [0.006, 0.004, 0.008], gain: [1, 0.98, 0.95], gamma: 1, saturation: 0.92 },
  ambientFps: 30,
  create: (ctx) => new NightDrive(ctx),
};
