// YIN pitch detector (de Cheveigné & Kawahara, 2002), tuned for guitar (≈60 Hz – 1500 Hz).
// Returns the frequency plus a confidence value (1 - aperiodicity): clean, ringing notes score
// close to 1, buzzing or muted notes score lower. Pure JS, no browser APIs.

export class Yin {
  constructor(sampleRate, bufferSize, { minFreq = 60, maxFreq = 1500, threshold = 0.12 } = {}) {
    this.sr = sampleRate;
    this.tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
    this.tauMax = Math.min(Math.floor(sampleRate / minFreq), Math.floor(bufferSize / 2));
    this.window = bufferSize - this.tauMax;
    this.threshold = threshold;
    this.d = new Float32Array(this.tauMax + 2);
  }

  /** @param {Float32Array} buf time-domain samples @returns {{freq:number, confidence:number}|null} */
  detect(buf) {
    const { tauMin, tauMax, window: W, d } = this;
    // 1. Difference function
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      let sum = 0;
      for (let j = 0; j < W; j++) {
        const diff = buf[j] - buf[j + tau];
        sum += diff * diff;
      }
      d[tau] = sum;
    }
    // 2. Cumulative mean normalized difference (in place)
    d[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      running += d[tau];
      d[tau] = running > 0 ? (d[tau] * tau) / running : 1;
    }
    // 3. Absolute threshold: first dip below the threshold, then walk to its local minimum
    let tau = -1;
    for (let t = tauMin; t <= tauMax; t++) {
      if (d[t] < this.threshold) {
        while (t + 1 <= tauMax && d[t + 1] < d[t]) t++;
        tau = t;
        break;
      }
    }
    if (tau < 0) {
      // No clear dip: fall back to the global minimum, but give up on very noisy signals.
      let best = Infinity;
      for (let t = tauMin; t <= tauMax; t++) if (d[t] < best) { best = d[t]; tau = t; }
      if (best > 0.4) return null;
    }
    // 4. Parabolic interpolation for sub-sample accuracy
    let refined = tau;
    if (tau > 1 && tau <= tauMax) {
      const s0 = d[tau - 1], s1 = d[tau], s2 = d[tau + 1];
      const a = s0 - 2 * s1 + s2;
      if (a > 0) refined = tau + (0.5 * (s0 - s2)) / a;
    }
    return { freq: this.sr / refined, confidence: Math.max(0, 1 - d[tau]) };
  }
}
