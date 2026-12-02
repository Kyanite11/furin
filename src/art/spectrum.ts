// Spectrum — the classic analyser, made with care. Bars of the spectrum, each
// with a peak that floats and falls slowly after a loud moment; the scale
// follows the music's own running peak, so quiet and loud tracks both fill it.
// Styles: Glass (rounded luminous bars on a glossy floor), Dots (a fine dot
// matrix), Mirror (bass in the middle, reaching up and down from a horizon),
// Radial (petals round a ring with the waveform inside), and Skyline: the last
// seconds as rows of extruded 3D bars running back into the distance.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N, WAVE_N } from '../audio/features';
import { Instances, QUAD_VERT_HEAD } from './lib/gfx';

const FRAG = PRELUDE + `
uniform float uAspect, uMode, uBars, uTime, uTurn;
uniform float uV[${SPEC_N}];
uniform float uW[64];      // the waveform, for the circle's inner ring
uniform float uPk[${SPEC_N}];
uniform vec3 uBg, uLo, uMid, uHi, uCap;
float bar(float x) {
  float fx = clamp(x, 0.0, 0.9999) * uBars;
  float i = floor(fx);
  // each bar reads its share of the 64 bands
  // (the top few bands are nearly always silent: leave them out so no bar is dead)
  float k = (i + 0.5) / uBars * ${(SPEC_N - 5).toFixed(1)};
  int ki = int(min(k, ${(SPEC_N - 1).toFixed(1)}));
  return uV[ki];
}
float peak(float x) {
  float fx = clamp(x, 0.0, 0.9999) * uBars;
  float k = (floor(fx) + 0.5) / uBars * ${(SPEC_N - 5).toFixed(1)};
  return uPk[int(min(k, ${(SPEC_N - 1).toFixed(1)}))];
}
vec3 ramp(float h) { h = clamp(h, 0.0, 1.0); return h < 0.5 ? mix(uLo, uMid, h * 2.0) : mix(uMid, uHi, h * 2.0 - 1.0); }
float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// one rounded bar of the field: (distance, height fraction along the bar, level)
vec3 barAt(vec2 p, float x0, float x1, float base, float H, bool mirrorX) {
  float u = (p.x - x0) / (x1 - x0);
  if (u < 0.0 || u > 1.0) return vec3(1e3, 0.0, 0.0);
  float cellW = (x1 - x0) / uBars;
  float ci = floor(u * uBars);
  float cx = x0 + (ci + 0.5) * cellW;
  float m = mirrorX ? abs((ci + 0.5) / uBars - 0.5) * 2.0 : (ci + 0.5) / uBars;
  float v = bar(m);
  float hw = cellW * 0.32;
  float h = max(v * H, hw * 2.0);
  float d = sdBox(p - vec2(cx, base + h * 0.5), vec2(hw, h * 0.5), hw);
  return vec3(d, clamp((p.y - base) / max(h, 1e-4), 0.0, 1.0), v);
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float A = uAspect;
  // a soft studio backdrop: a little light behind the middle of the field
  vec3 col = uBg * (0.9 + 0.2 * smoothstep(0.9, 0.0, length((p - vec2(A * 0.5, 0.45)) * vec2(0.7, 1.0))));
  float mode = uMode;
  if (mode > 8.5) {
    // the skyline's backdrop: dark, with a low glow where the bars meet the horizon
    col = uBg + uMid * 0.06 * exp(-abs(p.y - 0.6) * 9.0) + uHi * 0.025 * exp(-abs(p.y - 0.62) * 30.0);
    fragColor = vec4(col, 1.0);
    return;
  }
  float x0 = A * 0.1, x1 = A * 0.9;
  if (mode < 0.5) {
    // GLASS: rounded luminous bars on a glossy floor, colour running bass to treble
    float base = 0.24, H = 0.62;
    vec3 b = barAt(p, x0, x1, base, H, false);
    float u = clamp((p.x - x0) / (x1 - x0), 0.0, 1.0);
    vec3 c = ramp(u);
    float aa = fwidth(p.y) * 1.2 + 1e-5;   // (not fwidth of the distance: it jumps at the field's edges)
    col += c * 0.16 * exp(-max(b.x, 0.0) * 55.0) * step(0.02, b.z) * step(base, p.y);
    float lit = (1.0 - smoothstep(-aa, aa, b.x)) * step(base, p.y);
    float cellW = (x1 - x0) / uBars;
    float inX = fract(u * uBars);
    vec3 body = c * (0.45 + 0.75 * b.y) + vec3(0.12) * smoothstep(0.32, 0.4, inX) * smoothstep(0.5, 0.42, inX) * b.y;
    col = mix(col, body, lit);
    // the peak: a small floating capsule above each bar
    float ci = floor(u * uBars);
    float pk = peak((ci + 0.5) / uBars);
    float pd = sdBox(p - vec2(x0 + (ci + 0.5) * cellW, base + pk * H + 0.018), vec2(cellW * 0.32, 0.004), 0.004);
    col = mix(col, uCap, (1.0 - smoothstep(-aa, aa, pd)) * step(0.03, pk) * step(0.0, u) * step(u, 1.0));
    // the floor: a dark glossy reflection fading away from the bars
    if (p.y < base) {
      vec2 q = vec2(p.x, base + (base - p.y) * 1.15);
      vec3 rb = barAt(q, x0, x1, base, H, false);
      float rl = (1.0 - smoothstep(-aa, aa, rb.x)) * exp(-(base - p.y) * 9.0);
      col = mix(col, c * (0.4 + 0.5 * rb.y), rl * 0.32);
      col += uMid * 0.02 * exp(-(base - p.y) * 20.0);
    }
    col = mix(col, uMid * 0.35, smoothstep(0.0015, 0.0, abs(p.y - base)) * 0.6 * step(x0 - 0.02, p.x) * step(p.x, x1 + 0.02));
  } else if (mode < 1.5) {
    // DOTS: a fine dot matrix; lit dots glow in the palette, unlit ones are barely there
    float base = 0.18, H = 0.66;
    float u = (p.x - x0) / (x1 - x0);
    float rows = floor(uBars * H / (x1 - x0) * A + 0.5);
    rows = clamp(rows, 10.0, 40.0);
    if (u > 0.0 && u < 1.0 && p.y > base && p.y < base + H) {
      float ci = floor(u * uBars);
      float ry = (p.y - base) / H * rows;
      float ri = floor(ry);
      vec2 cell = vec2(fract(u * uBars), fract(ry)) - 0.5;
      cell.y *= (H / rows) / ((x1 - x0) / uBars);
      float r = length(cell);
      float aa = fwidth(r) * 1.2 + 1e-5;
      float dotm = 1.0 - smoothstep(0.34 - aa, 0.34 + aa, r);
      float v = bar((ci + 0.5) / uBars), pk = peak((ci + 0.5) / uBars);
      float on = step(ri + 0.5, v * rows);
      vec3 c = ramp(ri / rows);
      col = mix(col, c, dotm * (on + 0.05));
      col += c * 0.1 * on * exp(-r * 6.0);
      col = mix(col, uCap, dotm * step(abs(ri - floor(pk * rows)), 0.5) * step(0.03, pk));
    }
  } else if (mode < 2.5) {
    // MIRROR: bass in the middle, treble to both sides, each bar reaching up and down from a horizon
    float base = 0.5, H = 0.34;
    float u = (p.x - x0) / (x1 - x0);
    float y = abs(p.y - base);
    vec3 b = barAt(vec2(p.x, base + y - 0.004), x0, x1, base, H, true);
    float aa = fwidth(p.y) * 1.2 + 1e-5;   // (not fwidth of the distance: it jumps at the field's edges)
    float m = abs(clamp(u, 0.0, 1.0) - 0.5) * 2.0;
    vec3 c = ramp(m);
    col += c * 0.14 * exp(-max(b.x, 0.0) * 50.0) * step(0.02, b.z);
    float lit = 1.0 - smoothstep(-aa, aa, b.x);
    col = mix(col, c * (0.5 + 0.7 * b.y) * (p.y < base ? 0.7 : 1.0), lit);
    col = mix(col, uCap, smoothstep(0.0012, 0.0, abs(p.y - base)) * 0.35 * step(x0, p.x) * step(p.x, x1));
  } else {
    // RADIAL: rounded petals radiating from a ring, bass at the bottom, mirrored; it turns
    // slowly, and the waveform runs round the inside
    vec2 c = vec2(uAspect * 0.5, 0.5);
    vec2 d = p - c;
    float r = length(d);
    float a = atan(d.x, -d.y) + uTurn;
    a = mod(a + 3.14159, 6.28318) - 3.14159;
    float m = abs(a) / 3.14159;
    float R0 = 0.17;
    // each petal is drawn with its neighbours, so glows overlap instead of ending at a hard ray
    float slot = floor(a / 3.14159 * uBars);
    float aa = fwidth(r) * 1.3 + 1e-5;
    vec3 glow = vec3(0.0);
    for (int j = -2; j <= 2; j++) {
      float k = slot + float(j);
      float ci = k >= 0.0 ? k : -k - 1.0;
      if (ci >= uBars) ci = 2.0 * uBars - 1.0 - ci;      // past the top, onto the other side
      float mk = (ci + 0.5) / uBars;
      float v = bar(mk), pk = peak(mk);
      float ac = (k + 0.5) / uBars * 3.14159 - uTurn;
      vec2 dir = vec2(sin(ac), -cos(ac));
      float along = dot(d, dir), across = abs(dot(d, vec2(-dir.y, dir.x)));
      float len = 0.28 * v;
      float halfW = 3.14159 / uBars * (R0 + 0.5 * len) * 0.36;
      float t = clamp((along - R0) / max(len, 1e-4), 0.0, 1.0);
      float cap = length(vec2(across, along - (R0 + clamp(along - R0, 0.0, len)))) - halfW;
      vec3 c3 = ramp(mk);
      glow = max(glow, c3 * 0.16 * exp(-max(cap, 0.0) * 40.0) * step(0.02, v));
      col = mix(col, c3 * (0.5 + 0.6 * t), (1.0 - smoothstep(-aa, aa, cap)) * step(R0 - halfW, along));
      float pd = length(d - dir * (R0 + 0.28 * pk + 0.02)) - halfW * 0.7;
      col = mix(col, uCap, (1.0 - smoothstep(-aa, aa, pd)) * step(0.03, pk));
    }
    col += glow * smoothstep(R0 - 0.03, R0, r);
    // mirrored round the ring (like the petals) so the trace meets itself with no seam
    float ws = (atan(d.x, -d.y) + 3.14159) / 6.28318;
    float wa = (1.0 - abs(2.0 * ws - 1.0)) * 63.0;
    int wi = int(wa);
    float wv = mix(uW[wi], uW[min(wi + 1, 63)], fract(wa));
    float ring = abs(r - (R0 * 0.72 + wv * 0.045)) - 0.0015;
    col = mix(col, uMid, (1.0 - smoothstep(0.0, fwidth(r) * 1.5, ring)) * 0.85);
    col += uMid * 0.05 * exp(-abs(r - R0 * 0.72) * 30.0);
  }
  fragColor = vec4(col, 1.0);
}
`;

const palettes: Palette[] = [
  // background, low, mid, high, peak
  { id: 'dusk', name: 'Dusk', colors: ['#0b0910', '#5a4fd6', '#d46ad8', '#ffb38a', '#f4ecff'], dark: true },
  { id: 'amber', name: 'Amber', colors: ['#0d0906', '#9a4a18', '#e89a3e', '#ffe0a8', '#fff4dc'], dark: true },
  { id: 'ice', name: 'Ice', colors: ['#05080c', '#2a6fd6', '#6fd3ff', '#eaffff', '#ffffff'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#04090a', '#1f8f7a', '#5fe0b8', '#f2e6b8', '#f6fff8'], dark: true },
  { id: 'paper', name: 'Paper', colors: ['#f1ebde', '#2b4c8c', '#7a5fa8', '#d9614a', '#1c1b1a'] },
]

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
  private norm = 0.5;
  private vs = new Float32Array(SPEC_N);
  private pks = new Float32Array(SPEC_N);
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
    // the scale follows the music's running peak (slow to fall), so the bars always use the height
    let mx = 0;
    for (let k = 0; k < SPEC_N; k++) mx = Math.max(mx, this.v[k]);
    this.norm = Math.max(mx, this.norm * Math.exp(-f.realDt / 6), 0.25);
    const g = 0.88 / this.norm;
    for (let k = 0; k < SPEC_N; k++) { this.vs[k] = Math.min(1, this.v[k] * g); this.pks[k] = Math.min(1, this.pk[k] * g); }
    const c = this.pal.colors.map(lin);
    const mode = Math.min(4, Math.round(f.params.mode ?? 0));
    this.turn += f.dt * 0.04 * f.motion;
    for (let i = 0; i < 64; i++) this.w64[i] = a.wave[Math.floor((i / 64) * (WAVE_N - 1))];
    this.p.use().f('uAspect', f.aspect).f('uTime', f.time).f('uMode', mode === 4 ? 9 : mode)
      .f('uTurn', this.turn).fv('uW', this.w64)
      .f('uBars', Math.round(f.params.bars ?? 40))
      .fv('uV', this.vs).fv('uPk', this.pks)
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
        for (let k = k0; k < k1; k++) v = Math.max(v, this.vs[k]);
        row[j] = v;
      }
      this.hist.unshift(row);
    }
    // a slow drifting camera, plus the viewer's drag
    this.yaw += f.dt * 0.05 * f.motion;
    const yaw = 0.32 * Math.sin(this.yaw) + f.orbit.yaw;
    const pitch = 0.42 + 0.25 * Math.tanh(f.orbit.pitch * 1.5);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const A = f.aspect, fov = 1.25, camD = 7.5 / (f.orbit.zoom ?? 1), camH = 3.4;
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
  blurb: 'The classic analyzer, made with care: luminous glass bars, a fine dot matrix, a mirrored horizon, a circle of petals, or a 3D skyline of the last seconds.',
  palettes,
  roles: ['Background', 'Low', 'Mid', 'High', 'Peak cap'],
  tint: 2,
  controls: [
    { id: 'mode', label: 'Style', hint: 'How the bars are drawn', min: 0, max: 4, step: 1, default: 0, hidden: true, format: (v) => ['Glass', 'Dots', 'Mirror', 'Radial', 'Skyline'][Math.round(v)] ?? '' },
    { id: 'bars', label: 'Bars', hint: 'How many bars', min: 12, max: 64, step: 1, default: 40, format: (v) => String(Math.round(v)) },
    { id: 'smooth', label: 'Smoothing', hint: 'How smoothly the bars fall back', min: 0, max: 1, step: 0.01, default: 0.4 },
    { id: 'fall', label: 'Peak fall', hint: 'How quickly the peak caps drop', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.08, vignette: 0.2, lift: [0.003, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Spectrum(ctx),
  drift: 0.5,
  draggable: true,
  variants: [
    { name: 'Glass', params: { mode: 0, bars: 40 }, palette: 'dusk' },
    { name: 'Skyline', params: { mode: 4, smooth: 0.5 }, palette: 'dusk' },
    { name: 'Dot matrix', params: { mode: 1, bars: 48 }, palette: 'amber' },
    { name: 'Mirror', params: { mode: 2, bars: 56, smooth: 0.5 }, palette: 'ice' },
    { name: 'Radial', params: { mode: 3, bars: 40 }, palette: 'jade' },
    { name: 'Ice skyline', params: { mode: 4, smooth: 0.6 }, palette: 'ice' },
    { name: 'Amber glass', params: { mode: 0, bars: 28 }, palette: 'amber' },
    { name: 'Ink dots', params: { mode: 1, bars: 40 }, palette: 'paper' },
  ],
};
