# Fūrin — Research

Phase 1 of the build. What I read, what it means for this project, and the
decisions that follow. Rules distilled from this live in
[DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) (interface) and
[ART-DIRECTION.md](ART-DIRECTION.md) (artworks). Sources are listed under each
section. Where a source is a practitioner blog or a reverse-engineered spec
rather than primary documentation, I say so.

---

## 1. Avoiding AI slop in UI

### What the sources say

- AI-generated interfaces converge on the statistical mean of web UI: Tailwind
  defaults, Inter, a violet gradient, three equal cards, floating pills, fake
  trust badges, gradient text, cyan-on-dark accents. The single most-cited tell
  is the purple→blue gradient (one ban list names the exact value
  `linear-gradient(135deg, #667eea, #764ba2)`).
- The diagnosis in the better essays (uxdesign.cc, "AI design isn't ugly, it's
  fluent") is that slop is not *ugly*, it is *fluent*: competent, frictionless
  and without a point of view. The cure is specificity: decisions that could
  only have been made for this product.
- Cheap overrides help (font, colour, radius) but are not sufficient. What
  separates world-class UI is the accumulation of small, deliberate details
  that are invisible because they work (Rauno Freiberg, *Invisible Details of
  Interaction Design*) and a living list of concrete interface rules (Vercel's
  *Web Interface Guidelines*, which grew out of Freiberg's list).
- Counterpoint worth keeping: generic is acceptable where identity doesn't
  matter. Here identity is the whole point, so nothing generic survives.

### What this means for Fūrin

The interface must be *derived from the artwork and the fūrin idea*, not from a
SaaS kit. Concretely: warm paper-and-ink neutrals instead of grey-blue; a
literary serif used sparingly; hairlines instead of shadows; one floating bar
instead of panels everywhere; copy that is short, plain and specific. The
full ban list, required qualities and review checklist are in
DESIGN-SYSTEM.md §1.

Sources
- [Built In — AI makes bad design look good enough](https://builtin.com/articles/ai-design-slop-era)
- [uxdesign.cc — AI design isn't ugly, it's fluent, and that's the problem](https://uxdesign.cc/ai-design-isnt-ugly-it-s-fluent-and-that-s-the-problem-131b2f4eb78c)
- [Anti AI slop ban list (ux-skill wiki)](https://github.com/Laith0003/ux-skill/wiki/Anti-AI-slop-ban-list) · [How to detect AI slop](https://github.com/Laith0003/ux-skill/wiki/How-to-detect-AI-slop-in-your-design)
- [Kosta Canatselis — Spot the slop](https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c)
- [pixelslop — AI slop pattern catalog](https://cdn.jsdelivr.net/npm/pixelslop@0.3.8/dist/skill/resources/ai-slop-patterns.md)
- [DEV — How to fix the AI-generated look](https://dev.to/alanwest/how-to-fix-the-ai-generated-look-in-your-frontend-1ahh)
- [Vercel — Web Interface Guidelines](https://vercel.com/design/guidelines) · [repo](https://github.com/vercel-labs/web-interface-guidelines)
- [Rauno Freiberg — Interfaces](https://interfaces.rauno.me/) · [Invisible details of interaction design](https://rauno.me/craft/interaction-design)
- Installed skills used as a baseline: anti-slop, motion, reduced-motion, keyboard, icon-buttons, typography, spacing, colour-palette.

---

## 2. Taste and interaction craft

### What the sources say

- **Easing.** Never ease-in for UI: the slow start reads as lag. Built-in CSS
  `ease`/`ease-out` are too weak; use stronger custom curves (Kowalski uses
  e.g. `cubic-bezier(0.32, 0.72, 0, 1)` for drawers). Ease-out at 200 ms feels
  faster than ease-in at 200 ms because movement is visible immediately.
- **Duration.** Press feedback 100–160 ms; tooltips and small popovers
  125–200 ms; larger surfaces a little longer. Things seen 100+ times a day
  (keyboard shortcuts, command toggles) should not animate at all.
  Material adds: exits can be shorter than entrances because they need less
  attention.
- **Springs** suit gestures that can be interrupted; they're not a default for
  everything (the brief bans bouncy motion, so: critically damped only).
- **Reduced motion** means fewer and gentler animations, not none: keep fades
  and colour changes, drop transforms.
- **Tooltips.** Radix defaults: 700 ms open delay, 300 ms "skip" window in
  which moving to a neighbouring trigger shows its tooltip instantly. That
  skip window is the detail that makes a toolbar feel expert rather than
  sluggish.
- **Freiberg's details** that apply here: interactions respond on pointer-down
  where safe; menus open without delay; hover regions are generous ("safe
  triangles" for submenus); focus rings are visible for keyboard users only
  (`:focus-visible`); nothing shifts layout on hover; motion has a direction
  that explains where things come from.

### Rules I'll follow

Listed with tokens in DESIGN-SYSTEM.md §3. The short version: one strong
ease-out curve for entering, a quicker one for leaving, 120–240 ms, a 4–8 px
travel at most, no scale bounces, tooltip 500 ms delay + 300 ms skip window,
menus instant, panels interruptible, everything reduced to opacity under
`prefers-reduced-motion`.

Sources
- [Emil Kowalski — Great animations](https://emilkowal.ski/ui/great-animations)
- [Emil Kowalski — animation review standards (skill file)](https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md) (secondhand encoding of his guidance)
- [Material Design — Duration & easing](https://m1.material.io/motion/duration-easing.html)
- [Radix — Tooltip](https://radix-ui.com/primitives/docs/components/tooltip)
- [Rauno Freiberg — Invisible details of interaction design](https://rauno.me/craft/interaction-design)

---

## 3. The visual mood

### 3.1 Perplexity's art direction

The brief's description (soft grain, analog colour, 70s–80s fantasy-film mood)
matches Perplexity's later campaign imagery rather than its Smith & Diction
identity, which is minimal (posters, patterns; "a Scandinavian subway
system"). Phi Hoang, Perplexity's brand experience designer, cites 1980s–90s
vintage Apple ads *for their grit and texture*, World's Fair and 1960s–80s
styles, and works with Midjourney + Photoshop. The Comet site uses AI imagery
in Perplexity's own style next to archival footage.

**Rendering decisions:** grain is part of the image, not a filter on top
(luminance-dependent, finer in highlights). Colour is analog: lifted blacks
(never #000), slightly compressed highlights, a warm bias, hues pulled
toward ochre/teal rather than saturated primaries. Atmosphere over detail:
haze, depth fog, soft light falloff. Illustrated, not glossy 3D: no specular
plastic, no chrome.

Sources: [Smith & Diction — Branding Perplexity](https://medium.com/smith-diction/branding-perplexity-ai-70eb2cb2ef48) · [Made Good — Phi Hoang interview](https://madegooddesigns.com/?p=112455) · [Off Menu — Perplexity, the AI brand](https://offmenu.substack.com/p/perplexity-the-ai-brand-everyone) · [Pangram Pangram — Comet font in use](https://pangrampangram.com/blogs/font-in-use/comet)

### 3.2 ElevenLabs-style restraint

Reverse-engineered specs (not official) agree on: light display weight (300)
that reads as lightness rather than boldness; vast white space; "typography
and subtle shadows do the heavy lifting"; 0.5 px edge shadows and 1 px inset
rings instead of drop shadows.

**Rendering decisions (UI):** light display weight; hairline borders at
0.5–1 px with low alpha; frosted layers used for at most three surfaces;
nothing heavier than a hairline separates anything.

Sources: [Design system inspiration of ElevenLabs (hagicode)](https://design.hagicode.com/designs/elevenlabs/DESIGN.md) · [open-design.ai ElevenLabs](https://open-design.ai/plugins/design-system-elevenlabs/) (both unofficial)

### 3.3 Japanese aesthetics

- **Ma** — negative space as an active element; "less is more" embodied.
  → Every artwork keeps 40–70 % of the frame quiet. Quiet passages in the music
  produce *more* empty space, not dimmer activity.
- **Wabi-sabi** — acceptance of transience and imperfection: asymmetry,
  roughness, economy, natural forces.
  → No perfect symmetry, no perfectly uniform strokes; marks fade and are
  allowed to decay. Nothing loops visibly.
- **Shibui** — simple, subtle, unobtrusive beauty; left "unadorned and
  incomplete", leaving room for the viewer's imagination. Not necessarily
  imperfect.
  → The UI is shibui; the artworks are wabi-sabi. Palettes are muted with one
  quiet accent.
- **Sumi-e** — tone comes from ink density (grinding, load, pressure) within a
  single stroke; wet-on-wet bleeding (*nijimi*), tarashikomi pooling, dry
  brush (*kasure*) for texture and movement. A stroke cannot be corrected,
  so strokes are decisive.
  → Ink is simulated as density diffusing through a wet-paper mask; strokes
  carry pressure along their length and break up into dry-brush streaks at
  their tail.
- **Ukiyo-e** — Prussian blue (from the late 1820s) largely replaced dayflower
  and indigo; the *Great Wave*'s dark stripes are Prussian blue + indigo
  overprinted with pure Prussian blue. *Bokashi* is hand-applied gradation on
  a moistened block: gradations are soft, banded slightly by the wood, never
  digital-smooth. Flat colour areas, confident outline.
  → Palette families: Prussian blue / indigo / beni red / ochre on cream.
  Gradients are bokashi-like: one hue to paper, with a slight grain.
- **Karesansui** — raked gravel ripples around stones; v2 (Zen garden).
- **Washi** — long kozo fibres, uneven thickness, translucent clouds.
  → Procedural paper: low-frequency cloudiness + directional fibre streaks +
  fine tooth, rendered once per palette into a texture.

Sources: [Wikipedia — Wabi-sabi](https://en.wikipedia.com/wiki/Wabi-sabi) · [Wikipedia — Japanese aesthetics](https://Www.Wikipedia.org/wiki/Yugen) · [Contemporary Aesthetics — On Japanese Minimalism](https://contempaesthetics.org/?p=10572) · [Haimes — Japanese design (Ritsumeikan)](https://www.ritsumei.ac.jp/~haimes/japanesedesign/pdfs/ch1_compressed.pdf) · [Wikipedia — Ink wash painting](https://en.Wikipedia.com/wiki/Sumi-e) · [JAANUS — suibokuga](https://projects.mcah.columbia.edu/jaanus/record/suibokuga) · [Google Arts & Culture — The art of monochrome ink painting](https://artsandculture.google.com/story/OwVRvB44zREmJQ) · [Wikipedia — Bokashi](https://en.wikipedia.org/wiki/Bokashi_(printing)) · [MFA CAMEO — Prussian blue, ukiyo-e colorant](https://cameo.mfa.org/wiki/Prussian_Blue:_Ukiyo-e_colorant) · [The Met — Hokusai's Great Wave](https://www.metmuseum.org/essays/hokusai-great-wave) · [Heritage Science — blue colorants in ukiyo-e](https://link.springer.com/content/pdf/10.1186/s40494-020-00406-y.pdf)

### 3.4 Leonardo's notebooks

The Royal Collection water studies (c. 1510–12) are red or black chalk under
pen and ink: a soft chalk underdrawing, then decisive pen line. Subjects:
eddies and bubbles from water falling into a pool, spiralling lines and
volutes, a different pattern in each drawing. He watched sand grains in a
stream and drew eddies *from memory*: the drawings are interpretations of flow,
not traces.

**Rendering decisions (Codex):** two layers, a faint red-chalk construction
layer (circles, radii, proportional divisions, ruled guides) and a sepia pen
layer drawn on top with slight wobble and pressure variation. Water as
spiralling volutes that braid into each other. Annotation as mirror-script-like
abstract marks in small blocks, never readable text. Paper: warm laid paper
with foxing spots and edge darkening.

Sources: [Google Arts & Culture — Studies of water](https://artsandculture.google.com/asset/studies-of-water-leonardo-da-vinci/JwH_cKj-NZ2xFg) · [British Library — Leonardo, master of water](https://artsandculture.google.com/story/NQUBwOcqhaTHJA) · [OIST — Leonardo's sketch of eddies in a plunge pool](https://www.oist.jp/image/leonardo-da-vinci-sketch-eddies-plunge-pool)

### 3.5 Retro-futurist sci-fi abstract art

Chris Foss's 1970s paperback covers and Robert McCall's optimistic NASA/2001
paintings; the airbrush-surrealism look of the late 60s–mid 80s
(supersaturated colour, floating objects, technical-illustration cues).
NASA Ames's 70s colony paintings were hand-painted acrylic, so the period
isn't only airbrush.

**Rendering decisions (Horizon, later Poster):** flat colour fields + one
long airbrush gradient sky, banded only by grain; sun as a flat disc with
horizontal cut-outs; geometry simplified to lines and planes; palettes from
faded print (dusty rose, burnt orange, teal, cream) instead of neon magenta
and cyan. The "psychedelic palette" is the trap to avoid.

Sources: [Wikipedia — Chris Foss](https://wikipedia.com/wiki/Chris_Foss) · [Wikipedia — Robert McCall](https://wikipedia.com/wiki/Robert_McCall_(artist)) · [Moss & Fog — Optimistic futurism of Robert McCall](https://mossandfog.com/the-optimistic-futurism-of-space-artist-robert-mccall/) · [CARI — Airbrush surrealism](https://cari.institute/aesthetics/airbrush-surrealism) · [NASA — retrofuturistic space art](https://www.nasa.gov/image-feature/retrofuturistic-nasa-space-art)

### 3.6 Prey (2017) neo-deco

Arkane's Talos I: an alternate history where Kennedy survived and the space
race accelerated, so 1960s optimism grows into "neo-deco". Interiors lined
with gold, marble and wood; mahogany desks laced with gold; red leather;
tall geometric art prints; 1920s–30s Art Deco typography on signage; 60s–70s
hotel lobbies; lots of squares and symmetry. (v2 Deco artwork; also informs
the brass hairline accent option.)

**Rendering decisions (v2 Deco):** symmetric sunburst and stepped-arch
geometry; brass as a warm desaturated gold (#b08d57-ish) with anisotropic
sheen rather than yellow; dark walnut grounds; marble veining as low-contrast
noise.

Sources: [Game Informer — Prey's neo-deco design](https://gameinformer.com/b/features/archive/2016/12/21/a-deeper-look-at-preys-striking-neo-deco-design) · [Bethesda — Talos I and the neo-deco future](https://bethesda.net/en-AU/news/prey-talos-i-and-the-neo-deco-future) · [Engadget — How Prey reimagined space history](https://www.engadget.com/2017-06-05-prey-arkane-alternate-history-space-race.html) · [Cook and Becker — The neo-deco future of Prey](https://www.cookandbecker.com/en/article/122/the-neo-deco-future-of-prey.html) · [Game Developer — Designing Prey's station](https://gamedeveloper.com/design/designing-i-prey-i-s-sci-fi-space-station-to-be-like-a-mega-dungeon-)

---

## 4. Rendering techniques

| Technique | Source / state of the art | Decision |
|---|---|---|
| GPU fluid (ink, watercolour) | Stam's *Stable Fluids*: semi-Lagrangian advection, Jacobi pressure iterations in ping-pong FBOs; Dobryakov's WebGL fluid is the reference web implementation. Bilinear advection smears; that's a feature for ink. | Low-res velocity grid (128–256²), 12–20 Jacobi iterations, dye at 2–4× resolution. Half-float textures; `EXT_color_buffer_float` / half-float fallback. |
| Watercolour | Curtis et al. 1997: shallow-water flow + pigment advection + **granulation** (pigment settles in paper hollows) + edge darkening + Kubelka-Munk optical compositing. | Real-time approximation: wet mask diffusion, pigment advected by the wet mask's gradient, deposition modulated by paper height (granulation), edge darkening from wet-mask gradient, subtractive mixing in "optical density" space (`paper * exp(-k·density)`), which is a cheap stand-in for K-M. |
| Ink on paper | Patent US8296668: three layers (surface, flow, fixture), lattice-Boltzmann flow; InkField WebGL: feedback shaders pushing ink by a force map, "WET" bleeding. | Two layers: *wet* ink (diffuses, advects) and *fixed* ink (absorbed). Absorption rate depends on paper fibre texture → nijimi feathering along fibres. |
| Painterly strokes | Hertzmann 1998: curved spline strokes of multiple sizes aligned to gradients; Lu et al. 2010: fully GPU stroke pipeline moved by a flow field; texture bombing on mobile (2023). | Impression: instanced brush-stroke quads, each a short curve following a flow field, sampled from a procedural "scene" colour field; coarse → fine layers; brush texture with bristle streaks. One draw call per layer. |
| Particles with physics | — | Feathers/petals: CPU physics for ≤ 300 rigid-ish bodies (drag, lift, flutter torque), instanced draw. |
| Murmuration | Ballerini et al. 2008: each starling interacts with ~7 topological neighbours, not a metric radius; this yields more robust flocks and scale-free correlations. | Boids on a spatial hash, steering from the nearest ~7 neighbours. 2–6k birds on CPU with typed arrays, single instanced draw; GPU texture boids only if needed. |
| SDF | — | Bloom petals, sun disc and calligraphy ribbon use analytic SDFs for crisp anti-aliased edges at any resolution. |
| Paper and grain | Meta tech note: add `(dither - 0.5)/255` before quantisation; GameDev.net film grain: luminance-dependent, zero-mean, reduces near black/white, hides banding. | Shared finish pass: zero-mean grain with luminance response, blue-noise-ish dither (interleaved gradient noise), animated at 24 fps (film cadence, not 60). |
| Bloom | — | Restrained: one threshold-free soft bloom from a 4-level downsample chain, mixed at 4–12 %. Never a glow halo. |
| Colour grade | LUTs are standard; for 10 artworks a parametric grade is lighter. | Parametric: lift/gamma/gain + split-toning (shadow tint, highlight tint) + soft shoulder tone map. Per-artwork values. |

**Performance notes.** Mid-range laptops and phones handle a 256² fluid with
~16 Jacobi iterations at 60 fps; dye at 512–1024 is the real cost. All sims
run at a quality-tier resolution independent of screen resolution. Render
targets capped (dpr ≤ 2, max ~2.5 MP for the main target). Windows ANGLE/FXC:
loops with `+ uZero_` bounds, no macro-expanded noise, parallel compile
(see GRAPHICS-PERFORMANCE-STANDARDS.md).

`KHR_parallel_shader_compile` is supported in Chrome/Edge 76+ and Safari 14.1+,
not Firefox. Firefox falls back to synchronous compile, which is fine once
shaders are FXC-friendly.

Sources
- [Curtis et al. 1997 — Computer-generated watercolor](https://grail.cs.washington.edu/projects/watercolor/paper_tiny.pdf)
- [US8296668 — Paper texture for watercolor effects](https://patents.google.com/patent/US8296668)
- [InkField — tech notes](https://ileivoivm.github.io/inkField/tech/en/index.html)
- [Amanda Ghassaei — Digital marbling](https://blog.amandaghassaei.com/2022/10/25/digital-marbling/)
- [Jamie Wong — WebGL fluid simulation](https://jamie-wong.com/2016/08/05/webgl-fluid-simulation) · [rreusser — Stable fluids](https://rreusser.github.io/notebooks/stable-fluids) · [Dobryakov WebGL-Fluid-Simulation](https://www.github.com/ergarcade/WebGL-Fluid-Simulation)
- [Hertzmann 1998 — Painterly rendering with curved brush strokes](https://mrl.cs.nyu.edu/publications/painterly98/) · [Lu et al. 2010 — Interactive painterly stylization](https://gfx.cs.princeton.edu/pubs/Lu_2010_IPS/lu_2010_ips.pdf) · [Hertzmann & Perlin 2000 — Painterly video](https://mrl.cs.nyu.edu/publications/painterly-video/hertzmann-perlin-npar2000.pdf)
- [Ballerini et al. — topological interaction (via PMC)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3360731/) · [Cornell — How starling flocks create murmurations](https://www.allaboutbirds.org/news/how-do-starling-flocks-create-those-mesmerizing-murmurations/)
- [Meta — Shader snippets for efficient 2D dithering](https://developers.meta.com/vr/blog/tech-note-shader-snippets-for-efficient-2d-dithering/)
- [GameDev.net — Time-varying film grain](https://gamedev.net/shaderlab/57-time-varying-film-grain/)
- [caniuse — KHR_parallel_shader_compile](https://caniuse.com/wf-khr-parallel-shader-compile) · [MDN](https://developer.mozilla.org/docs/Web/API/KHR_parallel_shader_compile)

---

## 5. Music-reactive design

### What the sources say

- **Onsets.** The standard recipe: STFT → magnitude → sum of *positive*
  frame-to-frame differences (spectral flux) → adaptive threshold (local mean ×
  ~1.4, or median) → peak picking with a refractory period. Energy-based onset
  is 10× cheaper but misses soft attacks on pitched instruments — exactly the
  attacks classical music is made of, so spectral flux (log-compressed) is
  required.
- **Tempo** comes from autocorrelation of the onset function; a DP tracker
  picks the beat sequence; a uniform grid fails on tempo changes.
- **Dynamics.** An envelope follower (one-pole, separate attack and release)
  is the base. Fast gain changes cause "pumping"; long attack/decay reduce
  artifacts at the cost of responsiveness. Attack + release under ~30 ms
  produce artifacts. Dynamic normalisation readjusts gain to the programme.
- **Milkdrop/projectM** expose bass/mid/treb with attenuated (smoothed)
  counterparts, and a beat-sensitivity control; most presets do "on-beat"
  pulses. That is the VU-meter school we are *not* following.

### The dancer principle, as an algorithm

1. **Normalise first.** Auto-gain per band: a slow peak follower (attack
   ~0.3 s, release ~8 s) with a noise floor. All features live in 0..1
   relative to *this* piece's recent dynamics, so Satie and techno both use
   the full range. Mic input gets a higher floor and slower gain.
2. **Envelopes, not values.** Every visual parameter is driven by an
   envelope with attack 60–200 ms and release 400–2000 ms. Visuals *rise
   with* the music and *exhale after* it.
3. **Two speeds of energy.** `energyFast` (~150 ms) for gestures, `energySlow`
   (~3 s) for the phrase. Intensity follows the slow one; strokes follow the
   fast one. Contrast between them = "a big moment".
4. **Events are rare and earned.** Onsets fire only above an adaptive
   threshold with a 120 ms refractory period; an onset's *strength* (how far
   over threshold) scales the gesture. A "big moment" is an onset whose
   strength is in the top ~10 % of the last 20 s, and it triggers the
   artwork's grand gesture at most every few seconds.
5. **Anticipation.** With a stable tempo estimate, a `beatPhase` (0..1) is
   available; artworks may lean *into* the next beat (subtle pre-motion over
   the last 15 % of the phase) instead of only reacting after it.
6. **Brightness → colour, not size.** Spectral centroid (normalised against
   its own running range) maps to colour temperature, ink wetness or detail.
7. **Stillness is a response.** `silence` (0..1, smoothed over ~1.5 s)
   pushes artworks toward their ambient behaviour and toward *more* empty
   space; it never freezes them.
8. **Calm ↔ Lively** scales envelope depth and event probability;
   **Sensitivity** scales the auto-gain target. Neither ever produces a strobe.

Sources
- [audiojs/beat](https://github.com/audiojs/beat) · [audiojs/beat-detection](https://github.com/audiojs/beat-detection)
- [Keavon — Web-Onset (spectral flux in Web Audio)](https://github.com/Keavon/Web-Onset)
- [OBTAIN — Real-time beat tracking (arXiv)](https://arxiv.org/pdf/1704.02216)
- [DEV — Real-time beat detection in web DJ apps](https://dev.to/hacker_ea/real-time-beat-detection-in-web-based-dj-applications-40p3)
- [UCSD synthnotes — Amplitude detection](https://synthnotes.ucsd.edu/wp4/?p=246) · [Dynamic Audio Normalizer](https://github.com/cpuimage/DynamicAudioNormalizer) · [Cycling '74 — Dynamics processing](https://docs.cycling74.com/api/latest/max8/tutorials/09_dynamicschapter02)
- [Geisswerks — MilkDrop preset authoring](https://www.geisswerks.com/milkdrop/milkdrop_preset_authoring.html) · [LowFatMilk manual](https://github.com/kockie69/Visualizer/blob/main/docs/lowfatmilk.md)

---

## 6. Audio input in the browser

| Path | Support (verified Nov 2026) | Notes |
|---|---|---|
| **Tab audio** — `getDisplayMedia({audio:true, video:true})`, user picks a tab and keeps "Share tab audio" on | Chrome/Edge desktop on all OSes. Not Firefox, not Safari. | Video track is required by the API; we stop it immediately and never render it. `preferCurrentTab:false`, `selfBrowserSurface:"exclude"`, `systemAudio:"include"`. |
| **System audio** — same call, user picks *Entire screen* + "Share system audio" | Chrome/Edge on Windows and ChromeOS. macOS: Chrome 141+ on macOS 14.2+ (Addpipe testing, Feb 2026; not in release notes). Linux: unreliable. | Chrome offers audio with *screens* only where the OS allows. Offer on Windows/ChromeOS; on macOS show it as "may work on macOS 14.2+". |
| **Microphone** — `getUserMedia({audio:{echoCancellation:false, noiseSuppression:false, autoGainControl:false}})` | Every modern browser including Safari, Firefox, iOS, Android. | Safari enables echo cancellation by default; must be disabled or music gets ducked. iOS needs a user gesture to resume the AudioContext or analysers read flat zeros. Own AGC with a higher noise floor. |
| **File** — drag-drop or picker, `<audio>` + `MediaElementSource` | Everywhere. | Formats: whatever the browser decodes (MP3, AAC, WAV, FLAC; Ogg not on older Safari). |
| **Demo** — bundled MP3 | Everywhere. | Starts on first gesture (autoplay policy); before that the artwork runs in Ambient so the first frame is already alive. |
| **Wallpaper Engine** — `window.wallpaperRegisterAudioListener(cb)` | Current in official docs. | 128 floats: 0–63 left, 64–127 right, bass→treble, ~0–1. Feature-detect; no permission prompt. |
| **Lively Wallpaper** — `window.livelyAudioListener(arr)` with `"Arguments": "--audio"` in LivelyInfo.json | Current in Lively wiki. | 128 floats, "typically" 0–1 (clamp). |

**Onboarding decision.** Order shown in the input sheet:
Chrome/Edge desktop → Tab, System (Windows/ChromeOS; "macOS 14.2+" note on
Mac), Mic, File, Demo. Safari/Firefox desktop → Mic, File, Demo (tab capture
listed as "Needs Chrome or Edge" in a muted line, so it's honest without
being a dead button). Phones → Mic, File, Demo.

**Demo track.** Erik Satie, *Gymnopédie No. 1*, performed by Robin
Alciatore, from Musopen via Wikimedia Commons; released into the public
domain by its author (worldwide); Musopen requests in-line attribution, which
the About panel and the bar's track line give. 3:04. Slow, sparse and
dynamic enough to show the dancer principle: it proves classical music looks
beautiful, which is the hard case.

Sources
- [Chrome — Privacy-preserving screen sharing controls](https://developer.chrome.com/docs/web-platform/screen-sharing-controls)
- [Blink — Intent to ship: systemAudio](https://groups.google.com/a/chromium.org/g/blink-dev/c/bIGZVdkZ4OE) · [Intent to ship: windowAudio](https://groups.google.com/a/chromium.org/g/blink-dev/c/66dDyQoX3RI)
- [Addpipe — getDisplayMedia captures system sound on Chrome on macOS (2026)](https://blog.addpipe.com/getdisplaymedia-allows-capturing-the-screen-with-system-sounds-on-chrome-on-macos/)
- [caniuse — getDisplayMedia audio capture](https://caniuse.com/mdn-api_mediadevices_getdisplaymedia_audio_capture_support)
- [WebKit bug 180522 — iOS analyser flat without gesture](https://bugs.webkit.org/show_bug.cgi?id=180522) · [Apple forums — Safari mic gain/echo cancellation](https://developer.apple.com/forums/thread/832452) · [Addpipe — getUserMedia audio constraints](https://blog.addpipe.com/getusermedia-audio-constraints.md)
- [Wallpaper Engine — Web audio visualization](https://docs.wallpaperengine.io/en/web/audio/visualizer.html)
- [Lively — Web Guide V: System data](https://github.com/rocksdanister/lively/wiki/Web-Guide-V-:-System-Data)
- [Commons — Satie, Gymnopédie No. 1 (Musopen, PD)](https://commons.wikimedia.org/wiki/File:Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg)

---

## 7. Name

A search for "Fūrin" as an app or `furin.app` site found nothing in the
visualizer space (App Store results were unrelated visualizers). Fūrin is
also a common noun in Japanese, which helps (evocative) and hurts (not
trademarkable on its own). Domain availability can't be checked from here
without a registrar API; logged as an open item in NIGHT-LOG.md. I'm keeping
the working name.

Source: web search, 29 Nov 2026 (App Store and general results).
