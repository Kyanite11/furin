// The conductor decides what the artwork "hears". Live features when music
// plays; a slow generative score in Ambient mode or when nothing is playing,
// cross-blended so the artwork never snaps between the two.

import { emptyFeatures, env, SPEC_N, WAVE_N, type AudioFeatures } from './features';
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
    for (let k = 0; k < SPEC_N; k++) {
      const shape = Math.exp(-Math.pow((k - 6 - 8 * noise1(t / 11, 7)) / 7, 2));
      f.spectrum[k] = env(f.spectrum[k], f.energyFast * (0.25 + 0.75 * shape) * (0.6 + 0.4 * noise1(t / 0.9 + k * 0.37, 20)), dt, 0.15, 0.4);
    }
    // a soft chord for the scopes: three partials drifting in and out
    const amp = 0.15 + 0.35 * f.energyFast;
    const ph = t * 3.1;
    for (let i = 0; i < WAVE_N; i++) {
      const x = i / WAVE_N * 6.2832;
      f.wave[i] = amp * (Math.sin(x * 2 + ph) * 0.6 + Math.sin(x * 3 + ph * 1.5 + noise1(t / 9, 30) * 6) * 0.3 * f.bands[2] * 2 + Math.sin(x * 5 - ph * 0.7) * 0.15);
    }
    f.kick *= Math.exp(-dt / 0.3);
    f.snap *= Math.exp(-dt / 0.2);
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
      if (this.rng.next() < 0.6) f.kick = Math.max(f.kick, 0.25 + 0.4 * f.onsetStrength);
      else f.snap = Math.max(f.snap, 0.25 + 0.4 * f.onsetStrength);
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
  /** How loud the ambient score is: full in Ambient mode, a faint breath at rest. */
  private ambGain = 1;
  /** 1 while music is playing in Listen mode; eases to 0 when it stops. */
  playing = 0;
  private noSignal = 0;

  update(live: AudioFeatures, ambientMode: boolean, dt: number) {
    this.ambient.update(dt);
    const hasMusic = live.active && live.silence < 0.6;
    this.noSignal = hasMusic ? 0 : this.noSignal + dt;
    // Listen mode: live audio, and when nothing plays the work comes to rest
    // (a faint breath, no hits) so pressing play visibly wakes it.
    const resting = !ambientMode && this.noSignal > 0.4;
    const want = ambientMode ? 1 : resting ? 1 : 0;
    this.weight = env(this.weight, want, dt, 0.25, 0.25);
    this.ambGain = env(this.ambGain, ambientMode ? 1 : 0.18, dt, 0.8, 0.8);
    this.playing = env(this.playing, !ambientMode && hasMusic ? 1 : 0, dt, 0.3, 0.8);
    const w = this.weight, g = this.ambGain;
    const a = this.ambient.f, o = this.out;
    const mixv = (x: number, y: number) => x + (y * g - x) * w;
    for (let b = 0; b < 6; b++) o.bands[b] = mixv(live.bands[b], a.bands[b]);
    for (let k = 0; k < SPEC_N; k++) o.spectrum[k] = mixv(live.spectrum[k], a.spectrum[k]);
    o.level = mixv(live.level, a.level);
    o.energyFast = mixv(live.energyFast, a.energyFast);
    o.energySlow = mixv(live.energySlow, a.energySlow);
    o.centroid = live.centroid + (a.centroid - live.centroid) * w;
    o.onsetEnv = mixv(live.onsetEnv, a.onsetEnv);
    o.kick = mixv(live.kick, a.kick);
    for (let i = 0; i < WAVE_N; i++) o.wave[i] = mixv(live.wave[i], a.wave[i]);
    o.snap = mixv(live.snap, a.snap);
    o.silence = live.silence + (resting ? 1 - live.silence : -live.silence) * w;
    const fromAmb = w >= 0.5;
    const src = fromAmb ? a : live;
    const hits = !resting || ambientMode;
    o.onset = hits && src.onset;
    o.onsetStrength = src.onsetStrength * (fromAmb ? g : 1);
    o.bigMoment = hits && ambientMode ? a.bigMoment : !fromAmb && live.bigMoment;
    o.tempo = fromAmb ? 0 : live.tempo;
    o.tempoConfidence = fromAmb ? 0 : live.tempoConfidence;
    o.beatPhase = live.beatPhase;
    o.beat = !fromAmb && live.beat;
    o.active = live.active;
  }
}
