// Studio — the tools a mixing engineer watches, laid out as one calm screen:
// an analyser with peak hold on a frequency and level grid, a spectrogram
// scrolling through the last seconds, an oscilloscope, a vectorscope and a
// loudness history. Everything you see is literally the sound.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N, WAVE_N } from '../audio/features';

const HIST = 256;   // spectrogram columns
const LOUD = 512;   // loudness history samples

const FRAG = PRELUDE + `
uniform sampler2D uHist, uWave, uLoud, uLabels;
uniform float uAspect, uHead, uLHead;
uniform float uSpec[${SPEC_N}];
uniform float uPeak[${SPEC_N}];
uniform vec3 uBg, uLine, uFill, uHot, uGrid;
float specAt(float u, int which) {
  float fx = clamp(u, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)} - 0.001;
  int i = int(fx);
  float t = fx - float(i);
  float a = which == 0 ? uSpec[i] : uPeak[i];
  float b = which == 0 ? uSpec[min(i + 1, ${SPEC_N - 1})] : uPeak[min(i + 1, ${SPEC_N - 1})];
  return mix(a, b, t * t * (3.0 - 2.0 * t));
}
vec3 heat(float v) {
  // the spectrogram's colour ramp: background → fill → line → hot
  v = clamp(v, 0.0, 1.0);
  vec3 c = mix(uBg, uFill, smoothstep(0.0, 0.35, v));
  c = mix(c, uLine, smoothstep(0.3, 0.7, v));
  return mix(c, uHot, smoothstep(0.7, 1.0, v));
}
float panelLine(float d, float w) { return smoothstep(w, 0.0, abs(d)); }
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec3 col = uBg;
  float W = uAspect;
  float m = 0.035;                       // outer margin
  float split = W * 0.66;                // left column | right column
  // ---------- left: analyser (top), spectrogram (middle), scope (bottom)
  vec4 A = vec4(m, 0.64, split - m * 0.5, 0.965);
  vec4 S = vec4(m, 0.27, split - m * 0.5, 0.61);
  vec4 O = vec4(m, 0.035, split - m * 0.5, 0.24);
  // ---------- right: vectorscope (top), loudness (bottom)
  vec4 V = vec4(split + m * 0.5, 0.42, W - m, 0.965);
  vec4 L = vec4(split + m * 0.5, 0.035, W - m, 0.39);
  float px = 1.0 / 900.0;
  // panel frames
  for (int i = 0; i < 5; i++) {
    vec4 R = i == 0 ? A : i == 1 ? S : i == 2 ? O : i == 3 ? V : L;
    if (p.x > R.x && p.x < R.z && p.y > R.y && p.y < R.w) col = mix(uBg, uGrid, 0.06);
    float edge = min(min(abs(p.x - R.x), abs(p.x - R.z)), min(abs(p.y - R.y), abs(p.y - R.w)));
    bool inside = p.x > R.x - px && p.x < R.z + px && p.y > R.y - px && p.y < R.w + px;
    if (inside) col = mix(col, uGrid, panelLine(edge, px * 1.2) * 0.6);
  }
  // analyser: log-frequency grid, level grid, filled spectrum, peak hold
  if (p.x > A.x && p.x < A.z && p.y > A.y && p.y < A.w) {
    vec2 q = vec2((p.x - A.x) / (A.z - A.x), (p.y - A.y) / (A.w - A.y));
    // decade lines at 100 Hz, 1 kHz, 10 kHz on the 40 Hz–14 kHz log axis
    for (int k = 0; k < 3; k++) {
      float hz = k == 0 ? 100.0 : k == 1 ? 1000.0 : 10000.0;
      float x = log(hz / 40.0) / log(350.0);
      col = mix(col, uGrid, panelLine(q.x - x, 0.0015) * 0.35);
    }
    for (int k = 1; k < 5; k++) col = mix(col, uGrid, panelLine(q.y - float(k) * 0.2, 0.003) * 0.18);
    float v = specAt(q.x, 0), pk = specAt(q.x, 1);
    float aa = fwidth(q.y) * 1.5;
    col = mix(col, uFill, smoothstep(v + aa, v - aa, q.y) * (0.25 + 0.55 * q.y / max(v, 0.05)));
    col = mix(col, uLine, smoothstep(aa * 1.8, 0.0, abs(q.y - v)));
    col = mix(col, uHot, smoothstep(aa * 1.2, 0.0, abs(q.y - pk)) * 0.7);
  }
  // spectrogram: time runs right to left, low frequencies at the bottom
  if (p.x > S.x && p.x < S.z && p.y > S.y && p.y < S.w) {
    vec2 q = vec2((p.x - S.x) / (S.z - S.x), (p.y - S.y) / (S.w - S.y));
    float col01 = fract(uHead / ${HIST.toFixed(1)} - (1.0 - q.x));
    float v = texture(uHist, vec2(q.y, col01)).r;
    col = heat(v);
  }
  // oscilloscope: the wave, centred and auto-gained
  if (p.x > O.x && p.x < O.z && p.y > O.y && p.y < O.w) {
    vec2 q = vec2((p.x - O.x) / (O.z - O.x), (p.y - O.y) / (O.w - O.y));
    col = mix(col, uGrid, panelLine(q.y - 0.5, 0.008) * 0.25);
    float w = texture(uWave, vec2(q.x, 0.5)).r * 2.0 - 1.0;
    float y = 0.5 + w * 0.42;
    float aa = fwidth(q.y) * 1.2 + abs(dFdx(y)) * 0.6;
    col = mix(col, uLine, smoothstep(aa + 0.012, 0.0, abs(q.y - y)));
  }
  // vectorscope: the wave against itself a moment later, on a diamond
  if (p.x > V.x && p.x < V.z && p.y > V.y && p.y < V.w) {
    vec2 c = vec2((V.x + V.z) * 0.5, (V.y + V.w) * 0.5);
    float R = min(V.z - V.x, V.w - V.y) * 0.42;
    vec2 d = (p - c) / R;
    float dia = abs(abs(d.x) + abs(d.y) - 1.0);
    col = mix(col, uGrid, smoothstep(0.012, 0.0, dia) * 0.5);
    col = mix(col, uGrid, (smoothstep(0.006, 0.0, abs(d.x)) + smoothstep(0.006, 0.0, abs(d.y))) * 0.2 * step(abs(d.x) + abs(d.y), 1.0));
    // the trace is drawn from the wave texture: brute force over 128 points, cheap at this size
    float best = 1e3;
    for (int i = 0; i < 128 + uZero_; i++) {
      float s = float(i) / 128.0;
      float a = texture(uWave, vec2(s, 0.5)).r * 2.0 - 1.0;
      float b = texture(uWave, vec2(s + 0.025, 0.5)).r * 2.0 - 1.0;
      vec2 pt = vec2(a - b, a + b) * 1.6;
      best = min(best, length(d - pt));
    }
    col = mix(col, uFill, smoothstep(0.05, 0.0, best) * 0.6);
    col = mix(col, uLine, smoothstep(0.015, 0.0, best));
  }
  // loudness: the last seconds as a filled line, with a target band
  if (p.x > L.x && p.x < L.z && p.y > L.y && p.y < L.w) {
    vec2 q = vec2((p.x - L.x) / (L.z - L.x), (p.y - L.y) / (L.w - L.y));
    float t = fract(uLHead / ${LOUD.toFixed(1)} - (1.0 - q.x));
    float v = texture(uLoud, vec2(t, 0.5)).r * 0.88;
    col = mix(col, uHot, smoothstep(0.004, 0.0, abs(q.y - 0.7)) * 0.6);
    float aa = fwidth(q.y) * 1.5;
    col = mix(col, uFill, smoothstep(v + aa, v - aa, q.y) * 0.45);
    col = mix(col, uLine, smoothstep(aa * 2.0, 0.0, abs(q.y - v)));
  }
  // labels, prepared once on a canvas
  vec4 lab = texture(uLabels, vUv);
  col = mix(col, uGrid * 1.6, lab.a * 0.85);
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // background, line, fill, hot, grid
  { id: 'console', name: 'Console', colors: ['#0b0c0d', '#7fe0c8', '#2f6f8f', '#ffb15e', '#8c938f'], dark: true },
  { id: 'magma', name: 'Magma', colors: ['#09060b', '#ff9a5a', '#7a2a8f', '#ffe2a0', '#9a8fa0'], dark: true },
  { id: 'amber', name: 'Amber', colors: ['#0d0906', '#ffb15e', '#6a3512', '#fff0c8', '#9a8670'], dark: true },
  { id: 'paper', name: 'Paper', colors: ['#efe8da', '#1d3557', '#9ab0c0', '#b5442b', '#6a6560'] },
];

function makeTex(gl: WebGL2RenderingContext, w: number, h: number) {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, null);
  return t;
}

class Studio implements ArtworkInstance {
  private p: Program;
  private hist: WebGLTexture; private wave: WebGLTexture; private loud: WebGLTexture; private labels: WebGLTexture;
  private head = 0; private lhead = 0;
  private row = new Uint8Array(SPEC_N);
  private wrow = new Uint8Array(WAVE_N);
  private sm = new Float32Array(SPEC_N);
  private pk = new Float32Array(SPEC_N);
  private loudV = 0;
  private acc = 0; private lacc = 0;
  private pal = palettes[0];
  private labelsFor = '';
  constructor(private ctx: ArtContext) {
    this.p = ctx.program('studio', FRAG);
    const gl = ctx.gl;
    this.hist = makeTex(gl, SPEC_N, HIST);
    this.wave = makeTex(gl, WAVE_N, 1);
    this.loud = makeTex(gl, LOUD, 1);
    this.labels = gl.createTexture()!;
  }
  resize(w: number, h: number) {
    const key = `${w}x${h}`;
    if (key === this.labelsFor) return;
    this.labelsFor = key;
    // frequency and panel labels, drawn once
    const cw = Math.min(2048, w), ch = Math.round(cw * h / w);
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    const fs = Math.max(9, Math.round(ch * 0.016));
    g.font = `${fs}px "Hanken Grotesk", system-ui, sans-serif`;
    const A = w / h, m = 0.035, split = A * 0.66;
    const X = (x: number) => (x / A) * cw, Y = (y: number) => (1 - y) * ch;
    const ax0 = m, ax1 = split - m * 0.5;
    for (const [hz, s] of [[100, '100 Hz'], [1000, '1 kHz'], [10000, '10 kHz']] as [number, string][]) {
      const u = Math.log(hz / 40) / Math.log(350);
      g.fillText(s, X(ax0 + (ax1 - ax0) * u) + 4, Y(0.64) - 6);
    }
    g.fillText('SPECTRUM', X(ax0) + 6, Y(0.965) + fs + 4);
    g.fillText('SPECTROGRAM', X(ax0) + 6, Y(0.61) + fs + 4);
    g.fillText('WAVEFORM', X(ax0) + 6, Y(0.24) + fs + 4);
    g.fillText('VECTORSCOPE', X(split + m * 0.5) + 6, Y(0.965) + fs + 4);
    g.fillText('LOUDNESS', X(split + m * 0.5) + 6, Y(0.39) + fs + 4);
    const gl = this.ctx.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.labels);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    for (let k = 0; k < SPEC_N; k++) {
      this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.02, 0.12);
      this.pk[k] = Math.max(this.sm[k], this.pk[k] - f.realDt * 0.12);
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    // spectrogram: one column every ~30 ms
    this.acc += f.realDt;
    while (this.acc > 0.03) {
      this.acc -= 0.03;
      for (let k = 0; k < SPEC_N; k++) this.row[k] = Math.round(Math.min(1, a.spectrum[k]) * 255);
      gl.bindTexture(gl.TEXTURE_2D, this.hist);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, this.head % HIST, SPEC_N, 1, gl.RED, gl.UNSIGNED_BYTE, this.row);
      this.head++;
    }
    // loudness history every ~20 ms
    this.loudV = env(this.loudV, a.level, f.realDt, 0.2, 0.6);
    this.lacc += f.realDt;
    while (this.lacc > 0.02) {
      this.lacc -= 0.02;
      gl.bindTexture(gl.TEXTURE_2D, this.loud);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, this.lhead % LOUD, 0, 1, 1, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([Math.round(this.loudV * 255)]));
      this.lhead++;
    }
    for (let i = 0; i < WAVE_N; i++) this.wrow[i] = Math.round((Math.max(-1, Math.min(1, a.wave[i] * 0.9)) * 0.5 + 0.5) * 255);
    gl.bindTexture(gl.TEXTURE_2D, this.wave);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WAVE_N, 1, gl.RED, gl.UNSIGNED_BYTE, this.wrow);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const c = this.pal.colors.map(lin);
    this.p.use().tex('uHist', this.hist).tex('uWave', this.wave).tex('uLoud', this.loud).tex('uLabels', this.labels)
      .f('uAspect', f.aspect).f('uHead', this.head % HIST).f('uLHead', this.lhead % LOUD)
      .fv('uSpec', this.sm).fv('uPeak', this.pk)
      .v3('uBg', c[0]).v3('uLine', c[1]).v3('uFill', c[2]).v3('uHot', c[3]).v3('uGrid', c[4]);
    blit(gl, out);
  }
  dispose() {
    const gl = this.ctx.gl;
    for (const t of [this.hist, this.wave, this.loud, this.labels]) gl.deleteTexture(t);
  }
}

export const studio: ArtworkDef = {
  id: 'studio',
  name: 'Studio',
  collection: 'Meters',
  blurb: 'The tools a mixing engineer watches: analyzer with peak hold, spectrogram, waveform, vectorscope and loudness. Everything here is literally the sound.',
  palettes,
  roles: ['Background', 'Line', 'Fill', 'Hot', 'Grid'],
  tint: 1,
  controls: [],
  finish: { grain: 0.03, bloom: 0.05, vignette: 0.1, lift: [0.002, 0.002, 0.002], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Studio(ctx),
};
