// Games hub and game router.
import { h, setTitle } from '../ui/dom.js';
import * as S from '../state.js';
import hunter from './games/hunter.js';
import chordSwitch from './games/switch.js';
import rhythm from './games/rhythm.js';
import ear from './games/ear.js';
import fretquiz from './games/fretquiz.js';

export const GAMES = [hunter, chordSwitch, rhythm, ear, fretquiz];

export const gamesView = {
  title: 'Games',
  mount(el) {
    setTitle('Games');
    const best = S.get().best;
    const bestFor = (id) => {
      const vals = Object.entries(best).filter(([k]) => k === id || k.startsWith(`${id}:`)).map(([, v]) => v);
      return vals.length ? Math.max(...vals) : null;
    };
    el.append(
      h('p', { class: 'lead' }, 'Short, replayable challenges that train one skill each. Every round earns XP, and beating your best earns a bonus.'),
      h('div', { class: 'grid three' }, GAMES.map((g) => h('a', { class: 'card game-card', href: `#/game/${g.id}` },
        h('div', { class: 'game-card-top' }, h('span', { class: 'game-icon' }, g.icon), h('span', { class: `tag ${g.mic ? 'mic' : 'nomic'}` }, g.mic ? '🎤 guitar' : 'no guitar needed')),
        h('h3', null, g.title),
        h('p', { class: 'muted' }, g.desc),
        h('div', { class: 'game-card-foot' }, h('span', { class: 'chip small' }, g.skill), bestFor(g.id) != null ? h('span', { class: 'best' }, `🏅 ${g.bestFormat ? g.bestFormat(bestFor(g.id)) : bestFor(g.id)}`) : null)))));
  },
};

export const gameView = {
  title: 'Game',
  mount(el, [id]) {
    const game = GAMES.find((g) => g.id === id);
    if (!game) { location.hash = '#/games'; return; }
    setTitle(game.title);
    el.append(h('a', { href: '#/games', class: 'muted back-link' }, '← All games'));
    const stage = h('div', { class: 'game-stage' });
    el.append(stage);
    return game.mount(stage);
  },
};
