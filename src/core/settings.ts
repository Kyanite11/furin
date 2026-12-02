// Per-artwork settings, remembered locally. Shared controls are per artwork too,
// because "Lively" means something different for ink than for a flock.

import type { ArtworkDef } from '../art/types';
import { DEFAULT_SHARED, type ArtSettings } from './stage';

const KEY = 'furin.settings.v1';

export class Settings {
  private all: Record<string, ArtSettings> = {};
  private defs = new Map<string, ArtworkDef>();
  constructor(defs: ArtworkDef[]) {
    for (const d of defs) this.defs.set(d.id, d);
    try { this.all = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { this.all = {}; }
    // One-time migration: ensure Fluid starts on dark Nebula if old Round 7 cached 'ink' default
    if (!prefs.get('migrated.fluidDark', false)) {
      if (this.all.fluid && this.all.fluid.palette === 'ink' && this.all.fluid.variant === undefined) {
        this.all.fluid.palette = 'night';
        this.save();
      }
      prefs.set('migrated.fluidDark', true);
    }
    // One-time (round 13): Slinky's default became the Helix coil; move saved Slinky settings there once
    if (!prefs.get('migrated.slinkyHelix', false)) {
      const s = this.all.slinky;
      if (s) { s.params = { ...s.params, path: 2, shape: 2, size: 0.6, speed: 0.55 }; s.palette = 'cream'; s.variant = 0; this.save(); }
      prefs.set('migrated.slinkyHelix', true);
    }
    // One-time (round 14): Orb opens on the Spiral shell; Singularity's zoom range was remapped (start pulled back)
    if (!prefs.get('migrated.r14', false)) {
      const o = this.all.orb;
      if (o) { o.params = { ...o.params, form: 2, size: 0.95, trail: 0.5 }; o.palette = 'orchid'; o.variant = 0; }
      const g = this.all.singularity;
      if (g?.params) g.params.zoom = 0.35;
      if (o || g) this.save();
      prefs.set('migrated.r14', true);
    }
  }
  defaults(id: string): ArtSettings {
    const d = this.defs.get(id);
    const params: Record<string, number> = {};
    for (const c of d?.controls ?? []) params[c.id] = c.default;
    const palette = d?.palettes[0]?.id ?? '';
    // when the shipped settings are exactly the first variant, say so in Tune
    const v = d?.variants?.[0];
    const isFirst = !!v && !v.shared && (v.palette ?? palette) === palette && Object.entries(v.params ?? {}).every(([k, x]) => params[k] === x);
    return { palette, params, shared: { ...DEFAULT_SHARED }, ...(isFirst ? { variant: 0 } : {}) };
  }
  get(id: string): ArtSettings {
    let s = this.all[id];
    if (!s) { s = this.defaults(id); this.all[id] = s; }
    s.shared = { ...DEFAULT_SHARED, ...s.shared };
    return s;
  }
  set(id: string, s: ArtSettings) { this.all[id] = s; this.save(); }
  private saveTimer = 0;
  save() {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(this.all)); } catch {} }, 250);
  }
}

export const prefs = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('furin.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('furin.' + k, JSON.stringify(v)); } catch {} },
};
