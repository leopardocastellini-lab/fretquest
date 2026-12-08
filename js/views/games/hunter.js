// Note Hunter: a note name appears, find it anywhere on the guitar before the clock runs out.
import { h } from '../../ui/dom.js';
import { engine } from '../../audio/engine.js';
import { StablePitch } from '../../audio/analysis.js';
import { fretboard } from '../../ui/fretboard.js';
import { micGate } from '../../ui/widgets.js';
import { SHARPS, FLATS, pcOf, positionsOf, midiName } from '../../music/theory.js';
import * as S from '../../state.js';
import { startScreen, countdown, hud, resultsScreen, chips } from './common.js';

const DIFFS = {
  easy: { label: 'Easy', strings: [0, 1], frets: 5, hint: 2500, desc: 'Low E & A strings, frets 0–5, hints after 2.5 s' },
  medium: { label: 'Medium', strings: [0, 1, 2, 3, 4, 5], frets: 5, hint: 5000, desc: 'All strings, frets 0–5, hints after 5 s' },
  hard: { label: 'Hard', strings: [0, 1, 2, 3, 4, 5], frets: 12, hint: null, desc: 'All strings up to fret 12, no hints' },
};
const ROUND_MS = 60000;

const game = {
  id: 'hunter', title: 'Note Hunter', icon: '🏹', mic: true, skill: 'Fretboard knowledge',
  desc: 'A note name appears. Find it on your guitar as fast as you can. Chain hits for a combo multiplier.',
  how: ['Play the note shown, in any octave and on any string.', 'Faster hits earn a speed bonus, and every 5 in a row raises your multiplier.', 'Stuck? Hints show where the note is (Easy and Medium).'],
  mount(stage) {
    let diff = 'easy', cleanup = null;
    const showStart = () => {
      cleanup?.(); cleanup = null;
      const desc = h('small', { class: 'muted' }, DIFFS[diff].desc);
      stage.replaceChildren(startScreen({
        game,
        options: [['Difficulty', h('div', null, chips(Object.entries(DIFFS).map(([k, v]) => [k, v.label]), diff, (v) => { diff = v; desc.textContent = DIFFS[v].desc; }), desc)]],
        best: S.get().best[`hunter:${diff}`] ?? null,
        onStart: () => { stage.replaceChildren(); micGate(stage, () => { cleanup = play(); }); },
      }));
    };

    function play() {
      const D = DIFFS[diff];
      const hd = hud();
      const noteEl = h('div', { class: 'hunt-note' }, '');
      const feedback = h('div', { class: 'hunt-feedback' }, '');
      const fb = fretboard({ frets: D.frets, markers: [], clickToPlay: false });
      const skip = h('button', { class: 'btn ghost small', onclick: () => { combo = 0; hd.setCombo(0); next(); } }, 'Skip ⏭');
      stage.replaceChildren(hd.el, h('div', { class: 'card hunt-card' }, h('div', { class: 'eyebrow' }, 'Find this note'), noteEl, feedback, h('div', { class: 'fb-scroll' }, fb.el), skip));
      let score = 0, hits = 0, combo = 0, target = null, shownAt = 0, hintTimer = null, tick = null, off = null, over = false;
      const pcs = [...new Set(D.strings.flatMap((s) => Array.from({ length: D.frets + 1 }, (_, f) => pcOf(40 + [0, 5, 10, 15, 19, 24][s] + f))))];

      function next() {
        let pc;
        do pc = pcs[Math.floor(Math.random() * pcs.length)]; while (pc === target && pcs.length > 1);
        target = pc;
        shownAt = performance.now();
        noteEl.textContent = SHARPS[pc] === FLATS[pc] ? SHARPS[pc] : `${SHARPS[pc]} / ${FLATS[pc]}`;
        noteEl.classList.remove('pop'); void noteEl.offsetWidth; noteEl.classList.add('pop');
        fb.setMarkers([]);
        clearTimeout(hintTimer);
        if (D.hint != null) hintTimer = setTimeout(() => fb.setMarkers(positionsOf(pc, { maxFret: D.frets, strings: D.strings }).map((p) => ({ ...p, cls: 'hint' }))), D.hint);
      }

      const sp = new StablePitch({
        holdMs: 100,
        onStable: (m) => {
          if (over) return;
          if (pcOf(m) === target) {
            const dt = (performance.now() - shownAt) / 1000;
            const speed = Math.round(100 * Math.max(0, Math.min(1, 1 - (dt - 1) / 4)));
            combo++;
            const mult = Math.min(3, 1 + Math.floor(combo / 5) * 0.5);
            const pts = Math.round((100 + speed) * mult);
            score += pts; hits++;
            hd.setScore(score); hd.setCombo(combo);
            feedback.className = 'hunt-feedback good';
            feedback.textContent = `✓ ${midiName(m)}  +${pts}${speed > 60 ? ' ⚡' : ''}`;
            next();
          } else {
            feedback.className = 'hunt-feedback';
            feedback.textContent = `That's ${midiName(m)}. Keep hunting`;
          }
        },
      });

      const stop = () => { over = true; clearInterval(tick); clearTimeout(hintTimer); off?.(); };
      countdown(stage).then(() => {
        if (over) return;
        next();
        off = engine.on((f) => sp.push(f));
        const t0 = performance.now();
        tick = setInterval(() => {
          const left = ROUND_MS - (performance.now() - t0);
          hd.setTime(left / ROUND_MS);
          if (left <= 0) {
            stop();
            S.track('noteHunterHits', hits);
            if (hits >= 20) S.unlock('hunter_20');
            stage.replaceChildren(resultsScreen({
              game, bestKey: `hunter:${diff}`, score, scoreLabel: 'points', xp: hits * 2, onAgain: showStart,
              lines: [`${hits} notes found (${DIFFS[diff].label})`, hits ? `${(60 / hits).toFixed(1)} s per note on average` : 'Tip: start on Easy and use the hints to learn where notes live.'],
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
