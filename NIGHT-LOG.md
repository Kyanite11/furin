# Fūrin — Night log

## Round 16b (2026-12-16): blank gallery thumbnails after fullscreen

- The user saw blank thumbnails for a long time after fullscreen, or after hiding the panels with a canvas click and bringing them back.
- Cause: every reopen builds a new `PreviewRenderer`, and the desktop path built each artwork in `requestIdleCallback` (no timeout). A busy page, such as a fullscreen artwork, has almost no idle time, so builds trickled in. The `?drive` test mode showed the same: idle callbacks never fired there.
- Fix: `PreviewRenderer.fill()` builds two artworks per frame from the frame loop, visible tiles first. The phone path (`manage()`) is unchanged.
- Measured on a page with no idle time, after closing and reopening the gallery with canvas clicks: the 6 visible tiles were ready after 0.3 s, all 43 built after 0.6 s, no failures, no console errors. Before: 0 built after 13 s.
- The site copy (stefantilke-site `site/public/lab/furin/`) was refreshed with `node tools/lab/furin.mjs`.

## Round 16 (2026-12-03): lighter gallery on phones

- The user found phones slow with the gallery open. Cause: opening it built all 43 artworks and compiled all their shaders at once, then kept them all in GPU memory.
- `PreviewRenderer` takes a lite path when `(pointer: coarse)` matches: tiles are built only within 160 px of the gallery's scrolled view (an IntersectionObserver rooted on `.gallery-body`), one compile at a time, at most `LITE_MAX = 8` alive. The tile seen longest ago is released first, and its canvas keeps the last frame. One tile is drawn per ~16 ms, also on 120 Hz screens.
- Desktop takes the old path unchanged.
- Checked at 375×812 with touch emulation: never more than 8 alive, scrolling builds the new tiles within a few seconds, no console errors. Checked on desktop: all 43 build and get ready.
- Testing note: in the browser pane, `requestIdleCallback` never fires with `?drive`, so desktop thumbnails stay blank there. Test the desktop gallery without `?drive`, in a fronted tab.

## Round 15b (2026-12-02): last UI polish

- **Listen to:** split into "Your music" and "Demo music". Only the source actually in use is marked ("Playing" for a track, "Listening" for a tab, the computer or the room). Every demo used to be marked.
- **One token for on / selected,** `--on` in `base.css` (a tint of the artwork's color, no stroke). Variants, Live toggles, segmented buttons, text toggles and the evolve icons all use it. Shuffle has the same resting color as its neighbours.
- **Shuffle** has its own card: it is a one-time action, not part of Live.
- **Welcome:** the button is tinted from the artwork's color, with no outline (keyboard users still get a focus ring on Tab). The bottom bar stays visible while the card is open.

## Round 15, the shipping round (2026-12-02, Claude Code / Opus 5.5)

- **Welcome screen** on the first visit (`App.showWelcome`, pref `welcomed`; add `?welcome` to the URL to see it again). Any click, Enter or Esc begins.
- **Start hint** is centered (the shared `.pop` animation's `transform: none` had cancelled its centering).
- **Live card:** one shared `.dot` (hollow off, filled on), drawn with circular gradients so fractional pixels can't squash it. The Colors, Artwork and Motion chips are the same toggle as the ones above. Toggles update in place through `liveSync`; measured: nothing else in the panel moves. Shuffle and Surprise dissolve.
- **Groups:** Painterly, Poster, Landscape, Meters (Poster now comes before Landscape).
- **Paintings rest:** new `Frame.rest` (0 while music plays or in Ambient, easing to 1 when it stops). Impression, Nocturne, Watercolor and Sumi hold still at 1. Measured with the grain off: the change over 4 s when paused equals the capture noise. Impression's stroke rate also follows loudness more steeply.
- **Fluid:** "Ring center" slider (param `ring`, 0.50 to 1.00, default 0.70), shown only for the ring current through the new `ControlDef.when`. The push scales with the ring's size, so it doesn't spin faster when smaller. Fluid's defaults equal the Nebula Ring variant, which Tune now highlights on a first visit.
- **Horizon:** palms removed. The last two seconds of the spectrum run down the grid lines toward the viewer ("Lane light").
- **Spectrum:** Radial petals are drawn with their neighbours (no hard glow rays), and no style has dead bars at the treble end.
- **Service worker:** it still listed the deleted Gymnopédie file, which would have made its install fail in production. Fixed, version bumped to v3. **Update `SHELL` in `public/sw.js` whenever a demo track changes.**
- The build now removes the local `test-*.wav` files from `dist/`.
- Verified: build clean, all 43 artworks load with 0 errors. The items left unchecked in round 14b (Waterfall, Radial ring, Voyage fan, Slipstream stars, Bounce, Evolve panel) were checked.
- **Testing tip:** use `http://furin-test.localhost:5178/?drive`. It is a separate origin, so tests can't change the user's saved settings.

## Round 14b (2026-12-01, Claude Code / Opus 5.5): the user's follow-up notes

- **Demo music:** Gymnopédie is replaced by Haydn's String Quartet Op. 64 No. 5 "The Lark", I. Allegro moderato (Musopen String Quartet, public domain). It is the 8.4 MB mp3 that Wikimedia Commons transcodes from its FLAC master, `public/audio/haydn-lark-allegro.mp3`. There is a new lo-fi track, "Spring At Last" by HoliznaCC0 (CC0, Free Music Archive, 320 kbps), `public/audio/holizna-spring-at-last.mp3`.
- **Evolve rules:**
  - Every continuous slider evolves by default, camera sliders included (Orb's zoom and drift and so on).
  - Controls that pick between options (integer steps: scenes, compositions, plate shapes, ball counts) are opt-in. When Evolve changes one, the picture dissolves over about 2.4 s instead of jumping.
  - The dissolve is the new generic `Stage.holdAndFade()`, which copies the current output and fades it out through the finisher. Variant clicks and option-button clicks use it too.
  - Wander toggles are always present, dimmed while Evolve is off, so turning Evolve on no longer shifts the panel. The state dots are round.
- **Camera:** the drift also breathes the zoom slowly (`Frame.orbit.zoom`; Orb, Ferrofluid, Lattice, Spectrum Skyline and Bounce read it). Bounce has a Zoom camera control (the wheel works) and a drift.
- **Fluid:** Curtain is now **Waterfall** (the spectrum pours down from the top edge).
- **Spectrum Radial and Studio scope:** the waveform ring is mirrored, so it closes with no seam.
- **Voyage Fan:** each ray is evaluated with its neighbours, which removes the dashed slivers between rays.
- **Wisp:** a Particles slider (down to 0 for clean wisps).
- **Slipstream:** a quiet field of slowly twinkling stars.
- **Ferrofluid:**
  - Two samples per pixel on tier 2+.
  - Rounded spike tips, and spikes that end inside their hex cell (no creases).
  - Feathered softboxes.
  - The old spherical drop is back as the **Sphere** and **Molten** forms (`src/art/ferrosphere.ts`, driven by Ferrofluid).
- **Rain:** the pond is simulated in screen space with perspective built into the wave equation. Wave speed falls with distance, and the vertical speed falls more, so rings are flat ellipses that shrink toward the far shore. The fake rain streaks in the air are gone.
- **Horizon:** palm silhouettes (feathered, drooping fronds, a slight sway with the bass) and an optional road whose centre dashes walk with the grid. New variants: Outrun and Open plain.
- **Binary:** Triple (a turning triangle) and Two pairs (two close pairs orbiting each other) variants.
- **Watercolor grows continuously:** every 11–19 s a new branch, vine or stem cluster is added in the emptiest part of the sheet (`freeSpot`), each with its own blossom sites (`Site.job`). The global fade makes room. A fresh sheet only on a subject change.
- **Cymatics rebuilt as real sand:**
  - 30–80k GPU grains in an f32 ping-pong texture.
  - Each grain slides toward the nodal line and hops in proportion to the local vibration and the music's loudness.
  - Grains lie still in silence and migrate when the mode changes.
  - Drawn as one batch of points.
- **Retired:** Bloom and Wash (code kept).
- **Verified:** build clean; new pieces checked in the browser.

## Round 14 (2026-12-01, Claude Code / Opus 5.5): the user's round-14 notes

**Gallery and UI**
- Groups are now Flow, Line, Cosmos, Form, Painterly, Landscape, Poster, Meters (no more "Signal"; Cosmos holds only space pieces). Favourites lead each group. Spectrum and Studio sit alone in Meters at the bottom. No border on the thumbnails.
- Bottom bar: the artwork name and the waveform share one line; the track sits below with a small caret; the whole block gets a soft wash on hover.
- Music fades in over 4 s on the first start (autoplay and first click).
- Evolve now covers Reactivity and Speed too, and camera controls opt in per slider. Rows that evolve say "evolving", and the toggle sits in a lit well (clearer on and off states).
- Bug: hovering a palette swatch used the committed palette's light/dark mode, so Fluid "Ink on paper" previewed as a white screen. `previewPalette(colors, dark)` now carries the hovered palette's own mode.
- Camera drift: `ArtworkDef.drift` adds a Drift camera control and the stage adds a slow two-sine sway to `Frame.orbit` (Orb, Ferrofluid, Lattice, Spectrum; Lattice is now draggable). The Camera section shows in Simple mode as well.
- Fluid is the first artwork for new visitors.
- One-time migration `migrated.r14`: Orb moves to Spiral shell, and Singularity's zoom resets to the new default.

**Pieces**
- Fluid: four new currents (Galaxy, Inkblot = a mirrored Rorschach blot pressed on every beat, Fountain, Curtain = the spectrum rising from the floor as dye), Indigo and Cosmos palettes, and six new variants (16 in all). A "Binary" current (two orbiting whirlpools) destabilised the sim and was replaced by Curtain.
- Ferrofluid rebuilt: a pool on a steel plate as a heightfield march, with hexagonal Rosensweig spikes, a ring of spikes per band (bass in the middle), kick ring waves, and studio softbox reflections fixed in the room. Forms: Pool, Crown, Field, Mound. 60 fps. Pool edges are meniscus-rounded, because vertical walls break the march.
- New line pieces: **Loom** (times-table string art, pins lit by band; Circle, Star stitch, Square, Twin) and **Currents** (700 pens drawing streamlines, each as fast as its band; Drift, Vortex, Rivers, Petals).
- Spectrum rebuilt (Glass, Dots, Mirror, Radial, Skyline). The scale follows the running peak, and the palettes are tasteful (no green/red LED).
- Studio rebuilt as instruments: Console, Meter bridge (four analog VU meters with spring needles), Scope, Waterfall. The wave auto-gains.
- Deco is renamed **Voyage** (the id stays `deco`), with a printed margin, banded skies, stars, ringed planets, a sea with reflection bars, and a skyline with windows.
- Slipstream: the camera sits 25 units behind the newest slice, the far end fades in through a haze (and thins with distance), and line widths follow true perspective.
- Hallway Cathedral: each lit bay's top edge is that moment's spectrum (bass to treble across the bay), scaled to the running level.
- Rain: drifting clouds (over the moon and in the water), moving mist, a constant swell under the moon glade, rain in two depths, softer near rings.
- Watercolor never stops: blossoms charge while their band plays and re-bloom around the site (paler, never on top of it); racemes and stems regrow every ~22 s; a new composition every ~90 s; old paint fades faster (half-life 32 s).
- Lattice Möbius: flat loops on a ring that turn half a turn on the way round, a real one-sided band, with nothing passing through the middle.
- Aurora Boreal lake: a low bank of land under the trees.
- Singularity's zoom range is remapped (the default is the old 0.16 view; it can't push in too far). Orb defaults to Spiral shell.

**Verified:** `npm run build` is clean. A live sweep of all 45 artworks showed every one ready, 0 console errors and no context loss. Ferrofluid runs at 60 fps.

**Testing note:** `full()` snapshots render at 1.6:1. FlowArt pieces keep their framebuffer at the pane's aspect, so their snapshots look stretched (circles become ovals); the live view is correct.

## Round 13 (2026-11-30, Claude Code / Opus 5.5): the user's long review

- **Bugs:**
  - Evolve and Surprise now skip hidden and camera controls. This was the cause of Orb "switching back to the old look"; no freeze could be reproduced, as frames held at 16.7 ms.
  - FlowArt `keep: 0` was keeping about 79% of the previous frame (smear in Wave and Ridges).
  - Mesh drag rotated toward the sheet's ends, so it now flies over a view-filling sea.
  - Singularity's companion swept past the lens as a pale blur; it is now a crisp star behind the hole.
  - A Fluid regression of my own: the dye-only haze clamp was applied to signed velocity too (dye in one quadrant). Fixed.
- **The GPU reset:**
  - Ferrofluid with four smooth-min satellites and a larger bounding sphere reset the GPU. WebGL was dead in all pane tabs, and recovery failed because Chrome blocks new contexts afterwards.
  - The pane needed closing and reopening.
  - Satellites removed. The stage now retries for a minute. Ferrofluid was made cheaper (stride to the spike shell).
- **New and reworked:**
  - Deco poster; Fluid (eight currents, three looks, ten variants); Spectrum (Skyline, Petals, Riso); the Guide; wheel zoom.
  - Wave reflection; Night Drive cars and lamps; painterly legibility; Nocturne calm; Ferrofluid pulse, ripple and tips.
  - Slinky Helix default.
- **Verified:**
  - Build clean.
  - All 43 artworks swept with music: no failures, no context loss.
  - Tested at an emulated 1600×1000, because the pane was small. A tiny pane makes dense line pieces such as Wave look like fog.

## Round 12 (2026-11-30, Claude Code / Opus 5.5): Gemini's art-director list

- **Engine:**
  - FlowArt now has a blur pyramid: three levels at 1/2, 1/4 and 1/8 resolution, using a 13-tap Jimenez downsample with a tent upsample.
    - The show pass's glow now samples it, replacing the old 8 taps that could ghost on thin lines.
    - New warp parameter `haze`: aging trails melt toward their blur while the newest marks stay crisp.
    - Custom show shaders can include `BLUR_GLSL`.
    - A/B against the previous engine on Tunnel shows the same look with a smoother halo.
  - Waveform phase lock (`engine.ts align()`):
    - The 1024-sample window starts at a rising zero crossing of the low-passed signal.
    - The crossing chosen is the one most correlated with the previous frame, with a slight preference for the newest audio.
    - Verified live: windows start at about 0 and rise.
- **The half-float bug:**
  - Measured Watercolor's pigment buffer: −35 % every 2 s (a half-life of about 3 s, against the intended 45 s).
  - The cause: RGBA16F render-target writes truncate, five sim steps per frame.
  - Fix: `Target`/`PingPong` got an `f32` option.
    - Watercolor MRT, Sumi and Wash use it.
    - Wash only when `EXT_float_blend` exists, because it blends.
  - This is very likely why the painterly pieces "never felt right" across rounds.
- **New:**
  - **Harmonics:** an epicycle curve with harmonics 1 ± kS from six band groups.
    - Forms: Rosette, Lissajous (x:y from the interval between the two strongest pitches, crossfading), Machine (gear circles, arms and a pen with fresh ink behind it), Nautilus (sinking shell).
    - It is the first piece to use `haze`.
  - **Ferrofluid:** a single-pass raymarch.
    - Spikes sit on an inverse spherical Fibonacci lattice, each one a band (treble on top); beats climb the drop.
    - Studio softbox and strip reflections; silhouette anti-aliasing.
    - Molten uses a 12-lobe smooth sum because the lattice creases at low counts.
  - **Caustics:**
    - A wave-equation sim at 220 rows.
    - A 300×170 ray grid refracted onto the floor; the intensity of each landed triangle is its original area divided by its landed area (Evan Wallace's method).
    - Three channels with different refractive indices give the dispersion.
    - Plus a seven-wave swell that keeps the caustic net alive, petals with shadows, and four floors.
  - **Nocturne:** Impression's stroke engine with one stream function.
    - That function combines currents, two vortices, and log rings around each star and the moon. Strokes run along its contours, and the colour bands follow it too.
    - Star halos and their repaint bursts follow the bands.
    - The Village layout is mirrored, to stay an original composition rather than a copy of a famous painting.
- **Rebuilt:**
  - **Watercolor:** the sim is kept, but the wandering brush is replaced by composed botanical subjects. There are eight band sites that bloom when their band rises above its slow mean.
    - Petals use a pale-rimmed path, followed by a heart bled in wet and dry stamens.
    - The structure is drawn fast enough that it dries as one stroke, so no beading.
    - Recomposing the same subject fades the old painting out first.
  - **Sumi:** a Subject control leans the motif weights (and makes ensō frequent); six variants.
  - **Wash:** the sun is a 40-point disc with little deformation.
  - **Feathers:** retired.
- **UI:**
  - Draggable cameras (stage orbit with inertia, capped flick, hold-then-release stays put).
  - Simple/Advanced Tune switch.
  - Advanced Look section: grain, bloom and vignette multipliers, plus CRT (barrel distortion, convergence error, scanlines, aperture-grille mask).
  - Tooltip guard for controls that were re-rendered away.
- **Verified:** build clean; all 42 pieces swept live with music: 0 console or shader errors, 1.2–5.3 ms GPU per frame on an RTX 4090 including gallery tiles.
- **Caveats:**
  - Checks used the synthetic funk loop, not the user's music.
  - I tested in a second browser tab, because the user was browsing the main one.

## Round 11 (2026-11-30, Gemini): Real frosted glass blur + contrast, Horizon revert, Zoom, 3D Night Drive, Ridges+Terrain, Orb/Lattice/Impression upgrades

- **Frosted glass & contrast (`base.css`, `ui.css`, `app.ts`):** removed `@media (prefers-reduced-transparency)` `--blur: none` override that prevented blur from showing on Windows; applied `backdrop-filter: blur(22px) saturate(1.75)` directly on `.glass`, raised opacity (`0.52`/`0.56` dark, `0.64`/`0.70` light), lifted dark accent luminance, and kept active dock icons & tile titles crisp `--fg` so everything stays legible even over bright paper (`Sumi`).
- **Horizon (`src/art/horizon.ts`):** reverted cleanly to the classic retro-futurist synthwave perspective grid + cut sun + mountain silhouette (retaining D3D11 `pow()` safety guards).
- **Night Drive (`src/art/nightdrive.ts`):** removed flat asphalt car streaks and rebuilt optional traffic as vertical 3D perspective vehicle silhouettes + bumper taillights standing above the road with vertical reflections below (`Empty Dusk` default).
- **Bounce & Solstice (`bounce.ts`, `solstice.ts`):** tuned Bounce defaults to `size: 0.3`, `impact: 0.1`; fixed Solstice Split Totem's center axis line with razor-sharp `box()` edges.
- **Camera Zoom:** added `Zoom` camera sliders to `Singularity`, `Mesh`, `Rings`, `Hallway`, `Orb`, and `Ridges`.
- **Ridges + Terrain (`waterfall.ts`, `registry.ts`):** added silky-smooth wireframe `Terrain Mesh` mode & variants to `Ridges` and retired standalone `Terrain`.
- **Structural upgrades:**
  - `Orb`: 4 kinetic 3D forms (`Classic Globe` + waveform halo, `Gyroscope`, `Spiral Shell`, `Harmonic Torus`).
  - `Lattice`: 4 woven retro-futurist sculptures (`Woven Bowl`, `Hourglass Spire`, `Crown Halo`, `Mobius Weave`).
  - `Impression`: 4 genuine Monet-inspired painted worlds (`Giverny Pond`, `Sunset Sea`, `River Poplars`, `Haystacks`) with scene-specific brushwork flow angles.
- **Verified:** `npm.cmd run build` clean (137 ms) and live Windows WebGL2 verification (0 console/shader/network errors), including visual blur & contrast verification over `Sumi`.

## Round 10 (2026-11-30, Gemini): Singularity, Slipstream, Solstice, flat frosted glass UI, and polish

- **New artworks (3):**
  - `Singularity` (`src/art/singularity.ts`, Cosmos #1): gravitationally lensed *Interstellar*-inspired black hole consuming a companion star — warped top/bottom accretion halo, Einstein photon ring, Doppler beaming, tidal plasma stream, and optional polar jets (*Gargantua*, *Tidal Feast*, *Quasar Jet*, *Edge-On*).
  - `Slipstream` (`src/art/slipstream.ts`, Signal #1): true chasing-lines perspective vector art — delicate leading threads carving 3D curves ahead while extruding a receding topographic wake of live waveforms & spectrum echoes (*Vector Chase*, *Ribbon Channel*, *Topographic*, *Split Canyon*).
  - `Solstice` (`src/art/solstice.ts`, Poster #1): mid-century Japanese & Bauhaus retro-futurist graphic poster (*Rising Sun*, *Split Totem*, *Phase Grid*, *Orbital Arch*).
- **Gallery curation:** retired `Corridor` from `Poster` and folded it into `Tunnel`'s `Square Corridor` variant; added named variants to `Orbits` and `Watercolor`.
- **Flat, borderless frosted glass UI (`base.css`, `ui.css`, `app.ts`, `settings.ts`):**
  - Removed all 3D top gradients and outer hairline strokes on panels/dock; calibrated unmistakable translucent frosted glass (`rgba(..., 0.34–0.40)` dark / `0.48–0.56` light + `blur(18px) saturate(1.85)`).
  - One-click canvas toggle: clicking open canvas hides open panels, clicking again opens Gallery + Tune together.
  - Renamed Motion sliders to **Input gain** and **Reactivity**; added one-time dark default migration for `Fluid`.
- **Targeted fixes & visual polish:**
  - `Binary`: removed the connecting bridge line between the twin orbiting stars.
  - `Rings`: continuous true-3D `sin(uTilt)`/`cos(uTilt)` moon depth sorting + edge-on ring knife-edge sheen (zero moon popping/disappearing).
  - `Wisp`: velocity-damped steering + 3× Catmull-Rom spline subdivision + tapered slender silk widths (zero blockiness).
  - `Bounce`: added **Impact** control in Tune + stronger per-slice spectrum displacement & glow.
  - `Horizon`: 3 parallax mountain ranges, upper-sky harmonic veil, and shimmering mirror lake (`Hybrid` / `Lake` / `Grid`).
  - `Night Drive`: parabolic highway curves, guardrail reflectors, and moody long-exposure expressway taillight ribbons.
  - `Watercolor`: fixed D3D11 `pow(<=0)` hazard, boosted wet blooms, added named variants.
- **Verified:** `npm.cmd run build` clean (133 ms) and full live Windows WebGL2 browser verification across all 10 new/updated pieces + glass UI + canvas toggle (0 console/shader/network errors).

## Round 9 (2026-11-30, Gemini): Critical Windows D3D11/motion bug fixes, artwork polish, and UI/UX overhaul

- **Critical bug fixes:**
  - `Corona` / `Aurora` / `FlowArt`: fixed Windows D3D11/FXC `pow(<=0, y)` NaN corruption spreading blackness across float16 feedback buffers; added `isnan`/`isinf` sanitization in `FlowArt`.
  - `Hallway`: replaced resetting `uScroll` (0..1) in wall/vault/floor/ceiling geometry with continuous monotonic `uTravel = totalSteps + scroll`, eliminating violent vibration so the corridor glides smoothly with the spectrum history.
  - `Fluid`: defaulted to dark `Nebula`, fixed light-mode `Ink on Paper` optical absorption (`1 - rgb`) + polarity-flip clear, and added 4 emitter formations (Ring, Twin Jets, Gold Vortex, Shear Drift).
  - `Wisp`: fixed newly added wisps spawning behind the camera (`z = i * 0.3` → live flock centroid); rebuilt with a curved 3D flight spline, banking chase camera, depth-parallax motes, and 4 formations.
  - `Rings`: fixed 6-minute frozen orbit cycle into a graceful visible orbital sweep; rendered the 2 depth-sorted sunlit shepherd moons, ring shadow across cloud bands, and atmospheric limb glow.
- **Artwork polish:**
  - `Bounce`: full 3D sphere tumble rotation, exact edge and ball-to-ball surface contact, and music-reactive harmonic impact ripples.
  - `Mesh`: rebuilt from a floating middle square into an infinite edge-to-edge horizon wireframe ocean.
  - `Binary`: eliminated 80 ms stutter with continuous 5-tap spatially smoothed emission and an orbital gravitational bridge.
  - `Warp`: upgraded passing ship into a backlit abstract swept delta/crescent vessel with curved twin ion-wake ribbons + named variants.
  - `Wash`: replaced long static pauses + abrupt bursts with continuous overlapping wet-on-wet watercolor glazes + named variants.
- **UI / UX overhaul (`app.ts`, `base.css`, `ui.css`, `registry.ts`, `icons.ts`):**
  - Promoted eye-candy pieces first in Gallery (`Cosmos` first; `Wisp`/`Fluid`/`Wave`/`Hallway`/`Mesh`/`Bounce` top of `Signal`; `Spectrum`/`Studio` at the end of `Signal`).
  - Added explicit Dark / Light theme toggle (`D`) so UI mode never flashes unexpectedly on artwork change while keeping subtle artwork accent tinting.
  - Persistent side-by-side **Gallery** and **Tune** drawers on desktop (clicking an artwork updates live without closing Gallery; clicking the open canvas dismisses panels).
  - Calibrated translucent frosted glass, clearer collection headers with counts, fixed rounded tile hover corner fringing via GPU-clipped `::after` overlay border, named Variant buttons in a balanced 2-column grid (hiding duplicate 1-to-1 mode rows), redesigned widow-free Live card, and standardized American English copy throughout.
- **Verified:** `npm.cmd run build` clean (127 ms) and full live browser verification on Windows WebGL2 across all modified artworks and UI controls with 0 console/network errors.

## Round 8 (2026-11-30, Gemini): Hallway rebuild, ProjectM-inspired FlowArt, structural variants

- **Handoff & preview:** created `CLAUDE.md` (auto-loaded on startup and after `/compact`) and updated `AGENTS.md`, `GEMINI.md`, and `HANDOFF.md` with clear git pull/push sync rules; added `server: { host: true, allowedHosts: true }` to `vite.config.ts` so remote previews work without 403s.
- **Hallway rebuilt (`src/art/hallway.ts`):** fixed uninitialized ring-buffer texture, moiré aliasing (`fwidth`), clamped floor reflection smearing, negative distance fade, and inverted ceiling lines. Rebuilt with 5 architectural forms (Cathedral Columns, Light Lanes, Spectrogram Tiles, Vaulted Arch, Brutalist Monoliths), continuous linear ring-buffer scrolling, atmospheric vanishing mist, and accurate Schlick Fresnel floor reflections.
- **FlowArt engine (`src/art/lib/flow.ts`):** inspired by `Kyanite11/projectm`, added per-pixel radial `swirl`, radial `ripple`, diagonal 4-tap softening, smooth border fade, and an 8-tap soft atmospheric `glow` halo in `SHOW`.
- **Tunnel (`src/art/tunnel.ts`):** added *Warp field* modes (Clean, Vortex, Ripple, Drift) and *Star* + *Harmonic* (nested live waveform ring) shapes while preserving *Classic*.
- **Structural variants pass:** replaced color-only variants with real geometric/behavioral modes on `Strings` (Harp/Loom/Fan/Weave + string count), `Corridor` (Box/Archway/Diamond/Twin + twist), `Slinky` (Diagonal/Twin braid/Helix/Concentric + Circle/Square/Hexagon), `Light Fall` (Waterfall/Twin falls/Fountain/Curtain + thread density), `Cymatics` (Round/Square/Hexagon/Twin plates + Sand/Relief contours), `Corona` (Totality/Diamond ring/Magnetic dipole/Ice halo), and `Aurora` (Spruce lake/Open sea/Fjord/Overhead crown + curtain count).
- **Verified:** `npm run build` clean; all 9 modified artworks (22+ variants) compiled and visually verified in headless Chrome with zero WebGL or console errors.

## Round 7 (2026-11-30): breadth (VIZZ study), variants, camera, the brief's fixes

The user's brief (notes plus voice memo, full list in WISHLIST.md "Round 7
brief") asked for fixes to Ridges, Rings, Corona, Aurora, Cymatics, Wave,
Warp, Night Drive, Horizon, Orbits and Watercolor; prominent Live options and
camera controls; numbered variants; fluid, binary-star, bouncing-ball, wisp
and kaleidoscope pieces; much more line art; and the breadth of VIZZ.fm.

**Interface**
- Tune now opens with **Variants** (numbered presets that look genuinely
  different, on almost every piece) and a highlighted **Live** card: Evolve
  settings, Drift colours, Cycle palettes, **Tour** (moves to another artwork
  with a random variant every 2-4 min, on a big moment), plus Shuffle with
  Colours / Artwork / Motion toggles.
- A **Camera** section collects camera controls (Rings orbit and tilt, Wave
  perspective, Wisp follow, Night Drive bends, Horizon sunset, Terrain height
  and sway, Mesh orbit and angle, Hallway sway).

**New pieces (14)**
| Piece | Collection | What you see |
|---|---|---|
| Spectrum | Signal | Classic analyser with falling peak caps: LED, bars, mirrored hall, circle. |
| Studio | Signal | Analyser with peak hold, spectrogram, waveform, vectorscope, loudness. |
| Hallway | Signal | Walls of spectrum tiles, time flowing away down the hall, glossy floor. |
| Wisp | Signal | Lines of light flying through space, a camera following behind. |
| Mesh | Signal | A floating wireframe sheet raised by the spectrum; beats race across. |
| Bounce | Signal | Spheres of horizontal slices bouncing off the edges, each slice a band. |
| Fluid | Signal | A real fluid simulation; band emitters around a ring pour dye. |
| Kaleidoscope | Cosmos | Mirrored wedges; spectrum curve, peak beads and wave thread flow out. |
| Light Fall | Cosmos | A waterfall of light threads; hits send pulses down them. |
| Binary | Cosmos | Two orbiting stars sending rings of bass and treble that spiral away. |
| Slinky | Poster | A tube of circles over flat fields; size = loudness, offset = melody. |
| Lattice | Poster | A woven shell of circles above a disc; each circle a band. |
| Terrain | Landscape | A wireframe flyover whose hills are the spectrum's last seconds. |
| Wash | Painterly | A watercolour landscape painted in Hobbs-style glazes by the music. |

**Fixed and enriched:** Ridges (moon arcs across the sky, twinkling stars,
thin cloud, far ridges fade out), Rings (orbiting camera through the ring
plane, parallax), Corona (three twinkling star layers, Milky Way, planets),
Aurora (real spruce silhouettes), Cymatics (crisp even lines, no pulsing,
metal rim), Wave (Glow, Trails, Perspective, five variants), Warp (galaxy and
ship events), Night Drive (bending road, traffic, clouds, tower lights,
aircraft), Horizon (cloud bands, slow sunset, shooting stars), Orbits (disc
breathes with the bass, orbits thicken by band, stitches reach by band, beat
rings), Tunnel (shapes: circle, polygon, web, dots; twist; eight variants).

**Performance** (GPU incl. finish, RTX 4090 laptop): new pieces 0.3-4.7 ms
(Studio 4.7, Fluid 4.1, Light Fall 3.2, Terrain 3.1; most 1-2 ms).

**Note:** the user was using the browser pane during part of this round, so a
few checks were repeated; Wash was reviewed after ~30 s of Bach.

## Round 6 (2026-11-30): poster pieces, Impression as the flagship, Randomize

Feedback on round 5: more progress. Orb is "the perfect balance" (motion and
reaction, yet calm and hypnotic), Strings fantastic, Tunnel still the best.
Problems: Cymatics flashed (bright sand), Ridges ended abruptly at the back,
Rings still showed the far ring through the planet. Impression should become
"the Tunnel of the artistic ones": it looks best with small strokes and a slow
pace, the scene never changes, and mixing palettes (seen while hovering) looks
great. Wanted: true randomization with locks, organic colour drift, more
variations in Tunnel's spirit, more line work and 3D. The user shared eleven
retro-futurist / deco / Swiss / brutalist posters as inspiration.

**Poster study** (what the references share): flat colour fields split on a
diagonal; a few large circles with thin orbit rings and small dots; curve
stitching (fans of straight lines whose envelope is a curve); concentric
offset circles forming tubes; stacks of warped parallel lines; receding
rectilinear line corridors; limited warm palettes (vermilion, cream, navy,
ochre, charcoal) on grainy paper.

**New**
| Piece | Collection | What you see |
|---|---|---|
| Wave | Signal | The music as a line through the middle; each moment drifts outward up and down (the user's idea, in the style of the "Outer" poster). |
| Orbits | Poster | A moving deco poster: fields on a diagonal, a vermilion disc, planets riding rings at their bands' pace, two curve-stitched fans reshaped by the spectrum. |
| Corridor | Poster | Rectangular frames streaming toward you, floor bent by the bass, ceiling by the treble; beats switch the ink. |

**Fixed**
- Rings: removed the ring-shaped shadow on the planet (it read as the far
  ring seen through the planet).
- Cymatics: grains move smoothly (no 24 fps re-randomising sparkle); shaken
  sand spreads thinner rather than brighter.
- Ridges: far ridges dissolve gradually.
- Colour drift no longer leaks into the next artwork.
- Watercolor: the charged second colour eases in and out (no pop).

**Impression:** the scene now wanders through its landscape over minutes
(Wander control), so the motif changes as it is repainted; defaults are small
strokes (0.6) and a slower pace (0.8).

**Randomize** (Tune panel): Shuffle (with Colours / Artwork / Motion
toggles; colours are invented in any hue while keeping each artwork's light
and dark structure), Evolve settings, Drift colours (glides to a new invented
scheme every 15–30 s; in Impression the brush repaints into it gradually),
Cycle palettes. Clearer hints on Sensitivity, Calm ↔ Lively, Speed, Detail.

## Round 5 (2026-11-30): more pieces like Tunnel, fixes, Evolve

Feedback on round 4: big progress. Tunnel is the benchmark ("the
quintessential music visualizer"); Aurora and Rings loved; Night Drive,
Ridges, Rain good but needing polish; Embers glitchy; Rings' transparency odd;
Night Drive lamps blinking and too bright; Scope too busy; Harmonograph choppy
and dull; Drift's shapes unconvincing; sliders hard to drag; a three-way choice
shown as a slider. Wanted: many more pieces in Tunnel's spirit, much more line
work, shapes and 3D, an auto-randomise mode, and a free lo-fi demo.

**New pieces** (contact-sheet reviewed with Bach, the lo-fi demo and the
synthetic funk loop):
| Piece | Collection | What you see |
|---|---|---|
| Strings | Signal | Sixteen strings, bass at the bottom, treble at the top, each vibrating with its band; beats and bright hits pluck them. |
| Orb | Signal | A turning 3D wireframe globe; each latitude ring is a band (bass south, treble north); beats climb pole to pole. |
| Cymatics | Signal | Chladni figures in sand on a plate; pitch picks the figure, loudness makes grains dance, beats shake them loose. |
| Contours | Signal | A topographic map; a chain of hills, bass left to treble right, rises band by band; beats ripple the land. |
| Mandala | Cosmos | The spectrum as an eightfold rosette; the past sinks inward and turns (Tunnel's sibling). |
| Warp | Cosmos | A starfield streaming at you; loudness is speed, beats surge; stars shine with their bands. |
| Corona | Cosmos | A total eclipse; streamers reach as far as each band plays; beats throw prominences. |

**Fixes and polish**
- Sliders follow the pointer; slow drags no longer stick on step rounding.
  Named options (Feathers / Leaves / Petals, Flower) are segmented choices.
- Embers: a bed of coals glowing band by band replaces the stray red stroke;
  spark brightness falls to zero with heat.
- Rings: solid rings (music sets brightness, not opacity), a breathing camera,
  two moons.
- Night Drive: lamps fade in and out (no popping at the edge), much dimmer,
  pools of light sized on the road (they had washed the whole road on pass).
- Ridges: a low moon behind the range, brighter peaks, slow camera sway.
- Rain: a far shore with treeline and moon, mirrored in the water; faint rain
  in the air with loudness.
- Aurora: pines on the near shore; an occasional shooting star.
- Drift: cupped petals with light across them; leaves fold at the midrib.
- Scope calmer; Watercolor broad by default (range 1–2.8, default 1.9);
  Harmonograph retired.

**Evolve** (Tune panel): "Evolve" lets each artwork control wander to new
random values every 8–20 s while music plays (named options every 25–50 s);
a toggle on each control holds it still; hand edits are respected for 20 s.
"Cycle palettes" moves to the next palette every 30–60 s.

**Demo music:** added *Autumn* by HoliznaCC0 (CC0 lo-fi beat, OpenGameArt
"Chill Beats" collection). Auto-gain now warms up within ~4 s of a new source
(the treble took ~10 s to appear before).

**Performance** (GPU, finish included, RTX 4090 laptop): new pieces
1.2–2.6 ms.

## Round 4 (2026-11-29): see the music

Feedback: tested with lo-fi funk from YouTube (tab capture works). Only
Horizon read as a music visualizer, because you can see the levels rise and
fall. The ink-and-nature register was too narrow for most music. Freedom to
reinterpret everything; keep the name, the brand and a light Japanese touch.

**The new rule:** start every piece from a legible form of the music itself
(spectrum, waveform, hits), then make it beautiful, and keep it moving so it's
hypnotic. Still no whole-frame pulsing.

**Engine.** `src/art/lib/flow.ts`, a feedback loop in the manner of MilkDrop
but restrained. Each frame the previous one is carried through a smooth warp
(zoom, turn, drift, a gentle curl-noise flow), dimmed, and the music's current
shape is drawn crisply on top. Glow lines via the ribbon renderer (core plus
soft halo).

**Audio.** Waveform (1024 samples, auto-gained) and a 64-bar spectrum in the
features; kick/snap bands placed by frequency.

**New pieces** (all reviewed in motion with contact sheets, using a lo-fi funk
loop and Bach):
| Piece | Collection | What you see |
|---|---|---|
| Scope | Signal | The wave in X/Y against itself a quarter-period of the strongest pitch later: tones loop, chords knot. Phosphor trails drift outward. |
| Ridges | Signal | The last seconds of spectrum as receding ridgelines with occlusion; bass in the middle. |
| Tunnel | Cosmos | The spectrum as a ring each frame, carried outward: a tunnel of what you just heard; beats roll out as stronger rings. |
| Aurora | Cosmos | Curtains over a lake; left to right the curtain is the spectrum, each band rising and glowing. |
| Embers | Cosmos | Sparks from a keyboard of coals (bass left, treble right), each band as loud as it plays; beats are updrafts. |
| Night Drive | Landscape | A road toward a city whose skyline is the spectrum; louder bands light more windows; a lamp passes on each beat. |
| Rain | Landscape | A night pond in perspective: low hits drop near, bright hits far, loudness drizzles; ripples break the moon glade. |
| Rings | Cosmos | A ringed planet whose rings are the spectrum (bass inner, treble outer); beats send density waves outward. |

**Changed:** Watercolor strokes are broader with a wandering hand pressure and gentler edge darkening (no more ridges between stamps; still tube-like, the landscape rebuild is pending). Feathers is now **Drift** (feathers, autumn leaves or cherry
petals). Impression has four stroke families (dab, comma, sweep, dry drag).
Gallery is now Signal, Cosmos, Landscape, Painterly. Retired (code kept):
Calligraphy, Codex, Murmuration. Tunnel is the first piece for new visitors.

**Music.** Bach, Goldberg Variations, Variation 1, Kimiko Ishizaka (Open
Goldberg Variations, CC0) is now the default demo; Satie stays as the second.

**UI.** The theme no longer flips between light and dark on hover (gallery
tiles, palette swatches): that was the strobing. It changes only when you pick
an artwork or palette, and fades over ~1 s.

**Dev tools.** `window.strip(name, n, ms, cols)` saves a contact sheet of
frames over time to `.snaps/`; `window.loop('test-funk.wav')` plays the
untracked synthetic funk loop (92 BPM, swung hats, backbeat, bass, 9th chords);
`window.art(id)`.

**Performance** (GPU timer incl. finish, RTX 4090 laptop at 1889×1588; clocks
varied, Horizon measured 2.9 ms in the same session): Scope 1.9, Tunnel 1.9,
Ridges 2.6 (from 6.2 after limiting fills), Rain 4.5, Night Drive 4.6,
Embers 4.6, Aurora 5.8.

**Next:** see WISHLIST.md.

## Round 3 (2026-11-29): stop, and rethink

Feedback on round 2: the whole frame pulsing is not music visualization; the
artworks themselves must answer the music. Impression had a strange
travelling cluster, Calligraphy became a tapeworm, Watercolor looked like
worms, Murmuration showed odd flashes. Fundamentals before features.

Done:
- Removed the finish-pass music layer entirely and every beat-driven size or
  light swell (commit b3831ab). Nothing global reacts any more.
- Research and a written rethink: RETHINK.md (what went wrong, what good
  music visuals do, the new rules, a redesign for each piece, a review
  process based on recorded clips, the order of work).

Nothing else gets built until the plan in RETHINK.md is agreed.

## Round 2 (2026-11-29): make it a music visualizer

Feedback after v1: the art looked the same playing or paused, no artwork
visibly answered the music, Bloom was broken (flowers flashing), Watercolor was
blotches, Feathers didn't look like feathers, and the glass didn't read as glass.

**Root causes**
- When the music paused, the conductor swapped in the generated ambient score,
  which was designed to look like music. So play and pause looked identical.
- Every mapping was tuned to a slow phrase envelope (energySlow, multi-second
  attack). Real musical events (beats, hits) barely registered.
- Bloom re-rolled its layout on every resize, and adaptive quality resizes the
  target every few seconds, so the flowers jumped sides.

**Foundation**
- Listen mode with nothing playing now comes to rest: a faint breath, no hits.
  Pressing play visibly wakes the work. Ambient mode keeps the full score.
- New signals in `features.ts`: `kick` (sudden rise in the low bars, ~0.22 s
  decay), `snap` (sudden rise in the top bars, ~0.14 s), and `spectrum`
  (24 log bars, half programme shape and half per-bar auto-gain, tilted so
  treble reads). Onsets also feed kick or snap by brightness, so solo piano
  still pulses (Satie's left-hand bass notes read as the beat).
- Shared beat response in the finish pass, scaled by Calm ↔ Lively and a
  per-artwork `pulse`: the frame leans in ~1.4 % on a kick, and dark work
  brightens and blooms on hits with a slight light split on bright hits.
  Paper work deepens its ink instead of brightening.
- Dev: `public/test-loop.wav` (untracked; regenerate with a 124 BPM
  kick/clap/hat/bass/pad script) and `window.loop()` / `window.art(id)` to
  test with punchy electronic music, not just Satie.

**What each artwork does with the music now**
| Artwork | Loudness | Beat (kick) | Bright hits (snap) | Pitch / brightness |
|---|---|---|---|---|
| Horizon | grid speed, sun glow | sun swells, grid flashes, wave rolls in | stars flare | — |
| Horizon skyline | the far mountain range is the spectrum, bass under the sun | | | |
| Watercolor | brush speed and pressure | the stroke swells (beads on the beat) | charges the stroke with a second pigment | picks the pigment |
| Impression | painter's pace | a ripple dropped and painted in | dabs of light glitter in the sun's column | warmth of the light |
| Calligraphy | carries the brush across | presses the brush down (thick accents) | rare ink flecks | lifts the line |
| Sumi | stroke pace, shorter pauses | strokes swell | splatter (rate-limited) | — |
| Bloom | buds open (closed at rest) | flowers breathe, petals let go | flowers tremble | — |
| Feathers | flutter rate and fall | an updraft lifts the air | light catches the vanes | — |
| Murmuration | flock tightness, speed, swoop | a wave of agitation rolls through the flock | — | — |
| Codex | pen speed (silence lifts the pen) | nib pressed down | — | — |
| Harmonograph | pen speed | the swing is pushed out (figure breathes) | the pen chatters | picks the ratio |

**Fixes**
- Bloom: layout only rerolls on a real aspect change; petals smaller, fewer,
  fade out; buds open with the music.
- Watercolor: rebuilt as a live brush (capsule segments with ragged edges and
  dry-brush bristles in the wet sim) instead of stamped pools.
- Feathers: rebuilt from feather anatomy (quill, tapering rachis, barbs at
  ~35° toward the tip, splits, down at the base); 3× smaller and more
  numerous. Fixed a NaN that drew black discs, and gusts that stacked into a
  gale on dense music.
- Glass: surfaces at ~46–50 % with blur 26 px and saturation 1.45, plus a lit
  top edge, so they read as glass over the work.
- Gallery previews use the full ambient score when nothing plays.

**Performance** (GPU timer, incl. finish, RTX 4090): Horizon 1.9 ms,
Watercolor 1.9, Feathers 1.7, Murmuration 1.5, Impression 1.4 (medians).

**Still to do (next round)**
- A louder collection: the brief's gentle register suits Ink & Paint, but
  electronic music wants work built for it. Ideas below.
- Calligraphy and Sumi still read as contemplative; they react, but subtly by
  design. Watch them with real songs.
- Feathers want a closer visual pass at full resolution.
- Kick and snap detection was tuned on a synthetic loop and Satie. Check it
  with real electronic, rock and vocal tracks.

**Ideas for a high-energy collection** (not built yet)
- *Tunnel*: a wormhole of light rings flying toward the viewer, one ring per
  beat, ring colour from the spectrum, speed from loudness (the 2001
  star-gate feeling, but restrained).
- *Aurora*: curtains of light whose folds are the spectrum, rippling on hats.
- *Ferrofluid*: a black liquid disc that spikes outward with each band.
- *Feedback*: MilkDrop-style video feedback (zoom/rotate the last frame and
  add new shapes on beats) in this project's restrained palettes.
- *Particles in a field*: tens of thousands of GPU particles in a curl-noise
  field, the field's strength driven by bass and its colour by brightness.

---

## Round 1 summary

All seven phases of the build order are done, committed and pushed to the
private repo `Kyanite11/furin`.

- **Research** with sources → RESEARCH.md, DESIGN-SYSTEM.md, ART-DIRECTION.md.
- **Ten artworks** in four collections, each reviewed in at least three
  visual rounds: Sumi, Watercolor, Impression, Calligraphy · Bloom, Feathers,
  Murmuration · Codex, Harmonograph · Horizon.
- **Interface:** quiet bar with a swaying bell, gallery with live previews and
  hover-preview, Tune (palette + custom colours, 3 artwork + 4 shared
  controls, presets, Surprise me), input sheet ordered by what the browser
  supports, right-click menu, shortcuts, idle fade, all states.
- **Audio:** demo, file, tab, system, mic, Wallpaper Engine, Lively;
  musical feature extraction (auto-gain bands, envelopes, spectral-flux
  onsets, big moments, centroid, tempo + beat phase, silence).
- **Platform:** share links, Ambient (30 fps, pixel-density cap), wallpaper
  mode, PWA with offline audio, icons from the fūrin glyph.
- **Performance (RTX 4090 laptop, D3D11):** whole frames 0.4–1.4 ms except
  Murmuration 3.6 ms (CPU flocking, cut from 8 ms). Cold shader links all
  ≤ ~200 ms after specialising the paper shader (Bloom was 264 ms).

**What I'd look at first in the morning**
1. Open it in a visible window with real music. The browser pane was hidden
   all night: rAF never fired, so the artworks were reviewed with a dev
   snapshot harness in Ambient mode. Their response to live music
   (Calligraphy and Watercolor especially) still needs eyes and ears.
2. Tab and system capture need a human to pick a source; they're implemented
   to the documented APIs but haven't been exercised end to end.
3. Mid-range hardware: numbers above are from a 4090. Adaptive quality and
   tiers should cover weaker GPUs; Murmuration is the CPU-heaviest piece.
4. Name: "Fūrin" showed no conflicts in an App Store/web search; domain not
   checked.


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

## Phase 3 · Interface (done)

- **Bar:** bell glyph whose paper strip swings like a damped pendulum pushed by
  onsets, play/pause, artwork name in Spectral, a fine live line meter, Gallery,
  Tune, Ambient, Fullscreen. Fades after 3.5 s idle with the cursor; never while
  a surface is open or the bar is hovered.
- **Decision: the UI follows the artwork.** Light artworks get light washi glass
  with ink text, dark artworks get dark lacquer glass. A dark slab over paper
  looked heavy and failed contrast over bright frames. The tint comes from the
  palette's accent.
- **Decision: the Gallery is a left side panel**, not a full overlay, because the
  hover preview plays on the main canvas and must stay visible. Live tiles come
  from one extra WebGL2 context that exists only while the Gallery is open
  (round-robin, one drawImage per tile update, destroyed with loseContext on close).
- **Tune:** palette swatches (hover previews live, palette changes glide),
  custom palette with named colour roles, 3 artwork controls + 4 shared
  (Sensitivity, Calm ↔ Lively, Speed, Detail) = 8 including palette, presets
  (save/name/recall/right-click delete), Surprise me (curated palettes, values
  near defaults), Reset. Sumi's "Splatter" control was dropped to keep 8.
- **Slider:** 1 px track, ring handle, default tick, click-to-edit value,
  double-click reset, Shift fine, arrows/Page/Home/End/Backspace.
- **Input sheet:** options sorted by what works in this browser, "Best here"
  on the first, honest one-liners for unsupported paths, a privacy line, and a
  link to the big-screen sheet. Drag and drop a file anywhere.
- **States:** loading veil (wordmark + swaying bell), WebGL2 unsupported,
  "Click anywhere to listen · Erik Satie, Gymnopédie No. 1" start hint (the
  demo autoplays when the browser allows), permission and capture errors as
  one-line notices, "Nothing playing? Start your music, or try Ambient" after 6 s
  of silence on a capture, offline notice.
- **Menus:** right-click on the canvas (next/previous, favourite, Tune, copy
  share link, fullscreen), keyboard navigable with typeahead.
- **Shortcuts:** Space, ←/→, F, T, G, A, I, ?, Esc.
- **Fixed during review:** Vite served an empty `main.ts` it caught mid-write
  (touch fixed it); surfaces opened with a focus ring and tooltip on Close
  (now the surface itself takes focus unless opened by keyboard); the input
  sheet overflowed a 500 px window (now scrolls, copy shortened); the meter
  zigzagged; double-rAF open transitions stalled in throttled pages.

## Phase 4 · Artworks (done)

All ten ship. Shared helpers: `Ribbon` (pen/brush lines as one strip per draw,
pixel-accurate AA), `Instances` (instanced quads), `PenArt` (persistent sheet
+ fade + baked paper), procedural papers (cold-press, laid, canvas, smooth).

| Artwork | Technique | Rounds and what changed |
|---|---|---|
| Watercolor | 2-target sim (wet pigment density + water / fixed density), subtractive mixing, granulation in paper hollows, edge darkening, backruns | polka-dot discs → brushed pools along a curve with a pigment gradient and charged second colour → more irregular edges |
| Impression | 1–5k instanced oil strokes per second repainting a procedural lily pond along a flow field; impasto ridges; canvas weave | camouflage pads and pink rectangles → shaded pads, round flowers, larger strokes → rounded, tapered, bent strokes |
| Calligraphy | spring-driven brush tip chasing pitch, broad-nib width by direction, bristle and dry-brush streaks, MAX blending | barbed-wire scribble → nib contrast, rare loops, smooth joins → bolder, tapered starts |
| Bloom | SDF petals (cherry, peony, lotus), contact shadows, leaves with veins, drifting instanced petals | half-coverage discs bug → tilt, shadows, translucent rims → leaf veins |
| Feathers | falling-leaf flutter physics, gusts on onsets, DoF by depth, procedural vanes/barbs/down | grass blades → wider and higher contrast → quad edges fixed |
| Murmuration | 1.4–4.2k CPU boids, 7 nearest neighbours via spatial hash, hawk on big moments | leaf clump and mesa treeline → small birds, far hills → flock kept in frame |
| Codex | chalk construction + sepia volutes, flight studies, mirror-script blocks on laid paper with foxing | too small and slow → larger studies, start at once, lighter edges |
| Harmonograph | damped pendulums drawn as additive pen density; ink darkens, light glows | grey → darker ink; Light-in-space checked |
| Horizon | single shader: airbrush sky, cut sun, ridges, perspective grid, onset pulse | invisible cuts, sparse grid → fixed |

- **Testing note:** the browser pane was hidden all night, so rAF never fired
  and screenshots were stale. A dev-only harness (`shoot(id, frames)` →
  `stage.snap` → Vite middleware writes `.snaps/*.png`) renders N frames
  synchronously in Ambient and saves real full-resolution frames. This is how
  every artwork was reviewed.
- **Rough:** artworks were reviewed with the Ambient score, not live music
  (fast-forwarded frames can't hear audio). Calligraphy and Watercolor would
  benefit from another pass with real music.

## Phase 5 · Ambient, share links, big screen, wallpaper, PWA (done)

- Ambient caps at 30 fps and device-pixel ratio 1.5 so laptops stay cool.
- Share links: `#a=<artwork>&p=<palette>&<params>` (copy from the right-click
  menu); applied on load, then cleared from the address bar.
- "On a big screen" sheet: second monitor, HDMI, Cast tab, AirPlay mirroring,
  the TV's own browser, wallpaper apps.
- Wallpaper mode (`?wallpaper`, or detected Wallpaper Engine / Lively): no
  interface, no demo, host audio when it arrives. `LivelyInfo.json` (with
  `--audio`) and Wallpaper Engine `project.json` ship in `dist/`.
- Build uses `base: './'` so it runs from a folder; fonts moved into bundled
  assets; demo path made relative.
- PWA: manifest (fullscreen display), hand-written service worker: page is
  network-first, assets cache-first, audio ranges served from the cached file.

## Phase 6 · Logo, loading, About (done)

- Glyph: bell dome, fine line, vermilion paper strip (tanzaku). Same glyph in
  the bar, where the strip sways with the music like a damped pendulum.
- Wordmark: FŪRIN in Spectral Light, 0.42em tracking.
- Icons 32/180/192/512 + maskable + SVG favicon, rasterised from the SVG in
  the browser.
- Loading veil: wordmark with the strip swaying (static under reduced motion).
- About sheet: what a fūrin is, credits for the demo performance and fonts.

## Phase 7 · Performance and slop review (done)

- Cold link times (cache-busted, D3D11): highest Bloom ~200 ms (was 264),
  Impression strokes 123, Sumi paper 111; everything else < 45 ms. Fix: the
  shared paper shader is now generated per paper kind; Bloom's per-petal
  value noise replaced with cheap sines.
- Frame cost per artwork measured with a sync readPixels; Murmuration's
  neighbour search rewritten (typed-array grid, staggered 7-NN refresh):
  8.0 → 3.6 ms with 3,200 birds.
- Adaptive quality now ignores throttled intervals (occluded windows used to
  drop quality permanently).
- Detail slider rebuilds the artwork at the new tier with a crossfade.
- **Slop checklist pass:** no gradients/glows/emoji/banned fonts in the UI
  (removed a rainbow conic "custom" swatch); ≤ 2 frosted surfaces except when
  a notice shows over an open panel; every control has a tooltip, keyboard
  path and focus ring; copy is short and specific; motion 120–260 ms ease-out,
  reduced-motion safe; light and dark glass checked over bright and dark art.
- **Deviation logged:** GRAPHICS-PERFORMANCE-STANDARDS asks to destroy WebGL
  contexts on `visibilitychange`. The main stage stops its loop but keeps its
  context while hidden, because the painting lives in it; it is released on
  `pagehide` paths and recovered with a fresh canvas on loss. The gallery's
  preview context is destroyed whenever the gallery closes.

### Still rough
- Feathers and Bloom read slightly illustrative/clean next to the ink pieces;
  more texture (gouache grain, feather translucency) would lift them.
- Watercolor edges could darken more as they dry.
- Murmuration is CPU-bound; a GPU (texture) boids path would free phones.
- Notices can stack a third glass surface over an open panel.
