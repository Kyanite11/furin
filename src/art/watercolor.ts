// Watercolor — pigment dropped into wet cold-press paper. Pigment is carried
// as optical density per channel, so overlapping washes mix subtractively like
// real glazes. It granulates in the paper's hollows, darkens at drying edges,
// and blooms when new water lands in a damp wash.

import { PRELUDE, Target, blit, type GL, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { paperGlsl } from './lib/gfx';
import { Rng, clamp } from '../lib/rng';

const MAXB = 16;

const PAPER = PRELUDE + paperGlsl(0) + `
uniform float uPx;
uniform float uSeed;
void main() {
  vec2 q = gl_FragCoord.xy / uPx + uSeed * 17.0;
  vec3 t = paperTex(q, 0.0);
  fragColor = vec4(t, 1.0);
}`;

// two outputs: wet (rgb pigment density, a water) and fixed (rgb density)
const SIM = `#version 300 es
precision highp float;
precision highp int;
uniform highp int uZero_;
in vec2 vUv;
layout(location = 0) out vec4 oWet;
layout(location = 1) out vec4 oFix;
` + PRELUDE.split('out vec4 fragColor;')[1] + `
uniform sampler2D uWet, uFix, uPaper;
uniform vec2 uRes;
uniform float uAspect, uDiff, uCarry, uDep, uEvap, uEdge, uGran, uFade, uTime;
uniform int uN;
uniform vec4 uBA[${MAXB}];  // x, y, r, water
uniform vec4 uBB[${MAXB}];  // pigment density rgb, seed
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  ivec2 mx = ivec2(uRes) - 1;
  vec4 w = texelFetch(uWet, ip, 0);
  vec4 fx = texelFetch(uFix, ip, 0);
  vec2 uv = (vec2(ip) + 0.5) / uRes;
  vec3 pp = texture(uPaper, uv).rgb;
  float perm = 0.55 + 0.6 * pp.g + 0.3 * (pp.r - 0.5);
  vec3 concC = w.rgb / max(w.a, 0.03);
  float dW = 0.0; vec3 dP = vec3(0.0);
  for (int k = 0; k < 8 + uZero_; k++) {
    int kx = k < 3 ? k - 1 : (k == 3 ? -1 : (k == 4 ? 1 : k - 6));
    int ky = k < 3 ? -1 : (k < 5 ? 0 : 1);
    ivec2 jp = clamp(ip + ivec2(kx, ky), ivec2(0), mx);
    vec4 n = texelFetch(uWet, jp, 0);
    float wgt = (kx != 0 && ky != 0) ? 0.5 : 1.0;
    float wa = 0.5 * (n.a + w.a);
    float mob = pow(clamp(wa / 0.3, 0.0, 1.6), 1.7);
    float k2 = min(0.155, uDiff * wgt * perm * mob);
    float flow = k2 * (n.a - w.a);
    dW += flow;
    vec3 concN = n.rgb / max(n.a, 0.03);
    dP += flow * (flow > 0.0 ? concN : concC) * uCarry;
  }
  float water = max(0.0, w.a + dW);
  vec3 pig = max(vec3(0.0), w.rgb + dP);
  // drying front: pigment piles up at the edge
  float gx = texelFetch(uWet, clamp(ip + ivec2(1, 0), ivec2(0), mx), 0).a - texelFetch(uWet, clamp(ip - ivec2(1, 0), ivec2(0), mx), 0).a;
  float gy = texelFetch(uWet, clamp(ip + ivec2(0, 1), ivec2(0), mx), 0).a - texelFetch(uWet, clamp(ip - ivec2(0, 1), ivec2(0), mx), 0).a;
  float front = clamp(length(vec2(gx, gy)) / (water + 0.04), 0.0, 1.0);
  // granulation: settles faster in the paper's hollows
  float hollow = 1.0 - pp.r;
  float dry = 1.0 - smoothstep(0.01, 0.06, water);
  float rate = clamp(uDep * (0.6 + uGran * 1.6 * hollow) + uEdge * front + dry * 0.6, 0.0, 1.0);
  vec3 dep = pig * rate;
  pig -= dep;
  vec3 fixd = fx.rgb + dep;
  water = max(0.0, water * (1.0 - uEvap) - uEvap * 0.08 * (0.5 + 0.5 * perm));
  // new washes and drops (max-blend so they don't double where they overlap)
  vec2 q = vec2(uv.x * uAspect, uv.y);
  vec3 sP = vec3(0.0); float sW = 0.0;
  for (int i = 0; i < uN + uZero_; i++) {
    vec4 A = uBA[i], B = uBB[i];
    vec2 d = q - A.xy;
    float ang = atan(d.y, d.x);
    float wob = 1.0 + 0.42 * (vnoise(vec2(ang * 1.3 + B.w, B.w)) - 0.5) + 0.2 * (vnoise(vec2(ang * 4.0 - B.w, 3.0)) - 0.5) + 0.08 * (vnoise(vec2(ang * 13.0, B.w * 2.0)) - 0.5);
    float r = A.z * wob;
    float m = smoothstep(r, r * 0.9, length(d * vec2(0.75, 1.15)));
    sP = max(sP, B.rgb * m);
    sW = max(sW, A.w * m);
  }
  // water dropped into a damp wash pushes the old pigment outward (a bloom / backrun)
  float bloomPush = step(0.001, sW) * smoothstep(0.02, 0.25, water) * (1.0 - smoothstep(0.4, 0.9, water));
  pig *= 1.0 - 0.5 * bloomPush * smoothstep(0.0, 0.5, sW);
  pig = max(pig, sP);
  water = max(water, sW);
  // the paper slowly breathes the colour back out, unevenly
  float patchy = 0.6 + 0.8 * vnoise(q * 2.5 + uTime * 0.003);
  fixd *= 1.0 - uFade * patchy;
  oWet = vec4(min(pig, vec3(4.0)), min(water, 1.6));
  oFix = vec4(min(fixd, vec3(4.0)), 1.0);
}`;

const SHOW = PRELUDE + `
uniform sampler2D uWet, uFix, uPaper;
uniform vec3 uPaperCol;
void main() {
  vec4 w = texture(uWet, vUv);
  vec3 fx = texture(uFix, vUv).rgb;
  vec3 pp = texture(uPaper, vUv).rgb;
  vec3 paper = uPaperCol * (0.955 + 0.07 * pp.r) * (0.985 + 0.03 * pp.b);
  // pigment sits deeper in the tooth's hollows
  vec3 dens = fx * (0.7 + 0.7 * (1.0 - pp.r)) + w.rgb * 0.85;
  vec3 col = paper * exp(-dens);
  // wet paper glistens slightly darker
  col *= 1.0 - 0.06 * smoothstep(0.05, 0.6, w.a);
  fragColor = vec4(col, 1.0);
}`;

class MRT {
  tex: WebGLTexture[] = [];
  fbo: WebGLFramebuffer;
  constructor(private gl: GL, public w: number, public h: number, float: boolean) {
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      this.tex.push(t);
    }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  bind() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); }
  dispose() { const gl = this.gl; for (const t of this.tex) gl.deleteTexture(t); gl.deleteFramebuffer(this.fbo); }
}

const palettes: Palette[] = [
  // paper, pigments…
  { id: 'garden', name: 'Garden', colors: ['#f3ede1', '#c45a72', '#6e8a3e', '#4f86b0', '#d2a24a'] },
  { id: 'sea', name: 'Sea', colors: ['#f1ece2', '#1f4e79', '#2d3a5e', '#c99b4b', '#3e8a8a'] },
  { id: 'dusk', name: 'Dusk', colors: ['#f2ebe0', '#7a4a7e', '#a85a35', '#4a5560', '#d38a8a'] },
  { id: 'ochre', name: 'Ochre', colors: ['#f1e9da', '#b9824a', '#d6aa55', '#6b4f3a', '#8a8a4e'] },
];

class Watercolor implements ArtworkInstance {
  private a!: MRT; private b!: MRT;
  private paper!: Target;
  private pPaper: Program; private pSim: Program; private pShow: Program;
  private w = 0; private h = 0; private px = 1;
  private pal = palettes[0];
  private rng = new Rng();
  private ba = new Float32Array(MAXB * 4); private bb = new Float32Array(MAXB * 4);
  private pending: { x: number; y: number; r: number; water: number; pig: number[] }[] = [];
  private washes: { x: number; y: number; r: number; age: number }[] = [];
  private t = 0; private wait = 0;
  private dirty = true;
  constructor(private ctx: ArtContext) {
    this.pPaper = ctx.program('watercolor.paper', PAPER);
    this.pSim = ctx.program('watercolor.sim', SIM);
    this.pShow = ctx.program('watercolor.show', SHOW);
  }
  resize(w: number, h: number, pxPerCss: number) {
    if (w === this.w && h === this.h) return;
    const gl = this.ctx.gl;
    this.w = w; this.h = h; this.px = pxPerCss;
    this.paper?.dispose();
    this.paper = new Target(gl, w, h, false);
    const perCss = this.ctx.preview ? 0.8 : [0.4, 0.5, 0.62, 0.75][this.ctx.tier] ?? 0.5;
    const k = Math.min(perCss / Math.max(pxPerCss, 1e-3), 0.8);
    const sw = Math.max(64, Math.round(w * k)), sh = Math.max(64, Math.round(h * k));
    if (!this.a || this.a.w !== sw || this.a.h !== sh) {
      this.a?.dispose(); this.b?.dispose();
      this.a = new MRT(gl, sw, sh, this.ctx.caps.floatRT);
      this.b = new MRT(gl, sw, sh, this.ctx.caps.floatRT);
      this.washes = [];
    }
    this.dirty = true;
  }
  setPalette(p: Palette) { this.pal = p; }
  private density(hex: string, conc: number) {
    const c = lin(hex);
    return c.map((x) => -Math.log(Math.max(x, 0.02)) * conc);
  }
  private wash(f: Frame, big: boolean) {
    const r = this.rng, A = f.aspect;
    const a = f.audio;
    const pigs = this.pal.colors.slice(1);
    // centroid picks between the cooler and warmer pigments
    const idx = clamp(Math.floor((a.centroid * 0.8 + r.next() * 0.4) * pigs.length), 0, pigs.length - 1);
    const size = (f.params.size ?? 1);
    if (big) {
      let best = { x: A / 2, y: 0.5 }, bs = -1e9;
      for (let k = 0; k < 12; k++) {
        const x = r.range(A * 0.15, A * 0.85), y = r.range(0.2, 0.8);
        let s = -Math.min(Math.abs(x / A - 1 / 3), Math.abs(x / A - 2 / 3)) + r.next() * 0.3;
        for (const w of this.washes) s -= Math.exp(-w.age / 40) * 0.25 / (0.05 + Math.hypot(x - w.x, y - w.y));
        if (s > bs) { bs = s; best = { x, y }; }
      }
      const rad = r.range(0.06, 0.11) * size * (0.75 + 0.5 * a.energyFast);
      // a wash is brushed, not stamped: overlapping pools along a gentle curve,
      // densest where the brush landed, paler as it runs out
      const ang = r.range(-0.5, 0.5) + (r.chance(0.5) ? 0 : Math.PI);
      const bend = r.range(-0.8, 0.8);
      const n = r.int(4, 7);
      const conc = r.range(0.65, 1.1);
      const pig = pigs[idx];
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1) - 0.5;
        const aa = ang + bend * t;
        const x = best.x + Math.cos(aa) * t * rad * 3.2;
        const y = best.y + Math.sin(aa) * t * rad * 3.2 * 0.7 + Math.sin(t * 3 + bend) * rad * 0.3;
        const rr = rad * (0.65 + 0.45 * Math.sin(Math.PI * (t + 0.5))) * r.range(0.85, 1.15);
        this.pending.push({ x, y, r: rr, water: 1.25 * (f.params.water ?? 1), pig: this.density(pig, conc * (1.15 - 0.6 * (t + 0.5))) });
      }
      // sometimes a second pigment charged into the wet edge
      if (r.chance(0.55)) {
        const k = r.next() - 0.5;
        this.pending.push({ x: best.x + Math.cos(ang) * k * rad * 3, y: best.y + Math.sin(ang) * k * rad * 2 + rad * 0.4, r: rad * 0.6, water: 1.2, pig: this.density(pigs[(idx + 1) % pigs.length], conc * 0.8) });
      }
      this.washes.push({ ...best, r: rad * 1.8, age: 0 });
      if (this.washes.length > 8) this.washes.shift();
    } else if (this.washes.length) {
      // a drop into a recent, still-damp wash: wet-in-wet
      const w = this.washes[this.washes.length - 1 - Math.floor(r.next() * Math.min(2, this.washes.length))];
      const ang = r.next() * 6.28, d = Math.sqrt(r.next()) * w.r * 0.8;
      this.pending.push({ x: w.x + Math.cos(ang) * d, y: w.y + Math.sin(ang) * d, r: r.range(0.008, 0.025) * size, water: 0.9, pig: this.density(r.pick(pigs), r.range(0.6, 1.1)) });
    }
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    this.t += f.dt;
    for (const w of this.washes) w.age += f.dt;
    if (this.dirty) { this.pPaper.use().f('uPx', this.px).f('uSeed', Math.random() * 10); blit(gl, this.paper); this.dirty = false; }
    // bass blooms new washes; highs drop colour into wet ones
    this.wait += f.dt;
    const lively = 0.4 + f.shared.lively * 1.2;
    const coverage = this.washes.reduce((s, w) => s + Math.exp(-w.age / 40) * w.r * w.r * 12, 0);
    if (a.silence < 0.6 && coverage < 2.4 && ((a.onset && (a.bands[0] + a.bands[1]) * 0.5 > 0.45 && this.wait > 1.8 / lively) || this.wait > 7 || (a.bigMoment && this.wait > 1))) { this.wash(f, true); this.wait = 0; }
    if (a.onset && (a.bands[4] > 0.5 || a.bands[5] > 0.45) && this.rng.chance(0.5 * lively)) this.wash(f, false);
    if (!this.washes.length) this.wash(f, true);

    const steps = this.ctx.preview ? 3 : 5;
    const stepDt = f.dt / steps;
    const water = f.params.water ?? 1;
    const half = a.silence > 0.5 ? 25 : 70;
    const fade = 1 - Math.pow(0.5, f.dt / half);
    for (let s = 0; s < steps; s++) {
      const n = s === 0 ? Math.min(MAXB, this.pending.length) : 0;
      for (let i = 0; i < n; i++) {
        const b = this.pending[i];
        this.ba.set([b.x, b.y, b.r, b.water], i * 4);
        this.bb.set([b.pig[0], b.pig[1], b.pig[2], this.rng.next() * 30], i * 4);
      }
      if (s === 0) this.pending.splice(0, n);
      this.b.bind();
      const p = this.pSim.use();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.a.tex[0]); gl.uniform1i(p.loc('uWet'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.a.tex[1]); gl.uniform1i(p.loc('uFix'), 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.paper.tex); gl.uniform1i(p.loc('uPaper'), 2);
      p.f('uRes', this.a.w, this.a.h).f('uAspect', f.aspect)
        .f('uDiff', Math.min(0.155, 80 * water * stepDt)).f('uCarry', 0.85)
        .f('uDep', 0.5 * stepDt).f('uEvap', 0.28 * stepDt / Math.max(0.5, water)).f('uEdge', 40 * stepDt)
        .f('uGran', f.params.granulation ?? 0.5).f('uFade', fade / steps).f('uTime', this.t).i('uN', n);
      if (n) p.v4('uBA', this.ba).v4('uBB', this.bb);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const tmp = this.a; this.a = this.b; this.b = tmp;
    }
    out.bind();
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    const sp = this.pShow.use();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.a.tex[0]); gl.uniform1i(sp.loc('uWet'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.a.tex[1]); gl.uniform1i(sp.loc('uFix'), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.paper.tex); gl.uniform1i(sp.loc('uPaper'), 2);
    sp.v3('uPaperCol', lin(this.pal.colors[0]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  dispose() { this.a?.dispose(); this.b?.dispose(); this.paper?.dispose(); }
}

export const watercolor: ArtworkDef = {
  id: 'watercolor',
  name: 'Watercolor',
  collection: 'Ink & Paint',
  blurb: 'Pigment blooms into wet paper and dries in soft edges.',
  palettes,
  roles: ['Paper', 'Pigment 1', 'Pigment 2', 'Pigment 3', 'Pigment 4'],
  tint: 1,
  controls: [
    { id: 'water', label: 'Water', hint: 'How wet the paper is and how far colour runs', min: 0.4, max: 1.6, step: 0.01, default: 1 },
    { id: 'granulation', label: 'Granulation', hint: 'How much pigment settles into the paper grain', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'size', label: 'Wash size', hint: 'Size of each wash', min: 0.5, max: 1.6, step: 0.01, default: 1 },
  ],
  finish: { grain: 0.03, bloom: 0, vignette: 0.12, lift: [0.004, 0.0035, 0.003], gain: [1, 0.995, 0.985], gamma: 1, saturation: 0.97 },
  ambientFps: 30,
  create: (ctx) => new Watercolor(ctx),
};
