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

## Current state (end of round 11)
- There are 39 active artworks (`Cosmos` 11, `Signal` 15, `Poster` 4, `Landscape` 3, `Painterly` 6); `Corridor` was folded into `Tunnel` (`Square Corridor`) and `Terrain` was folded into `Ridges` (`Terrain Mesh`).
- **Fixed & upgraded in round 11:**
  - **Real frosted glass blur + contrast fix** (`src/styles/base.css`, `src/styles/ui.css`, `src/app.ts`): removed `@media (prefers-reduced-transparency)` `--blur: none` override that prevented blur from rendering on Windows; applied `backdrop-filter: blur(22px) saturate(1.75)` directly on `.glass`, raised opacity (`0.52`/`0.56` dark, `0.64`/`0.70` light), lifted dark accent luminance, and kept active dock icons & tile titles crisp `--fg` so text stays effortlessly readable even over white paper (`Sumi`).
  - **Horizon restored** (`src/art/horizon.ts`): reverted cleanly to the classic retro-futurist synthwave perspective grid + cut sun + mountain range (retaining D3D11 `pow()` safety guards).
  - **Night Drive 3D cars** (`src/art/nightdrive.ts`): removed flat asphalt streaks and rebuilt optional traffic as vertical 3D perspective silhouettes + bumper taillights standing above the wet road with vertical reflections below (`Empty Dusk` default variant).
  - **Bounce defaults & Solstice edge fix** (`src/art/bounce.ts`, `src/art/solstice.ts`): set Bounce defaults to `size: 0.3`, `impact: 0.1`; sharpened Solstice Split Totem's center axis line with crisp `box()` caps.
  - **Camera Zoom sliders:** added `Zoom` under Camera in Tune for `Singularity`, `Mesh`, `Rings`, `Hallway`, `Orb`, and `Ridges`.
  - **Ridges + Terrain consolidation** (`src/art/waterfall.ts`, `src/art/registry.ts`): added silky-smooth longitudinal wireframe `Terrain Mesh` mode & variants to `Ridges` and retired choppy standalone `Terrain`.
  - **Structural upgrades:**
    - `Orb` (`src/art/orb.ts`): 4 kinetic 3D forms (*Classic Globe* + waveform halo, *Gyroscope*, *Spiral Shell*, *Harmonic Torus*).
    - `Lattice` (`src/art/lattice.ts`): 4 woven retro-futurist sculptures (*Woven Bowl*, *Hourglass Spire*, *Crown Halo*, *Mobius Weave*).
    - `Impression` (`src/art/impression.ts`): 4 genuine Monet-inspired painted worlds (*Giverny Pond*, *Sunset Sea*, *River Poplars*, *Haystacks*) with scene-specific brushwork flow angles.
- Updated `WISHLIST.md`, `HANDOFF.md`, and `NIGHT-LOG.md`.
- Production build (`npm.cmd run build`) and live Windows WebGL2 verification (including visual blur & contrast check over `Sumi`) pass with 0 console/shader/network errors.

## Open next steps (details in WISHLIST.md)
1. **Painterly breakthrough:** rework `Watercolor`, `Sumi`, and `Wash` so music interaction is unmistakable and fluid; explore a second flagship oil-painting piece inspired by `Impression`.
2. **ProjectM engine upgrades:** true multi-scale Gaussian blur pyramid (`blur1`/`blur2`/`blur3`) in `FlowArt` for silky atmospheric glow, plus phase-aligned waveform locking (`WaveformAligner`) for `Scope`, `Wave`, and `Slipstream`.
3. **Simple ↔ Advanced Tune mode + Interactive 3D cameras + CRT/phosphor post option** (draggable orbit on `Singularity`, `Rings`, `Orb`, `Mesh`).
4. **Portfolio-grade new artworks:** Ferrofluid / Liquid Metal, Polar Curves / Harmonic Spirograph, Refractive Glass Sphere, Dot Grid / Halftone relief, plus more chasing-line & retro-futurist Poster studies.
5. **Final gallery curation:** polish or retire remaining weaker pieces (`Bloom`, `Feathers`, `Embers`, `Rain` audit) so every single piece meets a portfolio bar.

## Latest session
- **2026-11-30 · Gemini (Antigravity, local):** Round 11 — fixed real frosted-glass `backdrop-filter: blur(22px)` (removed `prefers-reduced-transparency` kill-switch), boosted glass opacity + guaranteed high-contrast text/icons over bright paper (`Sumi`), reverted `Horizon` to its classic retro-futurist grid, rebuilt `Night Drive` with true 3D vertical cars above wet asphalt, tuned `Bounce` defaults (`size: 0.3`, `impact: 0.1`), sharpened `Solstice` Split Totem, added camera `Zoom` to `Singularity`/`Mesh`/`Rings`/`Hallway`/`Orb`/`Ridges`, folded `Terrain` into `Ridges` (`Terrain Mesh`), and upgraded `Orb` (4 kinetic 3D forms), `Lattice` (4 woven poster sculptures), and `Impression` (4 true Monet oil scenes). Updated `WISHLIST.md`, verified live on Windows WebGL2 (0 errors), built & pushed. Next: Painterly rework (`Watercolor`/`Sumi`/`Wash`), ProjectM multi-scale blur pyramid + phase-locked waveforms, or new portfolio-grade artworks / Simple↔Advanced UI.

<!-- Next agent: replace the line above with your own entry (date · tool/model · what you did · what's next), and push the previous one into the history below. -->

## History
- **2026-11-30 · Gemini (Antigravity, local):** Round 10 — built 3 brand-new artworks (`Singularity` black hole, `Slipstream` chasing perspective line art, `Solstice` retro-futurist poster), folded `Corridor` into `Tunnel`, removed 3D gradients & panel borders, added one-click canvas toggle and `Input gain`/`Reactivity` labels, fixed `Rings` moons, smoothed `Wisp` with Catmull-Rom silk splines, removed `Binary`'s connecting line, added `Bounce` Impact control, and upgraded `Watercolor`/`Orbits`.
- **2026-11-30 · Gemini (Antigravity, local):** Round 9 — fixed Corona's D3D11 `pow()` NaN black-pixel plague + hardened `FlowArt`/`Aurora`, fixed Hallway's scroll-reset vibration (`uTravel`), fixed Fluid's blank light-mode ink + added 4 emitter modes, fixed Wisp's behind-camera spawn bug, fixed Rings' frozen orbit, polished Bounce/Mesh/Binary/Warp/Wash, and overhauled Gallery/Tune/Live card/Dark-Light toggle/American English.
- **2026-11-30 · Gemini (Antigravity, local):** Switched Antigravity workflow from Cloud Project to local workspace (`D:\AI VIBE CODING\Furin`), fast-forward pulled Round 8 (`b4792a1`), verified local build & GitHub push, and synced cross-agent handoff docs.
- **2026-11-30 · Gemini (Antigravity, cloud):** Round 8 — added cross-agent `CLAUDE.md`/`AGENTS.md`/`GEMINI.md` sync rules, fixed Vite `allowedHosts` for live previews, rebuilt `Hallway` from scratch (5 architectural forms + true Fresnel reflections), upgraded `FlowArt` with ProjectM-inspired warp fields & soft atmospheric glow, elevated `Tunnel`, and replaced color-only variants with real structural geometry/modes across `Strings`, `Corridor`, `Slinky`, `Light Fall`, `Cymatics`, `Corona`, and `Aurora`. Verified all shaders & renders in headless Chrome + clean production build.
- **2026-11-30 · Claude Code (Opus):** finished round 7 (14 new pieces, numbered variants, Live card with Tour, Camera section, fixes) and created `HANDOFF.md`.
- Rounds 1–7: see `NIGHT-LOG.md`.
