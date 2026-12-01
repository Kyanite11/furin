// Wisp — luminous ribbons flying forward through 3D space while a chase camera
// banks behind them. Subtle depth motes stream past the lens so forward flight
// is unmistakable; loudness accelerates the flight, beats trigger sweeping arcs,
// and each ribbon glows with its slice of the spectrum.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { Instances, QUAD_VERT_HEAD } from './lib/gfx';
import { PRELUDE, type Program } from '../gl/core';
import { env, SPEC_N } from '../audio/features';
import { noise1 } from '../lib/rng';

const TAIL = 150;
const MOTES = 220;

const MOTE_V = QUAD_VERT_HEAD + `
out vec2 vL; out vec4 vC;
void main() {
  vec2 c = cornerOf(gl_VertexID);
  vL = c;
  vC = aB;
  gl_Position = toClip(aA.xy + c * aA.z);
}`;
const MOTE_F = PRELUDE.replace('in vec2 vUv;', 'in vec2 vL;\nin vec4 vC;') + `
void main() {
  float d = length(vL);
  float a = exp(-d * d * 4.5) * smoothstep(1.0, 0.5, d);
  fragColor = vec4(vC.rgb * vC.a * a, 1.0);
}`;

const palettes: Palette[] = [
  // background, wisp colors…
  { id: 'night', name: 'Night', colors: ['#05060b', '#ffb36b', '#8fd3ff', '#ff7aa2', '#c9f27a', '#b79bff'], dark: true },
  { id: 'gold', name: 'Gold', colors: ['#070604', '#ffd27a', '#ffb050', '#fff1cf', '#e98b4a', '#ffe7a8'], dark: true },
  { id: 'ice', name: 'Ice', colors: ['#03070c', '#cfefff', '#7fc6ff', '#a8b8ff', '#e8fbff', '#6fe3d6'], dark: true },
  { id: 'koi', name: 'Koi', colors: ['#080507', '#ff6a3d', '#ffe2c8', '#ff9b6a', '#ffffff', '#ff4d5e'], dark: true },
];

interface W {
  ox: number; oy: number; oz: number;
  vx: number; vy: number;
  tail: number[][]; // world [x, y, z, v]
  band: number;
  seed: number;
  swoop: number;
}

class Wisp extends FlowArt {
  private ws: W[] = [];
  private zHead = 0;
  private camPos = [0, 0, -2.8];
  private camLook = [0, 0, 1.2];
  private camRoll = 0;
  private kickPrev = 0;
  private sm = new Float32Array(SPEC_N);
  private pts: number[] = [];
  private motes: Instances;
  private pMote: Program;
  private mx = new Float32Array(MOTES);
  private my = new Float32Array(MOTES);
  private mz = new Float32Array(MOTES);
  constructor(ctx: ArtContext) {
    super(ctx, 'wisp', palettes[0], 32768);
    this.motes = new Instances(ctx.gl, MOTES, 2);
    this.pMote = ctx.program('wisp.mote', MOTE_F, MOTE_V);
    for (let i = 0; i < MOTES; i++) this.resetMote(i, Math.random() * 18);
  }
  // Smooth 3D winding flight corridor center at distance z
  private pathAt(z: number): [number, number] {
    const x = Math.sin(z * 0.16) * 2.1 + Math.cos(z * 0.073 + 1.1) * 1.4;
    const y = Math.cos(z * 0.13 + 0.6) * 1.35 + Math.sin(z * 0.061) * 0.95;
    return [x, y];
  }
  private resetMote(i: number, dz: number) {
    const z = this.zHead + dz;
    const [px, py] = this.pathAt(z);
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.7 + Math.random() * 3.8;
    this.mx[i] = px + Math.cos(ang) * rad;
    this.my[i] = py + Math.sin(ang) * rad;
    this.mz[i] = z;
  }
  private ensure(n: number) {
    while (this.ws.length < n) {
      const i = this.ws.length;
      const ang = i * 2.39996;
      const rad = 0.22 + 0.12 * (i % 3);
      const ox = Math.cos(ang) * rad;
      const oy = Math.sin(ang) * rad;
      const oz = (i - (n - 1) * 0.5) * 0.25;
      // Seed a short live tail right at the current flock zHead so newly added wisps appear immediately!
      const tail: number[][] = [];
      for (let s = 0; s < 16; s++) {
        const z = this.zHead + oz - s * 0.14;
        const [px, py] = this.pathAt(z);
        tail.push([px + ox, py + oy, z, 0.25]);
      }
      this.ws.push({
        ox, oy, oz, vx: 0, vy: 0, tail,
        band: [0.08, 0.48, 0.82, 0.28, 0.66][i % 5],
        seed: i * 13.7 + 1,
        swoop: 0,
      });
    }
    if (this.ws.length > n) this.ws.length = n;
  }
  protected warp(f: Frame): Warp {
    // subtle outward zoom echoes forward rush as trails soften behind the camera
    const speed = f.params.speed ?? 0.5;
    return {
      zoom: 1.012 + 0.024 * speed,
      rot: 0, dx: 0, dy: 0,
      flow: 0.004, flowScale: 2,
      keep: 0.003 + 0.032 * (f.params.trail ?? 0.5),
      soften: 0.18,
      glow: 0.2,
    };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const dt = Math.min(f.dt, 0.05) * f.motion;
    const count = Math.max(1, Math.min(5, Math.round(f.params.count ?? 3)));
    const form = Math.round(f.params.form ?? 0);
    this.ensure(count);
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.2);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;

    const speed = (1.6 + 2.8 * a.energyFast * lively) * (0.45 + 1.15 * (f.params.speed ?? 0.5));
    this.zHead += speed * dt;
    const t = this.t;

    // Advance wisps forward along the winding 3D corridor
    let fx = 0, fy = 0, fz = 0;
    this.ws.forEach((w, wi) => {
      const k = Math.min(SPEC_N - 1, Math.floor(w.band * SPEC_N));
      const v = (this.sm[k] + this.sm[Math.min(SPEC_N - 1, k + 1)]) * 0.5;
      if (kickHit && Math.random() < 0.65) w.swoop = 1;
      w.swoop *= Math.exp(-dt / 0.55);
      const s = w.seed;

      let tx = 0, ty = 0, leadZ = 0;
      if (form === 1) {
        // Ribbon Helix: intertwined corkscrew chasing forward
        const ang = t * (1.8 + 0.8 * a.energySlow) + (wi / count) * Math.PI * 2;
        const rad = 0.42 + 0.38 * v * lively + 0.18 * w.swoop;
        tx = Math.cos(ang) * rad;
        ty = Math.sin(ang) * rad;
        leadZ = (wi - (count - 1) * 0.5) * 0.3;
      } else if (form === 2) {
        // Slipstream: sleek parallel ribbons banking together with wave undulations
        const span = (wi - (count - 1) * 0.5) * 0.42;
        tx = span + Math.sin(t * 1.4 + s) * 0.18;
        ty = Math.sin(t * 2.1 + wi * 0.9) * (0.25 + 0.4 * v * lively) + w.swoop * 0.35;
        leadZ = -Math.abs(span) * 0.6;
      } else {
        // Free Flock (0) & Close Pursuit (3): organic weaving and beat swoops
        const spread = form === 3 ? 0.55 : 0.95;
        tx = ((noise1(t * 0.42 + s, 1) - 0.5) * 1.8 + Math.sin(t * 1.45 + s) * 0.45 + Math.sin(t * 3.8 + s) * w.swoop * 0.75) * spread;
        ty = ((noise1(t * 0.38 + s, 2) - 0.5) * 1.5 + Math.cos(t * 1.25 + s * 1.6) * 0.4 + Math.cos(t * 3.8 + s) * w.swoop * 0.75) * spread;
        leadZ = (Math.sin(t * 0.7 + s) * 0.45) + (v - 0.3) * 0.4;
      }

      // Smoothly velocity-damped calligraphic steering (eliminates jerky polygonal bends)
      const kSpring = 14.0;
      const kDamp = 6.2;
      w.vx += ((tx - w.ox) * kSpring - w.vx * kDamp) * dt;
      w.vy += ((ty - w.oy) * kSpring - w.vy * kDamp) * dt;
      w.ox += w.vx * dt;
      w.oy += w.vy * dt;
      w.oz += (leadZ - w.oz) * (1 - Math.exp(-dt * 3.0));

      const wz = this.zHead + w.oz;
      const [px, py] = this.pathAt(wz);
      const wx = px + w.ox;
      const wy = py + w.oy;

      w.tail.unshift([wx, wy, wz, v]);
      if (w.tail.length > TAIL) w.tail.length = TAIL;
      fx += wx; fy += wy; fz += wz;
    });

    fx /= count; fy /= count; fz /= count;

    // True 3D chase camera following behind the flock along the winding spline
    const follow = f.params.follow ?? 0.5;
    const chaseDist = 3.6 - 2.0 * follow; // 3.6 far steady .. 1.6 tight close pursuit
    const camZ = this.zHead - chaseDist;
    const [cpx, cpy] = this.pathAt(camZ);
    const [aheadX, aheadY] = this.pathAt(this.zHead + 1.2);
    // Lateral curvature creates natural banking roll into turns
    const [midX] = this.pathAt(camZ + 1.0);
    const targetRoll = Math.max(-0.55, Math.min(0.55, -(aheadX - 2 * midX + cpx) * (0.28 + 0.55 * follow)));
    const camSmooth = 1 - Math.exp(-dt * (2.2 + 3.2 * follow));

    const goalCamX = cpx + (fx - cpx) * (0.18 + 0.35 * follow);
    const goalCamY = cpy + (fy - cpy) * (0.18 + 0.35 * follow) + 0.14 * (1 - follow);
    this.camPos[0] += (goalCamX - this.camPos[0]) * camSmooth;
    this.camPos[1] += (goalCamY - this.camPos[1]) * camSmooth;
    this.camPos[2] = camZ;

    const goalLookX = fx * 0.65 + aheadX * 0.35;
    const goalLookY = fy * 0.65 + aheadY * 0.35;
    const goalLookZ = fz + 1.4;
    this.camLook[0] += (goalLookX - this.camLook[0]) * camSmooth;
    this.camLook[1] += (goalLookY - this.camLook[1]) * camSmooth;
    this.camLook[2] = goalLookZ;
    this.camRoll += (targetRoll - this.camRoll) * camSmooth;

    // Orthonormal 3D camera basis (forward, right, up with banking roll)
    let fwdX = this.camLook[0] - this.camPos[0];
    let fwdY = this.camLook[1] - this.camPos[1];
    let fwdZ = this.camLook[2] - this.camPos[2];
    const fLen = Math.hypot(fwdX, fwdY, fwdZ) || 1;
    fwdX /= fLen; fwdY /= fLen; fwdZ /= fLen;

    // right = normalize(cross(worldUp, fwd)) -> using (0,1,0)
    let rX = fwdZ, rY = 0, rZ = -fwdX;
    const rLen = Math.hypot(rX, rY, rZ) || 1;
    rX /= rLen; rZ /= rLen;
    // up = cross(fwd, right)
    const uX = fwdY * rZ - fwdZ * rY;
    const uY = fwdZ * rX - fwdX * rZ;
    const uZ = fwdX * rY - fwdY * rX;

    const cr = Math.cos(this.camRoll), sr = Math.sin(this.camRoll);
    const A = this.aspect;
    const fov = 0.82 + 0.28 * follow;

    const project = (wx: number, wy: number, wz: number): [number, number, number] => {
      const dx = wx - this.camPos[0], dy = wy - this.camPos[1], dz = wz - this.camPos[2];
      const cz = dx * fwdX + dy * fwdY + dz * fwdZ;
      if (cz <= 0.15) return [0, 0, cz];
      const cx0 = dx * rX + dy * rY + dz * rZ;
      const cy0 = dx * uX + dy * uY + dz * uZ;
      const cx = (cx0 * cr - cy0 * sr) / cz * fov;
      const cy = (cx0 * sr + cy0 * cr) / cz * fov;
      return [A / 2 + cx, 0.5 + cy, cz];
    };

    // 1. Subtle 3D atmospheric depth motes streaming past the lens for unmistakable forward flight
    const md = this.motes.data;
    const cMote = this.col(2);
    let mCount = 0;
    const moteN = Math.round(MOTES * (f.params.motes ?? 1));
    for (let i = 0; i < moteN; i++) {
      if (this.mz[i] < this.camPos[2] + 0.25) this.resetMote(i, 12 + Math.random() * 8);
      const [sx, sy, cz] = project(this.mx[i], this.my[i], this.mz[i]);
      if (cz <= 0.35 || cz > 19 || sx < -0.1 || sx > A + 0.1 || sy < -0.1 || sy > 1.1) continue;
      const fade = Math.min(1, (cz - 0.35) / 1.4) * Math.max(0, 1 - cz / 19);
      const sz = Math.min(0.011, 0.015 / cz);
      const o = mCount * 8;
      md[o] = sx; md[o + 1] = sy; md[o + 2] = sz; md[o + 3] = 0;
      md[o + 4] = cMote[0]; md[o + 5] = cMote[1]; md[o + 6] = cMote[2]; md[o + 7] = fade * (0.14 + 0.14 * a.energySlow);
      mCount++;
    }
    if (mCount > 0) {
      this.pMote.use().f('uAspect', A);
      this.motes.draw(mCount);
    }

    // 2. Delicate Catmull-Rom subdivided silk ribbons (mathematically C1 smooth, zero blockiness)
    const glowAmt = 3.5 + 6.5 * (f.params.glow ?? 0.5);
    const catmull = (p0: number, p1: number, p2: number, p3: number, t: number) => {
      const t2 = t * t, t3 = t2 * t;
      return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    };
    const SUB = 3;
    this.ws.forEach((w, wi) => {
      const tl = w.tail;
      const nT = tl.length;
      if (nT < 4) return;
      const pts = this.pts;
      pts.length = 0;
      const totalSub = (nT - 1) * SUB;
      for (let i = 0; i < nT - 1; i++) {
        const q0 = tl[Math.max(0, i - 1)];
        const q1 = tl[i];
        const q2 = tl[i + 1];
        const q3 = tl[Math.min(nT - 1, i + 2)];
        const steps = i === nT - 2 ? SUB + 1 : SUB;
        for (let s = 0; s < steps; s++) {
          const u = s / SUB;
          const wx = catmull(q0[0], q1[0], q2[0], q3[0], u);
          const wy = catmull(q0[1], q1[1], q2[1], q3[1], u);
          const wz = catmull(q0[2], q1[2], q2[2], q3[2], u);
          const wv = q1[3] + (q2[3] - q1[3]) * u;
          const [sx, sy, cz] = project(wx, wy, wz);
          if (cz < 0.32) continue;
          const near = Math.min(1, (cz - 0.32) / 0.85);
          const frac = (i * SUB + s) / totalSub;
          const fade = 1 - frac;
          // Graceful calligraphic taper: pointed leading tip, slender silk body, gossamer tail
          const tipTaper = Math.sin(Math.min(1, frac * 18) * Math.PI * 0.5);
          const width = Math.min(0.0052, (0.0014 + 0.0036 * wv * lively) / cz);
          pts.push(sx, sy, Math.max(this.px * 0.65, width * (0.2 + 0.8 * fade) * (0.55 + 0.45 * tipTaper)), fade * fade * near * (0.5 + 0.9 * wv));
        }
      }
      if (pts.length < 8) return;
      const cA = this.col(1 + (wi % 5));
      const cB = this.col(1 + ((wi + 1) % 5));
      this.line(pts, cA, cB, 0.82, glowAmt, 0.65);
    });
  }
  dispose() {
    super.dispose();
    this.motes.dispose();
  }
}

export const wisp: ArtworkDef = {
  id: 'wisp',
  name: 'Wisp',
  collection: 'Line',
  blurb: 'Luminous ribbons racing forward through 3D space as a chase camera banks behind them. Loudness drives speed, beats spark swoops.',
  palettes,
  roles: ['Background', 'Wisp 1', 'Wisp 2', 'Wisp 3', 'Wisp 4', 'Wisp 5'],
  tint: 1,
  controls: [
    { id: 'form', label: 'Formation', hint: 'Flight pattern of the ribbons', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Free flock', 'Helix', 'Slipstream', 'Pursuit'][Math.round(v)] ?? '' },
    { id: 'count', label: 'Wisps', hint: 'How many ribbons fly together', min: 1, max: 5, step: 1, default: 3, format: (v) => String(Math.round(v)) },
    { id: 'speed', label: 'Speed', hint: 'How fast the ribbons fly forward', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'glow', label: 'Glow', hint: 'How wide their light spreads', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'How long their light lingers behind', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'motes', label: 'Particles', hint: 'The specks of light streaming past you. Down to none for clean wisps', min: 0, max: 1, step: 0.01, default: 1 },
    { id: 'follow', label: 'Chase', hint: 'Far and steady, or tight banking pursuit right behind them', min: 0, max: 1, step: 0.01, default: 0.55, group: 'camera' },
  ],
  finish: { grain: 0.045, bloom: 0.12, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Wisp(ctx),
  variants: [
    { name: 'Chase Trio', params: { form: 0, count: 3, follow: 0.55, speed: 0.5, glow: 0.5, trail: 0.5 }, palette: 'night' },
    { name: 'Solo Ribbon', params: { form: 0, count: 1, follow: 0.7, glow: 0.85, trail: 0.7 }, palette: 'gold' },
    { name: 'Double Helix', params: { form: 1, count: 2, follow: 0.65, speed: 0.6, glow: 0.6, trail: 0.55 }, palette: 'koi' },
    { name: 'Swarm Flock', params: { form: 0, count: 5, follow: 0.35, speed: 0.75, glow: 0.38, trail: 0.45 }, palette: 'ice' },
    { name: 'Slipstream', params: { form: 2, count: 4, follow: 0.85, speed: 0.7, glow: 0.5, trail: 0.4 }, palette: 'night' },
  ],
};
