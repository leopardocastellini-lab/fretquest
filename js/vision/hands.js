// Webcam hand tracking with MediaPipe Hand Landmarker (loaded on demand from a CDN).
// Produces posture feedback for the fretting hand and stroke timing for the strumming hand.
//
// What the camera can and can't tell: it sees 21 points per hand, so it can judge finger arch,
// a "flying" pinky, finger movement and strumming motion. It can't see which fret or string
// you're on — the microphone handles that part.

const VISION_VERSION = '0.10.14';
const VISION_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}/vision_bundle.mjs`;
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}/wasm`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const POSE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export const FINGERS = { thumb: [1, 2, 3, 4], index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };
export const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

import { keepAwake } from '../ui/wakelock.js';

const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
const norm = (v) => Math.hypot(v[0], v[1], v[2]);
const dist = (a, b) => norm(sub(a, b));
function angle(a, b, c) {
  const v1 = sub(a, b), v2 = sub(c, b);
  const d = (v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / (norm(v1) * norm(v2) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI;
}

class HandTracker {
  constructor() {
    this.listeners = new Set();
    this.running = false;
    this.loading = false;
    this.swap = false; // user override if left/right come out reversed
    this.fretSide = 'left'; // person's fretting hand ('left' for right-handed players)
    this.landmarker = null;
    this.lastVideoTime = -1;
    this.smooth = {};
    this.strum = { lastY: null, vel: 0, dir: 0, extremeY: null, strokes: [] };
    this.goodFormMs = 0;
    this.poseLandmarker = null;
    this.poseEnabled = false;
    this.poseEvery = 1; // run the pose model every Nth frame (adapts to the machine's speed)
    this.frameNo = 0;
    this.lastPose = null;
    this.costMs = 0;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  async load(onProgress) {
    if (this.landmarker) return;
    onProgress?.('Loading hand-tracking model…');
    const vision = await import(VISION_URL);
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
    this.vision = vision;
    this.fileset = fileset;
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try {
      this.landmarker = await vision.HandLandmarker.createFromOptions(fileset, opts('GPU'));
    } catch {
      this.landmarker = await vision.HandLandmarker.createFromOptions(fileset, opts('CPU'));
    }
  }

  /** Body (pose) model: shoulders, head, elbows, wrists, hips — used by the Posture Coach. */
  async loadPose(onProgress) {
    if (this.poseLandmarker) return;
    await this.load(onProgress);
    onProgress?.('Loading body-tracking model…');
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try {
      this.poseLandmarker = await this.vision.PoseLandmarker.createFromOptions(this.fileset, opts('GPU'));
    } catch {
      this.poseLandmarker = await this.vision.PoseLandmarker.createFromOptions(this.fileset, opts('CPU'));
    }
  }

  async start(video, onProgress, { pose = false } = {}) {
    if (this.running) return;
    this.loading = true;
    try {
      onProgress?.('Starting camera…');
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('The camera needs a secure (https) connection.'), { name: 'InsecureContext' });
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
      this.video = video;
      video.srcObject = this.stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      await this.load(onProgress);
      if (pose) await this.loadPose(onProgress);
      this.poseEnabled = pose;
      this.lastPose = null;
      this.running = true;
      keepAwake('camera', true);
      this.raf = requestAnimationFrame(this.loop);
    } catch (e) {
      this.stop();
      throw e;
    } finally {
      this.loading = false;
    }
  }

  stop() {
    this.running = false;
    keepAwake('camera', false);
    cancelAnimationFrame(this.raf);
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  }

  loop = () => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const v = this.video;
    if (!v || v.readyState < 2 || v.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = v.currentTime;
    const now = performance.now();
    let res, pose = null;
    try { res = this.landmarker.detectForVideo(v, now); } catch { return; }
    if (this.poseEnabled && this.poseLandmarker) {
      if (this.frameNo++ % this.poseEvery === 0) {
        try {
          const pr = this.poseLandmarker.detectForVideo(v, now);
          this.lastPose = pr.landmarks?.[0] ? { lm: pr.landmarks[0].map((p) => ({ ...p })), t: now } : null;
        } catch { /* skip this frame */ }
      }
      pose = this.lastPose && now - this.lastPose.t < 300 ? this.lastPose.lm : null;
    }
    // Keep the frame rate up on slower machines: run the pose model on every other frame if needed.
    this.costMs += 0.1 * (performance.now() - now - this.costMs);
    this.poseEvery = this.costMs > 40 ? 2 : 1;
    this.process(res, now, pose);
  };

  process(res, now, pose = null) {
    const handed = res.handedness || res.handednesses || [];
    let hands = (res.landmarks || []).map((lm, i) => {
      // MediaPipe labels assume a mirrored selfie image; our frames are not mirrored, so flip.
      const label = handed[i]?.[0]?.categoryName;
      let side = label === 'Left' ? 'right' : 'left';
      if (this.swap) side = side === 'left' ? 'right' : 'left';
      return { side, lm, world: res.worldLandmarks?.[i] || lm };
    });
    // With two hands visible, position is more reliable than the label: in the raw camera
    // image the person's left hand appears on the right side (larger x).
    if (hands.length === 2) {
      const [a, b] = hands;
      const aLeft = a.lm[0].x > b.lm[0].x;
      a.side = aLeft ? 'left' : 'right';
      b.side = aLeft ? 'right' : 'left';
      if (this.swap) { a.side = aLeft ? 'right' : 'left'; b.side = aLeft ? 'left' : 'right'; }
    }
    // With body tracking, assign each hand to the nearest wrist of the skeleton (most reliable).
    if (pose && (pose[15].visibility ?? 1) > 0.3 && (pose[16].visibility ?? 1) > 0.3) {
      for (const hd of hands) {
        const dl = Math.hypot(hd.lm[0].x - pose[15].x, hd.lm[0].y - pose[15].y);
        const dr = Math.hypot(hd.lm[0].x - pose[16].x, hd.lm[0].y - pose[16].y);
        hd.side = dl < dr ? 'left' : 'right';
        if (this.swap) hd.side = hd.side === 'left' ? 'right' : 'left';
      }
    }
    hands = hands.map((hd) => ({ ...hd, role: hd.side === this.fretSide ? 'fret' : 'strum' }));

    const fretHand = hands.find((hd) => hd.role === 'fret');
    const strumHand = hands.find((hd) => hd.role === 'strum');
    const fret = fretHand ? this.fretMetrics(fretHand, now) : null;
    const strum = strumHand ? this.strumMetrics(strumHand, now) : this.strumMetrics(null, now);

    const dt = this.lastProcess ? Math.min(200, now - this.lastProcess) : 0;
    this.lastProcess = now;
    if (fret?.score != null && fret.score >= 75) this.goodFormMs += dt;

    const out = { t: now, hands, fret, strum, pose };
    this.latest = out;
    for (const fn of this.listeners) fn(out);
  }

  ema(key, value, a = 0.35) {
    const prev = this.smooth[key];
    const v = prev == null ? value : prev + a * (value - prev);
    this.smooth[key] = v;
    return v;
  }

  fretMetrics(hand, now) {
    const w = hand.world;
    const palm = dist(w[0], w[9]) || 0.09;
    const fingers = {};
    let curled = 0, flat = 0;
    for (const name of ['index', 'middle', 'ring', 'pinky']) {
      const [mcp, pip, dip, tip] = FINGERS[name];
      const pipA = this.ema(`${name}.pip`, angle(w[mcp], w[pip], w[dip]));
      const dipA = this.ema(`${name}.dip`, angle(w[pip], w[dip], w[tip]));
      let status;
      if (pipA > 155) status = 'lifted'; // finger mostly straight: not fretting right now
      else if (dipA > 165) { status = 'flat'; flat++; curled++; } // tip joint collapsed: pad mutes strings
      else { status = 'arched'; curled++; }
      fingers[name] = { status, pip: Math.round(pipA), dip: Math.round(dipA) };
    }
    // Pinky flying far away from the ring finger
    const spread = this.ema('pinkySpread', dist(w[20], w[16]) / palm);
    const pinkyFlying = fingers.pinky.status === 'lifted' && spread > 0.85;

    // Fingertip movement relative to the palm (cm/s): lots of motion while holding a chord = unstable
    const tips = [8, 12, 16, 20].map((i) => w[i]);
    let speed = 0;
    if (this.prevTips && this.prevTipsT) {
      const dtS = (now - this.prevTipsT) / 1000;
      if (dtS > 0 && dtS < 0.3) speed = tips.reduce((s, p, i) => s + dist(p, this.prevTips[i]), 0) / 4 / dtS * 100;
    }
    this.prevTips = tips.map((p) => ({ ...p }));
    this.prevTipsT = now;
    const motion = this.ema('motion', speed, 0.2);

    let score = null;
    const tips2 = [];
    if (curled > 0) {
      score = 100 - flat * 30 - (pinkyFlying ? 20 : 0) - Math.max(0, Math.min(20, (motion - 8) * 1.5));
      score = Math.max(0, Math.round(score));
      if (flat) tips2.push('Arch your fingers: press with the tips so the pads don\'t touch the next string.');
      if (pinkyFlying) tips2.push('Your pinky is flying away — let it hover close to the strings, ready to use.');
      if (motion > 14) tips2.push('Lots of finger movement: relax and keep fretting fingers still while the chord rings.');
      if (!tips2.length) tips2.push('Nice claw shape — fingertips arched and close to the strings.');
    } else {
      tips2.push('Fretting hand visible. Make a chord shape to get posture feedback.');
    }
    return { fingers, pinkyFlying, motion: Math.round(motion), score, tips: tips2 };
  }

  strumMetrics(hand, now) {
    const st = this.strum;
    st.strokes = st.strokes.filter((s) => now - s.t < 6000);
    if (hand) {
      const y = hand.lm[9].y;
      const handSize = dist(hand.lm[0], hand.lm[9]) || 0.1;
      if (st.lastY != null) {
        const dy = y - st.lastY;
        st.vel = st.vel * 0.5 + dy * 0.5;
        const dir = st.vel > 0.002 ? 1 : st.vel < -0.002 ? -1 : st.dir;
        if (st.extremeY == null) st.extremeY = y;
        if (dir !== st.dir && st.dir !== 0) {
          const travel = Math.abs(st.lastY - st.extremeY) / handSize;
          if (travel > 0.35) st.strokes.push({ t: now, dir: st.dir > 0 ? 'down' : 'up', travel });
          st.extremeY = st.lastY;
        }
        st.dir = dir;
      }
      st.lastY = y;
    }
    const s = st.strokes;
    let rate = 0, steadiness = null;
    if (s.length >= 4) {
      const iv = [];
      for (let i = 1; i < s.length; i++) iv.push(s[i].t - s[i - 1].t);
      const mean = iv.reduce((a, b) => a + b, 0) / iv.length;
      const sd = Math.sqrt(iv.reduce((a, b) => a + (b - mean) ** 2, 0) / iv.length);
      rate = Math.round(60000 / mean);
      steadiness = Math.max(0, Math.round(100 - (sd / mean) * 200));
    }
    return { visible: !!hand, strokes: s, rate, steadiness };
  }
}

export const hands = new HandTracker();
