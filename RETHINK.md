# Fūrin: the rethink

Written after round 2. The honest version of what went wrong, what good music
visuals actually do, and how each piece should be rebuilt. Nothing here is
built yet. The point is to agree on it first.

## 1. What went wrong

**I judged motion from still images.** Whether something reacts well to music
is a property of time. You can only judge it by watching it while hearing the
music. Every review so far was a screenshot. That is why I could believe a
piece was "reactive" while you, watching it play, saw noise or saw nothing.

**I mapped music onto knobs.** Loudness changed the width, the speed or the
brightness. That kind of mapping produces exactly two failures, and we got
both:
- *Global effects* (the whole frame pulses). They are easy to see, cheap to
  make and tiring to watch. Gone as of commit b3831ab, and never coming back.
- *Arbitrary wobble* (Calligraphy swelling into a tapeworm, Watercolor beads).
  The line changes for no reason the eye can read, so it just looks wrong.

**The marks had no subject.** A watercolour stroke that is not part of
anything reads as a worm. A calligraphy line that follows no writing grammar
reads as a scribble. Real painting is legible because each mark belongs to
something: a hill, a reed, a character.

**I tuned for Satie and a test loop.** Neither tells you how it feels with a
pop song, a club track or a band.

## 2. What good music visuals do

- **The music is a force inside the world, not an effect on top of it.**
  Robert Hodgin's *Magnetosphere* (which became the iTunes visualizer) splits
  the sound with an FFT, gives each particle a frequency to listen to, and
  lets that frequency change the particle's charge and the forces on it. The
  physics then does the moving. Nothing flashes, yet everything answers the
  music. ([project notes](https://roberthodgin.com/project/magnetosphere))
- **One audible event, one visible event.** A note you hear should leave a
  mark you can see, and that mark should stay. Persistence is what makes a
  visual hypnotic: you watch the music accumulate into a picture.
- **Use the mappings people already feel.** Studies keep finding the same
  robust pairings: pitch ↔ height and loudness ↔ size. Tempo mappings are
  weak and hard to read. Colour ↔ pitch is inconsistent across studies.
  ([speech pitch/loudness study](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4828474/),
  [sketch-synthesis thesis](https://theses.liacs.nl/pdf/2025-2026-BoschMvandenMarlinde.pdf),
  [musicolors](https://arxiv.org/pdf/2503.14220))
- **Translate the structure, not every note.** Visual-music scholarship on
  Oskar Fischinger frames the best work as carrying the composition's syntax
  into images (theme, repetition, counterpoint) rather than syncing each beat.
  ([Animation Studies](https://blog.animationstudies.org/optical-expression-oskar-fischinger-william-moritz-and-visual-music/))
- **Painterly marks are long, curved and follow form.** Hertzmann's painterly
  rendering lays strokes as splines along the contours of the subject, coarse
  brushes first, then finer ones only where detail is needed.
  ([paper](https://mrl.cs.nyu.edu/publications/painterly98/))
- **Watercolour comes from many faint layers of deformed shapes.** Tyler
  Hobbs's method recursively deforms a polygon and stacks 30–100 layers at
  ~4 % opacity, varying edges by how soft they should be, with texture masks
  and interleaved colours. That is what makes it read as pigment, not as a
  blob. ([essay](https://www.tylerxhobbs.com/words/a-guide-to-simulating-watercolor-paint-with-generative-art))

## 3. The new rules

1. **Nothing global, ever.** No frame pulse, no flashes, no exposure pumping,
   no zoom. The finish pass is static.
2. **The music acts through the picture's own physics.** It adds forces,
   places marks, opens petals, turns birds. It never sets a size or a
   brightness directly.
3. **Every piece has one sentence that explains it,** readable in five
   seconds. For example: "each note you hear paints one stroke, low notes low
   in the frame, high notes high."
4. **Pitch is height, loudness is size and density,** wherever the picture
   allows it.
5. **Separate voices.** Bass, mids and highs drive different things, so dense
   music becomes counterpoint instead of noise.
6. **Marks persist and accumulate,** then fade slowly. Motion is continuous;
   nothing snaps.
7. **Every mark belongs to a subject** (a hill, a reed, water, a character, a
   flock).
8. **Judge in motion, with music, across genres.** Not from stills.

## 4. How I'll review from now on

- **Recorded clips, not screenshots.** A dev-only recorder renders the artwork
  in step with a real track and saves a WebM with the audio (canvas
  `captureStream` + `MediaRecorder`, no new dependency). You can watch the
  same clip I review, and I can step through it as frame strips.
- **A test set of five kinds of music:** solo piano (the Satie demo), a pop
  song with vocals, a four-on-the-floor electronic track, a rock band, and an
  ambient pad. You choose the actual tracks (files you own); I'll only use
  what you give me.
- **A dev-only meter overlay** showing beat, bright hits and the spectrum
  next to the picture, so I can check that the events I mapped really fire.

## 5. Each piece, redesigned

| Piece | The one sentence | How |
|---|---|---|
| **Impression** | Each note paints one stroke you see being dragged; low notes paint the deep water, high notes paint light on the surface. | Long curved strokes that follow the pond's contours (Hertzmann), animated along their path. Three brushes, one per register. A visible underpainting, coarse to fine. No random repaint. |
| **Watercolor** | A landscape painted in the order a painter would: sky wash, distant hills, then reeds and details, each layer laid down on the music's phrases and notes. | Hobbs-style layered deformed shapes for washes, wet-in-wet bleeding where a new colour lands in a wet area. The subject makes every mark legible. |
| **Calligraphy** | Each phrase writes one character-like glyph down a column; notes are strokes, and loud notes press harder. | A stroke grammar (the eight basic strokes of 永: dot, horizontal, vertical, hook, rise, sweeps) assembled into plausible glyphs, written top to bottom, right to left. No free-roaming line. |
| **Sumi** | Already closest: a composer that paints motifs stroke by stroke. Keep it, slow it down and tie each stroke to a note. | Remove the beat swelling; keep pressure smooth. |
| **Bloom** | You liked this one. Buds open with the music and petals fall on hits. | Keep; polish the petal shapes and the drift. |
| **Murmuration** | The flock turns on the beat, and loud passages pull it tight. | Keep the steering waves. Diagnose and fix the flashes and artefacts you saw (not yet diagnosed; the global pulse was part of it, and is gone). Possibly move the flock to the GPU for more birds. |
| **Horizon** | The far range is the spectrum, drawn as a landscape, with the grid's speed set by loudness. | Keep, without flashes. Smoother skyline, slower response. |
| **Harmonograph** | Beats push the pendulums; silence lets the figure spiral in. | Keep; check it on real music. |
| **Codex, Feathers** | Weakest. | Candidates to cut for launch (see the decision below). |

## 6. Reaching all kinds of music

The ink-and-nature register suits piano, classical, ambient and acoustic
music. It will never feel right with a club track, and forcing it to is what
produced the pulsing. So, two registers:

- **Quiet** (the current pieces, rebuilt as above).
- **Kinetic**, a second collection designed for beat-driven music. It is
  still tasteful and still has no flashing; it reacts through motion,
  geometry and density. Candidates: a tunnel of rings that the beat sends
  toward you, an aurora whose folds are the spectrum, a ferrofluid that spikes
  with each band, and a GPU particle field in a curl-noise flow.

Fundamentals first: the Kinetic collection waits until the Quiet pieces meet
the bar.

## 7. Interface

Keep the layout and the bottom bar. Make it more neutral and modern:
- neutral greys instead of the warm paper tint
- real glass, with stronger blur and a fine lit edge (started in round 2)
- one typeface (Hanken Grotesk) with tabular figures, dropping the serif
  except perhaps for the wordmark
- a thin live spectrum line in the bar, so you can always see that the app
  hears the music

## 8. Order of work

1. Build the clip recorder and the meter overlay.
2. Rebuild **one** piece to the bar (Impression is the one we've both been
   unhappy with), and you review the clip before anything else moves.
3. Rebuild Watercolor and Calligraphy the same way.
4. Polish the keepers (Sumi, Bloom, Murmuration, Horizon, Harmonograph).
5. Interface pass.
6. Kinetic collection.
