// Bounce — one to three spheres drawn only as horizontal slices, drifting and
// bouncing off the edges of the frame. Each slice is a band of the music,
// bass at the bottom of the ball and treble at the top: it swells outward and
// ripples as its band plays. A beat gives every ball a small kick.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const SLICES = 22;
const SEG = 96;

const palettes: Palette[] = [
  // background, ball 1, ball 2, ball 3
  { id: 'paper', name: 'Night print', colors: ['#0d0c0b', '#f1e4c8', '#ff7a4a', '#8fd0ff'], dark: true },
  { id: 'deco', name: 'Deco', colors: ['#1a2633', '#f4d58c', '#e4482d', '#f3ecdd'], dark: true },
  { id: 'mint', name: 'Mint', colors: ['#05100d', '#9ff5d2', '#e8fff6', '#4fc7a8'], dark: true },
  { id: 'rose', name: 'Rose', colors: ['#0d080b', '#ffb3c7', '#ffd9a8', '#c79bff'], dark: true },
];

interface Ball { x: number; y: number; vx: number; vy: number; spin: number; lv: Float32Array }

class Bounce extends FlowArt {
  private balls: Ball[] = [];
  private kickPrev = 0;
  private pts: number[] = [];
  constructor(ctx: ArtContext) { super(ctx, 'bounce', palettes[0], 32768); }
  protected warp(f: Frame): Warp {
    // a short echo of each ball's path, like a long exposure
    return { zoom: 1, rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1, keep: 0.00005 + 0.01 * Math.pow(f.params.trail ?? 0.2, 2), soften: 0.1 };
  }
  private ensure(n: number) {
    while (this.balls.length < n) {
      const i = this.balls.length;
      const ang = 0.7 + i * 2.1;
      this.balls.push({ x: this.aspect * (0.3 + 0.2 * i), y: 0.4 + 0.15 * i, vx: Math.cos(ang) * 0.11, vy: Math.sin(ang) * 0.09, spin: i, lv: new Float32Array(SLICES) });
    }
    this.balls.length = n;
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const n = Math.round(f.params.count ?? 2);
    this.ensure(n);
    const dt = Math.min(f.dt, 0.05) * f.motion;
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    const R = (0.12 + 0.1 * (f.params.size ?? 0.5)) * (n === 1 ? 1.5 : n === 2 ? 1.1 : 0.9);
    const speed = (0.6 + 1.2 * a.energySlow * lively) * (0.4 + (f.params.speed ?? 0.5) * 1.2);
    const A = this.aspect;
    this.balls.forEach((b, bi) => {
      // each ball listens to the music with a slight delay of its own, so they differ
      for (let s = 0; s < SLICES; s++) {
        const u = s / (SLICES - 1);
        const k = Math.min(SPEC_N - 2, Math.floor(u * (SPEC_N - 2)));
        const v = (a.spectrum[k] + a.spectrum[k + 1]) * 0.5;
        b.lv[s] = env(b.lv[s], v, f.realDt, 0.03 + bi * 0.02, 0.2);
      }
      if (kickHit) { const m = Math.hypot(b.vx, b.vy) || 1; b.vx += (b.vx / m) * 0.05 * lively; b.vy += (b.vy / m) * 0.05 * lively; }
      // keep a steady cruising speed; kicks fade back into it
      const m = Math.hypot(b.vx, b.vy) || 1, want = 0.1 * speed;
      b.vx += (b.vx / m * want - b.vx) * dt * 0.8; b.vy += (b.vy / m * want - b.vy) * dt * 0.8;
      b.x += b.vx * dt; b.y += b.vy * dt;
      const rr = R * 1.15;
      if (b.x < rr) { b.x = rr; b.vx = Math.abs(b.vx); }
      if (b.x > A - rr) { b.x = A - rr; b.vx = -Math.abs(b.vx); }
      if (b.y < rr) { b.y = rr; b.vy = Math.abs(b.vy); }
      if (b.y > 1 - rr) { b.y = 1 - rr; b.vy = -Math.abs(b.vy); }
      b.spin += dt * (0.3 + 0.6 * a.energyFast);
    });
    // gentle collisions between balls
    for (let i = 0; i < this.balls.length; i++) for (let j = i + 1; j < this.balls.length; j++) {
      const p = this.balls[i], q = this.balls[j];
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), min = R * 2.2;
      if (d < min && d > 1e-4) {
        const nx = dx / d, ny = dy / d, push = (min - d) * 0.5;
        p.x -= nx * push; p.y -= ny * push; q.x += nx * push; q.y += ny * push;
        const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (rel < 0) { p.vx += rel * nx; p.vy += rel * ny; q.vx -= rel * nx; q.vy -= rel * ny; }
      }
    }
    const tilt = 0.35;
    this.balls.forEach((b, bi) => {
      const c = this.col(1 + (bi % 3));
      for (let s = 0; s < SLICES; s++) {
        const u = (s + 0.5) / SLICES;
        const lat = -Math.PI / 2 + u * Math.PI;
        const v = b.lv[s];
        const swell = 1 + 0.28 * v * v * lively;
        const r = Math.cos(lat) * R * swell;
        const y0 = b.y + Math.sin(lat) * R * Math.cos(tilt);
        const pts = this.pts;
        pts.length = 0;
        for (let i = 0; i <= SEG; i++) {
          const th = (i / SEG) * Math.PI * 2;
          // a ripple runs around the slice as its band plays
          const rip = 1 + 0.06 * v * Math.sin(th * (3 + (s % 4)) + b.spin * 3);
          const x = b.x + Math.cos(th + b.spin) * r * rip;
          const z = Math.sin(th + b.spin);
          const y = y0 + z * r * Math.sin(tilt) * rip;
          // the far side of each slice is dimmer, so the ball reads as round
          pts.push(x, y, this.px * (0.8 + 0.6 * v), 0.12 + 0.88 * Math.pow(0.5 - 0.5 * z, 1.5));
        }
        this.line(pts, c, c, 0.22 + 0.6 * v, 1.6, 0);
      }
    });
  }
}

export const bounce: ArtworkDef = {
  id: 'bounce',
  name: 'Bounce',
  collection: 'Signal',
  blurb: 'Spheres of horizontal slices bouncing off the edges. Each slice is a band, bass at the bottom, treble at the top; beats give them a kick.',
  palettes,
  roles: ['Background', 'Ball 1', 'Ball 2', 'Ball 3'],
  tint: 1,
  controls: [
    { id: 'count', label: 'Balls', hint: 'How many balls bounce around', min: 1, max: 3, step: 1, default: 2, format: (v) => String(Math.round(v)) },
    { id: 'size', label: 'Size', hint: 'Size of the balls', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'speed', label: 'Speed', hint: 'How fast they travel', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'trail', label: 'Trail', hint: 'A faint echo of their path', min: 0, max: 1, step: 0.01, default: 0.2 },
  ],
  finish: { grain: 0.05, bloom: 0.08, vignette: 0.2, lift: [0.003, 0.003, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Bounce(ctx),
  variants: [
    { name: 'Pair', params: { count: 2 }, palette: 'paper' },
    { name: 'Solo', params: { count: 1, size: 0.7, trail: 0.15 }, palette: 'mint' },
    { name: 'Trio', params: { count: 3, speed: 0.7, trail: 0.6 }, palette: 'deco' },
    { name: 'Long exposure', params: { count: 2, trail: 0.95, speed: 0.4 }, palette: 'rose' },
  ],
};
