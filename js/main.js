// App shell: navigation, top bar (level, XP, streak), mic toggle, practice timer, celebrations.
import { engine } from './audio/engine.js';
import * as synth from './audio/synth.js';
import { hands } from './vision/hands.js';
import * as S from './state.js';
import { h } from './ui/dom.js';
import { toast, xpFloat, confetti, modal } from './ui/effects.js';
import { setA4 } from './music/theory.js';
import home from './views/home.js';
import tuner from './views/tuner.js';
import { lessonsView, lessonView } from './views/lessons.js';
import lab from './views/lab.js';
import { gamesView, gameView } from './views/games.js';
import progress from './views/progress.js';
import posture from './views/posture.js';
import phone from './views/phone.js';
import { keepAwake } from './ui/wakelock.js';

const ROUTES = { home, tuner, lessons: lessonsView, lesson: lessonView, lab, posture, games: gamesView, game: gameView, progress, phone };
// [route, icon, label, short label for the phone tab bar]
const NAV = [
  ['home', '🏠', 'Home', 'Home'],
  ['tuner', '🎯', 'Tuner', 'Tuner'],
  ['lessons', '📖', 'Lessons', 'Learn'],
  ['lab', '✨', 'Clean Sound Lab', 'Lab'],
  ['posture', '🧍', 'Posture Coach', 'Posture'],
  ['games', '🎮', 'Games', 'Games'],
  ['progress', '🏆', 'Progress', 'Stats'],
];

// ---------- Navigation ----------
const nav = document.getElementById('nav');
nav.append(...NAV.map(([id, icon, label, short]) => h('a', { href: `#/${id}`, 'data-route': id, title: label },
  h('span', { class: 'nav-icon' }, icon), h('span', { class: 'nav-label' }, label), h('span', { class: 'nav-short' }, short))));

let cleanup = null;
function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const name = ROUTES[parts[0]] ? parts[0] : 'home';
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  const view = document.getElementById('view');
  view.replaceChildren();
  window.scrollTo(0, 0);
  const mod = ROUTES[name];
  document.getElementById('page-title').textContent = mod.title || 'FretQuest';
  document.title = `${mod.title || 'Guitar Coach'} · FretQuest`;
  const navKey = { lesson: 'lessons', game: 'games' }[name] || name;
  nav.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.dataset.route === navKey));
  try {
    const res = mod.mount(view, parts.slice(1));
    cleanup = typeof res === 'function' ? res : null;
  } catch (e) {
    console.error(e);
    view.append(h('div', { class: 'card' }, h('h3', null, 'Something went wrong'), h('pre', { class: 'fine' }, String(e.stack || e))));
  }
}
window.addEventListener('hashchange', route);

// ---------- Top bar ----------
const $ = (id) => document.getElementById(id);
function renderTop() {
  const L = S.levelInfo();
  $('streak-count').textContent = S.currentStreak();
  $('level-num').textContent = L.level;
  $('level-title').textContent = L.title;
  $('xp-fill').style.width = `${Math.round(L.pct * 100)}%`;
  $('xp-text').textContent = `${L.into} / ${L.needed} XP`;
}
S.subscribe(renderTop);
renderTop();

S.on('xp', ({ amount }) => xpFloat(amount));
S.on('levelup', (L) => {
  confetti(2200);
  modal(h('div', { class: 'levelup' }, h('div', { class: 'lvl-big' }, L.level), h('p', null, 'New title: ', h('b', null, L.title)), h('p', { class: 'muted' }, 'Keep practising — every clean note counts.')), { title: '🎉 Level up!', actions: [{ label: 'Rock on', primary: true }] });
});
S.on('achievement', (a) => {
  toast(h('div', null, h('b', null, 'Achievement unlocked: '), a.name, h('br'), h('small', null, a.desc)), { icon: a.icon, type: 'gold', timeout: 4800 });
});

// ---------- Microphone toggle + level meter ----------
const micBtn = $('mic-btn');
const micTop = $('mic-btn-top');
engine.onStatus((e) => {
  keepAwake('mic', e.running && !e.loopback);
  micBtn.classList.toggle('on', e.running);
  micTop.classList.toggle('on', e.running);
  $('mic-label').textContent = e.running ? (e.loopback ? 'Test input' : 'Mic on') : 'Mic off';
});
async function toggleMic() {
  if (engine.running) { engine.stop(); return; }
  try { await engine.start(); } catch (e) {
    toast(e.name === 'NotAllowedError' ? 'Microphone access was blocked. Allow it from the icon in the address bar.' : e.name === 'InsecureContext' ? e.message : `Microphone error: ${e.message}`, { type: 'bad', icon: '🎤', timeout: 6000 });
  }
}
micBtn.addEventListener('click', toggleMic);
micTop.addEventListener('click', toggleMic);
(function meterLoop() {
  $('mic-meter').style.width = `${engine.running ? Math.round(engine.level() * 100) : 0}%`;
  requestAnimationFrame(meterLoop);
})();

// ---------- Practice timer: counts seconds while you're actually playing ----------
setInterval(() => {
  if (engine.running && !engine.loopback && performance.now() - engine.lastSoundAt < 8000) S.addPractice(1);
}, 1000);

// ---------- Settings that live outside the state module ----------
function applySettings() {
  const st = S.get().settings;
  setA4(st.a4);
  engine.sensitivity = st.sensitivity;
}
S.subscribe(applySettings);
applySettings();

// ---------- First visit ----------
async function onboarding() {
  const st = S.get().settings;
  const handed = h('select', null, h('option', { value: 'right' }, 'Right-handed (fret with left hand)'), h('option', { value: 'left' }, 'Left-handed (fret with right hand)'));
  handed.value = st.handed;
  const goal = h('select', null, [5, 10, 15, 20, 30].map((m) => h('option', { value: m }, `${m} minutes a day`)));
  goal.value = String(st.dailyGoal);
  await modal(h('div', { class: 'onboard' },
    h('p', null, 'FretQuest listens to your guitar to coach a ', h('b', null, 'clean sound'), ', can watch your hands through the webcam, and teaches the music theory you need — with XP, streaks and games to keep it fun.'),
    h('label', { class: 'field' }, h('span', null, 'How do you play?'), handed),
    h('label', { class: 'field' }, h('span', null, 'Daily practice goal'), goal),
    h('p', { class: 'fine' }, 'Everything runs in your browser. Audio and video are analysed live and never uploaded. Progress is saved on this computer.')),
  { title: '🎸 Welcome to FretQuest', actions: [{ label: 'Let\'s go', primary: true, value: true }], dismissable: false });
  S.setSetting('handed', handed.value);
  S.setSetting('dailyGoal', Number(goal.value));
  S.setOnboarded();
}

// Debug handle for the browser console, and ?loopback to test without a guitar.
window.fq = { engine, synth, hands, S };
if (new URLSearchParams(location.search).has('loopback')) {
  window.addEventListener('pointerdown', () => engine.startLoopback(), { once: true });
}

route();
if (!S.get().onboarded) onboarding();

// Installable app + offline support, only on real HTTPS hosting (not while developing locally).
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
