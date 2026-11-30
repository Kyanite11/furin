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
  // dev: play the synthetic electronic test loop (public/test-loop.wav, untracked)
  w.loop = async () => {
    app.stage.ambient = false;
    const b = await (await fetch('test-loop.wav')).blob();
    return app.playFile(new File([b], 'test-loop.wav', { type: 'audio/wav' }));
  };
}

// installable and offline after the first visit (not in dev, not from a folder)
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
