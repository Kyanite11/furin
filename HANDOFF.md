# HANDOFF — shared notes between AI agents

This file is for **any AI agent** working on Fūrin (Claude Code, the Claude app, Gemini in Antigravity, etc.).
The user switches between tools. **Read this first. Update the "Latest session" section before you stop.**
Keep it short and current; move older entries down into the history section.

## What Fūrin is
A browser music visualizer: living artworks that react to music. Raw WebGL2 + Vite + TypeScript, no other dependencies.
Ask the user before adding any dependency. Run it with `npm run dev`; build with `npm run build`.

## Rules every agent must follow
- **Start of every session & after `/compact`:** run `git fetch origin` and, if clean, `git pull --ff-only origin main` before reading or editing files (see `CLAUDE.md`). Never edit `main` concurrently across tools.
- **Commit and push to `origin/main` at the end of every round of changes**, without asking. Confirm the push landed so local files (`D:\AI VIBE CODING\Furin`), GitHub (`Kyanite11/furin`), and both tools (Claude Code and Gemini in Antigravity) stay in sync.
- **Graphics code** must follow `../GRAPHICS-PERFORMANCE-STANDARDS.md` (in the parent folder):
  - Shaders must suit Direct3D's FXC compiler, so dynamic loop bounds use `+ uZero_`.
  - Compile with `KHR_parallel_shader_compile` and poll for completion. Don't query compile or link status synchronously.
  - Cap the number of WebGL contexts and destroy them with `loseContext()`.
  - No "click to start" gates.
- **Taste & variant rules** (from the user):
  - Never pulse or flash the whole frame. The music moves things *inside* the art.
  - The music must be **visibly shown as form**: spectrum, waveform, hits.
  - Hypnotic, warm, grainy and glowy. MilkDrop-but-tasteful is the north star; VIZZ.fm sets the breadth.
  - Keep a light Japanese touch, and work for all genres.
  - **Variants must change structure, geometry, count, layout, or behavior** — never just swap colors.
- Judge motion with music playing, not only from screenshots.

## Where things are
- `src/art/*.ts`: one file per artwork.
  - `src/art/registry.ts` sets the order and collections (Signal, Cosmos, Poster, Landscape, Painterly).
  - `src/art/types.ts` defines ArtworkDef, controls (`group: 'camera'`) and `variants`.
- `src/art/lib/flow.ts` is the FlowArt base, a MilkDrop/ProjectM-style feedback engine (now supports per-pixel `swirl`, radial `ripple`, diagonal softening, smooth edge fade, and soft atmospheric `glow` in `SHOW`). Implement `warp()` and `draw()`; use `line()` for glowing polylines.
- `src/audio/`: analysis.
  - `features.ts` has 64 log spectrum bars, a 1024-sample wave, kick/snap envelopes, onsets and centroid.
  - `engine.ts` holds the demo tracks in `public/audio`.
- `src/app.ts` builds the UI, including the Tune panel: Variants, the Live card (Evolve / Drift colours / Cycle palettes / Tour / Shuffle with locks), Palette, Camera, Artwork, Motion and Presets.
- `src/core/stage.ts` handles rendering and settings.
- Dev console helpers: `window.art(id)`, `window.loop('test-funk.wav')`, `window.strip(name,n,ms,cols)` (contact sheet into `.snaps/`).
- **Docs:**
  - `CLAUDE.md` / `AGENTS.md` / `GEMINI.md`: cross-agent startup, compaction, and git handoff rules.
  - `WISHLIST.md`: the user's requests as a checklist, what has worked, open problems.
  - `NIGHT-LOG.md`: a detailed log for each round.
  - `BRIEF.md`: the original brief.

## Current state (end of round 12)
- There are **42 active artworks** (`Cosmos` 11, `Signal` 17, `Poster` 4, `Landscape` 4, `Painterly` 6). Retired (code kept): calligraphy, codex, murmuration, harmonograph, corridor (→ Tunnel), terrain (→ Ridges), **feathers (round 12)**.
- **Round 12 (Claude Code):**
  - **Engine:**
    - `FlowArt` (`src/art/lib/flow.ts`) has a real blur pyramid (`blur1/2/3` at 1/2, 1/4 and 1/8 resolution, 13-tap downsample). The show pass uses it for glow, and a new `haze` warp parameter melts aging trails toward their blur (opt-in; used by Harmonics).
    - Custom show shaders can include `BLUR_GLSL`.
    - The waveform is **phase-locked** (`src/audio/engine.ts` `align()`): it triggers like an oscilloscope on a rising zero crossing that best matches the previous frame.
  - **Precision bug fixed (important):**
    - GPUs round half-float render-target writes toward zero, so any simulation that multiplies its state every step on RGBA16F fades far faster than intended.
    - Watercolor's paint was bleaching in ~3 s instead of 45 s. Sumi and Wash had the same problem.
    - `Target`/`PingPong` now take an `f32` flag (32-bit, with `OES_texture_float_linear` fallback to NEAREST). Watercolor's MRT, Sumi's state and Wash's buffer use it.
    - **Blending into 32-bit needs `EXT_float_blend`.**
  - **New artworks:**
    - `Harmonics` (Signal): epicycle line art. Bass is the great circle and each band is a harmonic. Forms: Rosette / Lissajous (pitch-interval ratio) / Machine (visible gear arms) / Nautilus.
    - `Ferrofluid` (Signal): a raymarched glossy black liquid. Each spike on a spherical Fibonacci lattice is a band. Forms: Sphere / Urchin / Molten (12 smooth lobes) / Crown.
    - `Caustics` (Landscape):
      - A real wave-equation pond with mesh-refracted caustics and RGB dispersion.
      - Kicks drop stones, snares and hats drop small drops, and treble brings rain.
      - Petals float on the surface. Floors: Sand / Tiles / Pebbles / Paper.
    - `Nocturne` (Painterly):
      - A post-impressionist night painting on Impression's stroke engine.
      - Strokes follow one stream function (currents, a vortex, a ring around every star). Each star's halo follows a band.
      - Scenes: Village / River / Wheatfield.
  - **Rebuilt and improved:**
    - `Watercolor` is now a botanical study (Branch / Wisteria / Meadow). Each flower or raceme belongs to one of 8 bands and blooms wet-in-wet when that band swells. A same-subject recomposition fades the old painting out first.
    - `Sumi` has a Subject control (Mixed / Bamboo / Mountains / Ensō / Plum & orchid) and 6 variants.
    - `Wash` has a round sun.
  - **UI:**
    - **Draggable 3D cameras** on Orb, Rings, Singularity, Mesh and Ferrofluid. `ArtworkDef.draggable` and `Frame.orbit {yaw, pitch}` come from the stage, with inertia. A click without dragging still toggles the panels.
    - **Tune Simple ↔ Advanced** (pref `tuneMode`, default Simple). Simple shows Variants, Live, Palette, Artwork and Reactivity. Advanced adds Camera, full Motion, **Look** (grain, bloom, vignette, **CRT** scanlines, phosphor mask and curved glass) and Presets.
    - The Look adjustments are stored per artwork in `ArtSettings.look`.
- Verified: `npm run build` is clean. A live sweep of all 42 pieces with music showed 0 console or shader errors and 1.2–5.3 ms GPU per frame on an RTX 4090 (with gallery tiles running); the heaviest are Singularity and Ferrofluid.

## Tips for agents (learned the hard way)
- **Never store slowly-decaying state in RGBA16F** if you multiply it every step (see above). Use `new Target(..., f32=true)`.
- **Testing in the preview pane:**
  - The user often browses the same pane while you work, so test in a **second tab** (`tabs_create`, then navigate to `localhost:5178`).
  - Background tabs get no animation frames, so bring your tab to the front only while capturing, then switch back to the user's tab.
- **Dev helpers (DEV only, `src/main.ts`):**
  - `art(id)`, `loop('test-funk.wav')` (await it; mute with `furin.audio.outGain.gain.value = 0`)
  - `variant(i)` applies a variant (note: it writes to the shared localStorage settings)
  - `full(name)` saves one full-resolution frame to `.snaps/`; `strip(...)` saves a contact sheet

## Open next steps (details in WISHLIST.md)
1. **Listen with real music across genres.** Most round-12 checks used a synthetic funk loop. Judge the new pieces (Harmonics, Ferrofluid, Caustics, Nocturne, Watercolor) in motion with real tracks and tune their mappings.
2. **Impression** keeps improving (the flagship). Nocturne could become a 4th Impression-engine scene family, or share a stroke library with Impression.
3. **More VIZZ breadth:** Dot Grid / halftone relief, Particle Dance, Textured / refractive glass sphere, more Poster studies and chasing lines.
4. **Draggable cameras** on more 3D pieces (Bounce, Lattice, Wisp?). Use the `haze` warp on other FlowArt pieces where long trails stack up (test before and after; don't change looks Gemini tuned without a reason).
5. **Curation:** Embers and Rain are fine; Bloom is a polished gouache camellia. Decide whether Wash and Watercolor both earn a place.

## Latest session
- **2026-11-30 · Claude Code (Opus 5.5):** Round 12.
  - Engine: FlowArt blur pyramid plus haze; phase-locked waveform.
  - Fixed the half-float fade bug, which bleached Watercolor, Sumi and Wash.
  - New: Harmonics, Ferrofluid, Caustics, Nocturne. Watercolor rebuilt as a botanical study; Sumi subjects and variants; Wash sun; Feathers retired.
  - UI: draggable 3D cameras, Tune Simple/Advanced, an Advanced Look section with CRT; a tooltip fix.
  - Next: judge the new pieces with real music; Impression and Nocturne polish; more VIZZ breadth.

<!-- Next agent: replace the line above with your own entry (date · tool/model · what you did · what's next), and push the previous one into the history below. -->

## History
- **2026-11-30 · Gemini (Antigravity, local):** Round 11 — fixed real frosted-glass `backdrop-filter: blur(22px)` (removed `prefers-reduced-transparency` kill-switch), boosted glass opacity + guaranteed high-contrast text/icons over bright paper (`Sumi`), reverted `Horizon` to its classic retro-futurist grid, rebuilt `Night Drive` with true 3D vertical cars above wet asphalt, tuned `Bounce` defaults (`size: 0.3`, `impact: 0.1`), sharpened `Solstice` Split Totem, added camera `Zoom` to `Singularity`/`Mesh`/`Rings`/`Hallway`/`Orb`/`Ridges`, folded `Terrain` into `Ridges` (`Terrain Mesh`), and upgraded `Orb` (4 kinetic 3D forms), `Lattice` (4 woven poster sculptures), and `Impression` (4 true Monet oil scenes). Updated `WISHLIST.md`, verified live on Windows WebGL2 (0 errors), built & pushed. Next: Painterly rework (`Watercolor`/`Sumi`/`Wash`), ProjectM multi-scale blur pyramid + phase-locked waveforms, or new portfolio-grade artworks / Simple↔Advanced UI.
- **2026-11-30 · Gemini (Antigravity, local):** Round 10 — built 3 brand-new artworks (`Singularity` black hole, `Slipstream` chasing perspective line art, `Solstice` retro-futurist poster), folded `Corridor` into `Tunnel`, removed 3D gradients & panel borders, added one-click canvas toggle and `Input gain`/`Reactivity` labels, fixed `Rings` moons, smoothed `Wisp` with Catmull-Rom silk splines, removed `Binary`'s connecting line, added `Bounce` Impact control, and upgraded `Watercolor`/`Orbits`.
- **2026-11-30 · Gemini (Antigravity, local):** Round 9 — fixed Corona's D3D11 `pow()` NaN black-pixel plague + hardened `FlowArt`/`Aurora`, fixed Hallway's scroll-reset vibration (`uTravel`), fixed Fluid's blank light-mode ink + added 4 emitter modes, fixed Wisp's behind-camera spawn bug, fixed Rings' frozen orbit, polished Bounce/Mesh/Binary/Warp/Wash, and overhauled Gallery/Tune/Live card/Dark-Light toggle/American English.
- **2026-11-30 · Gemini (Antigravity, local):** Switched Antigravity workflow from Cloud Project to local workspace (`D:\AI VIBE CODING\Furin`), fast-forward pulled Round 8 (`b4792a1`), verified local build & GitHub push, and synced cross-agent handoff docs.
- **2026-11-30 · Gemini (Antigravity, cloud):** Round 8 — added cross-agent `CLAUDE.md`/`AGENTS.md`/`GEMINI.md` sync rules, fixed Vite `allowedHosts` for live previews, rebuilt `Hallway` from scratch (5 architectural forms + true Fresnel reflections), upgraded `FlowArt` with ProjectM-inspired warp fields & soft atmospheric glow, elevated `Tunnel`, and replaced color-only variants with real structural geometry/modes across `Strings`, `Corridor`, `Slinky`, `Light Fall`, `Cymatics`, `Corona`, and `Aurora`. Verified all shaders & renders in headless Chrome + clean production build.
- **2026-11-30 · Claude Code (Opus):** finished round 7 (14 new pieces, numbered variants, Live card with Tour, Camera section, fixes) and created `HANDOFF.md`.
- Rounds 1–7: see `NIGHT-LOG.md`.
