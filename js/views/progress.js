// Progress: stats, practice calendar, clean-tone trend, achievements, and settings.
import { h, s, setTitle, fmtDuration } from '../ui/dom.js';
import * as S from '../state.js';
import { engine } from '../audio/engine.js';
import { ALL_LESSONS } from '../lessons/data.js';
import { modal, toast } from '../ui/effects.js';

// Sequential ramp (one hue, amber) stepped for the dark surface: dim = little, bright = a lot.
const RAMP = ['#2c2621', '#5a3f17', '#8a5c16', '#c27d12', '#f5a524'];

export default {
  title: 'Progress',
  mount(el) {
    setTitle('Progress');
    const st = S.get();
    const t = st.totals;
    const clean = st.cleanHistory;
    const avgAll = clean.length ? Math.round(clean.reduce((a, b) => a + b.score, 0) / clean.length) : null;

    el.append(
      h('div', { class: 'grid stats-grid' },
        stat('⏱️', fmtDuration(t.seconds || 0), 'practised'),
        stat('🎵', t.notes || 0, 'notes graded'),
        stat('✨', t.cleanNotes || 0, 'clean notes'),
        stat('📖', `${Object.keys(st.lessons).length}/${ALL_LESSONS.length}`, 'lessons'),
        stat('🎸', Object.keys(st.chordsPassed).length, 'chords mastered'),
        stat('🔥', st.streak.best, 'best streak (days)')),
      h('div', { class: 'grid two' },
        h('div', { class: 'card' }, h('h3', null, 'Practice calendar'), h('p', { class: 'muted fine' }, 'Minutes played per day, last 16 weeks'), calendar(st)),
        h('div', { class: 'card' }, h('h3', null, 'Clean-tone trend'), h('p', { class: 'muted fine' }, avgAll == null ? 'Play notes in the Clean Sound Lab to see your trend.' : `Score of each graded note (0–100). All-time average ${avgAll}.`), trend(clean))),
      h('h2', { class: 'section-title' }, `Achievements · ${Object.keys(st.achievements).length}/${S.ACHIEVEMENTS.length}`),
      h('div', { class: 'achievements' }, S.ACHIEVEMENTS.map((a) => {
        const got = st.achievements[a.id];
        return h('div', { class: `ach ${got ? 'got' : 'locked'}`, title: got ? `Unlocked ${new Date(got).toLocaleDateString()}` : 'Locked' },
          h('span', { class: 'ach-icon' }, got ? a.icon : '🔒'), h('div', null, h('b', null, a.name), h('small', null, a.desc)));
      })),
      h('h2', { class: 'section-title' }, 'Settings'),
      settings());
  },
};

function stat(icon, value, label) {
  return h('div', { class: 'card stat-card' }, h('span', { class: 'stat-icon' }, icon), h('b', null, value), h('small', { class: 'muted' }, label));
}

/** Draws an SVG at the container's real pixel width (so text stays readable) and redraws on resize. */
function responsive(draw, height) {
  const box = h('div', { class: 'chart-box', style: { minHeight: `${height}px` } });
  let lastW = 0;
  const ro = new ResizeObserver(() => {
    if (!box.isConnected) { ro.disconnect(); return; }
    const w = Math.floor(box.clientWidth);
    if (w > 0 && w !== lastW) { lastW = w; box.replaceChildren(draw(w)); }
  });
  ro.observe(box);
  return box;
}

function calendar(st) {
  const weeks = 16, gap = 3, labelW = 30;
  const today = new Date();
  // Columns are Monday-start weeks, ending with the current week
  const end = new Date(today);
  end.setDate(end.getDate() + (6 - ((today.getDay() + 6) % 7)));
  const first = new Date(end);
  first.setDate(first.getDate() - weeks * 7 + 1);
  const goal = st.settings.dailyGoal;
  const tip = h('div', { class: 'chart-tip', hidden: true });
  const days = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(first);
    d.setDate(first.getDate() + i);
    if (d > today) continue;
    const mins = Math.floor((st.days[S.dayKey(d)]?.seconds || 0) / 60);
    days.push({ i, d, mins, level: mins === 0 ? 0 : mins < goal * 0.34 ? 1 : mins < goal * 0.67 ? 2 : mins < goal ? 3 : 4 });
  }
  const chart = responsive((width) => {
    const cell = Math.max(8, Math.min(20, Math.floor((width - labelW) / weeks) - gap));
    const W = labelW + weeks * (cell + gap), H = 7 * (cell + gap);
    const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'calendar', role: 'img', 'aria-label': 'Practice minutes per day' });
    ['Mon', '', 'Wed', '', 'Fri', '', ''].forEach((t, r) => t && svg.append(s('text', { x: 0, y: r * (cell + gap) + cell / 2 + 4, class: 'cal-lbl' }, t)));
    for (const day of days) {
      const label = `${day.d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}: ${day.mins} min`;
      svg.append(s('rect', {
        x: labelW + Math.floor(day.i / 7) * (cell + gap), y: (day.i % 7) * (cell + gap), width: cell, height: cell, rx: 3, fill: RAMP[day.level], class: 'cal-cell',
        onpointerenter: (e) => { tip.hidden = false; tip.textContent = label; place(tip, e); },
        onpointermove: (e) => place(tip, e),
        onpointerleave: () => { tip.hidden = true; },
      }));
    }
    return svg;
  }, 7 * 17);
  const played = days.filter((d) => d.mins);
  const legend = h('div', { class: 'cal-legend' }, h('small', { class: 'muted' }, 'Less'), RAMP.map((c) => h('span', { style: { background: c } })), h('small', { class: 'muted' }, `More (goal ${goal} min)`));
  const table = h('details', { class: 'data-table' }, h('summary', null, 'View as table'),
    played.length ? h('table', null, h('tr', null, h('th', null, 'Day'), h('th', null, 'Minutes')), played.slice(-30).reverse().map((d) => h('tr', null, h('td', null, d.d.toLocaleDateString()), h('td', null, d.mins))))
      : h('p', { class: 'muted fine' }, 'No practice recorded yet.'));
  return h('div', { class: 'chart-wrap' }, chart, tip, legend, table);
}

function place(tip, e) {
  const r = tip.parentElement.getBoundingClientRect();
  tip.style.left = `${Math.min(e.clientX - r.left + 12, r.width - 150)}px`;
  tip.style.top = `${e.clientY - r.top - 40}px`;
}

function trend(history) {
  const data = history.slice(-120);
  const H = 220, L = 34, R = 12, T = 14, B = 26;
  const tip = h('div', { class: 'chart-tip', hidden: true });
  const avg = data.map((_, i) => {
    const win = data.slice(Math.max(0, i - 9), i + 1);
    return win.reduce((a, b) => a + b.score, 0) / win.length;
  });
  const chart = responsive((W) => {
    const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'trend', role: 'img', 'aria-label': 'Clean-tone score trend' });
    const y = (v) => T + (1 - v / 100) * (H - T - B);
    for (const g of [0, 25, 50, 75, 100]) {
      svg.append(s('line', { x1: L, x2: W - R, y1: y(g), y2: y(g), class: g === 75 ? 'grid-line goal' : 'grid-line' }));
      svg.append(s('text', { x: L - 8, y: y(g) + 4, class: 'axis-lbl', 'text-anchor': 'end' }, g));
    }
    svg.append(s('text', { x: L + 6, y: y(75) - 6, class: 'axis-lbl' }, 'clean ≥ 75'));
    if (data.length < 2) {
      svg.append(s('text', { x: (L + W) / 2, y: H / 2, class: 'axis-lbl', 'text-anchor': 'middle' }, 'Not enough notes yet'));
      return svg;
    }
    const x = (i) => L + (i / (data.length - 1)) * (W - L - R);
    data.forEach((d, i) => svg.append(s('circle', { cx: x(i), cy: y(d.score), r: 3, class: 'trend-dot' })));
    svg.append(s('path', { d: avg.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(''), class: 'trend-line' }));
    const last = avg[avg.length - 1];
    svg.append(s('text', { x: x(data.length - 1) - 6, y: last > 85 ? y(last) + 18 : y(last) - 8, class: 'trend-end', 'text-anchor': 'end' }, Math.round(last)));
    svg.append(s('text', { x: L, y: H - 6, class: 'axis-lbl' }, `${data.length} notes ago`));
    svg.append(s('text', { x: W - R, y: H - 6, class: 'axis-lbl', 'text-anchor': 'end' }, 'latest'));
    // Hover: crosshair + tooltip
    const cross = s('line', { y1: T, y2: H - B, class: 'crosshair', visibility: 'hidden' });
    const marker = s('circle', { r: 5, class: 'trend-marker', visibility: 'hidden' });
    const hit = s('rect', {
      x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent',
      onpointermove: (e) => {
        const r = svg.getBoundingClientRect();
        const i = Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left - L) / (W - L - R)) * (data.length - 1))));
        for (const [k, v] of [['x1', x(i)], ['x2', x(i)], ['visibility', 'visible']]) cross.setAttribute(k, v);
        for (const [k, v] of [['cx', x(i)], ['cy', y(avg[i])], ['visibility', 'visible']]) marker.setAttribute(k, v);
        tip.hidden = false;
        tip.innerHTML = `<b>Note score ${data[i].score}</b><br>10-note average ${Math.round(avg[i])}<br><small>${new Date(data[i].t).toLocaleString()}</small>`;
        place(tip, e);
      },
      onpointerleave: () => { cross.setAttribute('visibility', 'hidden'); marker.setAttribute('visibility', 'hidden'); tip.hidden = true; },
    });
    svg.append(cross, marker, hit);
    return svg;
  }, H);
  return h('div', { class: 'chart-wrap' }, chart, tip,
    data.length >= 2 ? h('div', { class: 'chart-legend' }, h('span', { class: 'lg-dot' }), h('small', null, 'each note'), h('span', { class: 'lg-line' }), h('small', null, '10-note average')) : null);
}

function settings() {
  const st = S.get().settings;
  const handed = h('select', { onchange: () => S.setSetting('handed', handed.value) }, h('option', { value: 'right' }, 'Right-handed'), h('option', { value: 'left' }, 'Left-handed'));
  handed.value = st.handed;
  const goal = h('select', { onchange: () => S.setSetting('dailyGoal', Number(goal.value)) }, [5, 10, 15, 20, 30, 45, 60].map((m) => h('option', { value: m }, `${m} min`)));
  goal.value = String(st.dailyGoal);
  const sens = h('select', { onchange: () => S.setSetting('sensitivity', Number(sens.value)) },
    h('option', { value: -6 }, 'High (quiet guitar / far mic)'), h('option', { value: 0 }, 'Normal'), h('option', { value: 6 }, 'Low (noisy room)'));
  sens.value = String(st.sensitivity);
  const swap = h('input', { type: 'checkbox', checked: st.swapHands, onchange: () => S.setSetting('swapHands', swap.checked) });
  const device = h('select', { onchange: async () => { try { await engine.start(device.value || null); toast('Input switched', { type: 'good', icon: '🎤' }); } catch (e) { toast(`Could not use that input: ${e.message}`, { type: 'bad' }); } } }, h('option', { value: '' }, 'Default microphone'));
  engine.listInputs().then((list) => {
    list.forEach((d, i) => device.append(h('option', { value: d.deviceId }, d.label || `Input ${i + 1}`)));
    device.value = engine.deviceId || '';
  }).catch(() => {});
  const latency = h('span', null, `${st.latency} ms`);
  return h('div', { class: 'card settings' },
    field('Playing hand', handed, 'Decides which hand the camera treats as the fretting hand.'),
    field('Daily goal', goal),
    field('Microphone input', device, 'Using an audio interface or USB guitar cable? Pick it here. Device names appear after you allow the mic.'),
    field('Mic sensitivity', sens, 'Raise it if soft notes aren\'t detected; lower it if room noise triggers notes.'),
    field('Rhythm latency correction', latency, 'Set it with "Calibrate" in Strum Sync.'),
    field('Swap hand labels', swap, 'Turn on if the camera mixes up your fretting and strumming hands.'),
    field('Phone', h('a', { href: '#/phone' }, '📱 Use FretQuest on your phone →'), 'Practise with your phone over your home Wi-Fi.'),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn ghost small', onclick: exportData }, '⬇ Export progress'),
      h('button', { class: 'btn danger small', onclick: reset }, 'Reset all progress')));
}

function field(label, control, hint) {
  return h('label', { class: 'field' }, h('span', null, label), control, hint ? h('small', { class: 'muted' }, hint) : null);
}

function exportData() {
  const blob = new Blob([JSON.stringify(S.get(), null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `fretquest-progress-${S.dayKey()}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function reset() {
  const ok = await modal(h('p', null, 'This deletes all XP, streaks, lessons, achievements and stats on this computer. It can\'t be undone.'),
    { title: 'Reset all progress?', actions: [{ label: 'Cancel', value: false }, { label: 'Delete everything', primary: true, value: true }] });
  if (ok) { S.resetAll(); location.hash = '#/home'; toast('Progress reset.', { icon: '↺' }); }
}
