# HANDOFF — shared notes between AI agents

This file is for **any AI agent** working on Fūrin (Claude Code, the Claude app, Gemini in Antigravity, etc.).
The user switches between tools. **Read this first. Update the "Latest session" section before you stop.**
Keep it short and current; move older entries down into the history section.

## What Fūrin is
A browser music visualizer: living artworks that react to music. Raw WebGL2 + Vite + TypeScript, no other dependencies.
Ask the user before adding any dependency. Run it with `npm run dev`; build with `npm run build`.

## Rules every agent must follow
- **Commit and push to `origin` at the end of every round of changes**, without asking. Confirm the push landed.
- **Graphics code** must follow `../GRAPHICS-PERFORMANCE-STANDARDS.md` (in the parent folder):
  - Shaders must suit Direct3D's FXC compiler, so dynamic loop bounds use `+ uZero_`.
  - Compile with `KHR_parallel_shader_compile` and poll for completion. Don't query compile or link status synchronously.
  - Cap the number of WebGL contexts and destroy them with `loseContext()`.
  - No "click to start" gates.
- **Taste rules** (from the user):
  - Never pulse or flash the whole frame. The music moves things *inside* the art.
  - The music must be **visibly shown as form**: spectrum, waveform, hits.
  - Hypnotic, warm, grainy and glowy. MilkDrop-but-tasteful is the north star; VIZZ.fm sets the breadth.
  - Keep a light Japanese touch, and work for all genres.
- Judge motion with music playing, not only from screenshots.

## Where things are
- `src/art/*.ts`: one file per artwork.
  - `src/art/registry.ts` sets the order and collections (Signal, Cosmos, Poster, Landscape, Painterly).
  - `src/art/types.ts` defines ArtworkDef, controls (`group: 'camera'`) and `variants`.
- `src/art/lib/flow.ts` is the FlowArt base, a MilkDrop-style feedback engine. Implement `warp()` and `draw()`; use `line()` for glowing polylines.
- `src/audio/`: analysis.
  - `features.ts` has 64 log spectrum bars, a 1024-sample wave, kick/snap envelopes, onsets and centroid.
  - `engine.ts` holds the demo tracks in `public/audio`.
- `src/app.ts` builds the UI, including the Tune panel: Variants, the Live card (Evolve / Drift colours / Cycle palettes / Tour / Shuffle with locks), Palette, Camera, Artwork, Motion and Presets.
- `src/core/stage.ts` handles rendering and settings.
- Dev console helpers: `window.art(id)`, `window.loop('test-funk.wav')`, `window.strip(name,n,ms,cols)` (contact sheet into `.snaps/`).
- **Docs:**
  - `WISHLIST.md`: the user's requests as a checklist, what has worked, open problems.
  - `NIGHT-LOG.md`: a detailed log for each round.
  - `BRIEF.md`: the original brief.

## Current state (end of round 7, commit after fdfb167)
- There are 38 artworks.
- **New in round 7:**
  - Spectrum, Studio, Hallway, Wisp, Mesh, Bounce, Fluid, Kaleidoscope, Light Fall, Binary.
  - Slinky and Lattice (posters).
  - Terrain, and Wash (watercolour).
- **UI added:** numbered Variants on almost every piece, the Live card with Tour, and a Camera section.
- **Fixed:** Ridges, Rings camera, Corona sky, Aurora trees, Cymatics, Wave glow/trails, Warp events, Night Drive, Horizon, Orbits, Tunnel shapes.
- The production build passes. Every piece costs under 5 ms per frame on an RTX 4090; Studio and Fluid are the heaviest.
- Saved settings in the browser may need **Reset** before new defaults show.

## Open next steps (details in WISHLIST.md)
1. An advanced-controls mode (VIZZ-style) and a general UI clean-up.
2. More VIZZ-style pieces: Dot Grid, Particle Dance, Textured Sphere, Polar Curves, Nostalgia.
3. Draggable 3D cameras, and an optional CRT/phosphor effect.
4. Take Impression (meant to be the flagship) to the next level.
5. Test with real tracks across genres; Bloom, Sumi and Drift are parked.

## Latest session
- **2026-11-30 · Claude Code (Opus):** finished round 7 (see above) and created this file. The user's next choice is either the advanced-controls mode or more visualizers.

<!-- Next agent: replace the line above with your own entry (date · tool/model · what you did · what's next), and push the previous one into the history below. -->

## History
- Rounds 1–7: see `NIGHT-LOG.md`.
