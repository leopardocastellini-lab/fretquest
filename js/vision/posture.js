// Posture analysis from body (pose) + hand landmarks, as seen by a front-facing camera.
// Pure logic, no browser APIs, so it can be tested in Node with synthetic skeletons.
//
// Several checks compare against a personal baseline captured during a short calibration
// ("sit tall, shoulders relaxed"), because body proportions and camera placement differ.

export const CHECKS = [
  { id: 'framing', name: 'Camera view', guide: 'framing', say: 'Adjust the camera so I can see you and both hands' },
  { id: 'shoulders', name: 'Relaxed, level shoulders', guide: 'shoulders', say: 'Relax your shoulders' },
  { id: 'head', name: 'Head up', guide: 'head', say: 'Lift your head, glance with your eyes' },
  { id: 'back', name: 'Sitting tall', guide: 'back', say: 'Sit tall' },
  { id: 'neck', name: 'Guitar neck angled up', guide: 'neck', say: 'Tilt the guitar neck up a little' },
  { id: 'wrist', name: 'Fretting wrist fairly straight', guide: 'wrist', say: 'Straighten your fretting wrist' },
  { id: 'fingers', name: 'Arched fingertips', guide: 'fingers', say: 'Arch your fingers' },
  { id: 'strum', name: 'Strum from the wrist', guide: 'strum', say: 'Strum from the wrist' },
];

const POSE = { nose: 0, lEar: 7, rEar: 8, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24 };
const VALUE = { good: 1, warn: 0.5, bad: 0 };
const deg = (r) => (r * 180) / Math.PI;
const median = (a) => {
  const s = a.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y);
  return s.length ? s[s.length >> 1] : null;
};
/** Angle of the line a→b relative to horizontal, folded into -90..90°. */
const lineTilt = (a, b) => {
  let t = deg(Math.atan2(b.y - a.y, b.x - a.x));
  if (t > 90) t -= 180;
  if (t < -90) t += 180;
  return t;
};
const angleBetween = (v1, v2) => {
  const d = (v1.x * v2.x + v1.y * v2.y) / ((Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y)) || 1);
  return deg(Math.acos(Math.max(-1, Math.min(1, d))));
};

/** Geometry of the upper body in pixels. */
export function measureBody(pose, dims) {
  if (!pose) return null;
  const P = (i) => ({ x: pose[i].x * dims.w, y: pose[i].y * dims.h, v: pose[i].visibility ?? 1 });
  const ls = P(POSE.lSh), rs = P(POSE.rSh);
  if (ls.v < 0.5 || rs.v < 0.5) return { ok: false };
  const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y);
  if (sw < 10) return { ok: false };
  const smid = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
  const nose = P(POSE.nose), le = P(POSE.lEar), re = P(POSE.rEar), lh = P(POSE.lHip), rh = P(POSE.rHip);
  const earsOk = le.v > 0.5 && re.v > 0.5;
  const hipsOk = lh.v > 0.5 && rh.v > 0.5;
  const hips = hipsOk ? { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 } : null;
  return {
    ok: true, sw, smid,
    tilt: lineTilt(rs, ls),
    neck: earsOk ? (smid.y - (le.y + re.y) / 2) / sw : null, // ear height above shoulders
    earTilt: earsOk ? lineTilt(re, le) : null,
    head: nose.v > 0.5 ? (smid.y - nose.y) / sw : null, // nose height above shoulders
    pitch: earsOk && nose.v > 0.5 ? (nose.y - (le.y + re.y) / 2) / sw : null, // nose below ears = looking down
    torso: hips ? (hips.y - smid.y) / sw : null,
    lean: hips ? deg(Math.atan2(smid.x - hips.x, hips.y - smid.y)) : null,
    px: P,
  };
}

export function makeBaseline(samples) {
  const ok = samples.filter((m) => m?.ok);
  if (ok.length < 10) return null;
  return {
    neck: median(ok.map((m) => m.neck)),
    head: median(ok.map((m) => m.head)),
    pitch: median(ok.map((m) => m.pitch)),
    torso: median(ok.map((m) => m.torso)),
    smidY: median(ok.map((m) => m.smid.y)),
    sw: median(ok.map((m) => m.sw)),
  };
}

const grade = (v, goodMax, warnMax) => (v <= goodMax ? 'good' : v <= warnMax ? 'warn' : 'bad');
const worst = (...st) => (st.includes('bad') ? 'bad' : st.includes('warn') ? 'warn' : 'good');

export class PostureAnalyzer {
  constructor({ fretSide = 'left' } = {}) {
    this.fretSide = fretSide;
    this.baseline = null;
    this.state = {};
    this.smooth = {};
    this.strumHist = [];
    this.calib = null;
    this.focus = null;
  }

  startCalibration(now) { this.calib = { start: now, samples: [] }; }
  get calibrating() { return !!this.calib; }

  ema(key, v, a) {
    if (v == null) return this.smooth[key] ?? null;
    const p = this.smooth[key];
    this.smooth[key] = p == null ? v : p + a * (v - p);
    return this.smooth[key];
  }

  /** Raw per-frame evaluation: { id: [status, detail, hint] } where status ∈ good|warn|bad|na. */
  evaluate(out, dims, now) {
    const raw = {};
    const m = measureBody(out.pose, dims);
    const fretHand = out.hands?.find((hd) => hd.role === 'fret');
    const strumHand = out.hands?.find((hd) => hd.role === 'strum');
    const fs = this.fretSide === 'left' ? { sh: POSE.lSh, el: POSE.lEl, wr: POSE.lWr } : { sh: POSE.rSh, el: POSE.rEl, wr: POSE.rWr };
    const ss = this.fretSide === 'left' ? { sh: POSE.rSh, el: POSE.rEl, wr: POSE.rWr } : { sh: POSE.lSh, el: POSE.lEl, wr: POSE.lWr };
    const handPx = (hd, i) => ({ x: hd.lm[i].x * dims.w, y: hd.lm[i].y * dims.h });
    const b = this.baseline;

    // Camera framing
    if (!m || !m.ok) raw.framing = ['bad', 'Can\'t see your shoulders', 'Move back or adjust the camera so it sees you from head to waist.'];
    else if (!fretHand && !strumHand) raw.framing = ['warn', 'Hands not visible', 'Make sure both hands and the guitar neck are in view.'];
    else if (!fretHand || !strumHand) raw.framing = ['warn', `${fretHand ? 'Strumming' : 'Fretting'} hand not visible`, 'Move back a little so both hands are in the picture.'];
    else raw.framing = ['good', 'You and both hands are in view'];

    if (m?.ok) {
      // Shoulders: level and not hunched up. A shrug = shoulders rise while the head stays put
      // (the ear-to-shoulder gap shrinks *and* the shoulders moved up compared to calibration).
      const tilt = Math.abs(m.tilt);
      const level = grade(tilt, 7, 13);
      const rise = b ? (b.smidY - m.smid.y) / m.sw : 0;
      const neckR = b?.neck && m.neck != null ? m.neck / b.neck : null;
      const shrugging = neckR != null && neckR < 0.88 && rise > 0.05;
      const shrug = !shrugging ? 'good' : neckR >= 0.78 ? 'warn' : 'bad';
      const st = worst(level, shrug);
      raw.shoulders = st === 'good' ? ['good', 'Low and level']
        : shrug !== 'good' && (shrug === 'bad' || level === 'good') ? [shrug, 'Shoulders raised', 'Your shoulders are creeping up. Breathe out and let them drop.']
          : [level, `Tilted ${Math.round(tilt)}°`, 'Your shoulders are tilted. Sit evenly on the chair and don\'t lean towards the guitar.'];

      // Head: the face drops towards the shoulders (without the shoulders rising), or tips down
      if (b?.head && m.head != null) {
        const r = m.head / b.head;
        const dropSt = shrugging ? 'good' : r >= 0.85 ? 'good' : r >= 0.7 ? 'warn' : 'bad';
        const tip = b.pitch != null && m.pitch != null ? m.pitch - b.pitch : 0;
        const st2 = worst(dropSt, grade(tip, 0.12, 0.2));
        const sideways = m.earTilt != null && Math.abs(m.earTilt) > 18;
        raw.head = st2 !== 'good' ? [st2, 'Head dropping forward', 'You\'re bending your neck to look at the fretboard. Sit tall and glance down with your eyes instead.']
          : sideways ? ['warn', 'Head tilted sideways', 'Your head is tilted to one side. Keep it balanced over your shoulders.']
            : ['good', 'Balanced over the shoulders'];
      } else raw.head = ['na', b ? 'Face not visible' : 'Needs calibration'];

      // Back: torso length vs baseline if the hips are visible, otherwise how far the shoulders sank
      if (b?.torso && m.torso != null) {
        const r = m.torso / b.torso;
        const lean = Math.abs(m.lean);
        const st3 = worst(r >= 0.93 ? 'good' : r >= 0.86 ? 'warn' : 'bad', grade(lean, 10, 18));
        raw.back = st3 === 'good' ? ['good', 'Upright'] : lean > 10 ? [st3, `Leaning ${Math.round(lean)}°`, 'You\'re leaning to one side. Sit centred with both feet on the floor.'] : [st3, 'Slouching', 'You\'re slouching. Sit tall, as if a string pulls the top of your head up.'];
      } else if (b) {
        const drop = (m.smid.y - b.smidY) / m.sw;
        const st3 = grade(drop, 0.12, 0.22);
        raw.back = st3 === 'good' ? ['good', 'Upright'] : [st3, 'Sinking down', 'Your shoulders have sunk lower than when you calibrated. Sit tall again.'];
      } else raw.back = ['na', 'Needs calibration'];

      // Fretting wrist: angle between the forearm (elbow → wrist) and the hand (wrist → knuckles)
      const el = m.px(fs.el);
      if (fretHand && el.v > 0.5) {
        const w = handPx(fretHand, 0), k = handPx(fretHand, 9);
        const fore = { x: w.x - el.x, y: w.y - el.y };
        if (Math.hypot(fore.x, fore.y) < 0.35 * m.sw) raw.wrist = ['na', 'Forearm not clearly visible'];
        else {
          const bend = this.ema('wrist', angleBetween(fore, { x: k.x - w.x, y: k.y - w.y }), 0.15);
          const st4 = grade(bend, 35, 55);
          raw.wrist = st4 === 'good' ? ['good', `Bend ${Math.round(bend)}°`] : [st4, `Bent ${Math.round(bend)}°`, 'Your fretting wrist is sharply bent. Bring the elbow a little closer to your body, or angle the guitar neck up.'];
        }
      } else raw.wrist = ['na', fretHand ? 'Elbow out of view' : 'Fretting hand not visible'];

      // Guitar neck angle, approximated by the line from the strumming hand to the fretting hand
      const fp = fretHand ? handPx(fretHand, 9) : m.px(fs.wr).v > 0.5 ? m.px(fs.wr) : null;
      const sp = strumHand ? handPx(strumHand, 9) : m.px(ss.wr).v > 0.5 ? m.px(ss.wr) : null;
      if (fp && sp && Math.abs(fp.x - sp.x) > 0.5 * m.sw) {
        const a = this.ema('neck', deg(Math.atan2(sp.y - fp.y, Math.abs(fp.x - sp.x))), 0.06);
        const st5 = a < -12 || a > 60 ? 'bad' : a < -3 || a > 45 ? 'warn' : 'good';
        raw.neck = st5 === 'good' ? ['good', `${Math.round(a)}° up`]
          : a < 0 ? [st5, `Pointing ${Math.round(-a)}° down`, 'The guitar neck points downward. Tilt it up a little so your fretting wrist can stay straight.']
            : [st5, `Very steep (${Math.round(a)}°)`, 'The neck is very steep. Lower it a little so your strumming arm can relax.'];
      } else raw.neck = ['na', 'Need both hands in view'];

      // Strumming: does the elbow swing as much as the wrist?
      const sel = m.px(ss.el);
      const swr = strumHand ? handPx(strumHand, 0) : m.px(ss.wr).v > 0.5 ? m.px(ss.wr) : null;
      if (sel.v > 0.5 && swr) {
        this.strumHist.push({ t: now, ex: sel.x, ey: sel.y, wx: swr.x, wy: swr.y });
        this.strumHist = this.strumHist.filter((p) => now - p.t < 1500);
        let wt = 0, et = 0;
        for (let i = 1; i < this.strumHist.length; i++) {
          const p = this.strumHist[i], q = this.strumHist[i - 1];
          wt += Math.hypot(p.wx - q.wx, p.wy - q.wy);
          et += Math.hypot(p.ex - q.ex, p.ey - q.ey);
        }
        if (wt < 1.2 * m.sw) raw.strum = ['na', 'Start strumming to check'];
        else {
          const r = this.ema('strumRatio', et / wt, 0.1);
          const st6 = grade(r, 0.45, 0.7);
          raw.strum = st6 === 'good' ? ['good', 'Wrist-driven'] : [st6, 'Whole arm swinging', 'Your whole arm is swinging. Rest the forearm on the guitar body and let the wrist do the work.'];
        }
      } else raw.strum = ['na', 'Strumming arm not visible'];
    } else {
      for (const c of CHECKS) if (c.id !== 'framing' && c.id !== 'fingers') raw[c.id] = ['na', 'Can\'t see you'];
    }

    // Fretting fingers (from the hand tracker)
    const f = out.fret;
    if (!f) raw.fingers = ['na', 'Fretting hand not visible'];
    else if (f.score == null) raw.fingers = ['na', 'Make a chord shape'];
    else {
      const st7 = f.score >= 75 ? 'good' : f.score >= 50 ? 'warn' : 'bad';
      raw.fingers = st7 === 'good' ? ['good', 'Arched and close'] : [st7, f.pinkyFlying ? 'Pinky flying away' : 'Flat fingertip', f.tips[0]];
    }
    return { raw, m };
  }

  /** Smooths raw results over time and picks the most important hint. */
  update(out, dims, now) {
    const { raw, m } = this.evaluate(out, dims, now);
    if (this.calib) {
      if (m?.ok) this.calib.samples.push(m);
      this.calib.progress = Math.min(1, this.calib.samples.length / 60);
      if (this.calib.samples.length >= 60) {
        this.baseline = makeBaseline(this.calib.samples);
        this.calib = null;
        this.smooth = {};
        this.state = {};
      }
    }
    const checks = {};
    for (const c of CHECKS) {
      const [status, detail, hint] = raw[c.id] || ['na', ''];
      const s = (this.state[c.id] ||= { val: null, naSince: null, badSince: null, status: 'na' });
      if (status === 'na') {
        s.naSince ??= now;
        if (now - s.naSince > 600) { s.status = 'na'; s.val = null; s.badSince = null; }
      } else {
        s.naSince = null;
        s.val = s.val == null ? VALUE[status] : s.val + 0.12 * (VALUE[status] - s.val);
        s.status = s.val >= 0.72 ? 'good' : s.val >= 0.38 ? 'warn' : 'bad';
        if (s.status === 'good') s.badSince = null; else s.badSince ??= now;
      }
      if (detail) s.detail = detail;
      if (hint || s.status === 'good') s.hint = hint;
      checks[c.id] = { status: s.status, detail: s.detail, hint: s.hint, since: s.badSince };
    }

    // Overall score (framing excluded, unless nothing can be seen)
    const scored = CHECKS.filter((c) => c.id !== 'framing' && checks[c.id].status !== 'na');
    const score = checks.framing.status === 'bad' || !scored.length ? null
      : Math.round(scored.reduce((a, c) => a + ({ good: 100, warn: 60, bad: 20 })[checks[c.id].status], 0) / scored.length);

    // Hint focus: the worst problem that has lasted ≥ 1.5 s; keep it on screen ≥ 4 s
    const cur = this.focus && checks[this.focus.id];
    const keep = cur && cur.status !== 'good' && cur.status !== 'na' && now - this.focus.at < 4000;
    if (!keep) {
      const cands = CHECKS.filter((c) => {
        const ch = checks[c.id];
        return (ch.status === 'bad' || ch.status === 'warn') && ch.since != null && now - ch.since >= 1500 && ch.hint;
      }).sort((a, z) => (checks[a.id].status === 'bad' ? 0 : 1) - (checks[z.id].status === 'bad' ? 0 : 1));
      const pick = cands[0];
      if (!pick) this.focus = cur && cur.status !== 'good' && cur.status !== 'na' ? this.focus : null;
      else if (!this.focus || this.focus.id !== pick.id) this.focus = { id: pick.id, at: now };
    }
    return { checks, score, focus: this.focus ? this.focus.id : null, calib: this.calib, measures: m };
  }
}
