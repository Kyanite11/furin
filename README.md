# Fūrin

Living artworks for music. A fūrin is a Japanese wind chime: it makes the
invisible wind audible. This does the reverse.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

No backend, no accounts. Works offline after the first visit (PWA).

## Listening

Chrome or Edge on a computer can listen to a browser tab, or to the whole
computer (Windows, ChromeOS, macOS 14.2+). Every browser can use the
microphone or play a file. The demo tracks are:

- Bach, *Goldberg Variations*, Variation 1, played by Kimiko Ishizaka (CC0)
- Haydn, String Quartet Op. 64 No. 5 "The Lark", I, played by the Musopen String Quartet (public domain)
- "Autumn" by HoliznaCC0 (CC0)
- "Chillwave Nightdrive" by Bogart VGM, facebook.com/BogartVGM (CC BY 3.0: keep this credit)

## As a wallpaper

- **Lively Wallpaper:** add the `dist/` folder (it contains `LivelyInfo.json`
  with `--audio`), or add the site URL with `?wallpaper`. Lively sends system
  audio without a prompt.
- **Wallpaper Engine:** create a web wallpaper from `dist/index.html`
  (`project.json` is included). Wallpaper Engine's audio listener is used
  automatically.
- Pick the artwork with `?wallpaper&art=fluid` (any artwork id).

## Docs

[BRIEF.md](BRIEF.md) · [RESEARCH.md](RESEARCH.md) · [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) ·
[ART-DIRECTION.md](ART-DIRECTION.md) · [NIGHT-LOG.md](NIGHT-LOG.md) · [CASE-STUDY.md](CASE-STUDY.md)
