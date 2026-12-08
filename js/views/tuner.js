// Chromatic tuner with auto string detection, reference tones and a "tuned" checklist.
import { h, s, setTitle } from '../ui/dom.js';
import { engine } from '../audio/engine.js';
import { pluck } from '../audio/synth.js';
import { micGate } from '../ui/widgets.js';
import { TUNING, STRING_LETTERS, STRING_NUMBERS, pcName, octaveOf, getA4, setA4 } from '../music/theory.js';
import * as S from '../state.js';
import { toast, confetti } from '../ui/effects.js';

const ANGLE = 55; // degrees of needle swing at ±50 cents

export default {
  title: 'Tuner',
  mount(el) {
    setTitle('Tuner');
    const wrap = h('div', { class: 'tuner-page' });
    el.append(wrap);
    let off = null;
    micGate(wrap, () => { off = build(wrap); }, { why: 'The tuner listens to each string through your microphone.' });
    return () => off?.();
  },
};

function gaugeSvg() {
  const R = 120, cx = 150, cy = 150;
  const pt = (deg, r) => [cx + r * Math.sin((deg * Math.PI) / 180), cy - r * Math.cos((deg * Math.PI) / 180)];
  const svg = s('svg', { viewBox: '0 0 300 175', class: 'gauge' });
  const zone = (a0, a1, cls) => {
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R);
    svg.append(s('path', { d: `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`, class: cls }));
  };
  zone(-ANGLE, ANGLE, 'g-arc');
  zone(-ANGLE * 0.1, ANGLE * 0.1, 'g-zone');
  for (let c = -50; c <= 50; c += 10) {
    const a = (c / 50) * ANGLE;
    const [x0, y0] = pt(a, R - (c % 50 === 0 || c === 0 ? 16 : 9)), [x1, y1] = pt(a, R);
    svg.append(s('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: c === 0 ? 'g-tick zero' : 'g-tick' }));
  }
  svg.append(s('text', { x: pt(-ANGLE, R + 14)[0], y: pt(-ANGLE, R + 14)[1], class: 'g-lbl' }, '♭'));
  svg.append(s('text', { x: pt(ANGLE, R + 14)[0], y: pt(ANGLE, R + 14)[1], class: 'g-lbl' }, '♯'));
  const needle = s('g', { class: 'g-needle' }, s('line', { x1: cx, y1: cy, x2: cx, y2: cy - R + 6 }), s('circle', { cx, cy, r: 7 }));
  svg.append(needle);
  return { svg, setCents(c) { needle.setAttribute('transform', `rotate(${(Math.max(-50, Math.min(50, c)) / 50) * ANGLE} ${cx} ${cy})`); } };
}

function build(wrap) {
  const gauge = gaugeSvg();
  const noteEl = h('div', { class: 'tuner-note' }, '–');
  const centsEl = h('div', { class: 'tuner-cents' }, 'Play an open string');
  const freqEl = h('div', { class: 'tuner-freq muted' }, '');
  const statusEl = h('div', { class: 'tuner-status' }, '');
  let selected = null;
  const tuned = new Set();
  const btns = TUNING.map((m, i) => h('button', {
    class: 'string-btn',
    title: 'Click to lock the tuner to this string and hear its reference note',
    onclick: () => {
      selected = selected === i ? null : i;
      btns.forEach((b, j) => b.classList.toggle('locked', j === selected));
      pluck(m, { dur: 1.8 });
      modeEl.textContent = selected == null ? 'Auto-detecting the string' : `Locked to string ${STRING_NUMBERS[i]} (${STRING_LETTERS[i]}) · click again to unlock`;
    },
  }, h('b', null, STRING_LETTERS[i]), h('small', null, STRING_NUMBERS[i])));
  const modeEl = h('div', { class: 'muted fine center' }, 'Auto-detecting the string');
  const a4Sel = h('select', { onchange: () => { S.setSetting('a4', Number(a4Sel.value)); setA4(Number(a4Sel.value)); } },
    [436, 438, 440, 442, 444].map((f) => h('option', { value: f }, `A4 = ${f} Hz`)));
  a4Sel.value = String(getA4());

  wrap.append(
    h('div', { class: 'card tuner-card' },
      h('div', { class: 'tuner-display' }, gauge.svg, noteEl, centsEl, freqEl, statusEl),
      h('div', { class: 'string-row' }, btns),
      modeEl),
    h('div', { class: 'grid two' },
      h('div', { class: 'card' }, h('h3', null, 'How to tune'),
        h('ol', { class: 'steps-list' },
          h('li', null, 'Pluck one open string and let it ring.'),
          h('li', null, h('b', null, 'Needle left (flat):'), ' tighten the tuning peg slowly to raise the pitch.'),
          h('li', null, h('b', null, 'Needle right (sharp):'), ' loosen a little past the note, then tune back up to it.'),
          h('li', null, 'When the needle sits in the green zone for a moment, the string gets a ✓.'))),
      h('div', { class: 'card' }, h('h3', null, 'Reference'),
        h('p', { class: 'muted' }, 'Click a string above to hear its target note. If your guitar is far out of tune, lock the tuner to that string so it doesn\'t jump to a different note.'),
        h('label', { class: 'field inline' }, h('span', null, 'Concert pitch'), a4Sel))));

  let smooth = 0, lastTarget = null, holdStart = null, lastHeard = 0;
  const off = engine.on((f) => {
    const p = f.pitch;
    if (!p || p.confidence < 0.8) {
      if (performance.now() - lastHeard > 900) {
        wrap.querySelector('.tuner-display').classList.add('idle');
        btns.forEach((b) => b.classList.remove('active'));
      }
      holdStart = null;
      return;
    }
    lastHeard = performance.now();
    wrap.querySelector('.tuner-display').classList.remove('idle');
    const mf = p.midiFloat;
    let sIdx = selected;
    if (sIdx == null) {
      let best = Infinity;
      TUNING.forEach((m, i) => { if (Math.abs(mf - m) < best) { best = Math.abs(mf - m); sIdx = i; } });
      if (best > 2.5) sIdx = null; // not near any open string: tune chromatically
    }
    const target = sIdx != null ? TUNING[sIdx] : Math.round(mf);
    const cents = (mf - target) * 100;
    if (target !== lastTarget) { smooth = cents; lastTarget = target; holdStart = null; }
    smooth += 0.25 * (cents - smooth);
    gauge.setCents(smooth);
    noteEl.innerHTML = `${pcName(target)}<sub>${octaveOf(target)}</sub>`;
    const c = Math.round(smooth);
    centsEl.textContent = Math.abs(cents) > 50 ? (cents > 0 ? 'Way too high' : 'Way too low') : `${c > 0 ? '+' : ''}${c} cents`;
    freqEl.textContent = `${p.freq.toFixed(1)} Hz`;
    const inTune = Math.abs(smooth) <= 5;
    statusEl.textContent = inTune ? 'In tune ✓' : smooth < 0 ? 'Too low — tighten' : 'Too high — loosen';
    statusEl.className = `tuner-status ${inTune ? 'good' : Math.abs(smooth) < 15 ? 'ok' : 'bad'}`;
    btns.forEach((b, j) => b.classList.toggle('active', j === sIdx));

    if (sIdx != null && Math.abs(smooth) <= 10) {
      holdStart ??= f.t;
      if (f.t - holdStart > 600 && !tuned.has(sIdx)) {
        tuned.add(sIdx);
        btns[sIdx].classList.add('tuned');
        S.track('tunedStrings');
        if (tuned.size === 6) {
          S.unlock('tuned');
          S.addXP(10, 'Guitar tuned');
          confetti(1200);
          toast('All six strings are in tune. Ready to play!', { icon: '🎯', type: 'good' });
        }
      }
    } else holdStart = null;
  });
  return off;
}
