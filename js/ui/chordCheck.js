// Chord coaching widgets used by lessons and the Clean Sound Lab:
//  - strumCheck: strum once, see which chord notes ring (and which don't)
//  - stringCheck: pick the chord one string at a time; each string gets its own clean-note grade
import { h } from './dom.js';
import { engine } from '../audio/engine.js';
import { ChordListener, NoteTracker } from '../audio/analysis.js';
import { judgeChord } from '../audio/chroma.js';
import { CHORDS, chordPcs, stringsWithPc } from '../music/chords.js';
import { TUNING, STRING_FULL, STRING_NUMBERS, pcName, midiName } from '../music/theory.js';
import { chordDiagram } from './chordDiagram.js';
import { chromaBars, levelMeter } from './widgets.js';
import * as S from '../state.js';
import { illo } from './illustrations.js';

const stringList = (ss) => ss.map((s) => `string ${STRING_NUMBERS[s]} (${STRING_FULL[s].split(' (')[0]})`).join(' or ');

/** Human feedback for a judged strum. */
export function chordFeedback(j, name) {
  const c = CHORDS[name];
  const lines = [];
  if (j.pass) lines.push(`Clean ${name}! Every note of the chord is ringing.`);
  for (const p of j.missing) {
    const ss = stringsWithPc(name, p);
    lines.push(`${pcName(p)} isn't ringing. That's ${stringList(ss)}. Check that no finger is touching it, and press firmly with the fingertip.`);
  }
  if (j.extra.length) {
    const muted = c.frets.map((f, s) => (f < 0 ? STRING_NUMBERS[s] : null)).filter(Boolean);
    lines.push(`Extra note${j.extra.length > 1 ? 's' : ''} ${j.extra.map((p) => pcName(p)).join(', ')} ringing${muted.length ? `. Don't strum string${muted.length > 1 ? 's' : ''} ${muted.join(' & ')}` : ''}, and double-check your frets.`);
  }
  const label = pcName(c.root) + c.q;
  if (!j.pass && j.detected !== label) lines.push(`It sounded more like ${j.detected}.`);
  if (!j.pass && !j.missing.length && !j.extra.length) lines.push('Close! Let the chord ring and strum all the strings evenly.');
  return lines;
}

export function strumCheck(name, { onPass, onResult, compact = false } = {}) {
  const diagram = chordDiagram(name);
  const bars = chromaBars(chordPcs(name));
  const meter = levelMeter();
  const status = h('div', { class: 'check-status' }, `Strum ${name} once and let it ring…`);
  const feedback = h('ul', { class: 'tips' });
  const picture = h('div');
  const el = h('div', { class: `strum-check${compact ? ' compact' : ''}` },
    h('div', { class: 'sc-left' }, diagram.el),
    h('div', { class: 'sc-right' }, status, meter.el, h('div', { class: 'chroma-wrap' }, h('small', { class: 'muted' }, 'Notes heard (chord tones highlighted)'), bars.el), feedback, picture));
  let lastPass = 0;
  const listener = new ChordListener(engine, {
    onChroma: (chroma) => {
      bars.update(chroma);
      const j = judgeChord(chroma, name);
      status.className = `check-status ${j.pass ? 'good' : 'bad'}`;
      status.textContent = j.pass ? `✓ ${name}: ${j.match}% match` : `✕ Not quite (${j.match}% match)`;
      feedback.replaceChildren(...chordFeedback(j, name).map((t) => h('li', null, t)));
      picture.replaceChildren(...(j.missing.length && !compact ? [illo('fretHand', false, { caption: 'A missing note is usually a flat finger touching that string', cls: 'tip-illo' })] : []));
      onResult?.(j);
      if (j.pass && performance.now() - lastPass > 2500) {
        lastPass = performance.now();
        S.recordChordPass(name);
        onPass?.(j);
      }
    },
  });
  const off = engine.on((f) => {
    meter.update();
    listener.push(f);
    if (f.onset && f.loud) { status.className = 'check-status'; status.textContent = 'Listening…'; }
  });
  return { el, destroy: off };
}

export function stringCheck(name, { onDone } = {}) {
  const c = CHORDS[name];
  const strings = c.frets.map((f, s) => (f >= 0 ? s : -1)).filter((s) => s >= 0);
  const diagram = chordDiagram(name);
  const prompt = h('div', { class: 'check-status' });
  const rows = h('div', { class: 'string-results' });
  const meter = levelMeter();
  const restart = h('button', { class: 'btn ghost small', onclick: () => reset() }, '↺ Start over');
  const muted = c.frets.map((f, s) => (f < 0 ? STRING_NUMBERS[s] : null)).filter(Boolean);
  const el = h('div', { class: 'strum-check' },
    h('div', { class: 'sc-left' }, diagram.el, restart),
    h('div', { class: 'sc-right' }, prompt, meter.el, rows,
      muted.length ? h('p', { class: 'fine' }, `String${muted.length > 1 ? 's' : ''} ${muted.join(' & ')} (✕) shouldn't sound at all, so skip ${muted.length > 1 ? 'them' : 'it'}.`) : null));

  let idx = 0;
  const results = [];
  const tracker = new NoteTracker(engine, { maxDuration: 1.6, targetSustain: 1.0, onNote: (r) => grade(r) });

  function setPrompt() {
    const s = strings[idx];
    strings.forEach((x) => { if (!results[strings.indexOf(x)]) diagram.setStatus(x, ''); });
    diagram.setStatus(s, 'active');
    const f = c.frets[s];
    prompt.className = 'check-status';
    prompt.innerHTML = `Pick <b>string ${STRING_NUMBERS[s]}</b> (${STRING_FULL[s].split(' (')[0]}${f ? `, fret ${f}` : ', open'}) and let it ring <span class="muted">· ${idx + 1}/${strings.length}</span>`;
    tracker.setTarget(TUNING[s] + f, f > 0);
  }

  function grade(r) {
    if (idx >= strings.length) return;
    const s = strings[idx];
    const expected = TUNING[s] + c.frets[s];
    const status = r.ok && r.match && r.score >= 70 ? 'good' : r.ok && r.match && r.score >= 45 ? 'ok' : 'bad';
    results[idx] = { s, status, r };
    diagram.setStatus(s, status);
    const tip = !r.ok ? 'Dead: the string is muted. A finger is probably touching it.'
      : !r.match ? `Heard ${r.name}${r.octave}, expected ${midiName(expected)}. Wrong fret, or the string isn't pressed down.`
        : status === 'good' ? 'Rings clean.' : r.tips[0];
    rows.append(h('div', { class: `sr-row ${status}` },
      h('b', null, `${STRING_NUMBERS[s]} · ${midiName(expected)}`),
      h('span', { class: 'sr-score' }, r.ok ? r.score : '–'),
      h('span', { class: 'sr-tip' }, tip)));
    idx++;
    if (idx < strings.length) setPrompt();
    else finish();
  }

  function finish() {
    const good = results.filter((x) => x.status === 'good').length;
    const all = results.length;
    diagram.setStatus(strings[strings.length - 1], results[results.length - 1].status);
    prompt.className = `check-status ${good === all ? 'good' : 'ok'}`;
    prompt.textContent = good === all ? `✓ All ${all} strings ring clean!` : `${good} of ${all} strings ring clean. Fix the red ones, then start over.`;
    tracker.setTarget(null);
    if (good === all) S.recordChordPass(name);
    onDone?.({ good, all });
  }

  function reset() {
    idx = 0;
    results.length = 0;
    rows.replaceChildren();
    diagram.clear();
    tracker.reset();
    setPrompt();
  }

  reset();
  const off = engine.on((f) => { meter.update(); if (idx < strings.length) tracker.push(f); });
  return { el, destroy: off };
}
