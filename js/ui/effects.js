// Toasts, modal dialogs, floating XP and confetti.
import { h } from './dom.js';

export function toast(message, { icon = '', type = 'info', timeout = 3200 } = {}) {
  const box = document.getElementById('toasts');
  const el = h('div', { class: `toast ${type}` }, icon ? h('span', { class: 'toast-icon' }, icon) : null, h('div', { class: 'toast-body' }, message));
  box.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 400);
  }, timeout);
}

/** Floating "+12 XP" near the top bar. */
export function xpFloat(amount) {
  const anchor = document.querySelector('.xp-wrap');
  if (!anchor) return;
  const r = anchor.getBoundingClientRect();
  const el = h('div', { class: 'xp-float', style: { left: `${r.left + r.width / 2}px`, top: `${r.bottom}px` } }, `+${amount} XP`);
  document.body.append(el);
  setTimeout(() => el.remove(), 1400);
}

/** Simple modal. actions: [{label, primary, value}] → resolves with the chosen value. */
export function modal(content, { title = '', actions = [{ label: 'OK', primary: true, value: true }], dismissable = true } = {}) {
  return new Promise((resolve) => {
    const close = (v) => {
      back.classList.remove('show');
      setTimeout(() => back.remove(), 200);
      resolve(v);
    };
    const dialog = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
      title ? h('h2', null, title) : null,
      h('div', { class: 'modal-body' }, content),
      h('div', { class: 'modal-actions' }, actions.map((a) => h('button', { class: `btn ${a.primary ? 'primary' : 'ghost'}`, onclick: () => close(a.value) }, a.label))));
    const back = h('div', { class: 'modal-back', onclick: (e) => { if (dismissable && e.target === back) close(null); } }, dialog);
    document.body.append(back);
    requestAnimationFrame(() => back.classList.add('show'));
  });
}

export function confetti(duration = 1800) {
  const canvas = document.getElementById('confetti');
  const ctx = canvas.getContext('2d');
  const W = (canvas.width = window.innerWidth);
  const H = (canvas.height = window.innerHeight);
  const colors = ['#f5a524', '#ff7a45', '#3ddc84', '#5cc8ff', '#ffcc4d', '#c084fc'];
  const parts = Array.from({ length: 160 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
    r: Math.random() * 6 + 3, c: colors[Math.floor(Math.random() * colors.length)],
    a: Math.random() * Math.PI, va: (Math.random() - 0.5) * 0.3,
  }));
  const t0 = performance.now();
  canvas.style.display = 'block';
  (function frame(t) {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
      ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    if (t - t0 < duration) requestAnimationFrame(frame);
    else { ctx.clearRect(0, 0, W, H); canvas.style.display = 'none'; }
  })(t0);
}
