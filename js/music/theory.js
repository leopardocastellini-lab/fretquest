// Music theory helpers: note names, frequencies, the guitar fretboard, scales, chords, intervals.
// Pure functions only (no browser APIs) so they can be unit-tested in Node.

export const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

let a4 = 440;
export const setA4 = (f) => { a4 = f; };
export const getA4 = () => a4;

export const midiToFreq = (m) => a4 * 2 ** ((m - 69) / 12);
export const freqToMidiFloat = (f) => 69 + 12 * Math.log2(f / a4);
export const pcOf = (m) => ((Math.round(m) % 12) + 12) % 12;
export const pcName = (p, flats = false) => (flats ? FLATS : SHARPS)[((Math.round(p) % 12) + 12) % 12];
export const octaveOf = (m) => Math.floor(Math.round(m) / 12) - 1;
export const midiName = (m, flats = false) => pcName(m, flats) + octaveOf(m);
export const nameToPc = (name) => {
  const i = SHARPS.indexOf(name);
  return i >= 0 ? i : FLATS.indexOf(name);
};

/** Turn a frequency into note info: nearest MIDI note, cents offset, name, octave. */
export function describeFreq(freq) {
  const midiFloat = freqToMidiFloat(freq);
  const midi = Math.round(midiFloat);
  return { freq, midi, midiFloat, cents: (midiFloat - midi) * 100, name: pcName(midi), octave: octaveOf(midi) };
}

// ---------- Guitar ----------
// String index 0 = low E (6th string) ... 5 = high e (1st string).
export const TUNING = [40, 45, 50, 55, 59, 64];
export const STRING_LETTERS = ['E', 'A', 'D', 'G', 'B', 'e'];
export const STRING_NUMBERS = [6, 5, 4, 3, 2, 1];
export const STRING_FULL = ['low E (6th)', 'A (5th)', 'D (4th)', 'G (3rd)', 'B (2nd)', 'high e (1st)'];
export const fretToMidi = (s, f) => TUNING[s] + f;

/** All fretboard positions of a pitch class (or exact MIDI note when exact=true). */
export function positionsOf(note, { maxFret = 12, exact = false, strings = [0, 1, 2, 3, 4, 5] } = {}) {
  const out = [];
  for (const s of strings) {
    for (let f = 0; f <= maxFret; f++) {
      const m = fretToMidi(s, f);
      if (exact ? m === note : pcOf(m) === pcOf(note)) out.push({ s, f });
    }
  }
  return out;
}

export const INTERVALS = [
  { semis: 0, short: 'P1', name: 'Unison' },
  { semis: 1, short: 'm2', name: 'Minor 2nd' },
  { semis: 2, short: 'M2', name: 'Major 2nd' },
  { semis: 3, short: 'm3', name: 'Minor 3rd' },
  { semis: 4, short: 'M3', name: 'Major 3rd' },
  { semis: 5, short: 'P4', name: 'Perfect 4th' },
  { semis: 6, short: 'TT', name: 'Tritone' },
  { semis: 7, short: 'P5', name: 'Perfect 5th' },
  { semis: 8, short: 'm6', name: 'Minor 6th' },
  { semis: 9, short: 'M6', name: 'Major 6th' },
  { semis: 10, short: 'm7', name: 'Minor 7th' },
  { semis: 11, short: 'M7', name: 'Major 7th' },
  { semis: 12, short: 'P8', name: 'Octave' },
];

export const SCALES = {
  major: { name: 'Major', steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: 'Natural minor', steps: [0, 2, 3, 5, 7, 8, 10] },
  majorPent: { name: 'Major pentatonic', steps: [0, 2, 4, 7, 9] },
  minorPent: { name: 'Minor pentatonic', steps: [0, 3, 5, 7, 10] },
};

export const QUALITIES = {
  '': { name: 'major', tones: [0, 4, 7] },
  m: { name: 'minor', tones: [0, 3, 7] },
  '7': { name: 'dominant 7th', tones: [0, 4, 7, 10] },
  maj7: { name: 'major 7th', tones: [0, 4, 7, 11] },
  m7: { name: 'minor 7th', tones: [0, 3, 7, 10] },
  '5': { name: 'power chord', tones: [0, 7] },
};

export const scalePcs = (rootPc, key) => SCALES[key].steps.map((s) => (rootPc + s) % 12);
