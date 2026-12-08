// Posture Coach: live camera feed with a body + hand skeleton overlay, a live checklist,
// on-screen and spoken hints, rewards for holding good posture, and an illustrated guide.
import { h, setTitle } from '../ui/dom.js';
import { hands, CONNECTIONS } from '../vision/hands.js';
import { PostureAnalyzer, CHECKS } from '../vision/posture.js';
import { illo, illoPair, GUIDE } from '../ui/illustrations.js';
import { scoreRing } from '../ui/widgets.js';
import { engine } from '../audio/engine.js';
import { modal, toast } from '../ui/effects.js';
import * as S from '../state.js';

const COLOR = { good: '#3ddc84', warn: '#ffcc4d', bad: '#ff5d5d', na: '#a8998a' };
const ICON = { good: '✓', warn: '!', bad: '✕', na: '–' };
const guideFor = (id) => GUIDE.find((g) => g.id === id);
const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

export default {
  title: 'Posture Coach',
  mount(el) {
    setTitle('Posture Coach');
    const st = S.get().settings;
    const analyzer = new PostureAnalyzer({ fretSide: st.handed === 'left' ? 'right' : 'left' });

    // ---------- Camera area ----------
    const video = h('video', { class: 'cam-video', playsinline: true, muted: true });
    const canvas = h('canvas', { class: 'cam-canvas' });
    const banner = h('div', { class: 'pc-banner', hidden: true });
    const calibBox = h('div', { class: 'pc-calib', hidden: true });
    const offMsg = h('div', { class: 'cam-msg' },
      illo('framing', true, { labels: false, cls: 'pc-off-illo' }),
      h('div', null, h('b', null, 'Set up your camera')),
      h('small', null, 'Sit 1–1.5 m from the camera so it sees you from head to waist, with both hands and the guitar neck.'));
    const startBtn = h('button', { class: 'btn primary', onclick: () => toggle() }, '📷 Start Posture Coach');
    const recalBtn = h('button', { class: 'btn ghost small', disabled: true, onclick: () => calibrate() }, '↺ Recalibrate');
    const voice = h('input', { type: 'checkbox', checked: st.voiceHints !== false, onchange: () => { S.setSetting('voiceHints', voice.checked); if (!voice.checked) speechSynthesis?.cancel(); } });
    const swapBtn = h('button', { class: 'btn ghost small', title: 'Use this if the fretting and strumming hands are labelled the wrong way round', onclick: () => { S.setSetting('swapHands', !S.get().settings.swapHands); hands.swap = !!S.get().settings.swapHands; } }, '⇄ Swap hands');
    const ringSlot = h('div', { class: 'pc-ring' }, scoreRing(null, { size: 84, label: 'posture' }));
    const streakEl = h('b', null, '0:00');
    const bestEl = h('b', null, '0:00');
    const totalEl = h('b', null, '0:00');

    const camCard = h('div', { class: 'card pc-cam-card' },
      h('div', { class: 'cam-wrap pc-cam' }, video, canvas, banner, calibBox, offMsg),
      h('div', { class: 'pc-bar' },
        ringSlot,
        h('div', { class: 'pc-timers' },
          h('div', null, h('small', null, 'Good-posture streak'), streakEl),
          h('div', null, h('small', null, 'Best streak'), bestEl),
          h('div', null, h('small', null, 'Good posture today'), totalEl)),
        h('div', { class: 'pc-controls' }, startBtn,
          h('div', { class: 'row gap wrap' }, recalBtn, swapBtn, h('label', { class: 'check small' }, voice, ' 🔈 Speak hints')))));

    // ---------- Checklist ----------
    const rows = {};
    const list = h('div', { class: 'pc-list' }, CHECKS.map((c) => {
      const g = guideFor(c.guide);
      const statusEl = h('span', { class: 'pc-status' }, ICON.na);
      const detailEl = h('small', { class: 'muted' }, 'Waiting for the camera');
      const row = h('button', { class: 'pc-check na', title: 'Show how', onclick: () => showGuide(c.guide) },
        h('div', { class: 'pc-thumb' }, illo(g.illo, true, { labels: false })),
        h('div', { class: 'pc-check-body' }, h('b', null, c.name), detailEl),
        statusEl);
      rows[c.id] = { row, statusEl, detailEl };
      return row;
    }));
    const side = h('div', { class: 'card pc-side' },
      h('div', { class: 'card-head' }, h('h3', null, 'Live checklist'), h('small', { class: 'muted' }, 'tap a row to see how')),
      list,
      h('p', { class: 'fine' }, 'The camera sees body angles, not the guitar itself, so treat these as friendly reminders, not exact measurements. Everything runs in your browser.'));

    // ---------- Guide gallery ----------
    const gallery = h('div', { class: 'guide-grid' }, GUIDE.map((g) => h('div', { class: 'card guide-card' },
      h('h3', null, g.title),
      g.pair ? illoPair(g.illo, 'Do this', 'Avoid this') : h('div', { class: 'illo-single' }, illo(g.illo, true)),
      h('p', { class: 'muted' }, g.text))));

    el.append(
      h('p', { class: 'lead' }, 'Turn on the camera, play or hold your guitar, and the coach checks your posture live: shoulders, head, back, guitar angle, fretting wrist, fingertips and strumming arm. Problems show up as hints on screen, and can be spoken aloud while you play.'),
      h('div', { class: 'pc-layout' }, camCard, side),
      h('h2', { class: 'section-title' }, '📖 Posture & technique guide'),
      gallery);

    // ---------- Live loop ----------
    let off = null, calibTimer = null, phase = 'off'; // off → countdown → calibrating → live
    let goodSince = null, bestMs = 0, sessionGoodMs = 0, lastT = null, rewarded = 0, unflushedMs = 0;
    let lastSpoken = { id: null, at: 0 }, spokenAt = {};
    totalEl.textContent = fmt((S.today().counters.goodFormSec || 0) * 1000);

    async function toggle() {
      if (hands.running) return stop();
      const s2 = S.get().settings;
      hands.fretSide = s2.handed === 'left' ? 'right' : 'left';
      hands.swap = !!s2.swapHands;
      analyzer.fretSide = hands.fretSide;
      startBtn.disabled = true;
      offMsg.hidden = false;
      const msg = offMsg.children[1];
      try {
        await hands.start(video, (m) => { msg.innerHTML = `<b>${m}</b>`; }, { pose: true });
        offMsg.hidden = true;
        video.closest('.cam-wrap').style.aspectRatio = `${video.videoWidth || 4} / ${video.videoHeight || 3}`; // phones in portrait send portrait video
        startBtn.textContent = '■ Stop';
        recalBtn.disabled = false;
        off = hands.on(onFrame);
        calibrate();
      } catch (e) {
        msg.innerHTML = `<b>${e.name === 'NotAllowedError' ? 'Camera permission was blocked.' : 'Camera or model unavailable.'}</b>`;
        offMsg.children[2].textContent = e.name === 'NotAllowedError' ? 'Allow the camera from the icon in the address bar, then try again.' : `The first start needs an internet connection to download the models. (${e.message || e.name})`;
      } finally {
        startBtn.disabled = false;
      }
    }

    function stop() {
      off?.(); off = null;
      clearInterval(calibTimer);
      hands.stop();
      flush();
      speechSynthesis?.cancel();
      startBtn.textContent = '📷 Start Posture Coach';
      recalBtn.disabled = true;
      offMsg.hidden = false;
      offMsg.children[1].innerHTML = '<b>Camera is off</b>';
      banner.hidden = true;
      calibBox.hidden = true;
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      goodSince = null;
      phase = 'off';
    }

    function calibrate() {
      clearInterval(calibTimer);
      phase = 'countdown';
      banner.hidden = true;
      let n = 3;
      calibBox.hidden = false;
      const showCount = () => calibBox.replaceChildren(h('div', { class: 'pc-calib-inner' }, h('div', { class: 'pc-calib-num' }, n), h('b', null, 'Get into your best posture'), h('small', null, 'Sit tall, shoulders relaxed, guitar in playing position, eyes on the screen.')));
      showCount();
      calibTimer = setInterval(() => {
        n--;
        if (n > 0) return showCount();
        clearInterval(calibTimer);
        phase = 'calibrating';
        analyzer.startCalibration(performance.now());
      }, 1000);
    }

    function onFrame(out) {
      const dims = { w: video.videoWidth || 640, h: video.videoHeight || 480 };
      const r = analyzer.update(out, dims, out.t);
      draw(out, r, dims);
      if (phase === 'countdown') return;
      if (r.calib) {
        calibBox.hidden = false;
        calibBox.replaceChildren(h('div', { class: 'pc-calib-inner' },
          h('div', { class: 'pc-calib-bar' }, h('div', { style: { width: `${Math.round((r.calib.progress || 0) * 100)}%` } })),
          h('b', null, out.pose ? 'Calibrating… hold still' : 'Can\'t see you yet. Adjust the camera'),
          h('small', null, 'Learning what your relaxed, upright posture looks like')));
        return;
      }
      if (phase === 'calibrating') {
        phase = 'live';
        calibBox.hidden = true;
        toast('Calibrated! The coach is now watching your posture.', { icon: '🧍', type: 'good' });
      }
      render(r, out.t);
    }

    function render(r, now) {
      for (const c of CHECKS) {
        const ch = r.checks[c.id];
        const row = rows[c.id];
        row.row.className = `pc-check ${ch.status}${r.focus === c.id ? ' focus' : ''}`;
        row.statusEl.textContent = ICON[ch.status];
        const text = ch.status === 'good' || ch.status === 'na' ? ch.detail : `${ch.detail}. ${ch.hint || ''}`;
        if (row.detailEl.textContent !== text) row.detailEl.textContent = text || '';
      }
      ringSlot.replaceChildren(scoreRing(r.score, { size: 84, label: 'posture' }));

      // Hint banner + voice
      if (r.focus) {
        const ch = r.checks[r.focus];
        banner.hidden = false;
        banner.className = `pc-banner ${ch.status}`;
        const txt = `💡 ${ch.hint}`;
        if (banner.textContent !== txt) banner.textContent = txt;
        speak(r.focus, now);
      } else banner.hidden = true;

      // Good-posture timers & rewards
      const dt = lastT ? Math.min(200, now - lastT) : 0;
      lastT = now;
      const good = r.score != null && r.score >= 75 && r.checks.framing.status !== 'bad';
      if (good) {
        goodSince ??= now;
        sessionGoodMs += dt;
        unflushedMs += dt;
      } else if (goodSince != null) goodSince = null;
      const streak = goodSince ? now - goodSince : 0;
      bestMs = Math.max(bestMs, streak);
      streakEl.textContent = fmt(streak);
      bestEl.textContent = fmt(bestMs);
      totalEl.textContent = fmt(((S.today().counters.goodFormSec || 0) * 1000) + unflushedMs);
      if (unflushedMs > 5000) flush();
      const minutes = Math.floor(sessionGoodMs / 60000);
      if (minutes > rewarded && rewarded < 6) {
        rewarded = minutes;
        S.addXP(5, 'A minute of good posture');
        toast(`${minutes} minute${minutes > 1 ? 's' : ''} of good posture. Nice!`, { icon: '🧍', type: 'good' });
      }
      if (sessionGoodMs >= 180000) S.unlock('posture_pro');
    }

    function flush() {
      const sec = Math.floor(unflushedMs / 1000);
      if (sec > 0) { unflushedMs -= sec * 1000; S.track('goodFormSec', sec); }
    }

    function speak(id, now) {
      if (!voice.checked || !window.speechSynthesis) return;
      if (now - lastSpoken.at < 8000) return;
      if (spokenAt[id] && now - spokenAt[id] < 30000) return;
      const say = CHECKS.find((c) => c.id === id)?.say;
      if (!say) return;
      lastSpoken = { id, at: now };
      spokenAt[id] = now;
      const u = new SpeechSynthesisUtterance(say);
      u.rate = 1.0;
      engine.ignoreFor(2500); // don't let the coach's voice count as guitar notes
      speechSynthesis.speak(u);
    }

    function draw(out, r, dims) {
      const vw = dims.w, vh = dims.h;
      if (canvas.width !== vw) { canvas.width = vw; canvas.height = vh; }
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, vw, vh);
      const X = (p) => (1 - p.x) * vw; // the video is mirrored, so mirror the drawing too
      const Y = (p) => p.y * vh;
      const col = (id) => COLOR[r.checks[id]?.status || 'na'];
      const line = (a, b, color, w = 5, dash = null) => {
        ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
        ctx.setLineDash(dash || []);
        ctx.beginPath(); ctx.moveTo(X(a), Y(a)); ctx.lineTo(X(b), Y(b)); ctx.stroke();
        ctx.setLineDash([]);
      };
      const p = out.pose;
      const vis = (i) => p && (p[i].visibility ?? 1) > 0.5;
      if (p) {
        const fs = analyzer.fretSide === 'left' ? [11, 13, 15] : [12, 14, 16];
        const ss = analyzer.fretSide === 'left' ? [12, 14, 16] : [11, 13, 15];
        if (vis(23) && vis(24)) { line(p[11], p[23], col('back'), 4); line(p[12], p[24], col('back'), 4); line(p[23], p[24], col('back'), 4); }
        if (vis(11) && vis(12)) {
          line(p[11], p[12], col('shoulders'), 7);
          const mid = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2 };
          if (vis(0)) line(mid, p[0], col('head'), 5);
        }
        if (vis(fs[0]) && vis(fs[1])) line(p[fs[0]], p[fs[1]], col('wrist'), 5);
        if (vis(fs[1]) && vis(fs[2])) line(p[fs[1]], p[fs[2]], col('wrist'), 5);
        if (vis(ss[0]) && vis(ss[1])) line(p[ss[0]], p[ss[1]], col('strum'), 5);
        if (vis(ss[1]) && vis(ss[2])) line(p[ss[1]], p[ss[2]], col('strum'), 5);
        for (const i of [0, 11, 12, 13, 14, 15, 16]) if (vis(i)) { ctx.fillStyle = '#f3ece4'; ctx.beginPath(); ctx.arc(X(p[i]), Y(p[i]), 4, 0, Math.PI * 2); ctx.fill(); }
      }
      const fretHand = out.hands.find((hd) => hd.role === 'fret');
      const strumHand = out.hands.find((hd) => hd.role === 'strum');
      if (fretHand && strumHand) {
        line(strumHand.lm[9], fretHand.lm[9], col('neck'), 3, [8, 6]);
        const m = { x: (strumHand.lm[9].x + fretHand.lm[9].x) / 2, y: (strumHand.lm[9].y + fretHand.lm[9].y) / 2 };
        ctx.font = '600 15px system-ui, sans-serif';
        ctx.fillStyle = col('neck');
        ctx.fillText(`neck ${r.checks.neck.detail || ''}`, X(m) - 40, Y(m) - 10);
      }
      for (const hand of out.hands) {
        const c = hand.role === 'fret' ? '#f5a524' : '#5cc8ff';
        ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.85;
        for (const [a, b] of CONNECTIONS) { ctx.beginPath(); ctx.moveTo(X(hand.lm[a]), Y(hand.lm[a])); ctx.lineTo(X(hand.lm[b]), Y(hand.lm[b])); ctx.stroke(); }
        ctx.globalAlpha = 1;
        [8, 12, 16, 20].forEach((i, k) => {
          let fill = c;
          if (hand.role === 'fret' && out.fret) {
            const s = out.fret.fingers[['index', 'middle', 'ring', 'pinky'][k]].status;
            fill = s === 'arched' ? COLOR.good : s === 'flat' ? COLOR.bad : COLOR.na;
          }
          ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(X(hand.lm[i]), Y(hand.lm[i]), 6, 0, Math.PI * 2); ctx.fill();
        });
      }
    }

    function showGuide(id) {
      const g = guideFor(id);
      modal(h('div', { class: 'guide-modal' }, g.pair ? illoPair(g.illo, 'Do this', 'Avoid this') : illo(g.illo, true), h('p', null, g.text)), { title: g.title, actions: [{ label: 'Got it', primary: true }] });
    }

    return () => { if (hands.running) stop(); clearInterval(calibTimer); };
  },
};
