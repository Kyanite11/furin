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

## Current state (end of round 8)
- There are 38 artworks.
- **New / rebuilt in round 8:**
  - **Cross-agent handoff protocol:** added `CLAUDE.md` and updated `AGENTS.md` / `GEMINI.md` so Claude Code (including after `/compact`) and Gemini always sync via `origin/main` + `HANDOFF.md`.
  - **Vite preview fix:** added `server: { host: true, allowedHosts: true }` in `vite.config.ts` so remote live previews are not blocked with 403.
  - **Hallway rebuilt from scratch** (`src/art/hallway.ts`): zero-initialized linear ring buffer, `fwidth` anti-aliasing, accurate Schlick Fresnel floor reflections (no ceiling smear or negative distance fade), atmospheric vanishing mist, and 5 architectural forms (*Cathedral Columns*, *Light Lanes*, *Spectrogram Tiles*, *Vaulted Arch*, *Brutalist Monoliths*) + 6 structural variants.
  - **ProjectM-inspired `FlowArt` upgrade** (`src/art/lib/flow.ts`): added per-pixel `swirl`, radial `ripple`, diagonal softening, smooth edge fade, and 8-tap soft atmospheric `glow` halo in `SHOW`.
  - **Tunnel elevated** (`src/art/tunnel.ts`): added *Warp field* modes (*Clean*, *Vortex*, *Ripple*, *Drift*) and *Star* + *Harmonic* (nested live waveform ring) shapes while preserving *Classic*.
  - **Structural variants pass** on 6 formerly palette-only pieces: `strings.ts` (Harp/Loom/Fan/Weave + count), `corridor.ts` (Box/Archway/Diamond/Twin + twist), `slinky.ts` (Diagonal/Twin braid/Helix/Concentric + Circle/Square/Hexagon), `lightfall.ts` (Waterfall/Twin falls/Fountain/Curtain + density), `cymatics.ts` (Round/Square/Hexagon/Twin plates + Sand/Relief contours), `corona.ts` (Totality/Diamond ring/Magnetic dipole/Ice halo), `aurora.ts` (Spruce lake/Open sea/Fjord/Overhead crown + curtain layers).
- Production build (`npm run build`) and headless WebGL2 visual/shader verification across all 9 modified artworks pass with zero errors.
- Saved settings in the browser may need **Reset** (or picking a variant) before new defaults show.

## Open next steps (details in WISHLIST.md)
1. Remaining structural-variants audit on any remaining palette-heavy pieces (`fluid`, `rain`, `waterfall`, `orb`, `orbits`, `lattice`, `rings`, `embers`, `horizon`).
2. Simple ↔ Advanced controls mode (VIZZ-style) + general UI clean-up & gallery curation (retiring/parking weaker pieces).
3. Draggable 3D cameras, and an optional CRT/phosphor post effect.
4. More VIZZ-style pieces: Dot Grid, Particle Dance, Textured Sphere, Polar Curves, Nostalgia.
5. Take Impression (flagship painterly piece) to the next level; test with real tracks across genres.

## Latest session
- **2026-11-30 · Gemini (Antigravity, local):** Switched Antigravity workflow from Cloud Project to local workspace (`D:\AI VIBE CODING\Furin`), fast-forward pulled Round 8 (`b4792a1`) from `origin/main` into local files, verified local `npm run build` and GitHub push access, and updated `CLAUDE.md`/`AGENTS.md`/`GEMINI.md`/`HANDOFF.md` so both Claude Code and Antigravity share the local workspace + GitHub (`origin/main`) seamlessly. Next: user live review of Round 8 + either finish structural variants pass on remaining pieces or tackle Simple/Advanced UI polish & gallery curation.

<!-- Next agent: replace the line above with your own entry (date · tool/model · what you did · what's next), and push the previous one into the history below. -->

## History
- **2026-11-30 · Gemini (Antigravity, cloud):** Round 8 — added cross-agent `CLAUDE.md`/`AGENTS.md`/`GEMINI.md` sync rules, fixed Vite `allowedHosts` for live previews, rebuilt `Hallway` from scratch (5 architectural forms + true Fresnel reflections), upgraded `FlowArt` with ProjectM-inspired warp fields & soft atmospheric glow, elevated `Tunnel`, and replaced color-only variants with real structural geometry/modes across `Strings`, `Corridor`, `Slinky`, `Light Fall`, `Cymatics`, `Corona`, and `Aurora`. Verified all shaders & renders in headless Chrome + clean production build.
- **2026-11-30 · Claude Code (Opus):** finished round 7 (14 new pieces, numbered variants, Live card with Tour, Camera section, fixes) and created `HANDOFF.md`.
- Rounds 1–7: see `NIGHT-LOG.md`.
