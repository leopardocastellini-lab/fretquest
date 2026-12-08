// Lesson map and lesson player.
import { h, setTitle } from '../ui/dom.js';
import * as S from '../state.js';
import { UNITS, ALL_LESSONS, lessonById } from '../lessons/data.js';
import { engine } from '../audio/engine.js';
import { NoteTracker, StablePitch } from '../audio/analysis.js';
import { pluck, sequence, strum } from '../audio/synth.js';
import { fretboard } from '../ui/fretboard.js';
import { chordDiagram } from '../ui/chordDiagram.js';
import { micGate, noteReport, levelMeter, metronomeWidget } from '../ui/widgets.js';
import { strumCheck } from '../ui/chordCheck.js';
import { handPanel } from '../ui/handPanel.js';
import { chordMidis } from '../music/chords.js';
import { TUNING, STRING_FULL, fretToMidi, midiName, pcName, pcOf } from '../music/theory.js';
import { confetti } from '../ui/effects.js';
import { illo, illoPair } from '../ui/illustrations.js';

const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

function isUnlocked(unit, i, st) {
  return i === 0 || !!st.lessons[unit.lessons[i - 1].id];
}

export const lessonsView = {
  title: 'Lessons',
  mount(el) {
    setTitle('Lessons');
    const st = S.get();
    const nextId = ALL_LESSONS.find((l) => !st.lessons[l.id])?.id;
    el.append(h('p', { class: 'lead' }, 'Theory and technique tracks run side by side. Switch between them whenever you like. Lessons in a unit unlock one after another.'));
    for (const unit of UNITS) {
      const done = unit.lessons.filter((l) => st.lessons[l.id]).length;
      el.append(h('section', { class: 'unit' },
        h('div', { class: 'unit-head' },
          h('span', { class: 'unit-icon' }, unit.icon),
          h('div', null, h('h2', null, unit.title, h('span', { class: `tag ${unit.kind}` }, unit.kind)), h('p', { class: 'muted' }, unit.blurb)),
          h('div', { class: 'unit-progress' }, h('b', null, `${done}/${unit.lessons.length}`), h('div', { class: 'meter' }, h('div', { class: 'meter-fill good', style: { width: `${(done / unit.lessons.length) * 100}%` } })))),
        h('div', { class: 'lesson-grid' }, unit.lessons.map((l, i) => {
          const rec = st.lessons[l.id];
          const open = isUnlocked(unit, i, st);
          const cls = rec ? 'done' : open ? (l.id === nextId ? 'next' : 'open') : 'locked';
          const body = [
            h('div', { class: 'lc-num' }, rec ? '✓' : open ? i + 1 : '🔒'),
            h('div', { class: 'lc-body' }, h('b', null, l.title), h('small', { class: 'muted' }, `${l.minutes} min · +${l.xp} XP`)),
            rec ? h('span', { class: 'lc-stars' }, stars(rec.stars)) : l.id === nextId ? h('span', { class: 'chip small' }, 'Up next') : null,
          ];
          return open ? h('a', { class: `lesson-card ${cls}`, href: `#/lesson/${l.id}` }, body) : h('div', { class: `lesson-card ${cls}`, title: 'Finish the previous lesson to unlock' }, body);
        }))));
    }
  },
};

export const lessonView = {
  title: 'Lesson',
  mount(el, [id]) {
    const lesson = lessonById(id);
    if (!lesson) { location.hash = '#/lessons'; return; }
    setTitle(lesson.title);
    let idx = 0, mistakes = 0, skipped = 0, stepCleanup = null;

    const bar = h('div', { class: 'lesson-progress' }, lesson.steps.map(() => h('span')));
    const body = h('div', { class: 'lesson-body' });
    const backBtn = h('button', { class: 'btn ghost', onclick: () => go(idx - 1) }, '← Back');
    const skipBtn = h('button', { class: 'btn ghost', onclick: () => { skipped++; go(idx + 1); } }, 'Skip step');
    const nextBtn = h('button', { class: 'btn primary', onclick: () => go(idx + 1) }, 'Continue →');
    const wrap = h('div', { class: 'lesson-player' },
      h('div', { class: 'lesson-top' }, h('a', { href: '#/lessons', class: 'muted' }, '← All lessons'), bar),
      h('div', { class: 'card lesson-card-main' }, body),
      h('div', { class: 'lesson-nav' }, backBtn, h('div', { class: 'spacer' }), skipBtn, nextBtn));
    el.append(wrap);

    const ctx = {
      done() { nextBtn.disabled = false; nextBtn.classList.add('pulse'); },
      mistake() { mistakes++; },
    };

    function go(i) {
      if (i < 0) return;
      try { stepCleanup?.(); } catch (e) { console.error(e); }
      stepCleanup = null;
      if (i >= lesson.steps.length) return finish();
      idx = i;
      [...bar.children].forEach((sp, j) => { sp.className = j < idx ? 'done' : j === idx ? 'cur' : ''; });
      const step = lesson.steps[idx];
      const interactive = ['quiz', 'play', 'playPc', 'chordcheck', 'tune'].includes(step.t);
      nextBtn.disabled = interactive;
      nextBtn.classList.remove('pulse');
      nextBtn.textContent = idx === lesson.steps.length - 1 ? 'Finish ✓' : 'Continue →';
      skipBtn.hidden = !['play', 'playPc', 'chordcheck', 'tune'].includes(step.t);
      backBtn.disabled = idx === 0;
      body.replaceChildren();
      const renderer = STEPS[step.t];
      stepCleanup = renderer ? renderer(body, step, ctx) : null;
      if (!interactive) ctx.done();
    }

    function finish() {
      const penalty = mistakes + skipped * 2;
      const st = penalty === 0 ? 3 : penalty <= 2 ? 2 : 1;
      const xp = S.completeLesson(lesson.id, st, lesson.xp);
      confetti(1600);
      const unit = UNITS.find((u) => u.lessons.some((l) => l.id === lesson.id));
      const i = unit.lessons.findIndex((l) => l.id === lesson.id);
      const nextInUnit = unit.lessons[i + 1];
      const nextAny = ALL_LESSONS.find((l) => !S.get().lessons[l.id]);
      const next = nextInUnit || nextAny;
      wrap.replaceChildren(h('div', { class: 'card lesson-done' },
        h('div', { class: 'big-stars' }, stars(st)),
        h('h2', null, 'Lesson complete!'),
        h('p', null, lesson.title),
        xp ? h('p', { class: 'xp-gain' }, `+${xp} XP`) : h('p', { class: 'muted' }, 'Already completed. Try for more stars next time!'),
        h('p', { class: 'muted' }, st === 3 ? 'Perfect run!' : `${mistakes} wrong answer${mistakes === 1 ? '' : 's'}, ${skipped} skipped step${skipped === 1 ? '' : 's'}.`),
        h('div', { class: 'row gap center' },
          h('a', { class: 'btn ghost', href: '#/lessons' }, 'All lessons'),
          next ? h('a', { class: 'btn primary', href: `#/lesson/${next.id}` }, `Next: ${next.title} →`) : null)));
    }

    go(0);
    return () => { try { stepCleanup?.(); } catch { /* ignore */ } };
  },
};

// ---------- Step renderers: (container, step, ctx) → optional cleanup ----------
const html = (markup) => h('div', { class: 'lesson-text', html: markup || '' });

function posLabel({ s, f }) {
  return `${STRING_FULL[s].split(' (')[0]} string, ${f === 0 ? 'open' : `fret ${f}`}`;
}

const STEPS = {
  text: (c, st) => { c.append(html(st.html)); },

  illo: (c, st) => {
    c.append(html(st.html), st.pair
      ? illoPair(st.pair, st.good || 'Do this', st.bad || 'Avoid this')
      : h('div', { class: 'illo-row' }, st.items.map(([name, good, caption]) => illo(name, good, { caption }))));
  },

  fret: (c, st) => {
    c.append(html(st.html), h('div', { class: 'fb-scroll' }, fretboard({ frets: st.frets || 12, markers: st.markers }).el));
  },

  chord: (c, st) => {
    c.append(html(st.html), h('div', { class: 'row gap wrap center' }, st.chords.map((n) => chordDiagram(n).el)));
  },

  listen: (c, st) => {
    c.append(html(st.html), h('div', { class: 'row gap wrap' }, st.items.map((it) => h('button', {
      class: 'btn ghost',
      onclick: () => {
        if (it.chords) it.chords.forEach((n, i) => strum(chordMidis(n), { when: i * 1.3, dur: 1.4 }));
        else if (it.mode === 'strum') strum(it.notes);
        else sequence(it.notes, { gap: it.notes.length > 4 ? 0.38 : 0.6 });
      },
    }, '🔊 ', it.label))));
  },

  link: (c, st) => {
    c.append(html(st.html), h('a', { class: 'btn primary', href: st.href }, `${st.label} →`));
  },

  metronome: (c, st) => {
    const m = metronomeWidget({ bpm: st.bpm });
    c.append(html(st.html), m.el);
    return m.destroy;
  },

  hand: (c, st) => {
    const p = handPanel({ title: 'Hand check' });
    c.append(html(st.html), p.el);
    return p.destroy;
  },

  quiz: (c, st, ctx) => {
    const explain = h('div', { class: 'quiz-explain', hidden: true }, st.explain);
    let solved = false;
    const opts = st.options.map((o, i) => h('button', {
      class: 'quiz-opt',
      onclick: (e) => {
        if (solved) return;
        if (i === st.answer) {
          solved = true;
          e.currentTarget.classList.add('right');
          explain.hidden = false;
          ctx.done();
        } else {
          e.currentTarget.classList.add('wrong');
          e.currentTarget.disabled = true;
          ctx.mistake();
        }
      },
    }, o));
    c.append(h('h3', { class: 'quiz-q' }, st.q), h('div', { class: 'quiz-opts' }, opts), explain);
  },

  play: (c, st, ctx) => {
    c.append(html(st.html));
    const box = h('div');
    c.append(box);
    let off = null;
    micGate(box, () => { off = st.mode === 'seq' ? playSequence(box, st, ctx) : playClean(box, st, ctx); });
    return () => off?.();
  },

  playPc: (c, st, ctx) => {
    c.append(html(st.html));
    const box = h('div');
    c.append(box);
    let off = null;
    micGate(box, () => {
      const status = h('div', { class: 'check-status' }, `Listening for ${st.label}…`);
      const meter = levelMeter();
      const heard = h('div', { class: 'heard' });
      box.append(status, meter.el, heard);
      const sp = new StablePitch({
        onStable: (m) => {
          heard.textContent = `Heard ${midiName(m)}`;
          if (pcOf(m) === st.pc) {
            status.className = 'check-status good';
            status.textContent = `✓ That's an ${st.label} (${midiName(m)})!`;
            ctx.done();
          }
        },
      });
      off = engine.on((f) => { meter.update(); sp.push(f); });
    });
    return () => off?.();
  },

  chordcheck: (c, st, ctx) => {
    c.append(html(st.html));
    const box = h('div');
    c.append(box);
    let w = null;
    micGate(box, () => { w = strumCheck(st.chord, { onPass: () => ctx.done() }); box.append(w.el); });
    return () => w?.destroy();
  },

  tune: (c, st, ctx) => {
    c.append(html(st.html));
    const box = h('div');
    c.append(box);
    let off = null;
    micGate(box, () => {
      const tuned = new Set();
      const chips = TUNING.map((m) => h('div', { class: 'tune-chip' }, h('b', null, pcName(m)), h('small', null, '–')));
      const status = h('div', { class: 'check-status' }, 'Pluck any open string');
      box.append(h('div', { class: 'tune-chips' }, chips), status, h('p', { class: 'fine' }, 'For a full-size tuner with reference tones, open the ', h('a', { href: '#/tuner' }, 'Tuner'), '.'));
      let hold = null, holdIdx = null;
      off = engine.on((f) => {
        const p = f.pitch;
        if (!p || p.confidence < 0.8) { hold = null; return; }
        let sIdx = 0, best = Infinity;
        TUNING.forEach((m, i) => { if (Math.abs(p.midiFloat - m) < best) { best = Math.abs(p.midiFloat - m); sIdx = i; } });
        if (best > 2.5) return;
        const cents = Math.round((p.midiFloat - TUNING[sIdx]) * 100);
        chips.forEach((ch, i) => ch.classList.toggle('active', i === sIdx));
        chips[sIdx].lastChild.textContent = `${cents > 0 ? '+' : ''}${cents}¢`;
        status.textContent = Math.abs(cents) <= 10 ? `${pcName(TUNING[sIdx])} string in tune, hold it…` : cents < 0 ? `${pcName(TUNING[sIdx])} string too low: tighten` : `${pcName(TUNING[sIdx])} string too high: loosen`;
        if (Math.abs(cents) <= 10) {
          if (holdIdx !== sIdx) { hold = f.t; holdIdx = sIdx; }
          if (f.t - hold > 500 && !tuned.has(sIdx)) {
            tuned.add(sIdx);
            chips[sIdx].classList.add('tuned');
            S.track('tunedStrings');
            if (tuned.size === 6) {
              S.unlock('tuned');
              status.className = 'check-status good';
              status.textContent = '✓ All six strings in tune!';
              ctx.done();
            }
          }
        } else hold = null;
      });
    });
    return () => off?.();
  },
};

/** Lesson step: play each target note cleanly (graded by the NoteTracker). */
function playClean(box, st, ctx) {
  let i = 0;
  const target = () => st.targets[i];
  const fb = fretboard({ frets: Math.max(5, ...st.targets.map((t) => t.f + 1)), markers: [] });
  const status = h('div', { class: 'check-status' });
  const meter = levelMeter();
  const report = h('div');
  box.append(h('div', { class: 'fb-scroll' }, fb.el), status, meter.el, report);
  const tracker = new NoteTracker(engine, {
    onNote: (r) => {
      report.replaceChildren(noteReport(r, { targetName: midiName(fretToMidi(target().s, target().f)) }));
      if (r.ok) S.recordNote(r);
      if (r.ok && r.match && r.score >= (st.minScore ?? 55)) {
        i++;
        if (i >= st.targets.length) {
          status.className = 'check-status good';
          status.textContent = `✓ Nice: ${r.grade.label.toLowerCase()} (${r.score}/100)`;
          tracker.setTarget(null);
          ctx.done();
        } else show();
      } else {
        status.className = 'check-status bad';
        status.textContent = r.ok && r.match ? `Almost: ${r.score}/100. Try again, aiming for ${st.minScore ?? 55}+` : 'Not quite. Read the tip below and try again.';
      }
    },
    onStart: () => { status.className = 'check-status'; status.textContent = 'Listening…'; },
  });
  function show() {
    const t = target();
    fb.setMarkers([{ ...t, label: pcName(fretToMidi(t.s, t.f)), cls: 'target' }]);
    tracker.setTarget(fretToMidi(t.s, t.f), t.f > 0);
    status.className = 'check-status';
    status.textContent = `Play: ${posLabel(t)} (${midiName(fretToMidi(t.s, t.f))})`;
  }
  show();
  return engine.on((f) => { meter.update(); tracker.push(f); });
}

/** Lesson step: play a sequence of notes in order (just needs the right pitch). */
function playSequence(box, st, ctx) {
  let i = 0;
  const frets = Math.max(5, ...st.targets.map((t) => t.f + 1));
  const fb = fretboard({ frets, markers: [] });
  const status = h('div', { class: 'check-status' });
  const meter = levelMeter();
  const heard = h('div', { class: 'heard muted' }, '');
  box.append(h('div', { class: 'fb-scroll' }, fb.el), status, meter.el, heard);
  const render = () => fb.setMarkers(st.targets.map((t, j) => ({ ...t, label: pcName(fretToMidi(t.s, t.f)), cls: j < i ? 'hit' : j === i ? 'target' : 'scale' })));
  const prompt = () => {
    if (i >= st.targets.length) return;
    const t = st.targets[i];
    status.className = 'check-status';
    status.textContent = `Note ${i + 1} of ${st.targets.length}: ${posLabel(t)} (${pcName(fretToMidi(t.s, t.f))})`;
  };
  const sp = new StablePitch({
    holdMs: 100,
    onStable: (m) => {
      if (i >= st.targets.length) return;
      const want = fretToMidi(st.targets[i].s, st.targets[i].f);
      heard.textContent = `Heard ${midiName(m)}`;
      if (pcOf(m) === pcOf(want) && Math.abs(m - want) <= 12) {
        i++;
        render();
        if (i >= st.targets.length) {
          status.className = 'check-status good';
          status.textContent = '✓ Sequence complete!';
          S.addXP(5, 'Sequence played');
          ctx.done();
        } else prompt();
      }
    },
  });
  render();
  prompt();
  return engine.on((f) => { meter.update(); sp.push(f); });
}
