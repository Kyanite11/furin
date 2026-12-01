// Hallway — an architectural corridor shaped by the music. Five distinct
// architectural forms (Cathedral Columns, Light Lanes, Spectrogram Tiles,
// Vaulted Archways, Brutalist Monoliths) stretch into atmospheric mist over
// a dark glossy floor with true Fresnel reflections.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const HIST = 128;

const FRAG = PRELUDE + `
uniform sampler2D uHist;
uniform float uAspect, uHead, uScroll, uTravel, uTime;
uniform float uSway, uEyeY, uHalfW, uEnergy, uReflect, uFov, uMid;
uniform int uStyle;
uniform vec3 uBg, uLo, uHi, uEdge;

const float FAR = 30.0;
const float HIST_F = ${HIST.toFixed(1)};

float sampleHist(float band, float zWorld) {
  // Continuous ring-buffer lookup that never crosses the newest/oldest seam
  float zSteps = clamp(zWorld * 3.1, 0.0, HIST_F - 4.0);
  float row = uHead - 1.0 + uScroll - zSteps;
  float v = (mod(row, HIST_F) + 0.5) / HIST_F;
  return texture(uHist, vec2(clamp(band, 0.008, 0.992), v)).r;
}

// Smooth anti-aliased pulse around 0 using screen-space derivatives
float aaLine(float d, float halfW) {
  float w = max(fwidth(d), 0.002);
  return 1.0 - smoothstep(halfW - w, halfW + w, abs(d));
}

// Evaluate architectural wall colour at world distance zWorld and normalized height y (0 floor .. 1 ceiling)
vec3 wallColor(float zWorld, float y, float side, float haze) {
  float zNorm = clamp(zWorld / FAR, 0.0, 1.0);
  // Distance softening prevents distant aliasing / moire
  float distSoft = 1.0 + zNorm * 4.0;

  if (uStyle == 0) {
    // 0: CATHEDRAL COLUMNS — glowing spectrum bars along the wall, rising from floor
    float spacing = 0.85;
    float zt = zWorld * spacing - uTravel * (spacing / 3.1);
    float cellZ = fract(zt);
    float colCenter = zWorld + (0.5 - cellZ) / spacing;
    // Map distance along hall to frequency slightly modulated by time, or band = vertical slice?
    // Each column is a moment in time whose height is its bass-to-mid energy, with treble crown
    float vLo = sampleHist(0.12, max(0.0, colCenter));
    float vMid = sampleHist(0.42, max(0.0, colCenter));
    float vHi = sampleHist(0.78, max(0.0, colCenter));
    // the bar is the loudness of that moment, with a wide range: quiet moments are short stubs,
    // kicks and swells stand tall, so the rhythm reads down the whole hall
    // across each lit bay the light's top edge is that moment's spectrum: bass at the bay's near
    // side, treble at its far side, so every panel is a small equalizer frozen in light
    float uB = clamp((cellZ - 0.16) / 0.68, 0.0, 1.0);
    float vB = sampleHist(0.03 + 0.8 * uB, max(0.0, colCenter));
    float eBar = mix(vLo * 0.55 + vMid * 0.35 + vHi * 0.25, vB * 1.1, 0.7);
    // measured against the music's own running level, so quiet pieces read as clearly as loud ones
    float hBar = clamp(0.04 + 0.92 * smoothstep(uMid - 0.28, uMid + 0.3, eBar), 0.04, 0.96);

    float fw = max(fwidth(zt), 0.015) * distSoft;
    float pillarMask = smoothstep(0.16 - fw, 0.16 + fw, cellZ) * smoothstep(0.84 + fw, 0.84 - fw, cellZ);
    // Subtle dark architectural recess between pillars
    vec3 recess = uBg * 0.9 + uEdge * 0.012 * (1.0 - y * 0.5);
    // Lit bar rising from floor with warm inner gradient & soft top glow
    float inBar = 1.0 - smoothstep(hBar - 0.025 * distSoft, hBar + 0.025 * distSoft, y);
    // a crisp lit cap on each bar, like the level mark on a meter
    float crown = exp(-abs(y - hBar) * (26.0 / distSoft)) * (0.45 + 0.8 * vHi);
    float edgeBevel = smoothstep(0.16, 0.32, cellZ) * smoothstep(0.84, 0.68, cellZ);
    float bandT = clamp(y / max(hBar, 0.15), 0.0, 1.0);
    vec3 barCol = mix(uLo, uHi, bandT * 0.85 + vHi * 0.15);
    float intensity = (0.12 + 1.6 * eBar) * (0.55 + 0.45 * edgeBevel);
    // Dark structural column above the lit level
    vec3 darkPillar = uBg * 1.35 + uEdge * 0.04 * (0.4 + 0.6 * edgeBevel);
    vec3 litPillar = mix(darkPillar, barCol * intensity, inBar) + mix(uHi, vec3(1.0), 0.35) * crown * 0.75;
    // Fine horizontal floor/ceiling trim rails
    float trim = (aaLine(y - 0.018, 0.008) + aaLine(y - 0.982, 0.008)) * 0.18;
    return mix(recess, litPillar, pillarMask) + uEdge * trim * (1.0 - zNorm);
  }

  if (uStyle == 1) {
    // 1: LIGHT LANES (RIBBONS) — continuous glowing frequency rails streaming down the walls
    const float LANES = 12.0;
    float ly = y * LANES;
    float laneIdx = floor(ly);
    float fy = fract(ly) - 0.5;
    float band = (laneIdx + 0.5) / LANES;
    float v = sampleHist(band, zWorld);
    // Continuous glowing core + soft atmospheric bleed along each horizontal band
    float fw = max(fwidth(ly), 0.02) * distSoft;
    float thickness = 0.05 + 0.20 * v;
    float core = 1.0 - smoothstep(thickness - fw, thickness + fw, abs(fy));
    float halo = exp(-abs(fy) * (4.5 / distSoft)) * 0.35;
    // Subtle traveling depth ticks so forward motion is unmistakable
    float zTick = 0.82 + 0.18 * cos((zWorld * 1.4 - uTravel * (1.4 / 3.1)) * 6.28318);
    vec3 c = mix(uLo, uHi, band);
    vec3 wall = uBg * 1.1 + c * (core * (0.12 + 1.65 * v * v) + halo * (0.04 + 0.85 * v)) * zTick;
    // Faint vertical structural ribs spaced far apart
    float rib = aaLine(fract(zWorld * 0.25 - uTravel * (0.25 / 3.1)) - 0.5, 0.015 * distSoft);
    wall += uEdge * rib * 0.045 * (1.0 - zNorm);
    return wall;
  }

  if (uStyle == 2) {
    // 2: SPECTROGRAM TILES — crisp anti-aliased architectural tiles (bass low, treble high)
    const float ROWS = 14.0;
    float zScale = 1.25;
    float zt = zWorld * zScale - uTravel * (zScale / 3.1);
    float yt = y * ROWS;
    float colZ = zWorld + (0.5 - fract(zt)) / zScale;
    float band = (floor(yt) + 0.5) / ROWS;
    float v = sampleHist(band, max(0.0, colZ));

    vec2 cell = fract(vec2(zt, yt));
    vec2 fw = max(fwidth(vec2(zt, yt)), vec2(0.012)) * distSoft;
    float gx = smoothstep(0.08 - fw.x, 0.08 + fw.x, cell.x) * smoothstep(0.92 + fw.x, 0.92 - fw.x, cell.x);
    float gy = smoothstep(0.10 - fw.y, 0.10 + fw.y, cell.y) * smoothstep(0.90 + fw.y, 0.90 - fw.y, cell.y);
    float tile = gx * gy;
    // Soft inner vignette per tile gives physical glass depth
    vec2 dC = (cell - 0.5) * 2.0;
    float glass = 1.0 - 0.28 * dot(dC, dC);
    vec3 c = mix(uLo, uHi, band);
    vec3 lit = c * (0.04 + 1.6 * v * v) * glass;
    vec3 grout = uBg * 0.85 + uEdge * 0.035 * (1.0 - zNorm);
    return mix(grout, lit, tile);
  }

  if (uStyle == 4) {
    // 4: BRUTALIST MONOLITHS — wide dark architectural fins with razor light slits
    float spacing = 0.42;
    float zt = zWorld * spacing - uTravel * (spacing / 3.1);
    float cz = fract(zt);
    float finZ = zWorld + (0.5 - cz) / spacing;
    float v = sampleHist(clamp(y, 0.05, 0.95), max(0.0, finZ));
    float vBass = sampleHist(0.10, max(0.0, finZ));
    float fw = max(fwidth(zt), 0.01) * distSoft;
    // Narrow razor light slit recessed inside each wide dark slab
    float slitW = 0.045 + 0.035 * vBass;
    float slit = 1.0 - smoothstep(slitW - fw, slitW + fw, abs(cz - 0.5));
    float spill = exp(-abs(cz - 0.5) * (10.0 / distSoft)) * 0.22;
    // Subtle concrete tone on the monolith face
    float faceShade = 0.75 + 0.25 * smoothstep(0.0, 0.5, cz);
    vec3 concrete = uBg * (1.0 + 0.5 * faceShade) + uEdge * 0.025 * faceShade;
    vec3 c = mix(uLo, uHi, y);
    return concrete + c * (slit * (0.15 + 1.8 * v * v) + spill * (0.06 + 0.9 * v));
  }

  // Fallback (used by style 3 Vault side-reflection sampling)
  float v = sampleHist(y, zWorld);
  return mix(uLo, uHi, y) * (0.08 + 1.1 * v * v) * (1.0 - haze * 0.5);
}

// Style 3: VAULTED ARCHWAYS — continuous cylindrical/arched tunnel ribs
vec3 evalVault(vec3 ro, vec3 rd) {
  // Ray-cylinder intersection around center (0, 0.12) of radius R = uHalfW
  float cy = 0.12;
  float R = uHalfW;
  float Hf = -0.58;
  // Floor hit
  float tf = rd.y < -1e-4 ? (Hf - ro.y) / rd.y : 1e9;
  // Cylinder hit: (ro.x + t*rd.x)^2 + (ro.y - cy + t*rd.y)^2 = R^2
  vec2 oc = vec2(ro.x, ro.y - cy);
  vec2 d2 = vec2(rd.x, rd.y);
  float A = dot(d2, d2);
  float B = dot(oc, d2);
  float C = dot(oc, oc) - R * R;
  float disc = B * B - A * C;
  float tc = disc >= 0.0 && A > 1e-6 ? (-B + sqrt(disc)) / A : 1e9;

  if (tc < tf && tc > 0.0) {
    vec3 h = ro + rd * tc;
    float z = h.z;
    vec3 mist = mix(uBg, mix(uLo, uHi, 0.45), 0.12 + 0.14 * uEnergy);
    if (z <= 0.0 || z > FAR) return mist;
    float zNorm = z / FAR;
    float fog = exp(-zNorm * 2.4);
    // Angle around arch: 0 at floor edges, 1 at crown (symmetric left/right)
    float ang = atan(h.y - cy, h.x); // -pi..pi
    float sym = clamp(1.0 - abs(abs(ang) - 1.5708) / 2.2, 0.0, 1.0);
    float band = clamp((h.y - Hf) / (R + cy - Hf), 0.0, 1.0);
    float spacing = 0.72;
    float zt = z * spacing - uTravel * (spacing / 3.1);
    float ribZ = z + (0.5 - fract(zt)) / spacing;
    float v = sampleHist(band, max(0.0, ribZ));
    float fw = max(fwidth(zt), 0.015) * (1.0 + zNorm * 4.0);
    float ribW = 0.07 + 0.12 * v;
    float rib = 1.0 - smoothstep(ribW - fw, ribW + fw, abs(fract(zt) - 0.5));
    float glow = exp(-abs(fract(zt) - 0.5) * 6.5) * 0.28;
    // Longitudinal guide rails along the vault
    float rails = aaLine(fract(ang * 2.546) - 0.5, 0.025) * 0.12;
    vec3 c = mix(uLo, uHi, band);
    vec3 vault = uBg * 1.1 + c * (rib * (0.12 + 1.75 * v * v) + glow * (0.04 + 0.9 * v)) + uEdge * rails * (0.4 + 0.6 * sym);
    return mix(mist, vault, fog);
  }
  return vec3(-1.0); // signal floor hit
}

void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  // Gentle camera roll with sway
  float roll = uSway * 0.045;
  float cr = cos(roll), sr = sin(roll);
  p = mat2(cr, -sr, sr, cr) * p;

  float W = uHalfW;
  float Hf = -0.58;
  float Hc = 0.72;
  vec3 ro = vec3(uSway * 0.22 * W, uEyeY, 0.0);
  vec3 rd = normalize(vec3(p.x, p.y + 0.03, uFov));

  // Distant atmospheric mist colour at the vanishing point (subtle, never flashing)
  vec3 mist = mix(uBg, mix(uLo, uHi, 0.45), 0.10 + 0.14 * uEnergy);
  // Soft radial glow centered on the vanishing point
  float vpGlow = exp(-length(p - vec2(-uSway * 0.04, -0.02)) * 4.2) * (0.12 + 0.18 * uEnergy);
  vec3 horizonCol = mix(uBg, mix(uLo, uHi, 0.5), 0.28) * vpGlow + mist;

  // Vaulted archway mode has its own curved ceiling/wall geometry
  if (uStyle == 3) {
    vec3 vc = evalVault(ro, rd);
    if (vc.x >= 0.0) {
      fragColor = vec4(vc / (1.0 + max(vc - 0.85, 0.0) * 0.7), 1.0);
      return;
    }
    // Floor reflection inside the vault
    float tf = rd.y < -1e-4 ? (Hf - ro.y) / rd.y : 1e9;
    vec3 col = horizonCol;
    if (tf > 0.0 && tf < FAR * 1.4) {
      vec3 h = ro + rd * tf;
      float zNorm = clamp(h.z / FAR, 0.0, 1.0);
      float fog = exp(-zNorm * 2.2);
      float n = (vnoise(vec2(h.x * 14.0, h.z * 2.5 - uTravel * 0.8)) - 0.5) * 0.018;
      vec3 rr = normalize(vec3(rd.x + n, -rd.y, rd.z));
      vec3 refl = max(evalVault(h + vec3(0.0, 0.002, 0.0), rr), vec3(0.0));
      float fresnel = (0.14 + 0.56 * pow(max(1.0 - clamp(-rd.y, 0.0, 1.0), 1e-4), 3.0)) * uReflect;
      float aisle = aaLine(h.x, 0.012) * 0.05;
      col = mix(horizonCol, uBg * 0.72 + refl * fresnel + uEdge * aisle, fog);
    }
    col = col / (1.0 + max(col - 0.85, 0.0) * 0.7);
    fragColor = vec4(col, 1.0);
    return;
  }

  // Rectilinear architectural hall (styles 0, 1, 2, 4)
  float tw = abs(rd.x) > 1e-5 ? (rd.x > 0.0 ? (W - ro.x) / rd.x : (-W - ro.x) / rd.x) : 1e9;
  float tf = rd.y < -1e-5 ? (Hf - ro.y) / rd.y : 1e9;
  float tc = rd.y > 1e-5 ? (Hc - ro.y) / rd.y : 1e9;

  vec3 col = horizonCol;

  if (tw < tf && tw < tc && tw > 0.0) {
    vec3 h = ro + rd * tw;
    float zNorm = clamp(h.z / FAR, 0.0, 1.0);
    float fog = exp(-zNorm * 2.35);
    float y = clamp((h.y - Hf) / (Hc - Hf), 0.0, 1.0);
    vec3 wc = wallColor(h.z, y, sign(rd.x), 1.0 - fog);
    // Subtle corner ambient occlusion at floor and ceiling seams
    float ao = smoothstep(0.0, 0.04, y) * smoothstep(1.0, 0.94, y);
    col = mix(horizonCol, wc * (0.72 + 0.28 * ao), fog);
  } else if (tf < tc && tf > 0.0) {
    // Dark polished obsidian/marble floor with accurate Fresnel reflection
    vec3 h = ro + rd * tf;
    float zNorm = clamp(h.z / FAR, 0.0, 1.0);
    float fog = exp(-zNorm * 2.15);
    // Subtle stone grain perturbation for soft glossy reflection
    float ripple = (vnoise(vec2(h.x * 16.0, h.z * 2.2 - uTravel * 0.7)) - 0.5) * 0.015;
    vec3 rr = normalize(vec3(rd.x + ripple, -rd.y, rd.z));
    float tw2 = abs(rr.x) > 1e-5 ? (rr.x > 0.0 ? (W - h.x) / rr.x : (-W - h.x) / rr.x) : 1e9;
    float tc2 = rr.y > 1e-5 ? (Hc - h.y) / rr.y : 1e9;
    vec3 refl = horizonCol * 0.5;
    if (tw2 < tc2 && tw2 > 0.0) {
      vec3 h2 = h + rr * tw2;
      if (h2.z < FAR * 1.25 && h2.y >= Hf && h2.y <= Hc) {
        float y2 = (h2.y - Hf) / (Hc - Hf);
        float rFog = exp(-clamp(h2.z / FAR, 0.0, 1.0) * 2.35);
        refl = mix(horizonCol * 0.5, wallColor(h2.z, y2, sign(rr.x), 1.0 - rFog), rFog);
      }
    } else if (tc2 > 0.0) {
      vec3 h2 = h + rr * tc2;
      float rFog = exp(-clamp(h2.z / FAR, 0.0, 1.0) * 2.5);
      refl = mix(horizonCol * 0.4, uBg * 0.75, rFog);
    }
    float fresnel = (0.14 + 0.58 * pow(max(1.0 - clamp(-rd.y, 0.0, 1.0), 1e-4), 2.8)) * uReflect;
    // Contact glow along the base of both walls
    float baseProx = exp(-abs(W - abs(h.x)) * 5.0);
    float vBase = sampleHist(0.12, h.z);
    vec3 contactGlow = uLo * baseProx * (0.04 + 0.25 * vBase);
    // Faint architectural floor seam lines (anti-aliased)
    float seam = aaLine(h.x, 0.008) * 0.055 + aaLine(fract(h.z * 0.35 - uTravel * (0.35 / 3.1)) - 0.5, 0.012) * 0.035;
    vec3 floorCol = uBg * 0.68 + refl * fresnel + contactGlow + uEdge * seam * (1.0 - zNorm);
    col = mix(horizonCol, floorCol, fog);
  } else if (tc > 0.0) {
    // Dark acoustic ceiling with recessed architectural ribs & soft indirect uplight
    vec3 h = ro + rd * tc;
    float zNorm = clamp(h.z / FAR, 0.0, 1.0);
    float fog = exp(-zNorm * 2.5);
    float beam = aaLine(fract(h.z * 0.42 - uTravel * (0.42 / 3.1)) - 0.5, 0.035);
    float sideGlow = exp(-abs(W - abs(h.x)) * 3.5);
    float vHi = sampleHist(0.75, h.z);
    vec3 ceilCol = uBg * 0.72 + uEdge * beam * 0.045 * (1.0 - zNorm) + uHi * sideGlow * (0.03 + 0.16 * vHi);
    col = mix(horizonCol, ceilCol, fog);
  }

  // Soft shoulder rolloff so bright columns stay lush and photographic
  col = col / (1.0 + max(col - 0.85, 0.0) * 0.7);
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // background, low (bass), high (treble), architectural edges
  { id: 'amber', name: 'Amber Hall', colors: ['#070605', '#e87a38', '#f5dca8', '#7e705c'], dark: true },
  { id: 'dusk', name: 'Dusk', colors: ['#06050b', '#e85d9e', '#6dc9f7', '#7b789a'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#040908', '#34d4a0', '#dcf7e6', '#5e8276'], dark: true },
  { id: 'gallery', name: 'Gallery', colors: ['#080808', '#c8beae', '#f5f1e8', '#5c5852'], dark: true },
  { id: 'cobalt', name: 'Cobalt', colors: ['#04060c', '#4a7cff', '#f0a67a', '#617191'], dark: true },
];

class Hallway implements ArtworkInstance {
  private p: Program;
  private tex: WebGLTexture;
  private row = new Uint8Array(SPEC_N);
  private sm = new Float32Array(SPEC_N);
  private head = 0;
  private totalSteps = 0;
  private acc = 0;
  private scroll = 0;
  private sway = 0;
  private energy = 0;
  private kickHold = 0;
  private mid = 0.4;
  private pal = palettes[0];
  constructor(private ctx: ArtContext) {
    this.p = ctx.program('hallway', FRAG);
    const gl = ctx.gl;
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    // Zero-initialized history so there is never random GPU memory on first frame
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SPEC_N, HIST, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(SPEC_N * HIST));
  }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.45 + f.shared.lively * 1.15;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.025, 0.16);
    this.energy = env(this.energy, a.energySlow * lively, f.realDt, 0.35, 0.8);

    // calmer travel by default (about ten rows a second at the middle setting)
    const step = 0.045 + 0.1 * (1 - (f.params.speed ?? 0.5));
    const kickNow = a.kick > this.kickHold ? a.kick : this.kickHold;
    this.kickHold = Math.max(a.kick, this.kickHold * Math.exp(-f.realDt / 0.12));
    this.acc += f.dt;
    let steps = 0;
    while (this.acc >= step && steps < 4) {
      this.acc -= step;
      steps++;
      for (let k = 0; k < SPEC_N; k++) {
        // more contrast between quiet and loud bands, and every kick brightens the newest row,
        // so beats travel down the hall as bright rings
        const v = Math.pow(Math.min(1, this.sm[k] * lively * 1.3), 1.25) * 1.15 + 0.35 * kickNow * (k < 24 ? 1 : 0.5);
        this.row[k] = Math.round(Math.min(1, v) * 255);
      }
      // the running level of what the columns show (low, mid and high mix), for the bars' scale
      const e = (this.row[8] * 0.55 + this.row[27] * 0.35 + this.row[50] * 0.25) / 255;
      this.mid += (e - this.mid) * 0.02;
      this.head = (this.head + 1) % HIST;
      this.totalSteps++;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, this.head, SPEC_N, 1, gl.RED, gl.UNSIGNED_BYTE, this.row);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    }
    if (this.acc >= step) this.acc = step * 0.5;
    this.scroll = this.acc / step;
    const travel = this.totalSteps + this.scroll;
    this.sway += f.dt * (0.28 + 0.25 * a.energySlow);

    const style = Math.round(f.params.style ?? 0);
    const width = 0.72 + 0.78 * (f.params.width ?? 0.5);
    const eyeY = -0.34 + 0.62 * (f.params.height ?? 0.45);
    const reflect = 0.25 + 1.1 * (f.params.reflect ?? 0.7);
    const fov = 0.62 + 0.72 * (f.params.zoom ?? 0.42);

    const c = this.pal.colors.map(lin);
    this.p.use().tex('uHist', this.tex)
      .f('uAspect', f.aspect).f('uHead', this.head).f('uScroll', this.scroll).f('uTravel', travel).f('uTime', f.time)
      .f('uSway', (f.params.sway ?? 0.4) * Math.sin(this.sway))
      .f('uEyeY', eyeY).f('uHalfW', width).f('uEnergy', Math.min(1, this.energy)).f('uReflect', reflect).f('uFov', fov).f('uMid', Math.max(0.12, this.mid))
      .i('uStyle', style)
      .v3('uBg', c[0]).v3('uLo', c[1]).v3('uHi', c[2]).v3('uEdge', c[3]);
    blit(gl, out);
  }
  dispose() { this.ctx.gl.deleteTexture(this.tex); }
}

export const hallway: ArtworkDef = {
  id: 'hallway',
  name: 'Hallway',
  collection: 'Form',
  blurb: 'An architectural corridor shaped by the music: glowing columns, light lanes, vaulted arches or monoliths receding into mist over a dark mirrored floor.',
  palettes,
  roles: ['Background', 'Low bands', 'High bands', 'Architecture'],
  tint: 1,
  controls: [
    { id: 'style', label: 'Architecture', hint: 'Structural form of the corridor', min: 0, max: 4, step: 1, default: 0, hidden: true, format: (v) => ['Columns', 'Light lanes', 'Tiles', 'Vault', 'Monoliths'][Math.round(v)] ?? '' },
    { id: 'speed', label: 'Speed', hint: 'How fast time streams down the hall', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'reflect', label: 'Reflection', hint: 'Gloss of the dark stone floor', min: 0, max: 1, step: 0.01, default: 0.7 },
    { id: 'zoom', label: 'Zoom', hint: 'Wide dramatic perspective or deep telephoto corridor', min: 0, max: 1, step: 0.01, default: 0.42, group: 'camera' },
    { id: 'width', label: 'Width', hint: 'Intimate passage to grand cathedral', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
    { id: 'height', label: 'Eye height', hint: 'Low floor skim to gallery height', min: 0, max: 1, step: 0.01, default: 0.45, group: 'camera' },
    { id: 'sway', label: 'Sway', hint: 'Gentle camera drift and roll', min: 0, max: 1, step: 0.01, default: 0.4, group: 'camera' },
  ],
  finish: { grain: 0.045, bloom: 0.1, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Hallway(ctx),
  variants: [
    { name: 'Cathedral', params: { style: 0, width: 0.65, height: 0.35, reflect: 0.8, speed: 0.45 }, palette: 'amber' },
    { name: 'Light lanes', params: { style: 1, width: 0.45, height: 0.5, reflect: 0.85, speed: 0.65 }, palette: 'dusk' },
    { name: 'Vaulted arch', params: { style: 3, width: 0.55, height: 0.4, reflect: 0.9, speed: 0.55 }, palette: 'cobalt' },
    { name: 'Spectrogram', params: { style: 2, width: 0.5, height: 0.5, reflect: 0.65, speed: 0.5 }, palette: 'jade' },
    { name: 'Brutalist', params: { style: 4, width: 0.35, height: 0.22, reflect: 0.95, sway: 0.2, speed: 0.35 }, palette: 'gallery' },
    { name: 'Low rush', params: { style: 0, width: 0.85, height: 0.12, reflect: 1.0, speed: 0.85, sway: 0.75 }, palette: 'dusk' },
  ],
};
