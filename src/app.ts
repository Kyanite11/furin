// The interface: bar, gallery, Tune, input sheet, menus, notices, shortcuts,
// idle fade and every state. Quiet by default; the artwork is the product.

import { AudioEngine, DEMO, DEMOS, type InputKind } from './audio/engine';
import { Stage, type ArtSettings } from './core/stage';
import { Settings, prefs } from './core/settings';
import { ARTWORKS, COLLECTIONS, byId } from './art/registry';
import { hex } from './art/types';
import type { ArtworkDef, Frame, Palette } from './art/types';
import { h, setOpen, svg, trapFocus } from './ui/dom';
import { icons, bellGlyph } from './ui/icons';
import { installTooltips } from './ui/tooltip';
import { slider } from './ui/slider';
import { PreviewRenderer } from './ui/previews';
import { encodeShare, decodeShare } from './core/share';
import { Rng, clamp } from './lib/rng';

type Drawer = 'gallery' | 'tune';
type Sheet = 'input' | 'help' | 'screens' | 'about';
type Surface = Drawer | Sheet;
type ThemeMode = 'dark' | 'light';

interface Preset { name: string; s: ArtSettings }
/** Motion sliders that Evolve may wander: [id, shared key, low, high]. */
const MOTION_EVOLVE: [string, 'lively' | 'speed', number, number][] = [['motion.lively', 'lively', 0.25, 0.9], ['motion.speed', 'speed', 0.6, 1.45]];

export class App {
  audio = new AudioEngine();
  settings = new Settings(ARTWORKS);
  stage: Stage;
  art: ArtworkDef;
  private root = document.getElementById('app')!;
  private ui = h('div', { class: 'ui' });
  private bar!: HTMLElement;
  private els: Record<string, HTMLElement> = {};
  private meter!: CanvasRenderingContext2D;
  private drawers = new Set<Drawer>();
  private sheet: Sheet | null = null;
  private surfaces: Partial<Record<Surface, HTMLElement>> = {};
  private release: (() => void) | null = null;
  private previews: PreviewRenderer | null = null;
  private themeMode: ThemeMode = prefs.get<ThemeMode>('theme', 'dark');
  private idleTimer = 0;
  private started = false;
  private sway = { a: 0, v: 0 };
  private silentFor = 0;
  private noticeEl: HTMLElement | null = null;
  private noticeTimer = 0;
  private favorites: string[] = prefs.get('favorites', []);
  private presets: Record<string, Preset[]> = prefs.get('presets', {});
  private hint: HTMLElement | null = null;
  private tips = installTooltips();
  private veil: HTMLElement;
  private meterHist = new Float32Array(38);
  wallpaper = false;
  private detailTimer = 0;

  constructor() {
    this.veil = this.makeVeil();
    document.body.appendChild(this.veil);
    // a share link wins over the remembered artwork
    const shared = decodeShare(location.hash);
    if (shared && byId(shared.art)) {
      const cur = this.settings.get(shared.art);
      this.settings.set(shared.art, { ...cur, ...shared.settings, shared: { ...cur.shared, ...shared.settings.shared }, params: { ...cur.params, ...shared.settings.params } });
      history.replaceState(null, '', location.pathname);
    }
    this.art = byId(shared?.art ?? prefs.get('artwork', 'fluid')) ?? ARTWORKS[0];
    this.stage = new Stage(this.root, this.audio, (id) => this.settings.get(id));
    if (!this.stage.gl) { this.unsupported(); return; }
    this.stage.onFail = (m) => { if (m === 'webgl') this.unsupported(); else this.notice('This artwork couldn’t start on this device.', true); };
    this.stage.onReady = () => this.onReady();
    this.stage.onFrame = (f) => this.onFrame(f);
    this.stage.ambient = prefs.get('ambient', false);
    // Wallpaper hosts (Wallpaper Engine, Lively) or ?wallpaper: no interface, no demo;
    // listen to the host's system audio when it arrives, drift in Ambient until then.
    const w = window as any;
    this.wallpaper = new URLSearchParams(location.search).has('wallpaper') || typeof w.wallpaperRegisterAudioListener === 'function' || /Lively/i.test(navigator.userAgent);
    if (this.wallpaper) {
      document.body.classList.add('wallpaper');
      this.stage.ambient = false;
      this.started = true;
      const art = new URLSearchParams(location.search).get('art');
      if (art && byId(art)) this.art = byId(art)!;
    }
    this.stage.setArtwork(this.art, true);
    this.audio.extractor.opts.sensitivity = this.settings.get(this.art.id).shared.sensitivity;
    this.stage.start();
    this.build();
    this.applyTheme();
    this.audio.on(() => this.syncAudio());
    this.bindGlobal();
    this.root.classList.toggle('art-draggable', !!this.art.draggable);
  }

  // ------------------------------------------------------------------ states
  private makeVeil() {
    return h('div', { class: 'veil', role: 'status', 'aria-live': 'polite' },
      h('div', { class: 'veil-inner', html: `${bellGlyph(34)}<div class="wordmark">Fūrin</div>` }));
  }
  private unsupported() {
    const inner = this.veil.querySelector('.veil-inner')!;
    inner.append(h('p', {}, 'Fūrin paints with WebGL 2, which this browser doesn’t offer. A recent Chrome, Edge, Safari or Firefox will work.'));
  }
  private onReady() {
    this.veil.setAttribute('data-gone', '');
    setTimeout(() => this.veil.remove(), 1000);
    const first = !this.wallpaper && (!prefs.get('welcomed', false) || new URLSearchParams(location.search).has('welcome'));
    if (first) this.showWelcome(); else this.showStartHint();
    // returning visitors who last used the demo get it straight away if the browser allows
    if (this.wallpaper) return;
    if (prefs.get<InputKind>('input', 'demo') === 'demo' && !this.stage.ambient) {
      this.audio.fadeIn(4);
      this.audio.playDemo().then((ok) => { if (ok) this.started = true; this.syncStartHint(); });
    }
    this.armIdle();
  }
  /** The first visit: a short welcome over the living picture. Any click, Enter or Esc begins. */
  private showWelcome() {
    const icon = (n: keyof typeof icons) => { const s = h('span', { class: 'w-icon', 'aria-hidden': 'true' }); s.append(svg(icons[n])); return s; };
    const item = (n: keyof typeof icons, t: string, d: string) => h('li', {}, icon(n), h('div', {}, h('strong', {}, t), h('span', {}, d)));
    const begin = h('button', { class: 'w-begin', type: 'button' }, 'Start listening');
    const card = h('section', { class: 'welcome glass', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'welcome-title' },
      h('div', { class: 'w-bell', html: bellGlyph(30), 'aria-hidden': 'true' }),
      h('h1', { id: 'welcome-title' }, 'Welcome to Fūrin'),
      h('p', { class: 'w-lead' }, `Play any music and watch it become a living artwork. There are ${ARTWORKS.length} to explore.`),
      h('ul', {},
        item('gallery', 'Gallery, on the left', 'Find an artwork you like.'),
        item('tune', 'Tune, on the right', 'Change its form, colors and motion.'),
        item('note', 'Your own music', 'Click the track name in the bar below.')),
      begin,
      h('p', { class: 'w-foot' }, 'Press ? for the full guide.'));
    const wrap = h('div', { class: 'welcome-wrap', hidden: true }, card);
    const release = trapFocus(card);
    const done = () => {
      document.removeEventListener('keydown', key, true);
      prefs.set('welcomed', true);
      release();
      setOpen(wrap, false);
      setTimeout(() => wrap.remove(), 320);
      if (!this.started && !this.stage.ambient) this.startListening();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || e.metaKey || e.ctrlKey || e.altKey) return;
      e.stopPropagation();
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(); }
    };
    document.addEventListener('keydown', key, true);
    wrap.addEventListener('click', done);
    this.root.appendChild(wrap);
    setOpen(wrap, true);
    card.tabIndex = -1;
    card.focus({ preventScroll: true });
  }
  private showStartHint() {
    if (this.started || this.stage.ambient) return;
    const last = prefs.get<InputKind>('input', 'demo');
    const text = last === 'demo' ? `Click anywhere to listen · ${DEMO.composer}, ${DEMO.title}` : 'Click anywhere to listen';
    this.hint = h('div', { class: 'hint chrome pop' }, text);
    this.ui.appendChild(this.hint);
    setOpen(this.hint, true);
  }
  private syncStartHint() {
    if (this.hint && (this.started || this.stage.ambient)) {
      const el = this.hint; this.hint = null;
      setOpen(el, false);
      setTimeout(() => el.remove(), 300);
    }
  }
  /** First click on the canvas starts the last-used input (the demo by default). */
  private startListening() {
    if (this.started) return;
    this.started = true;
    this.syncStartHint();
    const last = prefs.get<InputKind>('input', 'demo');
    if (last === 'mic') this.useInput('mic');
    else if (last === 'tab' || last === 'system') this.toggle('input');
    else { this.audio.fadeIn(4); this.useInput('demo'); }
  }

  // ------------------------------------------------------------------ build
  private build() {
    const ib = (name: keyof typeof icons, label: string, tip: string, key: string | undefined, on: () => void, extra = '') => {
      const b = h('button', { class: `ib ${extra}`, type: 'button', 'aria-label': label, 'data-tip': tip, 'data-key': key, onclick: on });
      b.appendChild(svg(icons[name]));
      return b;
    };
    const bell = h('button', { class: 'ib bell-btn', type: 'button', 'aria-label': 'About Fūrin', 'data-tip': 'About Fūrin', html: bellGlyph(22), onclick: () => this.toggle('about') });
    const play = ib('play', 'Play', 'Play or pause', 'Space', () => this.togglePlay());
    const name = h('div', { class: 'art-name' }, this.art.name);
    const meterCanvas = h('canvas', { class: 'meter', width: 88, height: 24, 'aria-hidden': 'true' });
    const src = h('span', { class: 'src-name' }, '');
    const now = h('button', { class: 'now', type: 'button', 'aria-label': 'Choose music', 'data-tip': 'Choose what to listen to', 'data-key': 'I', onclick: () => this.toggle('input') },
      h('div', { class: 'now-top' }, name, meterCanvas), h('div', { class: 'src-line' }, src, h('span', { class: 'src-cue', 'aria-hidden': 'true' })));
    const gallery = ib('gallery', 'Gallery', 'Browse artworks', 'G', () => this.toggle('gallery'));
    const tune = ib('tune', 'Tune', 'Tune this artwork', 'T', () => this.toggle('tune'));
    const ambient = ib('ambient', 'Ambient', 'Ambient: drift without music', 'A', () => this.setAmbient(!this.stage.ambient));
    const theme = ib(this.themeMode === 'dark' ? 'sun' : 'moon', 'Theme', 'Switch light or dark interface', 'D', () => this.toggleTheme());
    const fs = ib('fullscreen', 'Fullscreen', 'Fullscreen', 'F', () => this.toggleFullscreen(), 'opt');
    const help = ib('help', 'How to use Fūrin', 'How to use Fūrin', '?', () => this.toggle('help'), 'opt');
    if (!document.fullscreenEnabled) fs.hidden = true;
    this.bar = h('nav', { class: 'bar glass chrome', 'aria-label': 'Fūrin controls' }, bell, play, now, h('div', { class: 'sep' }), gallery, tune, ambient, theme, help, fs);
    this.ui.appendChild(this.bar);
    this.root.appendChild(this.ui);
    this.meter = meterCanvas.getContext('2d')!;
    Object.assign(this.els, { bell, play, name, src, gallery, tune, ambient, theme, fs, now });
    this.syncAudio();
    this.syncToggles();
  }

  private syncToggles() {
    const set = (el: HTMLElement, on: boolean) => el.setAttribute('aria-pressed', String(on));
    set(this.els.gallery, this.drawers.has('gallery'));
    set(this.els.tune, this.drawers.has('tune'));
    set(this.els.ambient, this.stage.ambient);
    const isDark = this.themeMode === 'dark';
    this.els.theme.replaceChildren(svg(isDark ? icons.sun : icons.moon));
    this.els.theme.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    this.els.theme.dataset.tip = isDark ? 'Switch to light mode' : 'Switch to dark mode';
    const fsOn = !!document.fullscreenElement;
    this.els.fs.replaceChildren(svg(fsOn ? icons.exitFullscreen : icons.fullscreen));
    this.els.fs.setAttribute('aria-label', fsOn ? 'Exit fullscreen' : 'Fullscreen');
    this.els.fs.dataset.tip = fsOn ? 'Exit fullscreen' : 'Fullscreen';
  }

  private syncAudio() {
    const a = this.audio;
    const playing = a.state === 'playing';
    const mediaKind = a.kind === 'demo' || a.kind === 'file' || !a.kind;
    const p = this.els.play;
    if (!p) return;
    p.replaceChildren(svg(playing && mediaKind ? icons.pause : icons.play));
    p.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    p.hidden = !mediaKind;
    const labels: Record<string, string> = { tab: 'Browser tab', system: 'Computer audio', mic: 'Microphone', wallpaper: 'Computer audio' };
    let line = this.stage.ambient ? 'Ambient' : a.kind ? (labels[a.kind] ?? a.trackTitle) : 'Nothing playing';
    if (a.kind === 'demo') line = `${a.demo.composer} · ${a.demo.title}`;
    if (a.kind === 'file') line = a.trackTitle;
    if (a.state === 'starting') line = 'Connecting…';
    this.els.src.textContent = line;
    if (a.state === 'error' && a.error) this.notice(a.error, true);
    this.refreshInputSheet();
  }

  // ------------------------------------------------------------------ frame
  private tuneSliders: Record<string, { set: (v: number) => void }> = {};
  private evo: { target: Record<string, number>; next: Record<string, number>; held: Record<string, number>; pal: number; saved: number; clock: number;
    dCur?: number[][]; dTo?: number[][]; dNext: number; dT: number } =
    { target: {}, next: {}, held: {}, pal: 0, saved: 0, clock: 0, dNext: 0, dT: 0 };
  /** The user just moved a control by hand: leave it where they put it for a while. */
  private evoHold(id: string) { this.evo.held[id] = this.evo.clock + 20; this.evo.target[id] = NaN; }
  /**
   * Whether a control evolves. Every continuous slider does by default (camera ones too); controls that
   * switch between whole options (a scene, a composition, a count of objects) only when opted in,
   * because they change the picture's structure. Those changes dissolve instead of jumping.
   */
  /** Updaters for everything the Live card touches, so a toggle never rebuilds (or shifts) the panel. */
  private liveSync: (() => void)[] = [];
  private syncLive() { for (const s of this.liveSync) s(); }
  private evolving(ev: NonNullable<ArtSettings['evolve']>, id: string, optIn: boolean) {
    return optIn ? !!ev.incl?.includes(id) : !ev.off.includes(id);
  }
  /** A control that picks between options (integer steps): structural, so opt-in for Evolve. */
  private isStructural(c: { step?: number }) { return c.step === 1; }
  /** The evolve toggle for one Tune row. */
  private wanderToggle(row: HTMLElement, id: string, label: string, camera: boolean, st: ArtSettings) {
    // always present, so turning Evolve on or off never shifts the panel; dim while Evolve is off
    const w = h('button', { class: 'wander', type: 'button', 'aria-label': `Let ${label} evolve` });
    w.append(svg(icons.shuffle));
    const sync = () => {
      const ev = st.evolve ?? { on: false, off: [], palettes: false };
      const included = this.evolving(ev, id, camera);
      w.classList.toggle('idle', !ev.on);
      w.setAttribute('aria-pressed', String(included));
      w.setAttribute('data-tip', !ev.on ? (included ? 'Will evolve when Evolve sliders is on' : 'Held still when Evolve sliders is on. Click to include it')
        : included ? 'Evolving. Click to hold it still' : 'Held still. Click to let it evolve');
      row.classList.toggle('wandering', included && ev.on);
    };
    this.liveSync.push(sync);
    w.addEventListener('click', () => {
      const ev = st.evolve ?? { on: false, off: [], palettes: false };
      if (camera) {
        const s = new Set(ev.incl ?? []);
        if (s.has(id)) s.delete(id); else s.add(id);
        st.evolve = { ...ev, incl: [...s] };
      } else {
        const off = new Set(ev.off);
        if (off.has(id)) off.delete(id); else off.add(id);
        st.evolve = { ...ev, off: [...off] };
      }
      this.settings.set(this.art.id, st);
      sync();
    });
    const head = row.querySelector('.sl-head')!;
    head.insertBefore(w, head.lastChild === head.firstChild ? null : head.lastChild);
    sync();
  }
  /** Evolve: chosen controls drift toward new random values; palettes may cycle. */
  private evolve(f: Frame) {
    const a = this.art;
    const st = this.settings.get(a.id);
    const ev = st.evolve;
    const E = this.evo;
    E.clock += f.realDt;
    if (!ev || (!ev.on && !ev.palettes && !ev.drift)) return;
    // only while something is playing (or in Ambient)
    if (!this.stage.ambient && this.stage.conductor.playing < 0.5) return;
    const rnd = Math.random;
    if (ev.on) {
      // Motion: Reactivity and Speed wander gently too (within a tasteful range)
      for (const [id, key, lo, hi] of MOTION_EVOLVE) {
        if (!this.evolving(ev, id, false) || (E.held[id] ?? 0) > E.clock) continue;
        if (!(E.next[id] > E.clock) || !Number.isFinite(E.target[id])) {
          E.target[id] = lo + (hi - lo) * rnd();
          E.next[id] = E.clock + 12 + 16 * rnd();
        }
        const cur = st.shared[key];
        const v = cur + (E.target[id] - cur) * (1 - Math.exp(-f.realDt * 0.1));
        st.shared[key] = v;
        this.tuneSliders[id]?.set(v);
      }
      for (const c of a.controls) {
        // hidden controls are the piece's structure, owned by its variants: evolving them swapped whole forms
        if (c.hidden || (c.when && !c.when(st.params)) || !this.evolving(ev, c.id, this.isStructural(c))) continue;
        if ((E.held[c.id] ?? 0) > E.clock) continue;
        const span = c.max - c.min;
        const discrete = c.step === 1 && !!c.format && span <= 4;
        const cur = st.params[c.id] ?? c.default;
        if (!(E.next[c.id] > E.clock) || !Number.isFinite(E.target[c.id])) {
          // a new destination every 8-20 s (named options change less often)
          E.target[c.id] = discrete ? c.min + Math.floor(rnd() * (span + 1)) : c.step === 1 ? Math.round(c.min + span * rnd()) : c.min + span * (0.08 + 0.84 * rnd());
          E.next[c.id] = E.clock + (discrete || c.step === 1 ? 40 + 40 * rnd() : 8 + 12 * rnd());
        }
        let v: number;
        if (discrete || c.step === 1) {
          v = c.step === 1 ? Math.round(E.target[c.id]) : E.target[c.id];
          // a new option dissolves in, never jumps
          if (Math.round(cur) !== Math.round(v)) this.stage.holdAndFade();
        }
        else {
          // glide: a slow ease toward the target, a little quicker when the music is lively
          const k = 1 - Math.exp(-f.realDt * (0.12 + 0.25 * f.audio.energySlow));
          v = cur + (E.target[c.id] - cur) * k;
        }
        st.params[c.id] = v;
        this.tuneSliders[c.id]?.set(v);
      }
    }
    if (ev.drift) {
      // drift: glide toward an invented scheme, then invent another
      const base = this.currentPalette().colors;
      if (!E.dCur || E.dCur.length !== base.length) { E.dCur = base.map(hex); E.dT = 0; }
      if (!E.dTo || E.dTo.length !== base.length || E.clock > E.dNext) {
        E.dTo = this.inventPalette(base).map(hex);
        E.dNext = E.clock + 15 + 15 * Math.random();
      }
      const k = 1 - Math.exp(-f.realDt / 6);
      for (let i = 0; i < base.length; i++) for (let j = 0; j < 3; j++) E.dCur[i][j] += (E.dTo[i][j] - E.dCur[i][j]) * k;
      this.stage.previewPalette(E.dCur.map(toHexRgb));
    }
    if (ev.palettes && a.palettes.length > 1) {
      E.pal += f.realDt;
      // every 30-60 s, a little sooner on a big moment
      if (E.pal > 60 || (E.pal > 30 && f.audio.bigMoment)) {
        E.pal = 0;
        const i = a.palettes.findIndex((p) => p.id === st.palette);
        st.palette = a.palettes[(i + 1) % a.palettes.length].id;
        this.applyTheme();
        if (this.drawers.has('tune')) this.renderTune();
      }
    }
    if (E.clock - E.saved > 3) { E.saved = E.clock; this.settings.set(a.id, st); }
  }

  /** The artwork's Zoom control, if it has one (camera group). */
  zoomControl() {
    return this.art.controls.find((c) => c.group === 'camera' && (c.id === 'zoom' || c.label === 'Zoom'));
  }

  private tourAt = 0;
  /** Tour: every 2-4 minutes, preferably on a big moment, move to another artwork with a random variant. */
  private tour(f: Frame) {
    if (!prefs.get('tour', false) || (!this.stage.ambient && this.stage.conductor.playing < 0.5)) return;
    this.tourAt += f.realDt;
    if (this.tourAt < 120 || (this.tourAt < 240 && !f.audio.bigMoment)) return;
    this.tourAt = 0;
    const others = ARTWORKS.filter((x) => x.id !== this.art.id);
    const next = others[Math.floor(Math.random() * others.length)];
    if (next.variants?.length) {
      const v = next.variants[Math.floor(Math.random() * next.variants.length)];
      const st = this.settings.get(next.id);
      const d = this.settings.defaults(next.id);
      st.params = { ...d.params, ...(v.params ?? {}) };
      if (v.palette) st.palette = v.palette;
      this.settings.set(next.id, st);
    }
    this.setArtwork(next);
  }
  private onFrame(f: Frame) {
    this.evolve(f);
    this.tour(f);
    // bell strip: a damped pendulum pushed by the music
    const s = this.sway;
    const push = (f.audio.onset ? f.audio.onsetStrength * 2.2 : 0) + (f.audio.energyFast - 0.3) * 0.15;
    s.v += (-s.a * 18 - s.v * 2.6) * f.realDt + push * (Math.random() < 0.5 ? -1 : 1) * 0.5;
    s.a += s.v * f.realDt;
    const strip = this.els.bell?.querySelector('.strip') as SVGGElement | null;
    if (strip) strip.style.transform = `rotate(${clamp(s.a * 22, -18, 18).toFixed(2)}deg)`;
    this.drawMeter(f);
    // "nothing playing" while a capture is open
    const cap = this.audio.kind === 'tab' || this.audio.kind === 'system' || this.audio.kind === 'mic';
    this.silentFor = cap && !this.stage.ambient && this.audio.features.silence > 0.9 ? this.silentFor + f.realDt : 0;
    if (this.silentFor > 6 && !this.noticeEl) {
      this.notice('Nothing playing? Start your music, or try Ambient.', false, { label: 'Use Ambient', run: () => this.setAmbient(true) }, 9000);
      this.silentFor = -30;
    }
  }

  private drawMeter(f: Frame) {
    const c = this.meter, W = 88, H = 24;
    const hist = this.meterHist;
    hist.copyWithin(0, 1);
    const a = this.stage.ambient ? 0 : f.audio.energyFast * (1 - f.audio.silence);
    hist[hist.length - 1] = a;
    c.clearRect(0, 0, W, H);
    c.lineWidth = 1.5;
    c.lineJoin = 'round';
    c.strokeStyle = getComputedStyle(this.bar).color;
    c.globalAlpha = 0.7;
    c.beginPath();
    // a fine line that swells with the music, older values to the left
    for (let i = 0; i < hist.length; i++) {
      const x = (i / (hist.length - 1)) * W;
      const amp = hist[i] * (H / 2 - 2) * (0.35 + 0.65 * (i / hist.length));
      const y = H / 2 + Math.sin(i * 0.32 - f.realDt * 0 - performance.now() * 0.0021) * amp;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
  }

  // ------------------------------------------------------------------ actions
  togglePlay() {
    if (!this.started) { this.startListening(); return; }
    const k = this.audio.kind;
    if (k === 'demo' || k === 'file') this.audio.togglePlay();
    else if (!k) this.useInput('demo');
  }

  setAmbient(on: boolean) {
    this.stage.ambient = on;
    prefs.set('ambient', on);
    if (on && (this.audio.kind === 'demo' || this.audio.kind === 'file') && this.audio.isPlaying) this.audio.togglePlay();
    this.syncToggles();
    this.syncAudio();
    this.syncStartHint();
    this.notice(on ? 'Ambient. The artwork drifts on its own.' : 'Listening again.', false, undefined, 2600);
  }

  async useInput(kind: InputKind, demoIndex?: number) {
    this.started = true;
    this.syncStartHint();
    if (this.stage.ambient) { this.stage.ambient = false; prefs.set('ambient', false); this.syncToggles(); }
    let ok = false;
    if (kind === 'demo') ok = await this.audio.playDemo(demoIndex);
    else if (kind === 'tab' || kind === 'system') ok = await this.audio.captureDisplay(kind);
    else if (kind === 'mic') ok = await this.audio.captureMic();
    if (ok) {
      prefs.set('input', kind);
      if (this.sheet === 'input') this.closeSurface('input');
    }
  }

  pickFile() {
    const inp = h('input', { type: 'file', accept: 'audio/*' }) as HTMLInputElement;
    inp.onchange = () => { const f = inp.files?.[0]; if (f) this.playFile(f); };
    inp.click();
  }
  async playFile(f: File) {
    this.started = true;
    this.syncStartHint();
    if (this.stage.ambient) { this.stage.ambient = false; this.syncToggles(); }
    const ok = await this.audio.playFile(f);
    if (ok) { prefs.set('input', 'file'); if (this.sheet === 'input') this.closeSurface('input'); }
  }

  setArtwork(def: ArtworkDef, cut = false) {
    if (def.id === this.art.id) return;
    this.art = def;
    prefs.set('artwork', def.id);
    // drifting colors belong to the artwork that invented them
    this.stage.previewPalette(null);
    this.evo.dCur = undefined; this.evo.dTo = undefined;
    this.stage.setArtwork(def, cut);
    this.audio.extractor.opts.sensitivity = this.settings.get(def.id).shared.sensitivity;
    this.els.name.textContent = def.name;
    this.root.classList.toggle('art-draggable', !!def.draggable);
    this.applyTheme();
    if (this.drawers.has('tune')) this.renderTune();
    this.markGalleryCurrent();
  }
  step(dir: 1 | -1) {
    const i = ARTWORKS.indexOf(this.art);
    this.setArtwork(ARTWORKS[(i + dir + ARTWORKS.length) % ARTWORKS.length]);
  }

  private currentPalette(): Palette {
    return this.stage.resolvePalette(this.art, this.settings.get(this.art.id));
  }
  toggleTheme() {
    this.themeMode = this.themeMode === 'dark' ? 'light' : 'dark';
    prefs.set('theme', this.themeMode);
    this.applyTheme();
    this.syncToggles();
  }
  /** Surface mode stays on the user's chosen Dark/Light toggle (never flashes unexpectedly),
   *  while the accent subtly harmonizes with the current artwork's palette. */
  applyTheme(pal = this.currentPalette()) {
    document.documentElement.dataset.theme = this.themeMode;
    const ti = this.art.tint ?? Math.min(2, pal.colors.length - 1);
    const rawTint = pal.colors[ti] ?? '#a8432f';
    // Keep the accent luminous and high-contrast in both dark and light modes (never muddy midtones)
    const [hh, ss, ll] = rgbToHsl(rawTint);
    const adjL = this.themeMode === 'dark' ? Math.max(0.72, Math.min(0.84, ll + 0.16)) : Math.max(0.24, Math.min(0.38, ll));
    const adjS = Math.max(0.32, Math.min(0.88, ss));
    const safeTint = hslToHex(hh, adjS, adjL);
    const [tr, tg, tb] = hex(safeTint);
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--tint', safeTint);
    // Calibrated frosted glass opacity: unmistakably translucent + blurred, yet readable over white paper
    if (this.themeMode === 'dark') {
      const br = Math.round(14 * 0.90 + tr * 255 * 0.10);
      const bg = Math.round(13 * 0.90 + tg * 255 * 0.10);
      const bb = Math.round(12 * 0.90 + tb * 255 * 0.10);
      rootStyle.setProperty('--surface', `rgba(${br}, ${bg}, ${bb}, 0.52)`);
      rootStyle.setProperty('--surface-strong', `rgba(${br}, ${bg}, ${bb}, 0.56)`);
    } else {
      const br = Math.round(248 * 0.92 + tr * 255 * 0.08);
      const bg = Math.round(245 * 0.92 + tg * 255 * 0.08);
      const bb = Math.round(240 * 0.92 + tb * 255 * 0.08);
      rootStyle.setProperty('--surface', `rgba(${br}, ${bg}, ${bb}, 0.64)`);
      rootStyle.setProperty('--surface-strong', `rgba(${br}, ${bg}, ${bb}, 0.70)`);
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', this.themeMode === 'dark' ? '#161412' : '#f1ece3');
  }

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  }

  // ------------------------------------------------------------------ surfaces
  private keyboardOpened = false;
  private isDrawer(s: Surface): s is Drawer { return s === 'gallery' || s === 'tune'; }
  private get hasOpenSurface() { return this.drawers.size > 0 || this.sheet !== null; }

  toggle(s: Surface) {
    if (this.isDrawer(s)) {
      if (this.drawers.has(s)) this.closeSurface(s);
      else this.openSurface(s);
    } else {
      if (this.sheet === s) this.closeSurface(s);
      else this.openSurface(s);
    }
  }
  private openSurface(s: Surface) {
    if (this.isDrawer(s)) {
      if (this.sheet) this.closeSurface(this.sheet, true);
      // On desktop (>= 860px), Gallery (left) and Tune (right) stay open side-by-side smoothly!
      if (window.innerWidth < 860) {
        const other: Drawer = s === 'gallery' ? 'tune' : 'gallery';
        if (this.drawers.has(other)) this.closeSurface(other, true);
      }
      if (this.drawers.has(s)) return;
      this.drawers.add(s);
    } else {
      if (this.sheet) this.closeSurface(this.sheet, true);
      this.sheet = s;
    }
    const el = this.makeSurface(s);
    this.surfaces[s] = el;
    this.ui.appendChild(el);
    setOpen(el, true);
    if (!this.isDrawer(s)) {
      this.release?.();
      this.release = trapFocus(el);
    }
    el.tabIndex = -1;
    const first = el.querySelector<HTMLElement>('[data-autofocus]');
    const kb = this.keyboardOpened;
    requestAnimationFrame(() => (first && kb ? first : el).focus({ preventScroll: true }));
    this.syncToggles();
    this.wake();
  }
  closeSurface(s: Surface, instant = false) {
    const el = this.surfaces[s];
    if (!el) return;
    if (this.isDrawer(s)) {
      this.drawers.delete(s);
      if (s === 'gallery') { this.stage.preview(null); this.previews?.destroy(); this.previews = null; }
      if (s === 'tune') { this.tuneEl = null; this.stage.previewPalette(null); }
    } else {
      if (this.sheet === s) this.sheet = null;
      this.release?.(); this.release = null;
    }
    if (instant) el.remove();
    else { setOpen(el, false); setTimeout(() => el.remove(), 200); }
    delete this.surfaces[s];
    this.syncToggles();
  }
  close(instant = false) {
    if (this.sheet) this.closeSurface(this.sheet, instant);
    for (const d of [...this.drawers]) this.closeSurface(d, instant);
    this.stage.previewPalette(null);
    this.applyTheme();
  }
  private makeSurface(s: Surface): HTMLElement {
    switch (s) {
      case 'gallery': return this.makeGallery();
      case 'tune': { const el = h('aside', { class: 'panel glass pop from-right', role: 'dialog', 'aria-label': 'Tune', hidden: true }); this.tuneEl = el; this.renderTune(); return el; }
      case 'input': return this.makeInputSheet();
      case 'help': return this.makeHelp();
      case 'screens': return this.makeScreens();
      case 'about': return this.makeAbout();
    }
  }
  private head(title: string, sub?: string, onClose?: () => void) {
    const close = h('button', { class: 'ib', type: 'button', 'aria-label': 'Close', 'data-tip': 'Close', 'data-key': 'Esc', onclick: onClose ?? (() => this.close()) });
    close.appendChild(svg(icons.close));
    return h('div', { class: 'panel-head' }, h('div', {}, h('h2', { class: 'title' }, title), sub ? h('p', { class: 'subtitle' }, sub) : null), close);
  }

  // ---- gallery
  private makeGallery() {
    const el = h('section', { class: 'gallery glass pop from-left', role: 'dialog', 'aria-label': 'Gallery', hidden: true });
    const body = h('div', { class: 'gallery-body' });
    el.append(this.head('Gallery', 'Hover to preview · Click canvas to toggle panels', () => this.closeSurface('gallery')), body);
    this.previews = new PreviewRenderer(() => (this.stage.conductor.playing > 0.5 ? this.stage.conductor.out : this.stage.conductor.ambient.f), (id) => this.settings.get(id), (d, st) => this.stage.resolvePalette(d, st));
    const tiles: HTMLButtonElement[] = [];
    for (const coll of COLLECTIONS) {
      const arts = ARTWORKS.filter((a) => a.collection === coll);
      if (!arts.length) continue;
      const grid = h('div', { class: 'tiles' });
      body.append(h('div', { class: 'coll' },
        h('div', { class: 'coll-head' }, h('h3', { class: 'coll-title' }, coll), h('span', { class: 'coll-count' }, String(arts.length))),
        grid));
      for (const a of arts) {
        const cv = h('canvas', { 'aria-hidden': 'true' });
        const fav = this.favorites.includes(a.id) ? svg(icons.heart) : null;
        fav?.classList.add('tile-fav');
        const t = h('button', { class: 'tile', type: 'button', 'data-id': a.id, 'aria-current': String(a.id === this.art.id), 'aria-label': `${a.name}. ${a.blurb}` },
          h('div', { class: 'tile-frame' }, cv),
          h('div', { class: 'tile-meta' }, h('span', { class: 'tile-name' }, a.name), fav ?? ''),
          h('div', { class: 'tile-blurb' }, a.blurb));
        let hoverT = 0;
        const preview = () => { clearTimeout(hoverT); hoverT = window.setTimeout(() => { this.stage.preview(a); this.previews && (this.previews.focus = a.id); }, 90); };
        t.addEventListener('pointerenter', (e) => { if ((e as PointerEvent).pointerType !== 'touch') preview(); });
        t.addEventListener('focus', () => { if (t.matches(':focus-visible')) preview(); });
        t.addEventListener('pointerleave', () => clearTimeout(hoverT));
        // Fluid browsing: selecting an artwork keeps Gallery (and Tune) open until you click the canvas or Close
        t.addEventListener('click', () => { this.setArtwork(a); if (window.innerWidth < 600) this.closeSurface('gallery'); });
        this.previews.add(a, cv);
        tiles.push(t);
        grid.append(t);
      }
    }
    // moving off the grid restores the committed artwork
    body.addEventListener('pointerleave', () => { this.stage.preview(null); });
    // arrow keys move between tiles
    body.addEventListener('keydown', (e) => {
      const i = tiles.indexOf(document.activeElement as HTMLButtonElement);
      if (i < 0) return;
      const cols = Math.max(1, Math.round(body.clientWidth / (tiles[0].offsetWidth + 14)));
      const d: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols };
      if (e.key in d) { e.preventDefault(); tiles[clamp(i + d[e.key], 0, tiles.length - 1)].focus(); }
    });
    tiles.find((t) => t.dataset.id === this.art.id)?.setAttribute('data-autofocus', '');
    this.previews.start();
    return el;
  }
  private markGalleryCurrent() {
    this.surfaces.gallery?.querySelectorAll<HTMLElement>('.tile').forEach((t) => t.setAttribute('aria-current', String(t.dataset.id === this.art.id)));
  }

  // ---- tune
  private tuneEl: HTMLElement | null = null;
  renderTune() {
    const el = this.tuneEl;
    if (!el) return;
    const prevScroll = el.querySelector('.panel-body')?.scrollTop ?? 0;
    const a = this.art;
    const st = this.settings.get(a.id);
    const save = () => this.settings.set(a.id, st);
    const body = h('div', { class: 'panel-body' });
    this.liveSync = [];
    el.replaceChildren(this.head(a.name, a.blurb, () => this.closeSurface('tune')), body);

    // Simple shows what most people reach for; Advanced adds camera, motion, look and presets
    const adv = prefs.get<string>('tuneMode', 'simple') === 'advanced';
    const modeSeg = h('div', { class: 'seg mode-seg', role: 'radiogroup', 'aria-label': 'Controls' });
    for (const [m, label, tip] of [['simple', 'Simple', 'The essential controls'], ['advanced', 'Advanced', 'Every control: camera, motion, look, presets']] as const) {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String((m === 'advanced') === adv), 'data-tip': tip }, label);
      b.addEventListener('click', () => { prefs.set('tuneMode', m); this.renderTune(); });
      modeSeg.append(b);
    }
    body.append(modeSeg);

    // Named variants: descriptive labels in a balanced 2-column grid (zero mystery numbers, zero orphans)
    if (a.variants?.length) {
      const odd = a.variants.length % 2 === 1;
      const vr = h('div', { class: `variants${odd ? ' odd' : ''}`, role: 'radiogroup', 'aria-label': 'Variants' });
      a.variants.forEach((v, i) => {
        const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(st.variant === i), 'data-tip': `Switch to ${v.name}` }, v.name);
        b.addEventListener('click', () => {
          this.stage.holdAndFade();
          const d = this.settings.defaults(a.id);
          st.params = { ...d.params, ...(v.params ?? {}) };
          if (v.palette) st.palette = v.palette;
          st.shared = { ...st.shared, ...(v.shared ?? {}) };
          st.variant = i;
          save();
          this.stage.previewPalette(null);
          this.applyTheme();
          this.renderTune();
        });
        vr.append(b);
      });
      body.append(h('div', { class: 'section-label' }, 'Variants'), vr);
    }

    // Live section: a 2×2 grid of toggles and the Shuffle bar. Every toggle looks and behaves the same:
    // a round dot, hollow when off and filled when on, updated in place so nothing moves.
    {
      const evo = () => st.evolve ?? { on: false, off: [], palettes: false };
      const lock = () => evo().lock ?? {};
      const toggle = (cls: string, label: string, tip: string, isOn: () => boolean, flip: () => void) => {
        const b = h('button', { class: `live-pill ${cls}`, type: 'button', 'data-tip': tip }, h('i', { class: 'dot', 'aria-hidden': 'true' }), h('span', {}, label));
        this.liveSync.push(() => b.setAttribute('aria-pressed', String(isOn())));
        b.addEventListener('click', () => { flip(); save(); this.syncLive(); });
        return b;
      };
      const pill = (label: string, tip: string, isOn: () => boolean, flip: () => void) => toggle('', label, tip, isOn, flip);
      const chip = (label: string, tip: string, isOn: () => boolean, flip: () => void) => toggle('small', label, tip, isOn, flip);
      const shuffle = h('button', { class: 'shuffle-btn', type: 'button', 'data-tip': 'Randomize everything selected below' });
      shuffle.append(svg(icons.shuffle), 'Shuffle');
      shuffle.addEventListener('click', () => this.shuffle());
      const badgeText = h('span', {}, 'Off');
      const card = h('div', { class: 'live' },
        h('div', { class: 'live-head' },
          h('div', { class: 'live-title' }, 'Live', h('span', { class: 'live-badge' }, h('i', { class: 'dot', 'aria-hidden': 'true' }), badgeText)),
          h('div', { class: 'live-sub' }, 'Keep the artwork evolving while music plays')),
        h('div', { class: 'live-grid' },
          pill('Evolve sliders', 'Every slider except the Look drifts smoothly while music plays. Each slider has its own on/off', () => evo().on, () => { st.evolve = { ...evo(), on: !evo().on }; }),
          pill('Drift colors', 'Colors slowly invent and glide to new schemes', () => !!evo().drift, () => { const was = !!evo().drift; st.evolve = { ...evo(), drift: !was }; if (was) this.stage.previewPalette(null); }),
          pill('Cycle palettes', 'Step smoothly through built-in palettes over time', () => !!evo().palettes, () => { st.evolve = { ...evo(), palettes: !evo().palettes }; }),
          pill('Auto tour', 'Switch to another artwork every few minutes on a big moment', () => prefs.get('tour', false), () => { prefs.set('tour', !prefs.get('tour', false)); this.tourAt = 0; })));
      // Shuffle is a one-time action, separate from Live: its own card
      const shuffleCard = h('div', { class: 'live' },
        h('div', { class: 'live-sub' }, 'Randomize the parts you pick'),
        h('div', { class: 'live-shuffle' },
          shuffle,
          h('div', { class: 'lock-row' },
            chip('Colors', 'Include colors when shuffling', () => !(lock().colors ?? lock().colours), () => { const l = lock(), locked = !!(l.colors ?? l.colours); st.evolve = { ...evo(), lock: { ...l, colors: !locked, colours: undefined } }; }),
            chip('Artwork', 'Include artwork sliders when shuffling', () => !lock().artwork, () => { st.evolve = { ...evo(), lock: { ...lock(), artwork: !lock().artwork } }; }),
            chip('Motion', 'Include Reactivity and Speed when shuffling', () => !lock().motion, () => { st.evolve = { ...evo(), lock: { ...lock(), motion: !lock().motion } }; }))));
      this.liveSync.push(() => {
        const any = !!(evo().on || evo().drift || evo().palettes || prefs.get('tour', false));
        card.classList.toggle('is-live', any);
        badgeText.textContent = any ? 'Active' : 'Off';
      });
      this.syncLive();
      body.append(card, shuffleCard);
    }

    // palette: hover previews live, click commits
    const sws = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Palette' });
    const mkSw = (p: Palette | null) => {
      const isCustom = !p;
      const colors = p ? p.colors : st.custom;
      const disc = h('span', { class: `sw-disc${isCustom && !colors ? ' empty' : ''}` });
      if (colors) for (const c of colors.slice(0, 4)) disc.append(h('i', { style: `background:${c}` }));
      else disc.append(svg(icons.plus));
      const id = p ? p.id : 'custom';
      const b = h('button', { class: `sw${isCustom ? ' custom' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(st.palette === id), 'aria-label': p ? p.name : 'Custom palette', 'data-tip': p ? p.name : 'Custom colors' }, disc);
      b.addEventListener('pointerenter', () => { if (colors) this.stage.previewPalette(colors, p ? !!p.dark : undefined); });
      b.addEventListener('pointerleave', () => { this.stage.previewPalette(null); });
      b.addEventListener('click', () => {
        if (isCustom && !st.custom) st.custom = [...this.currentPalette().colors];
        st.palette = id;
        save();
        this.stage.previewPalette(null);
        this.applyTheme();
        this.renderTune();
      });
      return b;
    };
    for (const p of a.palettes) sws.append(mkSw(p));
    sws.append(mkSw(null));
    body.append(h('div', { class: 'section-label' }, 'Palette'), sws);
    if (st.palette === 'custom' && st.custom) {
      const row = h('div', { class: 'custom-row' });
      st.custom.forEach((c, i) => {
        const inp = h('input', { type: 'color', value: c, 'aria-label': a.roles?.[i] ?? `Color ${i + 1}` }) as HTMLInputElement;
        inp.addEventListener('input', () => { st.custom![i] = inp.value; save(); this.applyTheme(); });
        row.append(h('label', {}, inp, a.roles?.[i] ?? `Color ${i + 1}`));
      });
      body.append(row);
    }

    // artwork-specific controls (camera controls get their own section; hidden variant-driven modes stay clean)
    const artBox = h('div'), camBox = h('div');
    this.tuneSliders = {};
    for (const c of a.controls) {
      if (c.hidden || (c.when && !c.when(st.params))) continue;
      const val = st.params[c.id] ?? c.default;
      let row: HTMLElement;
      const options = c.step === 1 && !!c.format && c.max - c.min <= 4;
      if (options) {
        const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': c.label, 'data-tip': c.hint });
        const btns: HTMLElement[] = [];
        for (let v = c.min; v <= c.max; v++) {
          const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(Math.round(val) === v) }, c.format!(v));
          b.addEventListener('click', () => { if (Math.round(st.params[c.id] ?? c.default) !== v) this.stage.holdAndFade(); st.params[c.id] = v; save(); this.evoHold(c.id); btns.forEach((x, i) => x.setAttribute('aria-checked', String(c.min + i === v))); });
          btns.push(b); seg.append(b);
        }
        row = h('div', { class: 'seg-row' }, h('div', { class: 'sl-head' }, h('span', { class: 'sl-label' }, c.label)), seg);
        this.tuneSliders[c.id] = { set: (v: number) => btns.forEach((x, i) => x.setAttribute('aria-checked', String(c.min + i === Math.round(v)))) };
      } else {
        const sl = slider({ label: c.label, hint: c.hint, min: c.min, max: c.max, step: c.step, value: val, def: c.default, format: c.format,
          onInput: (v) => { st.params[c.id] = v; save(); this.evoHold(c.id); } });
        row = sl.el;
        this.tuneSliders[c.id] = sl;
      }
      this.wanderToggle(row, c.id, c.label, this.isStructural(c), st);
      (c.group === 'camera' ? camBox : artBox).append(row);
    }
    if (camBox.childElementCount) body.append(h('div', { class: 'section-label' }, a.draggable ? 'Camera · drag the artwork to turn it' : 'Camera'), camBox);
    if (artBox.childElementCount) body.append(h('div', { class: 'section-label' }, 'Artwork'), artBox);
    // shared controls
    body.append(h('div', { class: 'section-label' }, 'Motion'));
    const pct = (v: number) => `${Math.round(v * 100)}`;
    const sh = st.shared;
    const react = slider({ label: 'Reactivity', hint: 'How dramatically the artwork responds to beats and dynamics', min: 0, max: 1, step: 0.01, value: sh.lively, def: 0.5, format: pct, onInput: (v) => { sh.lively = v; save(); this.evoHold('motion.lively'); } });
    const speed = slider({ label: 'Speed', hint: 'How fast the picture moves on its own, music or not', min: 0.25, max: 2, step: 0.01, value: sh.speed, def: 1, format: (v) => `${v.toFixed(2)}×`, onInput: (v) => { sh.speed = v; save(); this.evoHold('motion.speed'); } });
    this.tuneSliders['motion.lively'] = react;
    this.tuneSliders['motion.speed'] = speed;
    this.wanderToggle(react.el, 'motion.lively', 'Reactivity', false, st);
    this.wanderToggle(speed.el, 'motion.speed', 'Speed', false, st);
    if (!adv) {
      body.append(react.el);
    } else body.append(
      slider({ label: 'Input gain', hint: 'Boost quiet tracks or tame loud ones so visuals sit in the sweet spot', min: 0, max: 1, step: 0.01, value: sh.sensitivity, def: 0.5, format: pct, onInput: (v) => { sh.sensitivity = v; this.audio.extractor.opts.sensitivity = v; save(); } }).el,
      react.el,
      speed.el,
      slider({ label: 'Detail', hint: 'Finer simulation and more particles. Lower it if the picture stutters', min: 0, max: 1, step: 0.01, value: sh.detail, def: 0.5, format: pct, onInput: (v) => {
        sh.detail = v; save();
        clearTimeout(this.detailTimer);
        this.detailTimer = window.setTimeout(() => this.stage.reloadIfTierChanged(), 500);
      } }).el,
    );

    if (adv) {
      // the look: the finishing pass, adjusted per artwork
      const look = st.look ?? {};
      const setLook = (k: keyof NonNullable<typeof st.look>, v: number) => { st.look = { ...(st.look ?? {}), [k]: v }; save(); };
      const x = (v: number) => `${Math.round(v * 100)}%`;
      body.append(h('div', { class: 'section-label' }, 'Look'),
        slider({ label: 'Film grain', hint: 'How much grain the print has', min: 0, max: 2, step: 0.01, value: look.grain ?? 1, def: 1, format: x, onInput: (v) => setLook('grain', v) }).el,
        slider({ label: 'Bloom', hint: 'How much light breathes around bright things', min: 0, max: 2.5, step: 0.01, value: look.bloom ?? 1, def: 1, format: x, onInput: (v) => setLook('bloom', v) }).el,
        slider({ label: 'Vignette', hint: 'How much the corners darken', min: 0, max: 2, step: 0.01, value: look.vignette ?? 1, def: 1, format: x, onInput: (v) => setLook('vignette', v) }).el,
        slider({ label: 'CRT', hint: 'Scanlines, a phosphor mask and curved glass, like an old monitor', min: 0, max: 1, step: 0.01, value: look.crt ?? 0, def: 0, format: pct, onInput: (v) => setLook('crt', v) }).el,
      );
    }

    // presets
    const list = this.presets[a.id] ?? [];
    const pr = h('div', { class: 'row' });
    for (const p of list) {
      const b = h('button', { class: 'tb', type: 'button', 'data-tip': 'Recall this preset', onclick: () => { this.settings.set(a.id, structuredClone(p.s)); this.applyTheme(); this.renderTune(); } }, p.name);
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); this.menuAt(e as MouseEvent, [{ label: `Delete “${p.name}”`, run: () => { this.presets[a.id] = list.filter((x) => x !== p); prefs.set('presets', this.presets); this.renderTune(); } }]); });
      pr.append(b);
    }
    const saveBtn = h('button', { class: 'tb primary', type: 'button', 'data-tip': 'Save these settings under a name' });
    saveBtn.append(svg(icons.plus), 'Save');
    saveBtn.addEventListener('click', () => {
      const input = h('input', { class: 'sl-input', type: 'text', 'aria-label': 'Preset name', placeholder: 'Name', style: 'width:120px;text-align:left' }) as HTMLInputElement;
      saveBtn.replaceWith(input);
      input.focus();
      const done = (ok: boolean) => {
        const name = input.value.trim();
        if (ok && name) { (this.presets[a.id] ??= []).push({ name: name.slice(0, 24), s: structuredClone(st) }); prefs.set('presets', this.presets); }
        this.renderTune();
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') { e.stopPropagation(); done(false); } });
      input.addEventListener('blur', () => done(true));
    });
    pr.append(saveBtn);
    if (adv) body.append(h('div', { class: 'section-label' }, 'Presets'), pr);

    const surprise = h('button', { class: 'tb', type: 'button', 'data-tip': 'A new tasteful combination' });
    surprise.append(svg(icons.shuffle), 'Surprise me');
    surprise.addEventListener('click', () => this.surprise());
    const reset = h('button', { class: 'tb', type: 'button', 'data-tip': 'Back to how it ships' });
    reset.append(svg(icons.reset), 'Reset');
    reset.addEventListener('click', () => { this.settings.set(a.id, this.settings.defaults(a.id)); this.applyTheme(); this.renderTune(); });
    body.append(h('div', { class: 'panel-foot' }, surprise, reset));
    body.scrollTop = prevScroll;
  }

  /** Invent a color scheme from a base one: any hue, the same light and dark structure. */
  inventPalette(base: string[]): string[] {
    const rot = Math.random() * 360;
    const satK = 0.75 + Math.random() * 0.55;
    return base.map((c) => {
      const [hh, s, l] = rgbToHsl(c);
      return hslToHex((hh + rot + (Math.random() - 0.5) * 30 + 360) % 360, Math.min(1, s * satK + (s < 0.08 ? Math.random() * 0.15 : 0)), l);
    });
  }
  /** Shuffle: randomize every unlocked group, truly random rather than near the defaults. */
  shuffle() {
    this.stage.holdAndFade();
    const a = this.art;
    const st = this.settings.get(a.id);
    const lock = st.evolve?.lock ?? {};
    const colorsLocked = !!(lock.colors ?? lock.colours);
    if (!colorsLocked) {
      st.custom = this.inventPalette(this.currentPalette().colors);
      st.palette = 'custom';
    }
    if (!lock.artwork) for (const c of a.controls) {
      const span = c.max - c.min;
      const discrete = c.step === 1 && !!c.format && span <= 4;
      st.params[c.id] = discrete ? c.min + Math.floor(Math.random() * (span + 1)) : c.min + span * (0.05 + 0.9 * Math.random());
    }
    if (!lock.motion) {
      st.shared.lively = 0.2 + 0.7 * Math.random();
      st.shared.speed = 0.6 + 0.9 * Math.random();
    }
    st.variant = undefined;
    this.settings.set(a.id, st);
    this.applyTheme();
    this.renderTune();
  }

  /** Random but tasteful: curated palette, values near the defaults. */
  surprise() {
    this.stage.holdAndFade();
    const a = this.art, rng = new Rng();
    const st = this.settings.get(a.id);
    const others = a.palettes.filter((p) => p.id !== st.palette);
    st.palette = rng.pick(others.length ? others : a.palettes).id;
    for (const c of a.controls) {
      if (c.hidden) continue;
      const span = c.max - c.min;
      const discrete = c.step === 1 && !!c.format && span <= 4;
      st.params[c.id] = discrete ? st.params[c.id] ?? c.default : clamp(c.default + rng.gauss() * span * 0.16, c.min + span * 0.1, c.max - span * 0.1);
    }
    st.shared.lively = clamp(0.5 + rng.gauss() * 0.15, 0.2, 0.85);
    st.shared.speed = clamp(1 + rng.gauss() * 0.15, 0.7, 1.4);
    this.settings.set(a.id, st);
    this.applyTheme();
    this.renderTune();
  }

  // ---- input sheet
  private inputList: HTMLElement | null = null;
  private makeInputSheet() {
    const el = h('section', { class: 'sheet glass pop', role: 'dialog', 'aria-label': 'Choose music', hidden: true });
    const close = h('button', { class: 'ib', type: 'button', 'aria-label': 'Close', 'data-tip': 'Close', 'data-key': 'Esc', onclick: () => this.closeSurface('input') });
    close.append(svg(icons.close));
    this.inputList = h('ul', { class: 'inputs' });
    el.append(
      h('div', { class: 'sheet-head' }, h('h2', { class: 'title' }, 'Listen to'), close),
      this.inputList,
      h('p', { class: 'sheet-note' }, 'Only the sound is used. Nothing is recorded or sent anywhere. ',
        h('a', { class: 'text-link', tabindex: 0, role: 'button', onclick: () => this.toggle('screens') }, 'Put it on a big screen')),
    );
    this.refreshInputSheet();
    return el;
  }
  private refreshInputSheet() {
    const ul = this.inputList;
    if (!ul) return;
    const s = this.audio.support;
    const cur = this.audio.kind;
    const mac = /Mac/i.test(navigator.platform);
    type Opt = { kind: InputKind | 'file'; icon: keyof typeof icons; name: string; desc: string; ok: boolean; run: () => void; demo?: number };
    const opts: Opt[] = [
      { kind: 'tab', icon: 'tab', name: 'A browser tab', desc: s.tab ? 'Spotify, YouTube, SoundCloud. Keep “Share tab audio” on.' : 'Needs Chrome or Edge on a computer.', ok: s.tab, run: () => this.useInput('tab') },
      { kind: 'system', icon: 'screen', name: 'Your whole computer', desc: s.system ? 'Any app. Share the entire screen with “Share system audio” on.' : s.systemMaybe ? 'Any app. Share your entire screen with system audio on (macOS 14.2 or later).' : mac ? 'Needs Chrome on macOS 14.2 or later.' : 'Needs Chrome or Edge on Windows or ChromeOS.', ok: s.system || s.systemMaybe, run: () => this.useInput('system') },
      { kind: 'mic', icon: 'mic', name: 'The room', desc: s.mic ? 'The microphone. For speakers, a TV or a record player.' : 'No microphone is available here.', ok: s.mic, run: () => this.useInput('mic') },
      { kind: 'file', icon: 'file', name: 'A file', desc: 'Pick an audio file, or drop one anywhere.', ok: true, run: () => this.pickFile() },
    ];
    const demos = DEMOS.map((d, i): Opt => ({ kind: 'demo', icon: 'note', name: `${d.composer}, ${d.title}`, desc: d.style ?? `Performed by ${d.performer}.`, ok: true, demo: i, run: () => this.useInput('demo', i) }));
    // best first for this browser: supported options keep their order, unsupported sink
    const sorted = [...opts.filter((o) => o.ok), ...opts.filter((o) => !o.ok)];
    // your own sources first, then the demo tracks; only the one actually playing is marked
    const row = (o: Opt, i: number) => {
      const active = cur === o.kind && this.audio.state === 'playing' && (o.demo === undefined || o.demo === this.audio.demoIndex);
      const state = !active ? '' : o.kind === 'demo' || o.kind === 'file' ? 'Playing' : 'Listening';
      const b = h('button', { class: `inp${i === 0 && o.ok && o.demo === undefined ? ' best' : ''}`, type: 'button', disabled: !o.ok, 'aria-current': String(active) },
        svg(icons[o.icon]), h('span', { class: 'inp-name' }, o.name), h('span', { class: 'inp-state' }, state), h('span', { class: 'inp-desc' }, o.desc));
      b.addEventListener('click', o.run);
      if (i === 0 && o.demo === undefined) b.setAttribute('data-autofocus', '');
      return h('li', {}, b);
    };
    const head = (t: string) => h('li', { class: 'section-label' }, t);
    ul.replaceChildren(head('Your music'), ...sorted.map(row), head('Demo music'), ...demos.map(row));
  }

  // ---- help, screens, about
  /** The guide: everything a first-time visitor needs, in a minute's reading. */
  private makeHelp() {
    const el = h('section', { class: 'sheet guide glass pop', role: 'dialog', 'aria-label': 'How to use Fūrin', hidden: true });
    const keys: [string, string][] = [
      ['Space', 'Play or pause'], ['← →', 'Previous or next artwork'], ['G', 'Gallery'], ['T', 'Tune'],
      ['I', 'Choose music'], ['A', 'Ambient'], ['D', 'Dark or light'], ['F', 'Fullscreen'], ['?', 'This guide'], ['Esc', 'Close'],
    ];
    const grid = h('div', { class: 'keys' });
    for (const [k, d] of keys) grid.append(h('kbd', {}, k), h('span', {}, d));
    const close = h('button', { class: 'ib', type: 'button', 'aria-label': 'Close', onclick: () => this.closeSurface('help') });
    close.append(svg(icons.close));
    const sec = (t: string) => h('div', { class: 'section-label' }, t);
    el.append(h('div', { class: 'sheet-head' }, h('h2', { class: 'title' }, 'How to use Fūrin'), close),
      h('div', { class: 'prose', html: `<p>Fūrin turns music into living artworks. Play something and watch the sound take shape.</p>` }),
      sec('Start'),
      h('div', { class: 'prose', html: `
        <p><strong>Click anywhere</strong> to begin. A demo track plays until you choose your own.</p>
        <p><strong>Your music:</strong> click the track name (or press I) to listen to a browser tab, your whole computer, a microphone, or a file you drop in.</p>
        <p><strong>No music?</strong> Press A for Ambient and the artwork drifts on its own.</p>` }),
      sec('Look around'),
      h('div', { class: 'prose', html: `
        <p><strong>Click the picture</strong> to show or hide the panels. <strong>← →</strong> step through the artworks.</p>
        <p><strong>Drag</strong> a 3D artwork (Orb, Rings, Singularity, Mesh, Ferrofluid) to turn it, and <strong>scroll</strong> to zoom.</p>
        <p><strong>Right-click</strong> for a quick menu.</p>` }),
      sec('Make it yours'),
      h('div', { class: 'prose', html: `
        <p>In <strong>Tune</strong>, every artwork has <strong>Variants</strong> (different forms, not just colors), palettes, and its own sliders.</p>
        <p><strong>Live</strong> keeps it changing while the music plays: sliders evolve, colors drift, palettes cycle, or Auto tour moves to a new artwork every few minutes.</p>
        <p><strong>Advanced</strong> adds the camera, motion, the look (grain, bloom, an old CRT screen) and saved presets.</p>` }),
      sec('What you are seeing'),
      h('div', { class: 'prose', html: `
        <p>Everything is drawn from the sound itself. The <strong>spectrum</strong>, bass to treble, becomes rings, hills, stars or flowers. <strong>Beats</strong> send ripples and waves. The <strong>waveform</strong> draws the lines. Each artwork's description in Tune says how it listens.</p>` }),
      sec('Shortcuts'),
      grid,
      h('p', { class: 'sheet-note' }, 'Made by Stefan Tilke. ', h('a', { class: 'text-link', tabindex: 0, role: 'button', onclick: () => this.toggle('about') }, 'About Fūrin')));
    return el;
  }
  private makeScreens() {
    const el = h('section', { class: 'sheet glass pop', role: 'dialog', 'aria-label': 'Put it on a big screen', hidden: true });
    const close = h('button', { class: 'ib', type: 'button', 'aria-label': 'Close', onclick: () => this.closeSurface('screens') });
    close.append(svg(icons.close));
    el.append(h('div', { class: 'sheet-head' }, h('h2', { class: 'title' }, 'On a big screen'), close),
      h('div', { class: 'prose', html: `
        <p><strong>Second monitor.</strong> Drag this window there and press F.</p>
        <p><strong>TV by cable.</strong> Connect your laptop by HDMI, then press F.</p>
        <p><strong>Chromecast or Google TV.</strong> In Chrome’s menu choose Cast, then Cast tab.</p>
        <p><strong>Apple TV.</strong> On a Mac, use Screen Mirroring in Control Center.</p>
        <p><strong>The TV’s own browser.</strong> Open this site there and choose Ambient, or The room if the TV has a microphone.</p>
        <p><strong>As a wallpaper.</strong> Add this site as a web wallpaper in Lively Wallpaper or Wallpaper Engine. It hears your computer’s sound without asking.</p>` }));
    return el;
  }
  private makeAbout() {
    const el = h('section', { class: 'sheet glass pop', role: 'dialog', 'aria-label': 'About Fūrin', hidden: true });
    const close = h('button', { class: 'ib', type: 'button', 'aria-label': 'Close', onclick: () => this.closeSurface('about') });
    close.append(svg(icons.close));
    el.append(h('div', { class: 'sheet-head' }, h('div', { class: 'wordmark', style: 'font-size:18px' }, 'Fūrin'), close),
      h('div', { class: 'prose', html: `
        <p>A fūrin is a Japanese wind chime. It makes the invisible wind audible. This does the reverse: it makes music visible, as light, line and landscape: the spectrum as a skyline or an aurora, the wave as phosphor, every beat as a drop on a pond.</p>
        <p>Made by Stefan Tilke. It runs entirely in your browser. No account, no tracking, nothing uploaded.</p>
        <p><strong>Demo music.</strong> ${DEMOS.map((d) => `${d.composer}, <em>${d.title}</em>, performed by ${d.performer}. ${d.source}`).join(' ')}</p>
        <p><strong>Type.</strong> Spectral by Production Type and Hanken Grotesk by Alfredo Marco Pradil, both under the SIL Open Font License.</p>` }),
      h('p', { class: 'sheet-note' }, h('a', { class: 'text-link', tabindex: 0, role: 'button', onclick: () => this.toggle('help') }, 'How to use Fūrin')));
    return el;
  }

  // ------------------------------------------------------------------ menus & notices
  private menuEl: HTMLElement | null = null;
  menuAt(e: MouseEvent | { clientX: number; clientY: number }, items: ({ label: string; key?: string; run: () => void } | '-')[]) {
    this.closeMenu();
    const m = h('div', { class: 'menu glass pop from-top', role: 'menu', hidden: true });
    const btns: HTMLButtonElement[] = [];
    for (const it of items) {
      if (it === '-') { m.append(h('hr')); continue; }
      const b = h('button', { class: 'mi', type: 'button', role: 'menuitem', tabindex: -1, onclick: () => { this.closeMenu(); it.run(); } }, h('span', {}, it.label), it.key ? h('kbd', {}, it.key) : '');
      btns.push(b);
      m.append(b);
    }
    this.ui.append(m);
    m.hidden = false;
    const r = m.getBoundingClientRect();
    const x = Math.min(e.clientX, window.innerWidth - r.width - 8), y = Math.min(e.clientY, window.innerHeight - r.height - 8);
    m.style.left = `${Math.max(8, x)}px`; m.style.top = `${Math.max(8, y)}px`;
    m.hidden = true;
    setOpen(m, true);
    this.menuEl = m;
    let i = -1;
    const focus = (n: number) => { i = (n + btns.length) % btns.length; btns[i].focus(); };
    m.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); focus(i + 1); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); focus(i - 1); }
      else if (ev.key === 'Home') { ev.preventDefault(); focus(0); }
      else if (ev.key === 'End') { ev.preventDefault(); focus(btns.length - 1); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); this.closeMenu(); }
      else if (ev.key.length === 1) {
        const j = btns.findIndex((b, k) => k > i && b.textContent!.toLowerCase().startsWith(ev.key.toLowerCase()));
        if (j >= 0) focus(j);
      }
    });
    requestAnimationFrame(() => focus(0));
  }
  private closeMenu() {
    if (!this.menuEl) return;
    const m = this.menuEl; this.menuEl = null;
    m.remove();
  }
  private canvasMenu(e: MouseEvent) {
    const fav = this.favorites.includes(this.art.id);
    this.menuAt(e, [
      { label: 'Next artwork', key: '→', run: () => this.step(1) },
      { label: 'Previous artwork', key: '←', run: () => this.step(-1) },
      '-',
      { label: fav ? 'Remove from favorites' : 'Add to favorites', run: () => this.toggleFavorite() },
      { label: 'Tune', key: 'T', run: () => this.toggle('tune') },
      { label: 'Copy share link', run: () => this.copyLink() },
      '-',
      { label: document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen', key: 'F', run: () => this.toggleFullscreen() },
    ]);
  }
  private toggleFavorite() {
    const i = this.favorites.indexOf(this.art.id);
    if (i >= 0) this.favorites.splice(i, 1); else this.favorites.push(this.art.id);
    prefs.set('favorites', this.favorites);
    this.notice(i >= 0 ? `${this.art.name} removed from favorites.` : `${this.art.name} added to favorites.`, false, undefined, 2200);
  }
  private async copyLink() {
    const url = location.origin + location.pathname + encodeShare(this.art.id, this.settings.get(this.art.id));
    try { await navigator.clipboard.writeText(url); this.notice('Link copied. It opens this artwork with these settings.', false, undefined, 2800); }
    catch { this.notice('Couldn’t copy. Here’s the link: ' + url, true, undefined, 8000); }
  }

  notice(msg: string, error = false, action?: { label: string; run: () => void }, ms = 6000) {
    clearTimeout(this.noticeTimer);
    this.noticeEl?.remove();
    const n = h('div', { class: `notice glass pop chrome${error ? ' error' : ''}`, role: error ? 'alert' : 'status', hidden: true }, h('span', { class: 'msg' }, msg));
    if (action) n.append(h('button', { class: 'tb primary', type: 'button', onclick: () => { action.run(); this.dismissNotice(); } }, action.label));
    this.ui.append(n);
    setOpen(n, true);
    this.noticeEl = n;
    this.noticeTimer = window.setTimeout(() => this.dismissNotice(), ms);
    this.wake();
  }
  private dismissNotice() {
    const n = this.noticeEl;
    if (!n) return;
    this.noticeEl = null;
    setOpen(n, false);
    setTimeout(() => n.remove(), 200);
  }

  // ------------------------------------------------------------------ global input
  private bindGlobal() {
    const canvasClick = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (this.menuEl) { this.closeMenu(); return; }
      if (!this.started && !this.stage.ambient) { this.startListening(); return; }
      // Fluid one-click studio toggle: clicking open canvas hides open panels, or summons Gallery + Tune together
      if (this.hasOpenSurface) {
        this.close();
      } else {
        this.openSurface('gallery');
        if (window.innerWidth >= 860) this.openSurface('tune');
      }
    };
    // draggable artworks: a drag turns the camera, a click (no drag) still toggles the panels
    let drag: { x: number; y: number; t: number; moved: boolean; id: number } | null = null;
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target !== this.stage.canvas) return;
      if (this.art.draggable && e.button === 0 && !this.menuEl && (this.started || this.stage.ambient)) {
        drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, id: e.pointerId };
        this.stage.canvas.setPointerCapture(e.pointerId);
        return;
      }
      canvasClick(e);
    });
    this.root.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      const now = performance.now();
      if (!drag.moved) { drag.moved = true; this.stage.canvas.classList.add('dragging'); }
      this.stage.dragBy(dx, dy, (now - drag.t) / 1000);
      drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
    });
    const endDrag = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const moved = drag.moved;
      drag = null;
      this.stage.dragEnd();
      this.stage.canvas.classList.remove('dragging');
      if (!moved && e.type === 'pointerup') canvasClick(e);
    };
    // the wheel zooms any artwork that has a Zoom camera control
    this.root.addEventListener('wheel', (e) => {
      if (e.target !== this.stage.canvas) return;
      const c = this.zoomControl();
      if (!c) return;
      e.preventDefault();
      const st = this.settings.get(this.art.id);
      const span = c.max - c.min;
      const cur = st.params[c.id] ?? c.default;
      const v = clamp(cur - Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100) * span * 0.05, c.min, c.max);
      st.params[c.id] = v;
      this.settings.set(this.art.id, st);
      this.evoHold(c.id);
      this.tuneSliders[c.id]?.set(v);
    }, { passive: false });
    this.root.addEventListener('pointerup', endDrag);
    this.root.addEventListener('pointercancel', endDrag);
    this.root.addEventListener('contextmenu', (e) => { if (e.target === this.stage.canvas) { e.preventDefault(); this.canvasMenu(e); } });
    document.addEventListener('pointerdown', (e) => { if (this.menuEl && !this.menuEl.contains(e.target as Node)) this.closeMenu(); }, true);
    document.addEventListener('keydown', (e) => this.onKey(e));
    document.addEventListener('fullscreenchange', () => this.syncToggles());
    for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, () => this.wake(), { passive: true });
    // drag and drop a file anywhere
    let drop: HTMLElement | null = null;
    window.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      if (!drop) { drop = h('div', { class: 'drop' }, 'Drop to listen'); document.body.append(drop); }
    });
    const clear = () => { drop?.remove(); drop = null; };
    window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) clear(); });
    window.addEventListener('drop', (e) => {
      e.preventDefault(); clear();
      const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(x.name));
      if (f) this.playFile(f); else this.notice('That isn’t an audio file.', true, undefined, 3000);
    });
    window.addEventListener('offline', () => this.notice('You’re offline. Everything here still works.', false, undefined, 4000));
  }

  private onKey(e: KeyboardEvent) {
    const t = (e.target instanceof Element ? e.target : document.body) as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable]')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const inMenu = !!this.menuEl;
    switch (e.key) {
      case 'Escape': if (inMenu) this.closeMenu(); else if (this.sheet) this.closeSurface(this.sheet); else if (this.hasOpenSurface) this.close(); return;
      case ' ': if (t.closest('button, [role="slider"]')) return; e.preventDefault(); this.togglePlay(); return;
      case 'ArrowRight': if (t.closest('[role="slider"], .gallery, .menu')) return; this.step(1); return;
      case 'ArrowLeft': if (t.closest('[role="slider"], .gallery, .menu')) return; this.step(-1); return;
    }
    if (inMenu) return;
    const k = e.key.toLowerCase();
    this.keyboardOpened = true;
    setTimeout(() => (this.keyboardOpened = false), 0);
    if (k === 'f') this.toggleFullscreen();
    else if (k === 't') this.toggle('tune');
    else if (k === 'g') this.toggle('gallery');
    else if (k === 'a') this.setAmbient(!this.stage.ambient);
    else if (k === 'd') this.toggleTheme();
    else if (k === 'i') this.toggle('input');
    else if (e.key === '?') this.toggle('help');
  }

  private wake() {
    document.body.classList.remove('idle');
    this.armIdle();
  }
  private armIdle() {
    clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => {
      if (this.hasOpenSurface || this.menuEl || this.root.querySelector('.welcome-wrap')) { this.armIdle(); return; }
      if (this.bar.matches(':hover') || this.bar.contains(document.activeElement) && document.activeElement?.matches(':focus-visible')) { this.armIdle(); return; }
      this.tips.hide();
      document.body.classList.add('idle');
    }, 3500);
  }
}

function toHexRgb(c: number[]) { return '#' + c.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join(''); }
function rgbToHsl(c: string): [number, number, number] {
  const [r, g, b] = hex(c);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToHex(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHexRgb([f(0), f(8), f(4)]);
}
