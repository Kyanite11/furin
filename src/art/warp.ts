// Warp — a starfield streaming toward you. Loudness is speed; each beat is a
// surge forward. Stars below the center shine with bass, above with treble.
// Distant spiral galaxies drift past and sleek abstract star-vessels overtake
// alongside before accelerating into warp.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp as W } from './lib/flow';
import { Instances, QUAD_VERT_HEAD } from './lib/gfx';
import { PRELUDE, type Program } from '../gl/core';
import { env, SPEC_N } from '../audio/features';

const MAX = 3000;

// Set pieces drawn over the starfield: a spiral galaxy and an abstract swept light-vessel
const EVENT_V = QUAD_VERT_HEAD + `
out vec2 vL;
void main() {
  vec2 c = cornerOf(gl_VertexID);
  vL = c;
  // aA: center xy, half size, rotation ; aB: kind, alpha, aspect stretch, time
  float r = aA.w;
  vec2 q = vec2(c.x * aB.z, c.y);
  vec2 rq = mat2(cos(r), -sin(r), sin(r), cos(r)) * q;
  gl_Position = toClip(aA.xy + rq * aA.z);
}`;
const EVENT_F = PRELUDE.replace('in vec2 vUv;', 'in vec2 vL;') + `
uniform vec4 uB;
uniform vec3 uA1, uA2;
void main() {
  vec2 p = vL;
  float kind = uB.x, alpha = uB.y, t = uB.w;
  vec3 col = vec3(0.0);
  if (kind < 0.5) {
    // A spiral galaxy seen at an angle: bright core and two arms of stars and dust
    vec2 q = vec2(p.x, p.y * 2.6);
    float r = length(q);
    float a = atan(q.y, q.x);
    float arms = 0.5 + 0.5 * cos(2.0 * a - log(r + 0.02) * 5.0 + t * 0.1);
    float disk = exp(-r * 4.5);
    float dust = fbm(q * 7.0 + 3.0, 4);
    float stars = step(0.985, hash12(floor(q * 90.0)));
    col = mix(uA1, uA2, smoothstep(0.0, 0.8, r)) * (disk * (0.35 + 0.9 * arms * arms * arms) * (0.6 + 0.6 * dust) + stars * disk * 1.5);
    col += vec3(1.0, 0.95, 0.85) * exp(-r * 22.0) * 1.2;
  } else {
    // Sleek abstract star-vessel seen from astern: swept crescent delta silhouette,
    // backlit luminous wing rim, central spine, and twin warm/cool thruster plumes
    vec2 q = p;
    float ax = abs(q.x);
    // Swept manta/delta curve: higher in the center, sweeping gracefully down and out
    float arch = -0.06 + 0.18 * exp(-ax * ax * 5.5) - 0.16 * ax * ax;
    float thick = (0.09 * exp(-ax * ax * 9.0) + 0.032 * (1.0 - smoothstep(0.2, 0.92, ax))) * step(ax, 0.92);
    float dy = q.y - arch;
    float hull = smoothstep(thick + 0.018, thick - 0.008, abs(dy)) * smoothstep(0.92, 0.72, ax);
    // Crisp backlit leading/top rim light so the sleek silhouette reads unmistakably in deep space
    float rim = exp(-pow((dy - thick * 0.78) * 32.0, 2.0)) * smoothstep(0.9, 0.25, ax) * 0.75;
    float spine = exp(-ax * ax * 180.0) * smoothstep(0.18, -0.08, dy) * smoothstep(-0.18, 0.04, dy) * 0.5;
    // Twin luminous ion nacelles nestled under the inner swept wings
    float engL = exp(-length((q - vec2(-0.24, arch - 0.01)) * vec2(1.0, 1.5)) * 18.0);
    float engR = exp(-length((q - vec2( 0.24, arch - 0.01)) * vec2(1.0, 1.5)) * 18.0);
    float halo = exp(-length((q - vec2(-0.24, arch - 0.01)) * vec2(0.8, 1.2)) * 5.5)
               + exp(-length((q - vec2( 0.24, arch - 0.01)) * vec2(0.8, 1.2)) * 5.5);
    // Subtle dark-metallic body shading + backlit edge + glowing engines
    vec3 bodyCol = mix(uA2, vec3(0.75, 0.82, 0.95), 0.35) * (0.14 * hull + rim * 0.85 + spine * 0.45);
    vec3 engCol = mix(uA1, vec3(1.0, 0.96, 0.9), 0.55) * (engL + engR) * 1.5 + uA2 * halo * 0.32;
    col = bodyCol + engCol;
  }
  col *= smoothstep(1.0, 0.58, length(p)) * smoothstep(1.0, 0.86, max(abs(p.x), abs(p.y)));
  fragColor = vec4(col * alpha, 1.0);
}`;

const VERT = QUAD_VERT_HEAD + `
out vec2 vL; out vec3 vC;
void main() {
  vec2 c = cornerOf(gl_VertexID);
  // aA: head xy, tail xy ; aB: size, brightness, band (0..1)
  vec2 h = aA.xy, t = aA.zw;
  vec2 d = h - t;
  float len = length(d);
  vec2 dir = len > 1e-6 ? d / len : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float s = aB.x;
  vec2 mid = (h + t) * 0.5;
  vec2 pos = mid + dir * c.x * (len * 0.5 + s) + nrm * c.y * s;
  vL = vec2(c.x * (len * 0.5 + s) / s, c.y);
  vC = vec3(aB.y, aB.z, len / s);
  gl_Position = toClip(pos);
}`;

const FRAG = PRELUDE.replace('in vec2 vUv;', 'in vec2 vL;\nin vec3 vC;') + `
uniform vec3 uLow, uHigh;
void main() {
  float halfLen = max(vC.z * 0.5, 0.0);
  float x = max(abs(vL.x) - halfLen, 0.0);
  float d = length(vec2(x, vL.y));
  float a = exp(-d * d * 3.0) * smoothstep(1.0, 0.6, d);
  a /= 1.0 + halfLen * 0.25;
  vec3 col = mix(uLow, uHigh, vC.y) * vC.x;
  fragColor = vec4(col * a, 1.0);
}`;

const palettes: Palette[] = [
  // background, low (bass), high (treble), center glow
  { id: 'deep', name: 'Deep space', colors: ['#020308', '#ffb27a', '#bcd7ff', '#2a2050'], dark: true },
  { id: 'mono', name: 'Starlight', colors: ['#030304', '#f6efe2', '#ffffff', '#20202a'], dark: true },
  { id: 'nebula', name: 'Nebula', colors: ['#06030a', '#ff6fa8', '#7fe0ff', '#3a1450'], dark: true },
  { id: 'gold', name: 'Gold', colors: ['#050403', '#ffcf7a', '#fff4dc', '#3a2a10'], dark: true },
];

class Warp extends FlowArt {
  private inst: Instances;
  private pStar: Program;
  private x = new Float32Array(MAX); private y = new Float32Array(MAX); private z = new Float32Array(MAX);
  private band = new Float32Array(MAX);
  private speed = 0.1;
  private kickPrev = 0;
  private sm = new Float32Array(SPEC_N);
  private ev: Instances;
  private pEv: Program;
  private galaxy = { t: -1, x: 0, y: 0, s: 1, rot: 0, z: 1 };
  private ship = { t: -1, side: 1, trailL: [] as number[], trailR: [] as number[] };
  private nextGalaxy = 12 + Math.random() * 14;
  private nextShip = 20 + Math.random() * 18;
  constructor(ctx: ArtContext) {
    super(ctx, 'warp', palettes[0], 4096);
    this.inst = new Instances(ctx.gl, MAX, 2);
    this.pStar = ctx.program('warp.star', FRAG, VERT);
    this.pEv = ctx.program('warp.event', EVENT_F, EVENT_V);
    this.ev = new Instances(ctx.gl, 1, 2);
    for (let i = 0; i < MAX; i++) this.spawn(i, Math.random());
  }
  private spawn(i: number, z = 1) {
    const ang = Math.random() * Math.PI * 2;
    const r = 0.04 + Math.sqrt(Math.random()) * 1.6;
    this.x[i] = Math.cos(ang) * r; this.y[i] = Math.sin(ang) * r; this.z[i] = 0.05 + z * 0.95;
    this.band[i] = (Math.sin(ang) + 1) * 0.5;
  }
  protected warp(f: Frame): W {
    return { zoom: 1 + this.speed * 0.9, rot: 0.01, dx: 0, dy: 0, flow: 0, flowScale: 1, keep: 0.0005 + 0.012 * (f.params.trail ?? 0.4), soften: 0.15 };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    const want = (0.04 + 0.5 * a.energyFast * a.energyFast * lively) * (0.4 + (f.params.speed ?? 0.5) * 1.2) + (kickHit ? 0.25 * lively : 0);
    this.speed = kickHit ? Math.max(this.speed, want) : env(this.speed, want, f.realDt, 0.15, 0.6);
    const dt = Math.min(f.dt, 0.05) * f.motion;
    const A = this.aspect, cx = A / 2, cy = 0.5;
    const fov = 0.42;
    const d = this.inst.data;
    for (let i = 0; i < MAX; i++) {
      const z0 = this.z[i];
      let z1 = z0 - this.speed * dt;
      if (z1 < 0.03) { this.spawn(i); z1 = this.z[i]; }
      this.z[i] = z1;
      const hx = cx + this.x[i] / z1 * fov, hy = cy + this.y[i] / z1 * fov;
      const zt = Math.min(1.2, z1 + this.speed * 0.05 + 0.002);
      const tx = cx + this.x[i] / zt * fov, ty = cy + this.y[i] / zt * fov;
      const b = this.band[i];
      const k = Math.min(SPEC_N - 1, Math.floor(Math.pow(b, 1.2) * (SPEC_N - 1)));
      const v = this.sm[k];
      const near = Math.min(1, (1 - z1) * 1.4);
      const o = i * 8;
      d[o] = hx; d[o + 1] = hy; d[o + 2] = tx; d[o + 3] = ty;
      d[o + 4] = this.px * (0.7 + 2.2 * near * near);
      d[o + 5] = (0.08 + 1.4 * v * v) * near * (z1 > 0.95 ? (1 - z1) * 20 : 1);
      d[o + 6] = b;
    }
    const lo = this.col(1), hi = this.col(2);
    this.pStar.use().f('uAspect', A).f('uLow', lo[0], lo[1], lo[2]).f('uHigh', hi[0], hi[1], hi[2]);
    this.inst.draw(MAX);
    this.events(f);
  }
  protected bg(): [number, number, number] { return this.col(0); }
  private events(f: Frame) {
    const A = this.aspect, dt = f.dt;
    const g = this.galaxy, s = this.ship;
    if ((f.params.galaxies ?? 1) > 0.5) {
      this.nextGalaxy -= dt;
      if (this.nextGalaxy <= 0 && g.t < 0) {
        const side = Math.random() < 0.5 ? -1 : 1;
        g.t = 0; g.x = side * (0.15 + 0.2 * Math.random()); g.y = (Math.random() - 0.5) * 0.3; g.rot = Math.random() * 6.28; g.z = 1;
        this.nextGalaxy = 32 + Math.random() * 40;
      }
      if (g.t >= 0) {
        g.t += dt;
        g.z -= dt * (0.05 + this.speed * 0.25);
        const z = Math.max(0.05, g.z);
        const x = A / 2 + g.x / z * 0.4, y = 0.5 + g.y / z * 0.4, size = 0.035 / z;
        const fade = Math.min(1, g.t / 3) * Math.min(1, z * 3);
        if (z <= 0.06 || x < -size * 3 || x > A + size * 3) g.t = -1;
        else this.sprite(f, x, y, size, g.rot + g.t * 0.03, 0, 0.58 * fade, 1);
      }
    }
    if ((f.params.ships ?? 1) > 0.5) {
      this.nextShip -= dt;
      if (this.nextShip <= 0 && s.t < 0) {
        s.t = 0; s.side = Math.random() < 0.5 ? -1 : 1;
        s.trailL = []; s.trailR = [];
        this.nextShip = 38 + Math.random() * 45;
      }
      if (s.t >= 0) {
        s.t += dt;
        const T = s.t;
        // Sweeps up from behind-flank, cruises gently in formation banking subtly, then accelerates into warp
        const z = T < 3.4 ? 0.32 + T * 0.08 : 0.59 + Math.pow(T - 3.4, 2.15) * 1.55;
        const bank = s.side * (-0.18 + 0.08 * Math.sin(T * 1.2));
        const lateral = T < 3.4 ? (0.17 - T * 0.018) : 0.11;
        const x = A / 2 + s.side * (lateral / z);
        const y = 0.5 + (-0.04 + 0.025 * Math.sin(T * 1.1)) / z;
        const size = 0.055 / z;
        const fade = Math.min(1, T * 1.4) * Math.min(1, 5.5 / (z * 5.0));
        if (z > 12) { s.t = -1; s.trailL = []; s.trailR = []; }
        else {
          // Twin curved ion-wake ribbons trailing softly behind the nacelles
          const stretch = 1.95;
          const engOff = 0.24 * size * stretch;
          const cb = Math.cos(bank), sb = Math.sin(bank);
          const lx = x - engOff * cb, ly = y - engOff * sb;
          const rx = x + engOff * cb, ry = y + engOff * sb;
          s.trailL.unshift(lx, ly); s.trailR.unshift(rx, ry);
          if (s.trailL.length > 36) s.trailL.length = 36;
          if (s.trailR.length > 36) s.trailR.length = 36;
          const lo = this.col(1), hi = this.col(2);
          for (const tr of [s.trailL, s.trailR]) {
            if (tr.length < 4) continue;
            const pts: number[] = [];
            const cnt = tr.length / 2;
            for (let i = 0; i < cnt; i++) {
              const u = 1 - i / cnt;
              // Gently flare wake outward toward the viewer as it recedes behind the vessel
              const sx = tr[i * 2] + (tr[i * 2] - A / 2) * (1 - u) * 0.14;
              const sy = tr[i * 2 + 1] + (tr[i * 2 + 1] - 0.5) * (1 - u) * 0.14;
              pts.push(sx, sy, this.px * (0.5 + 1.4 * u) * Math.min(1.5, 0.7 / z), u * u * fade * (T > 3.4 ? 0.75 : 0.42));
            }
            this.line(pts, lo, hi, 0.65, 3.5, 0.8);
          }
          this.sprite(f, x, y, size, bank, 1, fade * 0.95, stretch);
        }
      }
    }
  }
  private sprite(f: Frame, x: number, y: number, s: number, rot: number, kind: number, alpha: number, stretch: number) {
    const d = this.ev.data;
    d.set([x, y, s, rot, kind, alpha, stretch, this.t]);
    const c1 = this.col(1), c2 = this.col(2);
    this.pEv.use().f('uAspect', this.aspect).f('uB', kind, alpha, stretch, this.t)
      .f('uA1', c1[0], c1[1], c1[2]).f('uA2', c2[0], c2[1], c2[2]);
    this.ev.draw(1);
    void f;
  }
  dispose() { super.dispose(); this.inst.dispose(); this.ev.dispose(); }
}

export const warp: ArtworkDef = {
  id: 'warp',
  name: 'Warp',
  collection: 'Cosmos',
  blurb: 'A starfield streaming toward you with drifting spiral galaxies and abstract light-vessels overtaking at warp.',
  palettes,
  roles: ['Background', 'Low', 'High', 'Glow'],
  tint: 1,
  controls: [
    { id: 'speed', label: 'Speed', hint: 'How fast you travel', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How much light smears behind the stars', min: 0, max: 1, step: 0.01, default: 0.4 },
    { id: 'galaxies', label: 'Galaxies', hint: 'Now and then a spiral galaxy drifts past', min: 0, max: 1, step: 1, default: 1, format: (v) => (v > 0.5 ? 'On' : 'Off') },
    { id: 'ships', label: 'Vessels', hint: 'Now and then an abstract star-vessel overtakes you', min: 0, max: 1, step: 1, default: 1, format: (v) => (v > 0.5 ? 'On' : 'Off') },
  ],
  finish: { grain: 0.04, bloom: 0.1, vignette: 0.24, lift: [0.002, 0.002, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Warp(ctx),
  variants: [
    { name: 'Deep Space', params: { speed: 0.5, trail: 0.4, galaxies: 1, ships: 1 }, palette: 'deep' },
    { name: 'Nebula Rush', params: { speed: 0.85, trail: 0.72, galaxies: 1, ships: 1 }, palette: 'nebula' },
    { name: 'Starlight Drift', params: { speed: 0.3, trail: 0.25, galaxies: 1, ships: 0 }, palette: 'mono' },
    { name: 'Golden Jump', params: { speed: 0.72, trail: 0.65, galaxies: 0, ships: 1 }, palette: 'gold' },
  ],
};
