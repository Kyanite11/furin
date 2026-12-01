// Ridges — the last few seconds of the spectrum as ridgelines receding into
// the distance. New sound enters at the front and drifts back; the bass sits
// in the middle and the highs spread to both sides. Near ridges hide the far
// ones, like hills at dusk.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { PRELUDE, blit } from '../gl/core';
import type { Program } from '../gl/core';
import { env, SPEC_N } from '../audio/features';

const FILL_VERT = `#version 300 es
layout(location=0) in vec2 aPos;
uniform float uAspect;
void main() { gl_Position = vec4(aPos.x / uAspect * 2.0 - 1.0, aPos.y * 2.0 - 1.0, 0.0, 1.0); }`;
// a large low moon behind the range (drawn first, so the ridges hide it)
const MOON = PRELUDE + `
uniform float uAspect, uTime, uShow;
uniform vec2 uC;
uniform float uR;
uniform vec3 uCol, uStar;
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec3 col = vec3(0.0);
  // stars that breathe slowly, thinning toward the horizon
  vec2 sp = p * 210.0;
  vec2 cell = floor(sp);
  float h = hash12(cell);
  float tw = 0.55 + 0.45 * sin(uTime * (0.4 + h * 0.8) + h * 40.0);
  col += uStar * step(0.9965, h) * (1.0 - smoothstep(0.04, 0.32, length(fract(sp) - 0.5))) * tw * 0.35 * smoothstep(0.5, 0.95, vUv.y);
  if (uShow > 0.5) {
    float d = length(p - uC);
    float disc = smoothstep(uR + 0.002, uR - 0.002, d);
    float maria = 0.9 + 0.1 * fbm((p - uC) * 9.0, 3);
    col += uCol * (disc * 0.55 * maria + exp(-max(d - uR, 0.0) * 9.0) * 0.07);
  }
  // thin high cloud drifting across, catching a little of the moonlight
  float cl = smoothstep(0.55, 0.8, fbm(vec2(p.x * 1.4 - uTime * 0.012, p.y * 7.0), 4)) * smoothstep(0.55, 0.85, vUv.y);
  col = col * (1.0 - cl * 0.6) + uCol * cl * 0.025;
  fragColor = vec4(col, 1.0);
}`;
const FILL_FRAG = PRELUDE.replace('in vec2 vUv;', '') + `
uniform float uOcc;
void main() { fragColor = vec4(0.0, 0.0, 0.0, uOcc); }`;

const palettes: Palette[] = [
  // background, near ridge, far ridge
  { id: 'dusk', name: 'Dusk', colors: ['#0c0a10', '#ffb27a', '#7b6bd6'], dark: true },
  { id: 'paper', name: 'Night paper', colors: ['#0e0d0c', '#f1e6d2', '#6f6a62'], dark: true },
  { id: 'sea', name: 'Sea', colors: ['#050a0e', '#8fe3ff', '#2b5f9e'], dark: true },
  { id: 'ember', name: 'Ember', colors: ['#0d0706', '#ff7a45', '#7a2a3a'], dark: true },
];

const LINES = 44;
const PTS = 96;

class Ridges extends FlowArt {
  private hist: Float32Array[] = [];
  private head = 0;
  private acc = 0;
  private cur = new Float32Array(SPEC_N);
  private pFill: Program;
  private pMoon: Program;
  private vao: WebGLVertexArrayObject;
  private buf: WebGLBuffer;
  private fill = new Float32Array((PTS * 2 + 2) * 2);
  private pts: number[] = [];
  constructor(ctx: ArtContext) {
    super(ctx, 'ridges', palettes[0]);
    this.pFill = ctx.program('ridges.fill', FILL_FRAG, FILL_VERT);
    this.pMoon = ctx.program('ridges.moon', MOON);
    for (let i = 0; i < LINES; i++) this.hist.push(new Float32Array(SPEC_N));
    const gl = ctx.gl;
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fill.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);
  }
  protected warp(): Warp {
    // no trails: the history is drawn explicitly as ridges
    return { zoom: 1, rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1, keep: 0 };
  }
  protected draw(f: Frame) {
    const gl = this.ctx.gl;
    const a = f.audio;
    // the newest ridge follows the music live; every `step` seconds it is
    // pushed back into the history
    for (let k = 0; k < SPEC_N; k++) this.cur[k] = env(this.cur[k], a.spectrum[k], f.realDt, 0.02, 0.08);
    const step = 0.05 + 0.08 * (1 - (f.params.speed ?? 0.5));
    this.acc += f.dt;
    while (this.acc >= step) {
      this.acc -= step;
      this.head = (this.head + 1) % LINES;
      this.hist[this.head].set(this.cur);
    }
    const frac = this.acc / step;
    const A = this.aspect;
    // the camera sways slowly, as if gliding over the range
    const cx = A / 2 + 0.03 * Math.sin(this.t * 0.06) * A;
    {
      // the moon crosses the sky over several minutes, rising and setting behind the range
      const mc = this.col(1), sc = this.col(2);
      const ang = 0.35 + this.t * 0.006;
      const mx = A / 2 + A * 0.42 * Math.cos(ang), my = 0.6 + 0.26 * Math.sin(ang);
      this.pMoon.use().f('uAspect', A).f('uTime', this.t).f('uShow', (f.params.moon ?? 1) > 0.5 ? 1 : 0)
        .f('uC', mx, my).f('uR', 0.1).f('uCol', mc[0], mc[1], mc[2]).f('uStar', sc[0] * 0.5 + 0.5, sc[1] * 0.5 + 0.5, sc[2] * 0.5 + 0.5);
      blit(gl, this.fb.read);
    }
    const height = 0.22 + 0.26 * (f.params.height ?? 0.5);
    const zoom = 0.72 + 0.65 * (f.params.zoom ?? 0.45);
    const wire = (f.params.wire ?? 0) > 0.5;
    const near = this.col(1), far = this.col(2);
    // Track longitudinal mesh vertices when Terrain Wireframe mode is enabled
    const cols = 19;
    const gridX = wire ? new Float32Array((LINES + 1) * cols) : null;
    const gridY = wire ? new Float32Array((LINES + 1) * cols) : null;
    const gridF = wire ? new Float32Array(LINES + 1) : null;

    // far to near, so nearer ridges cover the ones behind
    for (let j = LINES; j >= 0; j--) {
      const spec = j === 0 ? this.cur : this.hist[(this.head - (j - 1) + LINES * 2) % LINES];
      const d = j === 0 ? 0 : (j - 1 + frac) / LINES;     // 0 front .. 1 back
      const s = 1 / (1 + d * 2.6);
      const base = 0.86 - 0.78 * s;
      const W = A * 1.35 * zoom * s;
      const pts = this.pts;
      pts.length = 0;
      const fill = this.fill;
      let o = 0;
      // the far ridges dissolve gradually into the dusk
      const fade = Math.pow(1 - d, 0.8) * (1 - smoothstep01(0.35, 1, d));
      if (gridF) gridF[j] = fade;
      const hw = this.px * (j === 0 ? 1.6 : 1.0 + 0.4 * s);
      for (let i = 0; i < PTS; i++) {
        const u = i / (PTS - 1);
        const m = Math.abs(u - 0.5) * 2;                    // 0 center (bass) .. 1 edge (highs)
        const fk = Math.pow(m, 1.25) * (SPEC_N - 1.001);
        // Catmull-Rom between bars: smooth peaks, no corners
        const k1 = Math.floor(fk), t = fk - k1;
        const p0 = spec[Math.max(0, k1 - 1)], p1 = spec[k1], p2 = spec[Math.min(SPEC_N - 1, k1 + 1)], p3 = spec[Math.min(SPEC_N - 1, k1 + 2)];
        let v = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
        v = Math.max(0, v - 0.18) / 0.82;
        v = v * v * (1.6 - 0.6 * v);
        const taper = Math.min(1, Math.sin(Math.PI * u) * 3);
        const x = cx + (u - 0.5) * W;
        const y = base + v * height * s * taper;
        pts.push(x, y, hw, fade * (0.45 + 0.9 * Math.min(1, v * 1.3)));
        fill[o++] = x; fill[o++] = y;
        fill[o++] = x; fill[o++] = base - 0.002;
        if (gridX && gridY && i % 5 === 0) {
          const ci = i / 5;
          if (ci < cols) { gridX[j * cols + ci] = x; gridY[j * cols + ci] = y; }
        }
      }
      if (!wire) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.bindVertexArray(this.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, fill, 0, o);
        this.pFill.use().f('uAspect', A).f('uOcc', 1 - smoothstep01(0.5, 1, d));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, o / 2);
        gl.bindVertexArray(null);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const c = near.map((x, i) => x + (far[i] - x) * Math.min(1, d * 1.3));
      this.line(pts, c, c, j === 0 ? 1.2 : wire ? 0.65 : 0.95, j === 0 ? 5 : 0, 0);
    }
    // Longitudinal perspective survey lines in Terrain Mesh mode (silky smooth, zero stutter)
    if (wire && gridX && gridY && gridF) {
      for (let ci = 0; ci < cols; ci++) {
        const pts = this.pts;
        pts.length = 0;
        for (let j = 0; j <= LINES; j++) {
          pts.push(gridX[j * cols + ci], gridY[j * cols + ci], this.px * 0.75, gridF[j] * 0.55);
        }
        this.line(pts, near, far, 0.55, 0, 1.2);
      }
    }
  }
  dispose() {
    super.dispose();
    this.ctx.gl.deleteBuffer(this.buf);
    this.ctx.gl.deleteVertexArray(this.vao);
  }
}

function smoothstep01(a: number, b: number, x: number) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }


export const ridges: ArtworkDef = {
  id: 'ridges',
  name: 'Ridges',
  collection: 'Signal',
  blurb: 'The last few seconds of sound as ridgelines receding into the dusk. Bass in the middle, highs to the sides.',
  palettes,
  roles: ['Background', 'Near', 'Far'],
  tint: 1,
  controls: [
    { id: 'wire', label: 'Style', hint: 'Solid silhouetted ridges or wireframe terrain mesh', min: 0, max: 1, step: 1, default: 0, format: (v) => (v > 0.5 ? 'Terrain' : 'Ridges') },
    { id: 'speed', label: 'Speed', hint: 'How fast the ridges recede', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'height', label: 'Height', hint: 'How tall the peaks rise', min: 0, max: 1, step: 0.01, default: 0.65 },
    { id: 'moon', label: 'Moon', hint: 'A low moon behind the range', min: 0, max: 1, step: 1, default: 1, format: (v) => (v > 0.5 ? 'On' : 'Off') },
    { id: 'zoom', label: 'Zoom', hint: 'Narrow range or wide panoramic terrain', min: 0, max: 1, step: 0.01, default: 0.45, group: 'camera' },
  ],
  finish: { grain: 0.05, bloom: 0.06, vignette: 0.2, lift: [0.004, 0.003, 0.005], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Ridges(ctx),
  variants: [
    { name: 'Dusk Ridges', params: { wire: 0, speed: 0.5, height: 0.65, moon: 1, zoom: 0.45 }, palette: 'dusk' },
    { name: 'Terrain Mesh', params: { wire: 1, speed: 0.55, height: 0.72, moon: 1, zoom: 0.72 }, palette: 'sea' },
    { name: 'Night Paper', params: { wire: 0, speed: 0.45, height: 0.9, moon: 1, zoom: 0.5 }, palette: 'paper' },
    { name: 'Ember Survey', params: { wire: 1, speed: 0.35, height: 0.6, moon: 0, zoom: 0.6 }, palette: 'ember' },
  ],
};
