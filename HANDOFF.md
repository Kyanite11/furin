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

## Status: ready to ship (round 15)
The user considers Fūrin finished for the portfolio. Favour fixes over features. `CASE-STUDY.md` holds the portfolio and résumé material. Before relying on it in public, test phones, Safari and a low-end laptop (not done).

## Current state (end of round 14b, plus round 15 in NIGHT-LOG)
- There are **43 active artworks** in eight groups:
  - Flow 6: fluid, lightfall, kaleido, mandala, cymatics, embers
  - Line 11: harmonics, loom, currents, wisp, strings, slipstream, wave, ridges, contours, mesh, scope
  - Cosmos 6: tunnel, rings, singularity, binary, corona, warp
  - Form 4: orb, ferrofluid, bounce, hallway
  - Painterly 4: impression, nocturne, watercolor, sumi
  - Poster 5: slinky, Voyage (id `deco`), solstice, orbits, lattice
  - Landscape 5: horizon, aurora, caustics, nightdrive, rain
  - Meters 2: spectrum, studio
- Retired (code kept): bloom, wash (round 14b), calligraphy, codex, murmuration, harmonograph, corridor, terrain, feathers.
- **Round 14b** (details in NIGHT-LOG):
  - New demo music.
  - Evolve rules: continuous sliders and camera evolve; option controls are opt-in and dissolve via `Stage.holdAndFade()`. No panel shift.
  - Drift breathes the zoom.
  - Ferrofluid AA plus the Sphere and Molten forms.
  - Rain in screen-space perspective.
  - Horizon palms and road.
  - Watercolor continuous growth.
  - Cymatics real sand.
  - Binary triple and two pairs.
  - Wisp particles slider, Slipstream stars, Fluid Waterfall.
  - Fixes: Radial ring seam, Voyage fan slivers.
- **Round 14 summary** (details in NIGHT-LOG):
  - UI:
    - Regrouped gallery.
    - Bottom-bar now-playing relayout with a hover cue.
    - Music fade-in.
    - Evolve covers motion (and camera, opt-in) with a clearer state.
    - Palette-hover paper-mode fix.
    - `ArtworkDef.drift`: a camera Drift control plus a stage sway.
  - Rebuilt: Ferrofluid (heightfield pool), Spectrum, Studio (VU meters), Voyage.
  - New: Loom and Currents (line art).
  - Fluid: 16 variants.
  - Fixes: Slipstream far fade, Hallway legibility, Rain motion, Watercolor forever, Lattice Möbius, Aurora shore, Singularity zoom, Orb default.
- **New engine notes:**
  - `Stage.previewPalette(colors, dark?)`.
  - `ArtworkDef.drift` makes `registry.ts` push a `camDrift` camera control, and `Stage.orbitFor()` adds the sway.
  - The Evolve settings have `incl` (camera ids opted in).
  - App `MOTION_EVOLVE` lists the motion sliders Evolve may wander.

## Round 13 summary
- There are **43 active artworks** (`Cosmos` 11, `Signal` 17, `Poster` 5, `Landscape` 4, `Painterly` 6). Retired (code kept): calligraphy, codex, murmuration, harmonograph, corridor (→ Tunnel), terrain (→ Ridges), feathers.
- **Round 13 (Claude Code), after the user's long review:**
  - **Bugs fixed:**
    - **Evolve and Surprise skip hidden structure controls** (form/mode) and **camera controls**. Evolve was swapping Orb's form every 25–50 s ("it changes back to the old look") and wandering its zoom.
    - **FlowArt `keep: 0` now truly means no trail.** The clamp kept about 80% of the previous frame and smeared Wave and Ridges into fog.
    - **Mesh** flies instead of turning: dragging strafes and changes altitude, each row spans exactly the visible width (no sheet edges), the horizon line sits at the sea's far edge, and the default view is higher and wider.
    - **Singularity:** the companion is a crisp star behind the hole (analytic closest approach per ray step), and the stream fades at both ends (no hard rectangle).
    - **Stage recovery:** after a GPU reset the stage retries context creation every 5 s for a minute.
    - Tooltips for re-rendered controls.
  - **New:**
    - **Mouse-wheel zoom** on any artwork with a Zoom camera control.
    - **Guide** (`?` in the bar, the `?` key): a friendly how-to with start, look around, make it yours, what you are seeing, shortcuts, and credit to Stefan.
    - **Deco** (Poster): a flat deco poster in which every shape is a band. Compositions: Sunburst, striped-sun Blinds, Steps, Fan.
  - **Fluid:**
    - Eight currents: Ring (now a turning ring with arms), Twin jets, Vortex, Shear, plus new **Incense**, **Orbiting pens**, **Ink drops** and **Pulse**.
    - Three looks: Glow, Silk (lit relief) and Marbled (suminagashi).
    - Ten variants and a buoyancy pass.
    - 32-bit dye with a small constant **haze cut** (the `uCut` clamp applies to dye only; velocity is signed).
    - Water clears when the current changes.
  - **Spectrum:** **Skyline** (3D rows of extruded bars, instanced faces, painter's sort, draggable), Petals circle, **Riso** halftone print (replacing the flat Print), LED glow, eight variants.
  - **Wave:**
    - The lower half is a calm water reflection; peaks are softened and line ends fade.
    - Dawn is the default palette.
  - **Painterly legibility:**
    - Watercolor sites gather buds while their band plays and bloom again and cluster on swells.
    - Wash draws a live **pencil underdrawing** of the next hill that traces the spectrum.
    - In Sumi, kicks drop ink near the brush.
    - Nocturne is calmer: repainting follows the phrase as translucent glazes, halos swell over seconds, and the sky turns slower.
  - **Ferrofluid:** magnetic pulse on kicks, a travelling ripple around the spikes, charged tips that glow with their band, a tumble, and a safe stride outside the spike shell (cheaper).
  - **Night Drive:** real cars (rounded body, sloped cabin and glass, tyres, contact shadow, light bars and brake light or headlamps with glare) and real street lamps (tapered poles, curved arms, lamp heads, a light cone), with analytic anti-aliasing.
  - **Smaller changes:**
    - Slinky defaults to Helix coil (with a one-time migration of saved settings).
    - Hallway is calmer and more reactive (kicks travel down the hall).
    - Embers are stronger; Cymatics has more grain.
    - New variants for Light Fall, Kaleidoscope and Binary.
- Verified: the build is clean. A live sweep of all 43 artworks with music showed 0 shader failures and no context loss.

## WARNING: GPU resets
- In round 13, a Ferrofluid experiment (four smooth-union satellite droplets plus a bounding sphere 2.75× larger) **reset the GPU**. That killed WebGL in every pane tab, and Chrome then blocked WebGL until the pane was closed and reopened.
- The droplets were removed. **Measure a heavy raymarch's GPU time with a short run before leaving it on, and keep step counts modest.**

## Round 12 summary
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
1. Deploy `dist/` to the portfolio site (static files; needs HTTPS for tab, system and microphone audio).
2. Test on phones, Safari and a low-end laptop.
3. Optional later: one more painterly piece, only if it can be really good.

## Latest session
- **2026-12-16 · Claude Code (Opus 5.5):** Bug fix: after fullscreen, or after clicking the canvas to hide the panels and clicking again to bring them back, the gallery showed blank thumbnails for a long time. Each reopen makes a new `PreviewRenderer`, which built its artworks in `requestIdleCallback`, and a busy page (a fullscreen artwork) has almost no idle time. On desktop they are now built from the frame loop, two per frame, visible tiles first. Checked on a page with no idle time at all: visible tiles ready in 0.3 s, all 43 in about 0.6 s (before: none after 13 s). The site copy at stefantilke.com/lab/furin/ was refreshed. Next: try it on a real phone.

<!-- Next agent: replace the line above with your own entry (date · tool/model · what you did · what's next), and push the previous one into the history below. -->

## History
- **2026-12-03 · Claude Code (Opus 5.5):** Phones were slow with the gallery open, because every thumbnail built its artwork and compiled its shaders at once. `src/ui/previews.ts` now has a phone and tablet path (coarse pointer, the same test Stage uses): an artwork is built only when its tile scrolls near, one at a time, at most 8 are kept alive (a tile that scrolled away keeps its last picture), and one tile is drawn per ~16 ms. Desktop is unchanged (checked: all 43 still build and run). Next: try it on a real phone.
- **2026-12-02 · Claude Code (Opus 5.5), from the portfolio session:** Fūrin never starts music on its own. `onReady()` used to try `playDemo()` for returning visitors; opened from the case study the browser allowed it and it played at once. Now it opens silent with the welcome (or "Click anywhere to listen") and starts on a click or key. Capture scripts must start it themselves.
- **2026-12-02 · Claude Code (Opus 5.5):** Round 15, the shipping round. Welcome screen, centered hint, round dots and in-place toggles, paintings rest without music, Fluid ring slider, Horizon lane light (palms removed), seamless Radial, service worker fix, `CASE-STUDY.md`. 15b: the Listen list is split into your music and demos, one `--on` token for every selected state (no strokes), and a tinted Welcome button. Next: deploy; test other devices.
- **2026-12-01 · Claude Code (Opus 5.5):** Round 14b, the user's follow-up.
  - New demo music: Haydn "Lark", and "Chillwave Nightdrive" by Bogart VGM (CC BY 3.0; credit and a link to facebook.com/BogartVGM are in the demo's source line). Spring At Last was dropped (the user disliked it). Bach's Goldberg always plays first.
  - Ferrofluid's stair-stepped rim is fixed: the march now always tests the last sample exactly at the plate, plus coverage AA.
  - Evolve: dissolves, opt-in options, no shift.
  - Drift zoom.
  - Rebuilt: Ferrofluid AA plus spheres, Rain perspective, Cymatics sand, Watercolor growth.
  - Horizon palms and road; Binary 3 and 4 stars; Wisp particles; Slipstream stars; Fluid Waterfall.
  - Bloom and Wash retired.
  - Next: polish for the portfolio and a possible painterly piece.
- **2026-12-01 · Claude Code (Opus 5.5):** Round 14, the user's long list.
  - Regrouped and reordered gallery, bottom-bar relayout, music fade-in, Evolve on every non-Look slider.
  - Palette-hover fix, camera drift.
  - Ferrofluid, Spectrum and Studio rebuilt; Deco becomes Voyage.
  - New Loom and Currents.
  - 16 Fluid variants.
  - Slipstream, Hallway, Rain, Watercolor, Lattice, Aurora, Singularity and Orb fixed.
  - Next: demo music (awaiting the user's OK), painterly and line-art ideas, Hallway styles.
- **2026-11-30 · Claude Code (Opus 5.5), round 13b:** the user reported Fluid looked broken and Nocturne vibrated. Fluid dye rendering reverted to the original (16-bit dye, no haze clamp, original amounts and linger; new currents and looks kept). Nocturne: setPalette (called every frame) was restarting the full underpainting every frame; fixed. Next: confirm both with the user.
- **2026-11-30 · Claude Code (Opus 5.5):** Round 13.
  - Bug fixes:
    - Orb's look switching (Evolve).
    - Mesh camera and edges.
    - The Singularity object.
    - Trail smear.
    - GPU-reset recovery.
  - Added wheel zoom and the Guide.
  - New Deco poster.
  - Fluid ×8 currents, ×3 looks, 10 variants.
  - Spectrum Skyline, Petals and Riso.
  - Wave reflection.
  - Painterly legibility (buds, pencil line, ink drops); Nocturne calmer.
  - Ferrofluid pulse, ripple and glowing tips.
  - Night Drive cars and lamps.
  - Slinky Helix default; Hallway, Embers, Cymatics, and variants.
  - Next: real-music review, Slipstream and Contours, more line art and posters.
- **2026-11-30 · Claude Code (Opus 5.5):** Round 12.
  - Engine: FlowArt blur pyramid plus haze; phase-locked waveform.
  - Fixed the half-float fade bug, which bleached Watercolor, Sumi and Wash.
  - New: Harmonics, Ferrofluid, Caustics, Nocturne. Watercolor rebuilt as a botanical study; Sumi subjects and variants; Wash sun; Feathers retired.
  - UI: draggable 3D cameras, Tune Simple/Advanced, an Advanced Look section with CRT; a tooltip fix.
  - Next: judge the new pieces with real music; Impression and Nocturne polish; more VIZZ breadth.
- **2026-11-30 · Gemini (Antigravity, local):** Round 11 — fixed real frosted-glass `backdrop-filter: blur(22px)` (removed `prefers-reduced-transparency` kill-switch), boosted glass opacity + guaranteed high-contrast text/icons over bright paper (`Sumi`), reverted `Horizon` to its classic retro-futurist grid, rebuilt `Night Drive` with true 3D vertical cars above wet asphalt, tuned `Bounce` defaults (`size: 0.3`, `impact: 0.1`), sharpened `Solstice` Split Totem, added camera `Zoom` to `Singularity`/`Mesh`/`Rings`/`Hallway`/`Orb`/`Ridges`, folded `Terrain` into `Ridges` (`Terrain Mesh`), and upgraded `Orb` (4 kinetic 3D forms), `Lattice` (4 woven poster sculptures), and `Impression` (4 true Monet oil scenes). Updated `WISHLIST.md`, verified live on Windows WebGL2 (0 errors), built & pushed. Next: Painterly rework (`Watercolor`/`Sumi`/`Wash`), ProjectM multi-scale blur pyramid + phase-locked waveforms, or new portfolio-grade artworks / Simple↔Advanced UI.
- **2026-11-30 · Gemini (Antigravity, local):** Round 10 — built 3 brand-new artworks (`Singularity` black hole, `Slipstream` chasing perspective line art, `Solstice` retro-futurist poster), folded `Corridor` into `Tunnel`, removed 3D gradients & panel borders, added one-click canvas toggle and `Input gain`/`Reactivity` labels, fixed `Rings` moons, smoothed `Wisp` with Catmull-Rom silk splines, removed `Binary`'s connecting line, added `Bounce` Impact control, and upgraded `Watercolor`/`Orbits`.
- **2026-11-30 · Gemini (Antigravity, local):** Round 9 — fixed Corona's D3D11 `pow()` NaN black-pixel plague + hardened `FlowArt`/`Aurora`, fixed Hallway's scroll-reset vibration (`uTravel`), fixed Fluid's blank light-mode ink + added 4 emitter modes, fixed Wisp's behind-camera spawn bug, fixed Rings' frozen orbit, polished Bounce/Mesh/Binary/Warp/Wash, and overhauled Gallery/Tune/Live card/Dark-Light toggle/American English.
- **2026-11-30 · Gemini (Antigravity, local):** Switched Antigravity workflow from Cloud Project to local workspace (`D:\AI VIBE CODING\Furin`), fast-forward pulled Round 8 (`b4792a1`), verified local build & GitHub push, and synced cross-agent handoff docs.
- **2026-11-30 · Gemini (Antigravity, cloud):** Round 8 — added cross-agent `CLAUDE.md`/`AGENTS.md`/`GEMINI.md` sync rules, fixed Vite `allowedHosts` for live previews, rebuilt `Hallway` from scratch (5 architectural forms + true Fresnel reflections), upgraded `FlowArt` with ProjectM-inspired warp fields & soft atmospheric glow, elevated `Tunnel`, and replaced color-only variants with real structural geometry/modes across `Strings`, `Corridor`, `Slinky`, `Light Fall`, `Cymatics`, `Corona`, and `Aurora`. Verified all shaders & renders in headless Chrome + clean production build.
- **2026-11-30 · Claude Code (Opus):** finished round 7 (14 new pieces, numbered variants, Live card with Tour, Camera section, fixes) and created `HANDOFF.md`.
- Rounds 1–7: see `NIGHT-LOG.md`.
