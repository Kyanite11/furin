# Fūrin — Art direction

Every frame could be a still from a beautiful short film. Derived from
RESEARCH.md §3–5.

## 1. Principles

1. **Ma first.** 40–70 % of the frame is quiet at any moment. Quiet music
   → more space. Composition is asymmetric: weight sits on thirds, never
   dead centre unless the piece is about centre (Harmonograph, Horizon sun).
2. **Material, not pixels.** Every artwork has a physical medium (paper,
   ink, pigment, pen, air, film) and behaves like it: ink bleeds along
   fibres, pigment granulates, pen line has pressure, light has haze.
3. **Analog colour.** Lifted blacks (darkest value ≥ L* 6), highlights roll
   off softly, palettes are 3–5 colours with one accent used sparingly.
   No saturated primaries, no neon, no pure #000/#fff.
4. **Grain and dither always.** Zero-mean grain, luminance-weighted
   (strongest in mid-tones), refreshed at 24 fps. Dither every gradient.
   Banding anywhere is a bug.
5. **Bloom is breath, not glow.** ≤ 12 % mix, wide radius, no threshold
   halo. Off for the paper artworks except a tiny amount for luminous ones.
6. **Wabi-sabi motion.** Nothing loops visibly; nothing is perfectly
   regular. Slow drift is constant; events are rare and decisive.
7. **Dancer, not VU meter.** Smooth envelopes (attack 60–200 ms, release
   0.4–2 s), big gestures only on big moments, stillness in quiet passages,
   anticipation where tempo is known. Never strobe, never jitter.
8. **Ambient is a first-class state.** With no audio each artwork drifts
   with its own slow generative score, beautiful enough to leave on a TV
   all evening, at ≤ 30 fps.
9. **Poster test.** Pause any frame: would it sell as a print? If a frame
   shows clutter, uniform noise or an obviously "digital" artefact, fix it.

## 2. Shared finishing pass

Applied to every artwork in this order, parameters per artwork:
`artwork colour → bloom (soft, mixed) → grade (lift/gamma/gain, split-tone
shadows/highlights) → soft-shoulder tone map → vignette (elliptical,
≤ 18 %) → grain (luminance-weighted) → dither (±0.5/255, interleaved
gradient noise) → output`.

Paper is the artwork's job (it has to interact with the medium), the finish
just completes the print.

## 3. Shared music mapping

| Feature | Meaning | Typical use |
|---|---|---|
| `energySlow` | phrase intensity | how much happens, overall density |
| `energyFast` | gesture | stroke force, ripple size |
| `bands[0..5]` | sub, bass, low-mid, mid, high-mid, air | bass → big forms; highs → fine detail |
| `onset`, `onsetStrength` | a new note/hit | spawn a mark, a petal, a gust |
| `bigMoment` | top-10 % onset, rate-limited | the artwork's grand gesture |
| `centroid` | brightness | colour temperature, wetness, detail |
| `tempo`, `beatPhase` | pulse | speed of drift, anticipation |
| `silence` | nothing playing | glide into ambient, open space |

Controls shared by all: **Palette**, **Sensitivity**, **Calm ↔ Lively**,
**Speed**, **Detail**.

## 4. The artworks

### 1 · Sumi — *Ink & Paint* (lead)
- **Medium:** sumi ink on unsized washi. Paper is warm off-white with kozo
  fibres and faint cloudiness; ink is a cool-neutral black that goes brown
  where thin.
- **Form:** decisive brush marks that land and then *bleed* outward along
  fibres (nijimi), leaving soft grey halos and a darker core; occasional dry
  brush (kasure) streaks at the end of fast strokes. Marks accumulate into
  asymmetric compositions (a branch, a wave, an ensō fragment) and slowly
  fade back into the paper as the paper "dries", keeping ma.
- **Music:** onsets place marks, strength sets size and load; energy sets
  wetness (how far ink travels); highs add fine splatter; centroid shifts
  ink tone between warm brown-black and blue-black; big moments place a large
  ensō arc or sweeping stroke; silence slows absorption and lets the page
  clear toward emptiness.
- **Ambient:** a mark every few seconds, composed by a slow walker that
  prefers thirds and avoids existing ink.
- **Palettes:** *Washi* (paper #ebe3d3, ink #1b1a1c, seal red accent #a8432f);
  *Indigo* (paper #e7e4dc, ink #1c2a44); *Night* (paper #1a1916 dark, ink
  #e9e1cf light: inverted, like chalk on slate); *Shu* (paper #eee5d4, ink
  #23201d, accent vermilion #b7472a); *Moss* (paper #e4e1d1, ink #2a3326).
- **Controls:** Ink density, Bleed, Brush size, Splatter.
- **Poster test:** three or four marks with soft halos on a large field of
  paper, one tiny red accent.

### 2 · Watercolor — *Ink & Paint*
- **Medium:** cold-press paper with visible tooth, transparent pigments.
- **Form:** washes drop in and spread with soft bloomed edges and darker
  edge lines where they dry; pigment granulates into the paper's hollows;
  colours mix subtractively where they overlap.
- **Music:** bass blooms new large washes; highs add small wet-on-wet drops
  inside existing wet areas; centroid picks warmer/cooler pigments from the
  palette; silence lets the paper dry.
- **Palettes:** *Garden* (rose madder, sap green, cerulean on cream);
  *Sea* (Prussian blue, indigo, ochre); *Dusk* (quinacridone violet, burnt
  sienna, Payne's grey); *Ochre* (raw sienna, yellow ochre, sepia).
- **Controls:** Water, Granulation, Wash size.

### 3 · Impression — *Ink & Paint*
- **Medium:** oil on canvas, visible brush strokes.
- **Form:** thousands of short, curved strokes following a slowly evolving
  flow field over a procedural landscape (water lilies, sky, reeds); coarse
  strokes underneath, fine on top; impasto highlights catch light.
- **Music:** energy drives stroke repaint rate and flow speed; centroid
  shifts colour temperature (dawn blue ↔ afternoon gold); onsets ripple
  the water.
- **Palettes:** *Giverny*, *Haystack*, *Thames fog*, *Poplars*.
- **Controls:** Stroke size, Flow, Impasto.

### 4 · Calligraphy — *Ink & Paint*
- **Medium:** a single brush on paper.
- **Form:** one continuous ribbon traces the melody: height follows pitch
  (centroid), width follows pressure (energy), speed follows tempo. The
  ribbon is a rendered stroke with bristle texture and dry-brush breaks
  where speed is high; old ink fades.
- **Palettes:** sumi on washi, gold on lacquer, vermilion on cream.
- **Controls:** Brush width, Dryness, Trail length.

### 5 · Bloom — *Nature*
- **Medium:** illustrated, like a fine gouache botanical plate.
- **Form:** a few large flowers (peony, cherry, lotus) composed off-centre;
  petals are SDF shapes with soft gradients and fine vein lines; flowers
  open with phrases (energySlow) and close in quiet; petals detach and drift
  on big moments.
- **Palettes:** *Sakura*, *Peony*, *Lotus pond*, *Night garden*.
- **Controls:** Flower, Petal count, Wind.

### 6 · Feathers — *Nature*
- **Form:** soft feathers fall and drift with flutter physics; shallow
  depth of field (near feathers large and blurred); gusts on beats.
- **Palettes:** *Dove*, *Owl*, *Heron*, *Ember*.
- **Controls:** Count, Wind, Depth of field.

### 7 · Murmuration — *Nature*
- **Form:** thousands of starlings over a dusk sky gradient with a low
  horizon; topological 7-neighbour flocking; density waves ripple through
  the flock; the flock tightens with energy and releases in quiet.
- **Palettes:** *Dusk*, *Winter*, *Ember sky*, *Fog*.
- **Controls:** Flock size, Cohesion, Horizon.

### 8 · Codex — *Line*
- **Medium:** iron-gall sepia on laid paper, red chalk underdrawing.
- **Form:** construction geometry (circles, radii, golden divisions) is laid
  in faint red chalk, then water volutes and flight curves are drawn in pen
  over it; abstract mirror-script annotation blocks appear beside them.
  Drawings are redrawn, not replaced: old ones fade like erased chalk.
- **Palettes:** *Sepia*, *Red chalk*, *Silverpoint*, *Blueprint ink*.
- **Controls:** Construction, Annotation, Line weight.

### 9 · Harmonograph — *Line*
- **Form:** damped pendulum curves (two-to-four oscillators) drawn as a
  fine continuous pen line that accumulates; frequency ratios come from the
  music's pitch content; decay resets with phrases.
- **Palettes:** *Ink on paper*, *Light in space*, *Brass*, *Graphite*.
- **Controls:** Ratio, Decay, Line weight.

### 10 · Horizon — *Retro-future*
- **Form:** an airbrushed gradient sky, a flat sun disc with horizontal cuts,
  a perspective grid that scrolls with tempo, distant mountains as flat
  layered silhouettes; all in faded print colours with heavy grain.
- **Palettes:** *Faded print*, *Desert*, *Teal hour*, *Mono*.
- **Controls:** Grid, Sun, Haze.
