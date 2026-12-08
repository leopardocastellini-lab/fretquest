// Persistent progress: XP & levels, streaks, daily quests, achievements, stats and settings.
// Stored in localStorage. UI modules subscribe to changes and to events (xp, levelup, achievement).
import { ALL_LESSONS, UNITS } from './lessons/data.js';

const KEY = 'fretquest.v1';

const fresh = () => ({
  version: 1,
  createdAt: Date.now(),
  onboarded: false,
  xp: 0,
  streak: { count: 0, best: 0, lastDay: null },
  days: {}, // 'YYYY-MM-DD' -> { seconds, counters: {}, claimed: [] }
  lessons: {}, // lessonId -> { stars, at }
  achievements: {}, // id -> timestamp
  totals: {}, // lifetime counters
  best: {}, // gameId(+variant) -> best score
  cleanHistory: [], // [{ t, score }]
  cleanStreak: 0,
  chordsPassed: {}, // chord name -> times passed
  settings: { handed: 'right', dailyGoal: 10, swapHands: false, a4: 440, latency: 0, sensitivity: 0, voiceHints: true },
});

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.version === 1) {
      const base = fresh();
      return { ...base, ...raw, settings: { ...base.settings, ...raw.settings }, streak: { ...base.streak, ...raw.streak } };
    }
  } catch { /* corrupted storage: start over */ }
  return fresh();
}

let state = load();
const subscribers = new Set();
const eventListeners = {};

export const get = () => state;
export function subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); }
export function on(type, fn) {
  (eventListeners[type] ||= new Set()).add(fn);
  return () => eventListeners[type].delete(fn);
}
function emit(type, detail) { for (const fn of eventListeners[type] || []) fn(detail); }

let saveQueued = false;
export function save() {
  if (saveQueued) return;
  saveQueued = true;
  queueMicrotask(() => {
    saveQueued = false;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
    for (const fn of subscribers) fn(state);
  });
}

// ---------- Dates & streak ----------
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function today() {
  return (state.days[dayKey()] ||= { seconds: 0, counters: {}, claimed: [] });
}
function markActive() {
  const k = dayKey();
  const st = state.streak;
  if (st.lastDay === k) return;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  st.count = st.lastDay === dayKey(y) ? st.count + 1 : 1;
  st.best = Math.max(st.best, st.count);
  st.lastDay = k;
}
/** Streak shown in the UI: still alive if you practised today or yesterday. */
export function currentStreak() {
  const st = state.streak;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  return st.lastDay === dayKey() || st.lastDay === dayKey(y) ? st.count : 0;
}

// ---------- XP & levels ----------
export const LEVEL_TITLES = [
  'Open-String Rookie', 'Fret Finder', 'Chord Apprentice', 'Strum Cadet', 'Riff Rookie', 'Groove Keeper',
  'Scale Runner', 'Fretboard Navigator', 'Stage Ready', 'Six-String Sage', 'Fretboard Wizard', 'Living Legend',
];
const xpForLevel = (L) => 50 * (L - 1) * L;
export function levelInfo(xp = state.xp) {
  let L = 1;
  while (xp >= xpForLevel(L + 1)) L++;
  const cur = xpForLevel(L), next = xpForLevel(L + 1);
  return { level: L, title: LEVEL_TITLES[Math.min(L - 1, LEVEL_TITLES.length - 1)], into: xp - cur, needed: next - cur, pct: (xp - cur) / (next - cur) };
}

export function addXP(amount, reason = '') {
  if (!amount) return;
  const before = levelInfo().level;
  state.xp += Math.round(amount);
  emit('xp', { amount: Math.round(amount), reason });
  const after = levelInfo().level;
  if (after > before) emit('levelup', levelInfo());
  checkAchievements();
  save();
}

// ---------- Counters ----------
export function track(metric, n = 1) {
  const d = today();
  d.counters[metric] = (d.counters[metric] || 0) + n;
  state.totals[metric] = (state.totals[metric] || 0) + n;
  markActive();
  checkAchievements();
  save();
}

export function addPractice(seconds) {
  today().seconds += seconds;
  state.totals.seconds = (state.totals.seconds || 0) + seconds;
  markActive();
  checkAchievements();
  save();
}

/** Record a graded single note from the Clean Sound Lab or lessons. Returns XP earned. */
export function recordNote(report) {
  if (!state.achievements.first_note) unlock('first_note');
  state.totals.notes = (state.totals.notes || 0) + 1;
  state.cleanHistory.push({ t: Date.now(), score: report.score });
  if (state.cleanHistory.length > 400) state.cleanHistory.splice(0, state.cleanHistory.length - 400);
  let xp = 0;
  if (report.score >= 75) {
    state.cleanStreak++;
    if (state.cleanStreak >= 10) unlock('clean_streak_10');
    track('cleanNotes');
    xp = report.score >= 90 ? 4 : 2;
    addXP(xp, report.score >= 90 ? 'Crystal-clear note' : 'Clean note');
  } else {
    state.cleanStreak = 0;
    markActive();
    save();
  }
  return xp;
}

export function recordChordPass(name) {
  state.chordsPassed[name] = (state.chordsPassed[name] || 0) + 1;
  track('chordChecks');
  addXP(8, `Clean ${name} chord`);
}

export function recordBest(id, score) {
  const prev = state.best[id];
  const isNew = prev == null || score > prev;
  if (isNew) state.best[id] = score;
  save();
  return { isNew: isNew && prev != null, prev };
}

export function completeLesson(id, stars, xp) {
  const prev = state.lessons[id];
  if (!prev) {
    state.lessons[id] = { stars, at: Date.now() };
    track('lessons');
    addXP(xp, 'Lesson complete');
    return xp;
  }
  if (stars > prev.stars) {
    prev.stars = stars;
    addXP(10, 'Lesson improved');
    return 10;
  }
  save();
  return 0;
}

export function setSetting(key, value) {
  state.settings[key] = value;
  save();
}

export function setOnboarded() { state.onboarded = true; save(); }

export function resetAll() {
  state = fresh();
  state.onboarded = true;
  save();
}

// ---------- Daily quests ----------
const QUEST_POOL = [
  { id: 'clean15', icon: '✨', text: 'Play 15 clean notes', metric: 'cleanNotes', target: 15, xp: 40 },
  { id: 'lesson1', icon: '🎓', text: 'Complete a lesson', metric: 'lessons', target: 1, xp: 40 },
  { id: 'chords3', icon: '🎸', text: 'Pass 3 chord checks', metric: 'chordChecks', target: 3, xp: 40 },
  { id: 'hunter15', icon: '🏹', text: 'Hunt down 15 notes in Note Hunter', metric: 'noteHunterHits', target: 15, xp: 40 },
  { id: 'ear8', icon: '👂', text: 'Get 8 Ear Trainer answers right', metric: 'earCorrect', target: 8, xp: 35 },
  { id: 'fret20', icon: '🗺️', text: 'Name 20 notes in Fretboard Quiz', metric: 'fretQuizCorrect', target: 20, xp: 35 },
  { id: 'changes20', icon: '🔁', text: 'Make 20 chord changes', metric: 'chordChanges', target: 20, xp: 45 },
  { id: 'rhythm24', icon: '🥁', text: 'Land 24 strums on the beat', metric: 'rhythmHits', target: 24, xp: 40 },
  { id: 'tune6', icon: '🎯', text: 'Tune all six strings', metric: 'tunedStrings', target: 6, xp: 25 },
];

function seeded(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

export function dailyQuests() {
  const d = today();
  const rnd = seeded(dayKey());
  const pool = [...QUEST_POOL].sort(() => rnd() - 0.5);
  const goal = state.settings.dailyGoal;
  const quests = [{ id: 'practice', icon: '⏱️', text: `Practise for ${goal} minutes`, metric: 'seconds', target: goal * 60, xp: 50 }, ...pool.slice(0, 2)];
  return quests.map((q) => {
    const value = q.metric === 'seconds' ? d.seconds : d.counters[q.metric] || 0;
    return { ...q, progress: Math.min(q.target, value), done: value >= q.target, claimed: d.claimed.includes(q.id) };
  });
}

export function claimQuest(id) {
  const q = dailyQuests().find((x) => x.id === id);
  if (!q || q.claimed || !q.done) return;
  today().claimed.push(id);
  addXP(q.xp, 'Daily quest');
}

// ---------- Achievements ----------
const THEORY_IDS = UNITS.filter((u) => u.kind === 'theory').flatMap((u) => u.lessons.map((l) => l.id));
const chordCount = (s) => Object.keys(s.chordsPassed).length;

export const ACHIEVEMENTS = [
  { id: 'first_note', icon: '🎵', name: 'Hello, Guitar', desc: 'Play your first note for the coach' },
  { id: 'tuned', icon: '🎯', name: 'Perfectly Tuned', desc: 'Tune all six strings' },
  { id: 'clean_1', icon: '✨', name: 'First Clean Note', desc: 'Score 75+ on a single note', check: (s) => (s.totals.cleanNotes || 0) >= 1 },
  { id: 'clean_50', icon: '💎', name: 'Crystal Collector', desc: 'Play 50 clean notes', check: (s) => (s.totals.cleanNotes || 0) >= 50 },
  { id: 'clean_streak_10', icon: '🔥', name: 'Clean Streak', desc: '10 clean notes in a row' },
  { id: 'chord_1', icon: '🎸', name: 'First Chord', desc: 'Pass a chord check', check: (s) => chordCount(s) >= 1 },
  { id: 'chord_5', icon: '📚', name: 'Chord Collector', desc: 'Pass checks on 5 different chords', check: (s) => chordCount(s) >= 5 },
  { id: 'lesson_1', icon: '🎓', name: 'Student', desc: 'Finish your first lesson', check: (s) => Object.keys(s.lessons).length >= 1 },
  { id: 'theory_all', icon: '🧠', name: 'Theory Brain', desc: 'Finish every theory lesson', check: (s) => THEORY_IDS.every((id) => s.lessons[id]) },
  { id: 'lessons_all', icon: '🏆', name: 'Graduate', desc: 'Finish every lesson', check: (s) => ALL_LESSONS.every((l) => s.lessons[l.id]) },
  { id: 'streak_3', icon: '📅', name: 'Habit Forming', desc: 'Practise 3 days in a row', check: (s) => s.streak.count >= 3 },
  { id: 'streak_7', icon: '🗓️', name: 'Week Warrior', desc: 'Practise 7 days in a row', check: (s) => s.streak.count >= 7 },
  { id: 'hour', icon: '⏱️', name: 'Hour of Power', desc: 'Practise for 60 minutes in total', check: (s) => (s.totals.seconds || 0) >= 3600 },
  { id: 'hunter_20', icon: '🏹', name: 'Note Hunter', desc: 'Hit 20 notes in one Note Hunter round' },
  { id: 'changes_30', icon: '🔁', name: 'Quick Changes', desc: '30 chord changes in one minute' },
  { id: 'rhythm_90', icon: '🥁', name: 'Human Metronome', desc: '90%+ accuracy in Strum Sync' },
  { id: 'ear_10', icon: '👂', name: 'Golden Ears', desc: '10/10 in Ear Trainer' },
  { id: 'fret_30', icon: '🗺️', name: 'Fretboard Navigator', desc: '30 correct in one Fretboard Quiz' },
  { id: 'good_form', icon: '🖐️', name: 'Good Form', desc: 'Hold good fretting posture for 2 minutes in total', check: (s) => (s.totals.goodFormSec || 0) >= 120 },
  { id: 'posture_pro', icon: '🧍', name: 'Posture Pro', desc: '3 minutes of good posture in one Posture Coach session' },
  { id: 'level_5', icon: '⭐', name: 'Rising Star', desc: 'Reach level 5', check: (s) => levelInfo(s.xp).level >= 5 },
  { id: 'level_10', icon: '🌟', name: 'Stage Ready', desc: 'Reach level 10', check: (s) => levelInfo(s.xp).level >= 10 },
];

export function unlock(id) {
  if (state.achievements[id]) return;
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  if (!def) return;
  state.achievements[id] = Date.now();
  emit('achievement', def);
  addXP(25, `Achievement: ${def.name}`);
}

let checking = false;
function checkAchievements() {
  if (checking) return;
  checking = true;
  for (const a of ACHIEVEMENTS) if (a.check && !state.achievements[a.id] && a.check(state)) unlock(a.id);
  checking = false;
}
