// SVG fretboard (high e on top, like tab). Click a position to hear it.
import { s } from './dom.js';
import { fretToMidi } from '../music/theory.js';
import { pluck } from '../audio/synth.js';

const GAP = 26, TOP = 18, LEFT = 60, FRET_W = 58;
const yOf = (str) => TOP + (5 - str) * GAP;
const xOf = (f) => (f === 0 ? LEFT - 22 : LEFT + (f - 0.5) * FRET_W);

export function fretboard({ frets = 12, markers = [], onClick = null, clickToPlay = true } = {}) {
  const W = LEFT + frets * FRET_W + 12;
  const H = TOP + 5 * GAP + 36;
  const svg = s('svg', { class: 'fretboard', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Guitar fretboard' });
  svg.append(s('rect', { x: LEFT, y: TOP - 8, width: frets * FRET_W, height: 5 * GAP + 16, rx: 4, class: 'fb-wood' }));
  for (const f of [3, 5, 7, 9, 15, 17].filter((x) => x <= frets)) svg.append(s('circle', { cx: xOf(f), cy: TOP + 2.5 * GAP, r: 6, class: 'fb-inlay' }));
  if (frets >= 12) for (const dy of [-1, 1]) svg.append(s('circle', { cx: xOf(12), cy: TOP + 2.5 * GAP + dy * GAP, r: 6, class: 'fb-inlay' }));
  for (let f = 0; f <= frets; f++) {
    svg.append(s('line', { x1: LEFT + f * FRET_W, x2: LEFT + f * FRET_W, y1: TOP - 8, y2: TOP + 5 * GAP + 8, class: f === 0 ? 'fb-nut' : 'fb-fret' }));
    if (f > 0) svg.append(s('text', { x: xOf(f), y: H - 6, class: 'fb-num' }, f));
  }
  for (let str = 0; str < 6; str++) {
    svg.append(s('line', { x1: LEFT - 34, x2: W - 8, y1: yOf(str), y2: yOf(str), class: 'fb-string', 'stroke-width': 3.2 - str * 0.45 }));
    svg.append(s('text', { x: 4, y: yOf(str) + 4, class: 'fb-strname' }, 'EADGBe'[str]));
  }
  // Click targets
  const hits = s('g');
  for (let str = 0; str < 6; str++) {
    for (let f = 0; f <= frets; f++) {
      const x = f === 0 ? LEFT - 34 : LEFT + (f - 1) * FRET_W;
      const w = f === 0 ? 34 : FRET_W;
      hits.append(s('rect', {
        x, y: yOf(str) - GAP / 2, width: w, height: GAP, class: 'fb-hit',
        onclick: () => {
          if (clickToPlay) pluck(fretToMidi(str, f), { dur: 1.4 });
          onClick?.(str, f);
          flash(str, f);
        },
      }));
    }
  }
  const dots = s('g');
  svg.append(dots, hits);

  function dot(m) {
    const g = s('g', { class: `fb-dot ${m.cls || 'scale'}`, 'data-pos': `${m.s}-${m.f}` });
    g.append(s('circle', { cx: xOf(m.f), cy: yOf(m.s), r: 11 }));
    if (m.label) g.append(s('text', { x: xOf(m.f), y: yOf(m.s) + 4 }, m.label));
    return g;
  }
  function setMarkers(list) {
    dots.replaceChildren(...list.map(dot));
    // On narrow screens the board scrolls sideways: bring the target note into view
    const t = list.find((m) => m.cls === 'target');
    const box = svg.parentElement;
    if (t && box && box.scrollWidth > box.clientWidth) {
      box.scrollTo({ left: (xOf(t.f) / W) * box.scrollWidth - box.clientWidth / 2, behavior: 'smooth' });
    }
  }
  function flash(str, f, cls = 'flash', ms = 450) {
    const g = dot({ s: str, f, cls });
    dots.append(g);
    setTimeout(() => g.remove(), ms);
  }
  function mark(str, f, cls) {
    const g = dots.querySelector(`[data-pos="${str}-${f}"]`);
    if (g) g.setAttribute('class', `fb-dot ${cls}`);
  }
  setMarkers(markers);
  return { el: svg, setMarkers, flash, mark };
}
