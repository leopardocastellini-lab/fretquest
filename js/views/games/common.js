// Shared pieces for games: start screen, countdown, HUD, results screen.
import { h } from '../../ui/dom.js';
import * as S from '../../state.js';
import { confetti } from '../../ui/effects.js';

export function startScreen({ game, options = [], best = null, onStart, note = null }) {
  return h('div', { class: 'card game-start' },
    h('div', { class: 'game-icon' }, game.icon),
    h('h2', null, game.title),
    h('p', { class: 'muted' }, game.desc),
    game.how ? h('ul', { class: 'how-list' }, game.how.map((x) => h('li', null, x))) : null,
    options.map(([label, control]) => h('div', { class: 'option-row' }, h('span', { class: 'option-label' }, label), control)),
    best != null ? h('p', { class: 'best' }, `🏅 Best: ${best}`) : null,
    note ? h('p', { class: 'fine' }, note) : null,
    h('button', { class: 'btn primary big', onclick: onStart }, '▶ Start'));
}

export function countdown(container, n = 3) {
  return new Promise((resolve) => {
    const el = h('div', { class: 'countdown' }, n);
    container.append(el);
    let k = n;
    const timer = setInterval(() => {
      k--;
      if (k <= 0) { clearInterval(timer); el.remove(); resolve(); } else el.textContent = k;
    }, 700);
  });
}

export function hud() {
  const time = h('div', { class: 'hud-time' }, h('div', { class: 'hud-time-fill' }));
  const score = h('b', null, '0');
  const combo = h('span', { class: 'hud-combo' }, '');
  const el = h('div', { class: 'hud' }, h('div', { class: 'hud-score' }, h('small', null, 'Score'), score), combo, time);
  return {
    el,
    setTime(frac) { time.firstChild.style.width = `${Math.max(0, frac) * 100}%`; time.classList.toggle('low', frac < 0.2); },
    setScore(v) { score.textContent = v; },
    setCombo(c) { combo.textContent = c > 1 ? `🔥 ×${c}` : ''; combo.classList.toggle('hot', c >= 5); },
  };
}

/** Results card. Records best score, grants XP and returns the element. */
export function resultsScreen({ game, bestKey, score, scoreLabel, lines = [], xp = 0, onAgain, higherIsBetter = true }) {
  const { isNew, prev } = S.recordBest(bestKey, higherIsBetter ? score : -score);
  const bonus = isNew ? 10 : 0;
  S.track('games');
  if (xp + bonus > 0) S.addXP(xp + bonus, `${game.title}${isNew ? ' — new best!' : ''}`);
  if (isNew) confetti(1500);
  return h('div', { class: 'card game-results' },
    h('div', { class: 'game-icon' }, game.icon),
    h('h2', null, isNew ? 'New personal best! 🏅' : 'Round complete'),
    h('div', { class: 'big-score' }, score, h('small', null, scoreLabel)),
    prev != null && !isNew ? h('p', { class: 'muted' }, `Best: ${higherIsBetter ? prev : -prev}`) : null,
    h('ul', { class: 'result-lines' }, lines.map((l) => h('li', null, l))),
    h('p', { class: 'xp-gain' }, `+${xp + bonus} XP`),
    h('div', { class: 'row gap center' }, h('a', { class: 'btn ghost', href: '#/games' }, 'All games'), h('button', { class: 'btn primary', onclick: onAgain }, '↺ Play again')));
}

/** Option chips (single choice). */
export function chips(options, value, onChange) {
  const el = h('div', { class: 'chips' });
  el.append(...options.map(([v, label]) => h('button', {
    class: `chip-btn${v === value ? ' active' : ''}`,
    onclick: (e) => { el.querySelectorAll('button').forEach((b) => b.classList.remove('active')); e.currentTarget.classList.add('active'); onChange(v); },
  }, label)));
  return el;
}
