// Microphone engine: one shared AudioContext, analysers, and a ~60 fps analysis loop.
// Every frame it reports loudness, onsets (pluck/strum attacks) and pitch to subscribers.
import { Yin } from './pitch.js';
import { chromaFromSpectrum } from './chroma.js';
import { describeFreq } from '../music/theory.js';

const PITCH_FFT = 2048;
const SPEC_FFT = 16384;

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.running = false;
    this.loopback = false; // test mode: analyse the app's own synth instead of the mic
    this.listeners = new Set();
    this.statusListeners = new Set();
    this.floorDb = -65;
    this.oFloorDb = -70;
    this.sensitivity = 0; // added to the noise gate (negative = more sensitive)
    this.ignoreUntil = 0; // ignore the mic while the app itself is playing sounds
    this.lastSoundAt = 0;
    this.lastOnsetAt = 0;
    this.oHist = [];
    this.frame = null;
    this.deviceId = null;
    this.error = null;
  }

  /** Create the AudioContext and analysis graph (needs a user gesture to actually start audio). */
  ensureContext() {
    if (!this.ctx) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      this.ctx = ctx;
      this.input = ctx.createGain();
      this.pitchAn = Object.assign(ctx.createAnalyser(), { fftSize: PITCH_FFT, smoothingTimeConstant: 0 });
      this.specAn = Object.assign(ctx.createAnalyser(), { fftSize: SPEC_FFT, smoothingTimeConstant: 0, minDecibels: -110, maxDecibels: -10 });
      // Onsets are detected on a low-passed copy, so the metronome's high click doesn't count as a strum.
      const lp1 = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' });
      const lp2 = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' });
      lp1.frequency.value = lp2.frequency.value = 1000;
      this.onsetAn = Object.assign(ctx.createAnalyser(), { fftSize: 512, smoothingTimeConstant: 0 });
      this.input.connect(this.pitchAn);
      this.input.connect(this.specAn);
      this.input.connect(lp1).connect(lp2).connect(this.onsetAn);
      this.pbuf = new Float32Array(PITCH_FFT);
      this.obuf = new Float32Array(512);
      this.sbuf = new Float32Array(SPEC_FFT / 2);
      this.yin = new Yin(ctx.sampleRate, PITCH_FFT);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  async start(deviceId = this.deviceId) {
    if (this.running && !this.loopback && (deviceId || null) === this.deviceId) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      const e = new Error('The microphone needs a secure (https) connection. Open FretQuest through its https address.');
      e.name = 'InsecureContext';
      this.error = e;
      throw e;
    }
    this.ensureContext();
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (deviceId) audio.deviceId = { exact: deviceId };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio });
      this.stopStream();
      this.stream = stream;
      this.deviceId = deviceId || null;
      this.src = this.ctx.createMediaStreamSource(stream);
      this.src.connect(this.input);
      this.loopback = false;
      this.error = null;
      await this.ctx.resume();
      this.run();
      return true;
    } catch (e) {
      this.error = e;
      this.emitStatus();
      throw e;
    }
  }

  /** Developer/test mode: no mic, the synth is routed into the analysers instead. */
  startLoopback() {
    this.ensureContext();
    this.stopStream();
    this.loopback = true;
    this.run();
  }

  run() {
    if (!this.running) {
      this.running = true;
      this.raf = requestAnimationFrame(this.loop);
    }
    this.emitStatus();
  }

  stop() {
    this.running = false;
    this.lastFrameT = null;
    this.loopback = false;
    cancelAnimationFrame(this.raf);
    this.stopStream();
    this.emitStatus();
  }

  stopStream() {
    if (this.src) { this.src.disconnect(); this.src = null; }
    if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
  }

  async listInputs() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'audioinput');
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  onStatus(fn) { this.statusListeners.add(fn); fn(this); return () => this.statusListeners.delete(fn); }
  emitStatus() { for (const fn of this.statusListeners) fn(this); }

  /** Ignore the mic for `ms` (used while the app plays reference notes through the speakers). */
  ignoreFor(ms) {
    if (this.loopback) return;
    this.ignoreUntil = Math.max(this.ignoreUntil, performance.now() + ms);
  }

  loop = () => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const t = performance.now();

    const pb = this.pbuf;
    this.pitchAn.getFloatTimeDomainData(pb);
    let s = 0;
    for (let i = 0; i < pb.length; i++) s += pb[i] * pb[i];
    const db = 10 * Math.log10(s / pb.length + 1e-12);

    const ob = this.obuf;
    this.onsetAn.getFloatTimeDomainData(ob);
    let so = 0;
    for (let i = 0; i < ob.length; i++) so += ob[i] * ob[i];
    const odb = 10 * Math.log10(so / ob.length + 1e-12);

    // Adaptive noise floor: drops quickly, rises very slowly (so long notes don't raise it much).
    this.floorDb += (db < this.floorDb ? 0.3 : 0.0005) * (db - this.floorDb);
    this.oFloorDb += (odb < this.oFloorDb ? 0.3 : 0.0005) * (odb - this.oFloorDb);
    this.floorDb = Math.min(-40, Math.max(-100, this.floorDb));
    this.oFloorDb = Math.min(-40, Math.max(-100, this.oFloorDb));
    const gate = Math.max(this.floorDb + 12, -72) + this.sensitivity;
    const oGate = Math.max(this.oFloorDb + 12, -75) + this.sensitivity;

    // A long pause between frames (tab hidden, heavy UI work) makes the history meaningless:
    // flag it so trackers drop half-measured notes instead of grading corrupted data.
    const gap = this.lastFrameT != null && t - this.lastFrameT > 250;
    this.lastFrameT = t;
    if (gap) this.oHist.length = 0;

    const ignoring = t < this.ignoreUntil;
    const loud = !ignoring && db > gate;
    if (loud) this.lastSoundAt = t;

    // Onset: the low band jumps ≥ 6 dB above its level over the last few frames.
    const h = this.oHist;
    let minPrev = Infinity;
    for (const v of h) if (v < minPrev) minPrev = v;
    h.push(odb);
    if (h.length > 4) h.shift();
    let onset = false;
    if (!ignoring && odb > oGate && odb - minPrev > 6 && t - this.lastOnsetAt > 90) {
      onset = true;
      this.lastOnsetAt = t;
    }

    let pitch = null;
    if (loud) {
      const r = this.yin.detect(pb);
      if (r && r.freq >= 60 && r.freq <= 1500) pitch = { ...describeFreq(r.freq), confidence: r.confidence };
    }

    this.frame = { t, db, odb, gate, onset: onset && !gap, loud, pitch, gap };
    this.specStamp = -1;
    for (const fn of this.listeners) fn(this.frame);
  };

  /** Spectrum in dB for the current frame (computed lazily, at most once per frame). */
  spectrum() {
    if (this.specStamp !== this.frame?.t) {
      this.specAn.getFloatFrequencyData(this.sbuf);
      this.specStamp = this.frame?.t;
    }
    return this.sbuf;
  }

  chroma(opts) {
    return chromaFromSpectrum(this.spectrum(), this.ctx.sampleRate, SPEC_FFT, opts);
  }

  /** Share of energy above 3 kHz — fret buzz and string rattle push this up. */
  hfRatio() {
    const sp = this.spectrum();
    const binHz = this.ctx.sampleRate / SPEC_FFT;
    let lo = 0, hi = 0;
    const k0 = Math.floor(70 / binHz), k1 = Math.floor(3000 / binHz), k2 = Math.min(sp.length - 1, Math.floor(8000 / binHz));
    for (let k = k0; k < k1; k++) lo += Math.pow(10, sp[k] / 10);
    for (let k = k1; k < k2; k++) hi += Math.pow(10, sp[k] / 10);
    return lo + hi > 0 ? hi / (lo + hi) : 0;
  }

  /** 0..1 level for meters. */
  level() {
    const db = this.frame?.db ?? -100;
    return Math.max(0, Math.min(1, (db + 70) / 55));
  }
}

export const engine = new AudioEngine();
