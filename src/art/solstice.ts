// Solstice — a mid-century Japanese / Bauhaus retro-futurist graphic poster
// brought to life by sound. Crisp matte lithograph fields, split solar arcs,
// resonant stacked frequency chords, and clean geometric satellites moving
// with Swiss-poster precision.

import { PRELUDE, blit, type Program, type Target } from '../gl/core';
import { lin, type ArtContext, type ArtworkDef, type ArtworkInstance, type Frame, type Palette } from './types';
import { env, SPEC_N } from '../audio/features';

const FRAG = PRELUDE + `
uniform float uAspect, uTime, uBass, uMid, uTreble, uKick, uPhase;
uniform int uMode; // 0 = Rising Sun, 1 = Split Totem, 2 = Phase Grid, 3 = Orbital Arch
uniform float uScale, uSpacing;
uniform float uSpec[${SPEC_N}];
uniform vec3 uPaper, uField, uSun, uInk, uAccent;

float spec(float x) {
  float fx = clamp(x, 0.0, 1.0) * ${(SPEC_N - 1).toFixed(1)};
  int i = min(int(fx), ${SPEC_N - 2});
  float t = clamp(fx - float(i), 0.0, 1.0);
  return mix(uSpec[i], uSpec[i + 1], t * t * (3.0 - 2.0 * t));
}

float disc(vec2 p, vec2 c, float r) {
  float aa = max(fwidth(length(p - c)), 0.0014);
  return smoothstep(r + aa, r - aa, length(p - c));
}

float ring(vec2 p, vec2 c, float r, float w) {
  float d = abs(length(p - c) - r);
  float aa = max(fwidth(d), 0.0012);
  return smoothstep(w + aa, w - aa, d);
}

float box(vec2 p, vec2 c, vec2 b) {
  vec2 q = abs(p - c) - b;
  float d = max(q.x, q.y);
  float aa = max(fwidth(d), 0.0012);
  return smoothstep(aa, -aa, d);
}

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 c = vec2(uAspect * 0.5, 0.5);
  float paperGrain = 0.965 + 0.06 * fbm(p * 8.0, 3) + 0.02 * (vnoise(gl_FragCoord.xy * 0.5) - 0.5);
  vec3 col = uPaper;

  if (uMode == 0) {
    // 0: RISING SUN — Bauhaus split horizon, giant breathing solar disc, stacked frequency chords below
    float hz = 0.44;
    col = mix(uPaper, uField, smoothstep(hz + 0.0015, hz - 0.0015, p.y));
    // Vertical architectural framing pillars on far flanks
    float margin = uAspect * 0.08;
    float inFrame = step(margin, p.x) * step(p.x, uAspect - margin);

    // Massive sun rising behind the horizon, subtly sliced by a breathing acoustic equator
    vec2 sc = vec2(c.x, hz + 0.06 + 0.04 * uBass);
    float R = (0.24 + 0.09 * uScale) * (1.0 + 0.07 * uBass);
    float sMask = disc(p, sc, R) * step(hz, p.y);
    col = mix(col, uSun, sMask);

    // Concentric fine resonance rings expanding from the sun into the sky
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float rr = R + (0.045 + 0.045 * fi) * (0.8 + 0.4 * uSpacing) + spec(0.15 + fi * 0.22) * 0.035;
      col = mix(col, uInk, ring(p, sc, rr, 0.0015) * step(hz, p.y) * (0.65 - fi * 0.12));
    }

    // Stacked graphic frequency bars reflected beneath the horizon like modernist print slats
    if (p.y < hz && inFrame > 0.5) {
      float rows = 14.0;
      float ny = (hz - p.y) / (hz - 0.06);
      if (ny > 0.0 && ny < 1.0) {
        float rowIdx = floor(ny * rows);
        float rowF = fract(ny * rows);
        float uBand = rowIdx / rows;
        float v = spec(uBand);
        float halfW = (0.05 + 0.32 * (1.0 - uBand * 0.55) * (0.35 + 0.85 * v)) * (0.7 + 0.6 * uScale);
        float barH = 0.28 + 0.38 * (1.0 - uBand * 0.5);
        float inBar = smoothstep(halfW + 0.002, halfW - 0.002, abs(p.x - c.x))
                    * smoothstep(barH, barH - 0.06, abs(rowF - 0.5));
        vec3 bCol = mix(uSun, uAccent, uBand);
        col = mix(col, bCol, inBar);
      }
    }
    // Crisp ink horizon line
    col = mix(col, uInk, smoothstep(0.0022, 0.0006, abs(p.y - hz)) * inFrame);
  } else if (uMode == 1) {
    // 1: SPLIT TOTEM — iconic vertical dual-field poster with offset half-discs & swinging chord pendulum
    float splitX = c.x + 0.04 * sin(uPhase * 0.4);
    col = mix(uPaper, uField, smoothstep(splitX - 0.0015, splitX + 0.0015, p.x));
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float u = fi / 4.0;
      float v = spec(u * 0.85);
      float cy = 0.17 + u * 0.66;
      float r = (0.055 + 0.035 * uScale) * (0.75 + 0.55 * v);
      float shift = (i % 2 == 0 ? -1.0 : 1.0) * (0.04 + 0.14 * v * uSpacing);
      vec2 dc = vec2(splitX + shift, cy);
      float m = disc(p, dc, r);
      vec3 dCol = i == 2 ? uSun : (i % 2 == 0 ? uInk : uAccent);
      col = mix(col, dCol, m);
      col = mix(col, uPaper, ring(p, vec2(splitX - shift * 0.6, cy), r * 0.72, 0.0016) * 0.85);
    }
    // Crisp central meridian axis
    col = mix(col, uInk, smoothstep(0.0018, 0.0005, abs(p.x - splitX)) * smoothstep(0.06, 0.09, p.y) * smoothstep(0.94, 0.91, p.y));
  } else if (uMode == 2) {
    // 2: PHASE GRID — Swiss typographic grid of lunar phase circles reacting to 16 spectrum bands
    col = uField;
    float cols = 6.0, rows = 4.0;
    vec2 margin = vec2(uAspect * 0.12, 0.12);
    vec2 area = vec2(uAspect, 1.0) - margin * 2.0;
    vec2 g = (p - margin) / area;
    if (g.x > 0.0 && g.x < 1.0 && g.y > 0.0 && g.y < 1.0) {
      vec2 cell = floor(g * vec2(cols, rows));
      vec2 f = fract(g * vec2(cols, rows)) - 0.5;
      float idx = cell.y * cols + cell.x;
      float uBand = idx / (cols * rows - 1.0);
      float v = spec(uBand);
      // Aspect-corrected local coords inside each tile
      vec2 q = vec2(f.x * (area.x / cols), f.y * (area.y / rows));
      float maxR = min(area.x / cols, area.y / rows) * (0.32 + 0.12 * uScale);
      float r = maxR * (0.48 + 0.52 * v);
      // Outer subtle print ring
      col = mix(col, uInk, ring(q, vec2(0.0), maxR * 0.96, 0.0012) * 0.45);
      // Lunar phase cutout: a second offset disc carves a crescent whose phase rotates with time + music
      float phaseShift = (0.35 + 0.55 * sin(uPhase * 0.7 + idx * 0.65)) * r * 1.15;
      float moon = disc(q, vec2(0.0), r) * (1.0 - disc(q, vec2(phaseShift, 0.0), r * 0.92));
      vec3 mCol = mod(cell.x + cell.y, 2.0) < 0.5 ? uSun : uAccent;
      col = mix(col, mCol, moon);
      // Bright dot on beat for active cells
      col = mix(col, uPaper, disc(q, vec2(0.0), maxR * 0.14 * (0.4 + v)) * step(0.45, v));
    }
  } else {
    // 3: ORBITAL ARCH — grand architectural concentric rainbow-like poster arches + orbiting solar spheres
    col = uPaper;
    vec2 base = vec2(c.x, 0.14);
    // Background arch field
    float outerR = 0.62 + 0.14 * uScale;
    col = mix(col, uField, disc(p, base, outerR) * step(base.y, p.y));
    // 7 crisp nested spectrum arches rising from the floor line
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float u = fi / 6.0;
      float v = spec(u * 0.9);
      float rr = 0.12 + u * (outerR - 0.16);
      float thick = (0.010 + 0.022 * v) * (0.7 + 0.6 * uSpacing);
      float arch = ring(p, base, rr, thick) * step(base.y, p.y);
      vec3 aCol = mix(uSun, uAccent, u);
      if (i == 0 || i == 6) aCol = uInk;
      col = mix(col, aCol, arch);
      // Geometric satellite riding each arch at a tempo-driven angle
      float ang = 0.25 + 2.64 * (0.5 + 0.5 * sin(uPhase * (0.35 + 0.18 * fi) + fi * 1.3));
      vec2 sp = base + vec2(cos(ang), sin(ang)) * rr;
      col = mix(col, i % 2 == 0 ? uInk : uPaper, disc(p, sp, 0.011 + 0.014 * v));
    }
    // Crisp architectural baseline + plinth bar
    col = mix(col, uInk, box(p, vec2(c.x, base.y - 0.008), vec2(outerR + 0.06, 0.004)));
  }

  col *= paperGrain;
  fragColor = vec4(col, 1.0);
}`;

const palettes: Palette[] = [
  // paper, secondary field, sun/primary, ink, accent
  { id: 'kyoto', name: 'Kyoto print', colors: ['#efe6d5', '#1d2d3d', '#e44d2e', '#171615', '#e8b64c'] },
  { id: 'bauhaus', name: 'Bauhaus', colors: ['#f2ece0', '#233a5c', '#d93c26', '#181818', '#eab838'] },
  { id: 'midnight', name: 'Midnight litho', colors: ['#12141c', '#1e2738', '#f0744a', '#efe7d6', '#72c8b8'], dark: true },
  { id: 'matcha', name: 'Matcha', colors: ['#eee8d8', '#2f4538', '#d96b38', '#1b201c', '#d8b464'] },
];

class Solstice implements ArtworkInstance {
  private p: Program;
  private sm = new Float32Array(SPEC_N);
  private phase = 0;
  private bass = 0; private mid = 0; private treble = 0; private kick = 0;
  private pal = palettes[0];
  constructor(private ctx: ArtContext) { this.p = ctx.program('solstice', FRAG); }
  resize() {}
  setPalette(p: Palette) { this.pal = p; }
  render(f: Frame, out: Target) {
    const a = f.audio;
    const lively = 0.45 + f.shared.lively * 1.15;
    for (let k = 0; k < SPEC_N; k++) this.sm[k] = env(this.sm[k], a.spectrum[k], f.realDt, 0.04, 0.22);
    this.bass = env(this.bass, (a.bands[0] + a.bands[1]) * 0.5 * lively, f.realDt, 0.05, 0.28);
    this.mid = env(this.mid, (a.bands[2] + a.bands[3]) * 0.5 * lively, f.realDt, 0.05, 0.25);
    this.treble = env(this.treble, (a.bands[4] + a.bands[5]) * 0.5 * lively, f.realDt, 0.05, 0.22);
    this.kick = env(this.kick, a.kick * lively, f.realDt, 0.04, 0.3);
    this.phase += f.dt * (0.35 + 0.85 * a.energySlow * lively) * f.motion;

    const c = this.pal.colors.map(lin);
    this.p.use()
      .f('uAspect', f.aspect).f('uTime', f.time)
      .f('uBass', this.bass).f('uMid', this.mid).f('uTreble', this.treble).f('uKick', this.kick).f('uPhase', this.phase)
      .i('uMode', Math.round(f.params.mode ?? 0))
      .f('uScale', f.params.scale ?? 0.5).f('uSpacing', f.params.spacing ?? 0.5)
      .fv('uSpec', this.sm)
      .v3('uPaper', c[0]).v3('uField', c[1]).v3('uSun', c[2]).v3('uInk', c[3]).v3('uAccent', c[4]);
    blit(this.ctx.gl, out);
  }
  dispose() {}
}

export const solstice: ArtworkDef = {
  id: 'solstice',
  name: 'Solstice',
  collection: 'Poster',
  blurb: 'A mid-century Japanese & Bauhaus graphic print brought to life: rising suns, split totems, lunar phase grids, and orbital arches.',
  palettes,
  roles: ['Paper', 'Field', 'Primary', 'Ink', 'Accent'],
  tint: 2,
  controls: [
    { id: 'mode', label: 'Composition', hint: 'Poster layout', min: 0, max: 3, step: 1, default: 0, hidden: true, format: (v) => ['Rising Sun', 'Split Totem', 'Phase Grid', 'Orbital Arch'][Math.round(v)] ?? '' },
    { id: 'scale', label: 'Scale', hint: 'Boldness of the graphic forms', min: 0, max: 1, step: 0.01, default: 0.5 },
    { id: 'spacing', label: 'Rhythm', hint: 'Spacing and swing of rings and bars', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  finish: { grain: 0.065, bloom: 0, vignette: 0.12, lift: [0.004, 0.004, 0.003], gain: [1, 1, 1], gamma: 1, saturation: 1 },
  ambientFps: 30,
  create: (ctx) => new Solstice(ctx),
  variants: [
    { name: 'Rising Sun', params: { mode: 0, scale: 0.55, spacing: 0.5 }, palette: 'kyoto' },
    { name: 'Split Totem', params: { mode: 1, scale: 0.6, spacing: 0.65 }, palette: 'bauhaus' },
    { name: 'Phase Grid', params: { mode: 2, scale: 0.5, spacing: 0.5 }, palette: 'midnight' },
    { name: 'Orbital Arch', params: { mode: 3, scale: 0.6, spacing: 0.55 }, palette: 'matcha' },
  ],
};
