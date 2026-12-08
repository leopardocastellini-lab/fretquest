// Chord shapes. frets/fingers are listed from the low E string (index 0) to the high e string (index 5).
// frets: -1 = don't play the string, 0 = open string. fingers: 0 = none, 1 index, 2 middle, 3 ring, 4 pinky.
import { TUNING, QUALITIES, pcName } from './theory.js';

export const CHORDS = {
  Em: { root: 4, q: 'm', frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0], level: 1 },
  E: { root: 4, q: '', frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0], level: 1 },
  Am: { root: 9, q: 'm', frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0], level: 1 },
  A: { root: 9, q: '', frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0], level: 2 },
  D: { root: 2, q: '', frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2], level: 2 },
  Dm: { root: 2, q: 'm', frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1], level: 2 },
  C: { root: 0, q: '', frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], level: 3 },
  G: { root: 7, q: '', frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3], level: 3 },
  E7: { root: 4, q: '7', frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0], level: 2 },
  A7: { root: 9, q: '7', frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0], level: 2 },
  D7: { root: 2, q: '7', frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3], level: 3 },
  G7: { root: 7, q: '7', frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1], level: 3 },
  C7: { root: 0, q: '7', frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0], level: 4 },
  B7: { root: 11, q: '7', frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4], level: 4 },
  F: { root: 5, q: '', frets: [-1, -1, 3, 2, 1, 1], fingers: [0, 0, 3, 2, 1, 1], level: 4 },
  Fmaj7: { root: 5, q: 'maj7', frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0], level: 3 },
  E5: { root: 4, q: '5', frets: [0, 2, 2, -1, -1, -1], fingers: [0, 1, 2, 0, 0, 0], level: 1 },
  A5: { root: 9, q: '5', frets: [-1, 0, 2, 2, -1, -1], fingers: [0, 0, 1, 2, 0, 0], level: 1 },
  G5: { root: 7, q: '5', frets: [3, 5, 5, -1, -1, -1], fingers: [1, 3, 4, 0, 0, 0], level: 2 },
};

export const CHORD_NAMES = Object.keys(CHORDS);

/** MIDI notes of the strings that sound in this chord shape (low to high). */
export function chordMidis(name) {
  const c = CHORDS[name];
  return c.frets.map((f, s) => (f < 0 ? null : TUNING[s] + f)).filter((m) => m != null);
}

/** Pitch classes of the chord (root + quality tones). */
export function chordPcs(name) {
  const c = CHORDS[name];
  return QUALITIES[c.q].tones.map((t) => (c.root + t) % 12);
}

export function chordTitle(name) {
  const c = CHORDS[name];
  return `${pcName(c.root)} ${QUALITIES[c.q].name}`;
}

/** Which strings (indices) play a given pitch class in this shape. */
export function stringsWithPc(name, pc) {
  const c = CHORDS[name];
  return c.frets.map((f, s) => (f >= 0 && (TUNING[s] + f) % 12 === pc ? s : -1)).filter((s) => s >= 0);
}
