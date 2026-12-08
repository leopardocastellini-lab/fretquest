// Camera panel: live hand skeleton overlay + fretting-hand posture feedback + strumming rhythm.
import { h } from './dom.js';
import { hands, CONNECTIONS } from '../vision/hands.js';
import * as S from '../state.js';

const STATUS_LABEL = { arched: 'Arched', flat: 'Flat tip', lifted: 'Lifted' };

export function handPanel({ title = 'Hand coach', autostart = false } = {}) {
  const video = h('video', { class: 'cam-video', playsinline: true, muted: true });
  const canvas = h('canvas', { class: 'cam-canvas' });
  const msg = h('div', { class: 'cam-msg' },
    h('div', { class: 'cam-msg-icon' }, '📷'),
    h('div', null, 'Camera is off'),
    h('small', null, 'Place the camera in front of you so it sees the guitar neck and both hands.'));
  const startBtn = h('button', { class: 'btn primary', onclick: () => toggle() }, 'Start camera');
  const swapBtn = h('button', { class: 'btn ghost small', title: 'Use this if the fretting and strumming labels are reversed', onclick: swap }, '⇄ Swap hands');

  const scoreVal = h('div', { class: 'posture-score' }, '–');
  const fingerEls = {};
  const fingersRow = h('div', { class: 'finger-row' }, ['index', 'middle', 'ring', 'pinky'].map((f) => {
    fingerEls[f] = h('div', { class: 'finger-chip' }, h('b', null, f[0].toUpperCase() + f.slice(1)), h('span', null, '–'));
    return fingerEls[f];
  }));
  const tipsEl = h('ul', { class: 'hand-tips' });
  const strumEl = h('div', { class: 'strum-info muted' }, 'Strumming hand: not visible');
  const motionBar = h('div', { class: 'meter-fill' });

  const el = h('div', { class: 'card hand-panel' },
    h('div', { class: 'card-head' }, h('h3', null, `🖐️ ${title}`), swapBtn),
    h('div', { class: 'cam-wrap' }, video, canvas, msg),
    h('div', { class: 'hand-metrics' },
      h('div', { class: 'posture' }, h('div', { class: 'label' }, 'Fretting posture'), scoreVal),
      h('div', { class: 'motion' }, h('div', { class: 'label' }, 'Finger movement'), h('div', { class: 'meter' }, motionBar))),
    fingersRow, tipsEl, strumEl,
    h('div', { class: 'row gap' }, startBtn),
    h('p', { class: 'fine' }, 'Hand tracking runs entirely in your browser. The camera sees finger shape and motion, not which fret you\'re on — the microphone checks that.'),
    h('p', { class: 'fine' }, 'Want shoulders, head, wrist and guitar angle checked too? ', h('a', { href: '#/posture' }, 'Open the Posture Coach →')));

  let off = null;
  let flushTimer = null;

  function applySettings() {
    const st = S.get().settings;
    hands.fretSide = st.handed === 'left' ? 'right' : 'left';
    hands.swap = !!st.swapHands;
  }

  async function toggle() {
    if (hands.running) return stop();
    applySettings();
    startBtn.disabled = true;
    msg.hidden = false;
    try {
      await hands.start(video, (m) => { msg.children[1].textContent = m; });
      msg.hidden = true;
      video.closest('.cam-wrap').style.aspectRatio = `${video.videoWidth || 4} / ${video.videoHeight || 3}`; // phones in portrait send portrait video
      startBtn.textContent = 'Stop camera';
      off = hands.on(render);
      flushTimer = setInterval(flushGoodForm, 5000);
    } catch (e) {
      msg.children[1].textContent = e.name === 'NotAllowedError' ? 'Camera permission was blocked.' : `Camera or model unavailable (${e.message || e.name}).`;
      msg.children[2].textContent = e.name === 'NotAllowedError'
        ? 'Allow the camera from the icon in the address bar, then try again.'
        : 'Hand tracking needs an internet connection the first time, to download the model.';
    } finally {
      startBtn.disabled = false;
    }
  }

  function stop() {
    flushGoodForm();
    off?.(); off = null;
    clearInterval(flushTimer);
    hands.stop();
    startBtn.textContent = 'Start camera';
    msg.hidden = false;
    msg.children[1].textContent = 'Camera is off';
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  }

  function flushGoodForm() {
    const sec = Math.floor(hands.goodFormMs / 1000);
    if (sec > 0) { hands.goodFormMs -= sec * 1000; S.track('goodFormSec', sec); }
  }

  function swap() {
    S.setSetting('swapHands', !S.get().settings.swapHands);
    applySettings();
  }

  function render(r) {
    draw(r);
    const f = r.fret;
    if (f) {
      scoreVal.textContent = f.score == null ? '–' : f.score;
      scoreVal.className = `posture-score ${f.score == null ? '' : f.score >= 75 ? 'good' : f.score >= 50 ? 'ok' : 'bad'}`;
      for (const [name, info] of Object.entries(f.fingers)) {
        const chip = fingerEls[name];
        chip.className = `finger-chip ${info.status}${name === 'pinky' && f.pinkyFlying ? ' flying' : ''}`;
        chip.lastChild.textContent = name === 'pinky' && f.pinkyFlying ? 'Flying' : STATUS_LABEL[info.status];
      }
      motionBar.style.width = `${Math.min(100, f.motion * 4)}%`;
      motionBar.className = `meter-fill ${f.motion > 14 ? 'bad' : f.motion > 8 ? 'ok' : 'good'}`;
      const html = f.tips.map((t) => `<li>${t}</li>`).join('');
      if (tipsEl.innerHTML !== html) tipsEl.innerHTML = html;
    } else {
      scoreVal.textContent = '–';
      scoreVal.className = 'posture-score';
      const html = '<li>Fretting hand not visible — show it to the camera.</li>';
      if (tipsEl.innerHTML !== html) tipsEl.innerHTML = html;
    }
    const st = r.strum;
    if (!st.visible) strumEl.textContent = 'Strumming hand: not visible';
    else if (st.rate) strumEl.textContent = `Strumming hand: ${st.rate} strokes/min · steadiness ${st.steadiness}%`;
    else strumEl.textContent = 'Strumming hand: visible — start strumming to measure your motion';
  }

  function draw(r) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) return;
    if (canvas.width !== vw) { canvas.width = vw; canvas.height = vh; }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, vw, vh);
    const X = (p) => (1 - p.x) * vw; // the video is shown mirrored, so mirror the drawing too
    const Y = (p) => p.y * vh;
    for (const hand of r.hands) {
      const color = hand.role === 'fret' ? '#f5a524' : '#5cc8ff';
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.85;
      for (const [a, b] of CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(X(hand.lm[a]), Y(hand.lm[a]));
        ctx.lineTo(X(hand.lm[b]), Y(hand.lm[b]));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      hand.lm.forEach((p, i) => {
        let fill = color;
        if (hand.role === 'fret' && r.fret && [8, 12, 16, 20].includes(i)) {
          const name = ['index', 'middle', 'ring', 'pinky'][[8, 12, 16, 20].indexOf(i)];
          const stt = r.fret.fingers[name].status;
          fill = stt === 'arched' ? '#3ddc84' : stt === 'flat' ? '#ff5d5d' : '#a8998a';
        }
        ctx.beginPath();
        ctx.arc(X(p), Y(p), [4, 8, 12, 16, 20].includes(i) ? 6 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
      });
      const w = hand.lm[0];
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.fillText(hand.role === 'fret' ? 'Fretting hand' : 'Strumming hand', X(w) - 50, Y(w) + 26);
    }
  }

  if (autostart) toggle();
  return { el, destroy: () => { if (hands.running) stop(); } };
}
