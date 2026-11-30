// The conductor decides what the artwork "hears". Live features when music
// plays; a slow generative score in Ambient mode or when nothing is playing,
// cross-blended so the artwork never snaps between the two.

import { emptyFeatures, env, type AudioFeatures } from './features';
import { noise1, Rng } from '../lib/rng';

export class AmbientScore {
  f = emptyFeatures();
  private t = Math.random() * 1000;
  private nextOnset = 1.5;
  private nextBig = 30;
  private rng = new Rng();
  update(dt: number) {
    const f = this.f;
    this.t += dt;
    const t = this.t;
    // slow breathing: phrases of ~20–40 s
    const breath = noise1(t / 23, 1) * 0.6 + noise1(t / 7, 2) * 0.4;
    f.energySlow = env(f.energySlow, 0.18 + 0.38 * breath, dt, 2, 2);
    f.energyFast = env(f.energyFast, f.energySlow * (0.7 + 0.5 * noise1(t / 1.7, 3)), dt, 0.3, 0.8);
    f.level = f.energyFast;
    for (let b = 0; b < 6; b++) f.bands[b] = env(f.bands[b], f.energySlow * (0.5 + 0.5 * noise1(t / (3 + b), 10 + b)), dt, 0.5, 1);
    f.centroid = env(f.centroid, noise1(t / 31, 4), dt, 3, 3);
    f.silence = 0;
    f.tempo = 0;
    f.tempoConfidence = 0;
    f.beat = false;
    f.onset = false;
    f.bigMoment = false;
    f.active = true;
    this.nextOnset -= dt;
    if (this.nextOnset <= 0) {
      f.onset = true;
      f.onsetStrength = 0.15 + 0.45 * this.rng.next() * (0.5 + f.energySlow);
      f.onsetEnv = Math.max(f.onsetEnv, 0.3 + 0.5 * f.onsetStrength);
      this.nextOnset = this.rng.range(1.4, 4.2) * (1.2 - f.energySlow * 0.6);
    }
    this.nextBig -= dt;
    if (this.nextBig <= 0) {
      f.bigMoment = true;
      this.nextBig = this.rng.range(40, 80);
    }
    f.onsetEnv *= Math.exp(-dt / 0.5);
  }
}

export class Conductor {
  out = emptyFeatures();
  ambient = new AmbientScore();
  /** 0 = live audio, 1 = ambient score. */
  weight = 1;
  private noSignal = 0;

  update(live: AudioFeatures, ambientMode: boolean, dt: number) {
    this.ambient.update(dt);
    const hasMusic = live.active && live.silence < 0.6;
    this.noSignal = hasMusic ? 0 : this.noSignal + dt;
    // in Listen mode, fall back to the ambient score only after a long silence
    const want = ambientMode ? 1 : !live.active ? 1 : this.noSignal > 8 ? 0.85 : 0;
    this.weight = env(this.weight, want, dt, 1.5, 0.6);
    const w = this.weight;
    const a = this.ambient.f, o = this.out;
    const mixv = (x: number, y: number) => x + (y - x) * w;
    for (let b = 0; b < 6; b++) o.bands[b] = mixv(live.bands[b], a.bands[b]);
    o.level = mixv(live.level, a.level);
    o.energyFast = mixv(live.energyFast, a.energyFast);
    o.energySlow = mixv(live.energySlow, a.energySlow);
    o.centroid = mixv(live.centroid, a.centroid);
    o.onsetEnv = mixv(live.onsetEnv, a.onsetEnv);
    o.silence = mixv(live.silence, 0);
    const src = w < 0.5 ? live : a;
    o.onset = src.onset;
    o.onsetStrength = src.onsetStrength;
    o.bigMoment = src.bigMoment;
    o.tempo = w < 0.5 ? live.tempo : 0;
    o.tempoConfidence = w < 0.5 ? live.tempoConfidence : 0;
    o.beatPhase = live.beatPhase;
    o.beat = w < 0.5 && live.beat;
    o.active = live.active;
  }
}
