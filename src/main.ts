import './styles/fonts.css';
import './styles/base.css';
import './styles/ui.css';
import { App } from './app';
import { byId } from './art/registry';

const app = new App();
if (import.meta.env.DEV) {
  const w = window as any;
  w.furin = app;
  // dev: render an artwork for N frames in Ambient and save .snaps/<name>.png
  w.shoot = async (id: string, frames = 300, name?: string, pal?: string) => {
    app.stage.ambient = true;
    if (pal) { const s = app.settings.get(id); s.palette = pal; app.settings.set(id, s); }
    if (app.art.id !== id) app.setArtwork(byId(id)!, true);
    return app.stage.snap(name ?? id, frames);
  };
  w.art = (id: string) => app.setArtwork(byId(id)!, true);
  // dev: play a test track from public/ (test-loop.wav, test-funk.wav are untracked)
  w.loop = async (name = 'test-loop.wav') => {
    app.stage.ambient = false;
    const b = await (await fetch(name)).blob();
    return app.playFile(new File([b], name, { type: name.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav' }));
  };
  // dev: a contact sheet of n frames, one every `ms`, saved to .snaps/<name>.png.
  // Motion can only be judged over time: read the sheet left to right, top to bottom.
  w.strip = (name: string, n = 12, ms = 250, cols = 4) => new Promise<void>((done) => {
    const src = app.stage.canvas;
    const tw = 480, th = Math.round(tw * src.height / src.width);
    const sheet = document.createElement('canvas');
    sheet.width = tw * cols; sheet.height = th * Math.ceil(n / cols);
    const g = sheet.getContext('2d')!;
    let i = 0, next = performance.now();
    // never hang: if frames stop coming (e.g. a shader failed), give up after 20 s
    setTimeout(() => { if (i < n) { app.stage.devCapture = null; done(); } }, 20000);
    app.stage.devCapture = (c) => {
      const now = performance.now();
      if (now < next) return;
      next = now + ms;
      g.drawImage(c, (i % cols) * tw, Math.floor(i / cols) * th, tw, th);
      if (++i >= n) {
        app.stage.devCapture = null;
        fetch(`/__snap?name=${encodeURIComponent(name)}`, { method: 'POST', body: sheet.toDataURL('image/png') }).then(() => done());
      }
    };
  });
}

// installable and offline after the first visit (not in dev, not from a folder)
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
