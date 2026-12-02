// Watercolor — a botanical study painted wet-in-wet while you listen. The
// composition (a blossoming branch, a wisteria vine, or a meadow) is laid out
// first and drawn at the pace of the music; every flower belongs to one of
// eight bands and blooms when its band swells: petals dropped wet, a second
// colour bled into the heart, a few dry stamens. Racemes and stems grow while
// their band plays. Old paint slowly breathes back into the paper.
//
// Pigment is carried as optical density per channel, so overlapping washes mix
// subtractively like real glazes. It granulates in the paper's hollows,
// darkens at drying edges, and blooms when new water lands in a damp wash.

import { PRELUDE, Target, blit, type GL, type Program } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { paperGlsl } from './lib/gfx';
import { Rng, noise1 } from '../lib/rng';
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
    // 32-bit float where possible: GPUs round half-float render-target writes toward
    // zero, and five sim steps a frame would then bleach the paint in seconds
    const f32 = float && !!gl.getExtension('EXT_color_buffer_float');
    const filt = f32 && !gl.getExtension('OES_texture_float_linear') ? gl.NEAREST : gl.LINEAR;
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (f32) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null);
      else if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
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
  // paper, blossom, leaf, sky & shadow, heart
  { id: 'garden', name: 'Camellia', colors: ['#f3ede1', '#c4506e', '#5f7f38', '#86a8c4', '#d9a23f'] },
  { id: 'plum', name: 'Plum', colors: ['#f2ece0', '#a8304f', '#6b7a3a', '#bdb6a8', '#e2bf55'] },
  { id: 'dusk', name: 'Wisteria', colors: ['#f2ebe0', '#7d55a8', '#6e8a4a', '#d6a6a0', '#e0b050'] },
  { id: 'ochre', name: 'Poppy', colors: ['#f1e9da', '#c8452c', '#7b8a3e', '#d8c49a', '#3a2c2a'] },
  { id: 'sea', name: 'Iris', colors: ['#f1ece2', '#3d5ea6', '#4f7a52', '#9bb8c9', '#d8a838'] },
];

/** One brush movement: a path of [x, y, radius, concentration] that is laid down at `rate` points per second. */
interface Job {
  /** a branch or vine: drawn at the pace the music sets, and the sites along it wait for it */
  structure?: boolean;
  pts: number[][];
  i: number;
  acc: number;
  rate: number;
  delay: number;
  pig: number[];
  water: number;
  dry: number;
  along: number;
}
/** A place in the composition that one band of the music paints. */
interface Site {
  x: number; y: number;
  band: number;            // 0..7, low to high
  kind: 'blossom' | 'raceme' | 'stem';
  gate: number;            // structure path index that must be painted first (−1 = none)
  job: Job | null;         // the branch or vine it grows on
  born: number;            // when it was laid out (old sites are forgotten once their paint has faded)
  painted: number;         // time it was last painted (−1e9 = never)
  angle: number;           // growth direction (racemes, stems)
  grown: number;           // racemes / stems: how far grown 0..1
  len: number;             // full length (frame units)
  scale: number;
  lastFloret: number;
  pend?: number;
  budAcc?: number;
  charge?: number;
  pale?: boolean;           // a re-bloom: lighter pigment         // blossoms: builds while the band plays; a bloom opens when it fills
}

const BANDS = 8;

class Watercolor implements ArtworkInstance {
  private a!: MRT; private b!: MRT;
  private paper!: Target;
  private pPaper: Program; private pSim: Program; private pShow: Program;
  private w = 0; private h = 0; private px = 1;
  private pal = palettes[0];
  private rng = new Rng();
  private seed = Math.random() * 40;
  private ba = new Float32Array(MAXB * 4); private bb = new Float32Array(MAXB * 4); private bc = new Float32Array(MAXB * 4);
  private pending: { x0: number; y0: number; x1: number; y1: number; r: number; water: number; pig: number[]; dry: number; along: number }[] = [];
  private t = 0;
  private dirty = true;
  private jobs: Job[] = [];
  private sites: Site[] = [];
  private form = -1;
  private lv = new Float32Array(BANDS);
  private slow = new Float32Array(BANDS);
  private cool = new Float32Array(BANDS);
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
  private pigment(role: number, conc: number) { return this.density(this.pal.colors[role] ?? this.pal.colors[1], conc); }
  /** A warm dark for wood and stems: the leaf and heart pigments glazed together. */
  private wood(conc: number) {
    const l = this.pigment(2, 1), hh = this.pigment(4, 1), s = this.pigment(3, 1);
    return l.map((v, i) => (0.55 * v + 0.6 * hh[i] + 0.35 * s[i]) * conc);
  }
  private job(pts: number[][], pig: number[], water: number, rate: number, delay = 0, dry = 0): Job {
    const j = { pts, i: 0, acc: 0, rate, delay, pig, water, dry, along: this.rng.next() * 10 };
    this.jobs.push(j);
    return j;
  }
  /** A tapered stroke along a smooth path: radius rises and falls with sin(πt)^p. */
  private tapered(x0: number, y0: number, ang: number, len: number, r: number, bend: number, n = 6, fat = 0.7) {
    const pts: number[][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = ang + bend * (t - 0.5);
      const d = len * t;
      pts.push([x0 + Math.cos(a) * d, y0 + Math.sin(a) * d, r * (0.25 + 0.75 * Math.pow(Math.sin(Math.PI * Math.min(0.98, 0.08 + t * 0.92)), fat)), 1 - 0.35 * t]);
    }
    return pts;
  }

  /**
   * The painting grows continuously: a new subject (form) starts on a fresh sheet with a sky wash and
   * two elements; after that, a new element (a branch, a vine, a cluster of stems) is added every
   * twelve to twenty seconds in the emptiest part of the sheet, while older paint slowly breathes
   * back into the paper. The sheet fills, breathes and renews, never cramped and never finished.
   */
  private clearAt = -1;
  private holdUntil = 0;
  private nextGrow = 0;
  private centres: { x: number; y: number; t: number }[] = [];
  private compose(f: Frame) {
    const r = this.rng, A = f.aspect;
    this.form = Math.round(f.params.form ?? 0);

    this.jobs = [];
    this.sites = [];
    this.centres = [];
    this.clearAt = this.t;
    this.holdUntil = this.t;
    const sky = this.pigment(3, 0.2);
    // a pale wet sky wash first, laid in a few broad horizontal sweeps (most of the sheet stays paper)
    const yTop = this.form === 2 ? 0.55 : 0.6;
    for (let k = 0; k < 2; k++) {
      const y = yTop + 0.16 * k + r.range(-0.03, 0.03);
      const x0 = A * r.range(-0.05, 0.25), span = A * r.range(0.45, 0.75);
      const pts: number[][] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        pts.push([x0 + span * t, y + 0.035 * Math.sin(t * 4 + k * 2 + this.seed), 0.05 + 0.05 * Math.sin(Math.PI * Math.min(1, t * 1.3)), Math.pow(1 - t, 1.5)]);
      }
      this.job(pts, sky.map((v) => v * (1 - 0.3 * k)), 1.6, 16, k * 0.8);
    }
    if (this.form === 2) {
      // the meadow's ground wash
      const g = this.pigment(2, 0.32);
      for (let k = 0; k < 2; k++) {
        const pts: number[][] = [];
        for (let i = 0; i <= 12; i++) pts.push([A * (-0.02 + 1.04 * i / 12), 0.06 + 0.06 * k + 0.02 * Math.sin(i * 0.8 + k * 2), 0.06, 1]);
        this.job(pts, g.map((v) => v * (1 - 0.3 * k)), 1.3, 12, 0.3 + k * 0.5);
      }
    }
    this.grow(f);
    this.nextGrow = this.t + 7;
  }

  /** The emptiest spot on the sheet: the candidate furthest from everything painted recently. */
  private freeSpot(A: number, y0: number, y1: number): [number, number] {
    const r = this.rng;
    let best: [number, number] = [A * 0.5, (y0 + y1) / 2], bestD = -1;
    for (let k = 0; k < 14; k++) {
      const x = A * r.range(0.1, 0.9), y = r.range(y0, y1);
      let d = 9;
      for (const c of this.centres) if (this.t - c.t < 70) d = Math.min(d, Math.hypot(x - c.x, (y - c.y) * 1.3));
      if (d > bestD) { bestD = d; best = [x, y]; }
    }
    return best;
  }

  /** Add one element of the current subject in the emptiest part of the sheet. */
  private grow(f: Frame) {
    const r = this.rng, A = f.aspect;
    this.centres = this.centres.filter((c) => this.t - c.t < 90);
    // forget sites whose paint has long since faded
    this.sites = this.sites.filter((s) => this.t - s.born < 80);
    if (this.form === 0) {
      // a branch reaching in from an edge toward the free spot, with twigs; blossoms along it,
      // bass near where it enters, treble at the tips
      const [tx, ty] = this.freeSpot(A, 0.18, 0.82);
      const fromLeft = tx < A / 2 ? r.chance(0.75) : r.chance(0.25);
      const fromBottom = r.chance(0.3);
      let x = fromBottom ? tx + r.range(-0.25, 0.25) * A : fromLeft ? -0.02 : A + 0.02;
      let y = fromBottom ? -0.02 : Math.min(0.9, Math.max(0.08, ty + r.range(-0.25, 0.25)));
      const side = fromBottom ? (tx > x ? 1 : -1) : fromLeft ? 1 : -1;
      let ang = Math.atan2(ty - y, tx - x);
      const L = Math.min(A * 0.9, Math.hypot(tx - x, ty - y) * 1.35);
      const N = 100;
      const pts: number[][] = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        pts.push([x, y, 0.0095 * (1 - 0.75 * t) + 0.002, 1 - 0.25 * t]);
        ang += side * (noise1(i * 0.07 + this.seed + this.t, 5) - 0.5) * 0.11;
        x += Math.cos(ang) * L / N; y += Math.sin(ang) * L / N;
      }
      const st = this.job(pts, this.wood(1.7), 0.6, 50, 0.5, 0);
      st.structure = true;
      const sites: Site[] = [];
      for (const ti of [28, 48, 68, 88]) {
        const [bx, by] = pts[ti];
        const up = r.chance(0.6) ? 1 : -1;
        const base = Math.atan2(pts[ti + 1][1] - by, pts[ti + 1][0] - bx);
        const tang = base + up * r.range(0.6, 1.1);
        const tl = r.range(0.08, 0.17);
        const tw: number[][] = [];
        for (let i = 0; i <= 20; i++) { const t = i / 20; tw.push([bx + Math.cos(tang + 0.3 * t * up) * tl * t, by + Math.sin(tang + 0.3 * t * up) * tl * t, 0.005 * (1 - 0.7 * t) + 0.0015, 1]); }
        this.job(tw, this.wood(1.5), 0.55, 45, 0.5 + ti / 45 + 1.0, 0);
        for (let k = 0; k < 2; k++) {
          const lp = tw[7 + k * 6];
          this.siteLeaf(lp[0], lp[1], tang + (k ? 0.9 : -0.9), ti / 45 + 2 + k);
        }
        const tip = tw[20], mid = tw[12];
        sites.push(this.site(tip[0], tip[1], 0, 'blossom', ti, st));
        sites.push(this.site(mid[0] + r.range(-0.02, 0.02), mid[1] + r.range(0.01, 0.03), 0, 'blossom', ti, st));
      }
      const h0 = pts[14];
      sites.unshift(this.site(h0[0], h0[1] + 0.02, 0, 'blossom', 14, st));
      const end = pts[N - 4];
      sites.push(this.site(end[0], end[1], 0, 'blossom', N - 4, st));
      sites.forEach((s, i) => { s.band = Math.min(BANDS - 1, Math.floor(i * BANDS / sites.length)); });
      this.sites.push(...sites);
      this.centres.push({ x: tx, y: ty, t: this.t });
    } else if (this.form === 1) {
      // a vine across the upper sheet, racemes hanging from it, one band each
      const [tx] = this.freeSpot(A, 0.6, 0.9);
      const dir = r.sign();
      const len = A * r.range(0.35, 0.6);
      const x0 = Math.min(A + 0.02, Math.max(-0.02, tx - dir * len * 0.5));
      const yv = r.range(0.8, 0.96);
      const pts: number[][] = [];
      const N = 50;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        pts.push([x0 + dir * t * len, yv - 0.06 * Math.sin(t * 3.4 + this.seed + this.t) - 0.04 * t, 0.0062 * (1 - 0.6 * t) + 0.0015, 1]);
      }
      const st = this.job(pts, this.wood(1.6), 0.55, 40, 0.5, 0.2);
      st.structure = true;
      const n = r.int(5, 7);
      const b0 = r.int(0, BANDS - n);
      for (let k = 0; k < n; k++) {
        const pi = 5 + Math.round(k * (N - 10) / (n - 1));
        const [x, y] = pts[pi];
        const s = this.site(x + r.range(-0.01, 0.01), y - 0.01, Math.min(BANDS - 1, b0 + k), 'raceme', pi, st);
        s.angle = -Math.PI / 2 + r.range(-0.12, 0.12);
        s.len = r.range(0.22, 0.42);
        this.sites.push(s);
        if (k % 2 === 0) this.siteLeaf(x, y - 0.005, -Math.PI / 2 + dir * r.range(0.5, 1.0), 1.5 + k * 0.4);
      }
      this.centres.push({ x: x0 + dir * len * 0.5, y: 0.75, t: this.t });
    } else {
      // a cluster of stems growing from the ground, each flowering at its top, plus grasses
      const [tx] = this.freeSpot(A, 0.3, 0.6);
      const n = r.int(3, 5);
      for (let k = 0; k < n; k++) {
        const x = tx + r.range(-0.12, 0.12) * A * 0.5;
        const s = this.site(x, r.range(0.05, 0.12), Math.min(BANDS - 1, Math.floor(r.next() * BANDS)), 'stem', -1, null);
        s.angle = Math.PI / 2 + r.range(-0.22, 0.22);
        s.len = r.range(0.28, 0.6);
        this.sites.push(s);
      }
      for (let k = 0; k < 6; k++) {
        const x = tx + r.range(-0.2, 0.2) * A * 0.5;
        this.job(this.tapered(x, 0.04, Math.PI / 2 + r.range(-0.35, 0.35), r.range(0.08, 0.2), 0.004, r.range(-0.4, 0.4), 6, 0.5), this.pigment(2, r.range(0.5, 0.9)), 0.5, 10, r.range(0, 4), 0.3);
      }
      this.centres.push({ x: tx, y: 0.4, t: this.t });
    }
  }
  private site(x: number, y: number, band: number, kind: Site['kind'], gate: number, job: Job | null): Site {
    return { x, y, band, kind, gate, job, born: this.t, painted: -1e9, angle: 0, grown: 0, len: 0, scale: this.rng.range(0.85, 1.15), lastFloret: 0 };
  }
  private siteLeaf(x: number, y: number, ang: number, delay: number) {
    const r = this.rng;
    const len = r.range(0.045, 0.075);
    this.job(this.tapered(x, y, ang, len, 0.013, r.range(-0.5, 0.5), 7, 0.6), this.pigment(2, r.range(0.55, 0.85)), 1.0, 22, delay);
    // a second, darker glaze down one half of the leaf: wet-in-wet modelling
    this.job(this.tapered(x, y, ang + 0.08, len * 0.85, 0.006, 0.2, 6, 0.8), this.pigment(2, 0.7).map((v, i) => v + this.pigment(3, 0.25)[i]), 1.1, 22, delay + 0.5);
  }

  /** Paint a blossom at a site, sized by how strongly its band arrived. */
  /** A small bud near a site: a dab of the blossom pigment, wet, so it softens into its neighbours. */
  private bud(s: Site, lv: number) {
    const r = this.rng;
    const a = r.range(0, Math.PI * 2), d = r.range(0.01, 0.05) * this.sizeK;
    const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
    const rad = (0.004 + 0.007 * lv) * this.sizeK;
    this.job([[x, y, rad, 1], [x + 0.001, y + 0.001, rad, 1]], this.pigment(r.chance(0.7) ? 1 : 4, r.range(0.5, 0.9)), 1.1, 40, 0);
  }
  private blossom(s: Site, strength: number) {
    const r = this.rng;
    const petals = this.form === 0 && this.pal.id === 'plum' ? 5 : r.pick([5, 5, 6]);
    const R = (0.028 + 0.03 * strength) * s.scale * (this.sizeK);
    const a0 = r.range(0, Math.PI * 2);
    for (let k = 0; k < petals; k++) {
      const a = a0 + (k / petals) * Math.PI * 2 + r.range(-0.15, 0.15);
      const len = R * r.range(0.85, 1.1);
      const pts: number[][] = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        // a petal: narrow at the heart, broad and rounded toward its edge, paler at the rim
        pts.push([s.x + Math.cos(a) * len * (0.15 + 0.7 * t), s.y + Math.sin(a) * len * (0.15 + 0.7 * t), len * (0.18 + 0.3 * Math.sin(Math.PI * (0.15 + 0.7 * t))), 1 - 0.45 * t]);
      }
      this.job(pts, this.pigment(1, r.range(0.6, 0.95) * (s.pale ? 0.6 : 1)), 1.25, 40, k * 0.07);
    }
    // the heart: a second colour dropped into the wet petals, then a few dry stamens
    this.job([[s.x, s.y, R * 0.22, 1], [s.x + 0.001, s.y + 0.001, R * 0.22, 1]], this.pigment(4, 0.9), 1.4, 40, 0.55);
    const st = r.int(5, 9);
    for (let k = 0; k < st; k++) {
      const a = r.range(0, Math.PI * 2), d = R * r.range(0.25, 0.5);
      const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      this.job([[x, y, 0.0022, 1], [x + 0.0005, y, 0.0022, 1]], this.wood(1.2), 0.15, 40, 1.3 + k * 0.05, 0.5);
    }
  }
  private sizeK = 1;

  private florets(s: Site, f: Frame, amt: number) {
    // a raceme grows downward one pair of florets at a time while its band plays
    const r = this.rng;
    const step = 0.022;
    const before = s.grown;
    s.grown = Math.min(1, s.grown + amt);
    const n0 = Math.floor(before * s.len / step), n1 = Math.floor(s.grown * s.len / step);
    for (let n = n0; n < n1; n++) {
      const t = (n * step) / s.len;
      const sway = 0.02 * Math.sin(t * 3 + s.band);
      const x = s.x + Math.cos(s.angle) * n * step + sway, y = s.y + Math.sin(s.angle) * n * step;
      const rad = (0.016 * (1 - 0.65 * t) + 0.004) * this.sizeK;
      for (const side of [-1, 1]) {
        const ox = x + side * rad * r.range(0.5, 0.9), oy = y + r.range(-0.004, 0.004);
        // paler toward the tip of the raceme, as wisteria opens from the top down
        this.job([[ox, oy, rad, 1], [ox + side * rad * 0.4, oy - rad * 0.3, rad * 0.8, 0.8]], this.pigment(1, (0.85 - 0.45 * t) * r.range(0.8, 1.1)), 1.15, 30, r.range(0, 0.15));
      }
      if (n % 3 === 0) this.job([[x, y, rad * 0.35, 1], [x, y - 0.001, rad * 0.3, 1]], this.pigment(4, 0.5), 1.2, 30, 0.4);
    }
    void f;
  }
  private stem(s: Site, amt: number) {
    // grow invisibly, and lay the stem down in longer pieces so it dries as one stroke
    s.pend = (s.pend ?? 0) + amt;
    if (s.pend < 0.08 && s.grown + s.pend < 1) return;
    const before = s.grown;
    s.grown = Math.min(1, s.grown + s.pend);
    s.pend = 0;
    if (s.grown <= before) return;
    const seg = (t: number) => [s.x + Math.cos(s.angle) * s.len * t + 0.02 * Math.sin(t * 2.5 + s.band) * t, s.y + Math.sin(s.angle) * s.len * t];
    const p0 = seg(before), p1 = seg(s.grown);
    this.job([[p0[0], p0[1], 0.0028, 1], [p1[0], p1[1], 0.0026, 1]], this.pigment(2, 0.85), 0.6, 60, 0, 0.15);
    // a leaf now and then on the way up
    if (Math.floor(before * 3) !== Math.floor(s.grown * 3) && s.grown < 0.8) this.siteLeaf(p1[0], p1[1], s.angle + this.rng.sign() * this.rng.range(0.5, 0.9), 0);
    if (s.grown >= 1 && before < 1) { s.x = p1[0]; s.y = p1[1]; this.blossom(s, 0.6); s.painted = this.t; }
  }

  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    this.t += f.dt;
    const lively = 0.4 + f.shared.lively * 1.2;
    this.sizeK = f.params.size ?? 1;
    if (this.dirty) { this.pPaper.use().f('uPx', this.px).f('uSeed', Math.random() * 10); blit(gl, this.paper); this.dirty = false; }
    // a new composition when the form changes, or once the old one has bloomed and is fading
    const form = Math.round(f.params.form ?? 0);
    // a new subject starts a fresh sheet; otherwise the painting keeps growing, an element at a time
    if (form !== this.form) this.compose(f);
    else if (this.t > this.nextGrow && (f.rest ?? 0) < 0.5) {
      this.grow(f);
      this.nextGrow = this.t + 11 + 8 * this.rng.next() - 4 * Math.min(1, a.energySlow);
    }

    // the music: eight bands, each with a fast level and a slow mean; a band "arrives" when it rises above its mean
    for (let k = 0; k < BANDS; k++) {
      const k0 = Math.floor((k / BANDS) * 64), k1 = Math.floor(((k + 1) / BANDS) * 64);
      let v = 0;
      for (let i = k0; i < k1; i++) v += a.spectrum[i];
      v /= (k1 - k0);
      this.lv[k] = env(this.lv[k], v, f.realDt, 0.05, 0.3);
      this.slow[k] = env(this.slow[k], v, f.realDt, 2.5, 4);
      this.cool[k] = Math.max(0, this.cool[k] - f.dt);
    }
    const gateOk = (s: Site) => s.gate < 0 || !s.job || s.job.i >= s.gate;
    const silent = a.silence > 0.6 || this.t < this.holdUntil;
    for (const s of this.sites) {
      if (!gateOk(s) || silent) continue;
      const lv = this.lv[s.band], rise = lv - this.slow[s.band] * 1.05;
      if (s.kind === 'blossom') {
        // while its band plays, the site gathers small wet buds: you can watch the music feed each spot
        s.budAcc = (s.budAcc ?? 0) + f.dt * Math.max(0, lv - 0.12) * lively * 3.2;
        if (s.budAcc > 1) { s.budAcc = 0; this.bud(s, lv); }
        // and a full blossom opens there when the band swells, or once it has played for a while:
        // steady music keeps the branch flowering (sites bloom again and cluster)
        s.charge = (s.charge ?? 0) + f.dt * Math.max(0, lv - 0.08) * lively * (rise > 0.03 ? 2.5 : 1);
        const fresh = s.painted < -1e8 || this.t - s.painted > 8;
        const ready = rise > 0.03 && lv > 0.16 || (a.onset && a.onsetStrength > 0.25 && lv > 0.14) || s.charge > 2.4;
        if (fresh && this.cool[s.band] <= 0 && ready) {
          s.charge = 0;
          const first = s.painted < -1e8;
          // re-blooms open around the site (never on top of it), smaller and paler, so clusters grow instead of muddying
          const ang = this.rng.range(0, Math.PI * 2), dist = this.rng.range(0.05, 0.09) * this.sizeK;
          const c = first ? s : { ...s, x: s.x + Math.cos(ang) * dist, y: s.y + Math.sin(ang) * dist * 0.8, scale: s.scale * this.rng.range(0.55, 0.8), pale: true };
          this.blossom(c, Math.min(1, lv * lively));
          s.painted = this.t;
          this.cool[s.band] = 1.6;
        }
      } else if (s.kind === 'raceme') {
        if (s.grown < 1 && lv > 0.1) this.florets(s, f, f.dt * Math.max(lv, 0.2) * lively * 0.12 * (0.6 + 0.8 * (f.params.water ?? 1)));
        // a finished raceme sheds and a new one starts beside it
        if (s.grown >= 1 && this.t - s.lastFloret > 22) { s.grown = 0; s.lastFloret = this.t; s.x += this.rng.range(-0.025, 0.025); s.len *= this.rng.range(0.85, 1.1); }
        if (s.grown >= 1 && s.lastFloret === 0) s.lastFloret = this.t;
      } else if (s.kind === 'stem') {
        if (s.grown < 1 && lv > 0.1) this.stem(s, f.dt * Math.max(lv, 0.2) * lively * 0.1);
        if (s.grown >= 1 && this.t - s.painted > 22) { s.grown = 0; s.x += this.rng.range(-0.03, 0.03); s.y = this.rng.range(0.05, 0.12); }
      }
    }
    // a big moment: every band that is playing blooms at once
    if (a.bigMoment) for (const s of this.sites) if (s.kind === 'blossom' && gateOk(s) && this.t - s.painted > 20 && this.lv[s.band] > 0.15) { this.blossom(s, 0.8); s.painted = this.t; }

    // advance the brushes: the structure is drawn at a pace the music sets
    const pace = (0.4 + 1.4 * a.energySlow * lively) * f.motion;
    for (const j of this.jobs) {
      if (this.t < this.holdUntil) break;
      if (j.delay > 0) { j.delay -= f.dt; continue; }
      j.acc += f.dt * j.rate * (j.structure ? pace : 1);
      while (j.acc >= 1 && j.i < j.pts.length - 1) {
        j.acc -= 1;
        const p = j.pts[j.i], q = j.pts[j.i + 1];
        const conc = q[3];
        this.pending.push({ x0: p[0], y0: p[1], x1: q[0], y1: q[1], r: q[2], water: j.water * (f.params.water ?? 1), pig: j.pig.map((v) => v * conc), dry: j.dry, along: j.along + j.i });
        j.i++;
      }
    }
    this.jobs = this.jobs.filter((j) => j.i < j.pts.length - 1);

    const steps = this.ctx.preview ? 3 : 5;
    const stepDt = f.dt / steps;
    const water = f.params.water ?? 1;
    // just after a new composition the old paint fades quickly, then settles to a slow breath
    const half = this.t < this.holdUntil ? 2.5 : a.silence > 0.5 ? 24 : 32;
    if (this.clearAt >= 0) {
      this.clearAt = -1;
      for (const m of [this.a, this.b]) { m.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    }
    // paused, the sheet stays exactly as it is
    const fade = 1 - Math.pow(0.5, (f.dt * (1 - (f.rest ?? 0))) / half);
    for (let s = 0; s < steps; s++) {
      const n = s === 0 ? Math.min(MAXB, this.pending.length) : 0;
      for (let i = 0; i < n; i++) {
        const b = this.pending[i];
        this.ba.set([b.x0, b.y0, b.x1, b.y1], i * 4);
        this.bb.set([b.pig[0], b.pig[1], b.pig[2], b.r], i * 4);
        this.bc.set([b.water, this.seed, b.dry, b.along], i * 4);
      }
      if (s === 0) this.pending.splice(0, n);
      if (this.pending.length > MAXB * 12) this.pending.splice(0, this.pending.length - MAXB * 12);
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
  blurb: 'A botanical study painted wet-in-wet as you listen: each flower belongs to a band and blooms when its band swells.',
  palettes,
  roles: ['Paper', 'Blossom', 'Leaf', 'Sky & shadow', 'Heart'],
  tint: 1,
  controls: [
    { id: 'form', label: 'Subject', hint: 'What the music paints', min: 0, max: 2, step: 1, default: 0, format: (v) => ['Branch', 'Wisteria', 'Meadow'][Math.round(v)] ?? '' },
    { id: 'water', label: 'Water', hint: 'How wet the paper is and how far color runs', min: 0.4, max: 1.6, step: 0.01, default: 1 },
    { id: 'granulation', label: 'Granulation', hint: 'How much pigment settles into the paper grain', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'size', label: 'Flower size', hint: 'How large the blossoms open', min: 0.6, max: 1.6, step: 0.01, default: 1 },
  ],
  finish: { grain: 0.03, bloom: 0, vignette: 0.12, lift: [0.004, 0.0035, 0.003], gain: [1, 0.995, 0.985], gamma: 1, saturation: 0.97 },
  ambientFps: 30,
  create: (ctx) => new Watercolor(ctx),
  variants: [
    { name: 'Camellia', params: { form: 0, water: 1.1, granulation: 0.5, size: 1 }, palette: 'garden' },
    { name: 'Wisteria', params: { form: 1, water: 1.2, granulation: 0.4, size: 1 }, palette: 'dusk' },
    { name: 'Poppy meadow', params: { form: 2, water: 1.0, granulation: 0.6, size: 1.15 }, palette: 'ochre' },
    { name: 'Plum blossom', params: { form: 0, water: 0.75, granulation: 0.8, size: 0.8 }, palette: 'plum' },
    { name: 'Iris', params: { form: 2, water: 1.3, granulation: 0.45, size: 1.25 }, palette: 'sea' },
  ],
};
