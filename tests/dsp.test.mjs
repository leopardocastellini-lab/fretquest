// DSP sanity tests: run with `npm test` (or `node tests/dsp.test.mjs`).
// Synthesises plucked strings (clean, muted, buzzy, out of tune, chords) and checks that the
// pitch detector, the clean-note grader and the chord recogniser react the way the app expects.
import { karplusStrong } from '../js/audio/ks.js';
import { Yin } from '../js/audio/pitch.js';
import { chromaFromSpectrum, judgeChord } from '../js/audio/chroma.js';
import { analyzeNote } from '../js/audio/analysis.js';
import { describeFreq, midiToFreq, midiName, pcName } from '../js/music/theory.js';
import { CHORDS, chordMidis } from '../js/music/chords.js';

const SR = 48000, HOP = 800, PITCH_N = 2048, SPEC_N = 16384;
let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? '  ok ' : ' FAIL'}  ${msg}`); if (!cond) failures++; };

// Deterministic noise so results are repeatable
let seed = 12345;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const noise = () => rand() * 2 - 1;

// ---- FFT + AnalyserNode-like spectrum (Blackman window, dB of |X|/N) ----
function fftMag(input) {
  const n = input.length, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a0 = 0.42, a1 = 0.5, a2 = 0.08;
    re[i] = input[i] * (a0 - a1 * Math.cos((2 * Math.PI * i) / n) + a2 * Math.cos((4 * Math.PI * i) / n));
  }
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  const out = new Float32Array(n / 2);
  for (let k = 0; k < n / 2; k++) out[k] = 20 * Math.log10(Math.hypot(re[k], im[k]) / n + 1e-12);
  return out;
}
const hfRatio = (db) => {
  const binHz = SR / SPEC_N; let lo = 0, hi = 0;
  for (let k = Math.floor(70 / binHz); k < Math.floor(3000 / binHz); k++) lo += 10 ** (db[k] / 10);
  for (let k = Math.floor(3000 / binHz); k < Math.floor(8000 / binHz); k++) hi += 10 ** (db[k] / 10);
  return hi / (lo + hi);
};

// ---- Signals ----
function note(midi, { cents = 0, decay = 2.5, dur = 2.4, amp = 0.3 } = {}) {
  const f = midiToFreq(midi) * 2 ** (cents / 1200);
  const x = karplusStrong(SR, f, { dur, decay, rand });
  return x.map((v) => v * amp);
}
function mix(len, parts) {
  const out = new Float32Array(len);
  for (const { sig, at } of parts) for (let i = 0; i < sig.length && i + at < len; i++) out[i + at] += sig[i];
  return out;
}
function withPadding(sig, pre = 0.3) {
  const n = Math.floor(pre * SR);
  const out = new Float32Array(sig.length + n);
  out.set(sig, n);
  for (let i = 0; i < out.length; i++) out[i] += 0.0006 * noise(); // ≈ -65 dB mic hiss
  return { sig: out, start: n };
}
function buzzy(sig) {
  let env = 0;
  return sig.map((v) => {
    env = Math.max(Math.abs(v), env * 0.999);
    const c = 0.6 * env;
    const clipped = Math.abs(v) > c ? Math.sign(v) * (c + 0.2 * (Math.abs(v) - c)) : v;
    return clipped + 0.35 * env * noise();
  });
}

// ---- Frame simulation (what engine.js produces at ~60 fps) ----
function framesFor(sig, start, withSpectrum = true) {
  const yin = new Yin(SR, PITCH_N);
  const frames = [];
  for (let end = start + HOP; end < sig.length; end += HOP) {
    const buf = sig.subarray(end - PITCH_N, end);
    let s = 0;
    for (const v of buf) s += v * v;
    const db = 10 * Math.log10(s / buf.length + 1e-12);
    const loud = db > -53;
    const dt = (end - start) / SR;
    let midiF = null, conf = 0;
    if (loud) {
      const r = yin.detect(buf);
      if (r) { midiF = describeFreq(r.freq).midiFloat; conf = r.confidence; }
    }
    let hf = null;
    if (withSpectrum && loud && dt >= 0.06 && dt <= 0.6 && end >= SPEC_N) hf = hfRatio(fftMag(sig.subarray(end - SPEC_N, end)));
    frames.push({ dt, db, loud, midiF, conf, hf });
    if (frames.length > 3 && frames.slice(-4).every((f) => !f.loud)) break;
    if (dt > 2.2) break;
  }
  return frames;
}

// ---------------------------------------------------------------------------
console.log('\nPitch detection (open strings and fretted notes)');
for (const m of [40, 45, 50, 55, 59, 64, 43, 48, 57, 69, 76, 81]) {
  const sig = note(m, { dur: 0.6 });
  const r = new Yin(SR, PITCH_N).detect(sig.subarray(9600, 9600 + PITCH_N));
  const d = r && describeFreq(r.freq);
  check(d && d.midi === m && Math.abs(d.cents) < 3, `${midiName(m)} → ${d ? `${d.name}${d.octave} ${d.cents.toFixed(1)}¢ conf ${r.confidence.toFixed(3)}` : 'none'}`);
}

console.log('\nClean-note grading');
const grade = (label, sig, opts = {}) => {
  const { sig: s, start } = withPadding(sig);
  const frames = framesFor(s, start);
  const reason = frames[frames.length - 1].loud ? 'capped' : 'decay';
  const r = analyzeNote(frames, { targetSustain: 1.2, reason, ...opts });
  console.log(`       ${label.padEnd(22)} score ${String(r.score).padStart(3)}  ${r.grade.label.padEnd(13)} tone ${r.scores.tone} sustain ${r.scores.sustain} tune ${r.scores.tune} stab ${r.scores.stability}  cents ${r.cents ?? '-'}  hf ${r.hf?.toFixed(3) ?? '-'}`);
  return r;
};
const clean = grade('clean G3', note(55));
const dead = grade('muted / dead G3', note(55, { decay: 0.12 }));
const buzz = grade('buzzing G3', buzzy(note(55)));
const sharp = grade('sharp +22¢ G3', note(55, { cents: 22 }));
const wrong = grade('wrong note (A3 for G3)', note(57), { target: 55 });
check(clean.score >= 85, `clean note scores high (${clean.score})`);
check(dead.score < 50, `muted note scores low (${dead.score})`);
check(buzz.score < clean.score - 15 && buzz.tips.some((t) => t.includes('Buzz')), `buzzing note is penalised and gets the buzz tip (${buzz.score})`);
check(sharp.cents > 15 && sharp.tips.some((t) => t.includes('sharp')), `sharp note detected (${sharp.cents}¢)`);
check(wrong.match === false && wrong.score <= 40, 'wrong note flagged');

console.log('\nChord recognition (strummed open chords)');
function chordSignal(name, { skipString = -1 } = {}) {
  const c = CHORDS[name];
  const parts = [];
  let i = 0;
  c.frets.forEach((f, s) => {
    if (f < 0 || s === skipString) return;
    parts.push({ sig: note([40, 45, 50, 55, 59, 64][s] + f, { amp: 0.15, dur: 1.2 }), at: Math.floor(i++ * 0.015 * SR) });
  });
  return withPadding(mix(Math.floor(1.3 * SR), parts));
}
function chromaFor(name, opts) {
  const { sig, start } = chordSignal(name, opts);
  const acc = new Float32Array(12);
  for (let t = 0.1; t <= 0.45; t += 0.05) {
    const end = start + Math.floor(t * SR);
    const c = chromaFromSpectrum(fftMag(sig.subarray(end - SPEC_N, end)), SR, SPEC_N);
    for (let k = 0; k < 12; k++) acc[k] += c[k];
  }
  const max = Math.max(...acc);
  return acc.map((v) => v / max);
}
const show = (ch) => [...ch].map((v, p) => (v > 0.08 ? `${pcName(p)}:${v.toFixed(2)}` : '')).filter(Boolean).join(' ');
for (const name of ['Em', 'E', 'Am', 'A', 'D', 'Dm', 'C', 'G', 'E7', 'G7']) {
  const ch = chromaFor(name);
  const j = judgeChord(ch, name);
  if (!j.pass) console.log(`       chroma ${show(ch)} | missing [${j.missing.map((p) => pcName(p))}] extra [${j.extra.map((p) => pcName(p))}] top ${j.ranked.slice(0, 3).map((r) => `${r.name}:${r.score.toFixed(3)}`).join(' ')}`);
  check(j.pass, `${name.padEnd(4)} → detected ${j.detected.padEnd(4)} match ${j.match}%  pass=${j.pass}`);
}
// Cross-check: strumming E while the target is Em must fail
const wrongChord = judgeChord(chromaFor('E'), 'Em');
check(!wrongChord.pass, `E played, Em expected → rejected (detected ${wrongChord.detected})`);
// A muted string that carries a chord tone
const mutedG = judgeChord(chromaFor('Em', { skipString: 3 }), 'Em');
console.log(`       Em with G string muted → pass=${mutedG.pass} missing=[${mutedG.missing.map((p) => pcName(p))}] match ${mutedG.match}%`);
check(!mutedG.pass, 'Em with its only G string muted is not accepted');

console.log(failures ? `\n${failures} check(s) failed\n` : '\nAll checks passed\n');
process.exit(failures ? 1 : 0);
