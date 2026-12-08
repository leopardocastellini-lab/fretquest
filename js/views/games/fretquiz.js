// Fretboard Quiz: a dot appears on the fretboard, name the note. No guitar needed.
import { h } from '../../ui/dom.js';
import { fretboard } from '../../ui/fretboard.js';
import { pluck } from '../../audio/synth.js';
import { SHARPS, FLATS, fretToMidi, pcOf } from '../../music/theory.js';
import * as S from '../../state.js';
import { startScreen, countdown, hud, resultsScreen, chips } from './common.js';

const DIFFS = {
  easy: { label: 'Easy', strings: [0, 1], frets: 5, desc: 'Low E & A strings, frets 0–5' },
  medium: { label: 'Medium', strings: [0, 1, 2, 3, 4, 5], frets: 7, desc: 'All strings, frets 0–7' },
  hard: { label: 'Hard', strings: [0, 1, 2, 3, 4, 5], frets: 12, desc: 'All strings, up to fret 12' },
};
const ROUND_MS = 60000;

const game = {
  id: 'fretquiz', title: 'Fretboard Quiz', icon: '🗺️', mic: false, skill: 'Fretboard knowledge',
  desc: 'A dot lights up on the fretboard. Name the note before time runs out. No guitar needed.',
  how: ['Click the note name, or type it on your keyboard (hold Shift for a sharp).', 'Each answer plays the note, so your ear learns it too.', 'Streaks multiply your points.'],
  mount(stage) {
    let diff = 'easy', cleanup = null;
    const showStart = () => {
      cleanup?.(); cleanup = null;
      const desc = h('small', { class: 'muted' }, DIFFS[diff].desc);
      stage.replaceChildren(startScreen({
        game,
        options: [['Difficulty', h('div', null, chips(Object.entries(DIFFS).map(([k, v]) => [k, v.label]), diff, (v) => { diff = v; desc.textContent = DIFFS[v].desc; }), desc)]],
        best: S.get().best[`fretquiz:${diff}`] ?? null,
        onStart: () => { cleanup = play(); },
      }));
    };

    function play() {
      const D = DIFFS[diff];
      const hd = hud();
      const fb = fretboard({ frets: D.frets, markers: [], clickToPlay: false });
      const feedback = h('div', { class: 'hunt-feedback' }, '');
      const btns = SHARPS.map((n, pc) => h('button', { class: 'note-btn', onclick: () => answer(pc) }, SHARPS[pc] === FLATS[pc] ? n : h('span', null, n, h('small', null, `/${FLATS[pc]}`))));
      stage.replaceChildren(hd.el, h('div', { class: 'card quiz-card' }, h('div', { class: 'eyebrow' }, 'What note is this?'), h('div', { class: 'fb-scroll' }, fb.el), feedback, h('div', { class: 'note-grid' }, btns)));
      let pos = null, score = 0, correct = 0, wrong = 0, combo = 0, over = false, tick = null, locked = false;

      function next() {
        let p;
        do p = { s: D.strings[Math.floor(Math.random() * D.strings.length)], f: Math.floor(Math.random() * (D.frets + 1)) };
        while (pos && p.s === pos.s && p.f === pos.f);
        pos = p;
        fb.setMarkers([{ ...p, cls: 'target', label: '?' }]);
        locked = false;
      }
      function answer(pc) {
        if (over || locked || !pos) return;
        const m = fretToMidi(pos.s, pos.f);
        pluck(m, { dur: 0.9, gain: 0.45 });
        const name = SHARPS[pcOf(m)];
        if (pc === pcOf(m)) {
          combo++; correct++;
          const pts = 10 * Math.min(4, 1 + Math.floor(combo / 5));
          score += pts;
          hd.setScore(score); hd.setCombo(combo);
          feedback.className = 'hunt-feedback good';
          feedback.textContent = `✓ ${name}  +${pts}`;
          next();
        } else {
          combo = 0; wrong++;
          hd.setCombo(0);
          feedback.className = 'hunt-feedback bad';
          feedback.textContent = `✕ That was ${name}`;
          fb.setMarkers([{ ...pos, cls: 'bad', label: name }]);
          locked = true;
          setTimeout(next, 900);
        }
      }
      const onKey = (e) => {
        const k = e.key.toUpperCase();
        if (!'ABCDEFG'.includes(k) || k.length !== 1) return;
        let pc = SHARPS.indexOf(k);
        if (e.shiftKey) pc = (pc + 1) % 12;
        answer(pc);
      };
      window.addEventListener('keydown', onKey);
      const stop = () => { over = true; clearInterval(tick); window.removeEventListener('keydown', onKey); };
      countdown(stage).then(() => {
        if (over) return;
        next();
        const t0 = performance.now();
        tick = setInterval(() => {
          const left = ROUND_MS - (performance.now() - t0);
          hd.setTime(left / ROUND_MS);
          if (left <= 0) {
            stop();
            S.track('fretQuizCorrect', correct);
            if (correct >= 30) S.unlock('fret_30');
            const acc = correct + wrong ? Math.round((correct / (correct + wrong)) * 100) : 0;
            stage.replaceChildren(resultsScreen({
              game, bestKey: `fretquiz:${diff}`, score, scoreLabel: 'points', xp: correct, onAgain: showStart,
              lines: [`${correct} correct, ${wrong} wrong (${acc}% accuracy)`, 'Memory trick: the 5th fret matches the next string\'s open note (the 4th fret on the G string), and the 12th fret repeats the open string.'],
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
