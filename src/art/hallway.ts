// Hallway — a corridor lined with the music. Both walls are made of tiles: up
// the wall runs the spectrum (bass at the floor, treble at the ceiling), and
// along it runs time, the newest moment far ahead and the past streaming
// toward you. A tile glows as brightly as its band played at that moment.
// The polished floor reflects the walls.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { SPEC_N } from '../audio/features';

const HIST = 128;
const ROWS = 16;   // tiles up the wall

const FRAG = PRELUDE + `
uniform sampler2D uHist;
uniform float uAspect, uHead, uScroll, uSway;
uniform vec3 uBg, uLo, uHi, uEdge;
vec3 wallAt(float z, float y, float side) {
  // z: distance into the hall (0 near .. 1 far); y: 0 floor .. 1 ceiling
  float t = z * ${HIST.toFixed(1)} - uScroll;            // which column of time
  float col = floor(t);
  float row = floor(y * ${ROWS.toFixed(1)});
  vec2 cell = vec2(fract(t), fract(y * ${ROWS.toFixed(1)}));
  // the newest moment is beside you; older ones flow away down the hall
  float idx = mod(uHead - col + ${(HIST * 4).toFixed(1)}, ${HIST.toFixed(1)});
  float band = (row + 0.5) / ${ROWS.toFixed(1)};
  float v = texture(uHist, vec2(band, (idx + 0.5) / ${HIST.toFixed(1)})).r;
  float gap = smoothstep(0.04, 0.12, cell.x) * smoothstep(0.96, 0.88, cell.x) * smoothstep(0.06, 0.14, cell.y) * smoothstep(0.94, 0.86, cell.y);
  vec3 c = mix(uLo, uHi, band) * (0.025 + 1.7 * v * v) * gap;
  c += uEdge * 0.03 * (1.0 - gap);
  return c;
}
void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  p.x -= uSway * 0.05;
  // a ray from the eye through the pixel, down a hall of half-width 1 and height 1.2
  vec3 rd = normalize(vec3(p.x, p.y + 0.05, 0.9));
  vec3 ro = vec3(uSway * 0.15, 0.0, 0.0);
  float W = 1.0, Hf = -0.55, Hc = 0.65;
  vec3 col = uBg;
  float tw = rd.x > 0.0 ? (W - ro.x) / rd.x : (-W - ro.x) / rd.x;
  float tf = rd.y < 0.0 ? (Hf - ro.y) / rd.y : 1e9;
  float tc = rd.y > 0.0 ? (Hc - ro.y) / rd.y : 1e9;
  float far = 26.0;
  if (tw < tf && tw < tc) {
    vec3 h = ro + rd * tw;
    float z = h.z / far;
    if (z < 1.0) col = wallAt(z, (h.y - Hf) / (Hc - Hf), sign(rd.x)) * (1.0 - z * 0.7) + uBg * z;
  } else if (tf < tc) {
    // the floor: dark and glossy, mirroring the walls
    vec3 h = ro + rd * tf;
    vec3 rr = vec3(rd.x, -rd.y, rd.z);
    float tw2 = rr.x > 0.0 ? (W - h.x) / rr.x : (-W - h.x) / rr.x;
    vec3 h2 = h + rr * tw2;
    float z = h2.z / far;
    vec3 refl = z < 1.0 ? wallAt(z, clamp((h2.y - Hf) / (Hc - Hf), 0.0, 1.0), sign(rr.x)) : vec3(0.0);
    col = uBg * 0.8 + refl * 0.28 * (1.0 - h.z / far);
    // a faint centre line receding
    col += uEdge * 0.06 * smoothstep(0.01, 0.0, abs(h.x)) * step(0.5, fract(h.z * 0.5 + uScroll * 0.2));
  } else {
    vec3 h = ro + rd * tc;
    col = uBg * 0.6 + uEdge * 0.02 * smoothstep(0.02, 0.0, abs(fract(h.z * 0.25 + uScroll * 0.1) - 0.5) - 0.48);
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // background, low tiles, high tiles, edges
  { id: 'night', name: 'Night', colors: ['#06050a', '#ff5ab0', '#5fd8ff', '#8a86a8'], dark: true },
  { id: 'amber', name: 'Amber', colors: ['#080604', '#ff7a2a', '#ffe0a0', '#8a7a62'], dark: true },
  { id: 'mint', name: 'Mint', colors: ['#030807', '#2fe0a0', '#e8fff4', '#6a8a80'], dark: true },
  { id: 'mono', name: 'Gallery', colors: ['#0a0a0a', '#c9c3b8', '#ffffff', '#5a5852'], dark: true },
];

class Hallway implements ArtworkInstance {
  private p: Program;
  private tex: WebGLTexture;
  private row = new Uint8Array(ROWS);
  private head = 0;
  private acc = 0;
  private scroll = 0;
  private sway = 0;
  private pal = palettes[0];
  constructor(private ctx: ArtContext) {
    this.p = ctx.program('hallway', FRAG);
    const gl = ctx.gl;
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, ROWS, HIST, 0, gl.RED, gl.UNSIGNED_BYTE, null);
  }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    const lively = 0.5 + f.shared.lively;
    // one new column of tiles every step; the hall scrolls smoothly between them
    const step = 0.05 + 0.08 * (1 - (f.params.speed ?? 0.5));
    this.acc += f.dt;
    while (this.acc >= step) {
      this.acc -= step;
      for (let r = 0; r < ROWS; r++) {
        const k0 = Math.floor((r / ROWS) * SPEC_N), k1 = Math.floor(((r + 1) / ROWS) * SPEC_N);
        let v = 0;
        for (let k = k0; k < k1; k++) v = Math.max(v, a.spectrum[k]);
        this.row[r] = Math.round(Math.min(1, v * lively * 1.5) * 255);
      }
      this.head = (this.head + 1) % HIST;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, this.head, ROWS, 1, gl.RED, gl.UNSIGNED_BYTE, this.row);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    }
    this.scroll = this.acc / step;
    this.sway += f.dt * 0.1;
    const c = this.pal.colors.map(lin);
    this.p.use().tex('uHist', this.tex).f('uAspect', f.aspect).f('uHead', this.head).f('uScroll', this.scroll)
      .f('uSway', (f.params.sway ?? 0.5) * Math.sin(this.sway))
      .v3('uBg', c[0]).v3('uLo', c[1]).v3('uHi', c[2]).v3('uEdge', c[3]);
    blit(gl, out);
  }
  dispose() { this.ctx.gl.deleteTexture(this.tex); }
}

export const hallway: ArtworkDef = {
  id: 'hallway',
  name: 'Hallway',
  collection: 'Signal',
  blurb: 'A corridor lined with the music: up each wall runs the spectrum, along it runs time, each moment flowing away down the hall. The polished floor reflects it.',
  palettes,
  roles: ['Background', 'Low tiles', 'High tiles', 'Edges'],
  tint: 1,
  controls: [
    { id: 'speed', label: 'Speed', hint: 'How fast the past streams toward you', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'sway', label: 'Sway', hint: 'How much you drift from side to side', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
  ],
  finish: { grain: 0.045, bloom: 0.1, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Hallway(ctx),
  variants: [
    { name: 'Night', palette: 'night' },
    { name: 'Amber', palette: 'amber', params: { speed: 0.3 } },
    { name: 'Mint', palette: 'mint', params: { speed: 0.8, sway: 0.9 } },
    { name: 'Gallery', palette: 'mono', params: { sway: 0 } },
  ],
};
