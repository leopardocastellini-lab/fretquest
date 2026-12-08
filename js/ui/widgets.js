// Reusable widgets: microphone gate, meters, note report card, chroma bars, metronome.
import { h, s, scoreClass } from './dom.js';
import { engine } from '../audio/engine.js';
import { Metronome } from '../audio/synth.js';
import { pcName } from '../music/theory.js';
import { toast } from './effects.js';
import { TIPS } from '../audio/analysis.js';
import { illo } from './illustrations.js';

/** Show an "enable microphone" card until the mic is running, then call render(). */
export function micGate(container, render, { why = 'The coach needs to hear your guitar.' } = {}) {
  if (engine.running) { render(); return; }
  const btn = h('button', { class: 'btn primary big' }, '🎤 Enable microphone');
  const card = h('div', { class: 'card mic-gate' },
    h('div', { class: 'mic-gate-icon' }, '🎤'),
    h('h3', null, 'Turn on your microphone'),
    h('p', null, why),
    h('ul', { class: 'fine-list' },
      h('li', null, 'Sit about 30–60 cm from your laptop or mic, in a quiet room.'),
      h('li', null, 'On an electric guitar, use a clean tone (no distortion) so notes are easy to analyse.'),
      h('li', null, 'Headphones help, so the app doesn\'t hear its own sounds.')),
    btn);
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      await engine.start();
      card.remove();
      render();
    } catch (e) {
      btn.disabled = false;
      toast(e.name === 'NotAllowedError' ? 'Microphone access was blocked. Allow it from the icon in the address bar.' : e.name === 'InsecureContext' ? e.message : `Could not start the microphone: ${e.message}`, { type: 'bad', icon: '🎤', timeout: 6000 });
    }
  };
  container.append(card);
}

export function levelMeter() {
  const fill = h('div', { class: 'meter-fill' });
  const el = h('div', { class: 'meter level' }, fill);
  return {
    el,
    update() {
      const v = engine.level();
      fill.style.width = `${Math.round(v * 100)}%`;
      fill.className = `meter-fill ${v > 0.92 ? 'bad' : 'good'}`;
    },
  };
}

export function scoreRing(score, { size = 92, label = '' } = {}) {
  const r = 38, c = 2 * Math.PI * r;
  const pct = score == null ? 0 : score / 100;
  return h('div', { class: `score-ring ${scoreClass(score)}`, style: { width: `${size}px`, height: `${size}px` } },
    s('svg', { viewBox: '0 0 92 92' },
      s('circle', { cx: 46, cy: 46, r, class: 'ring-bg' }),
      pct > 0 ? s('circle', { cx: 46, cy: 46, r, class: 'ring-fg', 'stroke-dasharray': `${c * pct} ${c}`, transform: 'rotate(-90 46 46)' }) : null),
    h('div', { class: 'ring-label' }, h('b', null, score == null ? '–' : score), label ? h('small', null, label) : null));
}

function metricRow(name, value, hint) {
  return h('div', { class: 'metric-row' },
    h('span', { class: 'metric-name' }, name),
    h('div', { class: 'meter' }, h('div', { class: `meter-fill ${scoreClass(value)}`, style: { width: `${value}%` } })),
    h('span', { class: 'metric-val' }, hint));
}

/** A picture that explains the most important tip, if there is one. */
function tipPicture(tips) {
  if (tips.includes(TIPS.dead) || tips.includes(TIPS.short)) return illo('fretHand', false, { caption: 'Often a flat finger resting on the string. Arch it so only the tip touches.', cls: 'tip-illo' });
  if (tips.includes(TIPS.buzz)) return illo('fingerPlacement', true, { caption: 'Press just behind the fret wire', cls: 'tip-illo' });
  return null;
}

/** Detailed card for one analysed note (from analyzeNote). */
export function noteReport(r, { targetName = null } = {}) {
  if (!r.ok) {
    return h('div', { class: 'note-report bad' },
      h('div', { class: 'nr-head' }, scoreRing(r.score, { label: 'Muted' }), h('div', null, h('h3', null, 'No clear note'), h('p', { class: 'muted' }, 'The string didn\'t ring long enough to hear a pitch.'))),
      h('ul', { class: 'tips' }, r.tips.map((t) => h('li', null, t))),
      tipPicture(r.tips));
  }
  const cents = r.cents > 0 ? `+${r.cents}¢` : `${r.cents}¢`;
  return h('div', { class: `note-report ${r.grade.cls}` },
    h('div', { class: 'nr-head' },
      scoreRing(r.score, { label: r.grade.label }),
      h('div', null,
        h('h3', null, `${r.name}${r.octave}`, targetName ? h('span', { class: `match ${r.match ? 'yes' : 'no'}` }, r.match ? '✓ target' : `✕ wanted ${targetName}`) : null),
        h('p', { class: 'muted' }, `Rang for ${r.sustain.toFixed(1)} s · ${cents} · wobble ±${r.wobble}¢`))),
    h('div', { class: 'metrics' },
      metricRow('Tone', r.scores.tone, r.scores.tone >= 75 ? 'clean' : r.scores.tone >= 50 ? 'some buzz' : 'buzzy'),
      metricRow('Sustain', r.scores.sustain, `${r.sustain.toFixed(1)} s`),
      metricRow('Tuning', r.scores.tune, cents),
      metricRow('Stability', r.scores.stability, `±${r.wobble}¢`)),
    h('ul', { class: 'tips' }, r.tips.map((t) => h('li', null, t))),
    tipPicture(r.tips));
}

/** 12 bars showing how much of each pitch class is sounding; chord tones are highlighted. */
export function chromaBars(chordPcs = []) {
  const bars = [];
  const el = h('div', { class: 'chroma' }, Array.from({ length: 12 }, (_, p) => {
    const fill = h('div', { class: 'chroma-fill' });
    bars.push(fill);
    return h('div', { class: `chroma-col${chordPcs.includes(p) ? ' tone' : ''}` }, h('div', { class: 'chroma-bar' }, fill), h('span', null, pcName(p)));
  }));
  return {
    el,
    update(chroma) { chroma.forEach((v, p) => { bars[p].style.height = `${Math.round(v * 100)}%`; }); },
    setTones(pcs) { [...el.children].forEach((c, p) => c.classList.toggle('tone', pcs.includes(p))); },
  };
}

/** Metronome with BPM slider and a flashing beat indicator. */
export function metronomeWidget({ bpm = 80 } = {}) {
  const dots = Array.from({ length: 4 }, () => h('span', { class: 'beat-dot' }));
  const label = h('b', null, bpm);
  const slider = h('input', { type: 'range', min: 40, max: 160, value: bpm, oninput: () => { label.textContent = slider.value; met.bpm = Number(slider.value); } });
  const met = new Metronome({
    bpm,
    onBeat: ({ beat, perfTime }) => {
      setTimeout(() => {
        dots.forEach((d, i) => d.classList.toggle('on', i === beat % 4));
        dots[beat % 4].classList.toggle('accent', beat % 4 === 0);
      }, Math.max(0, perfTime - performance.now()));
    },
  });
  const btn = h('button', { class: 'btn primary', onclick: () => {
    if (met.running) { met.stop(); btn.textContent = '▶ Start'; dots.forEach((d) => d.classList.remove('on')); } else { met.start(); btn.textContent = '■ Stop'; }
  } }, '▶ Start');
  const el = h('div', { class: 'metronome' }, h('div', { class: 'beat-dots' }, dots), h('div', { class: 'row gap center' }, btn, h('label', { class: 'bpm' }, slider, label, ' BPM')));
  return { el, destroy: () => met.stop() };
}

/** Segmented control. options: [[value, label]] */
export function seg(options, value, onChange) {
  const el = h('div', { class: 'seg' });
  el.append(...options.map(([v, label]) => h('button', {
    class: v === value ? 'active' : '',
    onclick: (e) => {
      el.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
      e.currentTarget.classList.add('active');
      onChange(v);
    },
  }, label)));
  return el;
}
