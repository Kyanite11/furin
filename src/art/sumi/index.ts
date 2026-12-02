// Sumi — sumi-e ink on washi. Ink lands as brush strokes, then bleeds along
// the paper fibres (nijimi), is absorbed, and slowly fades back into the
// paper so the page keeps its ma.

import { PRELUDE, blit, PingPong, Target, type Program } from '../../gl/core';
import { LiveStroke, type Segment, type StrokeSpec } from '../lib/brush';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from '../types';
import { Rng, clamp } from '../../lib/rng';
import * as M from './motifs';

const MAX_SEGS = 24;

// --- paper: baked once per size/palette at output resolution -----------------
// R: cloudiness, G: fibres, B: tooth, A: permeability
const PAPER = PRELUDE + `
uniform vec2 uRes;
uniform float uPx;   // device px per css px
uniform float uSeed;
float ridge(vec2 p) { return 1.0 - abs(2.0 * vnoise(p) - 1.0); }
void main() {
  vec2 q = gl_FragCoord.xy / uPx + uSeed * 37.0; // css px
  float cloud = fbm(q * 0.0045, 5) * 0.65 + fbm(q * 0.018, 3) * 0.35;
  // long kozo fibres: thin ridges stretched along random directions, domain-warped
  float fib = 0.0;
  for (int i = 0; i < 4 + uZero_; i++) {
    float a = float(i) * 2.399 + uSeed;
    mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
    vec2 w = q + 40.0 * vec2(fbm(q * 0.004 + float(i) * 7.1, 2), fbm(q * 0.004 - float(i) * 3.3, 2));
    vec2 p = r * w;
    float l = ridge(vec2(p.x * 0.012, p.y * 0.30));
    l = pow(l, 18.0) * smoothstep(0.35, 0.75, vnoise(p * vec2(0.004, 0.05) + float(i)));
    fib = max(fib, l);
  }
  // short fine fibres
  vec2 r2 = mat2(0.8, -0.6, 0.6, 0.8) * q;
  fib = max(fib, 0.55 * pow(ridge(vec2(r2.x * 0.05, r2.y * 0.7)), 26.0) * step(0.6, vnoise(r2 * 0.03)));
  float tooth = vnoise(q * 0.55) * 0.6 + vnoise(q * 1.3) * 0.4;
  // mesoscale fibre bundles (10–40 px) make the wet front finger and feather
  vec2 r3 = mat2(0.6, -0.8, 0.8, 0.6) * (q + 25.0 * vec2(fbm(q * 0.01, 2), fbm(q * 0.01 + 9.0, 2)));
  float meso = pow(ridge(vec2(r3.x * 0.02, r3.y * 0.09)), 4.0) * 0.6 + pow(ridge(vec2(r3.y * 0.015, r3.x * 0.07) + 3.0), 4.0) * 0.4;
  float perm = clamp(0.3 + 0.55 * meso + 0.5 * fib + 0.5 * (cloud - 0.5), 0.12, 1.25);
  fragColor = vec4(cloud, fib, tooth, perm / 1.25);
}`;

// --- simulation step -----------------------------------------------------------
// state: r water, g wet ink, b fixed ink, a fixed accent
const SIM = PRELUDE + `
uniform sampler2D uState;
uniform sampler2D uPaper;
uniform vec2 uSimRes;
uniform float uAspect;
uniform float uDiff;     // water spread rate
uniform float uCarry;    // how much ink travels with water
uniform float uAbsorb;   // wet → fixed, per step
uniform float uEvapRel;  // relative water loss per step
uniform float uEvapAbs;  // absolute water loss per step
uniform float uEdge;     // edge darkening, per step
uniform float uDryDep;   // deposit rate once the paper is dry, per step
uniform float uFade;     // fixed ink fade per step
uniform float uTime;
uniform int uSegs;
uniform vec4 uA[${MAX_SEGS}];  // x0 y0 x1 y1
uniform vec4 uB[${MAX_SEGS}];  // r0 r1 ink water
uniform vec4 uC[${MAX_SEGS}];  // dry seed a0 a1
uniform vec4 uD[${MAX_SEGS}];  // accent shape - -

float perm(vec2 uv) { return texture(uPaper, uv).a * 1.25; }

void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  ivec2 mx = ivec2(uSimRes) - 1;
  vec4 c = texelFetch(uState, ip, 0);
  vec2 uv = (vec2(ip) + 0.5) / uSimRes;
  float pc = perm(uv);
  float wc = c.r, ic = c.g;
  float concC = ic / max(wc, 0.02);
  float dW = 0.0, dI = 0.0;
  float lapA = 0.0;
  // 8-neighbour exchange, symmetric so water and ink are conserved
  for (int k = 0; k < 8 + uZero_; k++) {
    int kx = k < 3 ? k - 1 : (k == 3 ? -1 : (k == 4 ? 1 : k - 6));
    int ky = k < 3 ? -1 : (k < 5 ? 0 : 1);
    ivec2 o = ivec2(kx, ky);
    ivec2 jp = clamp(ip + o, ivec2(0), mx);
    vec4 n = texelFetch(uState, jp, 0);
    float wgt = (kx != 0 && ky != 0) ? 0.5 : 1.0;
    float pj = perm((vec2(jp) + 0.5) / uSimRes);
    // porous-medium flow: mobility grows with wetness, so fronts stay sharp
    float wa = 0.5 * (n.r + wc);
    float mob = pow(clamp(wa / 0.35, 0.0, 1.6), 1.8);
    float k2 = min(0.155, uDiff * wgt * 0.5 * (pc + pj) * mob);
    float flow = k2 * (n.r - wc);
    dW += flow;
    float concN = n.g / max(n.r, 0.02);
    dI += flow * (flow > 0.0 ? concN : concC) * uCarry;
    lapA += wgt * (n.a - c.a);
  }
  float w = max(0.0, wc + dW);
  float ink = max(0.0, ic + dI);
  float fixedInk = c.b;
  float acc = c.a + lapA * 0.012 * smoothstep(0.05, 0.4, wc);

  // edge darkening: pigment settles where the wet front is
  float gx = texelFetch(uState, clamp(ip + ivec2(1, 0), ivec2(0), mx), 0).r - texelFetch(uState, clamp(ip - ivec2(1, 0), ivec2(0), mx), 0).r;
  float gy = texelFetch(uState, clamp(ip + ivec2(0, 1), ivec2(0), mx), 0).r - texelFetch(uState, clamp(ip - ivec2(0, 1), ivec2(0), mx), 0).r;
  float front = clamp(length(vec2(gx, gy)) / (w + 0.05), 0.0, 1.0);

  float dryness = 1.0 - smoothstep(0.01, 0.08, w);
  float dep = ink * clamp(uAbsorb * (0.5 + 0.7 * pc) + uEdge * front + dryness * uDryDep, 0.0, 1.0);
  ink -= dep;
  fixedInk += dep;
  w = max(0.0, w * (1.0 - uEvapRel) - uEvapAbs * (0.4 + 0.6 * pc));

  // stamp this frame's brush segments (max-blend so overlapping joints don't bead)
  vec2 q = vec2(uv.x * uAspect, uv.y);
  float aa = 1.6 / uSimRes.y;
  float sInk = 0.0, sWat = 0.0, sAcc = 0.0;
  for (int i = 0; i < uSegs + uZero_; i++) {
    vec4 A = uA[i], B = uB[i], C = uC[i], D = uD[i];
    vec2 a = A.xy, b = A.zw, ba = b - a;
    float L2 = max(dot(ba, ba), 1e-10);
    float t = clamp(dot(q - a, ba) / L2, 0.0, 1.0);
    float r = mix(B.x, B.y, t);
    vec2 d = q - a - ba * t;
    float m;
    if (D.y > 1.5) {
      // ridge wash: a column below the ridge line, fading with depth (distant mountains)
      float x0 = min(a.x, b.x), x1 = max(a.x, b.x);
      float u = clamp((q.x - a.x) / (b.x - a.x + 1e-6), 0.0, 1.0);
      float ridgeY = mix(a.y, b.y, u);
      float rr = mix(B.x, B.y, u);
      float ragged = (vnoise(q * uSimRes.y * 0.05 + C.y) - 0.5) * 0.18 * rr + (vnoise(vec2(q.x * 22.0, C.y)) - 0.5) * 0.008;
      float h = q.y - ridgeY + ragged;
      float inCol = step(x0 - aa * 0.5, q.x) * step(q.x, x1 + aa * 0.5);
      m = inCol * smoothstep(aa * 1.5, -aa * 1.5, h) * exp(min(h, 0.0) / max(rr, 1e-3)) * smoothstep(0.004, 0.05, rr);
      m *= 0.85 + 0.15 * vnoise(vec2(q.x * 12.0, q.y * 160.0) + C.y); // side-brush streaks, horizontal
    } else if (D.y > 0.5) {
      // seal: a square with carved channels
      vec2 lq = (q - a) / r;
      vec2 e = abs(lq) - vec2(1.0);
      float box = max(e.x, e.y);
      m = smoothstep(aa / r, -aa / r, box);
      float carve = step(0.86, vnoise(lq * 3.2 + C.y)) + step(0.9, vnoise(lq.yx * 5.0 - C.y));
      m *= 1.0 - 0.85 * clamp(carve, 0.0, 1.0) * step(box, -0.18);
      m *= 0.75 + 0.25 * vnoise(lq * 9.0);
    } else {
      float wob = 1.0 + 0.10 * (vnoise(q * uSimRes.y * 0.08 + C.y) - 0.5) + 0.08 * (vnoise(vec2(mix(C.z, C.w, t) * 60.0, C.y)) - 0.5);
      float dist = length(d) - r * wob;
      m = smoothstep(aa, -aa, dist);
      if (m <= 0.0) continue;
      // bristles: streaks along the stroke, breaking up as the brush dries
      vec2 dir = ba / sqrt(L2);
      float across = dot(d, vec2(-dir.y, dir.x)) / max(r, 1e-4);
      float along = mix(C.z, C.w, t);
      float br = vnoise(vec2(across * 7.0 + C.y, C.y)) * 0.65 + vnoise(vec2(across * 19.0 - C.y, along * 3.0)) * 0.35;
      br = br * 0.8 + 0.2 * vnoise(vec2(across * 3.0, along / max(r, 1e-3) * 0.35 + C.y));
      float dry = C.x;
      float streak = smoothstep(dry - 0.06, dry + 0.06, br + 0.3 * (1.0 - dry));
      // edges of a dry brush break first
      streak *= 1.0 - dry * smoothstep(0.5, 1.0, abs(across));
      // even a wet brush leaves faint bristle lines
      m *= mix(0.82 + 0.18 * smoothstep(0.3, 0.7, br), streak, smoothstep(0.08, 0.35, dry));
    }
    if (D.x > 0.5) sAcc = max(sAcc, m * B.z);
    else sInk = max(sInk, m * B.z);
    sWat = max(sWat, m * B.w);
  }
  ink = max(ink, sInk * 1.0);
  w = max(w, sWat);
  acc = max(acc, sAcc);

  // the page slowly forgets, unevenly (wabi-sabi)
  float patchy = 0.55 + 0.9 * vnoise(uv * vec2(uAspect, 1.0) * 3.0 + uTime * 0.004);
  fixedInk *= 1.0 - uFade * patchy;
  acc *= 1.0 - uFade * patchy * 0.9;
  fragColor = vec4(min(w, 1.6), ink, min(fixedInk, 2.0), clamp(acc, 0.0, 1.2));
}`;

const COPY = PRELUDE + `
uniform sampler2D uSrc;
void main() { fragColor = texture(uSrc, vUv); }`;

// --- display -------------------------------------------------------------------
const SHOW = PRELUDE + `
uniform sampler2D uState;
uniform sampler2D uPaper;
uniform vec3 uPaperCol;
uniform vec3 uInk;
uniform vec3 uAccent;
uniform vec3 uThin;      // tint of diluted ink
uniform vec2 uSimTexel;
uniform float uDark;     // 1 for dark paper
void main() {
  vec4 s = texture(uState, vUv);
  // a touch of 5-tap sharpening keeps brush cores crisp after upscaling
  vec4 n = texture(uState, vUv + vec2(uSimTexel.x, 0.0)) + texture(uState, vUv - vec2(uSimTexel.x, 0.0))
         + texture(uState, vUv + vec2(0.0, uSimTexel.y)) + texture(uState, vUv - vec2(0.0, uSimTexel.y));
  s = max(s + (s - n * 0.25) * 0.6, 0.0);
  vec4 p = texture(uPaper, vUv);
  float cloud = p.r, fib = p.g, tooth = p.b;
  vec3 paper = uPaperCol * (0.955 + 0.09 * cloud);
  paper = mix(paper, paper * (uDark > 0.5 ? 1.35 : 1.045), fib * 0.8);
  paper *= 0.985 + 0.03 * tooth;
  // wet paper is a little darker and cooler
  float wet = smoothstep(0.03, 0.5, s.r);
  paper *= mix(vec3(1.0), uDark > 0.5 ? vec3(1.08) : vec3(0.95, 0.955, 0.965), wet);
  float d = (s.b + s.g * 1.15) * 1.45;
  // ink sits in the paper's tooth and is lighter on raised fibres
  d *= 0.86 + 0.28 * tooth;
  // in thin ink the paper structure shows through: fibrous, feathered greys
  float light = 1.0 - smoothstep(0.15, 0.9, d);
  d *= 1.0 + light * (0.55 * (cloud - 0.5) + 0.35 * (tooth - 0.5)) - 0.35 * fib * smoothstep(0.0, 0.5, d);
  d = min(d, 1.65);
  vec3 col;
  if (uDark > 0.5) {
    // light pigment on dark paper behaves like opacity, not absorption
    col = mix(paper, uInk * (0.9 + 0.1 * cloud) * (0.93 + 0.07 * tooth), (1.0 - exp(-1.25 * d)) / (1.0 - exp(-1.25 * 1.65)));
  } else {
    vec3 ratio = clamp(uInk / max(uPaperCol, vec3(1e-3)), vec3(1e-3), vec3(1.0));
    col = paper * pow(ratio, vec3(d));
  }
  // diluted ink has a hue of its own
  float thin = smoothstep(0.02, 0.25, d) * (1.0 - smoothstep(0.35, 1.1, d));
  col *= mix(vec3(1.0), uThin, thin);
  // accent pigment (seal red / blossoms), granulating a little in the tooth
  float a = s.a * (0.8 + 0.4 * tooth);
  if (uDark > 0.5) col = mix(col, uAccent, 1.0 - exp(-2.0 * clamp(a, 0.0, 1.1)));
  else {
    vec3 aratio = clamp(uAccent / max(uPaperCol, vec3(1e-3)), vec3(1e-3), vec3(1.0));
    col *= pow(aratio, vec3(clamp(a, 0.0, 1.1)));
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // colours: paper, ink, accent, thin-ink tint
  { id: 'washi', name: 'Washi', colors: ['#ece4d4', '#1b1a1c', '#a8432f', '#8a7a68'] },
  { id: 'shu', name: 'Shu', colors: ['#efe6d5', '#24201d', '#b5462a', '#9a7c5c'] },
  { id: 'indigo', name: 'Indigo', colors: ['#e6e3da', '#1b2944', '#6b7f99', '#5c6f8f'] },
  { id: 'moss', name: 'Moss', colors: ['#e3e0cf', '#283126', '#8a6a3a', '#6d7a5e'] },
  { id: 'night', name: 'Night', colors: ['#1e1c19', '#e8dfcc', '#d0a868', '#a89a82'], dark: true },
];

interface Placed { box: [number, number, number, number]; w: number }

class Sumi implements ArtworkInstance {
  private paper!: Target;
  private state!: PingPong;
  private pPaper: Program;
  private pSim: Program;
  private pShow: Program;
  private pCopy: Program;
  private pxPerCss = 1;
  private w = 0;
  private h = 0;
  private simW = 0;
  private simH = 0;
  private rng: Rng;
  private live: LiveStroke[] = [];
  private queue: StrokeSpec[] = [];
  private motif: M.Motif | null = null;
  private placed: Placed[] = [];
  private segs: Segment[] = [];
  private ua = new Float32Array(MAX_SEGS * 4);
  private ub = new Float32Array(MAX_SEGS * 4);
  private uc = new Float32Array(MAX_SEGS * 4);
  private ud = new Float32Array(MAX_SEGS * 4);
  private paperDirty = true;
  private waitForOnset = 0;
  private lastEnso = -60;
  private motifCount = 0;
  private sealPending = false;
  private lastPos = { x: 0.5, y: 0.5 };
  private time = 0;
  private palette: Palette = palettes[0];
  private seedF: number;

  constructor(private ctx: ArtContext) {
    this.rng = new Rng((ctx.seed * 1e6) >>> 0);
    this.seedF = (ctx.seed * 100) % 50;
    this.pPaper = ctx.program('sumi.paper', PAPER);
    this.pSim = ctx.program('sumi.sim', SIM);
    this.pShow = ctx.program('sumi.show', SHOW);
    this.pCopy = ctx.program('sumi.copy', COPY);
    if (import.meta.env.DEV && !ctx.preview) (window as any).__sumi = this;
  }

  /** dev: force the next motif */
  forced: string | null = null;

  resize(w: number, h: number, pxPerCss: number) {
    const gl = this.ctx.gl;
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.pxPerCss = pxPerCss;
    this.paper?.dispose();
    this.paper = new Target(gl, w, h, false, true);
    // simulation resolution from tier: crisp enough for brush cores, cheap enough for 6–8 steps
    // sim cells per CSS px, independent of the adaptive render scale
    const perCss = this.ctx.preview ? 0.9 : [0.45, 0.6, 0.75, 0.9][this.ctx.tier] ?? 0.6;
    const maxSide = this.ctx.preview ? 320 : 1600;
    // …but never above 0.8× the render target, so adaptive quality sheds sim cost too
    const k0 = Math.min(perCss / Math.max(pxPerCss, 1e-3), 0.8);
    let sw = Math.round(w * k0), sh = Math.round(h * k0);
    const k = Math.min(1, maxSide / Math.max(sw, sh));
    sw = Math.max(64, Math.round(sw * k)); sh = Math.max(64, Math.round(sh * k));
    if (!this.state || sw !== this.simW || sh !== this.simH) {
      const old = this.state;
      this.state = new PingPong(gl, sw, sh, this.ctx.caps.floatRT, true, true);
      this.state.clear();
      if (old) {
        // keep the painting through quality changes: resample the old sheet
        this.pCopy.use().tex('uSrc', old.read.tex);
        blit(gl, this.state.read);
        old.dispose();
      }
      this.simW = sw; this.simH = sh;
    }
    this.paperDirty = true;
  }

  setPalette(p: Palette) { this.palette = p; }

  private bakePaper() {
    const gl = this.ctx.gl;
    this.pPaper.use().f('uRes', this.w, this.h).f('uPx', this.pxPerCss).f('uSeed', this.seedF);
    blit(gl, this.paper);
    this.paperDirty = false;
  }

  // ---------------------------------------------------------------- composer
  private occupancy(b: [number, number, number, number]) {
    let o = 0;
    for (const p of this.placed) {
      const ix = Math.max(0, Math.min(b[2], p.box[2]) - Math.max(b[0], p.box[0]));
      const iy = Math.max(0, Math.min(b[3], p.box[3]) - Math.max(b[1], p.box[1]));
      o += ix * iy * p.w;
    }
    return o;
  }
  private coverage() { return this.placed.reduce((s, p) => s + p.w, 0); }

  private chooseMotif(f: Frame) {
    const a = f.audio, rng = this.rng, aspect = f.aspect;
    const scale = (f.params.brush ?? 1) * (this.ctx.preview ? 1.1 : 1);
    const inkMul = f.params.ink ?? 1;
    const e = a.energySlow;
    // pick a region: thirds-biased, least occupied, away from the last mark
    const cands: [number, number][] = [];
    for (const fx of [0.22, 0.36, 0.5, 0.64, 0.78]) for (const fy of [0.3, 0.45, 0.62]) cands.push([fx * aspect, fy]);
    let best = cands[0], bestS = -1e9;
    for (const c of cands) {
      const thirds = -Math.min(Math.abs(c[0] / aspect - 1 / 3), Math.abs(c[0] / aspect - 2 / 3)) * 2;
      const occ = this.occupancy([c[0] - 0.2, c[1] - 0.25, c[0] + 0.2, c[1] + 0.25]);
      const far = Math.hypot(c[0] - this.lastPos.x, c[1] - this.lastPos.y) * 0.4;
      const s = thirds - occ * 20 + far + rng.range(0, 0.35);
      if (s > bestS) { bestS = s; best = c; }
    }
    const inp: M.MotifInput = { rng, ax: best[0], ay: best[1], aspect, scale, ink: inkMul, energy: e };
    let motif: M.Motif;
    const subject = Math.round(f.params.subject ?? 0);
    const ensoGap = subject === 3 ? 14 : 35;
    const big = a.bigMoment && this.time - this.lastEnso > ensoGap;
    if (this.forced) {
      const k = this.forced; this.forced = null;
      motif = k === 'enso' ? M.enso(inp) : k === 'plum' ? M.plum(inp, best[0] < aspect / 2 ? -1 : 1) : (M as any)[k](inp);
    } else if (big || (this.motifCount > 2 && this.time - this.lastEnso > 120 && rng.chance(0.2)) || (subject === 3 && this.time - this.lastEnso > 18 && rng.chance(0.55))) {
      inp.ax = best[0]; inp.ay = clamp(best[1], 0.38, 0.62);
      motif = M.enso(inp);
      this.lastEnso = this.time;
    } else {
      const bright = a.centroid;
      const opts: [() => M.Motif, number][] = [
        [() => M.mountains(inp), (1 - e) * 1.2 * (1 - bright) + 0.15],
        [() => M.orchid(inp), 0.6 + (1 - Math.abs(e - 0.45)) * 0.5],
        [() => M.bamboo(inp), 0.4 + e * 0.9],
        [() => M.plum(inp, best[0] < aspect / 2 ? -1 : 1), 0.5 + bright * 0.6],
        [() => M.sweep(inp), e * e * 1.3],
        [() => M.dots(inp), 0.25],
      ];
      // the subject leans the brush toward some motifs (mountains, orchid, bamboo, plum, sweep, dots)
      const lean = [
        [1, 1, 1, 1, 1, 1],              // Mixed
        [0.25, 0.6, 4, 0.3, 0.5, 0.6],    // Bamboo grove
        [5, 0.2, 0.2, 0.25, 0.8, 0.5],    // Mountains in mist
        [0.4, 0.4, 0.3, 0.4, 2.5, 1.2],   // Ensō & calligraphy
        [0.3, 2.2, 0.4, 3, 0.4, 0.5],     // Plum & orchid
      ][subject] ?? [1, 1, 1, 1, 1, 1];
      // avoid repeating the previous motif kind (less so when a subject is chosen)
      const prev = this.motif?.kind;
      let tot = 0;
      const ws = opts.map(([fn, w], i) => { const ww = Math.max(0.01, w) * lean[i] * (['mountains', 'orchid', 'bamboo', 'plum', 'sweep', 'dots'][i] === prev ? (subject ? 0.6 : 0.2) : 1); tot += ww; return [fn, ww] as const; });
      let r = rng.next() * tot;
      motif = ws[ws.length - 1][0]();
      for (const [fn, w] of ws) { r -= w; if (r <= 0) { motif = fn(); break; } }
    }
    this.motif = motif;
    this.queue = motif.strokes.slice();
    this.placed.push({ box: motif.box, w: motif.weight });
    this.motifCount++;
    if (this.motifCount % 3 === 0) this.sealPending = true;
    this.lastPos = { x: (motif.box[0] + motif.box[2]) / 2, y: (motif.box[1] + motif.box[3]) / 2 };
  }

  private compose(f: Frame) {
    const a = f.audio;
    const lively = f.shared.lively;
    // splatter on bright onsets
    this.splatCool -= f.realDt;
    if (this.splatCool <= 0 && ((a.onset && (a.bands[5] > 0.55 || a.bands[4] > 0.7)) || a.snap > 0.6) && this.rng.chance(0.2 + (f.params.splatter ?? 0.4) * 0.5)) {
      const amt = Math.max(a.onsetStrength, a.snap * 0.8) * (f.params.splatter ?? 0.4) * (0.5 + lively);
      this.splatCool = 2.5;
      if (amt > 0.08) for (const s of M.splatter(this.rng, this.lastPos.x + this.rng.gauss() * 0.05, this.lastPos.y + this.rng.gauss() * 0.05, amt, f.params.brush ?? 1, f.params.ink ?? 1)) this.live.push(new LiveStroke(s));
    }
    // the beat: a kick lets a small drop of ink fall near the brush, where it bleeds into the paper
    this.dropCool -= f.realDt;
    const kickHit = a.kick > 0.45 && a.kick > this.kickPrev + 0.12;
    this.kickPrev = a.kick;
    if (kickHit && this.dropCool <= 0 && a.silence < 0.5) {
      this.dropCool = 1.1;
      const x = this.lastPos.x + this.rng.gauss() * 0.09, y = this.lastPos.y + this.rng.gauss() * 0.07;
      for (const s of M.splatter(this.rng, x, y, 0.12 + 0.25 * a.kick, f.params.brush ?? 1, (f.params.ink ?? 1) * 0.9).slice(0, 3)) this.live.push(new LiveStroke(s));
    }
    // one brush: next stroke starts when the previous ends, on an onset (or after a breath)
    const busy = this.live.some((l) => !l.done && l.spec.duration > 0.1);
    if (busy) return;
    // the music stopped: finish the stroke, lift the brush, wait
    if ((f.rest ?? 0) > 0.6) return;
    if (!this.queue.length) {
      if (this.sealPending && this.motif && this.palette.colors[2]) {
        this.sealPending = false;
        const b = this.motif.box;
        const sx = clamp(b[2] + 0.03, 0.05, f.aspect - 0.05), sy = clamp(b[1] + 0.05, 0.06, 0.9);
        this.queue.push(M.seal({ rng: this.rng, ax: sx, ay: sy, aspect: f.aspect, scale: 1, ink: 1, energy: 0 }));
      } else {
        // silence and a full page both mean: wait. That's the ma.
        if (a.silence > 0.6) return;
        const cap = 3.2 - 0.8 * a.energySlow;
        if (this.coverage() > cap) return;
        this.waitForOnset += f.realDt;
        const breathe = 0.5 + (1 - a.energySlow) * 2.2;
        if (this.waitForOnset < breathe && !a.bigMoment) return;
        if (!a.onset && !a.bigMoment && this.waitForOnset < breathe + 3) return;
        this.waitForOnset = 0;
        this.chooseMotif(f);
      }
    }
    // the next stroke of the motif waits for the music
    this.waitForOnset += f.realDt;
    const patience = 0.15 + (1 - a.energyFast) * 1.4;
    if (!(a.onset || a.beat || a.kick > 0.5 || this.waitForOnset > patience * 2.4 || this.queue[0]?.duration < 0.1 && this.waitForOnset > 0.06)) return;
    this.waitForOnset = 0;
    // play small strokes (dots, petals) in quick bursts
    let n = 0;
    while (this.queue.length && n < 6) {
      const spec = this.queue.shift()!;
      // the music sets the pace and the wetness of each stroke
      const k = 1.4 - 0.85 * a.energyFast - 0.25 * lively;
      spec.duration *= clamp(k, 0.55, 1.4) / Math.max(0.3, f.shared.speed);
      spec.water *= (f.params.bleed ?? 1) * (0.75 + 0.5 * a.energySlow);
      spec.ink = clamp(spec.ink * (0.85 + 0.3 * a.onsetStrength), 0, 1.2);
      this.live.push(new LiveStroke(spec));
      n++;
      if (spec.duration > 0.1) break;
    }
  }

  private splatCool = 0;
  private dropCool = 0;
  private kickPrev = 0;
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    this.time += f.dt;
    if (this.paperDirty) this.bakePaper();
    this.compose(f);

    // decay composition weights in step with the shader fade
    const a = f.audio;
    const half = (a.silence > 0.5 ? 28 : 50) / (this.coverage() > 3 ? 1.8 : 1);
    const fade = 1 - Math.pow(0.5, (f.dt * (1 - (f.rest ?? 0))) / half);
    for (const p of this.placed) p.w *= 1 - fade;
    this.placed = this.placed.filter((p) => p.w > 0.08);

    const steps = this.ctx.preview ? 3 : [4, 5, 5, 6][this.ctx.tier] ?? 5;
    const bleed = f.params.bleed ?? 1;
    // pressure follows the music live: the dancer, not the meter
    // every beat presses the brush harder: strokes swell on the kick
    for (const l of this.live) l.pressureMod = (0.8 + (0.4 * a.energyFast + 0.75 * a.kick) * (0.4 + f.shared.lively)) * f.motion + (1 - f.motion);
    const stepDt = f.dt / steps;
    for (let s = 0; s < steps; s++) {
      this.segs.length = 0;
      for (const l of this.live) l.advance(stepDt, this.segs, MAX_SEGS);
      this.live = this.live.filter((l) => !l.done);
      const n = this.segs.length;
      for (let i = 0; i < n; i++) {
        const g = this.segs[i];
        this.ua.set([g.x0, g.y0, g.x1, g.y1], i * 4);
        this.ub.set([g.r0, g.r1, g.ink, g.water], i * 4);
        this.uc.set([g.dry, g.seed, g.a0, g.a1], i * 4);
        this.ud.set([g.accent, g.shape, 0, 0], i * 4);
      }
      const sim = this.pSim.use();
      sim.tex('uState', this.state.read.tex).tex('uPaper', this.paper.tex)
        .f('uSimRes', this.state.w, this.state.h).f('uAspect', f.aspect)
        .f('uDiff', Math.min(0.16, 95 * clamp(bleed, 0.2, 1.6) * stepDt)).f('uCarry', 0.72)
        .f('uAbsorb', 0.85 * stepDt / Math.max(0.4, bleed)).f('uEvapRel', 0.42 * stepDt / Math.max(0.5, bleed))
        .f('uEvapAbs', 0.06 * stepDt).f('uEdge', 7.0 * stepDt).f('uDryDep', 18 * stepDt)
        .f('uFade', fade / steps).f('uTime', this.time)
        .i('uSegs', n);
      if (n) sim.v4('uA', this.ua).v4('uB', this.ub).v4('uC', this.uc).v4('uD', this.ud);
      blit(gl, this.state.write);
      this.state.swap();
    }

    const c = this.palette.colors;
    const show = this.pShow.use();
    show.tex('uState', this.state.read.tex).tex('uPaper', this.paper.tex)
      .v3('uPaperCol', lin(c[0])).v3('uInk', lin(c[1])).v3('uAccent', lin(c[2])).v3('uThin', thinTint(c[3], c[0]))
      .f('uSimTexel', 1 / this.state.w, 1 / this.state.h).f('uDark', this.palette.dark ? 1 : 0);
    blit(gl, out);
  }

  dispose() {
    this.paper?.dispose();
    this.state?.dispose();
  }
}

/** Multiplicative tint for diluted ink, relative to the paper. */
function thinTint(thin: string, paper: string): [number, number, number] {
  const t = lin(thin), p = lin(paper);
  const lt = (t[0] + t[1] + t[2]) / 3, lp = (p[0] + p[1] + p[2]) / 3;
  return [0, 1, 2].map((i) => clamp(1 + ((t[i] / Math.max(lt, 1e-3)) - (p[i] / Math.max(lp, 1e-3))) * 0.35, 0.8, 1.2)) as [number, number, number];
}

export const sumi: ArtworkDef = {
  id: 'sumi',
  name: 'Sumi',
  collection: 'Painterly',
  blurb: 'Ink on washi. Strokes land, bleed and fade.',
  palettes,
  roles: ['Paper', 'Ink', 'Accent', 'Thin ink'],
  tint: 2,
  controls: [
    { id: 'subject', label: 'Subject', hint: 'What the brush returns to', min: 0, max: 4, step: 1, default: 0, format: (v) => ['Mixed', 'Bamboo', 'Mountains', 'Ensō', 'Plum & orchid'][Math.round(v)] ?? '' },
    { id: 'ink', label: 'Ink density', hint: 'How dark each stroke is', min: 0.4, max: 1.3, step: 0.01, default: 1 },
    { id: 'bleed', label: 'Bleed', hint: 'How far wet ink travels into the paper', min: 0.3, max: 1.6, step: 0.01, default: 1 },
    { id: 'brush', label: 'Brush size', hint: 'Size of the brush and the motifs', min: 0.6, max: 1.5, step: 0.01, default: 1 },
  ],
  finish: { grain: 0.035, bloom: 0, vignette: 0.14, lift: [0.004, 0.0035, 0.003], gain: [1, 0.995, 0.985], gamma: 1, saturation: 0.96 },
  ambientFps: 30,
  create: (ctx) => new Sumi(ctx),
  variants: [
    { name: 'Album leaf', params: { subject: 0 }, palette: 'washi' },
    { name: 'Bamboo grove', params: { subject: 1, brush: 1.1, bleed: 0.9 }, palette: 'moss' },
    { name: 'Mountains in mist', params: { subject: 2, bleed: 1.4, ink: 0.85 }, palette: 'indigo' },
    { name: 'Ensō', params: { subject: 3, brush: 1.2, ink: 1.15 }, palette: 'shu' },
    { name: 'Plum & orchid', params: { subject: 4, brush: 0.9 }, palette: 'washi' },
    { name: 'Chalk on slate', params: { subject: 0, bleed: 0.8 }, palette: 'night' },
  ],
};
