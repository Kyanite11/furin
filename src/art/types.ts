import type { AudioFeatures } from '../audio/features';
import type { GL, GLCaps, Program, Target } from '../gl/core';

export type Collection = 'Flow' | 'Line' | 'Cosmos' | 'Form' | 'Painterly' | 'Landscape' | 'Poster' | 'Meters' | 'Signal' | 'Ink & Paint' | 'Nature' | 'Retro-future';

export interface Palette {
  id: string;
  name: string;
  /** Hex colours, meaning defined by the artwork (documented per artwork). */
  colors: string[];
  /** Dark artworks pick a light UI tint, light ones a dark tint. */
  dark?: boolean;
}

export interface ControlDef {
  id: string;
  label: string;
  /** One short line, shown as the tooltip. */
  hint: string;
  min: number;
  max: number;
  step?: number;
  default: number;
  /** Format for the editable value. */
  format?: (v: number) => string;
  /** Shown in the Camera section of Tune instead of Artwork. */
  group?: 'camera';
  /** Controlled via named Variants rather than shown as a duplicate Tune row. */
  hidden?: boolean;
  /** Show (and evolve) this control only while it means something for the current settings. */
  when?: (params: Record<string, number>) => boolean;
}

export interface FinishParams {
  grain: number;      // 0..~0.12
  bloom: number;      // mix 0..0.15
  vignette: number;   // 0..0.25
  lift: [number, number, number];   // shadow tint (added)
  gain: [number, number, number];   // highlight multiply
  gamma: number;
  saturation: number;
  /** A cathode-ray finish: scanlines, a soft phosphor mask, gently curved glass (0..1). */
  crt?: number;
}

export interface Shared {
  sensitivity: number; // 0..1
  lively: number;      // 0 calm .. 1 lively
  speed: number;       // 0.25..2
  detail: number;      // 0..1 (quality/detail)
}

export interface Frame {
  time: number;       // artwork's own clock, already scaled by speed
  dt: number;         // scaled dt
  realDt: number;
  audio: AudioFeatures;
  /** Listening (true) or ambient (false). In ambient, audio is synthetic and gentle. */
  listening: boolean;
  shared: Shared;
  params: Record<string, number>;
  palette: Palette;
  /** Reduced motion: scale motion amplitudes by this. */
  motion: number;
  /** 0 while music plays (or in Ambient), easing to 1 when it stops. The paintings hold still at 1. */
  rest?: number;
  width: number;  // target width in px
  height: number;
  aspect: number;
  /** Camera offset the viewer set by dragging the artwork (radians; yaw keeps its spin, pitch is clamped). */
  orbit: { yaw: number; pitch: number; /** slow zoom breath from the camera drift (1 = none) */ zoom?: number };
}

export interface ArtContext {
  gl: GL;
  caps: GLCaps;
  /** Create a program registered for async compile; the instance is not ready until all of its programs are. */
  program(name: string, frag: string, vert?: string): Program;
  /** A tier hint 0 (low) .. 3 (high) picked from measured frame time. */
  tier: number;
  /** Preview instances (gallery tiles) run smaller sims. */
  preview: boolean;
  seed: number;
}

export interface ArtworkInstance {
  /** Called whenever the output target size changes (and once before the first render). */
  resize(w: number, h: number, pxPerCss: number): void;
  /** Render into `out` (RGBA16F/8, size w×h). */
  render(f: Frame, out: Target): void;
  /** Palette changed: rebuild any baked textures. */
  setPalette?(p: Palette): void;
  dispose(): void;
}

export interface ArtworkDef {
  id: string;
  name: string;
  collection: Collection;
  /** One-line description for the gallery. */
  blurb: string;
  palettes: Palette[];
  /** Names of the palette colour roles, for the custom palette editor. */
  roles?: string[];
  /** Which palette colour tints the interface. */
  tint?: number;
  controls: ControlDef[];
  finish: FinishParams;
  /** Preferred ambient frame rate cap. */
  ambientFps?: number;
  create(ctx: ArtContext): ArtworkInstance;
  /** Numbered variants: presets that make the piece look genuinely different. */
  variants?: Variant[];
  /** The viewer can drag the artwork to turn its 3D camera (reads Frame.orbit). */
  draggable?: boolean;
  /** A slow camera drift around the scene, on by default at this amount (adds a Drift camera control). */
  drift?: number;
}

export interface Variant {
  name: string;
  params?: Record<string, number>;
  palette?: string;
  shared?: Partial<Shared>;
}

export function hex(c: string): [number, number, number] {
  const v = parseInt(c.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

/** sRGB hex → linear-light triple (shaders work in linear light). */
export function lin(c: string): [number, number, number] {
  return hex(c).map((x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))) as [number, number, number];
}
