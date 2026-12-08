// Chord recognition from the magnitude spectrum: build a 12-bin chromagram (energy per pitch class)
// and compare it against chord templates. Pure functions, testable in Node.
import { QUALITIES, pcName, getA4 } from '../music/theory.js';
import { CHORDS, chordPcs } from '../music/chords.js';

/**
 * @param {Float32Array} db spectrum in dB (AnalyserNode.getFloatFrequencyData)
 * @returns {Float32Array} 12 values, normalised so the strongest pitch class = 1
 */
export function chromaFromSpectrum(db, sampleRate, fftSize, { fmin = 75, fmax = 540, range = 45 } = {}) {
  const chroma = new Float32Array(12);
  const binHz = sampleRate / fftSize;
  const k0 = Math.max(2, Math.ceil(fmin / binHz));
  const k1 = Math.min(db.length - 2, Math.floor(fmax / binHz));
  let top = -Infinity;
  for (let k = k0; k <= k1; k++) if (db[k] > top) top = db[k];
  const floor = top - range;
  const a4 = getA4();
  // 1. Strong local peaks, with parabolic refinement of their frequency
  const peaks = [];
  for (let k = k0; k <= k1; k++) {
    const v = db[k];
    if (v < floor || v < db[k - 1] || v < db[k + 1]) continue;
    const a = db[k - 1], c = db[k + 1];
    const denom = a - 2 * v + c;
    const off = denom < 0 ? (0.5 * (a - c)) / denom : 0;
    peaks.push({ f: (k + off) * binHz, e: Math.pow(10, v / 10) });
  }
  // 2. Discount overtones that land on *other* pitch classes: the 3rd harmonic (a fifth up) a bit,
  //    the 5th and 7th (a major third / minor seventh up) a lot – otherwise a low E string adds a
  //    G# that turns Em into E major.
  const weights = peaks.map(() => 1);
  for (let i = 0; i < peaks.length; i++) {
    for (let j = 0; j < i; j++) {
      const r = peaks[i].f / peaks[j].f;
      for (const [h, w] of [[3, 0.5], [5, 0.15], [7, 0.15]]) {
        if (Math.abs(r / h - 1) < 0.02) weights[i] = Math.min(weights[i], w);
      }
    }
  }
  // 3. Fold into 12 pitch classes
  peaks.forEach((p, i) => {
    const pc = ((Math.round(69 + 12 * Math.log2(p.f / a4)) % 12) + 12) % 12;
    chroma[pc] += p.e * weights[i];
  });
  let max = 0;
  for (let i = 0; i < 12; i++) {
    chroma[i] = Math.sqrt(chroma[i]);
    if (chroma[i] > max) max = chroma[i];
  }
  if (max > 0) for (let i = 0; i < 12; i++) chroma[i] /= max;
  return chroma;
}

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < 12; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

function template(pcs) {
  const t = new Float32Array(12);
  for (const p of pcs) t[p] = 1;
  return t;
}

/** Rank every chord (12 roots × qualities) by similarity to the chromagram. */
export function rankChords(chroma, qualities = ['', 'm', '7']) {
  const out = [];
  for (let r = 0; r < 12; r++) {
    for (const q of qualities) {
      const pcs = QUALITIES[q].tones.map((t) => (r + t) % 12);
      out.push({ name: pcName(r) + q, root: r, q, score: cosine(chroma, template(pcs)) });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

/**
 * Judge a strum against a target chord from the library.
 * @returns {{pass:boolean, match:number, detected:string, missing:number[], extra:number[], ranked:object[]}}
 */
export function judgeChord(chroma, chordName) {
  const target = CHORDS[chordName];
  const pcs = chordPcs(chordName);
  const qualities = Array.from(new Set(['', 'm', '7', target.q]));
  const ranked = rankChords(chroma, qualities);
  const score = cosine(chroma, template(pcs));
  const missing = pcs.filter((p) => chroma[p] < 0.12);
  const extra = [];
  for (let p = 0; p < 12; p++) if (!pcs.includes(p) && chroma[p] > 0.55) extra.push(p);
  const targetLabel = pcName(target.root) + target.q;
  const rank = ranked.findIndex((r) => r.name === targetLabel);
  const pass = score >= 0.8 && missing.length === 0 && (rank === 0 || score >= ranked[0].score - 0.03);
  const match = Math.round(Math.max(0, Math.min(1, (score - 0.55) / 0.4)) * 100);
  return { pass, match, score, detected: ranked[0].name, missing, extra, ranked };
}
