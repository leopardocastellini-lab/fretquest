// Hand-drawn SVG illustrations of guitar posture and technique, each with a correct (✓) and,
// where useful, an incorrect (✕) version. Used in lessons, the Posture Coach and Lab tips.
import { h } from './dom.js';

const BADGE = (good, x) => good
  ? `<g class="il-badge good"><circle cx="${x}" cy="16" r="11"/><path d="M${x - 5} 16 l3.5 4 l6.5 -8" /></g>`
  : `<g class="il-badge bad"><circle cx="${x}" cy="16" r="11"/><path d="M${x - 4.5} 11.5 l9 9 M${x + 4.5} 11.5 l-9 9" /></g>`;

/** A leader-line label. anchor: start|end */
const label = (text, tx, ty, px, py, anchor = 'start', cls = '') => {
  const lines = text.split('|');
  return `<g class="il-label ${cls}"><line x1="${px}" y1="${py}" x2="${tx + (anchor === 'end' ? 3 : -3)}" y2="${ty - 3}" class="il-lead"/><circle cx="${px}" cy="${py}" r="2" class="il-dot"/>`
    + `<text x="${tx}" y="${ty}" text-anchor="${anchor}">${lines.map((l, i) => `<tspan x="${tx}" dy="${i ? 11 : 0}">${l}</tspan>`).join('')}</text></g>`;
};

/** Guitar seen from the front, neck pointing along +x. */
const guitarFront = (x, y, angle, scale = 1) => `
  <g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
    <circle cx="0" cy="0" r="30" class="il-guitar"/><circle cx="34" cy="0" r="22" class="il-guitar"/>
    <rect x="16" y="-14" width="22" height="28" class="il-guitar-flat"/>
    <circle cx="25" cy="0" r="7.5" class="il-hole"/>
    <rect x="-16" y="-8" width="5" height="16" rx="1.5" class="il-bridge"/>
    <rect x="52" y="-5" width="94" height="10" class="il-neck"/>
    ${[62, 74, 86, 98, 109, 119, 128, 136, 143].map((fx) => `<line x1="${fx}" y1="-5" x2="${fx}" y2="5" class="il-fret"/>`).join('')}
    <path d="M146 -6 L170 -9 Q174 0 170 9 L146 6 Z" class="il-headstock"/>
    ${[-3.6, -1.2, 1.2, 3.6].map((sy) => `<line x1="-13" y1="${sy}" x2="160" y2="${sy * 1.3}" class="il-string"/>`).join('')}
  </g>`;

const arm = (pts, sleeveTo = 1) => {
  const d = `M${pts.map((p) => p.join(' ')).join(' L')}`;
  const sleeve = `M${pts.slice(0, sleeveTo + 1).map((p) => p.join(' ')).join(' L')}`;
  return `<path d="${d}" class="il-arm"/><path d="${sleeve}" class="il-sleeve"/>`;
};

// ---------------------------------------------------------------------------
const DRAW = {
  /** Seated player seen from the front, as the webcam sees you. */
  postureFront(good, labels) {
    const sh = good ? 80 : 68; // shoulder height (raised when tense)
    const head = good ? 'translate(0 0)' : 'translate(4 12) rotate(16 130 64)';
    const gAngle = good ? -20 : 8;
    const fret = good
      ? arm([[168, sh + 2], [188, 136], [205, 120], [212, 111]])
      : arm([[168, sh + 2], [200, 122], [220, 146], [219, 160]]);
    return `<svg viewBox="0 0 260 232" class="illo">
      <rect x="84" y="56" width="92" height="116" rx="8" class="il-chair"/>
      <line x1="88" y1="172" x2="82" y2="226" class="il-chair-leg"/><line x1="172" y1="172" x2="178" y2="226" class="il-chair-leg"/>
      <rect x="92" y="150" width="76" height="26" rx="11" class="il-pants"/>
      <rect x="96" y="166" width="24" height="54" rx="9" class="il-pants"/><rect x="140" y="166" width="24" height="54" rx="9" class="il-pants"/>
      <ellipse cx="106" cy="223" rx="15" ry="6" class="il-shoe"/><ellipse cx="154" cy="223" rx="15" ry="6" class="il-shoe"/>
      <path d="M88 ${sh} Q130 ${sh - 12} 172 ${sh} L166 160 L94 160 Z" class="il-shirt"/>
      <g transform="${head}">
        <rect x="122" y="${good ? 54 : 50}" width="16" height="${good ? 20 : 14}" class="il-skin"/>
        <circle cx="130" cy="42" r="17" class="il-skin"/>
        <path d="M113 40 Q114 22 130 22 Q147 22 147 40 Q140 30 130 31 Q120 30 113 40 Z" class="il-hair"/>
        <circle cx="124" cy="${good ? 44 : 47}" r="1.8" class="il-eye"/><circle cx="136" cy="${good ? 44 : 47}" r="1.8" class="il-eye"/>
      </g>
      ${guitarFront(108, 148, gAngle, 0.9)}
      ${arm([[92, sh + 2], [80, 124], [122, 141]])}<circle cx="124" cy="141" r="7" class="il-skin"/>
      ${fret}<circle cx="${good ? 213 : 219}" cy="${good ? 110 : 163}" r="7.5" class="il-skin"/>
      ${good && labels ? `
        ${label('Head up, eyes|glance down', 6, 24, 113, 44)}
        ${label('Shoulders|low & relaxed', 6, 72, 90, 80)}
        ${label('Forearm rests|on the body', 6, 196, 86, 128)}
        ${label('Neck angled|slightly up', 254, 48, 232, 100, 'end')}
        ${label('Wrist fairly|straight', 254, 196, 204, 121, 'end')}` : ''}
      ${!good && labels ? `
        ${label('Head bent down|to the fretboard', 6, 24, 120, 52, 'start', 'bad')}
        ${label('Shoulders|hunched up', 6, 72, 92, 70, 'start', 'bad')}
        ${label('Neck points|down', 254, 60, 244, 166, 'end', 'bad')}
        ${label('Wrist sharply|bent', 254, 210, 220, 147, 'end', 'bad')}` : ''}
      ${BADGE(good, 246)}
    </svg>`;
  },

  /** Looking down the neck from the headstock: arched finger vs flat finger. */
  fretHand(good, labels) {
    const xs = [64, 90.4, 116.8, 143.2, 169.6, 196];
    const finger = good
      ? 'M226 168 C238 96 206 46 164 50 C132 53 118 72 117 94'
      : 'M226 168 C236 128 216 104 186 101 C166 99 140 99 110 101';
    return `<svg viewBox="0 0 260 200" class="illo">
      <path d="M50 118 L210 118 L210 124 C210 172 50 172 50 124 Z" class="il-neckwood"/>
      <rect x="48" y="111" width="164" height="9" rx="2" class="il-board"/>
      <ellipse cx="128" cy="178" rx="24" ry="11" class="il-skin"/>
      ${xs.map((x, i) => {
        const muted = !good && i === 3;
        const rings = good && i > 2;
        return `${rings ? `<path d="M${x - 7} 98 a8 8 0 0 1 14 0" class="il-ring"/>` : ''}<circle cx="${x}" cy="106" r="${3.6 - i * 0.3}" class="il-strg${muted ? ' muted' : ''}"/>`;
      }).join('')}
      <path d="${finger}" class="il-finger"/>
      <path d="${finger}" class="il-finger-edge"/>
      <ellipse cx="232" cy="176" rx="22" ry="15" class="il-skin"/>
      ${good ? '<ellipse cx="117" cy="95" rx="3.5" ry="2" class="il-nail"/>' : ''}
      ${!good ? `<circle cx="${xs[3]}" cy="106" r="8" class="il-x-ring"/>` : ''}
      ${labels ? `
        <text x="58" y="138" class="il-small">low E</text><text x="204" y="138" text-anchor="end" class="il-small">high e</text>
        ${label('Thumb behind|the neck', 8, 186, 106, 178)}
        ${good ? `${label('Fingertip lands|straight down', 8, 70, 116, 96)}${label('Next strings|ring freely', 254, 34, 172, 92, 'end')}`
          : `${label('Flat finger:|pad touches the|next string', 8, 62, 128, 101, 'start', 'bad')}${label('Next string|muted!', 214, 40, 146, 112, 'end', 'bad')}`}` : ''}
      ${BADGE(good, 246)}
    </svg>`;
  },

  /** Top view of one fret: where to press. */
  fingerPlacement(_good, labels) {
    const ys = [44, 58, 72, 86, 100, 114];
    return `<svg viewBox="0 0 300 168" class="illo">
      <rect x="8" y="34" width="200" height="90" rx="3" class="il-board"/>
      <line x1="40" y1="34" x2="40" y2="124" class="il-fretwire"/><line x1="180" y1="34" x2="180" y2="124" class="il-fretwire"/>
      ${ys.map((y, i) => `<line x1="8" y1="${y}" x2="208" y2="${y}" class="il-string" stroke-width="${2.2 - i * 0.25}"/>`).join('')}
      <circle cx="166" cy="58" r="9" class="il-press good"/>
      <circle cx="110" cy="86" r="9" class="il-press ok"/>
      <circle cx="180" cy="114" r="9" class="il-press bad"/>
      <text x="12" y="24" class="il-small">← headstock</text><text x="204" y="24" text-anchor="end" class="il-small">body →</text>
      ${labels ? `
        <g class="il-label"><line x1="176" y1="58" x2="214" y2="54" class="il-lead"/><text x="218" y="50"><tspan x="218" class="good">✓ Just behind</tspan><tspan x="218" dy="11">the fret: clean,</tspan><tspan x="218" dy="11">least pressure</tspan></text></g>
        <g class="il-label"><line x1="120" y1="86" x2="214" y2="94" class="il-lead"/><text x="218" y="92"><tspan x="218" class="ok">! Middle: needs</tspan><tspan x="218" dy="11">more pressure,</tspan><tspan x="218" dy="11">may buzz</tspan></text></g>
        <g class="il-label"><line x1="190" y1="114" x2="214" y2="136" class="il-lead"/><text x="218" y="136"><tspan x="218" class="bad">✕ On the fret:</tspan><tspan x="218" dy="11">thin, muted</tspan></text></g>` : ''}
      <text x="110" y="146" text-anchor="middle" class="il-small">one fret space</text>
    </svg>`;
  },

  /** Side view of the fretting forearm and hand around the neck. */
  wrist(good, labels) {
    const body = good
      ? { arm: 'M24 166 L132 104', hand: 'M132 104 L168 84 C184 74 196 60 192 50', angle: '' }
      : { arm: 'M24 172 L140 146', hand: 'M140 146 C150 128 154 104 168 84 C180 68 194 58 192 50', angle: '<path d="M118 151 A24 24 0 0 0 146 124" class="il-angle bad"/>' };
    return `<svg viewBox="0 0 260 186" class="illo">
      <circle cx="192" cy="66" r="17" class="il-neckwood"/><path d="M175 66 A17 17 0 0 1 209 66" class="il-board-arc"/>
      <path d="${body.arm}" class="il-limb"/><path d="${body.hand}" class="il-limb hand"/>
      ${body.angle}
      ${labels ? (good ? label('Wrist roughly in line|with the forearm', 16, 40, 132, 104) : label('Sharp bend: tiring,|weaker, can hurt', 16, 40, 140, 140, 'start', 'bad')) : ''}
      ${labels ? '<text x="192" y="100" text-anchor="middle" class="il-small">neck</text>' : ''}
      ${BADGE(good, 246)}
    </svg>`;
  },

  /** Guitar neck angle. */
  neckAngle(good, labels) {
    return `<svg viewBox="0 0 260 168" class="illo">
      <path d="M70 112 L240 112 A170 170 0 0 0 200 3 Z" class="il-zone"/>
      <line x1="70" y1="112" x2="252" y2="112" class="il-ref"/>
      ${guitarFront(70, 112, good ? -22 : 12, 0.95)}
      ${labels ? (good ? '<text x="250" y="132" text-anchor="end" class="il-small good">aim for about 10–30° up</text>'
        : '<text x="250" y="160" text-anchor="end" class="il-small bad">neck pointing down bends the wrist</text>') : ''}
      ${BADGE(good, 246)}
    </svg>`;
  },

  /** Shoulders relaxed vs hunched. */
  shoulders(good, labels) {
    const sh = good ? 112 : 92;
    return `<svg viewBox="0 0 260 168" class="illo">
      <path d="M40 168 L44 ${sh + 14} Q50 ${sh} 96 ${sh - 6} L164 ${sh - 6} Q210 ${sh} 216 ${sh + 14} L220 168 Z" class="il-shirt"/>
      <rect x="120" y="${good ? 68 : 66}" width="20" height="${good ? 42 : 26}" class="il-skin"/>
      <circle cx="130" cy="${good ? 52 : 58}" r="24" class="il-skin"/>
      <path d="M106 50 Q107 24 130 24 Q154 24 154 50 Q144 37 130 38 Q116 37 106 50 Z" transform="translate(0 ${good ? 0 : 6})" class="il-hair"/>
      ${good ? '<path d="M72 74 v22 m-6 -7 l6 7 l6 -7 M188 74 v22 m-6 -7 l6 7 l6 -7" class="il-arrow good"/>'
        : '<path d="M72 96 v-22 m-6 7 l6 -7 l6 7 M188 96 v-22 m-6 7 l6 -7 l6 7" class="il-arrow bad"/>'}
      ${labels ? (good ? '<text x="10" y="20" class="il-small good">long neck,</text><text x="10" y="31" class="il-small good">shoulders dropped</text>'
        : '<text x="10" y="20" class="il-small bad">shoulders creeping</text><text x="10" y="31" class="il-small bad">up to the ears</text>') : ''}
      ${BADGE(good, 246)}
    </svg>`;
  },

  /** Side view: head upright vs bent over the fretboard. */
  head(good, labels) {
    const headT = good ? '' : 'rotate(28 120 92)';
    return `<svg viewBox="0 0 260 168" class="illo">
      <path d="M78 168 L82 112 Q86 92 112 90 L132 90 Q152 94 152 120 L150 168 Z" class="il-shirt"/>
      <g transform="${headT}">
        <path d="M112 92 L114 70 L132 70 L134 92 Z" class="il-skin"/>
        <circle cx="122" cy="52" r="22" class="il-skin"/>
        <path d="M100 50 Q100 28 122 28 Q140 28 143 42 Q128 36 118 44 Q110 50 100 50 Z" class="il-hair"/>
        <circle cx="136" cy="50" r="2" class="il-eye"/>
      </g>
      ${good ? '<line x1="138" y1="52" x2="226" y2="128" class="il-sight"/><rect x="214" y="124" width="40" height="8" rx="2" class="il-neck"/>'
        : '<rect x="214" y="124" width="40" height="8" rx="2" class="il-neck"/>'}
      ${labels ? (good ? label('Head balanced|over the shoulders', 8, 22, 112, 40) + '<text x="244" y="150" text-anchor="end" class="il-small">glance with the eyes</text>'
        : label('Neck bent forward|to stare at the frets', 8, 22, 130, 70, 'start', 'bad')) : ''}
      ${BADGE(good, 246)}
    </svg>`;
  },

  /** Side view on a chair: tall vs slouched. */
  sitTall(good, labels) {
    const back = good ? 'M86 130 L84 62' : 'M86 130 C90 104 102 86 112 74';
    const head = good ? [86, 42] : [122, 60];
    return `<svg viewBox="0 0 260 210" class="illo">
      <path d="M56 46 L60 132 L150 132" class="il-chair-line"/><path d="M64 132 L60 204 M146 132 L150 204" class="il-chair-line"/>
      <path d="${back}" class="il-torso"/>
      <circle cx="${head[0]}" cy="${head[1]}" r="17" class="il-skin"/>
      <path d="M86 130 L146 128 L150 192 L166 194" class="il-leg"/>
      <rect x="${good ? 102 : 116}" y="${good ? 76 : 84}" width="20" height="58" rx="9" transform="rotate(${good ? -4 : 8} 112 110)" class="il-guitar"/>
      ${good ? '<path d="M84 64 L118 102" class="il-arm-side"/>' : '<path d="M110 76 L130 108" class="il-arm-side"/>'}
      ${labels ? (good ? label('Back long|and upright', 160, 54, 85, 92) : label('Slouching rounds|the back & tires you', 152, 40, 100, 92, 'start', 'bad')) : ''}
      ${BADGE(good, 246)}
    </svg>`;
  },

  /** Holding a pick. */
  pickGrip(_good, labels) {
    return `<svg viewBox="0 0 260 176" class="illo">
      <path d="M40 40 C110 34 160 52 170 92 C176 118 160 140 136 140" class="il-finger big"/>
      <path d="M40 40 C110 34 160 52 170 92 C176 118 160 140 136 140" class="il-finger-edge"/>
      <path d="M158 112 L188 114 L170 152 Z" class="il-pick"/>
      <path d="M60 128 C100 118 140 110 186 106" class="il-finger thumb"/>
      <path d="M60 128 C100 118 140 110 186 106" class="il-finger-edge"/>
      ${labels ? `${label('Thumb lies flat|on the pick', 8, 150, 110, 117)}${label('Pick rests on the side|of the index finger', 8, 22, 160, 70)}${label('Only the tip shows', 252, 168, 174, 146, 'end')}` : ''}
      ${BADGE(true, 246)}
    </svg>`;
  },

  /** Strumming from the wrist vs the whole arm. */
  strum(good, labels) {
    return `<svg viewBox="0 0 260 180" class="illo">
      <path d="M20 180 C10 120 40 70 100 64 C150 60 170 100 176 180 Z" class="il-guitar"/>
      <circle cx="104" cy="128" r="16" class="il-hole"/>
      ${[86, 96, 106, 116, 126].map((x) => `<line x1="${x}" y1="70" x2="${x}" y2="180" class="il-string"/>`).join('')}
      <path d="M226 22 L118 116" class="il-limb"/>
      <circle cx="116" cy="118" r="10" class="il-skin"/>
      ${good ? `<circle cx="161" cy="79" r="5" class="il-pivot"/>
        <path d="M100 92 A26 26 0 0 0 98 146" class="il-motion good"/><path d="M94 141 l4 6 l5 -5" class="il-motion good"/><path d="M95 98 l5 -7 l4 6" class="il-motion good"/>`
        : `<path d="M240 30 A40 40 0 0 1 200 80" class="il-motion bad"/><path d="M186 40 A60 60 0 0 1 150 112" class="il-motion bad"/>
        <path d="M100 86 A40 40 0 0 0 96 154" class="il-motion bad"/>`}
      ${labels ? (good ? `${label('Forearm rests on the|body as a pivot', 252, 120, 164, 82, 'end')}${label('Small, loose|wrist motion', 8, 22, 100, 96)}`
        : `${label('Whole arm swings:|tiring, less control', 252, 150, 196, 76, 'end', 'bad')}`) : ''}
      ${BADGE(good, 246)}
    </svg>`;
  },

  /** How to place the camera. */
  framing(_good, labels) {
    return `<svg viewBox="0 0 260 180" class="illo">
      <rect x="30" y="20" width="200" height="140" rx="8" class="il-screen"/>
      <path d="M30 44 V20 H54 M206 20 H230 V44 M30 136 V160 H54 M206 160 H230 V136" class="il-corners"/>
      <circle cx="130" cy="12" r="5" class="il-cam"/>
      <path d="M86 160 L90 112 Q130 100 170 112 L174 160 Z" class="il-shirt"/>
      <circle cx="130" cy="78" r="18" class="il-skin"/>
      <rect x="122" y="94" width="16" height="12" class="il-skin"/>
      ${guitarFront(104, 146, -18, 0.62)}
      <circle cx="116" cy="140" r="5" class="il-skin"/><circle cx="174" cy="114" r="5.5" class="il-skin"/>
      ${labels ? '<text x="130" y="176" text-anchor="middle" class="il-small">head to waist + both hands, ~1–1.5 m from the camera</text>' : ''}
    </svg>`;
  },
};

/** Returns an element holding the illustration. */
export function illo(name, good = true, { labels = true, caption = null, cls = '' } = {}) {
  const fig = h('figure', { class: `illo-fig ${good ? 'good' : 'bad'} ${cls}`, html: DRAW[name](good, labels) });
  if (caption) fig.append(h('figcaption', null, caption));
  return fig;
}

/** Good/bad pair side by side. */
export function illoPair(name, goodCaption, badCaption) {
  return h('div', { class: 'illo-pair' }, illo(name, true, { caption: goodCaption }), illo(name, false, { caption: badCaption }));
}

/** Reference content for the posture guide gallery and the checklist "learn more" dialogs. */
export const GUIDE = [
  { id: 'posture', title: 'Overall sitting posture', illo: 'postureFront', pair: true,
    text: 'Sit tall with your shoulders low and loose. The guitar rests on your strumming-side leg with the neck angled slightly up. Your strumming forearm rests on the body, and your fretting wrist stays fairly straight.' },
  { id: 'back', title: 'Sit tall', illo: 'sitTall', pair: true,
    text: 'Sit near the front of the chair with both feet flat. Keep your back long; slouching compresses your chest, shoulders and arms.' },
  { id: 'shoulders', title: 'Relaxed shoulders', illo: 'shoulders', pair: true,
    text: 'Tension creeps into the shoulders without you noticing. Every few minutes, breathe out and let them drop.' },
  { id: 'head', title: 'Head up', illo: 'head', pair: true,
    text: 'Glance at the fretboard with your eyes, not your whole neck. Bending your head forward for long periods strains your neck and pulls your shoulders forward.' },
  { id: 'neck', title: 'Guitar neck angle', illo: 'neckAngle', pair: true,
    text: 'Angle the neck slightly up (headstock around shoulder height). Your fretting arm can then reach without bending the wrist sharply.' },
  { id: 'wrist', title: 'Fretting wrist', illo: 'wrist', pair: true,
    text: 'Keep the fretting wrist roughly in line with the forearm. Some bend is normal, but a sharp bend makes pressing harder and can cause pain over time. Bring the elbow in or angle the neck up to straighten it.' },
  { id: 'fingers', title: 'Arched fingertips', illo: 'fretHand', pair: true,
    text: 'Press with the very tip of the finger, knuckles arched, so the finger comes straight down onto its string. A flat finger rests on the neighbouring string and mutes it. That\'s the #1 cause of muddy chords.' },
  { id: 'placement', title: 'Where to press', illo: 'fingerPlacement', pair: false,
    text: 'Press just behind the fret wire, on the headstock side. That spot needs the least pressure and buzzes least.' },
  { id: 'pick', title: 'Holding the pick', illo: 'pickGrip', pair: false,
    text: 'Rest the pick on the side of your curled index finger and press it with the flat of your thumb. Let only the tip show, and keep the grip relaxed.' },
  { id: 'strum', title: 'Strum from the wrist', illo: 'strum', pair: true,
    text: 'Let the forearm rest on the guitar body as a pivot and rotate from the wrist, as if shaking water off your hand. A whole-arm strum is tiring and harder to control.' },
  { id: 'framing', title: 'Setting up the camera', illo: 'framing', pair: false,
    text: 'For the Posture Coach, put the camera 1–1.5 m in front of you at about chest height so it sees you from head to waist, with both hands and the guitar neck in the frame.' },
];
