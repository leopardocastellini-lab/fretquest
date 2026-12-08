// Posture checks on synthetic skeletons: run with `node tests/posture.test.mjs`.
import { PostureAnalyzer } from '../js/vision/posture.js';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? '  ok ' : ' FAIL'}  ${msg}`); if (!cond) failures++; };
const dims = { w: 640, h: 480 };

/** A seated player facing the camera (normalised image coords, camera image NOT mirrored). */
function scene(o = {}) {
  const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
  const set = (i, x, y, v = 0.99) => { pose[i] = { x, y, visibility: v }; };
  const shY = o.shY ?? 0.45, tiltY = o.tiltY ?? 0;
  set(0, 0.5, o.noseY ?? 0.33); // nose
  set(7, 0.54, o.earY ?? 0.30); set(8, 0.46, o.earY ?? 0.30); // ears (7 = left)
  set(11, 0.62, shY - tiltY); set(12, 0.38, shY + tiltY); // shoulders (11 = person's left = image right)
  set(13, 0.70, 0.62 + (o.shY ? o.shY - 0.45 : 0)); // left elbow (fretting arm)
  set(14, 0.32 + (o.strumElbowDx ?? 0), 0.65 + (o.strumElbowDy ?? 0)); // right elbow (strumming arm)
  set(15, 0.80, 0.52); set(16, 0.45, 0.72 + (o.strumWristDy ?? 0));
  if (o.hips !== false) { set(23, 0.57, 0.80); set(24, 0.43, 0.80); }
  const lmFret = Array.from({ length: 21 }, () => ({ x: 0.8, y: 0.52, z: 0 }));
  lmFret[0] = { x: 0.80, y: o.fretY ?? 0.52, z: 0 };
  lmFret[9] = o.wristBent ? { x: 0.839, y: (o.fretY ?? 0.52) + 0.034, z: 0 } : { x: 0.84, y: (o.fretY ?? 0.52) - 0.05, z: 0 };
  const lmStrum = Array.from({ length: 21 }, () => ({ x: 0.45, y: 0.72, z: 0 }));
  lmStrum[0] = { x: 0.45, y: 0.72 + (o.strumWristDy ?? 0), z: 0 };
  lmStrum[9] = { x: 0.47, y: 0.75 + (o.strumWristDy ?? 0), z: 0 };
  return {
    pose: o.noPose ? null : pose,
    hands: [{ role: 'fret', lm: lmFret }, { role: 'strum', lm: lmStrum }],
    fret: { score: o.fingerScore ?? 90, pinkyFlying: false, tips: ['Arch your fingers.'] },
  };
}

function run(an, frames, makeScene, t0 = 0) {
  let r, t = t0;
  for (let i = 0; i < frames; i++) { t += 33; r = an.update(makeScene(i), dims, t); }
  return { r, t };
}

const an = new PostureAnalyzer({ fretSide: 'left' });
an.startCalibration(0);
let { t } = run(an, 70, () => scene());
check(an.baseline && !an.calibrating, 'calibration produces a baseline');

const summary = (r) => Object.entries(r.checks).map(([k, v]) => `${k}:${v.status}`).join(' ');
let res = run(an, 90, () => scene(), t); t = res.t;
console.log(`       good posture → ${summary(res.r)} | score ${res.r.score}`);
check(['framing', 'shoulders', 'head', 'back', 'neck', 'wrist', 'fingers'].every((k) => res.r.checks[k].status === 'good'), 'good posture: every check passes');
check(res.r.checks.strum.status === 'na', 'strum check waits until you strum');
check(res.r.focus == null, 'no hint while posture is good');

const cases = [
  ['shrugged shoulders', () => scene({ shY: 0.39 }), { shoulders: 'bad', head: 'good' }],
  ['head bent down', () => scene({ noseY: 0.40, earY: 0.34 }), { head: 'bad', shoulders: 'good' }],
  ['tilted shoulders', () => scene({ tiltY: 0.03 }), { shoulders: 'warn' }],
  ['neck pointing down', () => scene({ fretY: 0.92 }), { neck: 'bad' }],
  ['bent fretting wrist', () => scene({ wristBent: true }), { wrist: 'bad' }],
  ['flat fingers', () => scene({ fingerScore: 40 }), { fingers: 'bad' }],
  ['whole-arm strumming', (i) => { const ph = Math.sin(i * 0.9); return scene({ strumWristDy: 0.06 * ph, strumElbowDy: 0.05 * ph }); }, { strum: 'bad' }],
  ['wrist-only strumming', (i) => { const ph = Math.sin(i * 0.9); return scene({ strumWristDy: 0.06 * ph, strumElbowDy: 0.004 * ph }); }, { strum: 'good' }],
];
for (const [name, make, expect] of cases) {
  const a2 = new PostureAnalyzer({ fretSide: 'left' });
  a2.baseline = an.baseline;
  const { r } = run(a2, 120, make, 0);
  const ok = Object.entries(expect).every(([k, v]) => r.checks[k].status === v);
  check(ok, `${name.padEnd(22)} → ${Object.keys(expect).map((k) => `${k}:${r.checks[k].status}`).join(' ')} | hint: ${r.focus ? r.checks[r.focus].hint : '—'}`);
}

const a3 = new PostureAnalyzer();
const { r: none } = run(a3, 30, () => scene({ noPose: true }));
check(none.checks.framing.status === 'bad' && none.score == null, 'no body in view → framing problem, no score');

console.log(failures ? `\n${failures} check(s) failed\n` : '\nAll checks passed\n');
process.exit(failures ? 1 : 0);
