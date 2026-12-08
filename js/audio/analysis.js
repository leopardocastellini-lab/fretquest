// Turns the engine's frame stream into musical events:
//  - NoteTracker: segments single plucked notes and grades how *clean* they were.
//  - StablePitch: fires when a pitch is held steadily (for games and note-finding exercises).
//  - ChordListener: grabs the chromagram right after a strum.
// analyzeNote() is pure so it can be tested in Node with synthetic frames.

import { pcName, octaveOf, pcOf } from '../music/theory.js';

const median = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const std = (a) => {
  if (a.length < 2) return 0;
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length);
};
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const GRADES = [
  { min: 90, label: 'Crystal clear', cls: 'great' },
  { min: 75, label: 'Clean', cls: 'good' },
  { min: 55, label: 'Almost there', cls: 'ok' },
  { min: 35, label: 'Fuzzy', cls: 'meh' },
  { min: 0, label: 'Muted', cls: 'bad' },
];
export const gradeFor = (score) => GRADES.find((g) => score >= g.min);

export const TIPS = {
  dead: 'The note barely rang. Press with the very tip of your finger, arch the knuckle so the finger pad doesn\'t touch the string, and make sure the string is pressed all the way down.',
  short: 'The note died quickly. A neighbouring finger (or your palm) may be lightly touching the string, or you\'re not pressing firmly enough.',
  buzz: 'Buzz or rattle detected. Move your fingertip right behind the fret wire (not on top of it, not in the middle) and press a little more firmly.',
  sharpFretted: 'The note is sharp. If your open strings are in tune, you\'re squeezing too hard or pushing the string sideways. Use just enough pressure.',
  sharpOpen: 'This open string is sharp — time for the tuner.',
  flat: 'The note is flat — your guitar is probably out of tune. Check it with the tuner.',
  wobble: 'The pitch is wobbling. Keep steady pressure and don\'t let the finger slide or bend the string.',
  wrong: 'That wasn\'t the target note — check the string and fret.',
  clean: 'Clean! Good tone and sustain. Now see if you can do it with less pressure.',
};

/**
 * Grade one plucked note.
 * @param {Array<{dt:number, db:number, loud:boolean, midiF:number|null, conf:number, hf:number|null}>} frames
 * @param {{targetSustain?:number, reason?:string, target?:number|null, fretted?:boolean|null}} opts
 */
export function analyzeNote(frames, { targetSustain = 1.2, reason = 'decay', target = null, fretted = null } = {}) {
  const pitched = frames.filter((f) => f.midiF != null && f.conf >= 0.8 && f.dt >= 0.04);
  if (pitched.length < 3) {
    const score = 10;
    return { ok: false, kind: 'dead', score, grade: gradeFor(score), tips: [TIPS.dead], sustain: 0,
      scores: { tone: 0, sustain: 0, tune: 0, stability: 0 }, match: target == null ? null : false };
  }
  // Most common note among confident frames (robust to the odd octave slip)
  const counts = new Map();
  for (const f of pitched) {
    const m = Math.round(f.midiF);
    counts.set(m, (counts.get(m) || 0) + 1);
  }
  let midi = 0, best = -1;
  for (const [m, c] of counts) if (c > best) { best = c; midi = m; }

  const same = pitched.filter((f) => Math.round(f.midiF) === midi);
  const body = same.filter((f) => f.dt >= 0.08 && f.dt <= 1.2);
  const use = body.length >= 3 ? body : same;
  const cents = use.map((f) => (f.midiF - midi) * 100);
  const centsMed = median(cents);
  const centsStd = std(cents);

  // Tone: periodicity confidence while the note is loud (unpitched loud frames count as 0 → buzz/noise)
  const confs = frames.filter((f) => f.loud && f.dt >= 0.05 && f.dt <= 0.7).map((f) => (f.midiF != null ? f.conf : 0));
  const confMed = median(confs.length ? confs : pitched.map((f) => f.conf));
  const hfs = frames.filter((f) => f.hf != null && f.dt >= 0.06 && f.dt <= 0.6).map((f) => f.hf);
  const hf = hfs.length ? median(hfs) : null;

  // Sustain: how long the same pitch kept ringing without a gap > 150 ms
  let sustain = 0, lastGood = null;
  for (const f of frames) {
    const good = f.midiF != null && f.conf >= 0.75 && Math.abs(f.midiF - midi) < 0.6;
    if (good) {
      if (lastGood != null && f.dt - lastGood > 0.15) break;
      lastGood = f.dt;
      sustain = f.dt;
    }
  }
  const lastFrame = frames[frames.length - 1];
  if (reason === 'capped' && lastFrame.loud && lastGood != null && lastFrame.dt - lastGood < 0.15) sustain = Math.max(sustain, targetSustain);

  const confScore = clamp01((confMed - 0.78) / (0.95 - 0.78));
  const hfScore = hf == null ? confScore : clamp01((0.3 - hf) / (0.3 - 0.08));
  const scores = {
    tone: Math.round(100 * (0.75 * confScore + 0.25 * hfScore)),
    sustain: Math.round(100 * clamp01(sustain / targetSustain)),
    tune: Math.round(100 * clamp01(1 - (Math.abs(centsMed) - 5) / 25)),
    stability: Math.round(100 * clamp01(1 - (centsStd - 3) / 12)),
  };
  // A note that dies almost immediately can't be called clean, however accurate its pitch was.
  const ringFactor = 0.4 + 0.6 * clamp01(sustain / (0.5 * targetSustain));
  let score = Math.round(ringFactor * (0.4 * scores.tone + 0.3 * scores.sustain + 0.2 * scores.tune + 0.1 * scores.stability));

  let match = null;
  if (target != null) {
    match = pcOf(midi) === pcOf(target) && Math.abs(midi - target) <= 12; // forgive octave slips
    if (!match) score = Math.min(score, 40);
  }

  const tips = [];
  if (match === false) tips.push(TIPS.wrong);
  if (scores.tone < 60) tips.push(TIPS.buzz);
  if (sustain < 0.5 * targetSustain && reason !== 'restrike') tips.push(TIPS.short);
  if (centsMed > 12) tips.push(fretted === false ? TIPS.sharpOpen : TIPS.sharpFretted);
  if (centsMed < -12) tips.push(TIPS.flat);
  if (centsStd > 9) tips.push(TIPS.wobble);
  if (!tips.length) tips.push(TIPS.clean);

  return {
    ok: true, kind: 'note', midi, name: pcName(midi), octave: octaveOf(midi),
    cents: Math.round(centsMed), wobble: Math.round(centsStd * 10) / 10,
    confidence: confMed, hf, sustain: Math.round(sustain * 100) / 100,
    scores, score, grade: gradeFor(score), tips, match, reason,
  };
}

/** Segments the live frame stream into individual plucked notes and grades each one. */
export class NoteTracker {
  constructor(engine, { onNote, onStart, maxDuration = 2.2, targetSustain = 1.2 } = {}) {
    this.engine = engine;
    this.onNote = onNote;
    this.onStart = onStart;
    this.maxDuration = maxDuration;
    this.targetSustain = targetSustain;
    this.target = null; // MIDI note expected (optional)
    this.fretted = null;
    this.active = null;
    this.needQuiet = false;
    this.idlePitched = 0;
  }

  setTarget(midi, fretted = null) { this.target = midi; this.fretted = fretted; }

  reset() { this.active = null; this.needQuiet = true; }

  push(f) {
    if (f.gap) { this.active = null; this.needQuiet = true; this.idlePitched = 0; return; }
    if (!f.loud) this.needQuiet = false;
    const a = this.active;
    if (a) {
      const dt = (f.t - a.t0) / 1000;
      if (f.onset && dt > 0.15) {
        this.finish('restrike');
        this.begin(f);
        return;
      }
      this.add(f, dt);
      a.quiet = f.loud ? 0 : a.quiet + 1;
      if (a.quiet >= 4) this.finish('decay');
      else if (dt >= this.maxDuration) this.finish('capped');
      else if (a.lastPitched != null && dt - a.lastPitched > 0.3) this.finish('lost');
      else if (a.lastPitched == null && dt > 0.6) this.finish('dead');
      return;
    }
    if (f.onset && f.loud) return this.begin(f);
    if (!this.needQuiet && f.loud && f.pitch && f.pitch.confidence > 0.88) {
      if (++this.idlePitched >= 3) this.begin(f);
    } else this.idlePitched = 0;
  }

  begin(f) {
    this.idlePitched = 0;
    this.active = { t0: f.t, frames: [], quiet: 0, lastPitched: null };
    this.add(f, 0);
    this.onStart?.();
  }

  add(f, dt) {
    const p = f.pitch;
    const hf = dt >= 0.06 && dt <= 0.6 && f.loud ? this.engine.hfRatio() : null;
    const fr = { dt, db: f.db, loud: f.loud, midiF: p ? p.midiFloat : null, conf: p ? p.confidence : 0, hf };
    this.active.frames.push(fr);
    if (p && p.confidence >= 0.8) this.active.lastPitched = dt;
  }

  finish(reason) {
    const a = this.active;
    this.active = null;
    this.needQuiet = reason !== 'restrike' && reason !== 'decay';
    if (!a || a.frames.length < 3) return;
    const report = analyzeNote(a.frames, { targetSustain: this.targetSustain, reason, target: this.target, fretted: this.fretted });
    this.onNote?.(report);
  }
}

/** Fires onStable(midi, frame) once a pitch has been held steadily for holdMs. */
export class StablePitch {
  constructor({ holdMs = 120, minConf = 0.85, onStable } = {}) {
    Object.assign(this, { holdMs, minConf, onStable });
    this.cur = null; this.since = 0; this.fired = false; this.miss = 0;
  }
  reset() { this.cur = null; this.fired = false; }
  push(f) {
    if (f.onset) { this.cur = null; this.fired = false; }
    const p = f.pitch;
    if (!p || p.confidence < this.minConf) {
      if (++this.miss > 4) { this.cur = null; this.fired = false; }
      return;
    }
    this.miss = 0;
    if (p.midi !== this.cur) { this.cur = p.midi; this.since = f.t; this.fired = false; return; }
    if (!this.fired && f.t - this.since >= this.holdMs) {
      this.fired = true;
      this.onStable?.(p.midi, f);
    }
  }
}

/** After each strum, averages the chromagram over a short window and reports it. */
export class ChordListener {
  constructor(engine, { onChroma, from = 0.08, to = 0.45 } = {}) {
    Object.assign(this, { engine, onChroma, from, to });
    this.start = null;
  }
  push(f) {
    if (f.gap) { this.start = null; return; }
    if (f.onset && f.loud) { this.start = f.t; this.acc = new Float32Array(12); this.n = 0; }
    if (this.start == null) return;
    const dt = (f.t - this.start) / 1000;
    if (dt >= this.from && dt <= this.to && f.loud) {
      const c = this.engine.chroma();
      for (let i = 0; i < 12; i++) this.acc[i] += c[i];
      this.n++;
    }
    if (dt > this.to) {
      this.start = null;
      if (this.n >= 2) {
        let max = 0;
        for (const v of this.acc) max = Math.max(max, v);
        this.onChroma?.(this.acc.map((v) => (max ? v / max : 0)));
      }
    }
  }
}
