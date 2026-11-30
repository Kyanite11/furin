// Shared drawing tools for artworks: ribbons (pen/brush lines as one
// triangle strip per draw), instanced quads (particles, strokes), and paper.

import { PRELUDE, type GL } from '../../gl/core';

// ---------------------------------------------------------------- ribbons
// Each point: x, y (frame units: x in [0,aspect], y in [0,1]), half-width, alpha, along (arc length).
export const RIBBON_VERT = `#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in vec4 aData; // across(-1..1), along, alpha, width
uniform float uAspect;
out vec4 vData;
void main() {
  vData = aData;
  gl_Position = vec4(aPos.x / uAspect * 2.0 - 1.0, aPos.y * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Fragment prelude for ribbon shaders: vData.x across (±1 at the edge), .y along, .z alpha, .w half-width (frame units).
 *  ribbonCoverage(px) gives anti-aliased coverage; px = frame units per pixel. */
export const RIBBON_FRAG_HEAD = PRELUDE.replace('in vec2 vUv;', 'in vec4 vData;') + `
float ribbonCoverage(float px) {
  float d = (abs(vData.x) - 1.0) * vData.w / px;
  // thin lines: fade alpha with width instead of shrinking below a pixel
  return clamp(0.5 - d, 0.0, 1.0);
}
`;

export class Ribbon {
  private vao: WebGLVertexArrayObject;
  private buf: WebGLBuffer;
  private data: Float32Array;
  private n = 0;
  private cap: number;
  constructor(private gl: GL, maxVerts = 8192) {
    this.cap = maxVerts;
    this.data = new Float32Array(maxVerts * 6);
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
    gl.bindVertexArray(null);
  }
  reset() { this.n = 0; }
  get count() { return this.n; }
  private push(x: number, y: number, across: number, along: number, alpha: number, w: number) {
    if (this.n >= this.cap) return;
    const o = this.n * 6;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = across; d[o + 3] = along; d[o + 4] = alpha; d[o + 5] = w;
    this.n++;
  }
  /**
   * Append a polyline as a strip (joined to previous strips with degenerate triangles).
   * pts: flat array of [x, y, halfWidth, alpha] per point. `along0` is the arc length at the first point.
   */
  line(pts: ArrayLike<number>, px: number, along0 = 0) {
    const m = Math.floor(pts.length / 4);
    if (m < 2) return;
    let along = along0;
    const first = this.n;
    for (let i = 0; i < m; i++) {
      const x = pts[i * 4], y = pts[i * 4 + 1], hw = pts[i * 4 + 2], a = pts[i * 4 + 3];
      const i0 = Math.max(0, i - 1), i1 = Math.min(m - 1, i + 1);
      let tx = pts[i1 * 4] - pts[i0 * 4], ty = pts[i1 * 4 + 1] - pts[i0 * 4 + 1];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      if (i > 0) along += Math.hypot(x - pts[(i - 1) * 4], y - pts[(i - 1) * 4 + 1]);
      // widen by ~1.5 px so the fragment shader can anti-alias the edge
      const hwc = Math.max(hw, px * 0.35);
      const w = hwc + px * 1.5;
      const ac = w / hwc;
      const nx = -ty * w, ny = tx * w;
      if (i === 0 && first > 0) { this.push(x + nx, y + ny, ac, along, a, hwc); }
      this.push(x + nx, y + ny, ac, along, a, hwc);
      this.push(x - nx, y - ny, -ac, along, a, hwc);
    }
    // degenerate tail so the next strip doesn't connect
    const o = (this.n - 1) * 6;
    this.push(this.data[o], this.data[o + 1], this.data[o + 2], this.data[o + 3], this.data[o + 4], this.data[o + 5]);
  }
  draw() {
    const gl = this.gl;
    if (this.n < 3) return;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * 6);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.n);
    gl.bindVertexArray(null);
  }
  dispose() {
    this.gl.deleteBuffer(this.buf);
    this.gl.deleteVertexArray(this.vao);
  }
}

// ---------------------------------------------------------------- instanced quads
/** Per-instance data: `stride` floats, exposed as attributes 1.. (vec4 each). Quad corners come from gl_VertexID. */
export class Instances {
  private vao: WebGLVertexArrayObject;
  private buf: WebGLBuffer;
  data: Float32Array;
  count = 0;
  constructor(private gl: GL, public max: number, public vec4s = 2) {
    this.data = new Float32Array(max * vec4s * 4);
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < vec4s; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, vec4s * 16, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    gl.bindVertexArray(null);
  }
  draw(count = this.count) {
    const gl = this.gl;
    if (!count) return;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, count * this.vec4s * 4);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    gl.bindVertexArray(null);
  }
  dispose() {
    this.gl.deleteBuffer(this.buf);
    this.gl.deleteVertexArray(this.vao);
  }
}

/** Vertex prelude for instanced quads: corner in [-1,1]² as `corner`. */
export const QUAD_VERT_HEAD = `#version 300 es
precision highp float;
layout(location=1) in vec4 aA;
layout(location=2) in vec4 aB;
layout(location=3) in vec4 aC;
uniform float uAspect;
vec2 cornerOf(int id) {
  int k = id % 6;
  return vec2(k == 1 || k == 2 || k == 4 ? 1.0 : -1.0, k == 2 || k == 4 || k == 5 ? 1.0 : -1.0);
}
vec4 toClip(vec2 p) { return vec4(p.x / uAspect * 2.0 - 1.0, p.y * 2.0 - 1.0, 0.0, 1.0); }
`;

// ---------------------------------------------------------------- blending helpers
export function blendAlpha(gl: GL) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
export function blendAdd(gl: GL) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
export function blendPremul(gl: GL) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
export function blendOff(gl: GL) { gl.disable(gl.BLEND); }

// ---------------------------------------------------------------- paper
/**
 * GLSL for paper textures, evaluated in CSS px (`q`). Returns height-ish 0..1 in .r,
 * fibre/structure in .g, fine tooth in .b. Kinds: 0 cold-press, 1 laid (chain lines), 2 canvas weave, 3 smooth.
 */
export const PAPER_GLSL = `
float ridge1(vec2 p) { return 1.0 - abs(2.0 * vnoise(p) - 1.0); }
vec3 paperTex(vec2 q, float kind) {
  float cloud = fbm(q * 0.006, 4);
  float tooth = vnoise(q * 0.6) * 0.55 + vnoise(q * 1.4) * 0.45;
  float h = cloud;
  float g = 0.0;
  if (kind < 0.5) {
    // cold-press: rounded pits and bumps a few px wide
    float b = fbm(q * 0.09, 3);
    h = b * 0.75 + cloud * 0.25;
    g = smoothstep(0.45, 0.75, b);
  } else if (kind < 1.5) {
    // laid paper: fine laid lines and wider chain lines
    float laid = 0.5 + 0.5 * sin(q.y * 0.95 + vnoise(q * 0.02) * 2.0);
    float chain = smoothstep(0.92, 1.0, 0.5 + 0.5 * sin(q.x * 0.028));
    h = cloud * 0.6 + laid * 0.25 + chain * 0.15;
    g = laid * 0.5 + chain;
  } else if (kind < 2.5) {
    // canvas weave
    vec2 w = q * 0.42;
    float warp = 0.5 + 0.5 * sin(w.x * 3.14159) * (0.6 + 0.4 * vnoise(w * 0.3));
    float weft = 0.5 + 0.5 * sin(w.y * 3.14159) * (0.6 + 0.4 * vnoise(w.yx * 0.3 + 4.0));
    float checker = step(0.5, fract(floor(w.x) * 0.5 + floor(w.y) * 0.5));
    h = mix(warp, weft, checker) * 0.7 + cloud * 0.3;
    g = h;
  }
  return vec3(h, g, tooth);
}
`;
