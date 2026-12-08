// Home dashboard: level & streak, today's goal, daily quests, next lesson, quick actions, skill snapshot.
import { h, s, pick } from '../ui/dom.js';
import * as S from '../state.js';
import { ALL_LESSONS } from '../lessons/data.js';
import { scoreRing } from '../ui/widgets.js';

const TIPS = [
  'Short, daily sessions beat one long weekly session. Ten focused minutes a day adds up fast.',
  'Before speeding up, make it clean. Speed comes from relaxed, accurate repetition.',
  'Press just behind the fret wire. It\'s the spot that needs the least pressure.',
  'Keep your fretting thumb relaxed behind the neck. Squeezing hard tires you out and makes notes go sharp.',
  'Tune up at the start of every session. Your ear learns from what it hears.',
  'Record yourself once a week. Hearing your progress is a big motivator.',
  'When a chord sounds muddy, pick it one string at a time to find the dead string.',
  'Practise chord changes on their own: just the switch, back and forth, slowly.',
  'Sore fingertips are normal for the first few weeks. Rest when it hurts, but come back tomorrow.',
  'Use a metronome even when it feels boring. Steady time is what makes playing sound good.',
];

const QUICK = [
  { href: '#/tuner', icon: '🎯', title: 'Tune up', desc: 'Start every session in tune' },
  { href: '#/lab', icon: '✨', title: 'Clean Sound Lab', desc: 'Grade every note & chord' },
  { href: '#/game/hunter', icon: '🏹', title: 'Note Hunter', desc: 'Find notes against the clock' },
  { href: '#/game/switch', icon: '🔁', title: 'Chord Switch', desc: 'One-minute chord changes' },
  { href: '#/game/rhythm', icon: '🥁', title: 'Strum Sync', desc: 'Strum in time with the beat' },
  { href: '#/posture', icon: '🧍', title: 'Posture Coach', desc: 'Live camera check with hints' },
];

function goalRing(seconds, goalMin) {
  const pct = Math.min(1, seconds / (goalMin * 60));
  const r = 44, c = 2 * Math.PI * r;
  return h('div', { class: `goal-ring${pct >= 1 ? ' done' : ''}` },
    s('svg', { viewBox: '0 0 100 100' },
      s('circle', { cx: 50, cy: 50, r, class: 'ring-bg' }),
      pct > 0 ? s('circle', { cx: 50, cy: 50, r, class: 'ring-fg', 'stroke-dasharray': `${c * pct} ${c}`, transform: 'rotate(-90 50 50)' }) : null),
    h('div', { class: 'ring-label' }, h('b', null, Math.floor(seconds / 60)), h('small', null, `of ${goalMin} min`)));
}

export default {
  title: 'Home',
  mount(el) {
    const tip = pick(TIPS);
    const render = () => {
      const st = S.get();
      const L = S.levelInfo();
      const d = S.today();
      const streak = S.currentStreak();
      const hour = new Date().getHours();
      const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
      const next = ALL_LESSONS.find((l) => !st.lessons[l.id]);
      const recent = st.cleanHistory.slice(-20);
      const avgClean = recent.length ? Math.round(recent.reduce((a, b) => a + b.score, 0) / recent.length) : null;
      const quests = S.dailyQuests();

      const hero = h('section', { class: 'card hero' },
        h('div', { class: 'hero-main' },
          h('p', { class: 'eyebrow' }, greet),
          h('h2', null, `Level ${L.level} · ${L.title}`),
          h('div', { class: 'xp-bar big' }, h('div', { class: 'xp-fill', style: { width: `${Math.round(L.pct * 100)}%` } })),
          h('p', { class: 'muted' }, `${L.needed - L.into} XP to level ${L.level + 1}`),
          h('div', { class: 'hero-chips' },
            h('span', { class: `chip ${streak ? 'fire' : ''}` }, `🔥 ${streak} day streak`),
            h('span', { class: 'chip' }, `🏅 Best ${st.streak.best}`),
            h('span', { class: 'chip' }, `🏆 ${Object.keys(st.achievements).length} achievements`))),
        h('div', { class: 'hero-goal' }, goalRing(d.seconds, st.settings.dailyGoal), h('small', { class: 'muted' }, 'Today\'s practice')));

      const questCard = h('div', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, '⚔️ Daily quests'), h('small', { class: 'muted' }, 'New quests every day')),
        h('div', { class: 'quests' }, quests.map((q) => {
          const pct = Math.round((q.progress / q.target) * 100);
          const val = q.metric === 'seconds' ? `${Math.floor(q.progress / 60)}/${q.target / 60} min` : `${q.progress}/${q.target}`;
          return h('div', { class: `quest${q.claimed ? ' claimed' : q.done ? ' ready' : ''}` },
            h('span', { class: 'quest-icon' }, q.icon),
            h('div', { class: 'quest-body' },
              h('div', { class: 'quest-text' }, q.text),
              h('div', { class: 'meter' }, h('div', { class: 'meter-fill good', style: { width: `${pct}%` } })),
              h('small', { class: 'muted' }, val)),
            q.claimed ? h('span', { class: 'quest-done' }, '✓')
              : q.done ? h('button', { class: 'btn primary small', onclick: () => S.claimQuest(q.id) }, `Claim +${q.xp}`)
                : h('span', { class: 'quest-xp' }, `+${q.xp} XP`));
        })));

      const nextCard = next
        ? h('a', { class: 'card next-lesson', href: `#/lesson/${next.id}` },
          h('p', { class: 'eyebrow' }, 'Continue learning'),
          h('h3', null, next.title),
          h('p', { class: 'muted' }, `${next.minutes} min · +${next.xp} XP`),
          h('span', { class: 'btn primary' }, 'Start lesson →'))
        : h('div', { class: 'card next-lesson' }, h('p', { class: 'eyebrow' }, 'Curriculum complete'), h('h3', null, 'You finished every lesson! 🎓'), h('p', { class: 'muted' }, 'Keep sharpening your skills in the Lab and the games.'));

      const skills = h('div', { class: 'grid four' },
        h('div', { class: 'card skill' }, scoreRing(avgClean, { size: 76 }), h('div', null, h('b', null, 'Clean tone'), h('small', { class: 'muted' }, recent.length ? `avg of last ${recent.length} notes` : 'play notes in the Lab'))),
        h('div', { class: 'card skill' }, h('div', { class: 'skill-num' }, Object.keys(st.chordsPassed).length), h('div', null, h('b', null, 'Chords mastered'), h('small', { class: 'muted' }, Object.keys(st.chordsPassed).join(' · ') || 'pass a chord check'))),
        h('div', { class: 'card skill' }, h('div', { class: 'skill-num' }, `${Object.keys(st.lessons).length}/${ALL_LESSONS.length}`), h('div', null, h('b', null, 'Lessons'), h('small', { class: 'muted' }, 'theory & technique'))),
        h('div', { class: 'card skill' }, h('div', { class: 'skill-num' }, bestOf(st.best, 'rhythm:') ?? '–', h('small', null, bestOf(st.best, 'rhythm:') != null ? '%' : '')), h('div', null, h('b', null, 'Rhythm'), h('small', { class: 'muted' }, 'best Strum Sync accuracy'))));

      el.replaceChildren(
        hero,
        h('div', { class: 'grid two' }, questCard, h('div', { class: 'stack' }, nextCard, h('div', { class: 'card tip' }, h('p', { class: 'eyebrow' }, '💡 Coach\'s tip'), h('p', null, tip)))),
        h('h2', { class: 'section-title' }, 'Jump in'),
        h('div', { class: 'grid three quick' }, QUICK.map((q) => h('a', { class: 'card quick-card', href: q.href }, h('span', { class: 'quick-icon' }, q.icon), h('div', null, h('b', null, q.title), h('small', { class: 'muted' }, q.desc))))),
        h('h2', { class: 'section-title' }, 'Your skills'),
        skills);
    };
    render();
    let timer = null;
    const unsub = S.subscribe(() => { clearTimeout(timer); timer = setTimeout(render, 300); });
    return () => { unsub(); clearTimeout(timer); };
  },
};

function bestOf(best, prefix) {
  const vals = Object.entries(best).filter(([k]) => k.startsWith(prefix)).map(([, v]) => v);
  return vals.length ? Math.max(...vals) : null;
}
