# Fūrin: case study source material

For whoever is writing Stefan Tilke's portfolio page or résumé (including another AI session).
Everything here was checked against the repo on 2 December 2026. Section 9 lists what must not be claimed.

## 1. In one line

**Fūrin turns any music into living artworks, in the browser.**

A *fūrin* is a Japanese wind chime. It makes the invisible wind audible. Fūrin does the reverse: it makes music visible.

## 2. At a glance

| | |
|---|---|
| **What** | A music visualizer built as an art gallery: 43 real-time artworks that respond to whatever is playing |
| **Type** | Self-initiated portfolio project |
| **Role** | Stefan Tilke: concept, creative direction, art direction, UX and UI direction, curation, quality control |
| **Build** | Directed with AI coding agents (Claude Code, and Gemini in Antigravity) |
| **Timeline** | First commit 29 November 2026, final round 2 December 2026, about 135 commits across 14+ review rounds |
| **Stack** | Raw WebGL2, Web Audio, TypeScript, Vite. No runtime dependencies: no Three.js, no React |
| **Size** | About 18,900 lines of TypeScript and shader code; 171 KB of JavaScript gzipped |
| **Content** | 43 artworks in 8 groups, 229 named variants, 191 curated palettes, 163 visible controls |
| **Privacy** | No account, no backend, no tracking. Sound is analyzed on the device and never recorded or uploaded |

## 3. Who it is for

- **People listening at home** who want something beautiful on a second monitor or a TV.
- **Hosts, cafés, studios and small venues** that want atmosphere without nightclub visuals.
- **Musicians and DJs** who need a backdrop for a stream or a set.
- **People who like generative art** and want something they can shape themselves.

Most music visualizers fall into two camps: bar charts, or strobing psychedelia. Fūrin is for people who want neither. It should look good enough to leave on a wall.

## 4. What it does

- **Listens to anything:** a browser tab (Spotify, YouTube, SoundCloud), the whole computer, a microphone, or a dropped file. Demo tracks are built in, so the first visit needs no setup.
- **43 artworks:**
  - *Flow:* Fluid, Light Fall, Kaleidoscope, Mandala, Cymatics, Embers
  - *Line:* Harmonics, Loom, Currents, Wisp, Strings, Slipstream, Wave, Ridges, Contours, Mesh, Scope
  - *Cosmos:* Tunnel, Rings, Singularity, Binary, Corona, Warp
  - *Form:* Orb, Ferrofluid, Bounce, Hallway
  - *Painterly:* Impression, Nocturne, Watercolor, Sumi
  - *Poster:* Slinky, Voyage, Solstice, Orbits, Lattice
  - *Landscape:* Horizon, Aurora, Caustics, Night Drive, Rain
  - *Meters:* Spectrum, Studio
- **Variants that change structure,** not just color. Fluid alone has 16, from ink drops to a folded-paper inkblot.
- **A live gallery.** Every tile is a small running preview, and hovering one shows it full screen.
- **Tune.** Palettes, plain-language sliders, camera, film grain, and an optional CRT finish.
- **Live.** Sliders drift, colors evolve, palettes cycle, or Auto tour moves through the gallery. Every slider can be held still.
- **Ambient mode** for running without music, fullscreen, shareable settings links, offline use, and support for running as a desktop wallpaper.

## 5. The story

**The brief was emotional.** Someone lands on it, presses play, and stops breathing for a second. Every frame should be good enough to print. The interface should be so quiet that you only notice its craft when you look for it.

**The first version failed.** The plan was ten painterly pieces: ink, feathers, calligraphy, flocks of birds. They made nice stills. Then they met real funk, and nobody could tell they were listening. The music nudged a brush here, a speed there. It was atmosphere with a soundtrack.

**So the project was rethought, in writing** (`RETHINK.md`). The new rule: *a viewer must be able to see the music itself.* Bass, treble, loudness and beats have to appear as form. At the same time, the cheap trick was banned for good: the whole frame never pulses or flashes with the beat. The music had to act inside the picture, like weather.

**That tension shaped everything after it.** In Horizon, the spectrum is the mountain range and its light runs down the grid toward you. In Fluid's Waterfall, every band pours its own dye. In Hallway, each lit panel is a frozen moment of sound. In Cymatics, sand gathers into the pattern the pitch rings, and lies still when the music stops.

**Then came curation.** More than fifty pieces were built and nine were retired or folded into others, including most of the original ten. Pieces that were liked were pushed further; pieces that were merely fine were rebuilt or cut. The gallery was reordered around what people should see first.

**The last stretch was polish.** A two-pixel jagged edge on a ferrofluid pool. Dots in a settings panel that were not perfectly round. Paintings that kept moving after the music paused. None of these would stop someone using it. All of them would stop someone believing in it.

## 6. The hard parts

1. **Judging taste at scale.** "Is it beautiful?" has no test suite. The answer was many short review rounds, specific written feedback, and a running record of what worked and why, so later decisions built on earlier ones.
2. **Legible without being loud.** Reactive visuals tend to flash; calm visuals tend to look unrelated to the sound. Each piece needed its own answer to "where is the music?".
3. **Making AI-assisted work not look AI-made.** Banned from the start: neon glow, decorative gradients, stacked glass cards, filler copy. Kept: warm color, film grain, quiet type, restraint, a light Japanese influence (*shibui*, *ma*).
4. **One interface over 43 backgrounds.** The same panels must read over black space and white paper. They use frosted glass and take a tint from the current artwork, and the whole interface fades away when you stop moving.
5. **Depth without overwhelm.** 163 controls exist, but a first-time visitor sees a short list. Variants do the heavy lifting, an Advanced switch holds the rest, and only controls that mean something for the current form are shown.
6. **Smoothness as a principle.** Changing a composition dissolves instead of cutting. Toggles update in place. In the final round, every toggle in the Live card was measured to move nothing else in the panel.
7. **Directing two AI agents.** Claude Code and Gemini took turns on one codebase. A shared handoff file, written rules and a wishlist kept context, taste and unfinished work from getting lost between sessions.

## 7. Technical craft (for a deeper section)

- **Custom audio analysis:** 64 logarithmic bands, beat and onset detection, brightness, tempo estimate, automatic gain so quiet and loud tracks both use the full range, and a phase-locked waveform (like an oscilloscope trigger) so line pieces stay steady.
- **Real simulation where it matters:** a Navier–Stokes fluid solver (Fluid), a wave-equation pond with refracted caustics (Caustics), tens of thousands of GPU sand grains on a vibrating plate (Cymatics), wet-on-wet pigment with drying edges (Watercolor), gravitational lensing (Singularity).
- **Painting as a process:** Impression and Nocturne are built from thousands of individual strokes laid in time with the music.
- **Bugs worth telling:**
  - Watercolor kept bleaching in 3 seconds instead of 45. Cause: half-float GPU buffers round toward zero, so slow fades ran many times too fast. The fix was 32-bit buffers for paint.
  - Ferrofluid's rim looked like a staircase. It was not ordinary aliasing: rays stepped past the liquid's thin edge in blocks. The fix was to always test the exact point where a ray meets the plate.
  - Rain's ripples looked tilted. Perspective is now part of the wave equation itself, so rings flatten and shrink with distance.
- **Performance:** quality adapts to measured frame time, shaders compile in the background, and the app recovers from lost graphics contexts. Shaders follow rules written for Windows' Direct3D compiler.

## 8. Copy to adapt

**Portfolio intro**
> A fūrin is a Japanese wind chime: it makes the wind audible. I wanted to do the reverse and make music visible. Fūrin is a gallery of 43 living artworks that respond to whatever you play, from ink blooming in water to a spectrum that rises as a mountain range.

**Pull quotes**
> The music should act inside the picture, like weather.

> I built more than fifty. Forty-three made it onto the wall.

**Résumé bullets**
- Conceived and directed Fūrin, a browser-based gallery of 43 real-time, music-reactive artworks (WebGL2, Web Audio, TypeScript; no runtime dependencies).
- Set the art direction, interaction model and quality bar, and ran 14+ review rounds that took the project from 10 planned pieces to a curated 43 with 229 variants.
- Directed two AI coding agents on one codebase with written standards, a shared handoff protocol and a living backlog.
- Designed an interface that stays legible over 43 very different artworks and fades away when not in use.

**Suggested visuals, in order**
1. Fluid (Nebula Ring) full screen, as a short video with sound
2. Impression, then a close crop of the strokes
3. Gallery and Tune open side by side over an artwork
4. A grid showing the range: Singularity, Loom, Horizon, Voyage, Cymatics, Ink Drops
5. A before and after: an early piece that failed, and what the new rule produced

Show it moving, with sound. Stills undersell it.

**Section order:** hook video → the idea → the first version failed → the rule that fixed it → the range → the interface → directing AI agents → craft details → try it.

## 9. Be accurate about these

- **Authorship:** Stefan directed and curated; AI agents wrote the code. Say so plainly. Do not write "hand-coded".
- **No usage numbers, awards, clients or testimonials exist.** Don't invent any.
- **Devices:** development and checks were on one Windows PC with a high-end graphics card. Phones, Safari and low-end laptops have not been systematically tested, so make no frame-rate claims for them.
- **Browser support for listening:** tab audio needs Chrome or Edge on a computer. Other browsers can use the microphone or a file.
- **Influences, not copies:** MilkDrop and VIZZ.fm for breadth; Impressionism, sumi-e and mid-century posters for mood.
- **Demo music credits:**
  - Bach, *Goldberg Variations*, Variation 1: Kimiko Ishizaka (CC0)
  - Haydn, "Lark" Quartet, first movement: Musopen String Quartet (public domain)
  - "Autumn": HoliznaCC0 (CC0)
  - "Chillwave Nightdrive": Bogart VGM (CC BY 3.0; the credit and link must stay in the app)

## 10. Where to look in the repo

`BRIEF.md` (original vision) · `RETHINK.md` (why version one failed) · `ART-DIRECTION.md` and `DESIGN-SYSTEM.md` (rules) · `NIGHT-LOG.md` (every round) · `WISHLIST.md` (feedback and what is open) · `HANDOFF.md` (current state)
