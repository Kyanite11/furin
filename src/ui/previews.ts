// Live miniature previews for the gallery: ONE extra WebGL2 context that exists
// only while the gallery is open. Tiles are rendered round-robin into it and
// copied to each tile's 2D canvas (one drawImage per tile per update).

import { createContext, Program, Target, type GL, type GLCaps } from '../gl/core';
import { Finisher } from '../core/finish';
import type { ArtworkDef, ArtworkInstance, Frame } from '../art/types';
import type { AudioFeatures } from '../audio/features';
import type { ArtSettings } from '../core/stage';

interface Tile {
  def: ArtworkDef;
  ctx2d: CanvasRenderingContext2D;
  inst: ArtworkInstance | null;
  progs: Program[];
  out: Target | null;
  ready: boolean;
  time: number;
  last: number;
  visible: boolean;
}

const W = 336, H = 210;

export class PreviewRenderer {
  private canvas = document.createElement('canvas');
  private gl: GL | null = null;
  private caps!: GLCaps;
  private fin: Finisher | null = null;
  private finProgs: Program[] = [];
  private tiles: Tile[] = [];
  private raf = 0;
  private rr = 0;
  private io: IntersectionObserver;
  focus: string | null = null;

  constructor(private features: () => AudioFeatures, private settingsFor: (id: string) => ArtSettings, private resolvePalette: (d: ArtworkDef, s: ArtSettings) => any) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.io = new IntersectionObserver((es) => {
      for (const e of es) {
        const t = this.tiles.find((x) => x.ctx2d.canvas === e.target);
        if (t) t.visible = e.isIntersecting;
      }
    });
    const r = createContext(this.canvas);
    if (!r) return;
    this.gl = r.gl;
    this.caps = r.caps;
    this.fin = new Finisher(this.gl, this.caps.floatRT, (n, s) => { const p = new Program(this.gl!, n, s); this.finProgs.push(p); return p; });
    this.fin.resize(W, H);
  }

  add(def: ArtworkDef, canvas: HTMLCanvasElement) {
    canvas.width = W;
    canvas.height = H;
    const ctx2d = canvas.getContext('2d', { alpha: false })!;
    // stand-in until the live preview is compiled: the palette's ground colour
    const pal = this.resolvePalette(def, this.settingsFor(def.id));
    ctx2d.fillStyle = pal.colors[0];
    ctx2d.fillRect(0, 0, W, H);
    const t: Tile = { def, ctx2d, inst: null, progs: [], out: null, ready: false, time: 0, last: performance.now(), visible: false };
    this.tiles.push(t);
    this.io.observe(canvas);
    // create instances lazily, one per idle moment, so opening the gallery never stalls
    const make = () => {
      if (!this.gl || t.inst) return;
      t.inst = def.create({ gl: this.gl, caps: this.caps, tier: 0, preview: true, seed: Math.random(), program: (n, s, v) => { const p = new Program(this.gl!, n, s, v); t.progs.push(p); return p; } });
      t.out = new Target(this.gl, W, H, this.caps.floatRT);
      t.inst.resize(W, H, W / 210);
    };
    (window.requestIdleCallback ?? ((f: any) => setTimeout(f, 30)))(make);
  }

  start() {
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private frame(now: number) {
    const gl = this.gl;
    if (!gl || !this.fin || gl.isContextLost()) return;
    for (const p of this.finProgs) p.poll(this.caps);
    if (!this.finProgs.every((p) => p.ok)) return;
    for (const t of this.tiles) {
      if (t.ready || !t.inst) continue;
      if (t.progs.every((p) => p.poll(this.caps)) && t.progs.every((p) => p.ok)) t.ready = true;
    }
    const live = this.tiles.filter((t) => t.ready && t.visible);
    if (!live.length) return;
    // two tiles per frame, the focused one every frame
    const picks = new Set<Tile>();
    const f = live.find((t) => t.def.id === this.focus);
    if (f) picks.add(f);
    while (picks.size < Math.min(2, live.length)) { picks.add(live[this.rr % live.length]); this.rr++; }
    for (const t of picks) this.renderTile(t, now);
  }

  private renderTile(t: Tile, now: number) {
    const st = this.settingsFor(t.def.id);
    const rdt = Math.min(0.12, (now - t.last) / 1000);
    t.last = now;
    const dt = rdt * st.shared.speed;
    t.time += dt;
    const pal = this.resolvePalette(t.def, st);
    t.inst!.setPalette?.(pal);
    const params: Record<string, number> = {};
    for (const c of t.def.controls) params[c.id] = st.params[c.id] ?? c.default;
    const fr: Frame = {
      time: t.time, dt, realDt: rdt, audio: this.features(), listening: true, shared: st.shared, params,
      palette: pal, motion: 1, width: W, height: H, aspect: W / H,
    };
    t.inst!.render(fr, t.out!);
    this.fin!.run(t.out!, null, 0, t.def.finish, null, now / 1000, 1, 0);
    t.ctx2d.drawImage(this.canvas, 0, 0);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.io.disconnect();
    for (const t of this.tiles) {
      t.inst?.dispose();
      t.out?.dispose();
      for (const p of t.progs) p.dispose();
    }
    this.fin?.dispose();
    for (const p of this.finProgs) p.dispose();
    this.caps?.lose?.loseContext();
    this.tiles = [];
    this.gl = null;
  }
}
