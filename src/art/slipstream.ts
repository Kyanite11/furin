// Slipstream — crisp, razor-precise vector line art flying forward into 3D
// perspective while you chase right behind it. A chorus of delicate leading
// lines carves sweeping curves ahead, extruding a receding topographic wake of
// live audio waveforms & spectrum echoes rushing past you on both sides.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const SLICES = 100;  // history cross-sections, stretching from behind you to far up the road
const AHEAD = 25;    // how far ahead of the camera the newest slice appears
const RAILS = 13;    // longitudinal chasing threads

const palettes: Palette[] = [
  // background, near/bass lines, far/treble lines
  { id: 'obsidian', name: 'Obsidian', colors: ['#05060a', '#f2d9b0', '#70b8ff'], dark: true },
  { id: 'vermilion', name: 'Vermilion', colors: ['#080507', '#ff6e4a', '#ffdca8'], dark: true },
  { id: 'jade', name: 'Jade', colors: ['#030808', '#52e8c0', '#b8f0ff'], dark: true },
  { id: 'paper', name: 'Drafting', colors: ['#0a111c', '#e6f0ff', '#6298ff'], dark: true },
];

interface Slice {
  z: number;
  cx: number;
  cy: number;
  bank: number;
  energy: number;
  spec: Float32Array; // sampled band heights across the rails
}

class Slipstream extends FlowArt {
  private sm = new Float32Array(SPEC_N);
  private history: Slice[] = [];
  private zHead = 0;
  private emitAcc = 0;
  private pts: number[] = [];
  constructor(ctx: ArtContext) {
    super(ctx, 'slipstream', palettes[0], 65536);
    this.seed();
  }
  private pathAt(z: number, curveAmt: number): [number, number, number] {
    const cx = (Math.sin(z * 0.14) * 1.7 + Math.cos(z * 0.062 + 0.8) * 1.1) * curveAmt;
    const cy = (Math.cos(z * 0.11 + 0.5) * 0.85 + Math.sin(z * 0.053) * 0.55) * curveAmt;
    // Derivative gives natural banking roll into turns
    const dx = (Math.cos(z * 0.14) * 0.238 - Math.sin(z * 0.062 + 0.8) * 0.068) * curveAmt;
    return [cx, cy, -dx * 0.55];
  }
  private seed() {
    this.history = [];
    for (let i = 0; i < SLICES; i++) {
      const z = -i * 0.28;
      const [cx, cy, bank] = this.pathAt(z, 0.7);
      this.history.push({ z, cx, cy, bank, energy: 0.1, spec: new Float32Array(RAILS) });
    }
  }
  protected warp(f: Frame): Warp {
    // Whisper-clean short afterglow so lines stay razor-sharp & architectural, never muddy
    return {
      zoom: 1.008,
      rot: 0, dx: 0, dy: 0,
      flow: 0, flowScale: 1,
      keep: 0.0004 + 0.008 * (f.params.trail ?? 0.25),
      soften: 0.08,
      glow: 0.15,
    };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.45 + f.shared.lively * 1.15;
    const dt = Math.min(f.dt, 0.05) * f.motion;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.025, 0.16);

    const speed = (2.4 + 3.4 * a.energySlow * lively) * (0.45 + 1.15 * (f.params.speed ?? 0.55));
    const curveAmt = 0.15 + 0.95 * (f.params.curves ?? 0.6);
    const mode = Math.round(f.params.mode ?? 0);
    const spread = 0.75 + 0.85 * (f.params.width ?? 0.55);

    this.zHead += speed * dt;
    this.emitAcc += speed * dt;

    // Emit crisp evenly spaced 3D slices along the forward flight corridor
    const spacing = 0.28;
    let guard = 0;
    while (this.emitAcc >= spacing && guard < 4) {
      this.emitAcc -= spacing;
      guard++;
      const z = this.zHead - this.emitAcc;
      const [cx, cy, bank] = this.pathAt(z, curveAmt);
      const sp = new Float32Array(RAILS);
      for (let r = 0; r < RAILS; r++) {
        const u = r / (RAILS - 1);
        const m = Math.abs(u - 0.5) * 2; // 0 center (bass) .. 1 outer edges (treble)
        const k = Math.min(SPEC_N - 1, Math.floor(Math.pow(m, 1.1) * (SPEC_N - 1)));
        const wIdx = Math.min(a.wave.length - 1, Math.floor(u * (a.wave.length - 1)));
        const wv = a.wave[wIdx] * 0.22;
        sp[r] = (this.sm[k] * 0.88 + Math.abs(wv) * 0.45) * lively;
      }
      this.history.unshift({ z, cx, cy, bank, energy: a.energyFast * lively, spec: sp });
      if (this.history.length > SLICES) this.history.length = SLICES;
    }

    // Chase camera flying directly behind the leading edge, looking forward along the curve!
    // the camera rides well behind the newest slice, so the whole road ahead is in view
    const camZ = this.zHead - AHEAD;
    const [camX, camY, camBank] = this.pathAt(camZ, curveAmt);
    const lookZ = camZ + 9;
    const [lookX, lookY] = this.pathAt(lookZ, curveAmt);

    let fwdX = lookX - camX, fwdY = lookY - camY, fwdZ = lookZ - camZ;
    const fLen = Math.hypot(fwdX, fwdY, fwdZ) || 1;
    fwdX /= fLen; fwdY /= fLen; fwdZ /= fLen;

    let rX = fwdZ, rZ = -fwdX;
    const rLen = Math.hypot(rX, rZ) || 1;
    rX /= rLen; rZ /= rLen;
    const uX = fwdY * rZ, uY = fwdZ * rX - fwdX * rZ, uZ = -fwdY * rX;

    const roll = camBank * 0.65;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const A = this.aspect;
    const fov = 0.96;

    const proj = (wx: number, wy: number, wz: number): [number, number, number] => {
      const dx = wx - camX, dy = wy - (camY + 0.58), dz = wz - camZ;
      const cz = dx * fwdX + dy * fwdY + dz * fwdZ;
      if (cz <= 0.18) return [0, 0, cz];
      const cx0 = dx * rX + dz * rZ;
      const cy0 = dx * uX + dy * uY + dz * uZ;
      return [A / 2 + ((cx0 * cr - cy0 * sr) / cz) * fov, 0.52 + ((cx0 * sr + cy0 * cr) / cz) * fov, cz];
    };
    // the far end emerges out of the distance: lines fade in through a long haze instead of starting abruptly
    // (far slices crowd together on screen, so they also thin out with distance or they would stack into a bright rim)
    const haze = (cz: number) => { const t = Math.min(1, Math.max(0, (AHEAD - 1 - cz) / (AHEAD * 0.7))); return t * t * (3 - 2 * t) * Math.min(1, 7 / cz); };
    // true perspective: lines are finer in the distance and fuller close by
    const persp = (cz: number) => Math.min(2.1, Math.max(0.4, 4.5 / cz));

    // Compute world coordinates for a given rail r on slice s
    const worldPt = (s: Slice, r: number): [number, number, number, number] => {
      const u = r / (RAILS - 1);
      const side = (u - 0.5) * 2; // -1..1
      const v = s.spec[r];
      let lx = side * spread * 1.45;
      let ly = 0;

      if (mode === 0) {
        // 0: Vector Chase — sleek ribbon highway with central bass spine & rising outer wing tips
        ly = -0.25 + v * 0.85 * (1 - Math.abs(side) * 0.25) + side * side * 0.22;
      } else if (mode === 1) {
        // 1: Ribbon Tunnel — lines wrap into an open U-shaped chase channel ahead of you
        const ang = side * Math.PI * 0.68;
        const rad = 1.15 * spread - v * 0.42;
        lx = Math.sin(ang) * rad;
        ly = -Math.cos(ang) * rad + 0.72;
      } else if (mode === 2) {
        // 2: Topographic Wake — broad, crisp contour ridges rising gracefully like a flowing river
        ly = -0.35 + v * 1.05 * Math.cos(side * Math.PI * 0.42);
      } else {
        // 3: Split Horizon — twin symmetric canyon walls flanking a luminous central flight lane
        const sign = side >= 0 ? 1 : -1;
        const mag = Math.abs(side);
        lx = sign * (0.28 + mag * 1.45) * spread;
        ly = -0.32 + Math.pow(mag, 1.35) * 0.75 + v * 0.78;
      }

      const cb = Math.cos(s.bank), sb = Math.sin(s.bank);
      const rx = lx * cb - ly * sb;
      const ry = lx * sb + ly * cb;
      return [s.cx + rx, s.cy + ry, s.z, v];
    };

    // 0. stars: fixed in the sky (they drift only with the camera's bank), twinkling slowly
    {
      const sc = this.col(2);
      const st = this.pts;
      st.length = 0;
      for (let i = 0; i < 90; i++) {
        const hx = Math.sin(i * 12.9898) * 43758.5453, hy = Math.sin(i * 78.233) * 12345.678;
        const ux = hx - Math.floor(hx), uy = hy - Math.floor(hy);
        const sx = ux * A, sy = 0.45 + uy * 0.55;
        const tw = 0.5 + 0.5 * Math.sin(this.t * (0.4 + (i % 7) * 0.13) + i);
        const al = (0.12 + 0.3 * tw) * Math.min(1, (sy - 0.45) / 0.15);
        const r = this.px * (0.8 + 1.4 * ((i * 7) % 5) / 5);
        st.push(sx - r * 0.5, sy, r, al, sx + r * 0.5, sy, r, al);
      }
      // one batched draw for all of them
      this.pLine.use().f('uAspect', this.aspect).f('uPx', this.px).f('uColA', sc[0], sc[1], sc[2]).f('uColB', sc[0], sc[1], sc[2])
        .f('uAlongScale', 0).f('uSoft', 0).f('uGain', 0.9);
      this.ribbon.reset();
      for (let q = 0; q < st.length; q += 8) this.ribbon.line(st.slice(q, q + 8), this.px, 0);
      this.ribbon.draw();
      st.length = 0;
    }
    const lo = this.col(1), hi = this.col(2);
    const nS = this.history.length;

    // 1. Longitudinal chasing lines racing forward into the vanishing point
    for (let r = 0; r < RAILS; r++) {
      const u = r / (RAILS - 1);
      const m = Math.abs(u - 0.5) * 2;
      const pts = this.pts;
      pts.length = 0;
      for (let i = 0; i < nS; i++) {
        const s = this.history[i];
        const [wx, wy, wz, v] = worldPt(s, r);
        const [sx, sy, cz] = proj(wx, wy, wz);
        if (cz < 0.25) continue;
        const nearFade = Math.min(1, (cz - 0.25) / 1.6);
        const hw = this.px * (0.55 + 0.75 * v) * persp(cz);
        pts.push(sx, sy, hw, nearFade * haze(cz) * (0.4 + 0.9 * v));
      }
      if (pts.length >= 8) {
        const col = lo.map((c, idx) => c + (hi[idx] - c) * m);
        this.line(pts, col, hi, 0.58, 2.2, 0.6);
      }
    }

    // 2. Transverse audio waveform/spectrum cross-ribs extruded behind the leading edge (Wave-in-3D!)
    const ribStep = mode === 2 ? 1 : 2;
    for (let i = 0; i < nS; i += ribStep) {
      const s = this.history[i];
      const pts = this.pts;
      pts.length = 0;
      for (let r = 0; r < RAILS; r++) {
        const [wx, wy, wz, v] = worldPt(s, r);
        const [sx, sy, cz] = proj(wx, wy, wz);
        if (cz < 0.28) continue;
        const nearFade = Math.min(1, (cz - 0.28) / 2.2);
        const hw = this.px * (0.45 + 0.7 * v) * persp(cz);
        pts.push(sx, sy, hw, nearFade * haze(cz) * (0.14 + 0.8 * v + 0.3 * s.energy));
      }
      if (pts.length >= 8) {
        this.line(pts, lo, hi, mode === 2 ? 0.45 : 0.32, 1.8, 0.8);
      }
    }
  }
}

export const slipstream: ArtworkDef = {
  id: 'slipstream',
  name: 'Slipstream',
  collection: 'Line',
  blurb: 'Crisp vector lines racing forward into 3D perspective while you chase behind them, extruding a receding topographic wake of live waveforms.',
  palettes,
  roles: ['Background', 'Center lines', 'Outer lines'],
  tint: 1,
  controls: [
    { id: 'mode', label: 'Formation', hint: 'Shape of the forward chasing lines', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Vector Chase', 'Ribbon Channel', 'Topographic', 'Split Canyon'][Math.round(v)] ?? '' },
    { id: 'speed', label: 'Speed', hint: 'How fast you chase forward along the lines', min: 0, max: 1, step: 0.01, default: 0.55 },
    { id: 'width', label: 'Span', hint: 'Width of the chasing line formation', min: 0, max: 1, step: 0.01, default: 0.55 },
    { id: 'trail', label: 'Afterglow', hint: 'Subtle phosphor persistence behind the lines', min: 0, max: 1, step: 0.01, default: 0.25 },
    { id: 'curves', label: 'Curves', hint: 'How dramatically the flight path sweeps and banks', min: 0, max: 1, step: 0.01, default: 0.6, group: 'camera' },
  ],
  finish: { grain: 0.04, bloom: 0.09, vignette: 0.22, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Slipstream(ctx),
  variants: [
    { name: 'Vector Chase', params: { mode: 0, speed: 0.55, width: 0.55, curves: 0.6, trail: 0.25 }, palette: 'obsidian' },
    { name: 'Ribbon Channel', params: { mode: 1, speed: 0.68, width: 0.6, curves: 0.8, trail: 0.35 }, palette: 'vermilion' },
    { name: 'Topographic', params: { mode: 2, speed: 0.45, width: 0.72, curves: 0.45, trail: 0.2 }, palette: 'jade' },
    { name: 'Split Canyon', params: { mode: 3, speed: 0.62, width: 0.65, curves: 0.7, trail: 0.3 }, palette: 'paper' },
  ],
};
