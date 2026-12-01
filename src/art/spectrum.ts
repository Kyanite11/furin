// Spectrum — the classic analyser, made with care. Bars of the spectrum, bass
// on the left, each with a peak cap that falls slowly after a loud moment.
// Layouts: LED segments (like the hi-fi meters of the eighties), smooth bars,
// a mirrored hall with a reflection in a dark floor, a circle of petals with
// the waveform inside, a risograph print, and Skyline: the last seconds of the
// spectrum as rows of extruded 3D bars running back into the distance.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N, WAVE_N } from '../audio/features';
import { Instances, QUAD_VERT_HEAD } from './lib/gfx';

const FRAG = PRELUDE + `
uniform float uAspect, uMode, uBars, uSeg, uTime, uRiso, uTurn;
uniform float uV[${SPEC_N}];
uniform float uW[64];      // the waveform, for the circle's inner ring
uniform float uPk[${SPEC_N}];
uniform vec3 uBg, uLo, uMid, uHi, uCap;
float bar(float x) {
  float fx = clamp(x, 0.0, 0.9999) * uBars;
  float i = floor(fx);
  // each bar reads its share of the 64 bands
  float k = (i + 0.5) / uBars * ${SPEC_N.toFixed(1)};
  int ki = int(min(k, ${(SPEC_N - 1).toFixed(1)}));
  return uV[ki];
}
float peak(float x) {
  float fx = clamp(x, 0.0, 0.9999) * uBars;
  float k = (floor(fx) + 0.5) / uBars * ${SPEC_N.toFixed(1)};
  return uPk[int(min(k, ${(SPEC_N - 1).toFixed(1)}))];
}
vec3 ramp(float h) { return h < 0.5 ? mix(uLo, uMid, h * 2.0) : mix(uMid, uHi, h * 2.0 - 1.0); }
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec3 col = uBg;
  float mode = uMode;
  if (mode > 8.5) {
    // the skyline's backdrop: dark, with a low glow where the bars meet the horizon
    col = uBg + uMid * 0.06 * exp(-abs(p.y - 0.6) * 9.0) + uHi * 0.025 * exp(-abs(p.y - 0.62) * 30.0);
    fragColor = vec4(col, 1.0);
    return;
  }
  if (mode < 2.5) {
    // the bar field: a centred panel
    float x0 = uAspect * 0.08, x1 = uAspect * 0.92;
    float u = (p.x - x0) / (x1 - x0);
    float base = mode > 1.5 ? 0.5 : 0.18, H = mode > 1.5 ? 0.36 : 0.66;
    float y = mode > 1.5 ? abs(p.y - base) / H : (p.y - base) / H;
    bool refl = mode > 1.5 && p.y < base;
    if (u > 0.0 && u < 1.0 && y >= 0.0 && y < 1.08) {
      float fx = u * uBars;
      float cell = fract(fx);
      float gap = smoothstep(0.08, 0.14, cell) * smoothstep(0.92, 0.86, cell);
      float v = bar(u), pk = peak(u);
      float lit;
      if (mode < 0.5) {
        // LED segments: lit up to the level, dim ghosts above
        float sy = y * uSeg;
        float sc = fract(sy);
        float seg = smoothstep(0.1, 0.18, sc) * smoothstep(0.9, 0.82, sc);
        float on = step(floor(sy) + 0.5, v * uSeg);
        lit = seg * gap * (on + 0.07);
        col = mix(col, ramp(floor(sy) / uSeg), lit);
        // lit segments glow softly into the dark above them, and the glass has a faint sheen
        col += ramp(min(v, 1.0)) * 0.1 * gap * exp(-max(y - v, 0.0) * 9.0) * step(0.02, v);
        float capRow = floor(pk * uSeg);
        col = mix(col, uCap, seg * gap * step(capRow, floor(sy)) * step(floor(sy), capRow) * step(0.03, pk));
      } else {
        // smooth bars with a soft top, and a thin cap line
        float aa = fwidth(y) * 1.5;
        lit = gap * smoothstep(v + aa, v - aa, y);
        vec3 c = ramp(y) * (0.55 + 0.45 * y);
        if (refl) c *= 0.35 * (1.0 - y);
        if (uRiso > 0.5) {
          // risograph: halftone dots of ink on paper, a second ink printed slightly off register
          float cellPx = max(5.0, 1.0 / max(fwidth(p.y), 1e-5) / 95.0);
          vec2 g = mat2(0.966, -0.259, 0.259, 0.966) * gl_FragCoord.xy / cellPx;
          float dotR = length(fract(g) - 0.5);
          float tone = 0.62 + 0.38 * y;
          float ink1 = lit * smoothstep(tone * 0.5 + 0.04, tone * 0.5 - 0.04, dotR);
          vec2 g2 = mat2(0.866, -0.5, 0.5, 0.866) * (gl_FragCoord.xy + vec2(0.8, -0.6) * cellPx) / cellPx;
          float lit2 = gap * smoothstep(v + aa, v - aa, y + 0.012);
          float ink2 = lit2 * smoothstep(0.3, 0.24, length(fract(g2) - 0.5)) * 0.85;
          col *= mix(vec3(1.0), uLo, ink1);
          col *= mix(vec3(1.0), uHi, ink2 * 0.8);
          lit = 0.0;
        }
        col = mix(col, c, lit);
        col = mix(col, uCap * (refl ? 0.3 : 1.0), gap * smoothstep(aa * 2.0, 0.0, abs(y - pk - 0.012)) * step(0.03, pk));
      }
    }
    // the floor of the hall: a faint grid receding
    if (mode > 1.5 && p.y < base) col += uMid * 0.04 * smoothstep(0.0, base, p.y);
  } else {
    // the circle: rounded petals radiating from a ring, bass at the bottom, mirrored; it turns
    // slowly, and the waveform runs round the inside
    vec2 c = vec2(uAspect * 0.5, 0.5);
    vec2 d = p - c;
    float r = length(d);
    float a = atan(d.x, -d.y) + uTurn;
    a = mod(a + 3.14159, 6.28318) - 3.14159;
    float m = abs(a) / 3.14159;                       // 0 bottom .. 1 top
    float R0 = 0.17;
    float fx = m * uBars;
    float ci = floor(fx);
    float v = bar(m), pk = peak(m);
    // a petal: a capsule along the radius, in this bar's angular slot
    float ac = (ci + 0.5) / uBars * 3.14159 * sign(a);
    vec2 dir = vec2(sin(ac - uTurn), -cos(ac - uTurn));   // back into the unturned frame
    vec2 nrm = vec2(-dir.y, dir.x);
    float along = dot(d, dir), across = abs(dot(d, nrm));
    float len = 0.28 * v;
    float halfW = 3.14159 / uBars * (R0 + 0.5 * len) * 0.36;
    float t = clamp((along - R0) / max(len, 1e-4), 0.0, 1.0);
    float cap = length(vec2(across, along - (R0 + clamp(along - R0, 0.0, len)))) - halfW;
    float aa = fwidth(cap) * 1.2 + 1e-5;
    float lit = (1.0 - smoothstep(-aa, aa, cap)) * step(R0 - halfW, along);
    col += ramp(t * v) * 0.18 * exp(-max(cap, 0.0) * 40.0) * step(0.02, v);           // glow
    col = mix(col, ramp(t * v) * (0.6 + 0.4 * t), lit);
    // peak caps: small dots
    float pd = length(d - dir * (R0 + 0.28 * pk + 0.02)) - halfW * 0.7;
    col = mix(col, uCap, (1.0 - smoothstep(-aa, aa, pd)) * step(0.03, pk));
    // the waveform as a ring inside
    float wa = (atan(d.y, d.x) + 3.14159) / 6.28318 * 63.0;
    int wi = int(wa);
    float wv = mix(uW[wi], uW[min(wi + 1, 63)], fract(wa));
    float ring = abs(r - (R0 * 0.72 + wv * 0.045)) - 0.0015;
    col = mix(col, uMid, (1.0 - smoothstep(0.0, fwidth(r) * 1.5, ring)) * 0.85);
    col += uMid * 0.05 * exp(-abs(r - R0 * 0.72) * 30.0);
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // background, low, mid, high, peak cap
  { id: 'hifi', name: 'Hi-fi', colors: ['#0d0c0a', '#7fd36a', '#f2c14e', '#ff5b3a', '#f4efe6'], dark: true },
  { id: 'amber', name: 'Amber', colors: ['#0d0906', '#7a3a12', '#e08a2e', '#ffd28a', '#fff4dc'], dark: true },
  { id: 'dusk', name: 'Dusk', colors: ['#0b0910', '#5a4fd6', '#d46ad8', '#ffb38a', '#f4ecff'], dark: true },
  { id: 'paper', name: 'Riso', colors: ['#f1ebde', '#2b4c8c', '#d9614a', '#ef5b7a', '#1c1b1a'] },
  { id: 'ice', name: 'Ice', colors: ['#05080c', '#2a6fd6', '#6fd3ff', '#eaffff', '#ffffff'], dark: true },
];

// Skyline: rows of history, each a row of extruded bars
const ROWS = 22, COLS = 26;
const BOX_V = QUAD_VERT_HEAD + `
out vec3 vCol;
out vec2 vC;
void main() {
  vec2 c = cornerOf(gl_VertexID) * 0.5 + 0.5;
  vec2 pos = mix(mix(aA.xy, aA.zw, c.x), mix(aB.xy, aB.zw, c.x), c.y);
  vCol = aC.rgb;
  vC = c;
  gl_Position = toClip(pos);
}`;
const BOX_F = PRELUDE.replace('in vec2 vUv;', 'in vec3 vCol;\nin vec2 vC;') + `
void main() { fragColor = vec4(vCol * (0.92 + 0.08 * vC.y), 1.0); }`;

class Spectrum implements ArtworkInstance {
  private p: Program;
  private pBox: Program;
  private boxes: Instances;
  private hist: Float32Array[] = [];
  private histAcc = 0;
  private yaw = 0;
  private turn = 0;
  private w64 = new Float32Array(64);
  private v = new Float32Array(SPEC_N);
  private pk = new Float32Array(SPEC_N);
  private hold = new Float32Array(SPEC_N);
  private pal = palettes[0];
  constructor(private ctx: ArtContext) {
    this.p = ctx.program('spectrum', FRAG);
    this.pBox = ctx.program('spectrum.box', BOX_F, BOX_V);
    this.boxes = new Instances(ctx.gl, ROWS * COLS * 3 + 8, 3);
    for (let i = 0; i < ROWS; i++) this.hist.push(new Float32Array(COLS));
  }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const lively = 0.5 + f.shared.lively;
    const fall = 0.25 + 0.6 * (f.params.fall ?? 0.5);
    for (let k = 0; k < SPEC_N; k++) {
      const t = Math.min(1, a.spectrum[k] * lively * 0.9);
      this.v[k] = env(this.v[k], t, f.realDt, 0.02, 0.08 + 0.2 * (f.params.smooth ?? 0.4));
      // peak caps: hold for a moment, then fall
      if (this.v[k] >= this.pk[k]) { this.pk[k] = this.v[k]; this.hold[k] = 0.35; }
      else if ((this.hold[k] -= f.realDt) <= 0) this.pk[k] = Math.max(this.v[k], this.pk[k] - f.realDt * fall);
    }
    const c = this.pal.colors.map(lin);
    const mode = Math.round(f.params.mode ?? 0);
    this.turn += f.dt * 0.04 * f.motion;
    for (let i = 0; i < 64; i++) this.w64[i] = a.wave[Math.floor((i / 64) * (WAVE_N - 1))];
    this.p.use().f('uAspect', f.aspect).f('uTime', f.time).f('uMode', mode === 4 ? 9 : mode === 5 ? 1 : mode)
      .f('uRiso', mode === 5 ? 1 : 0).f('uTurn', this.turn).fv('uW', this.w64)
      .f('uBars', Math.round(f.params.bars ?? 32)).f('uSeg', 18)
      .fv('uV', this.v).fv('uPk', this.pk)
      .v3('uBg', c[0]).v3('uLo', c[1]).v3('uMid', c[2]).v3('uHi', c[3]).v3('uCap', c[4]);
    blit(this.ctx.gl, out);
    if (mode === 4) this.skyline(f, out, c);
  }

  /** Skyline: the last seconds of the spectrum as rows of 3D bars receding into the distance. */
  private skyline(f: Frame, out: Target, c: [number, number, number][]) {
    const gl = this.ctx.gl;
    // a new row of history every 90 ms
    this.histAcc += f.dt;
    while (this.histAcc > 0.09) {
      this.histAcc -= 0.09;
      const row = this.hist.pop()!;
      for (let j = 0; j < COLS; j++) {
        const k0 = Math.floor((j / COLS) * SPEC_N), k1 = Math.max(k0 + 1, Math.floor(((j + 1) / COLS) * SPEC_N));
        let v = 0;
        for (let k = k0; k < k1; k++) v = Math.max(v, this.v[k]);
        row[j] = v;
      }
      this.hist.unshift(row);
    }
    // a slow drifting camera, plus the viewer's drag
    this.yaw += f.dt * 0.05 * f.motion;
    const yaw = 0.32 * Math.sin(this.yaw) + f.orbit.yaw;
    const pitch = 0.42 + 0.25 * Math.tanh(f.orbit.pitch * 1.5);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const A = f.aspect, fov = 1.25, camD = 7.5, camH = 3.4;
    const W = 5.6, D = 7.5, bw = W / COLS, bd = D / ROWS;
    const proj = (x: number, y: number, z: number): [number, number, number] => {
      // turn the world about the middle of the field, then view from in front and above
      const zc = z - D * 0.45;
      const xr = x * cy - zc * sy, zr = x * sy + zc * cy;
      const dy = y - camH, dz = zr + camD;
      const y2 = dy * cp + dz * sp, z2 = -dy * sp + dz * cp;
      return [A / 2 + (xr / z2) * fov, 0.47 + (y2 / z2) * fov, z2];
    };
    type Face = { d: number; q: number[]; col: number[] };
    const faces: Face[] = [];
    const ramp = (h: number) => {
      const t = Math.min(1, h);
      return t < 0.5 ? c[1].map((v, i) => v + (c[2][i] - v) * t * 2) : c[2].map((v, i) => v + (c[3][i] - v) * (t * 2 - 1));
    };
    const quad = (a: [number, number, number], b: [number, number, number], cc: [number, number, number], dd: [number, number, number], col: number[]) => {
      // keep only faces turned toward us (positive screen area)
      const area = (b[0] - a[0]) * (cc[1] - a[1]) - (b[1] - a[1]) * (cc[0] - a[0]);
      if (area <= 0) return;
      faces.push({ d: (a[2] + b[2] + cc[2] + dd[2]) / 4, q: [a[0], a[1], b[0], b[1], cc[0], cc[1], dd[0], dd[1]], col });
    };
    for (let i = 0; i < ROWS; i++) {
      const z0 = i * bd, z1 = z0 + bd * 0.78;
      const fog = Math.pow(1 - i / ROWS, 1.3);
      for (let j = 0; j < COLS; j++) {
        const h = 0.04 + 2.1 * this.hist[i][j];
        const x0 = -W / 2 + j * bw + bw * 0.12, x1 = x0 + bw * 0.76;
        const base = ramp(this.hist[i][j]);
        const mixBg = (k: number) => base.map((v, n) => (v * k) * fog + c[0][n] * (1 - fog));
        const P = (x: number, y: number, z: number) => proj(x, y, z);
        // front, back, left, right, top
        quad(P(x0, 0, z0), P(x1, 0, z0), P(x0, h, z0), P(x1, h, z0), mixBg(0.82));
        quad(P(x1, 0, z1), P(x0, 0, z1), P(x1, h, z1), P(x0, h, z1), mixBg(0.82));
        quad(P(x0, 0, z1), P(x0, 0, z0), P(x0, h, z1), P(x0, h, z0), mixBg(0.55));
        quad(P(x1, 0, z0), P(x1, 0, z1), P(x1, h, z0), P(x1, h, z1), mixBg(0.55));
        quad(P(x0, h, z0), P(x1, h, z0), P(x0, h, z1), P(x1, h, z1), mixBg(1.15));
      }
    }
    // painter's order: far to near
    faces.sort((p, q) => q.d - p.d);
    const n = Math.min(faces.length, this.boxes.max);
    const dta = this.boxes.data;
    for (let k = 0; k < n; k++) {
      const fc = faces[k], o = k * 12;
      dta.set(fc.q, o);
      dta[o + 8] = fc.col[0]; dta[o + 9] = fc.col[1]; dta[o + 10] = fc.col[2]; dta[o + 11] = 1;
    }
    out.bind();
    gl.disable(gl.BLEND);
    this.pBox.use().f('uAspect', A);
    this.boxes.draw(n);
  }
  dispose() { this.boxes.dispose(); }
}

export const spectrum: ArtworkDef = {
  id: 'spectrum',
  name: 'Spectrum',
  collection: 'Meters',
  blurb: 'The classic analyzer, made with care: LED meters, smooth bars, a mirrored hall, a circle of petals, a risograph print, or a 3D skyline of the last seconds.',
  palettes,
  roles: ['Background', 'Low', 'Mid', 'High', 'Peak cap'],
  tint: 2,
  controls: [
    { id: 'mode', label: 'Style', hint: 'How the bars are drawn', min: 0, max: 5, step: 1, default: 0, format: (v) => ['LED', 'Bars', 'Hall', 'Circle', 'Skyline', 'Riso'][Math.round(v)] ?? '' },
    { id: 'bars', label: 'Bars', hint: 'How many bars', min: 12, max: 64, step: 1, default: 32, format: (v) => String(Math.round(v)) },
    { id: 'smooth', label: 'Smoothing', hint: 'How smoothly the bars fall back', min: 0, max: 1, step: 0.01, default: 0.4 },
    { id: 'fall', label: 'Peak fall', hint: 'How quickly the peak caps drop', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.08, vignette: 0.2, lift: [0.003, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Spectrum(ctx),
  drift: 0.5,
  draggable: true,
  variants: [
    { name: 'LED meter', params: { mode: 0, bars: 32 }, palette: 'hifi' },
    { name: 'Skyline', params: { mode: 4, smooth: 0.5 }, palette: 'dusk' },
    { name: 'Amber LED', params: { mode: 0, bars: 24 }, palette: 'amber' },
    { name: 'Ice skyline', params: { mode: 4, smooth: 0.6 }, palette: 'ice' },
    { name: 'Hall', params: { mode: 2, bars: 40 }, palette: 'dusk' },
    { name: 'Petals', params: { mode: 3, bars: 40 }, palette: 'ice' },
    { name: 'Bars', params: { mode: 1, bars: 48, smooth: 0.6 }, palette: 'dusk' },
    { name: 'Riso print', params: { mode: 5, bars: 28 }, palette: 'paper' },
  ],
};
