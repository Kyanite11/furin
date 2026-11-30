// Calligraphy — one brush traces the melody. The tip is a spring chasing a
// target: pitch lifts it, onsets throw it into loops, energy presses it down.
// Fast strokes thin out and break into dry-brush streaks; old lines fade.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type Frame, type Palette } from './types';
import { RIBBON_FRAG_HEAD, RIBBON_VERT } from './lib/gfx';
import { PenArt, paperProgram } from './lib/penart';
import { Rng, clamp, noise1 } from '../lib/rng';
import { env } from '../audio/features';

const BRUSH = RIBBON_FRAG_HEAD + `
uniform float uPx;
uniform float uSeed;
uniform float uDry;
void main() {
  float cov = ribbonCoverage(uPx);
  float across = clamp(vData.x, -1.0, 1.0);
  float along = vData.y;
  // bristles: streaks running along the stroke
  float br = vnoise(vec2(across * 7.0 + uSeed, along * 0.25)) * 0.6 + vnoise(vec2(across * 23.0 - uSeed, along * 0.6)) * 0.4;
  float dry = clamp(vData.z, 0.0, 1.0); // alpha channel carries dryness here
  float streak = smoothstep(dry - 0.07, dry + 0.07, br + 0.32 * (1.0 - dry));
  streak *= 1.0 - dry * smoothstep(0.55, 1.0, abs(across));
  float body = mix(0.85 + 0.15 * smoothstep(0.3, 0.7, br), streak, smoothstep(0.05, 0.35, dry));
  // ink pools slightly at the edges of a wet stroke
  body *= 1.0 + 0.12 * smoothstep(0.6, 1.0, abs(across)) * (1.0 - dry);
  fragColor = vec4(cov * body, 0.0, 0.0, 1.0);
}`;

const SHOW = PRELUDE + `
uniform sampler2D uAcc;
uniform sampler2D uPaper;
uniform vec3 uBg, uInk, uInk2;
uniform float uDark;
void main() {
  float d = texture(uAcc, vUv).r;
  vec3 pp = texture(uPaper, vUv).rgb;
  float tooth = pp.b;
  d *= 0.9 + 0.2 * tooth;
  vec3 col;
  if (uDark > 0.5) {
    // gold leaf on lacquer: a little sheen that moves with the paper
    vec3 bg = uBg * (0.9 + 0.2 * pp.r);
    vec3 gold = mix(uInk2, uInk, 0.5 + 0.5 * sin(pp.r * 9.0 + pp.b * 2.0));
    col = mix(bg, gold, clamp(d, 0.0, 1.0));
  } else {
    vec3 bg = uBg * (0.955 + 0.08 * pp.r) * (0.985 + 0.03 * tooth);
    vec3 ratio = clamp(uInk / max(uBg, vec3(1e-3)), vec3(1e-3), vec3(1.0));
    // thin parts lean toward the second ink tone
    vec3 ink = mix(uInk2, uInk, smoothstep(0.2, 0.9, d));
    vec3 r2 = clamp(ink / max(uBg, vec3(1e-3)), vec3(1e-3), vec3(1.0));
    col = bg * pow(r2, vec3(clamp(d * 1.25, 0.0, 1.4)));
  }
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // paper, ink, thin ink
  { id: 'sumi', name: 'Sumi', colors: ['#ece5d6', '#191818', '#5d5650'] },
  { id: 'lacquer', name: 'Gold on lacquer', colors: ['#16100e', '#d8b46c', '#8f6c3a'], dark: true },
  { id: 'vermilion', name: 'Vermilion', colors: ['#efe7d6', '#ad3b25', '#c87a5c'] },
  { id: 'indigo', name: 'Indigo', colors: ['#e6e3da', '#18264a', '#55688e'] },
];

class Calligraphy extends PenArt {
  private pBrush: Program;
  private pShow: Program;
  private rng = new Rng();
  private pos = { x: 0.1, y: 0.5 };
  private vel = { x: 0, y: 0 };
  private tgt = { x: 0.1, y: 0.5 };
  private orbit = { a: 0, r: 0, t: 0, dir: 1 };
  private down = 0;          // pen pressure envelope
  private load = 1;          // ink in the brush
  private lineY = 0.5;
  private along = 0;
  private last: { x: number; y: number; w: number; d: number } | null = null;
  private hist: number[] = [];
  private lifted = true;
  private t = 0;
  private brushSeed = Math.random() * 40;
  private dir = 1;
  private loopCool = 0;
  constructor(ctx: ArtContext) {
    super(ctx, 'calligraphy', paperProgram(3), palettes[0], 4096);
    this.pBrush = ctx.program('calligraphy.brush', BRUSH, RIBBON_VERT);
    this.pShow = ctx.program('calligraphy.show', SHOW);
  }

  private newLine(aspect: number) {
    // alternate direction like a boustrophedon so the brush never jumps far
    this.dir = this.rng.chance(0.7) ? this.dir : -this.dir;
    this.lineY = clamp(0.5 + this.rng.gauss() * 0.16, 0.24, 0.76);
    const x = this.dir > 0 ? aspect * 0.08 : aspect * 0.92;
    this.pos = { x, y: this.lineY };
    this.tgt = { x, y: this.lineY };
    this.vel = { x: 0, y: 0 };
    this.load = 1;
    this.down = 0; // each line starts with the brush touching down
    this.last = null;
    this.brushSeed = this.rng.next() * 40;
  }

  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    this.prepare();
    this.t += f.dt;
    const lively = 0.35 + f.shared.lively * 1.3;
    if (this.pos.x === 0.1 && this.lifted) this.newLine(f.aspect);

    // the old ink fades so the page breathes
    const keep = Math.pow(0.5, f.dt / (30 * (f.params.trail ?? 1)));
    this.fade([keep, keep, keep, 1]);

    // --- the target: drifts across, lifted by pitch, swung into loops by onsets
    const bpm = a.tempoConfidence > 0.3 ? a.tempo : 80;
    // loudness carries the brush across the page; quiet music barely moves it
    const travel = (0.012 + 0.11 * a.energyFast * lively) * (0.7 + 0.3 * bpm / 90) * f.motion;
    this.tgt.x += this.dir * travel * f.dt;
    // pitch lifts the line: bright passages ride high, dark ones sink
    const melody = (a.centroid - 0.5) * 0.6 + (a.bands[4] - a.bands[1]) * 0.1;
    const wander = (noise1(this.t * 0.22, 3) - 0.5) * 0.22;
    this.tgt.y = env(this.tgt.y, this.lineY + melody + wander, f.dt, 0.7, 0.7);
    // only strong notes throw the brush into a loop; most notes just bend the line
    this.loopCool -= f.dt;
    if (a.onset && a.onsetStrength > 0.45 && this.orbit.t <= 0 && this.loopCool <= 0 && this.rng.chance(0.55)) {
      this.orbit = { a: this.rng.next() * 6.28, r: (0.05 + 0.07 * a.onsetStrength) * (0.5 + 0.5 * lively), t: 0.9 + 0.5 * a.onsetStrength, dir: this.rng.sign() };
      this.loopCool = 3.5;
    } else if (a.onset) {
      this.lineY = clamp(this.lineY + this.rng.gauss() * 0.035 * lively, 0.25, 0.75);
    }
    this.lineY += (0.5 - this.lineY) * f.dt * 0.04;
    let ox = 0, oy = 0;
    if (this.orbit.t > 0) {
      this.orbit.t -= f.dt;
      this.orbit.a += this.orbit.dir * f.dt * 6.5;
      const k = Math.sin(Math.PI * clamp(this.orbit.t, 0, 1));
      ox = Math.cos(this.orbit.a) * this.orbit.r * k;
      oy = Math.sin(this.orbit.a) * this.orbit.r * k;
    }
    // --- the tip: a spring with a little overshoot (anticipation and release)
    const kSpring = 9, damp = 5.0;
    const ax = kSpring * (this.tgt.x + ox - this.pos.x) - damp * this.vel.x;
    const ay = kSpring * (this.tgt.y + oy - this.pos.y) - damp * this.vel.y;
    this.vel.x += ax * f.dt; this.vel.y += ay * f.dt;
    this.pos.x += this.vel.x * f.dt; this.pos.y += this.vel.y * f.dt;
    const speed = Math.hypot(this.vel.x, this.vel.y);

    // --- pressure: music presses the brush down; silence lifts it
    // every beat presses the brush down, and it lifts between: the line takes
    // the rhythm as thick accents and thin connecting strokes
    const want = a.silence > 0.6 ? 0 : clamp(0.32 + 0.45 * a.energySlow * lively + 1.1 * a.kick * lively, 0, 1.7);
    this.down = env(this.down, want, f.realDt, 0.03, 0.18);
    // a broad brush held at an angle: thick on the diagonal down-stroke, hairline across it
    const ang = Math.atan2(this.vel.y, this.vel.x);
    const nib = 0.25 + 0.75 * Math.abs(Math.sin(ang - 0.7));
    const width = (0.006 + 0.018 * (f.params.width ?? 0.5)) * this.down * nib * (1.15 - clamp(speed * 1.2, 0, 0.6));
    this.load = Math.max(0, this.load - f.dt * (0.035 + 0.05 * this.down));
    const dry = clamp((1 - this.load) * 0.75 + Math.max(0, speed - 0.35) * 0.7 + (f.params.dry ?? 0.35) * 0.3 - 0.25, 0, 0.9);

    // reaching the edge lifts the brush and starts a new line
    const edge = this.dir > 0 ? this.pos.x > f.aspect * 0.92 : this.pos.x < f.aspect * 0.08;
    if (edge || this.load <= 0.02) { this.lifted = true; this.newLine(f.aspect); return this.show(f, out); }

    const drawing = width > 0.0006;
    if (drawing) {
      const cur = { x: this.pos.x, y: this.pos.y, w: width, d: dry };
      if (this.last && !this.lifted) {
        this.hist.push(cur.x, cur.y, cur.w, cur.d);
        if (this.hist.length > 6 * 4) this.hist.splice(0, 4);
        const pts = this.hist;
        this.ribbon.reset();
        this.ribbon.line(pts, this.px, this.along);
        this.along += Math.hypot(cur.x - this.last.x, cur.y - this.last.y) / Math.max(width, 1e-3) * 0.02;
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.MAX);
        this.acc.bind();
        this.pBrush.use().f('uAspect', f.aspect).f('uPx', this.px).f('uSeed', this.brushSeed).f('uDry', dry);
        this.ribbon.draw();
        // bright hits flick ink off the brush
        if (a.snap > 0.6 && this.rng.chance(0.12 * lively)) {
          const fl: number[] = [];
          const n = 1;
          for (let i = 0; i < n; i++) {
            const an = ang + Math.PI * (0.5 + this.rng.range(-0.4, 0.4)) * this.rng.sign();
            const dd = width * this.rng.range(2, 5) + 0.01;
            const x = cur.x + Math.cos(an) * dd, y = cur.y + Math.sin(an) * dd;
            const r = width * this.rng.range(0.15, 0.35) + 0.0012;
            this.ribbon.reset();
            fl.length = 0;
            fl.push(x, y, r * 0.5, 0, x + Math.cos(an) * r * 1.2, y + Math.sin(an) * r * 1.2, r, 0, x + Math.cos(an) * r * 3, y + Math.sin(an) * r * 3, r * 0.4, 0);
            this.ribbon.line(fl, this.px, this.rng.next() * 9);
            this.ribbon.draw();
          }
        }
        gl.blendEquation(gl.FUNC_ADD);
        gl.disable(gl.BLEND);
      }
      if (!this.last || this.lifted) this.hist = [cur.x, cur.y, cur.w, cur.d];
      this.last = cur;
      this.lifted = false;
    } else {
      this.last = null;
      this.lifted = true;
      this.hist = [];
    }
    this.show(f, out);
  }
  private show(_f: Frame, out: Target) {
    const c = this.pal.colors;
    this.pShow.use().tex('uAcc', this.acc.tex).tex('uPaper', this.paper.tex)
      .v3('uBg', lin(c[0])).v3('uInk', lin(c[1])).v3('uInk2', lin(c[2] ?? c[1])).f('uDark', this.pal.dark ? 1 : 0);
    blit(this.ctx.gl, out);
  }
}

export const calligraphy: ArtworkDef = {
  id: 'calligraphy',
  name: 'Calligraphy',
  collection: 'Ink & Paint',
  blurb: 'One brush writes the music: pitch lifts the line, beats press it down, loudness carries it across.',
  palettes,
  roles: ['Paper', 'Ink', 'Thin ink'],
  tint: 1,
  controls: [
    { id: 'width', label: 'Brush width', hint: 'How broad the brush is', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'dry', label: 'Dryness', hint: 'How soon the brush breaks into streaks', min: 0, max: 1, step: 0.01, default: 0.35 },
    { id: 'trail', label: 'Trail', hint: 'How long old strokes stay', min: 0.3, max: 3, step: 0.01, default: 1 },
  ],
  finish: { pulse: 0.6, grain: 0.035, bloom: 0, vignette: 0.14, lift: [0.004, 0.0035, 0.003], gain: [1, 0.995, 0.985], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Calligraphy(ctx),
};
