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

## Current state (end of round 10)
- There are 40 active artworks (`Cosmos` 11, `Signal` 15, `Poster` 4, `Landscape` 4, `Painterly` 6); `Corridor` was retired from `Poster` and folded into `Tunnel`'s `Square Corridor` variant.
- **New & upgraded in round 10:**
  - **Three new showstopper artworks:**
    - `Singularity` (`src/art/singularity.ts`, Cosmos #1): *Interstellar*-inspired gravitationally lensed black hole with warped top/bottom accretion halo, Einstein photon ring, relativistic Doppler beaming, companion star being tidally consumed via a spiral Roche stream, and optional polar jets (*Gargantua*, *Tidal Feast*, *Quasar Jet*, *Edge-On*).
    - `Slipstream` (`src/art/slipstream.ts`, Signal #1): true chasing-lines perspective vector line art — delicate leading threads carving sweeping 3D curves ahead while extruding a receding topographic wake of live waveforms & spectrum echoes (*Vector Chase*, *Ribbon Channel*, *Topographic*, *Split Canyon*).
    - `Solstice` (`src/art/solstice.ts`, Poster #1): mid-century Japanese / Bauhaus graphic poster brought to life (*Rising Sun*, *Split Totem*, *Phase Grid*, *Orbital Arch*).
  - **Flat, borderless frosted glass UI & studio toggle** (`src/styles/base.css`, `src/styles/ui.css`, `src/app.ts`):
    - Removed all skeuomorphic 3D top gradients and outer panel strokes; calibrated true visible frosted glass (`rgba(..., 0.34–0.40)` dark / `0.48–0.56` light + `blur(18px) saturate(1.85)` + crisp text legibility).
    - One-click canvas toggle: clicking the open canvas hides open panels, and clicking again summons both **Gallery** + **Tune** together.
    - Renamed confusing Motion controls to **Input gain** and **Reactivity**; added one-time `Fluid` dark-default migration in `src/core/settings.ts`.
  - **Targeted bug fixes & visual polish:**
    - `Binary`: removed the connecting bridge line between the twin orbiting stars.
    - `Rings`: replaced discontinuous `st`-clamped moon sorting with continuous true-3D `sin(uTilt)`/`cos(uTilt)` moon coordinates + smooth edge-on knife-edge ring sheen so moons never pop or disappear.
    - `Wisp`: added velocity-damped calligraphic steering + 3× Catmull-Rom spline subdivision + slender tapered silk widths so ribbons are silky-smooth instead of blocky.
    - `Bounce`: added an **Impact** slider in Tune for collision shockwave strength and deepened sculptural per-slice spectrum reactivity.
    - `Horizon`: elevated with a 3rd distant alpine range, upper-sky harmonic veil, and a shimmering reflected mirror lake (`Hybrid` / `Lake` / `Grid`).
    - `Night Drive`: upgraded to parabolic highway curves, rain-slicked reflections, guardrail reflectors, and moody long-exposure taillight ribbons instead of floating dot pairs.
    - `Watercolor` & `Impression`: fixed D3D11 `pow()` hazard in `Watercolor`, boosted responsive wet blooms, and added named variants (`Garden Wet`, `Sea Bleed`, `Dusk Dry`, `Ochre Wash`); added named variants to `Orbits`.
- Production build (`npm.cmd run build`) and live Windows WebGL2 verification across all 10 new/upgraded artworks and UI changes pass with 0 console/shader/network errors.

## Open next steps (details in WISHLIST.md)
1. Explore deeper ProjectM/MilkDrop techniques: multi-scale blur pyramid (`blur1`/`blur2`/`blur3` in `FlowArt`) and phase-locked `WaveformAligner` for zero-jitter oscilloscope pieces (`Scope`, `Wave`, `Slipstream`).
2. Simple ↔ Advanced controls mode toggle in Tune + optional CRT/phosphor post effect & draggable 3D cameras (`Rings`, `Singularity`, `Mesh`).
3. Remaining structural-variants audit & polish on `Orb`, `Lattice`, `Embers`, `Rain`, `Ridges`, `Impression` (more Monet scenes), and `Sumi` — plus deciding fate of `Bloom`/`Feathers`.
4. Additional VIZZ-style / Poster pieces (Dot Grid, Particle Dance, Textured Sphere, Polar Curves, Nostalgia) if desired.

## Latest session
- **2026-11-30 · Gemini (Antigravity, local):** Round 10 — built 3 brand-new artworks (`Singularity` black hole, `Slipstream` chasing perspective line art, `Solstice` retro-futurist poster), retired `Corridor` into `Tunnel`'s `Square Corridor` variant, overhauled UI into pure flat borderless translucent frosted glass (`blur(18px) saturate(1.85)`) with one-click canvas toggle and clearer `Input gain`/`Reactivity` labels, fixed `Rings` moon plane-crossing jank, smoothed `Wisp` with Catmull-Rom silk splines, removed `Binary`'s connecting line, added `Bounce` Impact control + stronger spectrum sculpting, and elevated `Horizon`, `Night Drive`, `Watercolor`, and `Orbits`. Verified live on Windows WebGL2 (0 console/shader/network errors) + clean production build. Next: user live review of Round 10 + ProjectM multi-scale blur pyramid / Simple↔Advanced Tune / next creative direction.

<!-- Next agent: replace the line above with your own entry (date · tool/model · what you did · what's next), and push the previous one into the history below. -->

## History
- **2026-11-30 · Gemini (Antigravity, local):** Round 9 — fixed Corona's D3D11 `pow()` NaN black-pixel plague + hardened `FlowArt`/`Aurora`, fixed Hallway's scroll-reset vibration (`uTravel`), fixed Fluid's blank light-mode ink + added 4 emitter modes, fixed Wisp's behind-camera spawn bug, fixed Rings' frozen orbit, polished Bounce/Mesh/Binary/Warp/Wash, and overhauled Gallery/Tune/Live card/Dark-Light toggle/American English.
- **2026-11-30 · Gemini (Antigravity, local):** Switched Antigravity workflow from Cloud Project to local workspace (`D:\AI VIBE CODING\Furin`), fast-forward pulled Round 8 (`b4792a1`), verified local build & GitHub push, and synced cross-agent handoff docs.
- **2026-11-30 · Gemini (Antigravity, cloud):** Round 8 — added cross-agent `CLAUDE.md`/`AGENTS.md`/`GEMINI.md` sync rules, fixed Vite `allowedHosts` for live previews, rebuilt `Hallway` from scratch (5 architectural forms + true Fresnel reflections), upgraded `FlowArt` with ProjectM-inspired warp fields & soft atmospheric glow, elevated `Tunnel`, and replaced color-only variants with real structural geometry/modes across `Strings`, `Corridor`, `Slinky`, `Light Fall`, `Cymatics`, `Corona`, and `Aurora`. Verified all shaders & renders in headless Chrome + clean production build.
- **2026-11-30 · Claude Code (Opus):** finished round 7 (14 new pieces, numbered variants, Live card with Tour, Camera section, fixes) and created `HANDOFF.md`.
- Rounds 1–7: see `NIGHT-LOG.md`.
