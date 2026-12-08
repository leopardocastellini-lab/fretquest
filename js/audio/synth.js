// Sound output: plucked-string reference notes, strummed chords, and a sample-accurate metronome.
import { engine } from './engine.js';
import { karplusStrong } from './ks.js';
import { midiToFreq } from '../music/theory.js';

const cache = new Map();

function bufferFor(midi, dur) {
  const ctx = engine.ensureContext();
  const key = `${midi}|${dur}|${ctx.sampleRate}|${midiToFreq(69)}`;
  if (!cache.has(key)) {
    const f = midiToFreq(midi);
    const data = karplusStrong(ctx.sampleRate, f, { dur, decay: Math.max(0.8, 3.2 - (midi - 40) * 0.05), bright: 0.5 });
    const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buf.copyToChannel(data, 0);
    cache.set(key, buf);
  }
  return cache.get(key);
}

function output() {
  const ctx = engine.ctx;
  if (!output.node) {
    output.node = ctx.createGain();
    output.node.gain.value = 0.8;
    output.node.connect(ctx.destination);
  }
  return output.node;
}

/** Play one note. Returns its duration in seconds. */
export function pluck(midi, { when = 0, gain = 0.6, dur = 1.6 } = {}) {
  const ctx = engine.ensureContext();
  const src = ctx.createBufferSource();
  src.buffer = bufferFor(midi, dur);
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(output());
  if (engine.loopback) g.connect(engine.input);
  src.start(ctx.currentTime + 0.02 + when);
  engine.ignoreFor((when + dur) * 1000 + 250);
  return dur;
}

/** Strum several notes (low to high) with a small delay between strings. */
export function strum(midis, { when = 0, spread = 0.03, gain = 0.4, dur = 2 } = {}) {
  midis.forEach((m, i) => pluck(m, { when: when + i * spread, gain, dur }));
  return when + midis.length * spread + dur;
}

/** Play notes one after another. */
export function sequence(midis, { gap = 0.45, dur = 1.0 } = {}) {
  midis.forEach((m, i) => pluck(m, { when: i * gap, dur }));
  return midis.length * gap + dur;
}

/** Short high click (≈3 kHz) – deliberately outside the onset detector's band. */
export function click(when, accent = false) {
  const ctx = engine.ensureContext();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = accent ? 3600 : 2900;
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(accent ? 0.5 : 0.3, when + 0.002);
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.04);
  o.connect(g).connect(output());
  o.start(when);
  o.stop(when + 0.05);
}

/** Look-ahead scheduled metronome. onBeat receives the beat's time on the performance.now() clock. */
export class Metronome {
  constructor({ bpm = 80, beatsPerBar = 4, onBeat = null, sound = true } = {}) {
    Object.assign(this, { bpm, beatsPerBar, onBeat, sound });
    this.timer = null;
  }
  get running() { return this.timer != null; }
  start() {
    const ctx = engine.ensureContext();
    this.stop();
    this.beat = 0;
    this.next = ctx.currentTime + 0.15;
    this.timer = setInterval(this.tick, 20);
    this.tick();
  }
  tick = () => {
    const ctx = engine.ctx;
    while (this.next < ctx.currentTime + 0.12) {
      const accent = this.beat % this.beatsPerBar === 0;
      if (this.sound) click(this.next, accent);
      const out = ctx.outputLatency || ctx.baseLatency || 0;
      const perfTime = performance.now() + (this.next - ctx.currentTime + out) * 1000;
      this.onBeat?.({ beat: this.beat, accent, perfTime, interval: 60000 / this.bpm });
      this.beat++;
      this.next += 60 / this.bpm;
    }
  };
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
