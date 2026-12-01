// Singularity — an Interstellar-inspired gravitationally lensed black hole
// consuming a companion star. Light bends around the Schwarzschild photon
// sphere so the incandescent accretion disk arches both over and under the
// pitch-black event horizon, with relativistic Doppler beaming, turbulent
// spectrum-sculpted plasma rings, tidal star stream, and optional polar jets.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uSpin, uTilt, uZoom, uRoll;
uniform float uKick, uEnergy, uLively, uJet, uFeast;
uniform float uSpec[${SPEC_N}];
uniform vec3 uSpace, uHot, uWarm, uOuter, uStarCol;

float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)};
  int i = min(int(fx), ${SPEC_N - 2});
  float t = clamp(fx - float(i), 0.0, 1.0);
  return mix(uSpec[i], uSpec[i + 1], t * t * (3.0 - 2.0 * t));
}

// Smooth azimuthal disk plasma density & spectrum modulation
vec3 sampleDisk(vec3 p, float r, float kick) {
  float rIn = 1.55, rOut = 5.4;
  float u = clamp((r - rIn) / (rOut - rIn), 0.0, 1.0);
  float radialEnv = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.12, u);
  if (radialEnv <= 0.001) return vec3(0.0);

  float ang = atan(p.z, p.x);
  // Keplerian differential rotation: inner rings whip around faster than outer rings
  float omega = 1.65 / pow(max(r * 0.62, 0.4), 1.25);
  float swirl = ang - uSpin * omega + 2.4 / max(r, 0.8);

  // Seamless periodic polar coordinates for turbulent swirling filaments
  vec2 q1 = vec2(cos(swirl), sin(swirl)) * (1.8 + r * 0.55);
  vec2 q2 = vec2(cos(swirl * 2.0 + r * 1.4), sin(swirl * 2.0 + r * 1.4)) * 2.2;
  float n1 = vnoise(q1 + vec2(r * 2.6, uTime * 0.12));
  float n2 = vnoise(q2 - vec2(uTime * 0.2, r * 3.8));
  float streaks = 0.45 + 0.55 * sin(r * 13.0 - uTime * 1.2 + n1 * 4.5);
  float filaments = smoothstep(0.18, 0.88, n1 * 0.62 + n2 * 0.38) * (0.55 + 0.45 * streaks);

  // Live spectrum drives radial plasma bands: bass inner edge, mids body, treble outer veil
  float sv = spec(pow(max(u, 1e-4), 0.88));
  float dens = radialEnv * (0.28 + 1.35 * filaments) * (0.38 + 1.45 * sv * (0.5 + 0.5 * sv) * uLively + 0.32 * kick * (1.0 - u));

  // Relativistic Doppler beaming: approaching side (p.x < 0) glows hotter & brighter, receding side reddens
  float doppler = clamp(-p.x / max(r, 0.5), -1.0, 1.0);
  float beam = pow(max(1.0 + 0.46 * doppler, 0.25), 2.1);

  vec3 baseCol = mix(uHot, uWarm, smoothstep(0.0, 0.48, u));
  baseCol = mix(baseCol, uOuter, smoothstep(0.45, 0.95, u));
  // Approaching shift pushes toward incandescent white-gold; receding deepens into amber/crimson
  baseCol = mix(baseCol * vec3(1.12, 0.72, 0.58), mix(baseCol, vec3(1.0, 0.98, 0.94), 0.48), doppler * 0.5 + 0.5);

  return baseCol * dens * beam;
}

void main() {
  vec2 uv = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  float cr = cos(uRoll), sr = sin(uRoll);
  uv = mat2(cr, -sr, sr, cr) * uv;

  // Camera orbiting smoothly around the singularity
  float dist = 9.2 / uZoom;
  float ct = cos(uTilt), st = sin(uTilt);
  vec3 ro = vec3(0.0, dist * st, dist * ct);
  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);
  vec3 rd = normalize(fwd * 1.45 + right * uv.x + up * uv.y);

  // The companion star, being tidally stripped: it hangs behind and to the right of the
  // hole, drifting slowly, so it is seen past the lensed disk instead of sweeping past the lens
  float starAng = 5.25 + 0.4 * sin(uTime * 0.035);
  vec3 starPos = vec3(cos(starAng) * 5.8, 0.35 + sin(starAng * 1.3) * 0.25, sin(starAng) * 5.8);

  // Relativistic null-geodesic raymarch with gravitational lensing (1/r^3 deflection)
  vec3 p = ro;
  vec3 v = rd;
  vec3 acc = vec3(0.0);
  float minR = 1e6;
  bool captured = false;

  const int STEPS = 58;
  for (int i = 0; i < STEPS + uZero_; i++) {
    float r = length(p);
    minR = min(minR, r);
    if (r < 1.04) { captured = true; break; }
    if (r > 22.0) break;

    // Adaptive step size: fine near the photon sphere (r ~ 1.5), fast far away
    float h = clamp((r - 0.95) * 0.16, 0.045, 0.65);

    // Gravitational bending toward the singularity (Einsteinian light deflection)
    float r2 = r * r;
    vec3 force = -p * (1.58 / max(r2 * r2, 0.12));
    v = normalize(v + force * h);

    vec3 pNext = p + v * h;

    // 1. Equatorial accretion disk plane intersection (y = 0)
    if (p.y * pNext.y <= 0.0) {
      float frac = abs(p.y) / max(abs(p.y - pNext.y), 1e-5);
      vec3 hit = mix(p, pNext, frac);
      float rh = length(hit.xz);
      if (rh > 1.45 && rh < 5.6) {
        acc += sampleDisk(hit, rh, uKick) * 0.72;
      }
    }

    // 2. Volumetric vertical glow thickness near the disk plane
    float ay = abs(p.y);
    if (ay < 0.42 && r > 1.5 && r < 5.2) {
      float thick = exp(-ay * ay * (22.0 / (0.6 + 0.5 * uEnergy)));
      acc += sampleDisk(p, r, uKick) * thick * h * 0.28;
    }

    // 3. Companion star & luminous tidal plasma stream being pulled into the black hole
    if (uFeast > 0.05 && r > 1.3 && r < 7.2) {
      // the star itself: closest approach of this step's segment, so the core is crisp at any step size
      vec3 sp = starPos - p;
      float ts = clamp(dot(sp, v), 0.0, h);
      float ds = length(sp - v * ts);
      if (ds < 1.0) {
        acc += mix(uStarCol, vec3(1.0, 0.98, 0.94), 0.55) * smoothstep(0.2, 0.15, ds) * 1.6 * uFeast;   // the photosphere
        acc += uStarCol * exp(-ds * 9.0) * h * 1.4 * uFeast;                                           // its corona
      }
      // Parametric tidal stream spiraling inward from starAng toward the inner disk
      float pAng = atan(p.z, p.x);
      float dAng = mod(starAng - pAng + 6.28318, 6.28318);
      if (dAng < 3.6) {
        float tS = dAng / 3.6;
        float expectedR = mix(5.8, 1.85, pow(max(tS, 1e-4), 0.72));
        float expectedY = mix(starPos.y, 0.0, smoothstep(0.0, 0.85, tS));
        float dr = r - expectedR;
        float dy = p.y - expectedY;
        // fade in from the star and out where the stream dissolves into the disk: no hard cut
        float tube = exp(-(dr * dr * 11.0 + dy * dy * 28.0)) * smoothstep(0.0, 0.06, tS) * smoothstep(1.0, 0.72, tS);
        float streamPulse = 0.65 + 0.65 * sin(tS * 14.0 - uTime * 3.5) * (0.4 + 0.6 * uEnergy);
        float sv = spec(1.0 - tS * 0.85);
        acc += mix(uStarCol, uHot, tS) * tube * streamPulse * (0.22 + 0.95 * sv * uLively) * h * 1.35 * uFeast;
      }
    }

    // 4. Optional relativistic polar quasar jets along +/- Y axis
    if (uJet > 0.05 && abs(p.y) > 1.05 && abs(p.y) < 11.0) {
      float axisD = length(p.xz);
      float coneW = 0.08 + abs(p.y) * 0.055;
      if (axisD < coneW * 3.5) {
        float beam = exp(-(axisD * axisD) / max(coneW * coneW, 1e-4));
        float knot = 0.55 + 0.45 * vnoise(vec2(abs(p.y) * 1.8 - uTime * 3.2, atan(p.z, p.x) * 2.0));
        float sv = spec(clamp(abs(p.y) / 9.0, 0.0, 1.0));
        acc += mix(uHot, uOuter, 0.65) * beam * knot * exp(-abs(p.y) * 0.24) * (0.18 + 1.15 * sv * uLively + 0.4 * uKick) * h * 0.85 * uJet;
      }
    }

    p = pNext;
  }

  // Gravitationally lensed background starfield (distorted naturally by bent ray direction v!)
  vec3 col = uSpace;
  if (!captured) {
    // Project final bent direction v onto spherical sky grid
    vec2 skyUv = vec2(atan(v.z, v.x), asin(clamp(v.y, -0.999, 0.999)));
    vec2 s1 = skyUv * 120.0;
    vec2 s2 = skyUv * 55.0 + 19.0;
    float st1 = step(0.9965, hash12(floor(s1))) * (1.0 - smoothstep(0.05, 0.36, length(fract(s1) - 0.5)));
    float st2 = step(0.9978, hash12(floor(s2))) * (1.0 - smoothstep(0.04, 0.32, length(fract(s2) - 0.5)));
    float band = exp(-pow(v.y * 2.8 + v.x * 0.7, 2.0));
    float neb = fbm(skyUv * 2.8 + 4.0, 3);
    col += mix(uOuter, uWarm, 0.35) * band * smoothstep(0.35, 0.78, neb) * 0.085;
    col += vec3(0.96, 0.95, 1.0) * (st1 * 0.55 + st2 * 0.95);
  }

  // Razor-sharp glowing Einstein photon ring hugging the Schwarzschild shadow edge
  float photonRing = exp(-abs(minR - 1.48) * 18.0) * (captured ? 0.25 : 1.0);
  acc += mix(uHot, vec3(1.0, 0.97, 0.9), 0.55) * photonRing * (0.45 + 0.55 * uEnergy + 0.35 * uKick);

  col += acc;
  // Filmic shoulder rolloff so the incandescent photon ring & Doppler limb glow photographically
  col = col / (1.0 + max(col - 0.72, 0.0) * 0.78);
  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

const palettes: Palette[] = [
  // space, hot inner, warm mid, outer crimson/cool, companion star
  { id: 'gargantua', name: 'Gargantua', colors: ['#030307', '#fff0cf', '#f59a42', '#7a2b1d', '#cfe4ff'], dark: true },
  { id: 'quasar', name: 'Quasar', colors: ['#02040a', '#e8f7ff', '#6cb8ff', '#5e38c4', '#ffd8a8'], dark: true },
  { id: 'ember', name: 'Crimson', colors: ['#060204', '#ffe4c4', '#f05a3c', '#5e1428', '#ffcf88'], dark: true },
  { id: 'silver', name: 'Event', colors: ['#040406', '#ffffff', '#c8c4bc', '#4a5260', '#e6e8f0'], dark: true },
];

class Singularity implements ArtworkInstance {
  private p: Program;
  private sm = new Float32Array(SPEC_N);
  private spin = 0;
  private cam = 0;
  private kickEnv = 0;
  private pal = palettes[0];
  constructor(private ctx: ArtContext) { this.p = ctx.program('singularity', FRAG); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const lively = 0.45 + f.shared.lively * 1.15;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.035, 0.2);
    this.kickEnv = env(this.kickEnv, a.kick * lively, f.realDt, 0.04, 0.32);

    const speed = 0.45 + (f.params.spin ?? 0.55) * 1.25;
    this.spin += f.dt * (0.55 + 0.95 * a.energySlow * lively) * speed * f.motion;
    this.cam += f.dt * (0.14 + 0.24 * (f.params.orbit ?? 0.45)) * f.motion;

    const baseTilt = 0.04 + 0.44 * (f.params.tilt ?? 0.24);
    const orbit = f.params.orbit ?? 0.45;
    // dragging: up and down changes the elevation, side to side rolls the view
    const tilt = Math.max(-0.5, Math.min(1.2, baseTilt + orbit * 0.18 * Math.sin(this.cam * 0.7) + f.orbit.pitch * 0.8));
    const roll = -0.14 + orbit * 0.22 * Math.sin(this.cam * 0.45 + 1.1) + 0.6 * Math.tanh(f.orbit.yaw / 0.6);
    // the slider spans the range that looks right: from the whole scene to just inside the companion's orbit
    const userZoom = 0.5 + 0.6 * (f.params.zoom ?? 0.35);
    const zoom = userZoom * (1.0 + orbit * 0.12 * Math.sin(this.cam * 0.52));

    const c = this.pal.colors.map(lin);
    this.p.use()
      .f('uAspect', f.aspect).f('uTime', f.time).f('uSpin', this.spin)
      .f('uTilt', tilt).f('uZoom', zoom).f('uRoll', roll)
      .f('uKick', this.kickEnv).f('uEnergy', a.energySlow * lively).f('uLively', lively)
      .f('uJet', f.params.jet ?? 0).f('uFeast', f.params.feast ?? 0.85)
      .fv('uSpec', this.sm)
      .v3('uSpace', c[0]).v3('uHot', c[1]).v3('uWarm', c[2]).v3('uOuter', c[3]).v3('uStarCol', c[4]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const singularity: ArtworkDef = {
  id: 'singularity',
  name: 'Singularity',
  collection: 'Cosmos',
  blurb: 'A gravitationally lensed black hole consuming a companion star: warped accretion halo, Doppler beaming, photon ring, and optional polar jets.',
  palettes,
  roles: ['Space', 'Inner core', 'Accretion', 'Outer veil', 'Companion star'],
  tint: 2,
  controls: [
    { id: 'feast', label: 'Star stream', hint: 'Luminous tidal stream pulled off the orbiting companion star', min: 0, max: 1, step: 0.01, default: 0.85 },
    { id: 'jet', label: 'Polar jets', hint: 'Relativistic plasma jets erupting from the poles', min: 0, max: 1, step: 0.01, default: 0 },
    { id: 'spin', label: 'Spin', hint: 'Rotation speed of the glowing accretion disk', min: 0, max: 1, step: 0.01, default: 0.55 },
    { id: 'zoom', label: 'Zoom', hint: 'Pull back to see the full companion star, or push into the photon ring', min: 0, max: 1, step: 0.01, default: 0.35, group: 'camera' },
    { id: 'tilt', label: 'Elevation', hint: 'Viewing angle above the accretion disk plane', min: 0, max: 1, step: 0.01, default: 0.24, group: 'camera' },
    { id: 'orbit', label: 'Drift', hint: 'Gentle orbital camera drift around the horizon', min: 0, max: 1, step: 0.01, default: 0.45, group: 'camera' },
  ],
  finish: { grain: 0.045, bloom: 0.14, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1.02 },
  ambientFps: 30,
  create: (ctx) => new Singularity(ctx),
  draggable: true,
  variants: [
    { name: 'Gargantua', params: { feast: 0.85, jet: 0, spin: 0.55, tilt: 0.22, orbit: 0.45 }, palette: 'gargantua' },
    { name: 'Tidal Feast', params: { feast: 1.0, jet: 0.18, spin: 0.72, tilt: 0.42, orbit: 0.65 }, palette: 'ember' },
    { name: 'Quasar Jet', params: { feast: 0.45, jet: 1.0, spin: 0.8, tilt: 0.16, orbit: 0.55 }, palette: 'quasar' },
    { name: 'Edge-On', params: { feast: 0.2, jet: 0, spin: 0.4, tilt: 0.04, orbit: 0.2 }, palette: 'silver' },
  ],
};
