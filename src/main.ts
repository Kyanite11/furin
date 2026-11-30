import './styles/fonts.css';
import './styles/base.css';
import { AudioEngine } from './audio/engine';
import { Stage } from './core/stage';
import { Settings } from './core/settings';
import { ARTWORKS, byId } from './art/registry';

const app = document.getElementById('app')!;
const audio = new AudioEngine();
const settings = new Settings(ARTWORKS);
const stage = new Stage(app, audio, (id) => settings.get(id));
stage.setArtwork(byId('sumi')!, true);
stage.start();

// Phase 2 dev hooks (replaced by the interface in phase 3)
const dev = { audio, stage, settings };
(window as any).furin = dev;
const startDemo = () => { audio.playDemo(); };
window.addEventListener('pointerdown', startDemo, { once: true });
window.addEventListener('keydown', (e) => {
  if (e.key === ' ') audio.togglePlay();
  if (e.key === 'a') stage.ambient = !stage.ambient;
});
