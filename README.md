# Fūrin

Living artworks for music, running in the browser. A *fūrin* is a Japanese wind chime that makes the invisible wind audible; this does the reverse.

**[Try it live at stefantilke.com/lab/furin](https://stefantilke.com/lab/furin/)**

![Fūrin gallery view with the live Nocturne fluid artwork and audio controls](docs/preview.jpg)

## What's inside

- **43 real-time WebGL2 artworks** across 8 collections, with 229 named variants, 191 curated palettes, and live controls for shaping motion, color, and feel.
- **Zero runtime dependencies:** raw WebGL2 shaders, Web Audio API analysis, and TypeScript bundled with Vite.
- **Private and offline-ready:** no backend, no accounts, and no tracking. Audio stays on your device, and the app installs as a PWA that works offline after the first visit.
- **Desktop and phone UX:** full gallery with live previews, ambient fullscreen mode, live drift/auto-tour, and touch-friendly controls on mobile.

## Listening

Chrome or Edge on desktop can listen directly to a browser tab (Spotify, YouTube, SoundCloud) or system audio (Windows, ChromeOS, macOS 14.2+). Any browser can use the microphone or play a dropped audio file.

Built-in demo tracks:

- Bach, *Goldberg Variations*, Variation 1, played by Kimiko Ishizaka (CC0)
- Haydn, String Quartet Op. 64 No. 5 "The Lark", I, played by the Musopen String Quartet (public domain)
- "Autumn" by HoliznaCC0 (CC0)
- "Chillwave Nightdrive" by Bogart VGM, facebook.com/BogartVGM (CC BY 3.0: keep this credit)

## As a wallpaper

- **Lively Wallpaper:** add the `dist/` folder (includes `LivelyInfo.json` with `--audio`), or point it at the live site URL with `?wallpaper`. Lively passes system audio automatically.
- **Wallpaper Engine:** create a web wallpaper from `dist/index.html` (`project.json` is included). Wallpaper Engine's audio listener hooks in automatically.
- Jump straight to a specific artwork with `?wallpaper&art=fluid` (or any artwork ID).

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static bundle in dist/
```

## Docs

[BRIEF.md](BRIEF.md) · [RESEARCH.md](RESEARCH.md) · [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) · [ART-DIRECTION.md](ART-DIRECTION.md) · [NIGHT-LOG.md](NIGHT-LOG.md) · [CASE-STUDY.md](CASE-STUDY.md)

## License

MIT License. See [LICENSE](LICENSE).

Designed and directed by [Stefan Tilke](https://stefantilke.com), built with Claude Code and Gemini.
