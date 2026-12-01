// Mesh — an infinite edge-to-edge horizon wireframe ocean sculpted by the music.
// The grid stretches cleanly from beyond the left, right, and bottom edges all
// the way to a glowing horizon mist. Spectrum waves roll continuously across
// the landscape while beats send radial shockwaves across the mesh.

import type { ArtContext, ArtworkDef, Frame, Palette } from './types';
import { FlowArt, type Warp } from './lib/flow';
import { env, SPEC_N } from '../audio/features';

const NX = 56;
const NZ = 42;

const palettes: Palette[] = [
  // background, near/bass lines, horizon/treble lines
  { id: 'violet', name: 'Violet', colors: ['#06040c', '#ff7ad8', '#7a8cff'], dark: true },
  { id: 'teal', name: 'Teal', colors: ['#030809', '#5ff0d0', '#2f6fff'], dark: true },
  { id: 'amber', name: 'Amber', colors: ['#080604', '#ffb35a', '#ff5a3c'], dark: true },
  { id: 'paper', name: 'Blueprint', colors: ['#081220', '#d9ecff', '#5c9cff'], dark: true },
];

class Mesh extends FlowArt {
  private sm = new Float32Array(SPEC_N);
  private waves: number[] = [];
  private kickPrev = 0;
  private travel = 0;
  private sway = 0;
  private pts: number[] = [];
  constructor(ctx: ArtContext) { super(ctx, 'mesh', palettes[0], 49152); }
  protected warp(f: Frame): Warp {
    return {
      zoom: 1, rot: 0, dx: 0, dy: 0, flow: 0, flowScale: 1,
      keep: 0.0004 + 0.028 * (f.params.trail ?? 0.3),
      soften: 0.18,
      glow: 0.18,
    };
  }
  protected draw(f: Frame) {
    const a = f.audio;
    const lively = 0.4 + f.shared.lively * 1.2;
    const dt = Math.min(f.dt, 0.05) * f.motion;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.03, 0.15);
    const kickHit = a.kick > 0.35 && a.kick > this.kickPrev + 0.1;
    this.kickPrev = a.kick;
    if (kickHit && this.waves.length < 5) this.waves.push(0);
    this.waves = this.waves.map((w) => w + dt * 2.2).filter((w) => w < 8.5);

    const orbit = f.params.orbit ?? 0.45;
    this.travel += dt * (0.45 + 0.95 * a.energySlow * lively);
    this.sway += dt * (0.22 + 0.35 * orbit);

    const pitch = f.params.pitch ?? 0.45; // 0 low flight .. 1 high overlook
    // dragging flies the camera: side to side glides over the sea (which follows us, so it has no
    // edge to find), up and down changes altitude; the view itself always looks calmly ahead
    const camY = Math.max(0.72, Math.min(2.4, 0.42 + 1.05 * pitch + 1.1 * f.orbit.pitch));
    const camPitch = Math.max(0.1, Math.min(0.75, 0.12 + 0.44 * pitch + 0.25 * f.orbit.pitch));
    const camYaw = Math.sin(this.sway) * 0.24 * orbit;
    const camX = Math.sin(this.sway * 0.65) * 0.85 * orbit + 1.2 * f.orbit.yaw;
    const amp = 0.55 * lively * (0.45 + (f.params.height ?? 0.5) * 1.15);

    const A = this.aspect;
    const fov = 0.58 + 0.92 * (f.params.zoom ?? 0.48);
    const zNear = 0.75, zFar = 13.5;
    const zStep = (zFar - zNear) / (NZ - 1);
    const zFrac = this.travel % zStep;
    // how far to each side the screen reaches at depth z (with room for the sway): every row
    // spans exactly what can be seen, so the sea has no edge anywhere in view
    const halfVis = (z: number) => (A / 2) / fov * z * 1.55 + 0.4;
    const heightAt = (x: number, z: number) => {
      const zAbs = z + this.travel;
      const zNorm = Math.max(0, Math.min(1, (z - zNear) / (zFar - zNear)));
      // bass swells in the middle valley, mids and treble ripple toward the flanks and horizon
      const u = 0.5 + 0.5 * Math.max(-1, Math.min(1, (x - camX) / halfVis(z)));
      const radial = Math.min(1, Math.hypot((u - 0.5) * 1.85, zNorm * 0.95));
      const fk = radial * (SPEC_N - 1.001);
      const k = Math.floor(fk), ft = fk - k;
      const v = this.sm[k] * (1 - ft) + this.sm[Math.min(SPEC_N - 1, k + 1)] * ft;
      const swell = Math.sin(x * 0.85 + zAbs * 0.55) * Math.cos(zAbs * 0.42 - this.t * 0.5) * 0.14
                  + Math.sin(x * 1.9 - this.t * 0.8) * 0.045;
      let h = (v * v * 0.92 + Math.max(0, swell) * 0.22) * amp + swell * 0.35;
      const distCenter = Math.hypot((x - camX) * 0.55, z - 2.6);
      for (const w of this.waves) {
        const dw = distCenter - w;
        h += 0.22 * lively * Math.exp(-dw * dw * 1.9) * (1 - w / 8.5);
      }
      // calm toward the horizon so the skyline stays photographic
      return h * (1 - Math.pow(zNorm, 3.2) * 0.72);
    };

    const cy = Math.cos(camYaw), sy = Math.sin(camYaw);
    const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
    const horizonY = 0.58 + 0.16 * pitch;
    const proj = (wx: number, wy: number, wz: number): [number, number, number] => {
      const dx = wx - camX, dy = wy - camY, dz = wz;
      const x1 = dx * cy - dz * sy;
      const z1 = dx * sy + dz * cy;
      const y2 = dy * cp + z1 * sp;
      const z2 = -dy * sp + z1 * cp;
      if (z2 <= 0.15) return [A / 2, -0.5, z2];
      return [A / 2 + (x1 / z2) * fov, horizonY + (y2 / z2) * fov, z2];
    };

    const lo = this.col(1), hi = this.col(2);
    // a faint atmospheric line where the sea meets the mist
    const hz = proj(camX, 0, zFar)[1];
    if (hz < 1.02) this.line([0, hz, this.px * 2.2, 0.16, A, hz, this.px * 2.2, 0.16], hi, hi, 0.35, 10, 0);

    // 1. rows across the whole view, far to near
    const rowN = NX + 8;
    for (let j = NZ - 1; j >= 0; j--) {
      const z = zNear + j * zStep - zFrac;
      if (z < 0.35) continue;
      const zNorm = Math.max(0, Math.min(1, (z - zNear) / (zFar - zNear)));
      // far rows crowd together near the horizon: let them dissolve into the mist, not pile up into a band
      const fog = Math.pow(1 - zNorm, 2.3) * Math.min(1, (z - 0.35) / 0.5);
      const hv = halfVis(z);
      const pts = this.pts;
      pts.length = 0;
      for (let i = 0; i < rowN; i++) {
        const x = camX + (i / (rowN - 1) * 2 - 1) * hv;
        const h = heightAt(x, z);
        const [sx, syy, sz] = proj(x, h, z);
        if (sz <= 0.2) continue;
        pts.push(sx, syy, this.px * (0.75 + 1.35 * (1 - zNorm) + Math.max(0, h) * 1.4), Math.min(1.5, (0.22 + Math.max(0, h) * 1.65) * fog));
      }
      if (pts.length >= 8) {
        const col = lo.map((v, k) => v + (hi[k] - v) * zNorm);
        this.line(pts, col, col, 0.38, 1.6, 0);
      }
    }

    // 2. lines running into the distance, fixed in the world (so they stream past as we glide)
    if ((f.params.cross ?? 1) > 0.5) {
      const gap = 0.27;
      const reach = halfVis(zFar);
      const k0 = Math.floor((camX - reach) / gap), k1 = Math.ceil((camX + reach) / gap);
      for (let kx = k0; kx <= k1; kx++) {
        const x = kx * gap;
        const pts = this.pts;
        pts.length = 0;
        for (let j = 0; j < NZ; j++) {
          const z = zNear + j * zStep - zFrac;
          if (z < 0.35 || Math.abs(x - camX) > halfVis(z)) continue;
          const zNorm = Math.max(0, Math.min(1, (z - zNear) / (zFar - zNear)));
          const fog = Math.pow(1 - zNorm, 2.1) * Math.min(1, (z - 0.35) / 0.5);
          const h = heightAt(x, z);
          const [sx, syy, sz] = proj(x, h, z);
          if (sz <= 0.2) continue;
          pts.push(sx, syy, this.px * (0.65 + 0.9 * (1 - zNorm)), Math.min(1.2, (0.16 + Math.max(0, h) * 1.1) * fog));
        }
        if (pts.length >= 8) this.line(pts, lo, hi, 0.32, 1.3, 0.9);
      }
    }
  }
}

export const mesh: ArtworkDef = {
  id: 'mesh',
  name: 'Mesh',
  collection: 'Signal',
  blurb: 'An edge-to-edge horizon wireframe ocean sculpted by the music. Spectrum waves roll into the mist while beats send shockwaves across the grid.',
  palettes,
  roles: ['Background', 'Near waves', 'Horizon'],
  tint: 1,
  controls: [
    { id: 'height', label: 'Height', hint: 'How high the music lifts the waves', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'cross', label: 'Weave', hint: 'Horizon waves only, or full perspective grid', min: 0, max: 1, step: 1, default: 1, format: (v) => (v > 0.5 ? 'Grid' : 'Waves') },
    { id: 'trail', label: 'Trail', hint: 'How much the glowing lines linger', min: 0, max: 1, step: 0.01, default: 0.3 },
    { id: 'zoom', label: 'Zoom', hint: 'Pull back for a vast panoramic horizon or zoom close into the waves', min: 0, max: 1, step: 0.01, default: 0.4, group: 'camera' },
    { id: 'orbit', label: 'Drift', hint: 'How much the camera sways across the horizon', min: 0, max: 1, step: 0.01, default: 0.45, group: 'camera' },
    { id: 'pitch', label: 'Altitude', hint: 'Low wave-skimming flight to high overlook', min: 0, max: 1, step: 0.01, default: 0.62, group: 'camera' },
  ],
  finish: { grain: 0.045, bloom: 0.1, vignette: 0.24, lift: [0.002, 0.002, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Mesh(ctx),
  draggable: true,
  variants: [
    { name: 'Horizon Grid', params: { cross: 1, height: 0.5, pitch: 0.62, zoom: 0.4, orbit: 0.45, trail: 0.3 }, palette: 'violet' },
    { name: 'Contour Waves', params: { cross: 0, height: 0.68, pitch: 0.38, orbit: 0.5, trail: 0.35 }, palette: 'teal' },
    { name: 'Blueprint', params: { cross: 1, height: 0.45, pitch: 0.85, orbit: 0.25, trail: 0.2 }, palette: 'paper' },
    { name: 'Low Flight', params: { cross: 1, height: 0.62, pitch: 0.12, orbit: 0.75, trail: 0.55 }, palette: 'amber' },
  ],
};
