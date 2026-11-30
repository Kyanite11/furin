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

## Current state (end of round 9)
- There are 38 artworks.
- **Fixed & polished in round 9:**
  - **Corona & `FlowArt` Windows D3D11 NaN fix** (`src/art/corona.ts`, `src/art/aurora.ts`, `src/art/lib/flow.ts`): fixed `pow(<=0, y)` HLSL/FXC NaN corruption that spread blackness across float16 feedback buffers; added `isnan`/`isinf` sanitization and safe `pow` guards in `FlowArt`.
  - **Hallway vibration fix** (`src/art/hallway.ts`): replaced resetting `uScroll` (0..1) in wall/vault/floor/ceiling geometry with continuous monotonic `uTravel = totalSteps + scroll` so pillars, tiles, ribs, and reflections glide smoothly in lockstep with the spectrum history.
  - **Fluid light-mode fix & formations** (`src/art/fluid.ts`): made dark `Nebula` default, fixed `Ink on Paper` light-mode optical absorption (`1 - rgb`) + polarity-flip clear so ink renders vividly on cream paper, and added 4 emitter formations (Ring, Twin Jets, Gold Vortex, Shear Drift).
  - **Wisp fixes & 3D chase flight** (`src/art/wisp.ts`): fixed newly added wisps spawning behind the camera (`z = i * 0.3` → live flock centroid), built a true 3D curved flight spline with banking chase camera and depth-parallax light motes, plus 4 structural formations.
  - **Rings orbit, moons & shadow** (`src/art/rings.ts`): fixed glacial 6-minute orbit cycle into a graceful cinematic orbital sweep, rendered the 2 depth-sorted sunlit shepherd moons, added ring shadow on cloud bands and sunlit atmospheric limb glow.
  - **Artwork polish pass:**
    - `Bounce` (`src/art/bounce.ts`): full 3D sphere tumble rotation, exact edge & surface-to-surface contact (no invisible gap), and music-reactive harmonic collision ripple rings.
    - `Mesh` (`src/art/meshgrid.ts`): rebuilt from a floating middle square into an infinite edge-to-edge horizon wireframe ocean with continuous rolling spectrum swells.
    - `Binary` (`src/art/binary.ts`): eliminated choppy 80 ms ring pop-in with continuous silky-smooth 5-tap spatially smoothed emission + delicate gravitational orbital bridge.
    - `Warp` (`src/art/warp.ts`): upgraded passing star-vessel into an abstract backlit swept delta/crescent silhouette with twin curved ion-wake ribbons + named variants.
    - `Wash` (`src/art/wash.ts`): replaced long pauses + abrupt polygon dumps with continuous overlapping wet-on-wet watercolor glazes + named variants.
  - **Sublime UI / UX overhaul** (`src/app.ts`, `src/styles/base.css`, `src/styles/ui.css`, `src/art/registry.ts`, `src/ui/icons.ts`):
    - Reordered Gallery so eye-candy leads (`Cosmos` first, `Wisp`/`Fluid`/`Wave`/`Hallway`/`Mesh`/`Bounce` top of `Signal`, technical `Spectrum`/`Studio` at the end of `Signal`).
    - Clearer left-panel collection headers (divider + count), translucent frosted glass with crisp contrast, and fixed `.tile-frame` hover corner fringing via GPU-clipped `::after` overlay border.
    - Persistent side-by-side **Gallery** & **Tune** drawers on desktop (selecting an artwork doesn't close Gallery; clicking the open canvas dismisses panels).
    - Added explicit **Dark / Light** theme toggle (`D`) in the bottom dock so the UI never unexpectedly flashes light mode on artwork change while keeping subtle artwork accent tinting.
    - Replaced `1 2 3 4 5` variant numbers with **named Variant buttons** in a balanced 2-column grid (zero orphans) and hid redundant 1-to-1 duplicate mode rows (`hidden: true` on `ControlDef`).
    - Redesigned the **Live** card (clean header + Active badge, 2×2 uniform toggle grid, full-width Shuffle + 3-column `Colors / Artwork / Motion` chips, zero widows).
    - Converted all user-facing copy across the app to **American English** (`Colors`, `Center`, `Analyzer`, `Watercolor`, `Favorites`, `Randomize`).
- Production build (`npm.cmd run build`) and live Windows WebGL2 verification across all modified artworks and UI interactions pass with zero console or network errors.

## Open next steps (details in WISHLIST.md)
1. Remaining structural-variants audit on any remaining palette-heavy pieces (`orb`, `orbits`, `lattice`, `embers`, `horizon`, `rain`, `waterfall`) + `Scope` polish.
2. Simple ↔ Advanced controls mode (VIZZ-style) + gallery curation (deciding whether to keep/revamp or retire `Bloom`, `Drift`, `Feathers`).
3. Draggable 3D cameras, and an optional CRT/phosphor post effect.
4. More VIZZ-style / ProjectM-inspired pieces (Dot Grid, Particle Dance, Textured Sphere, Polar Curves, Nostalgia) + deeper `Kyanite11/projectm` shader study.
5. Take `Impression` (flagship painterly piece) to the next level; test with real tracks across genres.

## Latest session
- **2026-11-30 · Gemini (Antigravity, local):** Round 9 — fixed Corona's D3D11 `pow()` NaN black-pixel plague + hardened `FlowArt`/`Aurora`, fixed Hallway's scroll-reset vibration (`uTravel`), fixed Fluid's blank light-mode ink + added 4 emitter modes, fixed Wisp's behind-camera spawn bug + built true 3D curved chase camera with depth motes, fixed Rings' frozen orbit + rendered shepherd moons & ring shadow, polished Bounce (3D rotation, exact contact, harmonic impact ripples), Mesh (edge-to-edge horizon wireframe), Binary (silky continuous waves + orbital bridge), Warp (abstract backlit star-vessel + wake), and Wash (continuous wet-on-wet glazes), and overhauled the UI (reordered Gallery with eye-candy first, crisp rounded tile hover, persistent dual Gallery+Tune drawers with canvas-click dismiss, Dark/Light theme toggle, translucent frosted glass, named Variants without duplicate rows, redesigned widow-free Live card, American English throughout). Verified live in browser on Windows WebGL2 (0 console/network errors) + clean build. Next: user live review of Round 9 and next art-direction priorities.

<!-- Next agent: replace the line above with your own entry (date · tool/model · what you did · what's next), and push the previous one into the history below. -->

## History
- **2026-11-30 · Gemini (Antigravity, local):** Switched Antigravity workflow from Cloud Project to local workspace (`D:\AI VIBE CODING\Furin`), fast-forward pulled Round 8 (`b4792a1`), verified local build & GitHub push, and synced cross-agent handoff docs.
- **2026-11-30 · Gemini (Antigravity, cloud):** Round 8 — added cross-agent `CLAUDE.md`/`AGENTS.md`/`GEMINI.md` sync rules, fixed Vite `allowedHosts` for live previews, rebuilt `Hallway` from scratch (5 architectural forms + true Fresnel reflections), upgraded `FlowArt` with ProjectM-inspired warp fields & soft atmospheric glow, elevated `Tunnel`, and replaced color-only variants with real structural geometry/modes across `Strings`, `Corridor`, `Slinky`, `Light Fall`, `Cymatics`, `Corona`, and `Aurora`. Verified all shaders & renders in headless Chrome + clean production build.
- **2026-11-30 · Claude Code (Opus):** finished round 7 (14 new pieces, numbered variants, Live card with Tour, Camera section, fixes) and created `HANDOFF.md`.
- Rounds 1–7: see `NIGHT-LOG.md`.
