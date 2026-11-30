# Fūrin — Brief

*Working name. A fūrin is a Japanese wind chime: it makes the invisible wind audible. This app does the reverse: it makes music visible.*

A browser app that turns any music into living artworks: painterly, organic, elegant and hypnotic, never a psychedelic trip. Built by Stefan Tilke (designer and AI creative technologist) as a portfolio side project. It sits next to Phosphor FX Lab and HUD Studio, and its job is to show a different kind of beauty: artistic, organic and refined, not just high-tech.

**The bar:** someone lands on it, presses play, and stops breathing for a second. Every artwork could be a still from a beautiful short film. The interface is so quiet and refined that people notice its craft only when they look for it.

---

## 0. Research first, then build

Before writing app code, do real research and write it up in `RESEARCH.md` with sources. Use any installed design skills as a baseline, but do your own research too, because the bar here is higher than any checklist.

1. **Avoiding AI slop in UI.** Find the most respected current guidance on what makes AI-generated interfaces look generic, and on what separates world-class product UI from template UI. Turn it into a concrete rules list for this project: banned patterns, required qualities, and a review checklist. At minimum, ban purple/blue gradients, glowing neon accents, generic glassmorphism cards stacked everywhere, emoji icons, decorative clutter, bouncy springs on everything, centered-hero-plus-three-cards layouts, and filler copy.
2. **Taste and interaction craft.** Research motion and micro-interaction principles from top product teams and designers: timing, easing, choreography, hover intent, focus states, reduced motion, and how premium apps handle panels, menus and tooltips. Write the rules you'll follow.
3. **The visual mood.** Research and describe precisely:
   - The dreamy, painterly, slightly retro AI-era art style used in brands like Perplexity's art direction (soft grain, analog color, 70s–80s fantasy film mood like *Labyrinth*, illustrated and atmospheric rather than glossy 3D).
   - ElevenLabs-style restraint: fine lines, subtle patterns, frosted layers, generous space.
   - Japanese aesthetics: *ma* (negative space), *wabi-sabi* (imperfection), *shibui* (subtle elegance), sumi-e ink painting, ukiyo-e woodblock color and line, karesansui (dry Zen gardens), washi paper texture.
   - Leonardo da Vinci's notebook drawings: sepia ink, construction geometry, studies of water, flight and botany, annotation.
   - Retro-futurist sci-fi abstract art: flat color fields, geometric forms, gradients like old airbrush posters, 1970s space art.
   - The neo-deco retro-futurism of the game *Prey* (2017): Art Deco geometry, brass and gold, rich dark woods, 1960s optimism.
   
   Translate each into concrete rendering decisions: palettes, textures, line quality, motion character.
4. **Rendering techniques.** Research how to make generative graphics look painterly and high-end in real time on the web: GPU fluid simulation for watercolor and ink diffusion, flow fields and brush-stroke rendering, stroke-based painterly rendering, particle systems with physics (feathers, petals), boids (murmuration), signed distance fields, paper and grain textures, dithering and film-grain finishing, bloom done tastefully, color grading with LUTs. Note what runs smoothly on a mid-range laptop and phone.
5. **Music-reactive design.** Research how the best music visualizers map audio to motion *musically*: frequency bands, onset and beat detection, spectral flux, spectral centroid (brightness), loudness envelopes, tempo estimation, and auto-gain for quiet and loud music. The core principle: **respond to music the way a dancer would, not the way a VU meter would.** Smooth envelopes, anticipation and release, big gestures on big moments, stillness in quiet passages. Classical music must look as beautiful as electronic music.
6. **Audio input in the browser.** Confirm current support for each input path and design the onboarding around what works on each browser (see section 3).

Summarize the research into `DESIGN-SYSTEM.md` (UI rules and tokens) and `ART-DIRECTION.md` (artwork principles), then build.

---

## 1. The experience

- **The artwork is the product.** It fills the screen edge to edge. The interface floats over it and gets out of the way: it fades away after a few seconds of no mouse movement and returns on any movement.
- **Instant delight.** On first load, a built-in demo track plays (public-domain classical music, e.g. a Musopen recording or another verified public-domain/CC0 source, with credit) with a beautiful artwork. No permission prompt needed to see it working. Connecting your own music is one obvious step away.
- **Three modes:**
  - **Listen:** reacts to music.
  - **Ambient:** no music needed. Each artwork drifts on its own with gentle generative motion, like a screensaver or a living painting.
  - **Tune:** customize the current artwork.
- **Fullscreen** with one click or key, cursor hidden while idle.

## 2. Interface

**Feel:** Japanese minimalism meets premium software. Quiet, precise, warm. Frosted glass used sparingly and legibly: a few floating surfaces with soft blur over the artwork, fine hairline borders, no heavy shadows, no gradients for decoration. Typography is refined and restrained (one serif or humanist face for display, one clean sans for UI, numerals tabular). Colors come from the artwork: the UI picks up a subtle tint from the current palette, but stays mostly neutral.

**Structure:**

- **Minimal bar** (bottom center, frosted): play/pause or input status, current artwork name, a subtle live audio meter (a fine line, not bars), buttons for Gallery, Tune, Ambient and Fullscreen.
- **Gallery:** a frosted overlay grid of artworks, grouped by collection, each tile a **live** miniature preview. **Hovering a tile previews it on the main canvas** with a soft crossfade; clicking commits; moving away restores the previous artwork.
- **Tune panel:** a slim frosted side panel with 4–8 meaningful controls per artwork, never more. Every artwork shares:
  - Palette (curated swatches per artwork plus a custom option)
  - Sensitivity
  - Calm ↔ Lively (how strongly it reacts)
  - Speed
  - Detail/quality
  
  Plus 2–4 artwork-specific controls with plain names (e.g. "Ink density", "Petal count", "Wind"). **Hovering a palette swatch or option previews it live.** Presets: save, name and recall; a "Surprise me" that stays tasteful.
- **Input sheet:** a small frosted sheet that explains each way to connect music in one line each, with the best option for the user's browser shown first.

**Controls and micro-interactions:**

- Sliders: thin track, small handle, tick at the default, double-click to reset, editable value, Shift for fine control.
- Tooltips: one short line saying what something does, shortcut in a muted second line only when one exists, a short delay before showing.
- Menus and dropdowns: crisp, fast, keyboard navigable, with hover previews where the choice is visual.
- Right-click on the canvas: next/previous artwork, favorite, open Tune, copy share link, fullscreen.
- Motion: quick and soft, eased, never bouncy. Panels fade and slide a few pixels. Everything respects `prefers-reduced-motion`.
- Keyboard shortcuts: space (play/pause), ←/→ (artwork), F (fullscreen), T (Tune), G (Gallery), A (Ambient), ? (shortcut list).
- Every state is designed: loading, permission denied, no audio detected ("Nothing playing? Start your music, or try Ambient"), unsupported browser, offline.
- Accessible: full keyboard use, visible focus, contrast checked over bright and dark artworks.

## 3. Audio input (must be honest and simple)

Offer these, best first for the user's browser:

1. **Listen to a browser tab** (Chrome/Edge desktop): share the tab playing Spotify Web, YouTube, Apple Music Web, SoundCloud etc. with "Share tab audio". Works on Windows, macOS, Linux and ChromeOS.
2. **Listen to your whole computer** (Chrome/Edge on Windows and ChromeOS; recent Chrome on macOS where the system allows): share the entire screen with "Share system audio". This catches the Spotify desktop app, Apple Music and any other app. Use `systemAudio: "include"`. Verify current support and show this option only where it works.
3. **Listen through the microphone** (every browser including Safari, Firefox, iOS and Android): hears the room. Best for TVs, phones and living-room speakers. Tune the analysis for mic input (noise floor, auto-gain).
4. **Play a file**: drag and drop or pick an audio file.
5. **Demo track**: built in, always available.

Never show video of the shared screen or tab; only the audio is used. Stop capture cleanly. Remember the last choice. Detect silence and show a gentle hint.

## 4. Where it runs, and getting it onto other screens

- **A second monitor:** drag the window there and press F.
- **A TV:** document the simple options in a short "Put it on a big screen" help sheet:
  - Connect a laptop by HDMI.
  - Use Chrome's "Cast tab" to a Chromecast or Google TV.
  - Use AirPlay screen mirroring from a Mac.
  - Open the site in the TV's own browser in Ambient mode (or with microphone input if the TV allows).
  
  No custom casting protocol in v1.
- **Wallpaper:** Ambient mode works as a web wallpaper in Lively Wallpaper and Wallpaper Engine. Check whether Wallpaper Engine's web-wallpaper audio API (`wallpaperRegisterAudioListener`) is still current; if so, support it, since it gives system audio with no permission prompt on Windows.
- **Share links:** the URL encodes the artwork, palette and settings.
- **Performance budget:** smooth 60 fps on a recent MacBook and a mid-range Windows laptop, and at least 30 fps on recent iPhones and Android phones. Use adaptive resolution and quality tiers chosen automatically by measured frame time, pause when the tab is hidden, and never overheat a laptop in Ambient mode. Use WebGL2 everywhere; WebGPU only as an optional enhancement with a WebGL2 fallback.

## 5. The artworks

Build fewer, better. **v1 = 10 artworks**, each art-directed to the level of a finished piece. Ship in collections. The organic and painterly ones are the heart of the app and come first in the gallery.

### Collection: Ink & Paint *(lead collection)*
1. **Sumi:** sumi-e ink on washi paper. Brush strokes bloom and bleed on beats; quiet passages leave space (*ma*). Ink diffusion via GPU fluid; real paper texture.
2. **Watercolor:** pigments drop into wet paper and diffuse, with granulation and soft edges; bass blooms new washes, highs add fine wet-on-wet detail.
3. **Impression:** a living Monet-like painting from a flow field of brush strokes; color temperature follows the music's brightness.
4. **Calligraphy:** a single elegant brush ribbon traces the melody, with pressure, speed and dry-brush texture.

### Collection: Nature
5. **Bloom:** flowers (peony, cherry blossom, lotus) open and close with musical phrases; petals drift on strong moments. Illustrated, not photoreal.
6. **Feathers:** feathers fall and drift with real physics; gusts of wind on beats; soft depth of field.
7. **Murmuration:** a flock of thousands of birds swirling at dusk (boids), tightening and releasing with the music.

### Collection: Line
8. **Codex:** Leonardo da Vinci notebook style. Sepia ink line studies of water spirals, flight and geometric construction drawn and redrawn with the music, with faint handwritten-style annotation marks (abstract, not real text).
9. **Harmonograph:** elegant dancing lines: harmonograph and Lissajous curves drawn like fine pen on paper or light in space. The minimal, 2001-style elegant option.

### Collection: Retro-future
10. **Horizon:** a refined synthwave grid and sun, done with taste: muted colors, film grain, analog airbrush gradient sky, no neon overload.

### Planned for v2
Deco (Prey-inspired neo-deco geometry in brass and gold), Celestial (nebulae, orbits, aurora), Zen garden (raked sand ripples around stones), Ukiyo (woodblock waves inspired by public-domain Hokusai prints), Silk (flowing fabric), Poster (1970s retro-futurist abstract color fields and shapes, from Stefan's own references), Morph (organic blobs with beautiful materials), and a custom artwork builder.

### Every artwork must have
- A beautiful **Ambient** behavior with no audio.
- A tasteful mapping to music: an energy envelope drives intensity, onsets drive events, spectral brightness drives color or detail, tempo drives speed. It looks great with classical, jazz, ambient, electronic and pop.
- 3–6 curated palettes plus custom.
- A finishing pass: paper/grain texture, color grade, restrained bloom, no banding (dither gradients).
- A still frame that would look good printed as a poster.

## 6. Name and logo

- Name: **Fūrin** (working). Check availability before committing; alternatives are in the chat.
- Logo: a minimal glyph of a wind chime: a small circle (the bell) with a fine line and a hanging paper strip. In the app, **the strip sways gently with the music.** A wordmark in a refined typeface with generous letter spacing.
- Favicon and app icon derived from the glyph.

## 7. Tech

- Static, local-first web app with no accounts and no backend. Vite + TypeScript. Three.js or raw WebGL2, whichever suits each artwork; shared post-processing for grain, grade, bloom and dithering.
- An artwork plugin interface: each artwork declares its name, collection, controls, palettes, ambient behavior and quality tiers, and receives one shared audio-features object per frame (bands, energy envelope, onset, beat, centroid, tempo, silence).
- One audio engine module (Web Audio `AnalyserNode` plus custom feature extraction), shared by all artworks.
- An installable PWA (works offline after first visit; installs to the home screen on phones).
- Ask before adding dependencies beyond these.

## 8. Build order (commit after each phase; verify in the browser with screenshots)

1. **Research** → `RESEARCH.md`, `DESIGN-SYSTEM.md`, `ART-DIRECTION.md`.
2. **Foundation:** audio engine with all input paths and the demo track; artwork plugin system; render loop with adaptive quality; one artwork (**Sumi**) done to the full bar.
3. **Interface:** minimal bar, Gallery with live previews and hover-preview, Tune panel, input sheet, fullscreen, idle fade, shortcuts, all states. Polish to the research rules.
4. **Artworks:** the remaining 9, organic and painterly first. Each one gets at least 3 visual rounds (screenshot, critique against `ART-DIRECTION.md`, improve) before moving on.
5. **Ambient mode, share links, big-screen help, wallpaper support, PWA.**
6. **Logo and wordmark**, the loading screen, and a short "About" panel with credits.
7. **Performance and quality pass** on desktop and mobile emulation, plus a full slop review against the checklist, fixing everything it finds.

Keep `NIGHT-LOG.md` updated with what was done, decisions made, what's rough and what's next.
