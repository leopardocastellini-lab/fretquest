// Chord Switch: one-minute changes. Alternate between two chords; each clean strum of the
// highlighted chord counts and flips the target.
import { h } from '../../ui/dom.js';
import { engine } from '../../audio/engine.js';
import { ChordListener } from '../../audio/analysis.js';
import { judgeChord } from '../../audio/chroma.js';
import { chordDiagram } from '../../ui/chordDiagram.js';
import { micGate } from '../../ui/widgets.js';
import { handPanel } from '../../ui/handPanel.js';
import { CHORDS, CHORD_NAMES } from '../../music/chords.js';
import { pcName } from '../../music/theory.js';
import * as S from '../../state.js';
import { startScreen, countdown, hud, resultsScreen, chips } from './common.js';

const PAIRS = [['Em', 'Am'], ['Em', 'G'], ['Am', 'C'], ['C', 'G'], ['G', 'D'], ['D', 'A'], ['E', 'A'], ['Am', 'Dm'], ['A', 'D'], ['C', 'F']];
const ROUND_MS = 60000;

const game = {
  id: 'switch', title: 'Chord Switch', icon: '🔁', mic: true, skill: 'Chord changes',
  desc: 'One-minute changes: strum the highlighted chord cleanly, then switch. How many clean changes can you make?',
  how: ['Strum the highlighted chord once. When it\'s recognised, the other chord lights up.', 'Only clean strums count, so accuracy beats rushing.', 'Turn on the hand coach to see how far your fingers lift between chords.'],
  bestFormat: (v) => `${v} changes`,
  mount(stage) {
    let pair = PAIRS[0], cleanup = null, withCam = false;
    const showStart = () => {
      cleanup?.(); cleanup = null;
      const selA = h('select', null, CHORD_NAMES.map((n) => h('option', { value: n }, n)));
      const selB = h('select', null, CHORD_NAMES.map((n) => h('option', { value: n }, n)));
      selA.value = pair[0]; selB.value = pair[1];
      const custom = h('div', { class: 'row gap' }, selA, h('span', null, '↔'), selB);
      selA.onchange = selB.onchange = () => { pair = [selA.value, selB.value]; };
      const cam = h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: withCam, onchange: (e) => { withCam = e.target.checked; } }), ' Show hand coach (camera)');
      stage.replaceChildren(startScreen({
        game,
        options: [
          ['Chord pair', chips(PAIRS.map((p) => [p.join('-'), `${p[0]} ↔ ${p[1]}`]), pair.join('-'), (v) => { pair = v.split('-'); selA.value = pair[0]; selB.value = pair[1]; })],
          ['Or pick any two', custom],
          ['', cam],
        ],
        best: S.get().best[`switch:${pair.join('-')}`] ?? null,
        onStart: () => { stage.replaceChildren(); micGate(stage, () => { cleanup = play(); }); },
      }));
    };

    function play() {
      const [a, b] = pair;
      const hd = hud();
      const dA = chordDiagram(a, { playable: false });
      const dB = chordDiagram(b, { playable: false });
      const countEl = h('div', { class: 'switch-count' }, '0');
      const feedback = h('div', { class: 'hunt-feedback' }, '');
      const panel = withCam ? handPanel({ title: 'Hand coach', autostart: true }) : null;
      stage.replaceChildren(hd.el, h('div', { class: withCam ? 'switch-layout cam' : 'switch-layout' },
        h('div', { class: 'card switch-card' },
          h('div', { class: 'switch-chords' }, dA.el, h('div', { class: 'switch-mid' }, countEl, h('small', { class: 'muted' }, 'clean changes')), dB.el),
          feedback),
        panel ? panel.el : null));
      let target = 0, changes = 0, misses = 0, over = false, tick = null, off = null;
      const names = [a, b];
      const highlight = () => {
        dA.el.classList.toggle('active', target === 0);
        dB.el.classList.toggle('active', target === 1);
      };
      const label = (n) => pcName(CHORDS[n].root) + CHORDS[n].q;
      const listener = new ChordListener(engine, {
        onChroma: (chroma) => {
          if (over) return;
          const name = names[target];
          const j = judgeChord(chroma, name);
          const ok = j.pass || (j.score >= 0.78 && j.missing.length <= 1 && j.ranked.slice(0, 2).some((r) => r.name === label(name)));
          if (ok) {
            changes++;
            countEl.textContent = changes;
            countEl.classList.remove('pop'); void countEl.offsetWidth; countEl.classList.add('pop');
            feedback.className = 'hunt-feedback good';
            feedback.textContent = `✓ ${name}`;
            hd.setScore(changes);
            target = 1 - target;
            highlight();
          } else {
            misses++;
            feedback.className = 'hunt-feedback bad';
            feedback.textContent = j.missing.length ? `${name}: ${j.missing.map((p) => pcName(p)).join(', ')} not ringing` : `Sounded like ${j.detected}. Try ${name} again`;
          }
        },
      });
      highlight();
      const stop = () => { over = true; clearInterval(tick); off?.(); panel?.destroy(); };
      countdown(stage).then(() => {
        if (over) return;
        off = engine.on((f) => listener.push(f));
        const t0 = performance.now();
        tick = setInterval(() => {
          const left = ROUND_MS - (performance.now() - t0);
          hd.setTime(left / ROUND_MS);
          if (left <= 0) {
            stop();
            S.track('chordChanges', changes);
            if (changes >= 30) S.unlock('changes_30');
            stage.replaceChildren(resultsScreen({
              game, bestKey: `switch:${a}-${b}`, score: changes, scoreLabel: 'changes / min', xp: changes * 2, onAgain: showStart,
              lines: [`${a} ↔ ${b}`, `${misses} strum${misses === 1 ? '' : 's'} didn't count`, changes < 10 ? 'Practise just the switch slowly, moving all fingers together as one shape.' : changes < 25 ? 'Solid! Keep your fingers close to the strings between chords.' : 'Fast changes! Try a harder pair next.'],
            }));
          }
        }, 100);
      });
      return stop;
    }

    showStart();
    return () => cleanup?.();
  },
};
export default game;
