# Fūrin — Design system (interface)

The interface is *shibui*: subtle, unobtrusive, finished. It is a thin layer of
paper and glass over a painting. Derived from RESEARCH.md §1–3.

## 1. Slop rules

### Banned
- Purple/blue/violet gradients, gradient text, gradient buttons, any gradient
  used for decoration. (Gradients exist only *inside artworks*.)
- Neon or glowing accents, coloured drop shadows, outer glows, "AI sparkle".
- Glassmorphism cards stacked everywhere. Max three frosted surface types
  (bar, sheet/panel, menu) and never two stacked on top of each other with
  the same blur.
- Emoji, clip-art or filled "app icon" icons. Icons are 1.25 px line glyphs
  drawn for this app on a 20 px grid.
- Centered hero + three cards; feature grids; testimonial-like copy.
- Bouncy springs, scale pops, wobble, shake, confetti.
- Filler copy ("Unleash", "Elevate", "Seamless", "Experience the magic").
  Copy states what a thing does, in under eight words where possible.
- Inter, Poppins, Montserrat, Playfair, Instrument Serif, Fraunces (all
  current AI defaults).
- Pure black `#000` or pure white `#fff` surfaces; grey-blue "slate" neutrals.
- Pill-shaped everything. Radius is small and consistent.
- Toasts that stack, badges, counters, "NEW" labels.
- Spinners for anything under ~400 ms; skeleton shimmer.

### Required
- Every surface earns its place; the default state shows the artwork and
  one bar.
- Hairlines (0.5–1 px, ≤ 16 % alpha) instead of shadows to separate.
- Type does the hierarchy: size and weight steps are few and obvious.
- Tabular numerals wherever numbers change.
- Every control has hover, active, focus-visible and disabled states; every
  screen has loading, empty, error and offline states.
- UI tint comes from the artwork palette (≤ 10 % mix into neutrals).
- Legible over the brightest and darkest artwork: frosted surface alpha and
  text colour are chosen to keep ≥ 4.5:1 for body text, verified.
- Motion explains spatial origin; nothing moves without a reason.

### Review checklist (run after each phase)
1. Squint test: is the artwork still the loudest thing on screen?
2. Could this screen belong to another product? If yes, what's generic?
3. Count frosted surfaces visible at once (≤ 2).
4. Any gradient, glow, emoji, banned font, pure black/white? Remove.
5. Every string under eight words, specific, no filler?
6. Every interactive element: keyboard reachable, visible focus, tooltip
   with a real description, shortcut shown where one exists.
7. Every animation 120–280 ms, ease-out, ≤ 8 px travel, reduced-motion safe?
8. States: loading, permission denied, no audio, unsupported, offline?
9. Contrast over a white artwork frame and a near-black frame.
10. Hover anything: does layout shift? (Must not.)

## 2. Tokens

### Colour
Neutrals are warm paper and sumi ink, never grey-blue.

| Token | Value | Use |
|---|---|---|
| `--ink-0` | `#0d0c0b` | deepest ink (not pure black) |
| `--ink-1` | `#161412` | surface base |
| `--paper-0` | `#f1ece3` | primary text on dark |
| `--paper-1` | `rgba(241,236,227,.72)` | secondary text |
| `--paper-2` | `rgba(241,236,227,.48)` | muted text, shortcuts |
| `--line` | `rgba(241,236,227,.12)` | hairlines |
| `--line-strong` | `rgba(241,236,227,.22)` | focused/hovered hairlines |
| `--surface` | `rgba(20,18,16,.56)` + `blur(22px) saturate(1.15)` | frosted surfaces |
| `--surface-solid` | `rgba(20,18,16,.92)` | when backdrop-filter is unsupported or reduced transparency |
| `--tint` | from artwork palette | 6–10 % mix into surface and accent |
| `--accent` | `color-mix(in oklab, var(--tint) 70%, var(--paper-0))` | active state, meter line, focus ring |
| `--danger` | `#c8735a` (terracotta, not red) | errors |

### Type
- **Display:** Spectral (Production Type, OFL), weights 300 / 300 italic.
  Artwork names, wordmark, panel titles. Wordmark: uppercase, tracking 0.32em.
- **UI:** Hanken Grotesk (OFL), weights 400 / 500. Everything else.
- Numerals: `font-variant-numeric: tabular-nums` on all values.
- Scale (px): 11 (shortcut/caption, +0.04em tracking, uppercase only for
  section labels) · 12.5 (UI body) · 14 (control labels in panels) · 18
  (artwork name in bar, Spectral) · 28 (panel titles, Spectral) · 44
  (loading/about, Spectral).
- Line height 1.35 UI, 1.15 display.

### Space and shape
- 4 px base: 4 · 8 · 12 · 16 · 24 · 32 · 48.
- Radius: 10 px surfaces, 7 px controls, 50 % only for the bell glyph.
- Hairline: `0.5px` on dpr ≥ 2, `1px` otherwise.
- Bar height 52 px; icon buttons 36 × 36 hit area (44 on touch), 20 px glyph.
- Panel width 320 px; gallery max 1120 px wide.

### Elevation
No shadows except one: surfaces get `0 0 0 0.5px var(--line) inset` and a
very faint `0 12px 40px -24px rgba(0,0,0,.5)` only to lift off bright
artworks. That's it.

## 3. Motion

| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.22, 0.8, 0.24, 1)` | entering, hover |
| `--ease-in-out` | `cubic-bezier(0.6, 0, 0.3, 1)` | crossfades of artwork |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` used with short durations only | leaving |
| `--t-fast` | 120 ms | hover, press |
| `--t-base` | 200 ms | menus, tooltips, sheets entering |
| `--t-exit` | 140 ms | everything leaving |
| `--t-panel` | 260 ms | side panel |
| artwork crossfade | 700 ms (hover preview 450 ms) | canvas |
| UI idle fade | 1.2 s after 3.5 s idle; returns in 160 ms | chrome |

Rules
- Enter: opacity 0→1 plus 4–8 px translate from the side it comes from.
  Exit: opacity only, faster.
- Press: no scale. Background tint deepens.
- Tooltips: 500 ms delay, 300 ms skip window across neighbours, hide on
  pointer-down, never cover the control.
- Menus open instantly on click (≤ 120 ms fade), keyboard navigable (arrows,
  Home/End, typeahead, Esc).
- No animation on keyboard-shortcut actions except the artwork crossfade.
- `prefers-reduced-motion: reduce` → all translates removed, durations
  halved, artwork crossfades kept but slower motion inside artworks scaled
  by 0.5, idle fade instant.
- `prefers-reduced-transparency: reduce` → `--surface-solid`.

## 4. Components

- **Bar:** bottom centre, 24 px from the edge, frosted. Left: bell glyph
  (sways with music) + play/pause. Middle: artwork name (Spectral 18) over a
  0.5 px live meter line. Right: icon buttons Input · Gallery · Tune ·
  Ambient · Fullscreen. Separators are 12 px of space, not lines.
- **Icon button:** 36 px square, glyph 20 px, `--paper-1`; hover → `--paper-0`
  and a 6 % paper wash; active toggle → `--accent` glyph + 1 px accent dot
  under it.
- **Slider:** 1 px track (`--line-strong`), filled part `--accent`, 10 px
  handle ring (1 px border, ink fill), 3 px tick at default. Label left,
  editable tabular value right. Drag anywhere on the row. Shift = ×0.1.
  Double-click = reset. Arrow keys step, Page keys ×10.
- **Swatch:** 22 px circle split into the palette's 3–5 colours as stripes,
  1 px ring when selected. Hover previews live.
- **Segmented choice:** text buttons separated by space, underline marks
  the active one.
- **Sheet / panel:** frosted, 10 px radius, 20 px padding, title in Spectral
  28, close button top right, Esc closes, focus trapped and restored.
- **Menu:** frosted solid-ish (alpha .78), 6 px padding, 30 px rows,
  shortcut right-aligned in `--paper-2`.
- **Tooltip:** ink surface .9 alpha, 12.5 px, 6 × 9 px padding, second line
  for shortcut in `--paper-2`, no arrow.
- **Notice:** one line, appears above the bar, no stacking; replaces the
  previous one.

## On and selected states (round 15b)

Everything that is on or selected uses `--on`: a tint of the current artwork's color. No stroke, no white fills. Resting buttons use `--wash`, hover uses `--wash-strong`. The one primary action (Start listening) is the same tint, stronger.
