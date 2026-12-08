// "Use on your phone": QR code for the home-Wi-Fi address, setup steps, and install tips.
import { h, setTitle } from '../ui/dom.js';

const QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.QRCode) return resolve();
    const el = document.createElement('script');
    el.src = src;
    el.onload = resolve;
    el.onerror = reject;
    document.head.append(el);
  });
}

const TIPS = [
  ['🎧', 'Use headphones or earbuds with a cable if you can: the phone\'s mic then hears only your guitar, not the app\'s sounds.'],
  ['📏', 'For the Posture Coach, prop the phone at about chest height, 1–1.5 m away, so it sees you from head to waist with both hands.'],
  ['🔕', 'On an iPhone, the silent switch also mutes the app\'s reference notes and metronome. Flip it to ring while practising.'],
  ['💾', 'Your phone keeps its own progress (XP, streak, lessons), separate from this PC\'s.'],
];

export default {
  title: 'Use on your phone',
  mount(el) {
    setTitle('Use on your phone');
    const body = h('div', { class: 'phone-page' });
    el.append(body);

    // Opened over https (the online version, or phone mode from another device)
    if (location.protocol === 'https:' && !isLocalHost) {
      const onPhone = matchMedia('(pointer: coarse)').matches;
      const install = h('div', { class: 'grid two' },
        h('div', { class: 'card inner' }, h('b', null, 'Android (Chrome)'), h('p', null, 'Tap ⋮ (top right), then ', h('b', null, 'Add to Home screen'), ' or ', h('b', null, 'Install app'), '.')),
        h('div', { class: 'card inner' }, h('b', null, 'iPhone (Safari)'), h('p', null, 'Tap the Share button, then ', h('b', null, 'Add to Home Screen'), '.')));
      if (onPhone) {
        body.append(h('div', { class: 'card phone-hero' },
          h('div', { class: 'phone-big' }, '📱✓'),
          h('h2', null, 'You\'re on the phone version'),
          h('p', { class: 'muted' }, 'Microphone and camera work here. Add FretQuest to your home screen so it opens like an app:'),
          install), tipsCard());
      } else {
        const url = location.origin + location.pathname;
        const qr = h('div', { class: 'qr-box' });
        body.append(h('div', { class: 'card phone-hero qr-layout' },
          h('div', null,
            h('h2', null, 'Open FretQuest on your phone'),
            h('p', null, 'Scan the code with your phone\'s camera. It opens this same app, which works anywhere with an internet connection, no PC needed.'),
            h('div', { class: 'lan-url' }, url),
            h('p', { class: 'muted' }, 'Then add it to your home screen:'),
            install),
          qr), tipsCard());
        drawQr(qr, url);
      }
      return;
    }

    const status = h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Checking…'));
    body.append(status, tipsCard());

    fetch('__lan.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then(async (info) => {
      if (!info?.phone || !info.urls.length) {
        status.replaceWith(h('div', { class: 'card phone-hero' },
          h('h2', null, 'Start phone mode'),
          h('p', null, 'Phones only allow the microphone and camera on secure (https) addresses. FretQuest can serve itself securely to your phone over your home Wi-Fi:'),
          h('ol', { class: 'steps-list' },
            h('li', null, 'Close this FretQuest window (the black server window too).'),
            h('li', null, 'In the guitar-coach folder, double-click ', h('b', null, 'start-phone.bat'), '.'),
            h('li', null, 'This page reopens with a QR code. Scan it with your phone.')),
          h('p', { class: 'fine' }, 'Your PC must stay on, with the phone on the same Wi-Fi. Nothing is uploaded anywhere: the phone talks directly to this PC.')));
        return;
      }
      const url = info.urls[0];
      const qr = h('div', { class: 'qr-box' });
      status.replaceWith(h('div', { class: 'card phone-hero qr-layout' },
        h('div', null,
          h('h2', null, 'Scan with your phone'),
          h('ol', { class: 'steps-list' },
            h('li', null, 'Connect your phone to the ', h('b', null, 'same Wi-Fi'), ' as this PC.'),
            h('li', null, 'Point the phone\'s camera at the QR code and open the link, or type the address below.'),
            h('li', null, 'You\'ll see a warning like ', h('i', null, '"Your connection is not private"'), '. That\'s expected: the certificate was made by this PC, not by a public authority. Tap ', h('b', null, 'Advanced → Proceed'), ' (Android) or ', h('b', null, 'Show Details → visit this website'), ' (iPhone).'),
            h('li', null, 'Allow the microphone (and the camera for the Posture Coach) when the phone asks.')),
          h('div', { class: 'lan-url' }, url.replace(/\/$/, '')),
          info.urls.length > 1 ? h('p', { class: 'fine' }, 'If that address doesn\'t open, try: ', info.urls.slice(1).map((u) => u.replace(/\/$/, '')).join(', ')) : null,
          h('p', { class: 'fine' }, 'Page won\'t load on the phone? Windows may be blocking it: if Windows asked whether to allow Node.js, allow it on private networks.')),
        qr));
      drawQr(qr, url);
    });
  },
};

async function drawQr(box, text) {
  try {
    await loadScript(QR_LIB);
    new window.QRCode(box, { text, width: 220, height: 220, colorDark: '#12100e', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M });
  } catch {
    box.append(h('p', { class: 'fine' }, 'Couldn\'t draw the QR code offline. Type the address above on your phone instead.'));
  }
}

function tipsCard() {
  return h('div', { class: 'card' }, h('h3', null, 'Tips for practising with a phone'),
    h('div', { class: 'phone-tips' }, TIPS.map(([icon, text]) => h('div', { class: 'phone-tip' }, h('span', null, icon), h('p', null, text)))));
}
