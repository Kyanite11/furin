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
