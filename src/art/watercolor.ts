// Watercolor — pigment dropped into wet cold-press paper. Pigment is carried
// as optical density per channel, so overlapping washes mix subtractively like
// real glazes. It granulates in the paper's hollows, darkens at drying edges,
// and blooms when new water lands in a damp wash.

import { PRELUDE, Target, blit, type GL, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { paperGlsl } from './lib/gfx';
import { Rng, clamp, noise1 } from '../lib/rng';
import { env } from '../audio/features';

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
uniform vec4 uBA[${MAXB}];  // segment start xy, end xy
uniform vec4 uBB[${MAXB}];  // pigment density rgb, radius
uniform vec4 uBC[${MAXB}];  // water, seed, dryness, along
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
    float mob = pow(max(clamp(wa / 0.3, 0.0, 1.6), 1e-4), 1.7);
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
    vec4 A = uBA[i], B = uBB[i], C = uBC[i];
    // a brush segment: distance to the segment, a ragged edge, bristle streaks when dry
    vec2 ab = A.zw - A.xy;
    float L = max(length(ab), 1e-5);
    vec2 dir = ab / L;
    vec2 d = q - A.xy;
    float tt = clamp(dot(d, dir), 0.0, L);
    vec2 off = d - dir * tt;
    float r = B.a;
    float across = dot(off, vec2(-dir.y, dir.x)) / r;
    float rag = 1.0 + 0.22 * (vnoise(q * 38.0 + C.y) - 0.5) + 0.1 * (vnoise(q * 110.0 - C.y) - 0.5);
    float m = smoothstep(r * rag, r * rag * 0.82, length(off));
    float bristle = vnoise(vec2(across * 7.0 + C.y, (C.w + tt) * 1.5));
    m *= mix(1.0, smoothstep(C.z * 0.75, C.z * 0.75 + 0.12, bristle), C.z);
    sP = max(sP, B.rgb * m);
    sW = max(sW, C.x * m);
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
  private seed = Math.random() * 40;
  private ba = new Float32Array(MAXB * 4); private bb = new Float32Array(MAXB * 4);
  private pending: { x0: number; y0: number; x1: number; y1: number; r: number; water: number; pig: number[]; dry: number; along: number }[] = [];
  private bc = new Float32Array(MAXB * 4);
  private t = 0; private wait = 0;
  private dirty = true;
  // the brush
  private bx = 0; private by = 0; private heading = 0; private turn = 0;
  private painting = false; private load = 0; private along = 0; private strokeAge = 0;
  private pig: number[] = [0, 0, 0]; private pigIdx = 0; private press = 0; private fat = 1;
  private kickPrev = 0;
  private charge = 0; private chargeTo = 0; private pig2: number[] = [0, 0, 0];
  private trail: { x: number; y: number }[] = [];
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
    }
    this.dirty = true;
  }
  setPalette(p: Palette) { this.pal = p; }
  private density(hex: string, conc: number) {
    const c = lin(hex);
    return c.map((x) => -Math.log(Math.max(x, 0.02)) * conc);
  }
  /** Set the brush down somewhere with room, heading across the sheet. */
  private begin(f: Frame, big: boolean) {
    const r = this.rng, A = f.aspect;
    const pigs = this.pal.colors.slice(1);
    // brightness of the music picks between the pigments; consecutive strokes tend to change colour
    let idx = clamp(Math.floor((f.audio.centroid * 0.75 + r.next() * 0.35) * pigs.length), 0, pigs.length - 1);
    if (idx === this.pigIdx && r.chance(0.6)) idx = (idx + 1 + r.int(0, pigs.length - 2)) % pigs.length;
    this.pigIdx = idx;
    this.pig = this.density(pigs[idx], r.range(0.75, 1.15));
    this.pig2 = this.density(pigs[(idx + 1 + r.int(0, pigs.length - 2)) % pigs.length], r.range(0.8, 1.2));
    const left = r.chance(0.5);
    this.bx = left ? r.range(A * 0.08, A * 0.3) : r.range(A * 0.7, A * 0.92);
    this.by = r.range(0.2, 0.8);
    this.heading = (left ? 0 : Math.PI) + r.range(-0.6, 0.6) + (this.by > 0.5 ? -0.25 : 0.25) * (left ? 1 : -1);
    this.turn = r.range(-0.9, 0.9);
    this.painting = true;
    this.load = 1;
    this.along = r.next() * 10;
    this.strokeAge = 0;
    this.fat = big ? 2.2 : r.range(0.8, 1.25);
    this.trail = [];
  }
  /** A drop of another pigment into the wet stroke: wet-in-wet. */
  private drop(f: Frame) {
    if (this.trail.length < 4) return;
    const r = this.rng;
    const p = this.trail[Math.floor(r.next() * this.trail.length)];
    const pigs = this.pal.colors.slice(1);
    const rr = r.range(0.018, 0.04) * (f.params.size ?? 1);
    this.pending.push({ x0: p.x, y0: p.y, x1: p.x + 0.002, y1: p.y + 0.001, r: rr, water: 1.5, pig: this.density(pigs[(this.pigIdx + 1 + r.int(0, 2)) % pigs.length], r.range(0.45, 0.75)), dry: 0, along: 0 });
  }
  private stroke(f: Frame) {
    const a = f.audio, A = f.aspect;
    const lively = 0.4 + f.shared.lively * 1.2;
    const dt = f.dt;
    this.strokeAge += dt;
    // the brush travels faster with louder music and turns in long, calm arcs
    this.turn += (noise1(this.t * 0.3, 3) - 0.5) * 1.3 * dt - this.turn * 0.5 * dt;
    const speed = (0.07 + 0.32 * a.energyFast * lively) * f.motion;
    let h = this.heading + this.turn * dt;
    // stay on the sheet: lean back toward the middle near the edges
    const cx = A / 2 - this.bx, cy = 0.5 - this.by;
    const edge = Math.max(0, Math.abs(cx) / (A * 0.5) - 0.65) + Math.max(0, Math.abs(cy) / 0.5 - 0.6);
    if (edge > 0) {
      const want = Math.atan2(cy, cx);
      let dh = want - h; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      h += dh * Math.min(1, edge * 6 * dt);
    }
    this.heading = h;
    const x0 = this.bx, y0 = this.by;
    this.bx += Math.cos(h) * speed * dt;
    this.by += Math.sin(h) * speed * dt;
    // pressure: loudness presses the brush down, each beat swells it
    this.press = env(this.press, 0.25 + 0.6 * a.energySlow * lively, f.realDt, 0.3, 0.6);
    const swell = this.press;
    // bright hits charge the wet stroke with a second pigment, which bleeds in along it
    // eased both ways: the second colour bleeds in and out, it never pops
    this.chargeTo = Math.max(this.chargeTo * Math.exp(-f.realDt / 1.2), (a.snap > 0.45 ? a.snap : 0) * lively * 0.8);
    this.charge += (this.chargeTo - this.charge) * (1 - Math.exp(-f.realDt / 0.5));
    const pigNow = this.pig.map((v, i) => v * (1 - Math.min(0.85, this.charge)) + this.pig2[i] * Math.min(0.85, this.charge));
    const taperIn = Math.min(1, this.strokeAge / 0.35);
    const size = f.params.size ?? 1;
    // a broad, loaded brush whose pressure wanders along the stroke like a real hand
    const hand = 0.65 + 0.7 * noise1(this.along * 0.08 + this.strokeAge * 0.3, 21);
    const r = size * this.fat * (0.012 + 0.032 * swell) * hand * (0.35 + 0.65 * taperIn) * (0.5 + 0.5 * this.load);
    this.along += speed * dt * 40;
    const water = (f.params.water ?? 1) * (0.55 + 0.7 * this.load);
    const conc = 0.3 + 0.5 * this.load;
    this.pending.push({ x0, y0, x1: this.bx, y1: this.by, r, water, pig: pigNow.map((v) => v * conc), dry: clamp(1 - this.load * 1.6, 0, 0.85), along: this.along });
    this.trail.push({ x: this.bx, y: this.by });
    if (this.trail.length > 60) this.trail.shift();
    // the brush runs out of paint; louder music spends it faster
    this.load -= dt * (0.09 + 0.12 * a.energyFast) / this.fat;
    if (this.load < 0.08 || a.silence > 0.6) this.painting = false;
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    this.t += f.dt;
    if (this.dirty) { this.pPaper.use().f('uPx', this.px).f('uSeed', Math.random() * 10); blit(gl, this.paper); this.dirty = false; }
    // the music holds the brush: onsets set it down, loudness drives it, beats swell it,
    // bright hits drop a second colour into the wet stroke, silence lifts it
    this.wait += f.dt;
    const lively = 0.4 + f.shared.lively * 1.2;
    const kickHit = a.kick > 0.4 && a.kick > this.kickPrev + 0.12;
    this.kickPrev = a.kick;
    if (!this.painting && a.silence < 0.7 && (a.onset || kickHit || a.bigMoment || this.wait > 0.35) && this.wait > 0.25 / lively) this.begin(f, a.bigMoment);
    if (this.painting) { this.stroke(f); this.wait = 0; }
    if ((a.bigMoment || kickHit) && this.painting) { this.drop(f); if (a.bigMoment) this.drop(f); }

    const steps = this.ctx.preview ? 3 : 5;
    const stepDt = f.dt / steps;
    const water = f.params.water ?? 1;
    const half = a.silence > 0.5 ? 30 : 40;
    const fade = 1 - Math.pow(0.5, f.dt / half);
    for (let s = 0; s < steps; s++) {
      const n = s === 0 ? Math.min(MAXB, this.pending.length) : 0;
      for (let i = 0; i < n; i++) {
        const b = this.pending[i];
        this.ba.set([b.x0, b.y0, b.x1, b.y1], i * 4);
        this.bb.set([b.pig[0], b.pig[1], b.pig[2], b.r], i * 4);
        this.bc.set([b.water, this.seed, b.dry, b.along], i * 4);
      }
      if (s === 0) this.pending.splice(0, n);
      if (this.pending.length > MAXB * 2) this.pending.splice(0, this.pending.length - MAXB);
      this.b.bind();
      const p = this.pSim.use();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.a.tex[0]); gl.uniform1i(p.loc('uWet'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.a.tex[1]); gl.uniform1i(p.loc('uFix'), 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.paper.tex); gl.uniform1i(p.loc('uPaper'), 2);
      p.f('uRes', this.a.w, this.a.h).f('uAspect', f.aspect)
        .f('uDiff', Math.min(0.155, 80 * water * stepDt)).f('uCarry', 0.85)
        .f('uDep', 0.5 * stepDt).f('uEvap', 0.28 * stepDt / Math.max(0.5, water)).f('uEdge', 14 * stepDt)
        .f('uGran', f.params.granulation ?? 0.5).f('uFade', fade / steps).f('uTime', this.t).i('uN', n);
      if (n) p.v4('uBA', this.ba).v4('uBB', this.bb).v4('uBC', this.bc);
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
  collection: 'Painterly',
  blurb: 'A loaded brush the music moves: louder runs faster, beats swell the stroke, color bleeds into the wet.',
  palettes,
  roles: ['Paper', 'Pigment 1', 'Pigment 2', 'Pigment 3', 'Pigment 4'],
  tint: 1,
  controls: [
    { id: 'water', label: 'Water', hint: 'How wet the paper is and how far color runs', min: 0.4, max: 1.6, step: 0.01, default: 1 },
    { id: 'granulation', label: 'Granulation', hint: 'How much pigment settles into the paper grain', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'size', label: 'Brush size', hint: 'How broad the brush is', min: 1, max: 2.8, step: 0.01, default: 1.9 },
  ],
  finish: { grain: 0.03, bloom: 0, vignette: 0.12, lift: [0.004, 0.0035, 0.003], gain: [1, 0.995, 0.985], gamma: 1, saturation: 0.97 },
  ambientFps: 30,
  create: (ctx) => new Watercolor(ctx),
  variants: [
    { name: 'Garden Wet', params: { water: 1.15, granulation: 0.5, size: 1.9 }, palette: 'garden' },
    { name: 'Sea Bleed', params: { water: 1.5, granulation: 0.35, size: 2.4 }, palette: 'sea' },
    { name: 'Dusk Dry', params: { water: 0.55, granulation: 0.85, size: 1.5 }, palette: 'dusk' },
    { name: 'Ochre Wash', params: { water: 1.25, granulation: 0.65, size: 2.1 }, palette: 'ochre' },
  ],
};
