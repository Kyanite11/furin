// Musical feature extraction. Everything is normalised to the recent dynamics
// of the programme so a Satie piano and a club track both use the full range.
// See RESEARCH.md §5 ("the dancer principle").

export interface AudioFeatures {
  /** 6 bands: sub, bass, low-mid, mid, high-mid, air. 0..1, auto-gained, lightly smoothed. */
  bands: Float32Array;
  /** Loudness relative to the piece's recent dynamics. */
  level: number;
  /** Gesture envelope (attack ~70 ms, release ~450 ms). */
  energyFast: number;
  /** Phrase envelope (attack ~1.2 s, release ~3.5 s). */
  energySlow: number;
  /** True for the frame a new note/hit is detected. */
  onset: boolean;
  /** How far over the adaptive threshold the last onset was, 0..1. */
  onsetStrength: number;
  /** Decaying trace of recent onsets, for smooth use. */
  onsetEnv: number;
  /** A top-10 % onset, rate-limited to one every few seconds. */
  bigMoment: boolean;
  /** Spectral brightness 0..1, against its own running range. */
  centroid: number;
  /** Estimated tempo in BPM (0 when unknown). */
  tempo: number;
  /** Confidence of the tempo estimate 0..1. */
  tempoConfidence: number;
  /** Phase within the current beat 0..1. */
  beatPhase: number;
  /** True for the frame a beat lands (only with a confident tempo). */
  beat: boolean;
  /** 0 = music, 1 = silence (smoothed). */
  silence: number;
  /** Is any input feeding us data at all? */
  active: boolean;
}

export function emptyFeatures(): AudioFeatures {
  return {
    bands: new Float32Array(6), level: 0, energyFast: 0, energySlow: 0, onset: false,
    onsetStrength: 0, onsetEnv: 0, bigMoment: false, centroid: 0.5, tempo: 0,
    tempoConfidence: 0, beatPhase: 0, beat: false, silence: 1, active: false,
  };
}

const BAND_EDGES = [20, 60, 250, 500, 2000, 6000, 16000];

/** One-pole envelope with separate attack and release (seconds). */
export function env(cur: number, target: number, dt: number, atk: number, rel: number) {
  const tau = target > cur ? atk : rel;
  return cur + (target - cur) * (1 - Math.exp(-dt / Math.max(tau, 1e-4)));
}

/** Tracks a signal's recent range in dB: fast up / slow down for the peak, slow up / fast down for the floor. */
class RangeTracker {
  hi: number;
  lo: number;
  constructor(init: number, public minRange: number) { this.hi = init + minRange; this.lo = init; }
  update(x: number, dt: number, hiRel = 7, loRise = 10) {
    this.hi = x > this.hi ? env(this.hi, x, dt, 0.25, 0.25) : env(this.hi, x, dt, hiRel, hiRel);
    this.lo = x < this.lo ? env(this.lo, x, dt, 0.4, 0.4) : env(this.lo, x, dt, loRise, loRise);
    if (this.hi < this.lo + this.minRange) this.hi = this.lo + this.minRange;
  }
  norm(x: number) { return Math.min(1, Math.max(0, (x - this.lo) / (this.hi - this.lo))); }
}

export interface ExtractorOptions {
  /** 'line' for files/tab/system, 'mic' for room input (higher floor, slower gain). */
  kind: 'line' | 'mic';
  /** 0..1, user Sensitivity control (0.5 = default). */
  sensitivity: number;
}

export class FeatureExtractor {
  f = emptyFeatures();
  private bandRange = BAND_EDGES.slice(0, 6).map(() => new RangeTracker(-70, 24));
  private levelRange = new RangeTracker(-70, 24);
  private centroidLo = 0.35;
  private centroidHi = 0.65;
  private prevLog: Float32Array | null = null;
  private fluxHist: number[] = [];
  private lastOnset = -10;
  private lastBig = -10;
  private strengthHist: { t: number; s: number }[] = [];
  private onsetSeries = new Float32Array(512); // flux resampled at 50 Hz (~10 s)
  private seriesPos = 0;
  private seriesAcc = 0;
  private seriesTime = 0;
  private tempoTimer = 0;
  private quietTime = 0;
  private time = 0;
  onsetCount = 0;
  opts: ExtractorOptions = { kind: 'line', sensitivity: 0.5 };

  reset() {
    const o = this.opts;
    const fresh = new FeatureExtractor();
    Object.assign(this, fresh);
    this.opts = o;
  }

  /**
   * @param mags linear magnitudes per bin (0..~1)
   * @param binHz frequency width of one bin, or 0 for log-spaced external bins (Wallpaper Engine).
   */
  process(mags: Float32Array, binHz: number, dt: number) {
    const f = this.f;
    this.time += dt;
    const n = mags.length;
    const mic = this.opts.kind === 'mic';
    const sens = this.opts.sensitivity;
    // sensitivity widens/narrows the dynamic window the auto-gain maps to 0..1
    const minRange = (mic ? 30 : 22) - (sens - 0.5) * 16;
    const floorDb = (mic ? -58 : -80) + (0.5 - sens) * 12;

    // --- bands (power → dB) ---
    let totalPow = 0;
    let wsum = 0, fsum = 0;
    for (let b = 0; b < 6; b++) {
      let lo: number, hi: number;
      if (binHz > 0) {
        lo = Math.max(1, Math.floor(BAND_EDGES[b] / binHz));
        hi = Math.min(n - 1, Math.max(lo + 1, Math.floor(BAND_EDGES[b + 1] / binHz)));
      } else {
        // log-spaced external bins: split evenly in log space
        lo = Math.floor((b / 6) * n);
        hi = Math.max(lo + 1, Math.floor(((b + 1) / 6) * n));
      }
      let p = 0;
      for (let i = lo; i < hi; i++) p += mags[i] * mags[i];
      totalPow += p;
      const db = 10 * Math.log10(p / (hi - lo) + 1e-12);
      const r = this.bandRange[b];
      r.minRange = minRange;
      r.update(Math.max(db, floorDb), dt, mic ? 10 : 7);
      const v = r.norm(db);
      f.bands[b] = env(f.bands[b], v, dt, 0.05, 0.25);
    }
    // spectral centroid on a log-frequency axis
    for (let i = 1; i < n; i++) {
      const m = mags[i];
      const pos = binHz > 0 ? Math.log2((i * binHz) / 40) / Math.log2(16000 / 40) : i / n;
      wsum += m;
      fsum += m * pos;
    }

    // total power in the 20 Hz–16 kHz range (a sum, so sparse spectra like solo piano still read loud)
    const totalDb = 10 * Math.log10(totalPow + 1e-12);
    this.levelRange.minRange = minRange;
    this.levelRange.update(Math.max(totalDb, floorDb), dt, mic ? 10 : 7);
    const level = this.levelRange.norm(totalDb);
    f.level = level;
    f.energyFast = env(f.energyFast, level, dt, 0.07, 0.45);
    f.energySlow = env(f.energySlow, level, dt, 1.2, 3.5);

    // --- silence ---
    const silentNow = mic ? totalDb < Math.max(floorDb, this.levelRange.lo + 4) : totalDb < floorDb + 4 || wsum < 1e-4;
    this.quietTime = silentNow ? this.quietTime + dt : 0;
    f.silence = env(f.silence, this.quietTime > 1.2 ? 1 : 0, dt, 0.6, 1.5);
    f.active = true;

    // --- centroid ---
    if (wsum > 1e-4) {
      const c = fsum / wsum;
      this.centroidLo = c < this.centroidLo ? env(this.centroidLo, c, dt, 0.5, 0.5) : env(this.centroidLo, c, dt, 20, 20);
      this.centroidHi = c > this.centroidHi ? env(this.centroidHi, c, dt, 0.5, 0.5) : env(this.centroidHi, c, dt, 20, 20);
      const span = Math.max(0.08, this.centroidHi - this.centroidLo);
      const cn = Math.min(1, Math.max(0, (c - this.centroidLo) / span));
      f.centroid = env(f.centroid, cn, dt, 0.25, 0.8);
    }

    // --- spectral flux on log-compressed magnitudes ---
    if (!this.prevLog || this.prevLog.length !== n) this.prevLog = new Float32Array(n);
    const prev = this.prevLog;
    const top = binHz > 0 ? Math.min(n, Math.floor(12000 / binHz)) : n;
    // normalise magnitudes by the level window so flux is loudness independent
    const g = Math.pow(10, -this.levelRange.hi / 20);
    let flux = 0;
    for (let i = 1; i < top; i++) {
      const lm = Math.log1p(40 * mags[i] * g);
      const d = lm - prev[i];
      if (d > 0) flux += d;
      prev[i] = lm;
    }
    flux /= top;

    const hist = this.fluxHist;
    hist.push(flux);
    if (hist.length > 30) hist.shift();
    let mean = 0;
    for (const x of hist) mean += x;
    mean /= hist.length;
    const thr = mean * 1.45 + 0.004 + (mic ? 0.004 : 0);
    f.onset = false;
    f.bigMoment = false;
    const gap = this.time - this.lastOnset;
    if (!silentNow && flux > thr && gap > 0.12 && level > 0.08) {
      const strength = Math.min(1, (flux - thr) / (thr + 1e-6));
      f.onset = true;
      this.onsetCount++;
      f.onsetStrength = strength;
      this.lastOnset = this.time;
      f.onsetEnv = Math.max(f.onsetEnv, 0.35 + 0.65 * strength);
      // big moments: top decile of the last 20 s, plus enough energy
      const sh = this.strengthHist;
      sh.push({ t: this.time, s: strength * (0.5 + f.energyFast) });
      while (sh.length && this.time - sh[0].t > 20) sh.shift();
      if (sh.length >= 8 && this.time - this.lastBig > 4) {
        const sorted = sh.map((x) => x.s).sort((a, b) => a - b);
        const p90 = sorted[Math.floor(sorted.length * 0.9)];
        if (strength * (0.5 + f.energyFast) >= p90 && f.energyFast > 0.45) {
          f.bigMoment = true;
          this.lastBig = this.time;
        }
      }
      // phase-lock the beat to onsets close to the predicted beat
      if (f.tempoConfidence > 0.25) {
        const ph = f.beatPhase;
        const err = ph > 0.5 ? ph - 1 : ph;
        if (Math.abs(err) < 0.2) f.beatPhase -= err * 0.35;
      }
    }
    f.onsetEnv *= Math.exp(-dt / 0.35);

    // --- tempo: autocorrelation of the onset series at 50 Hz ---
    this.seriesAcc += flux;
    this.seriesTime += dt;
    while (this.seriesTime >= 0.02) {
      this.onsetSeries[this.seriesPos] = Math.max(0, flux - mean);
      this.seriesPos = (this.seriesPos + 1) % this.onsetSeries.length;
      this.seriesTime -= 0.02;
      this.seriesAcc = 0;
    }
    this.tempoTimer += dt;
    if (this.tempoTimer > 0.75) {
      this.tempoTimer = 0;
      this.estimateTempo();
    }
    f.beat = false;
    if (f.tempo > 0) {
      f.beatPhase += (dt * f.tempo) / 60;
      if (f.beatPhase >= 1) {
        f.beatPhase -= Math.floor(f.beatPhase);
        f.beat = f.tempoConfidence > 0.3 && !silentNow;
      }
      if (f.beatPhase < 0) f.beatPhase += 1;
    }
  }

  private estimateTempo() {
    const s = this.onsetSeries;
    const N = s.length;
    const pos = this.seriesPos;
    const at = (k: number) => s[(pos + k) % N];
    let e0 = 0;
    for (let k = 0; k < N; k++) e0 += at(k) * at(k);
    if (e0 < 1e-7) {
      this.f.tempoConfidence = env(this.f.tempoConfidence, 0, 0.75, 2, 2);
      return;
    }
    // lags for 60..180 BPM at 50 Hz: 50..16.7 samples
    let best = 0, bestLag = 0;
    for (let lag = 16; lag <= 50; lag++) {
      let acc = 0;
      for (let k = lag; k < N; k++) acc += at(k) * at(k - lag);
      // also reward the double lag (metrical consistency)
      if (lag * 2 < N) for (let k = lag * 2; k < N; k += 2) acc += 0.5 * at(k) * at(k - lag * 2);
      const bpm = 3000 / lag;
      const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 110) / 0.9, 2)); // prefer ~110 BPM
      const v = (acc / e0) * w;
      if (v > best) { best = v; bestLag = lag; }
    }
    const conf = Math.min(1, best * 1.6);
    const bpm = 3000 / bestLag;
    const f = this.f;
    f.tempoConfidence = env(f.tempoConfidence, conf, 0.75, 1.5, 3);
    if (conf > 0.15) f.tempo = f.tempo > 0 ? f.tempo + (bpm - f.tempo) * 0.3 : bpm;
  }

  /** Called when there is no input: decay gracefully toward silence. */
  idle(dt: number) {
    const f = this.f;
    f.active = false;
    f.onset = false;
    f.bigMoment = false;
    f.beat = false;
    for (let b = 0; b < 6; b++) f.bands[b] = env(f.bands[b], 0, dt, 0.1, 0.6);
    f.level = 0;
    f.energyFast = env(f.energyFast, 0, dt, 0.1, 0.6);
    f.energySlow = env(f.energySlow, 0, dt, 1, 3);
    f.onsetEnv *= Math.exp(-dt / 0.35);
    f.silence = env(f.silence, 1, dt, 0.6, 0.6);
  }
}
