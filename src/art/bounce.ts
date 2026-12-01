// Bounce — rotating 3D spheres of luminous slices drifting and colliding cleanly
// with the frame edges and with each other. Each slice is a band of the music
// (bass at the south pole, treble at the north). Collisions transfer spin and
// spark music-reactive harmonic ripples at the exact point of contact.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const SLICES = 20;
const SEG = 72;

const palettes: Palette[] = [
  // background, ball 1, ball 2, ball 3
  { id: 'paper', name: 'Night print', colors: ['#0d0c0b', '#f1e4c8', '#ff7a4a', '#8fd0ff'], dark: true },
  { id: 'deco', name: 'Deco', colors: ['#1a2633', '#f4d58c', '#e4482d', '#f3ecdd'], dark: true },
  { id: 'mint', name: 'Mint', colors: ['#05100d', '#9ff5d2', '#e8fff6', '#4fc7a8'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#0d080b', '#ffb3c7', '#ffd9a8', '#c79bff'], dark: true },
];

interface Ball {
  x: number; y: number;
  vx: number; vy: number;
  rx: number; ry: number; rz: number;      // 3D rotation angles
  vrx: number; vry: number; vrz: number;   // 3D angular velocities
  flash: number;                           // brief localized rim shimmer on impact
  lv: Float32Array;
}

interface Impact {
  x: number; y: number;
  nx: number; ny: number;
  age: number;
  life: number;
  strength: number;
  wall: boolean;
  col: number[];
}

class Bounce extends FlowArt {
  private balls: Ball[] = [];
  private impacts: Impact[] = [];
  private kickPrev = 0;
  private pts: number[] = [];
  constructor(ctx: ArtContext) { super(ctx, 'bounce', palettes[0], 49152); }
  protected warp(f: Frame): Warp {
    // a short echo of each ball's path, like a long exposure
    return {
      zoom: 1, rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1,
      keep: 0.00008 + 0.015 * Math.pow(f.params.trail ?? 0.25, 2),
      soften: 0.12,
      glow: 0.18,
    };
  }
  private ensure(n: number) {
    while (this.balls.length < n) {
      const i = this.balls.length;
      const ang = 0.65 + i * 2.15;
      this.balls.push({
        x: this.aspect * (0.28 + 0.22 * i),
        y: 0.35 + 0.18 * i,
        vx: Math.cos(ang) * 0.14,
        vy: Math.sin(ang) * 0.12,
        rx: 0.4 + i * 0.7,
        ry: i * 1.1,
        rz: 0.2 - i * 0.35,
        vrx: 0.45 * (i % 2 ? 1 : -1),
        vry: 0.75 + i * 0.2,
        vrz: 0.25 * (i % 2 ? -1 : 1),
        flash: 0,
        lv: new Float32Array(SLICES),
      });
    }
    this.balls.length = n;
  }
  private spawnImpact(x: number, y: number, nx: number, ny: number, strength: number, wall: boolean, col: number[]) {
    if (this.impacts.length >= 16) this.impacts.shift();
    this.impacts.push({ x, y, nx, ny, age: 0, life: wall ? 0.55 : 0.75, strength: Math.min(1.6, strength), wall, col });
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const n = Math.round(f.params.count ?? 2);
    this.ensure(n);
    const dt = Math.min(f.dt, 0.05) * f.motion;
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    // the camera's zoom (wheel or slider) and the drift's slow breath scale the spheres in their box
    const zoomK = (0.72 + 0.6 * (f.params.zoom ?? 0.5)) * (f.orbit.zoom ?? 1);
    const R = (0.115 + 0.095 * (f.params.size ?? 0.3)) * (n === 1 ? 1.45 : n === 2 ? 1.08 : 0.88) * zoomK;
    const speed = (0.75 + 1.35 * a.energySlow * lively) * (0.45 + (f.params.speed ?? 0.5) * 1.25);
    const impactAmt = f.params.impact ?? 0.1;
    const A = this.aspect;

    // 1. Update ball motion, 3D tumble rotation, and exact edge contact
    this.balls.forEach((b, bi) => {
      for (let s = 0; s < SLICES; s++) {
        const u = s / (SLICES - 1);
        const k = Math.min(SPEC_N - 2, Math.floor(u * (SPEC_N - 2)));
        const v = (a.spectrum[k] + a.spectrum[k + 1]) * 0.5;
        b.lv[s] = env(b.lv[s], v, f.realDt, 0.03 + bi * 0.015, 0.2);
      }
      if (kickHit) {
        const m = Math.hypot(b.vx, b.vy) || 1;
        b.vx += (b.vx / m) * 0.065 * lively;
        b.vy += (b.vy / m) * 0.065 * lively;
        b.vrx += (Math.random() - 0.5) * 0.7 * lively;
        b.vry += (Math.random() - 0.5) * 0.9 * lively;
      }
      const m = Math.hypot(b.vx, b.vy) || 1;
      const want = 0.13 * speed;
      b.vx += ((b.vx / m) * want - b.vx) * dt * 0.9;
      b.vy += ((b.vy / m) * want - b.vy) * dt * 0.9;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Exact visual edge contact (no artificial gap!)
      const edgeR = R * 1.01;
      const col = this.col(1 + (bi % 3));
      const energyBoost = 0.55 + 0.95 * a.energyFast * lively;
      if (b.x < edgeR) {
        b.x = edgeR; b.vx = Math.abs(b.vx);
        b.vrz += b.vy * 3.5; b.vry += 0.9; b.flash = 0.85;
        this.spawnImpact(0.002, b.y, 1, 0, Math.abs(b.vx) * 4.5 * energyBoost, true, col);
      } else if (b.x > A - edgeR) {
        b.x = A - edgeR; b.vx = -Math.abs(b.vx);
        b.vrz -= b.vy * 3.5; b.vry -= 0.9; b.flash = 0.85;
        this.spawnImpact(A - 0.002, b.y, -1, 0, Math.abs(b.vx) * 4.5 * energyBoost, true, col);
      }
      if (b.y < edgeR) {
        b.y = edgeR; b.vy = Math.abs(b.vy);
        b.vrx += 0.95; b.vrz -= b.vx * 3.5; b.flash = 0.85;
        this.spawnImpact(b.x, 0.002, 0, 1, Math.abs(b.vy) * 4.5 * energyBoost, true, col);
      } else if (b.y > 1 - edgeR) {
        b.y = 1 - edgeR; b.vy = -Math.abs(b.vy);
        b.vrx -= 0.95; b.vrz += b.vx * 3.5; b.flash = 0.85;
        this.spawnImpact(b.x, 0.998, 0, -1, Math.abs(b.vy) * 4.5 * energyBoost, true, col);
      }

      // Smoothly damp high collision spin back toward natural rolling tumble
      const baseSpin = 0.45 + 0.85 * a.energyFast;
      b.vrx += (b.vy * 2.4 - b.vrx) * dt * 0.65;
      b.vry += (Math.sign(b.vry || 1) * baseSpin - b.vry) * dt * 0.55;
      b.vrz += (-b.vx * 1.8 - b.vrz) * dt * 0.75;
      b.rx += b.vrx * dt;
      b.ry += b.vry * dt;
      b.rz += b.vrz * dt;
      b.flash *= Math.exp(-dt * 5.5);
    });

    // 2. True surface-to-surface ball collisions with spin exchange & harmonic impact ripples
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const p = this.balls[i], q = this.balls[j];
        const dx = q.x - p.x, dy = q.y - p.y;
        const d = Math.hypot(dx, dy);
        const min = R * 2.02; // true contact at the sphere surface
        if (d < min && d > 1e-4) {
          const nx = dx / d, ny = dy / d;
          const push = (min - d) * 0.5;
          p.x -= nx * push; p.y -= ny * push;
          q.x += nx * push; q.y += ny * push;
          const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
          if (rel < 0) {
            // Elastic impulse + slight lively bounce boost
            const jImp = rel * (1.02 + 0.08 * a.energyFast);
            p.vx += jImp * nx; p.vy += jImp * ny;
            q.vx -= jImp * nx; q.vy -= jImp * ny;
            // Tangential spin transfer on glance
            const tang = (q.vx - p.vx) * -ny + (q.vy - p.vy) * nx;
            p.vrz += tang * 3.8; q.vrz -= tang * 3.8;
            p.vrx += ny * -rel * 4.0; q.vrx -= ny * -rel * 4.0;
            p.vry += nx * -rel * 4.5; q.vry -= nx * -rel * 4.5;
            p.flash = 1; q.flash = 1;
            const c1 = this.col(1 + (i % 3)), c2 = this.col(1 + (j % 3));
            const mixC = [0.5 * (c1[0] + c2[0]), 0.5 * (c1[1] + c2[1]), 0.5 * (c1[2] + c2[2])];
            const hitStr = (0.55 + Math.abs(rel) * 5.0) * (0.65 + 0.9 * a.energyFast * lively);
            this.spawnImpact(p.x + nx * R, p.y + ny * R, nx, ny, hitStr, false, mixC);
          }
        }
      }
    }

    // 3. Draw music-reactive harmonic collision rings & contact arcs (scaled by Impact control)
    if (impactAmt > 0.02) {
      for (let idx = this.impacts.length - 1; idx >= 0; idx--) {
        const imp = this.impacts[idx];
        imp.age += dt;
        if (imp.age >= imp.life) { this.impacts.splice(idx, 1); continue; }
        const u = imp.age / imp.life;
        const ease = 1 - Math.pow(1 - u, 3);
        const fade = (1 - u) * (1 - u) * imp.strength * (0.35 + 1.15 * impactAmt);
        const baseR = (0.015 + ease * (imp.wall ? 0.14 : 0.24) * (0.4 + 1.2 * impactAmt)) * (0.85 + 0.45 * a.energyFast * lively);
        const pts = this.pts;
        pts.length = 0;
        const steps = 48;
        if (imp.wall) {
          const baseAng = Math.atan2(imp.ny, imp.nx);
          for (let k = 0; k <= steps; k++) {
            const frac = k / steps - 0.5;
            const th = baseAng + frac * Math.PI * 0.96;
            const specV = a.spectrum[Math.min(SPEC_N - 1, Math.floor(Math.abs(frac * 2) * 32))];
            const rr = baseR * (1 + 0.18 * specV * Math.sin(frac * 18 + imp.age * 16));
            const arcFade = Math.cos(frac * Math.PI);
            pts.push(imp.x + Math.cos(th) * rr, imp.y + Math.sin(th) * rr, this.px * (1.5 - 0.85 * u), fade * arcFade * 0.9);
          }
        } else {
          for (let k = 0; k <= steps; k++) {
            const th = (k / steps) * Math.PI * 2;
            const specV = a.spectrum[Math.min(SPEC_N - 1, Math.floor((k / steps) * 40))];
            const rr = baseR * (1 + 0.22 * specV * Math.sin(th * 6 + imp.age * 14));
            pts.push(imp.x + Math.cos(th) * rr, imp.y + Math.sin(th) * rr, this.px * (1.9 - 1.1 * u), fade);
          }
        }
        this.line(pts, imp.col, [1, 0.96, 0.9], 0.78, 4.8, 0.5);
      }
    } else {
      this.impacts.length = 0;
    }

    // 4. Render truly 3D-rotated spheres with vivid, unmistakable spectrum sculpting
    this.balls.forEach((b, bi) => {
      const c = this.col(1 + (bi % 3));
      const cHi = this.col(1 + ((bi + 1) % 3));
      const cx = Math.cos(b.rx), sx = Math.sin(b.rx);
      const cy = Math.cos(b.ry), sy = Math.sin(b.ry);
      const cz = Math.cos(b.rz), sz = Math.sin(b.rz);
      const rot = (x: number, y: number, z: number): [number, number, number] => {
        const x1 = x * cy + z * sy;
        const z1 = -x * sy + z * cy;
        const y2 = y * cx - z1 * sx;
        const z2 = y * sx + z1 * cx;
        const x3 = x1 * cz - y2 * sz;
        const y3 = x1 * sz + y2 * cz;
        return [x3, y3, z2];
      };

      for (let s = 0; s < SLICES; s++) {
        const u = (s + 0.5) / SLICES;
        const lat = -Math.PI / 2 + u * Math.PI;
        const v = b.lv[s];
        // Sculptural music reactivity: each slice breathes outward dramatically with its own frequency band
        const swell = 1 + 0.44 * v * (0.4 + 0.6 * v) * lively;
        const rSlice = Math.cos(lat) * R * swell;
        const yLat = Math.sin(lat) * R * (1 + 0.08 * a.kick * lively);
        const pts = this.pts;
        pts.length = 0;
        for (let i = 0; i <= SEG; i++) {
          const th = (i / SEG) * Math.PI * 2;
          const wave = 1 + 0.11 * v * lively * Math.sin(th * (3 + (s % 5)) + b.ry * 3.0);
          const lx = Math.cos(th) * rSlice * wave;
          const lz = Math.sin(th) * rSlice * wave;
          const [wx, wy, wz] = rot(lx, yLat, lz);
          const zn = Math.max(-1, Math.min(1, wz / Math.max(R * 1.45, 1e-4)));
          const front = Math.pow(0.5 + 0.5 * zn, 1.35);
          pts.push(b.x + wx, b.y + wy, this.px * (0.85 + 1.35 * v + 0.5 * b.flash), (0.14 + 0.86 * front) * (0.55 + 1.15 * v + 0.4 * b.flash));
        }
        const sliceCol = [
          c[0] + (cHi[0] - c[0]) * v * 0.45,
          c[1] + (cHi[1] - c[1]) * v * 0.45,
          c[2] + (cHi[2] - c[2]) * v * 0.45,
        ];
        this.line(pts, sliceCol, sliceCol, 0.2 + 0.85 * v + 0.2 * b.flash, 1.8 + 2.2 * v, 0);
      }
    });
  }
}

export const bounce: ArtworkDef = {
  id: 'bounce',
  name: 'Bounce',
  collection: 'Form',
  blurb: 'Rotating 3D spheres of spectrum slices colliding with the frame and each other, sparking harmonic ripples on every impact.',
  palettes,
  roles: ['Background', 'Ball 1', 'Ball 2', 'Ball 3'],
  tint: 1,
  controls: [
    { id: 'count', label: 'Balls', hint: 'How many spheres bounce and collide', min: 1, max: 3, step: 1, default: 2, format: (v) => String(Math.round(v)) },
    { id: 'size', label: 'Size', hint: 'Size of the spheres', min: 0, max: 1, step: 0.01, default: 0.3 },
    { id: 'speed', label: 'Speed', hint: 'How fast they travel and spin', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'impact', label: 'Impact', hint: 'Strength and scale of collision shockwave ripples', min: 0, max: 1, step: 0.01, default: 0.1 },
    { id: 'trail', label: 'Trail', hint: 'Long-exposure light echo behind the spheres', min: 0, max: 1, step: 0.01, default: 0.25 },
    { id: 'zoom', label: 'Zoom', hint: 'Closer or further from the spheres', min: 0, max: 1, step: 0.01, default: 0.5, group: 'camera' },
  ],
  finish: { grain: 0.05, bloom: 0.08, vignette: 0.2, lift: [0.003, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Bounce(ctx),
  drift: 0.4,
  variants: [
    { name: 'Colliding Pair', params: { count: 2, size: 0.3, speed: 0.5, impact: 0.1, trail: 0.25 }, palette: 'paper' },
    { name: 'Solo Globe', params: { count: 1, size: 0.55, speed: 0.45, impact: 0.12, trail: 0.15 }, palette: 'mint' },
    { name: 'Ricochet Trio', params: { count: 3, size: 0.3, speed: 0.72, impact: 0.28, trail: 0.5 }, palette: 'deco' },
    { name: 'Long Exposure', params: { count: 2, size: 0.32, speed: 0.45, impact: 0.15, trail: 0.9 }, palette: 'rose' },
  ],
};
