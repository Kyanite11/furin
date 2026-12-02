# Fūrin — wishlist and running notes

A living list so work can pick up after a context reset. Newest notes at the
top of each section. See also RETHINK.md (rules and diagnosis) and NIGHT-LOG.md
(what was built when).

## Round 15, shipping (2026-12-02): done
- [x] Welcome screen; centered "Click anywhere to listen"; Fluid stays the first artwork.
- [x] Round, consistent toggle dots; Shuffle chips follow the same rules; nothing jumps.
- [x] Impression (and the other paintings) hold still when the music stops.
- [x] Nebula Ring: "Ring center" slider, default 0.70, minimum 0.50.
- [x] Horizon: palms removed, music on the grid lines instead.
- [x] Poster group before Landscape.
- [x] Case study material: `CASE-STUDY.md`.

**Ideas for later (not needed to ship):** a pointillist park, a woodblock sea, color fields; a pen plotter drawing one continuous line; Hallway's other styles as legible as Cathedral; testing on phones, Safari and a low-end laptop.

## Round 14b follow-up (2026-12-01), tick off as done
- [x] New demo music: Haydn "Lark" quartet, and "Chillwave Nightdrive" by Bogart VGM (CC BY 3.0, credited). Spring At Last dropped (the user disliked it). Gymnopédie removed. Bach plays first.
- [x] Ferrofluid: no more stair-stepped edges where the liquid meets the plate.
- [x] Fluid Curtain turned upside down into a Waterfall.
- [x] Evolve: no panel shift when toggled (toggles always shown); round state dots.
- [x] Evolve: camera sliders (zoom, drift) evolve by default; option toggles (scenes, compositions, shapes, counts) are opt-in and dissolve smoothly when they change; variant clicks dissolve too.
- [x] Objects drift and breathe in zoom by default, like Rings. Bounce has zoom (wheel) and drift.
- [x] Spectrum Radial: the inner ring now closes on itself.
- [x] Jaggies: Ferrofluid supersampled and smoothed; Voyage Fan rays no longer show dashed slivers. [ ] Keep an eye out for aliasing elsewhere.
- [x] Ferrofluid: the spherical / blob forms are back (Sphere, Molten).
- [x] Bloom retired. Wash retired (the user allowed it if no better idea came).
- [x] Rain: no fake 2D rain; water perspective is now natural (flat, shrinking rings).
- [x] Horizon: palms and an optional road (Outrun variant), still restrained.
- [x] Watercolor: keeps adding branches, vines or stems across the sheet, letting old ones fade.
- [x] Cymatics: real sand that moves with the music and rests in silence.
- [x] Binary: three- and four-star variants.
- [x] Wisp: a Particles slider down to 0.
- [x] Slipstream: chill twinkling stars.
- [ ] More painterly pieces as strong as Impression (Pointillist park, Woodblock sea, Color fields, Gouache garden): only if they can be really good.

## Round 14 brief (2026-12-01, user review after round 13), tick off as done

**Quality and fit**
- [~] Every right-hand panel setting works and makes sense for each artwork and variant. Code check: every control is read by its piece. A visual pass per variant is still open.
- [x] Palette hover showed a white screen for paper palettes (Fluid "Ink on paper"). Fixed: the preview uses the hovered palette's own light/dark mode.
- [~] No palette whose colours vanish on its background. The audit found no invisible ink palettes. Keep checking new ones; Ferrofluid "Ink on paper" was redone.
- [x] Gallery: no faint border around the thumbnails.

**Gallery order and groups**
- [x] Reordered, favourites first: Flow, Line, Cosmos, Form, Painterly, Landscape, Poster, Meters. No "Signal"; Cosmos only holds space pieces.
- [x] Spectrum and Studio are their own group (Meters) at the very bottom.

**Bottom bar**
- [x] The music line has a subtle hover wash and a caret.
- [x] Artwork name on the same line as the waveform; track below.
- [x] Music fades in gently on the first start.

**Live / Evolve**
- [x] Evolve covers every slider except the Look (motion included; camera opt-in), with a per-slider toggle.
- [x] Clearer evolving state (lit well, an "evolving" label).

**Camera**
- [~] Drift on by default for Orb, Ferrofluid, Lattice and Spectrum (plus the existing ones on Rings, Singularity, Mesh and Hallway sway). [ ] Still to add: Bounce, Wisp and Slipstream as optional extra sway, Horizon and Night Drive.

**Pieces**
- [x] Fluid: more prominent (first in the gallery, default for new visitors) and 6 new variants (16): Galaxy, Inkblot, Fountain, Curtain, Indigo Drops, Marbled Galaxy. [ ] More are always welcome (keep an even count).
- [x] Ferrofluid: rebuilt as a real ferrofluid pool. [ ] Judge with real music.
- [x] Singularity: starts pulled back; the zoom range is limited.
- [x] Slipstream: sees far ahead; the far end fades in. [ ] Still "more artistic": maybe a horizon glow or stars in the empty sky.
- [x] Hallway: Cathedral panels are now spectra. [ ] Do the same legibility pass for Light lanes, Tiles, Vault and Monoliths.
- [x] Deco is renamed Voyage and is much richer. [ ] More compositions.
- [x] Lattice Möbius is a proper band.
- [x] Rain: clouds, mist, swell, rain, softer near rings.
- [x] Watercolor keeps evolving forever. [ ] Judge with real music for 5+ minutes.
- [ ] More living painterly pieces as strong as Impression and Nocturne. Ideas: **Pointillist** (a Seurat-like park built from dots the music lays, each band a hue), **Woodblock sea** (flat ukiyo-e style waves whose crests are the spectrum, curling foam on beats), **Color fields** (large soft rectangles of breathing colour, edges trembling with the bands), **Gouache garden** (opaque flat leaves and flowers that grow per band).
- [x] Spectrum and Studio rebuilt from the ground up.
- [x] Orb: Spiral shell is the default.
- [x] Aurora Boreal lake: a minimal shore under the trees.
- [x] More line art: **Loom** (string art) and **Currents** (self-drawing flow lines). [ ] More ideas: a pen plotter drawing one continuous line, Spirograph gears you can see, a Lissajous table (a grid of figures, one per pair of bands), a contour plotter tracing the music as a topographic map line by line.

**Demo music**
- [ ] Replace Gymnopédie with a beautiful, lively-but-not-intense, less common string piece. Proposed: Haydn's String Quartet Op. 64 No. 5 "The Lark", I. Allegro moderato (Musopen String Quartet, public domain via Wikimedia Commons). Waiting for the user's OK to download.
- [ ] Add one high-quality free lo-fi / electronic track. Proposed: a second HoliznaCC0 track from "Spring at last (LOFI TAPE)" (CC0, Free Music Archive). Waiting for the user's OK.

## Round 13 brief (2026-11-30, user review after round 12), tick off as done

- [x] Fluid: many more variants. Ink on paper was too faint (now dense). The Nebula default was hard to see and the ring was strange (now a turning ring with arms). Gold Vortex is loved.
- [x] Ferrofluid: "just a spiky shiny ball". Added a magnetic pulse, a travelling ripple and glowing tips. (A satellite-droplet version reset the GPU and was removed.)
- [x] Nocturne: motion too fast and jittery (now calm glazes).
- [x] Watercolor: one flower and then nothing, music unclear (now buds and re-blooms). Wash and Sumi: music unclear (pencil line; ink drops on kicks).
- [x] Night Drive: cars and street lights looked strange (redrawn). [ ] The whole scene still wants more polish.
- [x] Slinky: Helix coil as the default. More posters in this style (Deco). [ ] Keep exploring the poster style.
- [x] Orb: freezing and switching back to the old look (it was Evolve wandering the hidden form and zoom).
- [x] Mesh: awkward position and visible edges when dragged (it now flies, rows fill the view).
- [x] Singularity: an unexplained white object (now a crisp companion star). Mouse-wheel zoom.
- [x] A help/about guide: `?` in the bar. Credit Stefan.
- [x] Cymatics: more grain. Hallway: more reactive, slower. Embers: stronger.
- [x] Spectrum: more and better variants, 3D (Skyline), a better circle, and Print replaced (Riso).
- [x] Wave: less scary, more beautiful (reflection, Dawn).
- [x] Variants for Kaleidoscope, Binary and Light Fall.
- [ ] Slipstream: "more artistic and beautiful". Contours: "do more with it". More line-art pieces.

## Round 12 (2026-11-30, Claude Code): Gemini's art-director recommendations

- [x] **Painterly breakthrough:**
  - Watercolor rebuilt as a botanical study (Branch / Wisteria / Meadow): each flower belongs to a band and blooms wet-in-wet.
  - Sumi has subjects (Bamboo, Mountains, Ensō, Plum & orchid) and variants.
  - Wash has a round sun.
  - New second oil piece, **Nocturne**: a swirling night sky in which each star's halo follows a band.
- [x] **The real reason the paint pieces never felt right:** half-float render targets round toward zero, so Watercolor's paint bleached in about 3 s instead of 45 s, and Sumi and Wash faded too fast as well. These now use 32-bit targets.
- [x] **ProjectM engine:** a FlowArt blur pyramid (blur1/2/3) for glow, plus an opt-in `haze` trail melt; the phase-locked waveform (oscilloscope trigger) steadies every wave-based piece.
- [x] **New visualizers:**
  - **Harmonics** (polar / spirograph line art, four forms).
  - **Ferrofluid** (raymarched liquid metal; each spike is a band).
  - **Caustics** (wave-simulated shallows with true refracted caustics).
- [x] **Draggable 3D cameras** (Orb, Rings, Singularity, Mesh, Ferrofluid), the **Simple ↔ Advanced** Tune switch, and an Advanced **Look** section with an optional **CRT** finish.
- [x] **Curation:** Feathers retired. Bloom, Embers and Rain kept (each reads well).
- [ ] Judge all the round-12 pieces with **real music across genres**; tune what doesn't read.
- [ ] Still open from VIZZ: Dot Grid / halftone relief, Particle Dance, textured / refractive glass sphere, more Poster studies.
- [ ] Draggable cameras on more pieces; try `haze` where long FlowArt trails stack up.

## Rounds 8–11 brief & running backlog (2026-11-30)

**Done in rounds 8–11:**
- [x] **UI / UX overhaul:** flat, borderless translucent frosted glass (`blur(22px) saturate(1.75)`), guaranteed contrast over white paper (`Sumi`), explicit Dark/Light toggle (`D`), persistent side-by-side Gallery + Tune with one-click canvas toggle, eye-candy Gallery order, crisp rounded tile hover, named Variants (no `1 2 3 4 5` or duplicate rows), widow-free Live card, `Input gain` / `Reactivity` labels, American English across the entire app.
- [x] **Critical fixes:** Corona/Aurora/FlowArt Windows D3D11 `pow(<=0)` NaN black-pixel fix; Hallway continuous `uTravel` (no vibration); Fluid dark Nebula default + fixed light-mode ink absorption + 4 formations; Wisp live-centroid spawn + Catmull-Rom silk splines + 3D chase camera; Rings continuous 3D moon depth sorting + graceful orbit + ring shadow; Bounce 3D rotation + exact edge/ball contact + Impact control (`size: 0.3`, `impact: 0.1`); Horizon preserved as classic retro-futurist synthwave grid; Night Drive 3D perspective cars above wet asphalt; Solstice crisp Split Totem edges.
- [x] **New artworks:** `Singularity` (Interstellar-inspired lensed black hole + tidal star stream + polar jets), `Slipstream` (chasing 3D vector lines), `Solstice` (mid-century Japanese / Bauhaus poster).
- [x] **Upgraded & curated:** `Corridor` folded into `Tunnel` (`Square Corridor`), `Terrain` folded into `Ridges` (`Terrain Mesh`), `Zoom` added to `Singularity`, `Mesh`, `Rings`, `Hallway`, `Orb`, `Ridges`; structural 4-form variants on `Orb`, `Lattice`, `Strings`, `Slinky`, `Light Fall`, `Cymatics`, `Corona`, `Aurora`, `Fluid`, `Wisp`; true 4-scene Monet `Impression` (`Giverny Pond`, `Sunset Sea`, `River Poplars`, `Haystacks`).

**Still open / prioritized next steps:**
- [x] (round 12) **Painterly breakthrough:** rework `Watercolor`, `Sumi`, and `Wash` so music reactivity is unmistakable, fluid, and museum-grade (and explore a second flagship oil-painting piece inspired by `Impression`, e.g. nocturnal/impasto sky or expressive abstract expressionism).
- [x] (round 12) **ProjectM-inspired engine upgrade:** true multi-scale Gaussian blur pyramid (`blur1`/`blur2`/`blur3`) in `FlowArt` for silky atmospheric bloom, plus phase-aligned waveform locking (`WaveformAligner`) for `Scope`, `Wave`, and `Slipstream`.
- [x] (round 12) **Simple ↔ Advanced Tune mode + Camera/Post polish:** clean toggle for advanced audio/post/camera controls (optional CRT/phosphor finish, draggable 3D orbit cameras on `Singularity`, `Rings`, `Orb`, `Mesh`, `Zoom` on remaining 3D pieces).
- [~] (round 12: Harmonics, Ferrofluid, Caustics done) **New visualizers to explore (portfolio-grade, tasteful):** Polar Curves / Spirograph harmonics, Dot Grid / Halftone relief, Particle Dance / flocking light murmuration, Textured/Refractive Glass Sphere, Audio-reactive Ferrofluid / Liquid Metal, plus more mid-century Poster & pure chasing-line studies.
- [x] (round 12: Feathers retired) **Final portfolio gallery curation:** elevate or cleanly retire parked/weak pieces (`Bloom`, `Feathers`, `Embers`, `Rain` polish) so every single artwork in the gallery meets a portfolio-piece bar.

## Round 7 brief (2026-11-30) — the full list, tick off as done

The user's notes plus a long voice memo. Nothing here may be dropped.

**Verdict on round 6:** "really interesting, getting a lot better."

**Fixes and polish**
- [x] Ridges: the far end still "blinks out"; fade more gradually. The moon
      should move naturally (rise/set), and more should happen in the
      background, interesting but not distracting.
- [x] Rings (Saturn): more motion; the camera should slowly orbit the planet in
      different directions.
- [x] Corona: a more interesting star background.
- [x] Aurora: the foreground trees look rough; draw them better.
- [x] Cymatics: still feels rough and a bit "pulsing"; smoother, more polished
      rendering of the Chladni figures.
- [x] Wave (reads like the Joy Division cover, which is good): add options for
      glow, haze and glow trails like Tunnel; find what it's missing.
- [x] Warp: occasional events, e.g. a galaxy drifting by, a spaceship that comes
      from behind and overtakes at warp; each toggleable.
- [x] Night Drive: more happening (road, background); cars are optional.
- [x] Horizon: a bit more animation without losing its soul.
- [x] Orbits: unclear what reacts to the music; re-study the posters and make
      the mapping obvious; make many more pieces in that poster style.
- [x] Watercolor: still not right (rework promised).
- [ ] Impression: keep improving (scene evolution is liked).

**UI**
- [x] Make Evolve / Drift colours / Cycle palettes prominent; nobody should
      miss them.
- [x] Camera options per artwork where they fit (tilt, height, orbit, drift),
      also prominent.
- [x] Variants: like VIZZ, each visualizer has numbered variants that look
      genuinely different (presets of shape, palette and motion).
- [x] (round 12) Later: an advanced mode with many fine controls (VIZZ-style: filterable
      controls, audio processing, background, camera motion, post effects).
- [ ] Later: general UI clean-up.

**New pieces requested**
- [x] Fluid simulation pieces.
- [x] Binary stars orbiting each other, each sending music waves out.
- [x] Bouncing balls like Orb but wireframe of horizontal lines only; 1-3 balls
      bouncing off the screen edges, emanating the music.
- [x] Wisp: a single glowing line flying freely, dancing to the music; several
      lines; the camera follows behind.
- [x] Kaleidoscope.
- [x] More Tunnel/Mandala-like pieces in other shapes and scenes.
- [x] Much more line art, thinking outside the box.

**Done in round 7 from the VIZZ study:** Spectrum (Classic Spectrum: LED, bars, hall, circle), Studio (Studio Tools), Hallway (Frequency Hallway), Light Fall, Mesh (Mesh Grid), Terrain, variants on almost every piece, Tour. **Still open from VIZZ:** Dot Grid, Particle Dance, Textured Sphere, Polar Curves, Nostalgia; an advanced controls mode; draggable 3D cameras; CRT/phosphor post effect option.

**VIZZ.fm (https://vizz.fm/app) study** — a free, single-author visualizer
with ~13 visualizers × 4-16 variants each, wireframe/mesh/dot style, great
performance, draggable 3D cameras. Its visualizers: Mesh Grid (16 variants),
Equalizer Rings (9), Wavy Form (13), Textured Sphere (11), Dot Grid (7),
Particle Dance (6), Audio Tunnel (8; wire tunnel of polygon rings with spokes,
controls: sides, radius, ring spacing, speed, twist, spin, sway, jaggedness,
bass pulse, line width, spokes, streaks, hue cycle), Frequency Hallway (6;
mirrored spectrum columns with reflection), Polar Curves (4), Light Fall (6;
lines streaming down and fanning out), Classic Spectrum (12; LED bars with
peak caps, 3D bars with phosphor/CRT trails, circular 3D bars), Nostalgia (12),
Studio Tools (9; spectrum analyser with peak hold, spectrogram, oscilloscope,
goniometer, loudness meters, hover values). Also: transition between
visualizers, shuffle, favourites, share. We keep our warm, grainy style but
should have this breadth.

## What has worked (keep doing this)

- **Round 5 verdict:** Orb is "the perfect balance": motion and visible
  reaction, yet calm and hypnotic. Strings fantastic. Tunnel still the best.
  Aim every piece at that balance. Avoid anything that flashes, even small
  sparkle (Cymatics' grains read as flashing).
- **Posters as a source:** the user loves retro-futurist / deco / Swiss
  poster art (flat fields, circles and orbits, curve stitching, warped line
  stacks, line corridors, grainy paper). Orbits, Wave and Corridor are the
  first pieces in that vein.

- **Round 4 verdict (2026-11-30): big progress.** Tunnel is "amazing, the
  quintessential music visualizer"; Aurora beautiful (the lake reflection
  especially); Rings (Saturn) really cool; Night Drive and Ridges cool
  concepts; Rain loved as an idea; Impression's stroke variety liked. The
  winning recipe: a classic, legible music form (spectrum ring, spectrum
  curtain, spectrum rings) rendered with the house look and kept moving.

- **Round 4: the music must be visible.** Horizon was the one piece that
  worked with real funk, because the spectrum is the landscape. Every new piece
  starts from a legible form (spectrum, wave, hits): Scope, Ridges, Tunnel,
  Aurora, Embers, Night Drive, Rain. Awaiting the user's review.

- **The house look:** warm tones, film grain, soft glow, restrained, elegant
  palettes. It works on the painterly pieces *and* on Horizon. Keep it
  everywhere.
- **Horizon / retro-future:** the spectrum as a mountain range under a cut sun,
  without flashes. Wanted: many more pieces in this vein.
- **Impression** is the favourite so far (after round 3), with "kind of
  beautiful" and still room to go.
- **The Watercolor brush idea:** one loaded brush that the music moves.
- **Feathers:** pleasant; things suspended and drifting in moving air.
- **The bottom bar** and the overall UI layout.
- **RETHINK.md** (round 3): removing every global pulse, music acting through
  the picture's own physics. "Definitely an improvement."

## What has failed (don't repeat)

- Whole-frame pulse, flash, zoom or exposure on the beat (round 2).
- Beat-driven swelling of lines: Calligraphy became a tapeworm, Watercolor
  beads.
- Disc-shaped stroke clusters in Impression (a "ball of energy" travelling).
- Judging motion from screenshots.

## Open problems in the current pieces

- **Next round priorities (from round 6):**
  - Impression as the flagship artistic piece: more scenes (poplars, sea at
    sunset, garden), stroke paths that follow form, test Drift colours with it.
  - Watercolor still not right (wants a painted-landscape rebuild).
  - More pieces from the posters: tubes of offset circles (slinky), warped
    grid (the "Global" poster), concentric halftone suns, a starburst.
  - More Tunnel-like variations and 3D: a synthwave terrain flyover, silk
    ribbons, a lattice sphere (spirograph shell, poster 3).
  - Warp "could be slightly more interesting"; Mandala and Contours could
    evolve; Scope still busy.
  - Bloom, Sumi, Drift parked for now.

- **Round 5:** Impression could still go further; Watercolor still wants the
  painted-landscape rebuild; Drift is better but needs the user's verdict.

- **Needs real-music checks:** the round-4 pieces were tuned on a synthetic
  funk loop and Bach. Check with real lo-fi, electronic, pop and rock.
- **Watercolor:** still thin, even strokes with visible ridges between
  segments (not yet addressed in round 4).
- **Typography:** the serif in the gallery may be too "artsy" for the broader
  direction; a neutral, modern pass is pending (user said: later).

- **Impression:** every stroke is the same shape at different sizes. It needs
  organic variety (stroke families, irregular lengths, bristle loads, dry
  brush, curved strokes), and the scene is always the same lily pond. The
  scene is a procedural formula (noise fields for water, willow reflections,
  pads and flowers), not an image.
- **Watercolor:** strokes too thin and too even, worm-like, visible ridges
  between stamped segments. Not yet natural watercolour.
- **Calligraphy:** still squiggles. Either a real glyph grammar or retire it.
- **Codex:** unclear what it shows. Retire candidate.
- **Murmuration:** reads as locusts; odd rendering artefacts. Retire or rework.
- **Bloom:** "interesting idea", not sure it works.
- **UI:** the switch between light and dark glass as you change artwork is too
  sudden, almost strobing. It needs a slow, gentle transition, or one neutral
  surface for all. (Keep the warm look for now; bigger UI pass later.)

## Ideas (unbuilt)

**A modern, tasteful MilkDrop** (the original inspiration): see
"Direction under discussion" below.

**Retro-future:** more Horizon-like pieces: night drive (road and the
spectrum as a city skyline), a desert at noon, a moonrise over the sea, an
orbital view, a 70s sci-fi paperback-cover sunset.

**Space:** a nebula painted by fluid; a ringed planet whose rings carry the
spectrum; a slow star tunnel (a calm version of the *2001* star gate);
eclipses; a comet.

**Nature:** a waterfall; wind through tall grass; falling leaves; cherry
petals in the wind (a "drift" family with Feathers); an aurora; the sea at
night; rain on a pond; snow.

**Line:** more harmonograph-like pieces; spirographs; contour lines of a
moving terrain; a single endless line drawing (Picasso-style one-liners
assembled from the melody); Lissajous figures from the stereo channels.

**Kinetic** (for beat-driven music, no flashing): a ring tunnel, an aurora
with the spectrum in its folds, ferrofluid, a curl-noise particle field.

**Done in round 4:** Tunnel, Aurora, Embers, Night Drive, Rain, Ridges,
Scope; Drift with leaves and petals; Goldberg Variation 1 demo.

**Done in round 5:** Strings, Orb, Cymatics, Contours, Mandala, Warp,
Corona; Evolve mode; lo-fi demo (HoliznaCC0, CC0).

**More ideas in Tunnel's spirit:** a nebula painted by fluid dye from each
band; silk ribbons (the waveform as a flowing 3D ribbon); a 3D synthwave
terrain flyover made of spectrum history; Lissajous gardens from stereo;
lanterns rising on a river; a waterfall whose curtain is the spectrum;
fireflies over grass.

**Still open:** a waterfall; wind through grass; a ringed planet whose
rings carry the spectrum; a nebula; more retro-future (desert at noon,
moonrise over the sea).

**Product:** a "journey" mode that moves between pieces on the music's
section changes; a live spectrum line in the bar.

## Demo tracks to add (licences checked, not downloaded yet)

- **Bach, Goldberg Variations, Kimiko Ishizaka** (the *Open Goldberg
  Variations*): released CC0, so it can ship in the app. Variation 1 or 5 are
  bright, elegant and quicker than the Satie. (opengoldbergvariations.org,
  archive.org)
- **Bach, Well-Tempered Clavier, Kimiko Ishizaka:** also an open (CC0)
  release. Prelude in C major is flowing and moderate.
- **Musopen** recordings are public domain (Chopin, Debussy, Mozart and more);
  free accounts have a daily download cap.
- **Electronic test track:** OpenGameArt lists CC0 electronic packs (for
  example a rhythm-game pack with trance, techno and drum and bass). Check each
  track's own page for the licence before using it.

## Direction under discussion (round 4 brainstorm)

Summary of the proposal discussed with the user on 2026-11-29. Not yet
agreed.

- Build one great **engine** instead of ten one-off simulations. MilkDrop's
  magic is a feedback loop: every frame warps the previous frame (zoom,
  rotate, a per-pixel motion field), fades it a little, and draws a few new
  things on top. That one idea gives endless, flowing, hypnotic motion and
  scales to thousands of presets.
- The modern, tasteful version: the same loop, but the warp is a smooth
  physical flow (fluid), the new marks are well drawn (soft particles, fine
  lines, brush strokes), and the finish is our house look. No strobing, no
  rainbow, no kaleidoscope by default.
- **Pieces become presets** (small files describing a flow, emitters, a
  palette and how the music drives them), so making a new world is quick and
  many registers fit one engine: retro-future, space, nature, line, ink.
- **Music across timescales:** beat (marks), bar (gestures), phrase (the
  scene evolves), section (journey moves on). Not only loudness and beats.
- Keep the best bespoke pieces (Impression, Horizon, Sumi, Watercolor as a
  real painting) as "hero" works alongside the engine presets.
