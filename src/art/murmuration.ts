// Murmuration — thousands of starlings at dusk. Each bird follows its seven
// nearest neighbours (topological, after Ballerini et al. 2008), so waves run
// through the flock. Energy tightens it; quiet lets it breathe; a big moment
// sends a hawk through.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { Instances, QUAD_VERT_HEAD, blendAlpha, blendOff } from './lib/gfx';
import { Rng, clamp, noise1 } from '../lib/rng';
import { env } from '../audio/features';

const BG = PRELUDE + `
uniform float uAspect, uTime, uHorizon;
uniform vec3 uTop, uLow, uSun, uGround;
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float hz = 0.12 + 0.12 * uHorizon;
  float t = clamp((p.y - hz) / (1.0 - hz), 0.0, 1.0);
  vec3 col = mix(uLow, uTop, pow(t, 0.7));
  // low sun glow, off to one side
  vec2 sc = vec2(uAspect * 0.68, hz + 0.02);
  float g = exp(-length((p - sc) * vec2(0.6, 1.6)) * 3.2);
  col = mix(col, uSun, g * 0.55);
  // long thin clouds lit from below
  float cl = fbm(vec2(p.x * 1.2 + uTime * 0.004, p.y * 9.0), 4);
  float band = smoothstep(0.55, 0.75, cl) * smoothstep(0.95, 0.35, t) * smoothstep(0.02, 0.25, t);
  col = mix(col, mix(uLow, uSun, 0.5) * 1.05, band * 0.35);
  // treeline and reeds
  // far, low hills losing themselves in the haze
  float tree = hz + 0.018 * fbm(vec2(p.x * 1.6, 1.0), 4) + 0.006 * fbm(vec2(p.x * 9.0, 4.0), 3);
  float m = smoothstep(tree + 0.001, tree - 0.001, p.y);
  vec3 ground = mix(uGround, mix(uGround, uLow, 0.35), smoothstep(hz - 0.1, hz, p.y));
  col = mix(col, ground, m);
  // mist on the ground line
  col = mix(col, mix(uLow, uSun, 0.2), exp(-abs(p.y - hz) * 60.0) * 0.25);
  fragColor = vec4(col, 1.0);
}`;

const VERT = QUAD_VERT_HEAD + `
out vec2 vL; out float vA; out float vFlap;
void main() {
  vec2 c = cornerOf(gl_VertexID);
  // aA: x, y, size, heading ; aB: alpha, flap, -, -
  vec2 dir = vec2(cos(aA.w), sin(aA.w));
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 pos = aA.xy + (dir * c.x + nrm * c.y) * aA.z;
  vL = c; vA = aB.x; vFlap = aB.y;
  gl_Position = toClip(pos);
}`;
const FRAG = PRELUDE.replace('in vec2 vUv;', 'in vec2 vL;\nin float vA;\nin float vFlap;') + `
uniform vec3 uBird;
void main() {
  // a tiny starling: body and two swept wings; wings beat
  vec2 l = vL;
  float body = length(l * vec2(1.6, 4.0)) - 0.6;
  float wy = abs(l.y);
  float sweep = l.x + wy * 0.55 - 0.05;
  float wing = max(abs(sweep) - 0.18 + wy * 0.08, wy - (0.55 + 0.4 * vFlap));
  float d = min(body, wing);
  float m = smoothstep(0.18, -0.12, d);
  fragColor = vec4(uBird, m * vA);
}`;

const palettes: Palette[] = [
  // sky top, sky low, sun, birds, ground
  { id: 'dusk', name: 'Dusk', colors: ['#4e5a7e', '#e7b493', '#f6d9a8', '#1c1a22', '#22212a'] },
  { id: 'winter', name: 'Winter', colors: ['#8b98a8', '#dcdcd6', '#f6efe2', '#24262b', '#3a3d42'] },
  { id: 'ember', name: 'Ember sky', colors: ['#3a2b47', '#e07a53', '#f7c27a', '#1a1118', '#1f141a'], dark: true },
  { id: 'fog', name: 'Fog', colors: ['#a7a9a6', '#d7d5cf', '#eeeae2', '#3a3a3a', '#6a6a66'] },
];

class Murmuration implements ArtworkInstance {
  private pBg: Program; private p: Program;
  private inst: Instances;
  private n = 0;
  private pos!: Float32Array; private vel!: Float32Array; private flap!: Float32Array;
  private rng = new Rng();
  private pal = palettes[0];
  private aspect = 1.6;
  private t = 0;
  private roost = { x: 0.8, y: 0.62, z: 0 };
  private waves: { dx: number; dy: number; front: number; end: number; k: number; side: number }[] = [];
  private agit = new Float32Array(0);
  private kickPrev = 0;
  private swoop = 0;
  private hawk = { x: -1, y: 0, vx: 0, vy: 0, t: 0 };
  private tight = 0.5;
  private cellStart: Int32Array | null = null;
  private sorted: Int32Array | null = null;
  private cellOf: Int32Array | null = null;
  private nbr: Int32Array | null = null;
  private fillTmp: Int32Array | null = null;
  private frame = 0;
  constructor(private ctx: ArtContext) {
    this.pBg = ctx.program('murmuration.bg', BG);
    this.p = ctx.program('murmuration', FRAG, VERT);
    this.inst = new Instances(ctx.gl, 4800, 2);
  }
  resize(w: number, h: number) { this.aspect = w / h; }
  setPalette(p: Palette) { this.pal = p; }
  private init(n: number) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.flap = new Float32Array(n);
    this.agit = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = this.rng;
      this.pos[i * 3] = this.aspect * 0.5 + r.gauss() * 0.12;
      this.pos[i * 3 + 1] = 0.62 + r.gauss() * 0.06;
      this.pos[i * 3 + 2] = r.gauss() * 0.06;
      this.vel[i * 3] = 0.2; this.vel[i * 3 + 1] = r.gauss() * 0.02; this.vel[i * 3 + 2] = r.gauss() * 0.02;
      this.flap[i] = r.next() * 6.28;
    }
  }
  render(f: Frame, out: Target) {
    const gl = this.ctx.gl;
    const a = f.audio;
    this.t += f.dt;
    const want = Math.round((this.ctx.preview ? 500 : [1400, 2200, 3200, 4200][this.ctx.tier] ?? 2200) * (0.4 + 1.2 * (f.params.flock ?? 0.5)));
    if (want !== this.n) this.init(Math.min(4800, want));
    const lively = 0.4 + f.shared.lively * 1.2;
    this.tight = env(this.tight, clamp(0.2 + (a.energySlow * 0.5 + a.energyFast * 0.6) * lively, 0, 1.3), f.realDt, 0.4, 1.6);
    // every beat sends a wave of agitation through the flock, as real starlings do
    const kickHit = a.kick > 0.4 && a.kick > this.kickPrev + 0.12;
    this.kickPrev = a.kick;
    if ((kickHit || (a.onset && a.onsetStrength > 0.5)) && this.waves.length < 4) {
      const ang = this.rng.next() * Math.PI * 2;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      // start just outside the flock on the far side
      const c = this.roost.x * dx + this.roost.y * dy;
      this.waves.push({ dx, dy, front: c - 0.35, end: c + 0.35, k: (0.5 + 0.7 * Math.max(a.kick, a.onsetStrength)) * lively, side: this.rng.sign() });
    }
    for (const w of this.waves) w.front += f.realDt * 1.1;
    this.waves = this.waves.filter((w) => w.front < w.end);
    const coh = (0.6 + 1.4 * this.tight) * (0.5 + (f.params.cohesion ?? 0.5));
    // the roost drifts in slow loops over the trees
    const A = this.aspect;
    // louder passages make the flock swoop in wider, faster loops
    this.swoop += f.dt * (0.04 + 0.12 * a.energySlow * lively);
    const span = 0.1 + 0.14 * a.energySlow * lively;
    this.roost.x = A * (0.5 + span * Math.sin(this.swoop * 1.3) + 0.08 * (noise1(this.t * 0.03, 2) - 0.5));
    this.roost.y = 0.56 + span * 0.6 * Math.sin(this.swoop * 1.9 + 1);
    this.roost.z = 0.05 * Math.sin(this.t * 0.04);
    if (a.bigMoment && this.hawk.t <= 0) {
      const side = this.rng.sign();
      this.hawk = { x: side > 0 ? -0.1 : A + 0.1, y: this.roost.y + this.rng.range(-0.15, 0.15), vx: side * 0.55, vy: this.rng.range(-0.05, 0.05), t: 4 };
    }
    if (this.hawk.t > 0) { this.hawk.t -= f.dt; this.hawk.x += this.hawk.vx * f.dt; this.hawk.y += this.hawk.vy * f.dt; }

    // spatial grid (counting sort into typed arrays; no allocation per frame)
    const N = this.n, P = this.pos, V = this.vel;
    const cs = 0.035;
    const gx0 = -0.6, gy0 = -0.3, gz0 = -0.7;
    const GX = Math.ceil((A + 1.2) / cs), GY = Math.ceil(1.8 / cs), GZ = Math.ceil(1.4 / cs);
    const cellsN = GX * GY * GZ;
    if (!this.cellStart || this.cellStart.length !== cellsN + 1) { this.cellStart = new Int32Array(cellsN + 1); }
    if (!this.sorted || this.sorted.length !== N) { this.sorted = new Int32Array(N); this.cellOf = new Int32Array(N); this.nbr = new Int32Array(N * 7).fill(-1); }
    const start = this.cellStart, sorted = this.sorted, cellOf = this.cellOf!;
    start.fill(0);
    const cell = (x: number, y: number, z: number) => {
      const cx = Math.min(GX - 1, Math.max(0, Math.floor((x - gx0) / cs)));
      const cy = Math.min(GY - 1, Math.max(0, Math.floor((y - gy0) / cs)));
      const cz = Math.min(GZ - 1, Math.max(0, Math.floor((z - gz0) / cs)));
      return (cx * GY + cy) * GZ + cz;
    };
    for (let i = 0; i < N; i++) { const c = cell(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); cellOf[i] = c; start[c + 1]++; }
    for (let c = 0; c < cellsN; c++) start[c + 1] += start[c];
    const fill = this.fillTmp && this.fillTmp.length === cellsN ? this.fillTmp : (this.fillTmp = new Int32Array(cellsN));
    fill.fill(0);
    for (let i = 0; i < N; i++) { const c = cellOf[i]; sorted[start[c] + fill[c]++] = i; }
    this.frame++;
    const dt = Math.min(f.dt, 0.04) * f.motion;
    const speed = (0.12 + 0.22 * a.energyFast * lively) * (0.8 + 0.3 * f.shared.speed);
    const waves = this.waves;
    const agit = this.agit;
    const nd = new Float32Array(7), ni = new Int32Array(7);
    const NB = this.nbr!;
    for (let i = 0; i < N; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      let cnt = 0;
      // each bird refreshes its seven nearest neighbours every third frame
      if ((i + this.frame) % 3 === 0 || NB[i * 7] < 0) {
        let worst = 0;
        const c0 = cellOf[i];
        const cz0 = c0 % GZ, cy0 = Math.floor(c0 / GZ) % GY, cx0 = Math.floor(c0 / (GZ * GY));
        for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (let oz = -1; oz <= 1; oz++) {
          const cx = cx0 + ox, cy = cy0 + oy, cz = cz0 + oz;
          if (cx < 0 || cy < 0 || cz < 0 || cx >= GX || cy >= GY || cz >= GZ) continue;
          const c = (cx * GY + cy) * GZ + cz;
          const qEnd = Math.min(start[c + 1], start[c] + 7);
          for (let q = start[c]; q < qEnd; q++) {
            const j = sorted[q];
            if (j === i) continue;
            const dx = P[j * 3] - x, dy = P[j * 3 + 1] - y, dz = P[j * 3 + 2] - z;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (cnt < 7) { nd[cnt] = d2; ni[cnt] = j; cnt++; if (cnt === 7) { worst = 0; for (let w = 1; w < 7; w++) if (nd[w] > nd[worst]) worst = w; } }
            else if (d2 < nd[worst]) { nd[worst] = d2; ni[worst] = j; worst = 0; for (let w = 1; w < 7; w++) if (nd[w] > nd[worst]) worst = w; }
          }
        }
        for (let k = 0; k < 7; k++) NB[i * 7 + k] = k < cnt ? ni[k] : -1;
      } else {
        for (let k = 0; k < 7; k++) {
          const j = NB[i * 7 + k];
          if (j < 0) break;
          ni[cnt] = j;
          const dx = P[j * 3] - x, dy = P[j * 3 + 1] - y, dz = P[j * 3 + 2] - z;
          nd[cnt] = dx * dx + dy * dy + dz * dz;
          cnt++;
        }
      }
      let ax = 0, ay = 0, az = 0;
      if (cnt) {
        let mx = 0, my = 0, mz = 0, vx = 0, vy = 0, vz = 0, sx = 0, sy = 0, sz = 0;
        for (let k = 0; k < cnt; k++) {
          const j = ni[k];
          mx += P[j * 3]; my += P[j * 3 + 1]; mz += P[j * 3 + 2];
          vx += V[j * 3]; vy += V[j * 3 + 1]; vz += V[j * 3 + 2];
          const d2 = nd[k];
          if (d2 < 0.0004) { const s = 2.2 / (d2 + 2e-5); sx += (x - P[j * 3]) * s; sy += (y - P[j * 3 + 1]) * s; sz += (z - P[j * 3 + 2]) * s; }
        }
        const ic = 1 / cnt;
        ax += (mx * ic - x) * 2.2 * coh + (vx * ic - V[i * 3]) * 2.4;
        ay += (my * ic - y) * 2.2 * coh + (vy * ic - V[i * 3 + 1]) * 2.4;
        az += (mz * ic - z) * 2.2 * coh + (vz * ic - V[i * 3 + 2]) * 2.4;
        ax += sx * 0.00045; ay += sy * 0.00045; az += sz * 0.00045;
      }
      // pull toward the roost, stronger the further out
      const rx = this.roost.x - x, ry = this.roost.y - y, rz = this.roost.z - z;
      const rd = Math.hypot(rx, ry, rz);
      const pull = 0.22 + rd * 1.9;
      ax += rx * pull; ay += ry * pull * 1.3; az += rz * pull * 2;
      if (y < 0.3) ay += (0.3 - y) * 8;
      // waves of agitation: birds in the passing front bank hard to one side
      let ag = agit[i] * Math.exp(-dt / 0.25);
      for (const w of waves) {
        const pr = x * w.dx + y * w.dy - w.front;
        if (pr > -0.025 && pr < 0.025) {
          const s = w.k * (1 - Math.abs(pr) / 0.025);
          ax += -w.dy * w.side * s * 0.7; ay += w.dx * w.side * s * 0.7;
          ag = Math.max(ag, s);
        }
      }
      agit[i] = ag;
      // the hawk
      if (this.hawk.t > 0) {
        const hx = x - this.hawk.x, hy = y - this.hawk.y;
        const h2 = hx * hx + hy * hy;
        if (h2 < 0.04) { const s = 0.9 / (h2 + 0.004); ax += hx * s; ay += hy * s; }
      }
      let vx = V[i * 3] + ax * dt, vy = V[i * 3 + 1] + ay * dt, vz = V[i * 3 + 2] + az * dt;
      const sp = Math.hypot(vx, vy, vz) || 1;
      const target = clamp(sp, speed * 0.7, speed * 1.3);
      vx *= target / sp; vy *= target / sp; vz *= target / sp;
      V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz;
      this.flap[i] += dt * (14 + 10 * a.energyFast);
    }
    for (let i = 0; i < N * 3; i++) P[i] += V[i] * dt;

    // draw: perspective size and haze by depth
    const d = this.inst.data;
    const base = 0.0026 * (this.ctx.preview ? 1.8 : 1);
    for (let i = 0; i < N; i++) {
      const z = P[i * 3 + 2];
      const persp = 1 / (1 + z * 2.2);
      const o = i * 8;
      d[o] = P[i * 3]; d[o + 1] = P[i * 3 + 1];
      // banking birds show their wings: the wave reads as a dark band rolling through
      d[o + 2] = Math.max(base * persp, 1.4 / Math.max(1, f.height));
      d[o + 3] = Math.atan2(V[i * 3 + 1], V[i * 3]);
      d[o + 4] = clamp(0.95 - z * 1.6, 0.35, 1);
      d[o + 5] = 0.5 + 0.5 * Math.sin(this.flap[i]);
    }
    const c = this.pal.colors.map(lin);
    this.pBg.use().f('uAspect', f.aspect).f('uTime', this.t).f('uHorizon', f.params.horizon ?? 0.5)
      .v3('uTop', c[0]).v3('uLow', c[1]).v3('uSun', c[2]).v3('uGround', c[4]);
    blit(gl, out);
    blendAlpha(gl);
    this.p.use().f('uAspect', f.aspect).v3('uBird', c[3]);
    this.inst.draw(N);
    blendOff(gl);
  }
  dispose() { this.inst.dispose(); }
}

export const murmuration: ArtworkDef = {
  id: 'murmuration',
  name: 'Murmuration',
  collection: 'Nature',
  blurb: 'Starlings at dusk. Every beat sends a wave through the flock; loudness draws it tight and fast.',
  palettes,
  roles: ['Sky high', 'Sky low', 'Sun', 'Birds', 'Ground'],
  tint: 2,
  controls: [
    { id: 'flock', label: 'Flock size', hint: 'How many starlings', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'cohesion', label: 'Cohesion', hint: 'How tightly they hold together', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'horizon', label: 'Horizon', hint: 'Height of the treeline', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.045, bloom: 0.05, vignette: 0.18, lift: [0.006, 0.005, 0.008], gain: [1, 0.99, 0.97], gamma: 1, saturation: 0.95 },
  ambientFps: 30,
  create: (ctx) => new Murmuration(ctx),
};
