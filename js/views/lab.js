// Clean Sound Lab: grades every note you play (tone, sustain, tuning, stability), checks chords
// by strum or string by string, and shows the hand coach alongside.
import { h, setTitle, scoreClass } from '../ui/dom.js';
import { engine } from '../audio/engine.js';
import { NoteTracker } from '../audio/analysis.js';
import { micGate, noteReport, levelMeter, seg } from '../ui/widgets.js';
import { fretboard } from '../ui/fretboard.js';
import { strumCheck, stringCheck } from '../ui/chordCheck.js';
import { handPanel } from '../ui/handPanel.js';
import { CHORDS, CHORD_NAMES } from '../music/chords.js';
import { fretToMidi, midiName, pcName, STRING_FULL } from '../music/theory.js';
import * as S from '../state.js';

const RANGES = {
  open: { label: 'Frets 0–3', frets: 3 },
  low: { label: 'Frets 0–5', frets: 5 },
  full: { label: 'Up to fret 12', frets: 12 },
};

export default {
  title: 'Clean Sound Lab',
  mount(el) {
    setTitle('Clean Sound Lab');
    const panel = handPanel();
    const main = h('div', { class: 'lab-main' });
    el.append(
      h('p', { class: 'lead' }, 'Play single notes or chords and get instant feedback on how clean they sound. Turn on the camera to see your fretting-hand posture at the same time.'),
      h('div', { class: 'lab-layout' }, main, h('div', { class: 'lab-side' }, panel.el)));
    let cleanup = null;
    micGate(main, () => { cleanup = buildLab(main); }, { why: 'The Lab listens to each note you play and grades its tone, sustain and tuning.' });
    return () => { cleanup?.(); panel.destroy(); };
  },
};

function buildLab(main) {
  let sub = null;
  const tabs = h('div', { class: 'tabs' });
  const content = h('div', { class: 'tab-content' });
  const TABS = [['notes', '🎵 Single notes', notesTab], ['chords', '🎸 Chords', chordsTab]];
  const setTab = (id) => {
    sub?.();
    [...tabs.children].forEach((b) => b.classList.toggle('active', b.dataset.id === id));
    content.replaceChildren();
    sub = TABS.find((t) => t[0] === id)[2](content);
  };
  tabs.append(...TABS.map(([id, label]) => h('button', { class: 'tab', 'data-id': id, onclick: () => setTab(id) }, label)));
  main.append(tabs, content);
  setTab('notes');
  return () => sub?.();
}

// ---------------- Single notes ----------------
function notesTab(root) {
  let mode = 'free', range = 'low', target = null;
  const session = [];
  let streak = 0, bestStreak = 0;

  const live = h('div', { class: 'live-note' }, '–');
  const liveSub = h('div', { class: 'muted' }, 'Pluck a note and let it ring');
  const meter = levelMeter();
  const report = h('div', { class: 'report-slot' }, h('div', { class: 'empty-state' }, 'Your note report appears here.'));
  const history = h('div', { class: 'history-bars' });
  const stats = h('div', { class: 'session-stats' });
  const targetBox = h('div', { class: 'target-box', hidden: true });
  const fb = fretboard({ frets: 12, markers: [] });
  const targetLabel = h('div', { class: 'target-label' });

  const modeSeg = seg([['free', 'Free play'], ['target', 'Target practice']], mode, (v) => { mode = v; targetBox.hidden = v !== 'target'; if (v === 'target') newTarget(); else tracker.setTarget(null); });
  const rangeSeg = seg(Object.entries(RANGES).map(([k, v]) => [k, v.label]), range, (v) => { range = v; newTarget(); });

  targetBox.append(h('div', { class: 'row gap wrap between' }, targetLabel, rangeSeg), h('div', { class: 'fb-scroll' }, fb.el));
  root.append(
    h('div', { class: 'row gap wrap between' }, modeSeg, h('small', { class: 'muted' }, 'Tip: one note at a time, let each one ring for at least a second.')),
    targetBox,
    h('div', { class: 'grid lab-grid' },
      h('div', { class: 'card live-card' }, h('div', { class: 'eyebrow' }, 'Hearing'), live, liveSub, meter.el),
      h('div', { class: 'card' }, h('div', { class: 'eyebrow' }, 'Session'), stats, history)),
    report);

  function newTarget() {
    const maxF = RANGES[range].frets;
    let t;
    do t = { s: Math.floor(Math.random() * 6), f: Math.floor(Math.random() * (maxF + 1)) };
    while (target && t.s === target.s && t.f === target.f);
    target = t;
    const m = fretToMidi(t.s, t.f);
    fb.setMarkers([{ ...t, label: pcName(m), cls: 'target' }]);
    targetLabel.innerHTML = `Play <b>${STRING_FULL[t.s].split(' (')[0]} string, ${t.f === 0 ? 'open' : `fret ${t.f}`}</b> <span class="muted">(${midiName(m)})</span>`;
    tracker.setTarget(m, t.f > 0);
  }

  function renderStats() {
    const scores = session.map((r) => r.score);
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : '–';
    const clean = session.filter((r) => r.score >= 75).length;
    stats.replaceChildren(
      statBox('Notes', session.length), statBox('Clean', clean), statBox('Average', avg), statBox('Clean streak', `${streak}${bestStreak > streak ? ` (best ${bestStreak})` : ''}`));
    history.replaceChildren(...session.slice(-36).map((r) => h('div', { class: `hbar ${scoreClass(r.score)}`, style: { height: `${Math.max(6, r.score)}%` }, title: `${r.ok ? `${r.name}${r.octave}` : 'muted'} · ${r.score}` })));
  }

  const tracker = new NoteTracker(engine, {
    onStart: () => { liveSub.textContent = 'Analysing…'; },
    onNote: (r) => {
      if (!r.ok && mode === 'free') { liveSub.textContent = 'That one was too short to grade. Let notes ring.'; return; }
      session.push(r);
      if (r.score >= 75) { streak++; bestStreak = Math.max(bestStreak, streak); } else streak = 0;
      if (r.ok) S.recordNote(r);
      report.replaceChildren(noteReport(r, { targetName: mode === 'target' && target ? midiName(fretToMidi(target.s, target.f)) : null }));
      liveSub.textContent = r.ok ? `${r.grade.label}: ${r.score}/100` : 'Muted note';
      renderStats();
      if (mode === 'target' && r.ok && r.match) setTimeout(newTarget, 600);
    },
  });

  renderStats();
  let lastShown = 0;
  return engine.on((f) => {
    meter.update();
    tracker.push(f);
    if (f.pitch && f.pitch.confidence > 0.85) {
      live.innerHTML = `${f.pitch.name}<sub>${f.pitch.octave}</sub>`;
      lastShown = f.t;
    } else if (f.t - lastShown > 1500) live.textContent = '–';
  });
}

// ---------------- Chords ----------------
function chordsTab(root) {
  let chord = 'Em', mode = 'strum', widget = null;
  const slot = h('div', { class: 'chord-slot' });
  const levels = [1, 2, 3, 4];
  const picker = h('div', { class: 'chord-picker' }, levels.map((lv) => h('div', { class: 'chord-row' },
    h('small', { class: 'muted' }, ['', 'Starter', 'Easy', 'Medium', 'Stretch'][lv]),
    CHORD_NAMES.filter((n) => CHORDS[n].level === lv).map((n) => h('button', { class: `chip-btn${n === chord ? ' active' : ''}${S.get().chordsPassed[n] ? ' passed' : ''}`, 'data-name': n, onclick: () => { chord = n; mount(); } }, n)))));
  const modeSeg = seg([['strum', 'Strum check'], ['strings', 'String by string']], mode, (v) => { mode = v; mount(); });
  const help = h('p', { class: 'fine' });
  root.append(picker, h('div', { class: 'row gap wrap between' }, modeSeg, help), slot);

  function mount() {
    widget?.destroy();
    picker.querySelectorAll('.chip-btn').forEach((b) => b.classList.toggle('active', b.dataset.name === chord));
    help.textContent = mode === 'strum'
      ? 'Strum once and let it ring. You\'ll see which notes of the chord sound, and which are missing.'
      : 'The precise check: pick one string at a time. Each string is graded on its own, which finds the exact finger that\'s muting.';
    widget = mode === 'strum' ? strumCheck(chord, { onPass: () => markPassed() }) : stringCheck(chord, { onDone: ({ good, all }) => { if (good === all) markPassed(); } });
    slot.replaceChildren(h('div', { class: 'card' }, widget.el));
  }
  function markPassed() {
    picker.querySelector(`[data-name="${chord}"]`)?.classList.add('passed');
  }
  mount();
  return () => widget?.destroy();
}

// ---------------- helpers ----------------
function statBox(label, value) {
  return h('div', { class: 'stat' }, h('b', null, value), h('small', null, label));
}

