// Night Drive — a cinematic midnight expressway winding toward a skyline
// sculpted by the spectrum. Smooth parabolic curves, wet rain-slicked asphalt
// reflecting overhead sodium lamps and distant towers, and long-exposure
// expressway light ribbons curving cleanly along the lanes.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const MAXL = 10;

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uScroll;
uniform float uSpec[${SPEC_N}];
uniform float uLamp[${MAXL}];   // lamp distances (0 = none)
uniform vec4 uCar[6];          // lane X, distance z, kind (0 tail ribbon, 1 oncoming ribbon), alpha
uniform float uInvH;
uniform float uCurve;          // smooth parabolic road curvature
uniform vec2 uPlane;           // aircraft crossing high sky (x, blink)
uniform vec3 uSkyHi, uSkyLo, uMoon, uCity, uLight, uRoad;

// True parabolic highway curve (zero kink near viewer, sweeping gracefully toward horizon)
float bend(float z) { return uCurve * 0.0042 * z * z; }

float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)};
  int i = min(int(fx), ${SPEC_N - 2});
  return mix(uSpec[i], uSpec[i + 1], clamp(fx - float(i), 0.0, 1.0));
}

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float cx = uAspect * 0.5;
  float hz = 0.41;
  vec3 col;

  if (p.y >= hz) {
    // Moody midnight sky, low veiled moon, drifting clouds
    float t = clamp((p.y - hz) / (1.0 - hz), 0.0, 1.0);
    col = mix(uSkyLo, uSkyHi, pow(max(t, 1e-4), 0.62));
    vec2 mc = vec2(cx + uAspect * 0.14, hz + 0.26);
    float md = length(p - mc);
    col = mix(col, uMoon, smoothstep(0.068, 0.065, md));
    col += uMoon * exp(-max(md - 0.065, 0.0) * 12.0) * 0.14;

    float cl = smoothstep(0.48, 0.78, fbm(vec2(p.x * 2.1 - uTime * 0.015, p.y * 8.5), 4)) * smoothstep(hz + 0.06, hz + 0.3, p.y);
    col = mix(col, mix(uSkyLo, uMoon, 0.25 + 0.55 * exp(-md * 7.5)), cl * 0.46);

    vec2 ap = vec2(uPlane.x, hz + 0.46);
    col += vec3(1.0) * exp(-length(p - ap) * 850.0) * 0.8 + vec3(1.0, 0.2, 0.15) * exp(-length(p - ap - vec2(0.006, 0.0)) * 680.0) * uPlane.y;

    vec2 sp = p * 220.0;
    col += step(0.998, hash12(floor(sp))) * (1.0 - smoothstep(0.05, 0.4, length(fract(sp) - 0.5))) * 0.42 * smoothstep(0.28, 0.9, t);

    // Spectrum-sculpted distant skyline anchored at the road's vanishing curve
    float bw = uAspect / 54.0;
    float sx0 = cx + bend(11.0);
    float ci = floor((p.x - sx0) / bw + 0.5);
    float bx = ci * bw;
    float m = clamp(abs(bx) / (uAspect * 0.5), 0.0, 1.0);
    float v = spec(pow(max(m, 1e-4), 1.15));
    float seed = hash12(vec2(ci, 7.0));
    float hgt = (0.024 + 0.036 * seed) + v * (0.27 - 0.09 * m) * (0.75 + 0.5 * seed);
    float top = hz + hgt;
    float inX = smoothstep(0.0, 0.0014, bw * 0.5 - abs(p.x - sx0 - bx) - bw * 0.06);

    float tall = step(0.18, hgt);
    col += vec3(1.0, 0.18, 0.12) * tall * exp(-length(p - vec2(sx0 + bx, top + 0.004)) * 850.0) * step(0.5, fract(uTime * 0.45 + seed));

    if (p.y < top && inX > 0.0) {
      vec3 b = mix(uCity, uSkyLo, 0.28 * (1.0 - (p.y - hz) / 0.3));
      vec2 wg = vec2((p.x - sx0 - bx) / bw * 5.0, (p.y - hz) * 230.0);
      vec2 wc = floor(wg), wf = fract(wg);
      float win = step(0.24, wf.x) * step(wf.x, 0.76) * step(0.30, wf.y) * step(wf.y, 0.74) * step(abs(wc.x), 1.6);
      float lit = step(hash12(wc + vec2(ci * 13.1, seed * 91.0)), 0.04 + 0.92 * v * v);
      b = mix(b, uLight * (0.72 + 0.28 * hash12(wc + ci)), win * lit * 0.92);
      col = mix(col, b, inX);
    }
    // Warm urban sky-glow rising behind the city
    col += uLight * 0.065 * exp(-(p.y - hz) * 13.0) * (0.45 + spec(clamp(abs(p.x - sx0) / (uAspect * 0.5), 0.0, 1.0)));
  } else {
    // Rain-slicked wet midnight expressway with parabolic curvature & reflections
    float d = max(hz - p.y, 1e-4);
    float z = 0.095 / d;
    float wx = (p.x - cx - bend(z)) * z;
    vec3 verge = mix(uRoad * 0.55, uSkyLo * 0.3, exp(-d * 16.0));
    float road = smoothstep(0.62, 0.56, abs(wx));
    // Subtle wet asphalt micro-grain
    float wetNoise = vnoise(vec2(wx * 45.0, z * 12.0 + uScroll * 2.0));
    vec3 asphalt = uRoad * (0.78 + 0.24 * wetNoise);
    col = mix(verge, asphalt, road);

    float fw = max(fwidth(wx) * 1.4, 0.002);
    // Painted dashed center lane + crisp outer shoulder lines
    float dash = smoothstep(0.48, 0.54, fract(z * 0.85 + uScroll));
    float mid = smoothstep(fw + 0.008, 0.006, abs(wx)) * dash;
    float edge = smoothstep(fw + 0.011, 0.008, abs(abs(wx) - 0.54));
    col = mix(col, uMoon * 0.72, (mid + edge) * exp(-z * 0.085));

    // Guardrail cat's-eye reflectors rhythmically gliding past along both shoulders
    float refPhase = fract(z * 0.55 + uScroll * (0.55 / 0.85));
    float refDot = smoothstep(0.08, 0.02, abs(refPhase - 0.5)) * smoothstep(0.035, 0.01, abs(abs(wx) - 0.62));
    col += uLight * refDot * 0.35 * exp(-z * 0.14);

    // Overhead sodium lamp pools reflected broadly in the wet asphalt
    for (int i = 0; i < ${MAXL} + uZero_; i++) {
      float lz = uLamp[i];
      if (lz <= 0.0) continue;
      float fa = smoothstep(13.0, 8.0, lz);
      for (int s = 0; s < 2; s++) {
        float sx = s == 0 ? -0.82 : 0.82;
        vec2 dd = vec2((wx - sx * 0.55) * 3.6, (z - lz) * 1.6);
        col += uLight * (0.16 + 0.08 * wetNoise) * fa * exp(-dot(dd, dd)) * exp(-lz * 0.055) * road;
      }
    }

    // Wet-road specular shimmer of the distant spectrum city skyline
    float sx0 = cx + bend(11.0);
    float refl = spec(clamp(abs(p.x - sx0) / (uAspect * 0.5), 0.0, 1.0));
    col += uLight * (0.07 + 0.06 * wetNoise) * refl * exp(-d * 9.0) * road;
    col = mix(col, mix(uSkyLo, uLight, 0.18) * 0.52, exp(-d * 48.0) * 0.68);
  }

  // Cars, seen from behind (taillights) or coming toward us (headlamps). Drawn in each car's own
  // units (1 unit = the car's scale at its distance), with smooth anti-aliased shapes.
  for (int i = 0; i < 6 + uZero_; i++) {
    vec4 C = uCar[i];
    if (C.w <= 0.0) continue;
    float cz = C.y;
    float carX = cx + C.x / cz + bend(cz);
    float baseY = hz - 0.095 / cz;
    float distFade = C.w * smoothstep(14.5, 9.5, cz) * smoothstep(0.65, 1.4, cz);
    if (distFade <= 0.001) continue;
    vec2 q = vec2(p.x - carX, p.y - baseY) * cz;          // car-local
    if (abs(q.x) > 0.4 || q.y > 0.3 || q.y < -0.45) continue;
    float aa = 1.2 * cz * uInvH;   // one pixel in car units
    bool tail = C.z < 0.5;
    // contact shadow on the wet road
    float sh = length(q / vec2(0.16, 0.014)) - 1.0;
    col *= 1.0 - 0.55 * distFade * (1.0 - smoothstep(-0.4, 0.3, sh));
    // tyres just visible under the body
    vec2 tq = vec2(abs(q.x) - 0.094, q.y - 0.012);
    float tyre = length(max(abs(tq) - vec2(0.02, 0.012), 0.0)) - 0.004;
    // lower body: a rounded box, a little narrower at the top
    float wB = 0.126 - 0.008 * clamp(q.y / 0.06, 0.0, 1.0);
    vec2 bq = vec2(abs(q.x) - wB + 0.014, q.y - 0.04);
    float body = length(max(vec2(bq.x, abs(bq.y) - 0.024), 0.0)) - 0.014;
    // cabin: a trapezoid sloping in toward the roof
    float ct = clamp((q.y - 0.064) / 0.042, 0.0, 1.0);
    float cabin = max(abs(q.y - 0.085) - 0.021, abs(q.x) - mix(0.1, 0.07, ct));
    float glass = max(abs(q.y - 0.086) - 0.015, abs(q.x) - mix(0.088, 0.064, clamp((q.y - 0.071) / 0.03, 0.0, 1.0)));
    float car = min(min(body, cabin), tyre);
    vec3 paint = uCity * 0.5 + uMoon * 0.05 * smoothstep(0.03, 0.06, q.y);
    vec3 carCol = tyre < 0.0 ? uCity * 0.25 : paint;
    // the rear (or front) glass catches the sky and city glow
    carCol = mix(carCol, mix(uSkyLo, uLight, 0.12) * 0.42 + uMoon * 0.04, 1.0 - smoothstep(-aa, aa, glass));
    // a cool rim along the roof
    carCol += uMoon * 0.16 * (1.0 - smoothstep(0.0, 0.004, abs(q.y - 0.106))) * step(abs(q.x), 0.07);
    col = mix(col, carCol, (1.0 - smoothstep(-aa, aa, car)) * 0.95 * distFade);
    vec3 lc = tail ? vec3(1.0, 0.13, 0.09) : vec3(1.0, 0.93, 0.8);
    float glow = 0.0, core = 0.0;
    if (tail) {
      // light bars across each corner and a small high brake light
      vec2 lq = vec2(abs(q.x) - 0.09, q.y - 0.05);
      float bar = length(max(abs(lq) - vec2(0.028, 0.0045), 0.0));
      core = 1.0 - smoothstep(0.0, aa * 1.5, bar);
      glow = exp(-bar * 55.0) * 0.55;
      float brake = length(max(abs(q - vec2(0.0, 0.103)) - vec2(0.018, 0.002), 0.0));
      core = max(core, (1.0 - smoothstep(0.0, aa * 1.5, brake)) * 0.8);
    } else {
      // headlamps, with a soft horizontal glare
      vec2 hq = vec2(abs(q.x) - 0.085, q.y - 0.046);
      float hl = length(hq / vec2(1.0, 0.7)) - 0.012;
      core = 1.0 - smoothstep(0.0, aa * 1.5, hl);
      glow = exp(-max(hl, 0.0) * 30.0) * 0.6 + exp(-abs(q.y - 0.046) * 90.0 - abs(q.x) * 6.0) * 0.25;
    }
    col += lc * distFade * (core * 1.4 + glow);
    // their reflections run down the wet road
    if (q.y < 0.0) {
      float lx = abs(abs(q.x) - (tail ? 0.09 : 0.085));
      col += lc * distFade * (tail ? 0.16 : 0.22) * exp(-lx * 70.0) * exp(q.y * (tail ? 5.0 : 3.0));
    }
  }

  // Street lamps: tapered poles, an arm curving out over the road, a lamp head and a faint cone
  for (int i = 0; i < ${MAXL} + uZero_; i++) {
    float lz = uLamp[i];
    if (lz <= 0.0) continue;
    float fa = smoothstep(13.0, 8.0, lz) * smoothstep(0.32, 0.9, lz);
    for (int s = 0; s < 2; s++) {
      float sx = s == 0 ? -0.88 : 0.88;
      float sgn = s == 0 ? 1.0 : -1.0;                     // the arm reaches toward the road
      vec2 base = vec2(cx + sx / lz + bend(lz), hz - 0.095 / lz);
      vec2 q = (p - base) * lz;                            // lamp-local units
      if (abs(q.x) > 0.5 || q.y < -0.02 || q.y > 0.48) continue;
      float aa = 1.2 * lz * uInvH;
      // pole, slimmer toward the top
      float pole = abs(q.x) - mix(0.0075, 0.0045, clamp(q.y / 0.38, 0.0, 1.0));
      pole = max(pole, max(-q.y, q.y - 0.38));
      // arm: a gentle curve from the pole top out over the road
      float ax = q.x * sgn;
      float t = clamp(ax / 0.26, 0.0, 1.0);
      float ay = 0.38 + 0.035 * sin(t * 3.14159) * (1.0 - t * 0.4);
      float arm = max(abs(q.y - ay) - 0.004, max(-ax, ax - 0.26));
      // the lamp head: a slim capsule hanging at the arm's end, lit underneath
      vec2 hq = vec2(ax - 0.26, q.y - 0.372);
      float head = length(max(abs(hq) - vec2(0.03, 0.004), 0.0)) - 0.006;
      float m = 1.0 - smoothstep(-aa, aa, min(min(pole, arm), head));
      col = mix(col, uCity * 0.5, m * 0.9 * fa);
      float lens = 1.0 - smoothstep(-aa, aa, max(abs(hq.y + 0.008) - 0.003, abs(hq.x) - 0.026));
      col += uLight * fa * (lens * 1.3 + exp(-length(hq * vec2(0.7, 1.4)) * 32.0) * 0.32);
      // a faint cone of light falling toward the road
      float below = 0.364 - q.y;
      if (below > 0.0) {
        float spread = 0.03 + below * 0.42;
        col += uLight * fa * 0.05 * exp(-abs(hq.x) / spread) * exp(-below * 2.2);
      }
    }
  }
  col = col / (1.0 + max(col - 0.85, 0.0) * 0.65);
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // sky high, sky low, moon/paint, city, lights, road
  { id: 'dusk', name: 'Dusk', colors: ['#1d1a33', '#c77d7a', '#f4e3c4', '#16131f', '#ffc27a', '#141219'], dark: true },
  { id: 'neon', name: 'Midnight', colors: ['#0b0b1a', '#3a2550', '#e6dcff', '#0c0a14', '#ff8fd0', '#0c0b12'], dark: true },
  { id: 'teal', name: 'Rain', colors: ['#0c2228', '#5e8f8a', '#efe6c8', '#0b1517', '#ffd58f', '#0d1416'], dark: true },
  { id: 'mono', name: 'Noir', colors: ['#141414', '#6b6863', '#ece7dc', '#0f0f0f', '#f3ead6', '#111111'], dark: true },
];

class NightDrive implements ArtworkInstance {
  private p: Program;
  private sm = new Float32Array(SPEC_N);
  private lamps = new Float32Array(MAXL);
  private cars = new Float32Array(24);
  private curve = 0; private curveT = 0; private curveNext = 6;
  private plane = -1; private planeNext = 18;
  private carT = 0.5;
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
    const speed = (0.9 + 8.5 * a.energyFast * lively) * (0.5 + (f.params.speed ?? 0.5)) * f.motion;
    this.scroll += f.dt * speed * 0.55 * 0.09;

    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) {
      const free = this.lamps.findIndex((z) => z <= 0);
      if (free >= 0) this.lamps[free] = 13;
    }
    for (let i = 0; i < MAXL; i++) {
      if (this.lamps[i] <= 0) continue;
      this.lamps[i] -= f.dt * speed * 0.55;
      if (this.lamps[i] < 0.08) this.lamps[i] = 0;
    }

    this.curveNext -= f.dt;
    if (this.curveNext <= 0) {
      this.curveT = (Math.random() * 2 - 1) * (f.params.bends ?? 0.6);
      this.curveNext = 9 + Math.random() * 12;
    }
    this.curve += (this.curveT - this.curve) * (1 - Math.exp(-f.dt / 3.8));

    // Smooth expressway traffic ribbons
    const traffic = f.params.traffic ?? 0.55;
    if (traffic > 0.02) {
      this.carT -= f.dt * (0.22 + 0.85 * a.energySlow) * traffic * 1.8;
      if (this.carT <= 0) {
        this.carT = 1.4 + Math.random() * 1.8;
        const oncoming = Math.random() < 0.55;
        for (let i = 0; i < 6; i++) if (this.cars[i * 4 + 3] <= 0) {
          this.cars.set(oncoming ? [-0.28, 13.5, 1, 0.01] : [0.27, 1.8, 0, 0.01], i * 4);
          break;
        }
      }
    }
    for (let i = 0; i < 6; i++) {
      const o = i * 4;
      if (this.cars[o + 3] <= 0) continue;
      const oncoming = this.cars[o + 2] > 0.5;
      this.cars[o + 1] += f.dt * (oncoming ? -(speed * 0.55 + 2.4) : 1.15 + 0.35 * Math.sin(i));
      const z = this.cars[o + 1];
      this.cars[o + 3] = Math.min(1, this.cars[o + 3] + f.dt * 0.9) * (oncoming ? Math.min(1, (z - 0.25) * 2) : Math.min(1, (15 - z) / 3.5));
      if (z < 0.25 || z > 15) this.cars[o + 3] = 0;
    }

    this.planeNext -= f.dt;
    if (this.planeNext <= 0 && this.plane < 0) { this.plane = 0; this.planeNext = 38 + Math.random() * 38; }
    if (this.plane >= 0) { this.plane += f.dt * 0.025; if (this.plane > 1.1) this.plane = -1; }

    const c = this.pal.colors.map(lin);
    this.p.use().f('uInvH', 1 / Math.max(1, f.height)).v4('uCar', this.cars).f('uCurve', this.curve)
      .f('uPlane', this.plane < 0 ? -10 : this.plane * f.aspect * 1.2 - 0.1, this.plane >= 0 && (f.time % 1.4) < 0.15 ? 1 : 0)
      .f('uAspect', f.aspect).f('uTime', f.time).f('uScroll', this.scroll / 0.09 * 0.6)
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
  blurb: 'A rain-slicked midnight expressway winding toward a spectrum skyline, with long-exposure taillight ribbons and sodium lamps gliding past on the beat.',
  palettes,
  roles: ['Sky high', 'Sky low', 'Moon', 'City', 'Lights', 'Road'],
  tint: 4,
  controls: [
    { id: 'speed', label: 'Speed', hint: 'How fast you cruise down the expressway', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'traffic', label: 'Traffic', hint: 'Distant cars ahead and oncoming along the highway', min: 0, max: 1, step: 0.01, default: 0.35 },
    { id: 'bends', label: 'Curves', hint: 'How smoothly the highway bends toward the skyline', min: 0, max: 1, step: 0.01, default: 0.6, group: 'camera' },
  ],
  finish: { grain: 0.06, bloom: 0.08, vignette: 0.22, lift: [0.006, 0.004, 0.008], gain: [1, 0.98, 0.95], gamma: 1, saturation: 0.92 },
  ambientFps: 30,
  create: (ctx) => new NightDrive(ctx),
  variants: [
    { name: 'Empty Dusk', params: { speed: 0.5, traffic: 0.0, bends: 0.6 }, palette: 'dusk' },
    { name: 'Midnight Traffic', params: { speed: 0.72, traffic: 0.7, bends: 0.65 }, palette: 'neon' },
    { name: 'Rain Curves', params: { speed: 0.55, traffic: 0.35, bends: 1.0 }, palette: 'teal' },
    { name: 'Lonely Noir', params: { speed: 0.45, traffic: 0.0, bends: 0.35 }, palette: 'mono' },
  ],
};
