// Orb — a sculptural kinetic wireframe sphere in four distinct 3D forms:
// Classic Globe (latitude spectrum rings + orbiting equatorial halo),
// Gyroscope (counter-rotating nested 3D armillary shells), Spiral Shell
// (continuous pole-to-pole glowing helix), and Harmonic Torus.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const RINGS = 26;
const SEG = 120;
const MER = 12;

const palettes: Palette[] = [
  // background, south (bass), north (treble)
  { id: 'orchid', name: 'Orchid', colors: ['#09060b', '#c77dff', '#ffd6f0'], dark: true },
  { id: 'ember', name: 'Ember', colors: ['#0a0708', '#ff8a5c', '#ffe7c2'], dark: true },
  { id: 'glacier', name: 'Glacier', colors: ['#04070b', '#58a6ff', '#e9f6ff'], dark: true },
  { id: 'gold', name: 'Gold', colors: ['#080705', '#c9a24a', '#fff4d1'], dark: true },
];

class Orb extends FlowArt {
  private lv = new Float32Array(RINGS);
  private yaw = 0;
  private waves: number[] = [];
  private kickPrev = 0;
  private pts: number[] = [];
  constructor(ctx: ArtContext) { super(ctx, 'orb', palettes[0], 32768); }
  protected warp(f: Frame): Warp {
    return {
      zoom: 1.015, rot: 0.018, dx: 0, dy: 0, flow: 0.004, flowScale: 2,
      keep: 0.0003 + 0.008 * (f.params.trail ?? 0.4),
      soften: 0.18,
      glow: 0.2,
    };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1);
      const k = Math.min(SPEC_N - 2, Math.floor(u * (SPEC_N - 2)));
      const v = (a.spectrum[k] + a.spectrum[k + 1]) * 0.5;
      this.lv[i] = env(this.lv[i], v, f.realDt, 0.04, 0.2);
    }
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit && this.waves.length < 4) this.waves.push(0);
    this.waves = this.waves.map((w) => w + f.dt * 1.3).filter((w) => w < 1.3);

    this.yaw += f.dt * (0.14 + 0.38 * a.energySlow * lively) * f.motion;
    // the viewer can turn the globe by dragging
    const yawV = this.yaw + f.orbit.yaw;
    const tilt = 0.36 + 0.12 * Math.sin(this.t * 0.12) + f.orbit.pitch;
    const ct = Math.cos(tilt), stl = Math.sin(tilt);
    const cy = Math.cos(yawV), sy = Math.sin(yawV);
    const cx0 = this.aspect / 2, cy0 = 0.5;
    const R = 0.29 * (f.params.size ?? 1) * (f.orbit.zoom ?? 1);
    const amt = 0.28 * lively;
    const form = Math.round(f.params.form ?? 0);

    const project = (x: number, y: number, z: number, yawOff = 0, tiltOff = 0): [number, number, number] => {
      const cy1 = yawOff ? Math.cos(yawV + yawOff) : cy;
      const sy1 = yawOff ? Math.sin(yawV + yawOff) : sy;
      const ct1 = tiltOff ? Math.cos(tilt + tiltOff) : ct;
      const st1 = tiltOff ? Math.sin(tilt + tiltOff) : stl;
      const x1 = x * cy1 + z * sy1, z1 = -x * sy1 + z * cy1;
      const y2 = y * ct1 - z1 * st1, z2 = y * st1 + z1 * ct1;
      const persp = 3.2 / (3.2 - z2);
      return [cx0 + x1 * R * persp, cy0 + y2 * R * persp, z2];
    };

    const radius = (fi: number, phi: number) => {
      const i0 = Math.max(0, Math.min(RINGS - 1, Math.floor(fi))), i1 = Math.min(RINGS - 1, i0 + 1), t = fi - i0;
      const v = this.lv[i0] * (1 - t) + this.lv[i1] * t;
      const u = fi / (RINGS - 1);
      let w = 0;
      for (const wv of this.waves) { const d = u - wv; w += Math.exp(-d * d * 120) * (1 - wv / 1.3); }
      const ripple = 0.55 + 0.45 * Math.sin(phi * (3 + Math.round(u * 5)) + this.t * (1.5 + 3 * u));
      return 1 + amt * v * v * ripple + 0.1 * w;
    };

    const lo = this.col(1), hi = this.col(2);
    const hw = this.px * 1.1;

    if (form === 1) {
      // 1: GYROSCOPE — three counter-rotating nested 3D armillary cages driven by bass, mids, treble
      const shells = [
        { rad: 0.46, rings: 9, yaw: this.yaw * 1.6, tilt: 0.4 + Math.sin(this.t * 0.4) * 0.5, loIdx: 0, hiIdx: 8, col: lo },
        { rad: 0.82, rings: 12, yaw: -this.yaw * 1.1, tilt: -0.5 + Math.cos(this.t * 0.3) * 0.45, loIdx: 8, hiIdx: 17, col: lo.map((v, k) => (v + hi[k]) * 0.5) },
        { rad: 1.18, rings: 10, yaw: this.yaw * 0.65, tilt: 0.9 + Math.sin(this.t * 0.22) * 0.4, loIdx: 17, hiIdx: 25, col: hi },
      ];
      for (const sh of shells) {
        for (let i = 0; i < sh.rings; i++) {
          const u = i / (sh.rings - 1);
          const lat = -Math.PI * 0.44 + u * Math.PI * 0.88;
          const li = Math.min(RINGS - 1, Math.round(sh.loIdx + u * (sh.hiIdx - sh.loIdx)));
          const v = this.lv[li];
          const r = sh.rad * (1 + amt * 0.9 * v * v);
          const pts = this.pts;
          pts.length = 0;
          for (let j = 0; j <= 96; j++) {
            const phi = (j / 96) * Math.PI * 2;
            const rip = 1 + 0.08 * v * Math.sin(phi * 4 + this.t * 2.5);
            const [sx, syy, sz] = project(Math.cos(lat) * Math.cos(phi) * r * rip, Math.sin(lat) * r, Math.cos(lat) * Math.sin(phi) * r * rip, sh.yaw - this.yaw, sh.tilt - tilt);
            pts.push(sx, syy, hw * (0.9 + 0.6 * v), 0.18 + 0.82 * (0.5 + 0.5 * sz / 1.3));
          }
          this.line(pts, sh.col, sh.col, 0.22 + 0.78 * v * v, 2.8, 0);
        }
      }
      return;
    }

    if (form === 2) {
      // 2: SPIRAL SHELL — continuous glowing loxodrome helix winding from south pole to north pole
      const turns = 15;
      const steps = 420;
      const pts = this.pts;
      pts.length = 0;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const lat = -Math.PI * 0.47 + u * Math.PI * 0.94;
        const phi = u * Math.PI * 2 * turns;
        const fi = u * (RINGS - 1);
        const r = radius(fi, phi);
        const [sx, syy, sz] = project(Math.cos(lat) * Math.cos(phi) * r, Math.sin(lat) * r, Math.cos(lat) * Math.sin(phi) * r);
        const v = this.lv[Math.min(RINGS - 1, Math.floor(fi))];
        pts.push(sx, syy, hw * (0.85 + 1.1 * v), (0.2 + 0.8 * (0.5 + 0.5 * sz / 1.25)) * (0.45 + 0.95 * v));
      }
      this.line(pts, lo, hi, 0.78, 3.8, 0.9);
      // Add a counter-wound secondary fine helix
      pts.length = 0;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const lat = -Math.PI * 0.47 + u * Math.PI * 0.94;
        const phi = -u * Math.PI * 2 * (turns * 0.6) + Math.PI;
        const fi = u * (RINGS - 1);
        const r = radius(fi, phi) * 0.88;
        const [sx, syy, sz] = project(Math.cos(lat) * Math.cos(phi) * r, Math.sin(lat) * r, Math.cos(lat) * Math.sin(phi) * r);
        pts.push(sx, syy, hw * 0.65, (0.14 + 0.5 * (0.5 + 0.5 * sz / 1.25)));
      }
      this.line(pts, hi, lo, 0.42, 2.2, 0.9);
      return;
    }

    if (form === 3) {
      // 3: HARMONIC TORUS — a sculpted 3D wireframe torus whose poloidal rings swell with the spectrum
      const majorR = 0.88;
      const minorBase = 0.36;
      const TRINGS = 28;
      for (let i = 0; i < TRINGS; i++) {
        const u = i / TRINGS;
        const theta = u * Math.PI * 2;
        const m = u <= 0.5 ? u * 2 : (1 - u) * 2;
        const li = Math.min(RINGS - 1, Math.floor(m * (RINGS - 1)));
        const v = this.lv[li];
        const minorR = minorBase * (0.85 + 0.65 * v * lively);
        const pts = this.pts;
        pts.length = 0;
        for (let j = 0; j <= 64; j++) {
          const phi = (j / 64) * Math.PI * 2 + this.t * 0.6;
          const rr = majorR + Math.cos(phi) * minorR;
          const x = Math.cos(theta) * rr;
          const z = Math.sin(theta) * rr;
          const y = Math.sin(phi) * minorR;
          const [sx, syy, sz] = project(x, y, z, 0, 0.32);
          pts.push(sx, syy, hw * (0.85 + 0.6 * v), 0.16 + 0.84 * (0.5 + 0.5 * sz / 1.35));
        }
        const c = lo.map((val, k) => val + (hi[k] - val) * m);
        this.line(pts, c, c, 0.2 + 0.72 * v * v, 2.6, 0);
      }
      return;
    }

    // 0: CLASSIC GLOBE — latitude spectrum rings + meridians + subtle tilted orbital halo ring
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1);
      const lat = -Math.PI / 2 * 0.92 + u * Math.PI * 0.92;
      const pts = this.pts;
      pts.length = 0;
      for (let j = 0; j <= SEG; j++) {
        const phi = (j / SEG) * Math.PI * 2;
        const r = radius(i, phi);
        const x = Math.cos(lat) * Math.cos(phi) * r, y = Math.sin(lat) * r, z = Math.cos(lat) * Math.sin(phi) * r;
        const [sx, syy, sz] = project(x, y, z);
        pts.push(sx, syy, hw, 0.2 + 0.8 * (0.5 + 0.5 * sz / 1.2));
      }
      const c = lo.map((x, k) => x + (hi[k] - x) * u);
      this.line(pts, c, c, 0.18 + 0.72 * this.lv[i] * this.lv[i], 2.6, 0);
    }
    for (let m = 0; m < MER; m++) {
      const phi = (m / MER) * Math.PI * 2;
      const pts = this.pts;
      pts.length = 0;
      for (let j = 0; j <= 60; j++) {
        const fi = (j / 60) * (RINGS - 1);
        const u = fi / (RINGS - 1);
        const lat = -Math.PI / 2 * 0.92 + u * Math.PI * 0.92;
        const r = radius(fi, phi);
        const [sx, syy, sz] = project(Math.cos(lat) * Math.cos(phi) * r, Math.sin(lat) * r, Math.cos(lat) * Math.sin(phi) * r);
        pts.push(sx, syy, hw * 0.8, 0.12 + 0.35 * (0.5 + 0.5 * sz / 1.2));
      }
      this.line(pts, lo, hi, 0.25, 0, 1 / 0.9);
    }
    // Delicate tilted waveform halo orbiting around the globe
    const haloPts = this.pts;
    haloPts.length = 0;
    const W = a.wave.length;
    for (let j = 0; j <= SEG; j++) {
      const u = j / SEG;
      const phi = u * Math.PI * 2;
      const wv = a.wave[Math.floor(u * (W - 1))] * 0.14 * lively;
      const hr = 1.38 + wv;
      const [sx, syy, sz] = project(Math.cos(phi) * hr, Math.sin(phi) * 0.18, Math.sin(phi) * hr, -this.yaw * 0.5, -0.25);
      haloPts.push(sx, syy, hw * 0.9, 0.22 + 0.65 * (0.5 + 0.5 * sz / 1.4));
    }
    this.line(haloPts, hi, lo, 0.55, 3.2, 0.8);
  }
}

export const orb: ArtworkDef = {
  id: 'orb',
  name: 'Orb',
  collection: 'Form',
  blurb: 'A turning wireframe sculpture in four kinetic forms: classic globe with waveform halo, counter-rotating gyroscope, spiral shell, or harmonic torus.',
  palettes,
  roles: ['Background', 'South (bass)', 'North (treble)'],
  tint: 1,
  controls: [
    { id: 'form', label: 'Form', hint: '3D geometry of the wireframe sculpture', min: 0, max: 3, step: 1, default: 2, hidden: true, format: (v) => ['Globe', 'Gyroscope', 'Spiral', 'Torus'][Math.round(v)] ?? '' },
    { id: 'size', label: 'Zoom', hint: 'Scale of the 3D sculpture', min: 0.55, max: 1.45, step: 0.01, default: 1, group: 'camera' },
    { id: 'trail', label: 'Trail', hint: 'How long its light lingers', min: 0, max: 1, step: 0.01, default: 0.4 },
  ],
  finish: { grain: 0.045, bloom: 0.1, vignette: 0.22, lift: [0.003, 0.003, 0.004], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Orb(ctx),
  drift: 0.55,
  draggable: true,
  variants: [
    { name: 'Spiral Shell', params: { form: 2, size: 0.95, trail: 0.5 }, palette: 'orchid' },
    { name: 'Classic Globe', params: { form: 0, size: 1.0, trail: 0.4 }, palette: 'ember' },
    { name: 'Gyroscope', params: { form: 1, size: 1.05, trail: 0.65 }, palette: 'glacier' },
    { name: 'Harmonic Torus', params: { form: 3, size: 1.05, trail: 0.72 }, palette: 'gold' },
  ],
};
