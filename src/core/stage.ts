// The stage owns the main canvas: one WebGL2 context, the current artwork (and
// the one being crossfaded or hover-previewed), the shared finish, the render
// loop and adaptive quality. GRAPHICS-PERFORMANCE-STANDARDS.md applies.

import { createContext, Program, Target, type GL, type GLCaps } from '../gl/core';
import { Finisher } from './finish';
import { Conductor } from '../audio/conductor';
import type { AudioEngine } from '../audio/engine';
import type { ArtworkDef, ArtworkInstance, FinishParams, Frame, Palette, Shared } from '../art/types';
import { hex } from '../art/types';
import { clamp } from '../lib/rng';

export interface ArtSettings {
  palette: string;
  custom?: string[];          // custom palette colours
  params: Record<string, number>;
  shared: Shared;
  /** Evolve: chosen controls wander on their own while music plays; palettes may cycle. */
  /** Index of the variant last applied (for highlighting). */
  variant?: number;
  evolve?: { on: boolean; off: string[]; /** camera controls evolve only when opted in */ incl?: string[]; palettes: boolean; drift?: boolean; lock?: { colors?: boolean; colours?: boolean; artwork?: boolean; motion?: boolean } };
  /** Advanced: the viewer's adjustments to the finishing pass (multipliers on the artwork's own; crt 0..1). */
  look?: { grain?: number; bloom?: number; vignette?: number; crt?: number };
}

/** An artwork's finish with the viewer's Look adjustments applied. */
export function withLook(f: FinishParams, look?: ArtSettings['look']): FinishParams {
  if (!look) return f;
  return { ...f, grain: f.grain * (look.grain ?? 1), bloom: Math.min(0.3, f.bloom * (look.bloom ?? 1) + Math.max(0, (look.bloom ?? 1) - 1) * 0.04), vignette: Math.min(0.5, f.vignette * (look.vignette ?? 1)), crt: look.crt ?? 0 };
}

export const DEFAULT_SHARED: Shared = { sensitivity: 0.5, lively: 0.5, speed: 1, detail: 0.5 };

interface Slot {
  def: ArtworkDef;
  inst: ArtworkInstance;
  progs: Program[];
  out: Target | null;
  time: number;
  ready: boolean;
  palCur: number[][];   // displayed palette (interpolated), sRGB 0..1
  tier: number;
}

const SCALES = [1, 0.85, 0.72, 0.6, 0.5, 0.42];

export class Stage {
  canvas: HTMLCanvasElement;
  gl!: GL;
  caps!: GLCaps;
  private finisher!: Finisher;
  private allProgs: Program[] = [];
  private cur: Slot | null = null;
  private next: Slot | null = null;     // incoming (commit crossfade)
  private hover: Slot | null = null;    // gallery hover preview
  private mixT = 0;                     // crossfade position toward `next` or `hover`
  /** A held copy of the picture, dissolving into the live one after an in-place structural change. */
  private held: Target | null = null;
  private heldMix = 0;
  private raf = 0;
  private last = 0;
  private running = false;
  private lostTimer = 0;
  conductor = new Conductor();
  ambient = false;
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private scaleIdx: number;
  private intervals: number[] = [];
  private evalTimer = 0;
  private lastDown = -1e9;
  private goodTime = 0;
  private clock = 0;
  private lastDrawn = 0;
  private fadeIn = 1; // 1 = black, fades to 0 once ready
  baseTier: number;
  private paletteOverride: string[] | null = null;
  /** The hovered palette's own light/dark nature (a cream paper palette must preview as paper). */
  private paletteOverrideDark: boolean | undefined;
  private pxPerCss = 1;
  /** Called on every rendered frame (UI meter, logo sway). */
  onFrame: ((f: Frame) => void) | null = null;
  onReady: (() => void) | null = null;
  onFail: ((msg: string) => void) | null = null;
  private readyFired = false;

  constructor(private host: HTMLElement, private audio: AudioEngine, private settingsFor: (id: string) => ArtSettings) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.baseTier = mobile ? 1 : 2;
    this.scaleIdx = mobile ? 2 : 0;
    this.canvas = this.makeCanvas();
    host.appendChild(this.canvas);
    if (!this.initGL()) return;
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => (this.reducedMotion = e.matches));
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()));
    window.addEventListener('pagehide', () => this.stop());
    window.addEventListener('pageshow', () => { if (this.gl?.isContextLost()) this.recover(); else this.start(); });
  }

  private makeCanvas() {
    const c = document.createElement('canvas');
    c.className = 'stage';
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.stop();
      clearTimeout(this.lostTimer);
      // evicted contexts often never come back: swap in a fresh canvas
      this.lostTimer = window.setTimeout(() => this.recover(), 1000);
    });
    c.addEventListener('webglcontextrestored', () => { clearTimeout(this.lostTimer); this.recover(); });
    return c;
  }

  private initGL() {
    const r = createContext(this.canvas);
    if (!r) { this.onFail?.('webgl'); return false; }
    this.gl = r.gl;
    this.caps = r.caps;
    this.allProgs = [];
    this.finisher = new Finisher(this.gl, this.caps.floatRT, (n, s) => this.program(n, s, this.allProgs));
    return true;
  }

  private recoverIds: { cur?: ArtworkDef; next?: ArtworkDef } = {};
  private recoverTries = 0;
  private recover() {
    if (this.cur || this.next) this.recoverIds = { cur: this.cur?.def, next: this.next?.def };
    const ids = this.recoverIds;
    this.cur = this.next = this.hover = null;
    const fresh = this.makeCanvas();
    this.canvas.replaceWith(fresh);
    this.canvas = fresh;
    this.readyFired = false;
    // after a GPU reset the browser may refuse new contexts for a while: keep trying for a minute
    const r = createContext(this.canvas);
    if (!r) {
      if (this.recoverTries++ < 12) { this.lostTimer = window.setTimeout(() => this.recover(), 5000); return; }
      this.onFail?.('webgl');
      return;
    }
    this.recoverTries = 0;
    this.held = null; this.heldMix = 0;
    this.gl = r.gl;
    this.caps = r.caps;
    this.allProgs = [];
    this.finisher = new Finisher(this.gl, this.caps.floatRT, (n, s) => this.program(n, s, this.allProgs));
    if (ids.next || ids.cur) this.setArtwork((ids.next || ids.cur)!, true);
    this.start();
  }

  private program(name: string, src: string, list: Program[], vert?: string) {
    const p = new Program(this.gl, name, src, vert);
    list.push(p);
    return p;
  }

  get tier() {
    const s = this.settingsFor(this.cur?.def.id ?? '').shared ?? DEFAULT_SHARED;
    const drop = this.scaleIdx >= 3 ? 1 : 0;
    return clamp(Math.round(this.baseTier + (s.detail - 0.5) * 2.2) - drop, 0, 3);
  }

  private createSlot(def: ArtworkDef): Slot {
    const progs: Program[] = [];
    const tier = this.tier;
    const inst = def.create({
      gl: this.gl, caps: this.caps, tier, preview: false, seed: Math.random(),
      program: (n, s, v) => this.program(n, s, progs, v),
    });
    const st = this.settingsFor(def.id);
    const pal = this.resolvePalette(def, st);
    inst.setPalette?.(pal);
    return { def, inst, progs, out: null, time: 0, ready: false, palCur: pal.colors.map(hex), tier };
  }

  private disposeSlot(s: Slot | null) {
    if (!s) return;
    s.inst.dispose();
    s.out?.dispose();
    for (const p of s.progs) p.dispose();
  }

  resolvePalette(def: ArtworkDef, st: ArtSettings): Palette {
    if (st.palette === 'custom' && st.custom?.length) return { id: 'custom', name: 'Custom', colors: st.custom, dark: lumHex(st.custom[0]) < 0.3 };
    return def.palettes.find((p) => p.id === st.palette) ?? def.palettes[0];
  }

  /** Switch artwork with a crossfade (or a cut). */
  setArtwork(def: ArtworkDef, cut = false) {
    // every artwork starts from its own composed view
    if (this.cur?.def.id !== def.id) { this.orbit = { yaw: 0, pitch: 0 }; this.orbitVel = { yaw: 0, pitch: 0 }; }
    if (this.hover && this.hover.def.id === def.id) {
      // committing a hover preview: it is already running
      this.disposeSlot(this.next);
      this.next = this.hover;
      this.hover = null;
    } else {
      this.disposeSlot(this.hover);
      this.hover = null;
      if (this.cur?.def.id === def.id && !this.next) return;
      this.disposeSlot(this.next);
      this.next = this.createSlot(def);
    }
    if (cut || !this.cur) {
      this.disposeSlot(this.cur);
      this.cur = this.next;
      this.next = null;
      this.mixT = 0;
    }
  }

  /** Rebuild the current artwork with a crossfade if Detail moved it to another tier. */
  reloadIfTierChanged() {
    if (!this.cur || this.next || this.cur.tier === this.tier) return;
    this.next = this.createSlot(this.cur.def);
    this.mixT = 0;
  }

  /** Gallery hover: preview another artwork on the main canvas; null restores. */
  preview(def: ArtworkDef | null) {
    if (!def || def.id === this.cur?.def.id) {
      if (this.hover) this.hoverRelease = true;
      return;
    }
    this.hoverRelease = false;
    if (this.hover?.def.id === def.id) return;
    this.disposeSlot(this.hover);
    this.hover = this.createSlot(def);
    if (!this.next) this.mixT = 0;
  }
  private hoverRelease = false;

  /**
   * Hold the picture as it is now and dissolve it into the live one over a couple of seconds.
   * Used when a structural setting changes in place (a variant, a composition, a scene), so
   * the change never jumps.
   */
  holdAndFade() {
    const out = this.cur?.out, gl = this.gl;
    if (!out || !gl || gl.isContextLost() || !this.cur?.ready) return;
    if (!this.held || this.held.w !== out.w || this.held.h !== out.h) {
      this.held?.dispose();
      this.held = new Target(gl, out.w, out.h, this.caps.floatRT);
    }
    // while an earlier dissolve is still running, keep holding what is on screen (don't snap)
    if (this.heldMix > 0.05) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, out.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.held.fbo);
    gl.blitFramebuffer(0, 0, out.w, out.h, 0, 0, out.w, out.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    this.heldMix = 1;
  }

  /** Live palette preview (Tune swatch hover). */
  previewPalette(colors: string[] | null, dark?: boolean) { this.paletteOverride = colors; this.paletteOverrideDark = colors ? dark : undefined; }

  get current() { return this.cur?.def ?? null; }
  get ready() { return !!this.cur?.ready; }

  start() {
    if (this.running || !this.gl || this.gl.isContextLost()) return;
    this.running = true;
    this.last = performance.now();
    // dev only: ?drive keeps frames coming in a hidden test pane (rAF pauses there)
    if (import.meta.env.DEV && location.search.includes('drive')) { this.drive(); return; }
    this.raf = requestAnimationFrame(this.tick);
  }
  private drive() {
    const ch = new MessageChannel();
    let last = 0;
    ch.port1.onmessage = () => {
      const n = performance.now();
      if (n - last >= 33) { last = n; this.running = true; this.tick(n); cancelAnimationFrame(this.raf); }
      ch.port2.postMessage(0);
    };
    ch.port2.postMessage(0);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private pollSlot(s: Slot | null) {
    if (!s || s.ready) return;
    let all = true;
    for (const p of s.progs) if (!p.poll(this.caps)) all = false;
    if (!all) return;
    if (s.progs.some((p) => p.failed)) { this.onFail?.(`artwork:${s.def.id}`); return; }
    s.ready = true;
  }

  private resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = this.host.clientWidth || window.innerWidth, ch = this.host.clientHeight || window.innerHeight;
    const mobile = matchMedia('(pointer: coarse)').matches;
    const maxPx = mobile ? 1.6e6 : 3.0e6;
    // Ambient runs for hours: cap the pixel density so laptops stay cool
    let s = (this.ambient ? Math.min(dpr, 1.5) : dpr) * SCALES[this.scaleIdx];
    if (cw * ch * s * s > maxPx) s = Math.sqrt(maxPx / (cw * ch));
    const w = Math.max(2, Math.round(cw * s)), h = Math.max(2, Math.round(ch * s));
    this.pxPerCss = s;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.finisher.resize(w, h);
    for (const sl of [this.cur, this.next, this.hover]) if (sl) this.sizeSlot(sl, w, h);
  }

  private sizeSlot(s: Slot, w: number, h: number) {
    if (!s.out || s.out.w !== w || s.out.h !== h) {
      s.out?.dispose();
      s.out = new Target(this.gl, w, h, this.caps.floatRT);
    }
    s.inst.resize(w, h, this.pxPerCss);
  }

  private frameFor(s: Slot, dt: number, realDt: number): Frame {
    const st = this.settingsFor(s.def.id);
    const pal = this.resolvePalette(s.def, st);
    const target = (s === this.cur && this.paletteOverride) ? this.paletteOverride : pal.colors;
    // ease the displayed palette toward the target (palette changes glide)
    const k = 1 - Math.exp(-realDt / 0.12);
    const tc = target.map(hex);
    if (s.palCur.length !== tc.length) s.palCur = tc;
    for (let i = 0; i < tc.length; i++) for (let j = 0; j < 3; j++) s.palCur[i][j] += (tc[i][j] - s.palCur[i][j]) * k;
    const overDark = s === this.cur && this.paletteOverride ? this.paletteOverrideDark : undefined;
    const shown: Palette = { ...pal, colors: s.palCur.map(toHex), ...(overDark !== undefined ? { dark: overDark } : {}) };
    s.inst.setPalette?.(shown);
    const params: Record<string, number> = {};
    for (const c of s.def.controls) params[c.id] = st.params[c.id] ?? c.default;
    const w = this.canvas.width, h = this.canvas.height;
    return {
      time: s.time, dt, realDt, audio: this.conductor.out, listening: !this.ambient,
      shared: st.shared, params, palette: shown, motion: this.reducedMotion ? 0.5 : 1,
      rest: this.ambient ? 0 : 1 - this.conductor.playing,
      width: w, height: h, aspect: w / h,
      orbit: this.orbitFor(s, params.camDrift),
    };
  }

  /** The dragged camera plus, where the piece has one, its slow drift: two incommensurate sways, so it never repeats visibly. */
  private orbitFor(s: Slot, drift: number | undefined) {
    const base = s === this.hover ? { yaw: 0, pitch: 0 } : this.orbit;
    if (!drift) return base;
    const t = s.time * (this.reducedMotion ? 0.5 : 1);
    return {
      // and a slow breath in and out, like Rings' camera
      zoom: 1 + drift * (0.09 * Math.sin(t * 0.057 + 0.4) + 0.03 * Math.sin(t * 0.17)),
      yaw: base.yaw + drift * (0.42 * Math.sin(t * 0.083) + 0.14 * Math.sin(t * 0.211 + 1.3)),
      pitch: Math.max(-0.9, Math.min(0.9, base.pitch + drift * (0.13 * Math.sin(t * 0.127 + 0.7) + 0.05 * Math.sin(t * 0.29)))),
    };
  }

  // ---------------------------------------------------------------- dragged camera
  /** The viewer's camera offset for draggable artworks; it glides on after release. */
  orbit = { yaw: 0, pitch: 0 };
  private orbitVel = { yaw: 0, pitch: 0 };
  private dragging = false;
  /** Pointer moved by (dx, dy) CSS px while dragging; dt in seconds since the last move. */
  dragBy(dx: number, dy: number, dt: number) {
    const k = Math.PI / Math.max(400, this.canvas.clientWidth);
    const dyaw = dx * k * 1.4, dpitch = dy * k;
    this.dragging = true;
    this.orbit.yaw += dyaw;
    this.orbit.pitch = Math.max(-0.9, Math.min(0.9, this.orbit.pitch + dpitch));
    const inv = 1 / Math.max(dt, 1 / 60);
    const cap = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    this.orbitVel.yaw = cap(this.orbitVel.yaw * 0.5 + dyaw * inv * 0.5, 2.5);
    this.orbitVel.pitch = cap(this.orbitVel.pitch * 0.5 + dpitch * inv * 0.5, 1.2);
    this.lastDrag = performance.now();
  }
  private lastDrag = 0;
  /** Release: a flick keeps turning and eases out; a hold-then-release stays put. */
  dragEnd() {
    this.dragging = false;
    if (performance.now() - this.lastDrag > 90) this.orbitVel = { yaw: 0, pitch: 0 };
  }
  private glideOrbit(dt: number) {
    if (this.dragging) return;
    const d = Math.exp(-dt * 2.2);
    this.orbit.yaw += this.orbitVel.yaw * dt;
    this.orbit.pitch = Math.max(-0.9, Math.min(0.9, this.orbit.pitch + this.orbitVel.pitch * dt));
    this.orbitVel.yaw *= d; this.orbitVel.pitch *= d;
  }

  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const realDt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.clock += realDt;
    this.glideOrbit(realDt);

    // compile progress (never blocks)
    for (const p of this.allProgs) p.poll(this.caps);
    const finOk = this.allProgs.every((p) => p.ok);
    this.pollSlot(this.cur); this.pollSlot(this.next); this.pollSlot(this.hover);

    // audio runs every frame, even when we skip drawing
    this.audio.update(realDt);
    this.conductor.update(this.audio.features, this.ambient, realDt);

    if (!finOk || !this.cur?.ready) return;

    // ambient frame cap: a living painting doesn't need 60 fps
    const cap = this.ambient ? (this.cur.def.ambientFps ?? 30) : 0;
    const since = now - this.lastDrawn;
    if (cap && since < 1000 / cap - 2) return;
    const frameDt = Math.min(0.1, this.lastDrawn ? since / 1000 : realDt);
    this.lastDrawn = now;
    this.measure(frameDt, cap);

    this.resize();
    const cur = this.cur;
    const probe = import.meta.env.DEV ? this.gpuBegin() : null;
    // crossfade bookkeeping
    const incoming = this.next ?? this.hover;
    if (this.next && this.next.ready) {
      this.mixT = Math.min(1, this.mixT + frameDt / (this.reducedMotion ? 1.0 : 0.7));
    } else if (this.hover && this.hover.ready && !this.hoverRelease) {
      this.mixT = Math.min(1, this.mixT + frameDt / 0.45);
    } else if (this.hover && this.hoverRelease) {
      this.mixT = Math.max(0, this.mixT - frameDt / 0.35);
      if (this.mixT <= 0) { this.disposeSlot(this.hover); this.hover = null; this.hoverRelease = false; }
    }

    let curFrame: Frame | null = null;
    const draw = (s: Slot) => {
      const st = this.settingsFor(s.def.id);
      const sp = st.shared.speed * (this.reducedMotion ? 0.5 : 1);
      const dt = frameDt * sp;
      s.time += dt;
      const fr = this.frameFor(s, dt, frameDt);
      if (s === cur) curFrame = fr;
      s.inst.render(fr, s.out!);
    };
    draw(cur);
    const inc = incoming && incoming.ready ? incoming : null;
    if (inc && this.mixT > 0) draw(inc);

    this.fadeIn = Math.max(0, this.fadeIn - frameDt / 1.2);
    const fadeBlack = this.fadeIn * this.fadeIn;
    const lookCur = withLook(cur.def.finish, this.settingsFor(cur.def.id).look);
    const lookInc = inc ? withLook(inc.def.finish, this.settingsFor(inc.def.id).look) : null;
    const holding = !(inc && this.mixT > 0) && this.held && this.heldMix > 0 && this.held.w === cur.out!.w && this.held.h === cur.out!.h;
    if (holding) {
      // dissolve from the held picture into the live one
      this.finisher.run(cur.out!, this.held, smooth(this.heldMix), lookCur, lookCur, this.clock, Math.max(1, this.pxPerCss * 0.85), fadeBlack);
      this.heldMix = Math.max(0, this.heldMix - frameDt / (this.reducedMotion ? 1.2 : 2.4));
    } else this.finisher.run(cur.out!, inc && this.mixT > 0 ? inc.out! : null, smooth(this.mixT), lookCur, lookInc, this.clock, Math.max(1, this.pxPerCss * 0.85), fadeBlack);
    if (inc && this.mixT > 0) this.heldMix = 0;

    if (probe) this.gpuEnd(probe);
    if (import.meta.env.DEV && this.devCapture) this.devCapture(this.canvas);
    if (this.next && this.mixT >= 1) {
      this.disposeSlot(this.cur);
      this.cur = this.next;
      this.next = null;
      this.mixT = 0;
    }
    if (!this.readyFired) {
      this.readyFired = true;
      if (import.meta.env.DEV) console.info(`[furin] first frame at ${Math.round(performance.now())} ms`);
      this.onReady?.();
    }
    if (curFrame) this.onFrame?.(curFrame);
  };

  private measure(dt: number, cap: number) {
    const ms = dt * 1000;
    // throttled (occluded window, background pane, battery saver): not a GPU signal
    if (ms > 250 || document.hidden) { this.intervals.length = 0; return; }
    this.intervals.push(ms);
    if (this.intervals.length > 120) this.intervals.shift();
    this.evalTimer += dt;
    if (this.evalTimer < 1) return;
    this.evalTimer = 0;
    if (this.intervals.length < 30) return;
    const sorted = this.intervals.slice().sort((a, b) => a - b);
    const p75 = sorted[Math.floor(sorted.length * 0.75)];
    const budget = cap ? 1000 / cap : 1000 / 60;
    const now = performance.now();
    const median = sorted[Math.floor(sorted.length * 0.5)];
    if (median > 90) return; // uniformly slow = throttled timer, not load
    if (p75 > budget * 1.22 && this.scaleIdx < SCALES.length - 1) {
      this.scaleIdx++;
      this.lastDown = now;
      this.goodTime = 0;
      this.intervals.length = 0;
    } else if (p75 < budget * 1.04 && this.scaleIdx > 0 && now - this.lastDown > 20000) {
      this.goodTime += 1;
      if (this.goodTime > 8) { this.scaleIdx--; this.goodTime = 0; this.intervals.length = 0; }
    } else this.goodTime = 0;
  }

  get qualityScale() { return SCALES[this.scaleIdx]; }

  /** dev: called right after each drawn frame, while the drawing buffer is still valid. */
  devCapture: ((c: HTMLCanvasElement) => void) | null = null;
  /** dev: run `frames` frames synchronously (Ambient score), then save a PNG to .snaps/name.png */
  async snap(name: string, frames = 0, fps = 30) {
    if (!import.meta.env.DEV) return;
    // in a hidden test pane the compiler never reports completion: ask directly
    for (const p of [...this.allProgs, ...(this.cur?.progs ?? []), ...(this.next?.progs ?? [])]) {
      if (!p.ok && !p.failed) { this.gl.getProgramParameter(p.prog, this.gl.LINK_STATUS); (p as any).caps = null; p.ok = !!this.gl.getProgramParameter(p.prog, this.gl.LINK_STATUS); }
    }
    this.pollSlot(this.cur); this.pollSlot(this.next);
    this.running = true;
    let t = this.last;
    for (let i = 0; i <= frames; i++) { t += 1000 / fps; this.lastDrawn = 0; this.tick(t); cancelAnimationFrame(this.raf); }
    const url = this.canvas.toDataURL('image/png');
    await fetch(`/__snap?name=${encodeURIComponent(name)}`, { method: 'POST', body: url });
    return url.length;
  }

  // dev: GPU time per frame via timer queries (works even when the pane is throttled)
  gpuMs: number[] = [];
  private tq: any;
  private pending: WebGLQuery[] = [];
  private gpuBegin() {
    if (this.tq === undefined) this.tq = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!this.tq || this.pending.length > 4) return null;
    const q = this.gl.createQuery()!;
    this.gl.beginQuery(this.tq.TIME_ELAPSED_EXT, q);
    return q;
  }
  private gpuEnd(q: WebGLQuery) {
    const gl = this.gl;
    gl.endQuery(this.tq.TIME_ELAPSED_EXT);
    this.pending.push(q);
    this.pending = this.pending.filter((p) => {
      if (!gl.getQueryParameter(p, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!gl.getParameter(this.tq.GPU_DISJOINT_EXT)) this.gpuMs.push(gl.getQueryParameter(p, gl.QUERY_RESULT) / 1e6);
      if (this.gpuMs.length > 200) this.gpuMs.shift();
      gl.deleteQuery(p);
      return false;
    });
  }
}

function smooth(t: number) { return t * t * (3 - 2 * t); }
function toHex(c: number[]) {
  return '#' + c.map((x) => Math.round(clamp(x) * 255).toString(16).padStart(2, '0')).join('');
}
function lumHex(c: string) { const [r, g, b] = hex(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
