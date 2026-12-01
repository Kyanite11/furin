// Rings — a ringed gas giant whose rings are the spectrum: bass on the inner
// ringlets, treble on the outer. Beats send density waves rippling outward;
// two shepherd moons orbit through the plane; the planet casts a shadow across
// its rings while the rings cast a fine shadow across its banded atmosphere.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const MAXW = 6;

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uTilt, uSpin, uZoom, uRoll, uAzim;
uniform vec2 uPan;
uniform vec4 uMoons;   // moon1 (angle, orbitR), moon2 (angle, orbitR)
uniform float uSpec[${SPEC_N}];
uniform float uWave[${MAXW}];   // radius of each traveling wave (0 = none)
uniform vec3 uSpace, uPlanet, uBand, uRingLo, uRingHi, uSun;

float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)};
  int i = min(int(fx), ${SPEC_N - 2});
  float t = clamp(fx - float(i), 0.0, 1.0);
  return mix(uSpec[i], uSpec[i + 1], t * t * (3.0 - 2.0 * t));
}

// rings in their own plane: r in planet radii; returns color (rgb) and opacity (a)
vec4 ringAt(float r, float az) {
  float r0 = 1.32, r1 = 2.62;
  if (r < r0 || r > r1) return vec4(0.0);
  float u = (r - r0) / (r1 - r0);                 // 0 inner (bass) .. 1 outer (treble)
  float v = spec(u);
  // fine ringlets, subtle azimuthal ice glint, and Cassini-style divisions
  float fine = 0.52 + 0.48 * vnoise(vec2(r * 92.0, 1.7)) * vnoise(vec2(r * 24.0, 4.1));
  float shimmer = 0.88 + 0.12 * sin(az * 6.0 + r * 14.0 - uSpin * 4.0);
  float gap = smoothstep(0.0, 0.015, abs(u - 0.62)) * smoothstep(0.0, 0.008, abs(u - 0.31));
  float edge = smoothstep(0.0, 0.025, u) * smoothstep(1.0, 0.96, u);
  // density waves from the beat
  float w = 0.0;
  for (int i = 0; i < ${MAXW}; i++) {
    float wr = uWave[i];
    if (wr <= 0.0) continue;
    float d = r - wr;
    w += exp(-d * d * 250.0) * (0.65 + 0.35 * sin(d * 110.0)) * smoothstep(r1 + 0.2, r0, wr);
  }
  float dens = fine * shimmer * gap * edge * (0.14 + 1.45 * v * v + 0.85 * w);
  vec3 col = mix(uRingLo, uRingHi, u) * (0.34 + 1.35 * v) + uSun * w * 0.48;
  return vec4(col * dens, clamp(dens * 1.4, 0.0, 0.95));
}

// Render one sunlit orbiting shepherd moon using true continuous 3D coordinates (zero plane-crossing pop)
vec3 drawMoon(vec3 col, vec2 q, float ang, float orbitR, float mRad, float sinT, float cosT, vec3 L, float frontPass) {
  float mx = cos(ang) * orbitR;
  float sy = sin(ang) * orbitR;
  float my = sy * sinT;
  float mz = sy * cosT; // positive = toward viewer (in front of planet), negative = behind planet
  float isFront = mz >= 0.0 ? 1.0 : 0.0;
  if (abs(isFront - frontPass) > 0.5) return col;
  vec2 mp = vec2(mx, my);
  vec2 dq = (q - mp) / mRad;
  float md = length(dq);
  // Subtle distance-scaled atmospheric halo
  col += uSun * exp(-md * 2.6) * 0.055;
  if (md < 1.0) {
    float zSphere = sqrt(max(1.0 - md * md, 0.0));
    vec3 mn = vec3(dq, zSphere);
    float lam = max(dot(mn, L), 0.0);
    float limb = smoothstep(1.0, 0.80, md);
    vec3 mc = mix(uPlanet, uSun, 0.45) * (0.06 + 1.18 * lam);
    col = mix(col, mc, limb);
  }
  return col;
}

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 c = vec2(uAspect * 0.5, 0.5) + uPan;
  float R = 0.20 * uZoom;
  vec2 q = (p - c) / R;                          // in planet radii
  float cr = cos(uRoll), sr = sin(uRoll);
  q = mat2(cr, -sr, sr, cr) * q;

  // Deep space backdrop with gentle parallax starfield & distant nebula wash
  vec3 col = uSpace;
  vec2 sp1 = (p - uPan * 0.45 + vec2(uAzim * 0.06, 0.0)) * 280.0;
  vec2 sp2 = (p - uPan * 0.2 + vec2(uAzim * 0.025, 0.0)) * 130.0;
  float s1 = step(0.998, hash12(floor(sp1))) * (1.0 - smoothstep(0.05, 0.35, length(fract(sp1) - 0.5)));
  float s2 = step(0.9986, hash12(floor(sp2) + 31.0)) * (1.0 - smoothstep(0.04, 0.3, length(fract(sp2) - 0.5)));
  col += vec3(0.95, 0.94, 1.0) * (s1 * 0.5 + s2 * 0.85);
  col += mix(uBand, uRingHi, 0.4) * 0.045 * exp(-length(q) * 0.48);

  // Orbiting sun light shifts subtly with camera azimuth so 3D rotation is unmistakably felt
  vec3 L = normalize(vec3(-0.76 * cos(uAzim * 0.35) - 0.25 * sin(uAzim * 0.35), 0.42, 0.55));
  vec2 sunDir = normalize(L.xy);

  // Ring plane coordinates: smooth continuous plane crossing with glowing edge-on knife-edge
  float sinT = sin(uTilt);
  float cosT = cos(uTilt);
  float st = (sinT >= 0.0 ? 1.0 : -1.0) * max(abs(sinT), 0.024);
  vec2 rp = vec2(q.x, q.y / st);
  float r = length(rp);
  float az = atan(rp.y, rp.x) + uAzim;
  vec4 ring = ringAt(r, az);
  float edgeFade = smoothstep(0.014, 0.055, abs(sinT));
  ring.a *= edgeFade;

  // Planet's shadow cast across the rings
  float along = dot(rp, -sunDir);
  float perp = abs(rp.x * sunDir.y - rp.y * sunDir.x);
  float inShadow = step(0.0, along) * (1.0 - smoothstep(0.96, 1.04, perp));
  ring.rgb *= 1.0 - 0.86 * inShadow;
  bool front = (q.y * sinT) < 0.0;

  // 1. Back half of the ring, then back-hemisphere moons (behind the planet)
  if (!front) col = mix(col, ring.rgb / max(ring.a, 1e-3), ring.a);
  col = drawMoon(col, q, uMoons.x, uMoons.y, 0.075, sinT, cosT, L, 0.0);
  col = drawMoon(col, q, uMoons.z, uMoons.w, 0.052, sinT, cosT, L, 0.0);

  // 2. The planet sphere: cloud bands, ring shadow on clouds, and sunlit atmospheric rim
  float pd = length(q);
  float halo = exp(-max(pd - 0.98, 0.0) * 14.0) * max(dot(normalize(q + 1e-5), L.xy), 0.0);
  col += mix(uRingHi, uSun, 0.4) * halo * 0.22;

  if (pd < 1.0) {
    float z = sqrt(max(1.0 - pd * pd, 0.0));
    vec3 n = vec3(q, z);
    float lam = max(dot(n, L), 0.0);
    float lon = atan(q.x, z) + uSpin + uAzim * 0.85;
    float lat = q.y + 0.045 * sin(lon * 3.0) + 0.02 * cos(lon * 7.0 - uSpin * 1.5);
    float turb = vnoise(vec2(lon * 2.6, lat * 9.0)) * 1.6 + vnoise(vec2(lon * 6.0 - uSpin, lat * 18.0)) * 0.5;
    float bands = 0.5 + 0.5 * sin(lat * 17.0 + turb);
    vec3 surf = mix(uPlanet, uBand, bands * 0.62);

    // Smooth continuous ring shadow cast across the planet's sunlit hemisphere
    float ringY = q.y + 0.28 * sinT;
    float shadowBand = smoothstep(0.0, 0.085, abs(ringY)) * 0.48 + 0.52;
    float shadowMask = mix(1.0, shadowBand, smoothstep(0.06, 0.38, abs(sinT)) * smoothstep(0.1, 0.6, lam));

    float specHit = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 1e-4), 22.0);
    float fresnel = pow(max(1.0 - z, 1e-4), 3.2) * (0.25 + 0.75 * lam);
    vec3 pc = surf * (0.045 + 1.08 * lam * shadowMask) + uSun * specHit * 0.1 + mix(uRingHi, uSun, 0.5) * fresnel * 0.42;
    float limb = smoothstep(1.0, 0.982, pd);
    col = mix(col, pc, limb);
  }

  // 3. Front half of the ring (plus crisp edge-on knife-edge sheen when crossing ring plane) & front moons
  if (front) col = mix(col, ring.rgb / max(ring.a, 1e-3), ring.a);
  float knife = (1.0 - edgeFade) * exp(-abs(q.y) * 90.0) * smoothstep(2.65, 1.15, abs(q.x)) * (pd > 0.98 ? 1.0 : 0.75);
  col += mix(uRingLo, uSun, 0.5) * knife * (0.45 + 0.6 * spec(clamp((abs(q.x) - 1.2) / 1.4, 0.0, 1.0)));
  col = drawMoon(col, q, uMoons.x, uMoons.y, 0.075, sinT, cosT, L, 1.0);
  col = drawMoon(col, q, uMoons.z, uMoons.w, 0.052, sinT, cosT, L, 1.0);

  col = col / (1.0 + max(col - 0.85, 0.0) * 0.6);
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // space, planet, planet bands, inner ring, outer ring, sunlight
  { id: 'sand', name: 'Sandstone', colors: ['#05060a', '#c9a77c', '#8a6a4a', '#e8c79a', '#9fb4d8', '#fff2dc'], dark: true },
  { id: 'ice', name: 'Ice giant', colors: ['#03060a', '#7fb2c9', '#3f6f8a', '#cfe6f2', '#8fa0ff', '#eef8ff'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#07050a', '#c98a8a', '#7a4a5a', '#f2c4b0', '#c9a0ff', '#fff0e6'], dark: true },
  { id: 'mono', name: 'Silver', colors: ['#050505', '#a8a49c', '#5e5b55', '#e6e1d6', '#b8b4ab', '#ffffff'], dark: true },
];

class Rings implements ArtworkInstance {
  private p: Program;
  private sm = new Float32Array(SPEC_N);
  private waves = new Float32Array(MAXW);
  private kickPrev = 0;
  private spin = 0;
  private cam = 0;
  private azim = 0;
  private moon = [0.6, 3.8];
  private pal = palettes[0];
  constructor(private ctx: ArtContext) { this.p = ctx.program('rings', FRAG); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.18);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit) {
      const free = this.waves.findIndex((w) => w <= 0);
      if (free >= 0) this.waves[free] = 1.32;
    }
    for (let i = 0; i < MAXW; i++) {
      if (this.waves[i] <= 0) continue;
      this.waves[i] += f.dt * (0.6 + 0.65 * a.energySlow);
      if (this.waves[i] > 2.85) this.waves[i] = 0;
    }
    const orbit = f.params.orbit ?? 0.55;
    this.spin += f.dt * (0.09 + 0.08 * a.energySlow);
    // Graceful, visibly flowing orbital camera motion scaled by Orbit
    this.cam += f.dt * (0.16 + 0.42 * orbit);
    this.azim += f.dt * (0.06 + 0.34 * orbit);

    const userZoom = 0.62 + 0.86 * (f.params.zoom ?? 0.45);
    const zoom = userZoom * (1.0 + (0.05 + 0.20 * orbit) * Math.sin(this.cam * 0.72) + 0.04 * Math.sin(this.cam * 0.31 + 1));
    const roll = -0.18 + (0.05 + 0.36 * orbit) * Math.sin(this.cam * 0.48);
    const panX = orbit * 0.11 * f.aspect * Math.sin(this.cam * 0.36 + 1.2);
    const panY = orbit * 0.065 * Math.cos(this.cam * 0.41);

    this.moon[0] += f.dt * (0.28 + 0.22 * a.energySlow);
    this.moon[1] -= f.dt * (0.17 + 0.14 * a.energySlow);

    const c = this.pal.colors.map(lin);
    const baseTilt = 0.08 + 0.58 * (f.params.tilt ?? 0.5);
    const tilt = Math.max(-1.3, Math.min(1.45, baseTilt * (1 - orbit * 0.55) + orbit * (0.58 * Math.sin(this.cam * 0.38)) + f.orbit.pitch * 1.2));

    this.p.use()
      .f('uAspect', f.aspect).f('uTime', f.time).f('uTilt', tilt).f('uSpin', this.spin)
      .f('uZoom', zoom).f('uRoll', roll).f('uAzim', this.azim + f.orbit.yaw).f('uPan', panX, panY)
      .f('uMoons', this.moon[0], 2.95, this.moon[1], 3.55)
      .fv('uSpec', this.sm).fv('uWave', this.waves)
      .v3('uSpace', c[0]).v3('uPlanet', c[1]).v3('uBand', c[2]).v3('uRingLo', c[3]).v3('uRingHi', c[4]).v3('uSun', c[5]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const rings: ArtworkDef = {
  id: 'rings',
  name: 'Rings',
  collection: 'Cosmos',
  blurb: 'A ringed planet with orbiting moons whose rings are the spectrum: bass inside, treble outside, with density waves rippling on the beat.',
  palettes,
  roles: ['Space', 'Planet', 'Bands', 'Inner ring', 'Outer ring', 'Sunlight'],
  tint: 3,
  controls: [
    { id: 'zoom', label: 'Zoom', hint: 'Pull back to frame both moons, or zoom close into the rings', min: 0, max: 1, step: 0.01, default: 0.45, group: 'camera' },
    { id: 'orbit', label: 'Orbit', hint: 'How actively the camera orbits around and across the ring plane', min: 0, max: 1, step: 0.01, default: 0.55, group: 'camera' },
    { id: 'tilt', label: 'Tilt', group: 'camera', hint: 'How open the rings are to your view', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.05, bloom: 0.08, vignette: 0.22, lift: [0.003, 0.003, 0.005], gain: [1, 1, 1], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Rings(ctx),
  draggable: true,
  variants: [
    { name: 'Sandstone', params: { orbit: 0.55, tilt: 0.5 }, palette: 'sand' },
    { name: 'Ring Dive', params: { orbit: 0.95, tilt: 0.45 }, palette: 'ice' },
    { name: 'Edge-On', params: { orbit: 0.08, tilt: 0.04 }, palette: 'mono' },
    { name: 'Overhead', params: { orbit: 0.25, tilt: 1.0 }, palette: 'rose' },
  ],
};
