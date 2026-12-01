// Minimal WebGL2 core: context, async program compile (KHR_parallel_shader_compile,
// never blocking on COMPILE/LINK status), render targets and a fullscreen pass.
// Follows GRAPHICS-PERFORMANCE-STANDARDS.md.

export type GL = WebGL2RenderingContext;

export interface GLCaps {
  floatRT: boolean; // can render to RGBA16F
  parallel: { COMPLETION_STATUS_KHR: number } | null;
  lose: WEBGL_lose_context | null;
}

export function createContext(canvas: HTMLCanvasElement): { gl: GL; caps: GLCaps } | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
    desynchronized: false,
  }) as GL | null;
  if (!gl) return null;
  const cbf = gl.getExtension('EXT_color_buffer_float');
  const cbh = gl.getExtension('EXT_color_buffer_half_float');
  const parallel = gl.getExtension('KHR_parallel_shader_compile') as GLCaps['parallel'];
  const lose = gl.getExtension('WEBGL_lose_context');
  return { gl, caps: { floatRT: !!(cbf || cbh), parallel, lose } };
}

// ---------------------------------------------------------------------------
// Programs

export const VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const PRELUDE = `#version 300 es
precision highp float;
precision highp int;
uniform highp int uZero_;
in vec2 vUv;
out vec4 fragColor;
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i), b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0)), d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p, int oct) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < oct + uZero_; i++) {
    s += a * vnoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.13;
    a *= 0.5;
  }
  return s;
}
// interleaved gradient noise, for dithering
float ign(vec2 px) { return fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715)))); }
`;

export class Program {
  prog: WebGLProgram;
  vs: WebGLShader;
  fs: WebGLShader;
  ok = false;
  failed = false;
  private locs = new Map<string, WebGLUniformLocation | null>();
  private units = 0;
  constructor(private gl: GL, public name: string, fragSrc: string, vertSrc = VERT) {
    this.vs = compile(gl, gl.VERTEX_SHADER, vertSrc);
    this.fs = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
    this.prog = gl.createProgram()!;
    gl.attachShader(this.prog, this.vs);
    gl.attachShader(this.prog, this.fs);
    gl.linkProgram(this.prog);
  }
  /** Poll without blocking. Returns true once linked (or failed). */
  poll(caps: GLCaps): boolean {
    if (this.ok || this.failed) return true;
    const gl = this.gl;
    if (caps.parallel && !gl.getProgramParameter(this.prog, caps.parallel.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(this.prog, gl.LINK_STATUS)) {
      console.error(`[furin] program ${this.name} failed`, gl.getProgramInfoLog(this.prog), gl.getShaderInfoLog(this.fs), gl.getShaderInfoLog(this.vs));
      this.failed = true;
      return true;
    }
    this.ok = true;
    return true;
  }
  use() {
    this.gl.useProgram(this.prog);
    this.units = 0;
    return this;
  }
  loc(n: string) {
    let l = this.locs.get(n);
    if (l === undefined) {
      l = this.gl.getUniformLocation(this.prog, n);
      this.locs.set(n, l);
    }
    return l;
  }
  f(n: string, x: number, y?: number, z?: number, w?: number) {
    const l = this.loc(n);
    if (!l) return this;
    const gl = this.gl;
    if (w !== undefined) gl.uniform4f(l, x, y!, z!, w);
    else if (z !== undefined) gl.uniform3f(l, x, y!, z);
    else if (y !== undefined) gl.uniform2f(l, x, y);
    else gl.uniform1f(l, x);
    return this;
  }
  i(n: string, x: number) {
    const l = this.loc(n);
    if (l) this.gl.uniform1i(l, x);
    return this;
  }
  v3(n: string, a: ArrayLike<number>) {
    const l = this.loc(n);
    if (l) this.gl.uniform3fv(l, a as Float32Array);
    return this;
  }
  /** float[] uniform (pass the name without [0]). */
  fv(n: string, a: Float32Array) {
    const l = this.loc(n + '[0]');
    if (l) this.gl.uniform1fv(l, a);
    return this;
  }
  v4(n: string, a: Float32Array) {
    const l = this.loc(n);
    if (l) this.gl.uniform4fv(l, a);
    return this;
  }
  tex(n: string, t: WebGLTexture) {
    const l = this.loc(n);
    const gl = this.gl;
    const u = this.units++;
    gl.activeTexture(gl.TEXTURE0 + u);
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (l) gl.uniform1i(l, u);
    return this;
  }
  dispose() {
    const gl = this.gl;
    gl.deleteProgram(this.prog);
    gl.deleteShader(this.vs);
    gl.deleteShader(this.fs);
  }
}

function compile(gl: GL, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return s; // never query COMPILE_STATUS here
}

// ---------------------------------------------------------------------------
// Render targets

export class Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  /**
   * `f32`: full 32-bit float where supported. Use it for simulations that multiply
   * their state every step: GPUs round half-float writes toward zero, so a slow fade
   * on RGBA16F runs many times faster than intended.
   */
  constructor(public gl: GL, public w: number, public h: number, float: boolean, linear = true, wrap: number = gl.CLAMP_TO_EDGE, f32 = false) {
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    const full = f32 && float && !!gl.getExtension('EXT_color_buffer_float');
    if (full && linear && !gl.getExtension('OES_texture_float_linear')) linear = false;
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (full) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null);
    else if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  bind() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.w, this.h);
  }
  clear(r = 0, g = 0, b = 0, a = 0) {
    const gl = this.gl;
    this.bind();
    gl.clearColor(r, g, b, a);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  dispose() {
    this.gl.deleteTexture(this.tex);
    this.gl.deleteFramebuffer(this.fbo);
  }
}

export class PingPong {
  a: Target;
  b: Target;
  constructor(gl: GL, w: number, h: number, float: boolean, linear = true, f32 = false) {
    this.a = new Target(gl, w, h, float, linear, gl.CLAMP_TO_EDGE, f32);
    this.b = new Target(gl, w, h, float, linear, gl.CLAMP_TO_EDGE, f32);
  }
  get read() { return this.a; }
  get write() { return this.b; }
  swap() { const t = this.a; this.a = this.b; this.b = t; }
  get w() { return this.a.w; }
  get h() { return this.a.h; }
  clear(r = 0, g = 0, b = 0, a = 0) { this.a.clear(r, g, b, a); this.b.clear(r, g, b, a); }
  dispose() { this.a.dispose(); this.b.dispose(); }
}

/** Draw the fullscreen triangle into `target` (null = canvas). */
export function blit(gl: GL, target: Target | null, w?: number, h?: number) {
  if (target) target.bind();
  else {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w ?? gl.drawingBufferWidth, h ?? gl.drawingBufferHeight);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
