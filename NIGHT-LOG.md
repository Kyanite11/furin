# Fūrin — Night log

## Phase 1 · Research (done)

- Wrote RESEARCH.md (sources per section), DESIGN-SYSTEM.md, ART-DIRECTION.md.
- **Decisions**
  - Raw WebGL2 with a small in-house helper instead of Three.js: full control
    of `KHR_parallel_shader_compile` polling, FBO ping-pong and FXC-friendly
    shaders (GRAPHICS-PERFORMANCE-STANDARDS.md). No extra dependencies.
  - PWA without a plugin: hand-written manifest and service worker (no
    dependency beyond Vite + TypeScript).
  - Fonts: Spectral (display) + Hanken Grotesk (UI), both OFL, self-hosted
    woff2 so the app works offline.
  - Demo track: Satie, *Gymnopédie No. 1*, Robin Alciatore via Musopen /
    Wikimedia Commons, released into the public domain by its author;
    attribution shown in-app. Debussy and Chopin candidates on Commons were
    CC BY-SA, so rejected.
  - Tab audio and system audio are offered only on Chromium desktop; system
    audio flagged "macOS 14.2+" on Mac based on Addpipe testing.
- **Open:** domain availability for "Fūrin" not checkable from here.

## Phase 2 · Foundation (done)

- **Stack:** Vite 8 + TypeScript, raw WebGL2 (`src/gl/core.ts`): programs link
  asynchronously and are polled with `KHR_parallel_shader_compile`; LINK_STATUS is
  read only after completion. Noise loops use the `+ uZero_` bound.
- **Audio** (`src/audio/`): one engine for demo, file, tab, system, mic, Wallpaper
  Engine and Lively. Video tracks from display capture are stopped immediately.
  Mic uses echoCancellation/noiseSuppression/autoGainControl off.
  Feature extraction: 6 auto-gained bands, fast/slow energy envelopes,
  log spectral-flux onsets with adaptive threshold and refractory period,
  rate-limited "big moments", centroid against its own running range, tempo by
  autocorrelation with a beat-phase PLL, smoothed silence.
- **Conductor:** blends live features with a slow generative "ambient score"
  so every artwork has an ambient behaviour for free and never snaps.
- **Stage:** one context, crossfade + hover-preview slots, shared finish
  (bloom chain, grade, soft shoulder, vignette, 24 fps grain, dither), palette
  changes glide, adaptive render scale from frame intervals (ignores throttled
  frames), context-loss recovery with a fresh canvas.
- **Sumi:** ink sim on a half-float grid (water / wet ink / fixed ink / accent),
  porous-medium flow so wet fronts stay sharp, permeability from procedural
  washi fibres, edge darkening, uneven fading (wabi-sabi), brush segments
  stamped with bristle streaks, dry-brush breakup and ragged edges, ridge washes
  for mountains, seal stamp. A composer plays motifs (bamboo, orchid, plum,
  ensō, mountains, sweep, dots), one stroke per onset, and waits through
  silence and full pages, which is where the ma comes from.
- **Visual rounds on Sumi:** (1) flat vector-like grey strokes, blossoms read
  as cartoon faces → higher sim res, bristle texture, separate petals.
  (2) no visible bleed → stronger, porous flow; fibre break-up of thin ink at
  screen res. (3) mountains were grey capsules → ridge washes; then hard
  vertical cut and striping → tapered ends. (4) Night palette murky → opacity
  model for light-on-dark.
- **Measured:** GPU 1.7 ms/frame median at 1600×1000 on an RTX 4090 laptop
  (D3D11/ANGLE). Sim size now follows the adaptive render scale so weaker GPUs
  can shed load.
- **Rough / untested:** tab, system and mic capture need a human to pick a
  source, so they're implemented but not exercised yet. The browser pane was
  hidden during testing, so frame-rate numbers there are throttled; GPU timer
  queries were used instead.
