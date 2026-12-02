// One audio engine for every input path. Only audio is ever used: video tracks
// from screen/tab capture are stopped immediately and never rendered.

import { FeatureExtractor, WAVE_N, type AudioFeatures } from './features';

export type InputKind = 'demo' | 'file' | 'tab' | 'system' | 'mic' | 'wallpaper';
export type EngineState = 'idle' | 'starting' | 'playing' | 'paused' | 'error';

export interface InputSupport {
  tab: boolean;
  system: boolean;
  /** System audio may work but is not guaranteed (macOS 14.2+ with Chrome 141+). */
  systemMaybe: boolean;
  mic: boolean;
  file: true;
  demo: true;
}

export interface DemoTrack { url: string; title: string; composer: string; performer: string; source: string; /** Shown in the list when composer and performer are the same. */ style?: string }
export const DEMOS: DemoTrack[] = [
  {
    url: 'audio/goldberg-var1.mp3',
    title: 'Goldberg Variations, Variation 1',
    composer: 'J. S. Bach',
    performer: 'Kimiko Ishizaka',
    source: 'The Open Goldberg Variations. Released into the public domain (CC0).',
  },
  {
    url: 'audio/haydn-lark-allegro.mp3',
    title: 'String Quartet Op. 64 No. 5 “The Lark”, I. Allegro moderato',
    composer: 'Joseph Haydn',
    performer: 'the Musopen String Quartet',
    source: 'Musopen, via Wikimedia Commons. Public domain.',
  },
  {
    url: 'audio/holizna-autumn.mp3',
    title: 'Autumn',
    composer: 'HoliznaCC0',
    performer: 'HoliznaCC0',
    style: 'Lo-fi hip hop.',
    source: 'Lo-fi beat from the Chill Beats collection on OpenGameArt. Released into the public domain (CC0).',
  },
  {
    url: 'audio/bogart-chillwave-nightdrive.mp3',
    title: 'Chillwave Nightdrive',
    composer: 'Bogart VGM',
    performer: 'Bogart VGM',
    style: 'Chill synthwave.',
    source: 'Chill synthwave from OpenGameArt, licensed CC BY 3.0. Music by Bogart VGM: facebook.com/BogartVGM',
  },
];
/** The default demo. */
export const DEMO = DEMOS[0];

export function detectSupport(): InputSupport {
  const ua = navigator.userAgent;
  const uaData = (navigator as any).userAgentData;
  const mobile = uaData?.mobile ?? /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const chromium = !!uaData?.brands?.some((b: any) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)) || /Chrome\/|Chromium\/|Edg\//.test(ua);
  const hasDisplay = !!navigator.mediaDevices?.getDisplayMedia;
  const tab = hasDisplay && chromium && !mobile;
  const platform: string = uaData?.platform || navigator.platform || '';
  const win = /Win/i.test(platform);
  const cros = /CrOS|Chrome OS/i.test(ua) || /Chrome OS/i.test(platform);
  const mac = /Mac/i.test(platform);
  return {
    tab,
    system: tab && (win || cros),
    systemMaybe: tab && mac,
    mic: !!navigator.mediaDevices?.getUserMedia,
    file: true,
    demo: true,
  };
}

type Listener = () => void;

export class AudioEngine {
  ctx: AudioContext | null = null;
  analyser: AnalyserNode | null = null;
  extractor = new FeatureExtractor();
  kind: InputKind | null = null;
  state: EngineState = 'idle';
  error: string | null = null;
  trackTitle = '';
  private media: HTMLAudioElement;
  private mediaNode: MediaElementAudioSourceNode | null = null;
  private outGain: GainNode | null = null;
  private stream: MediaStream | null = null;
  private streamNode: MediaStreamAudioSourceNode | null = null;
  private freq: Float32Array<ArrayBuffer> | null = null;
  private mags: Float32Array | null = null;
  private external: Float32Array | null = null;
  private externalFresh = 0;
  private objectUrl: string | null = null;
  private listeners = new Set<Listener>();
  support = detectSupport();

  constructor() {
    this.media = new Audio();
    this.media.crossOrigin = 'anonymous';
    this.media.preload = 'auto';
    this.media.loop = true;
    this.media.addEventListener('play', () => this.set('playing'));
    this.media.addEventListener('pause', () => { if (this.kind === 'demo' || this.kind === 'file') this.set('paused'); });
    this.media.addEventListener('error', () => {
      if (!this.media.src) return;
      this.fail(this.kind === 'file' ? 'This file can’t be played here. Try MP3, AAC or WAV.' : 'The demo track didn’t load. Check your connection.');
    });
    this.hookWallpaperHosts();
  }

  get features(): AudioFeatures { return this.extractor.f; }
  get isPlaying() { return this.state === 'playing'; }

  on(fn: Listener) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private emit() { for (const l of this.listeners) l(); }
  private set(s: EngineState) { this.state = s; if (s !== 'error') this.error = null; this.emit(); }
  private fail(msg: string) { this.error = msg; this.state = 'error'; this.emit(); }

  private ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      const a = this.ctx.createAnalyser();
      a.fftSize = 2048;
      a.smoothingTimeConstant = 0;
      a.minDecibels = -110;
      a.maxDecibels = -10;
      this.analyser = a;
      this.freq = new Float32Array(a.frequencyBinCount);
      this.mags = new Float32Array(a.frequencyBinCount);
      this.outGain = this.ctx.createGain();
      this.outGain.connect(this.ctx.destination);
    }
    // iOS: must resume inside the user gesture or analysers read flat zeros
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private disconnectAll() {
    try { this.mediaNode?.disconnect(); } catch {}
    try { this.streamNode?.disconnect(); } catch {}
    this.streamNode = null;
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    }
    this.external = null;
  }

  private connectMedia() {
    const ctx = this.ensureContext();
    if (!this.mediaNode) this.mediaNode = ctx.createMediaElementSource(this.media);
    this.mediaNode.connect(this.analyser!);
    this.mediaNode.connect(this.outGain!);
  }

  /** Must be called from a user gesture for autoplay. Resolves false if blocked. */
  demoIndex = 0;
  get demo() { return DEMOS[this.demoIndex] ?? DEMO; }
  async playDemo(index = this.demoIndex): Promise<boolean> {
    this.stopCapture();
    this.kind = 'demo';
    this.demoIndex = index;
    const d = this.demo;
    this.extractor.opts.kind = 'line';
    this.trackTitle = `${d.composer} · ${d.title}`;
    if (!this.media.src.endsWith(d.url.split('/').pop()!)) {
      this.revokeUrl();
      this.extractor.reset();
      this.media.src = d.url;
      this.media.loop = true;
    }
    this.connectMedia();
    return this.resumeMedia();
  }

  async playFile(file: File): Promise<boolean> {
    this.stopCapture();
    this.revokeUrl();
    this.kind = 'file';
    this.extractor.opts.kind = 'line';
    this.extractor.reset();
    this.objectUrl = URL.createObjectURL(file);
    this.media.src = this.objectUrl;
    this.media.loop = true;
    this.trackTitle = file.name.replace(/\.[a-z0-9]+$/i, '');
    this.connectMedia();
    return this.resumeMedia();
  }

  /** Bring the output up gently from silence (the first start of a session), over `sec` seconds. */
  fadeIn(sec: number) {
    const ctx = this.ensureContext(), g = this.outGain!.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(0.05, t + sec * 0.25);
    g.linearRampToValueAtTime(1, t + sec);
  }

  private async resumeMedia() {
    this.set('starting');
    try {
      await this.media.play();
      return true;
    } catch (e: any) {
      if (e?.name === 'NotAllowedError') { this.set('paused'); return false; }
      if (e?.name === 'AbortError') return false;
      this.fail('Playback didn’t start. Try again.');
      return false;
    }
  }

  togglePlay() {
    if (this.kind === 'demo' || this.kind === 'file') {
      this.ensureContext();
      if (this.media.paused) this.resumeMedia();
      else this.media.pause();
    }
  }

  /** Tab or system audio via getDisplayMedia. */
  async captureDisplay(which: 'tab' | 'system'): Promise<boolean> {
    this.ensureContext();
    this.set('starting');
    let stream: MediaStream;
    try {
      const opts: any = {
        video: which === 'tab' ? { displaySurface: 'browser' } : { displaySurface: 'monitor' },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
        systemAudio: 'include',
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'include',
        preferCurrentTab: false,
        monitorTypeSurfaces: which === 'system' ? 'include' : 'exclude',
      };
      stream = await navigator.mediaDevices.getDisplayMedia(opts);
    } catch (e: any) {
      this.restoreAfterFailedCapture(e?.name === 'NotAllowedError' ? null : 'Sharing didn’t start. Try again.');
      return false;
    }
    for (const v of stream.getVideoTracks()) v.stop(); // never show or keep video
    if (!stream.getAudioTracks().length) {
      for (const t of stream.getTracks()) t.stop();
      this.restoreAfterFailedCapture(which === 'tab'
        ? 'No sound came through. Share again and keep “Share tab audio” on.'
        : 'No sound came through. Share your entire screen with “Share system audio” on.');
      return false;
    }
    this.attachStream(stream, which, which === 'tab' ? 'Browser tab' : 'Computer audio');
    return true;
  }

  async captureMic(): Promise<boolean> {
    this.ensureContext();
    this.set('starting');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } as MediaTrackConstraints,
      });
    } catch (e: any) {
      this.restoreAfterFailedCapture(e?.name === 'NotAllowedError'
        ? 'Microphone access is off. Allow it in the address bar, then try again.'
        : 'No microphone was found.');
      return false;
    }
    this.attachStream(stream, 'mic', 'Microphone');
    return true;
  }

  private restoreAfterFailedCapture(msg: string | null) {
    if (msg) this.fail(msg);
    else this.set(this.kind && this.kind !== 'demo' && this.kind !== 'file' ? 'playing' : (this.media.paused ? 'paused' : 'playing'));
  }

  private attachStream(stream: MediaStream, kind: InputKind, title: string) {
    this.media.pause();
    this.disconnectAll();
    try { this.mediaNode?.disconnect(); } catch {}
    const ctx = this.ensureContext();
    this.stream = stream;
    this.kind = kind;
    this.trackTitle = title;
    this.extractor.opts.kind = kind === 'mic' ? 'mic' : 'line';
    this.extractor.reset();
    this.streamNode = ctx.createMediaStreamSource(stream);
    this.streamNode.connect(this.analyser!); // never to destination: no echo
    const track = stream.getAudioTracks()[0];
    track.addEventListener('ended', () => {
      if (this.stream === stream) {
        this.disconnectAll();
        this.kind = null;
        this.trackTitle = '';
        this.set('idle');
      }
    });
    this.set('playing');
  }

  /** Stop any capture, keep the media element for demo/file. */
  stopCapture() {
    if (this.stream) this.disconnectAll();
  }

  stop() {
    this.media.pause();
    this.disconnectAll();
    this.kind = null;
    this.trackTitle = '';
    this.set('idle');
  }

  private revokeUrl() {
    if (this.objectUrl) { URL.revokeObjectURL(this.objectUrl); this.objectUrl = null; }
  }

  // Wallpaper Engine and Lively give system audio without a prompt.
  private hookWallpaperHosts() {
    const w = window as any;
    const take = (arr: ArrayLike<number>) => {
      const n = Math.min(64, Math.floor(arr.length / 2));
      if (!this.external || this.external.length !== n) this.external = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const l = +arr[i] || 0, r = +arr[i + n] || 0;
        this.external[i] = Math.min(1.5, Math.max(0, (l + r) * 0.5));
      }
      this.externalFresh = performance.now();
      if (this.kind !== 'wallpaper' && !this.stream && this.media.paused) {
        this.kind = 'wallpaper';
        this.trackTitle = 'Computer audio';
        this.set('playing');
      }
    };
    if (typeof w.wallpaperRegisterAudioListener === 'function') {
      w.wallpaperRegisterAudioListener(take);
    }
    // Lively calls this global when "--audio" is set in LivelyInfo.json
    w.livelyAudioListener = (arr: number[]) => take(arr.length === 128 ? arr : [...arr, ...arr]);
  }

  /** Per animation frame. */
  update(dt: number) {
    dt = Math.min(dt, 0.1);
    const ex = this.extractor;
    if (this.kind === 'wallpaper' && this.external && performance.now() - this.externalFresh < 500) {
      ex.process(this.external, 0, dt);
      return;
    }
    const live = this.analyser && this.ctx && this.ctx.state === 'running' &&
      ((this.stream && this.streamNode) || ((this.kind === 'demo' || this.kind === 'file') && !this.media.paused));
    if (!live) { ex.idle(dt); return; }
    const a = this.analyser!;
    const fr = this.freq!, m = this.mags!;
    a.getFloatFrequencyData(fr);
    for (let i = 0; i < fr.length; i++) m[i] = fr[i] === -Infinity ? 0 : Math.pow(10, fr[i] / 20);
    ex.process(m, this.ctx!.sampleRate / a.fftSize, dt);
    // waveform for scopes: 1024 recent samples, auto-gained so quiet and
    // loud programmes both fill the frame, and phase-locked like an
    // oscilloscope trigger so a held note stands still instead of crawling
    const td = this.td ?? (this.td = new Float32Array(a.fftSize));
    a.getFloatTimeDomainData(td);
    let ss = 0;
    const off = this.align(td);
    for (let i = 0; i < WAVE_N; i++) ss += td[off + i] * td[off + i];
    const rms = Math.sqrt(ss / WAVE_N);
    const want = rms > 1e-4 ? 0.22 / rms : this.waveGain;
    this.waveGain += (Math.min(want, 60) - this.waveGain) * (want < this.waveGain ? 0.3 : 0.02);
    const w = ex.f.wave;
    for (let i = 0; i < WAVE_N; i++) w[i] = Math.max(-1, Math.min(1, td[off + i] * this.waveGain));
  }
  private td: Float32Array<ArrayBuffer> | null = null;
  private waveGain = 4;
  private lp: Float32Array | null = null;
  private prevWave = new Float32Array(WAVE_N);
  private hasPrev = false;

  /**
   * Choose where the 1024-sample window starts within the 2048 available:
   * at a rising zero crossing of the low-passed signal, picking the one whose
   * window best matches the previous frame's (so the figure holds its phase),
   * with a gentle preference for the newest audio. Falls back to the newest.
   */
  private align(td: Float32Array): number {
    const span = td.length - WAVE_N;
    if (span <= 0) return 0;
    const lp = this.lp && this.lp.length === td.length ? this.lp : (this.lp = new Float32Array(td.length));
    // two one-pole passes (~700 Hz at 48 kHz): triggers on the fundamental, not on hiss
    let y1 = td[0], y2 = td[0];
    for (let i = 0; i < td.length; i++) { y1 += (td[i] - y1) * 0.09; y2 += (y1 - y2) * 0.09; lp[i] = y2; }
    let best = span, bestScore = -Infinity, found = 0;
    const prev = this.prevWave;
    let pn = 0;
    if (this.hasPrev) for (let j = 0; j < WAVE_N; j += 8) pn += prev[j] * prev[j];
    for (let i = span; i > 0 && found < 32; i--) {
      if (!(lp[i - 1] < 0 && lp[i] >= 0)) continue;
      found++;
      if (!this.hasPrev || pn < 1e-9) { best = i; break; }
      let dot = 0, n = 0;
      for (let j = 0; j < WAVE_N; j += 8) { const v = td[i + j]; dot += v * prev[j]; n += v * v; }
      const score = dot / Math.sqrt(n * pn + 1e-12) - 0.15 * (span - i) / span;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (!found) best = span;
    for (let j = 0; j < WAVE_N; j++) prev[j] = td[best + j];
    this.hasPrev = true;
    return best;
  }

  get currentTime() { return this.media.currentTime; }
}
