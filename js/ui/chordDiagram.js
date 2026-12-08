// Vertical chord box (low E on the left). Per-string status colours are used by the string-by-string check.
import { s, h } from './dom.js';
import { CHORDS, chordMidis } from '../music/chords.js';
import { strum } from '../audio/synth.js';

const GAP = 22, FRET_H = 26, LEFT = 22, TOP = 34;

export function chordDiagram(name, { playable = true, small = false } = {}) {
  const c = CHORDS[name];
  const played = c.frets.filter((f) => f > 0);
  const maxF = played.length ? Math.max(...played) : 1;
  const minF = played.length ? Math.min(...played) : 1;
  const base = maxF <= 4 ? 1 : minF;
  const W = LEFT * 2 + 5 * GAP, H = TOP + 4 * FRET_H + 16;
  const svg = s('svg', { class: `chord-svg${small ? ' small' : ''}`, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${name} chord diagram` });
  const strings = [], marks = [];
  for (let f = 0; f <= 4; f++) svg.append(s('line', { x1: LEFT, x2: LEFT + 5 * GAP, y1: TOP + f * FRET_H, y2: TOP + f * FRET_H, class: f === 0 && base === 1 ? 'cd-nut' : 'cd-fret' }));
  if (base > 1) svg.append(s('text', { x: LEFT + 5 * GAP + 6, y: TOP + FRET_H / 2 + 4, class: 'cd-base' }, `${base}fr`));
  for (let i = 0; i < 6; i++) {
    const x = LEFT + i * GAP;
    const line = s('line', { x1: x, x2: x, y1: TOP, y2: TOP + 4 * FRET_H, class: 'cd-string' });
    strings.push(line);
    svg.append(line);
    const f = c.frets[i];
    const g = s('g', { class: 'cd-mark' });
    if (f < 0) g.append(s('text', { x, y: TOP - 10, class: 'cd-x' }, '✕'));
    else if (f === 0) g.append(s('circle', { cx: x, cy: TOP - 14, r: 6, class: 'cd-open' }));
    else {
      const y = TOP + (f - base + 0.5) * FRET_H;
      g.append(s('circle', { cx: x, cy: y, r: 9, class: 'cd-dot' }));
      if (c.fingers[i]) g.append(s('text', { x, y: y + 4, class: 'cd-finger' }, c.fingers[i]));
    }
    marks.push(g);
    svg.append(g);
  }
  const wrap = h('div', { class: `chord-box${small ? ' small' : ''}` }, h('div', { class: 'chord-name' }, name), svg);
  if (playable) {
    wrap.append(h('button', { class: 'btn ghost small', onclick: () => strum(chordMidis(name)) }, '▶ Hear it'));
  }
  return {
    el: wrap,
    setStatus(i, status) {
      strings[i].setAttribute('class', `cd-string ${status || ''}`);
      marks[i].setAttribute('class', `cd-mark ${status || ''}`);
    },
    clear() { for (let i = 0; i < 6; i++) this.setStatus(i, ''); },
  };
}
