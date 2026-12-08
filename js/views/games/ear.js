// Ear Trainer: hear a note and play it back on the guitar, or name the interval between two notes.
import { h, shuffle } from '../../ui/dom.js';
import { engine } from '../../audio/engine.js';
import { StablePitch } from '../../audio/analysis.js';
import { pluck } from '../../audio/synth.js';
import { micGate, levelMeter } from '../../ui/widgets.js';
import { INTERVALS, pcOf, midiName, pcName } from '../../music/theory.js';
import * as S from '../../state.js';
import { startScreen, resultsScreen, chips } from './common.js';

const ROUNDS = 10;
const SETS = {
  easy: { label: 'Easy', semis: [4, 7, 12] },
  medium: { label: 'Medium', semis: [3, 4, 5, 7, 12] },
  hard: { label: 'Hard', semis: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
};

const game = {
  id: 'ear', title: 'Ear Trainer', icon: '👂', mic: false, skill: 'Ear training',
  desc: 'Train your musical ear: play back the note you hear, or name the interval between two notes.',
  how: ['"Play it back" needs your guitar. Any octave counts.', '"Name the interval" works without a guitar.', 'Headphones help, so the mic doesn\'t hear the app.'],
  bestFormat: (v) => `${v}/10`,
  mount(stage) {
    let mode = 'interval', set = 'easy', cleanup = null;
    const showStart = () => {
      cleanup?.(); cleanup = null;
      stage.replaceChildren(startScreen({
        game,
        options: [
          ['Mode', chips([['interval', 'Name the interval'], ['playback', 'Play it back 🎤']], mode, (v) => { mode = v; })],
          ['Intervals', chips(Object.entries(SETS).map(([k, v]) => [k, `${v.label} (${v.semis.map((x) => INTERVALS[x].short).join(' ')})`]), set, (v) => { set = v; })],
        ],
        onStart: () => {
          stage.replaceChildren();
          if (mode === 'playback') micGate(stage, () => { cleanup = play(); });
          else cleanup = play();
        },
      }));
    };

    function play() {
      let round = 0, correct = 0, off = null, timer = null, answered = false;
      const roundEl = h('div', { class: 'eyebrow' });
      const prompt = h('h2', { class: 'ear-prompt' });
      const replay = h('button', { class: 'btn ghost', onclick: () => sound() }, '🔊 Hear again');
      const answers = h('div', { class: 'ear-answers' });
      const feedback = h('div', { class: 'hunt-feedback' });
      const meter = levelMeter();
      const dots = h('div', { class: 'round-dots' }, Array.from({ length: ROUNDS }, () => h('span')));
      stage.replaceChildren(h('div', { class: 'card ear-card' }, dots, roundEl, prompt, replay, mode === 'playback' ? meter.el : null, answers, feedback));
      let q = null;

      function sound() {
        if (!q) return;
        if (mode === 'playback') pluck(q.note, { dur: 1.3 });
        else { pluck(q.a, { dur: 1.1 }); pluck(q.b, { when: 0.75, dur: 1.2 }); }
      }

      function next() {
        if (round >= ROUNDS) return end();
        answered = false;
        roundEl.textContent = `Round ${round + 1} of ${ROUNDS}`;
        feedback.textContent = '';
        feedback.className = 'hunt-feedback';
        if (mode === 'playback') {
          q = { note: 45 + Math.floor(Math.random() * 20) };
          prompt.textContent = 'Play this note back on your guitar';
          answers.replaceChildren(h('p', { class: 'muted' }, 'Any octave is fine. Hunt around until you find it.'), h('button', { class: 'btn ghost small', onclick: () => grade(false, `It was ${pcName(q.note)}`) }, 'Give up'));
        } else {
          const semis = SETS[set].semis[Math.floor(Math.random() * SETS[set].semis.length)];
          const a = 45 + Math.floor(Math.random() * 12);
          q = { a, b: a + semis, semis };
          prompt.textContent = 'Which interval is this?';
          answers.replaceChildren(...shuffle(SETS[set].semis).sort((x, y) => x - y).map((s) => h('button', { class: 'btn ghost', onclick: (e) => {
            if (answered) return;
            e.currentTarget.classList.add(s === q.semis ? 'right' : 'wrong');
            grade(s === q.semis, `${INTERVALS[q.semis].name} (${pcName(q.a)} → ${pcName(q.b)}, ${q.semis} half steps)`);
          } }, INTERVALS[s].name)));
        }
        setTimeout(sound, 250);
      }

      function grade(ok, detail) {
        if (answered) return;
        answered = true;
        dots.children[round].className = ok ? 'good' : 'bad';
        if (ok) correct++;
        feedback.className = `hunt-feedback ${ok ? 'good' : 'bad'}`;
        feedback.textContent = `${ok ? '✓ Correct' : '✕ Not quite'}: ${detail}`;
        round++;
        timer = setTimeout(next, ok ? 1100 : 2200);
      }

      if (mode === 'playback') {
        const sp = new StablePitch({
          holdMs: 150,
          onStable: (m) => {
            if (answered || !q) return;
            if (pcOf(m) === pcOf(q.note)) grade(true, `${pcName(q.note)} (you played ${midiName(m)})`);
            else feedback.textContent = `You played ${midiName(m)}. Try again, or hear it again`;
          },
        });
        off = engine.on((f) => { meter.update(); sp.push(f); });
      }

      function end() {
        off?.();
        S.track('earCorrect', correct);
        if (correct === ROUNDS) S.unlock('ear_10');
        stage.replaceChildren(resultsScreen({
          game, bestKey: `ear:${mode}:${set}`, score: correct, scoreLabel: `/ ${ROUNDS}`, xp: correct * 3, onAgain: showStart,
          lines: [mode === 'playback' ? 'Play it back' : `Intervals: ${SETS[set].label}`, correct >= 8 ? 'Great ears! Try a harder set.' : 'Tip: link each interval to a song you know. A perfect 4th is the start of "Here Comes the Bride".'],
        }));
      }

      next();
      return () => { off?.(); clearTimeout(timer); };
    }

    showStart();
    return () => cleanup?.();
  },
};
export default game;
