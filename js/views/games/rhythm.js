// Strum Sync: strum in time with a metronome. Notes scroll towards a hit line; each strum is
// judged Perfect / Great / Good / Miss by how close it lands to the beat.
import { h } from '../../ui/dom.js';
import { engine } from '../../audio/engine.js';
import { Metronome } from '../../audio/synth.js';
import { micGate } from '../../ui/widgets.js';
import * as S from '../../state.js';
import { startScreen, resultsScreen, chips } from './common.js';
import { toast } from '../../ui/effects.js';

const PATTERNS = {
  quarter: { label: 'Quarter notes', text: 'D  D  D  D', hits: [[0, 'D'], [1, 'D'], [2, 'D'], [3, 'D']] },
  eighth: { label: 'Eighth notes', text: 'D U D U D U D U', hits: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((b, i) => [b, i % 2 ? 'U' : 'D']) },
  pop: { label: 'Pop strum', text: 'D · D U · U D U', hits: [[0, 'D'], [1, 'D'], [1.5, 'U'], [2.5, 'U'], [3, 'D'], [3.5, 'U']] },
};
const BARS = 4;
const RATINGS = [[45, 'Perfect', 100, 'great'], [90, 'Great', 75, 'good'], [140, 'Good', 45, 'ok']];
const WINDOW = 180;

const game = {
  id: 'rhythm', title: 'Strum Sync', icon: '🥁', mic: true, skill: 'Timing',
  desc: 'Strum along with the metronome. Every strum is judged by how close it lands to the beat.',
  how: ['Hold any chord (Em is easiest) and strum when a marker reaches the line.', 'The first bar is a count-in: just listen.', 'Run "Calibrate" once so the game can correct for your computer\'s audio delay.'],
  bestFormat: (v) => `${v}%`,
  mount(stage) {
    let bpm = 70, pattern = 'quarter', cleanup = null;
    const showStart = () => {
      cleanup?.(); cleanup = null;
      const lat = h('span', { class: 'muted' }, `Latency correction: ${S.get().settings.latency} ms`);
      stage.replaceChildren(startScreen({
        game,
        options: [
          ['Tempo', chips([60, 70, 80, 90, 100, 120].map((b) => [b, `${b} BPM`]), bpm, (v) => { bpm = v; })],
          ['Pattern', chips(Object.entries(PATTERNS).map(([k, p]) => [k, `${p.label}: ${p.text}`]), pattern, (v) => { pattern = v; })],
          ['Calibration', h('div', { class: 'row gap' }, h('button', { class: 'btn ghost small', onclick: () => { stage.replaceChildren(); micGate(stage, () => { cleanup = calibrate(showStart); }); } }, '⏱ Calibrate'), lat)],
        ],
        note: 'Headphones work best: the click is easier to hear and the mic only picks up your guitar. Up-strums are quieter than down-strums, so give them some energy.',
        onStart: () => { stage.replaceChildren(); micGate(stage, () => { cleanup = play(); }); },
      }));
    };

    function play() {
      const P = PATTERNS[pattern];
      const interval = 60000 / bpm;
      const latency = S.get().settings.latency || 0;
      const canvas = h('canvas', { class: 'lane', width: 960, height: 200 });
      const judge = h('div', { class: 'judge' }, '');
      const stats = h('div', { class: 'lane-stats muted' }, `${bpm} BPM · ${P.label}: ${P.text}`);
      stage.replaceChildren(h('div', { class: 'card rhythm-card' }, stats, canvas, judge));
      const ctx = canvas.getContext('2d');
      let t0 = null, over = false, extras = 0;
      const expected = [];
      const pops = [];
      const met = new Metronome({
        bpm,
        onBeat: ({ beat, perfTime }) => {
          if (beat === 0) {
            t0 = perfTime;
            for (let bar = 1; bar <= BARS; bar++) for (const [b, dir] of P.hits) expected.push({ t: t0 + (bar * 4 + b) * interval, dir, hit: null });
          }
          if (beat >= (BARS + 1) * 4) met.stop();
        },
      });
      met.start();

      const off = engine.on((f) => {
        if (!f.onset || t0 == null || over) return;
        const t = f.t - latency;
        let best = null;
        for (const e of expected) if (!e.hit && Math.abs(t - e.t) < WINDOW && (!best || Math.abs(t - e.t) < Math.abs(t - best.t))) best = e;
        if (!best) { if (t > t0 + 4 * interval - 200) extras++; return; }
        const err = t - best.t;
        const r = RATINGS.find(([lim]) => Math.abs(err) <= lim);
        best.hit = r ? { err, label: r[1], pts: r[2], cls: r[3] } : { err, label: 'Miss', pts: 0, cls: 'bad' };
        pops.push({ text: best.hit.label, cls: best.hit.cls, t: performance.now() });
        judge.className = `judge ${best.hit.cls}`;
        judge.textContent = `${best.hit.label}  ${err > 0 ? '+' : ''}${Math.round(err)} ms`;
      });

      const COLORS = { great: '#3ddc84', good: '#9be15d', ok: '#ffcc4d', bad: '#ff5d5d' };
      const HIT_X = 150, PX = 0.32;
      let raf;
      const draw = () => {
        raf = requestAnimationFrame(draw);
        const now = performance.now();
        const W = canvas.width, H = canvas.height, mid = H / 2;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#1a1613';
        ctx.fillRect(0, mid - 46, W, 92);
        if (t0 == null) return;
        // beat & bar lines
        for (let b = 0; b <= (BARS + 1) * 4; b++) {
          const x = HIT_X + (t0 + b * interval - now) * PX;
          if (x < -10 || x > W + 10) continue;
          ctx.strokeStyle = b % 4 === 0 ? '#5a4d42' : '#2f2823';
          ctx.lineWidth = b % 4 === 0 ? 3 : 1;
          ctx.beginPath(); ctx.moveTo(x, mid - 46); ctx.lineTo(x, mid + 46); ctx.stroke();
        }
        // hit line
        ctx.strokeStyle = '#f5a524'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(HIT_X, mid - 56); ctx.lineTo(HIT_X, mid + 56); ctx.stroke();
        // count-in
        const sinceStart = now - t0;
        if (sinceStart < 4 * interval && sinceStart > -interval) {
          const n = Math.floor(sinceStart / interval) + 1;
          if (n >= 1) {
            ctx.fillStyle = 'rgba(245,165,36,0.9)';
            ctx.font = '700 64px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(String(n), W / 2, mid + 22);
          }
        }
        // notes
        for (const e of expected) {
          const x = HIT_X + (e.t - now) * PX;
          if (x < -40 || x > W + 40) continue;
          const missed = !e.hit && now - e.t > WINDOW;
          const col = e.hit ? COLORS[e.hit.cls] : missed ? '#5a4d42' : '#f3ece4';
          ctx.globalAlpha = e.hit ? 0.55 : 1;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(x - 18, mid - 26, 36, 52, 10);
          ctx.fill();
          ctx.fillStyle = '#12100e';
          ctx.font = '700 26px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(e.dir === 'D' ? '↓' : '↑', x, mid + 9);
          ctx.globalAlpha = 1;
        }
        // rating pops
        for (const p of pops) {
          const age = now - p.t;
          if (age > 700) continue;
          ctx.globalAlpha = 1 - age / 700;
          ctx.fillStyle = COLORS[p.cls];
          ctx.font = '700 22px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(p.text, HIT_X, mid - 60 - age * 0.04);
          ctx.globalAlpha = 1;
        }
        if (expected.length && now > expected[expected.length - 1].t + 700 && !over) finish();
      };
      raf = requestAnimationFrame(draw);

      function stop() { over = true; met.stop(); off(); cancelAnimationFrame(raf); }
      function finish() {
        stop();
        const n = expected.length;
        const hits = expected.filter((e) => e.hit && e.hit.pts > 0);
        const accuracy = Math.round(expected.reduce((a, e) => a + (e.hit?.pts || 0), 0) / n);
        const mean = hits.length ? hits.reduce((a, e) => a + e.hit.err, 0) / hits.length : 0;
        const downs = expected.filter((e) => e.dir === 'D'), ups = expected.filter((e) => e.dir === 'U');
        const rate = (arr) => (arr.length ? Math.round((arr.filter((e) => e.hit?.pts > 0).length / arr.length) * 100) : null);
        const lines = [`${hits.length} of ${n} strums on the beat · ${expected.filter((e) => e.hit?.label === 'Perfect').length} perfect`];
        lines.push(Math.abs(mean) < 20 ? 'Your timing is centred on the beat.' : mean > 0 ? `You tend to drag (late by ${Math.round(mean)} ms). Anticipate the click a little.` : `You tend to rush (early by ${Math.round(-mean)} ms). Relax and wait for the click.`);
        if (ups.length && rate(ups) < rate(downs) - 25) lines.push(`Up-strums landed ${rate(ups)}% of the time vs ${rate(downs)}% for down-strums. Keep the pendulum moving and brush the top strings on the way up.`);
        if (extras > 2) lines.push(`${extras} extra strums between markers. Keep the motion going but only hit the strings on the markers.`);
        S.track('rhythmHits', hits.length);
        if (accuracy >= 90) S.unlock('rhythm_90');
        stage.replaceChildren(resultsScreen({ game, bestKey: `rhythm:${bpm}:${pattern}`, score: accuracy, scoreLabel: '% accuracy', xp: Math.round(accuracy * 0.3), onAgain: showStart, lines }));
      }
      return stop;
    }

    function calibrate(done) {
      const beats = [];
      const errs = [];
      const info = h('div', { class: 'calib-big' }, 'Get ready…');
      const sub = h('p', { class: 'muted' }, 'Strum once exactly on each click: 4 count-in clicks, then 8 to measure.');
      stage.replaceChildren(h('div', { class: 'card game-start' }, h('div', { class: 'game-icon' }, '⏱'), h('h2', null, 'Latency calibration'), info, sub));
      const met = new Metronome({
        bpm: 80,
        onBeat: ({ beat, perfTime }) => {
          beats.push(perfTime);
          setTimeout(() => { info.textContent = beat < 4 ? `Count-in ${beat + 1}` : `Strum! ${beat - 3}/8`; }, Math.max(0, perfTime - performance.now()));
          if (beat >= 12) { met.stop(); setTimeout(finish, 400); }
        },
      });
      met.start();
      const off = engine.on((f) => {
        if (!f.onset || beats.length < 5) return;
        let best = null;
        for (const b of beats.slice(4)) if (best == null || Math.abs(f.t - b) < Math.abs(f.t - best)) best = b;
        if (best != null && Math.abs(f.t - best) < 250) errs.push(f.t - best);
      });
      function finish() {
        off();
        if (errs.length < 4) {
          toast('Not enough strums heard. Check the mic level and try again.', { type: 'bad', icon: '⏱' });
          done();
          return;
        }
        const sorted = [...errs].sort((x, y) => x - y);
        const med = Math.round(sorted[Math.floor(sorted.length / 2)]);
        S.setSetting('latency', med);
        toast(`Calibrated: ${med} ms latency correction saved.`, { type: 'good', icon: '⏱' });
        done();
      }
      return () => { met.stop(); off(); };
    }

    showStart();
    return () => cleanup?.();
  },
};
export default game;
