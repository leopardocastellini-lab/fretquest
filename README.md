# FretQuest: a guitar coach that listens and watches

FretQuest is a browser app for learning guitar. It listens to your playing through the microphone, can watch your hands through the webcam, and coaches you towards a **clean sound**. It also teaches the basics of music theory and uses XP, streaks, quests and games to keep practice fun.

Everything runs locally in your browser. Audio and video are analysed live and never uploaded. Progress is saved in the browser on this computer.

**Use it online, on any device:** https://leopardocastellini-lab.github.io/fretquest/

## Start it on this PC

You need [Node.js](https://nodejs.org) (already installed on this PC).

- **Double-click `start.bat`**, or
- in a terminal, inside this folder: `npm start`, then open **http://127.0.0.1:8765**

Use Chrome or Edge, and allow the microphone (and the camera, if you want hand tracking) when asked. Tips:
- Sit 30–60 cm from the mic, in a quiet room.
- On an electric guitar, use a **clean tone** (no distortion). With an audio interface, pick it under *Progress → Settings → Microphone input*.
- Headphones help in the ear trainer and rhythm game, so the mic doesn't hear the app.

## Use it on your phone

**Easiest:** open **https://leopardocastellini-lab.github.io/fretquest/** on your phone, in Chrome (Android) or Safari (iPhone), and allow the mic and camera. Then add it to your home screen: on Android tap *⋮ → Add to Home screen / Install app*; on iPhone tap *Share → Add to Home Screen*. It then opens like an app and works offline after the first visit (`manifest.webmanifest` + `sw.js`).

The online copy is published from this folder's git repository through GitHub Pages. After changing the app, run `git push` and the site updates within a minute or two.

### Without the internet: phone mode over home Wi-Fi

Phones only allow the microphone and camera on secure (https) addresses, so FretQuest also has a **phone mode** that serves it securely from this PC over your home Wi-Fi:

1. Double-click **`start-phone.bat`**. Your PC's browser opens a page with a **QR code**.
2. With your phone on the **same Wi-Fi**, scan the QR code (or type the address shown, like `https://192.168.1.20:8443`).
3. The phone warns that the connection isn't private. That's expected: the certificate was made on this PC (it lives in `.certs/`, which is never served). Tap *Advanced → Proceed* (Android) or *Show Details → visit this website* (iPhone).
4. Allow the mic and camera. Optionally add FretQuest to your home screen.
5. If Windows asks whether Node.js may use the network, allow it on **private networks**.

The PC has to stay on while you use the phone this way. In both cases the phone keeps its own progress (XP, streak, lessons), separate from this PC's.

## What's inside

| Area | What it does |
|---|---|
| **Tuner** | Chromatic tuner with automatic string detection, reference tones, string lock and A4 calibration. |
| **Lessons** | 21 lessons in 5 units: *Start Here* (guitar parts, tuning, posture, first clean notes), *Music Theory Basics* (alphabet, fretboard, octaves, major scale, intervals, chords, keys, rhythm), *First Chords*, *Rhythm & Strumming*, *Single Notes & Scales*. Steps include quizzes, interactive fretboards, sound examples, and exercises the mic checks. |
| **Clean Sound Lab** | Grades every note on **tone** (buzz), **sustain**, **tuning** and **stability**, with specific fixes ("move closer to the fret", "a finger is touching the string", "you're pressing too hard: sharp"). Chord **strum check** shows which notes ring and which are missing. **String by string** grades each string of a chord to find the exact muting finger. |
| **Posture Coach** | Live webcam check of your whole upper body (MediaPipe body + hand tracking): relaxed shoulders, head up, sitting tall, guitar-neck angle, fretting-wrist bend, arched fingertips, and strumming from the wrist. Calibrates to your relaxed posture first, colours a skeleton overlay per check, and shows (or speaks) the most important hint. Rewards minutes of good posture with XP. Includes an illustrated posture & technique guide. |
| **Hand coach** | Lighter hand-only panel in the Lab: arched vs. flat fingertips, a "flying" pinky, finger movement, and strumming-hand stroke rate and steadiness. |
| **Illustrations** | Do/avoid drawings of posture, finger arch, where to press, wrist, neck angle, pick grip and strumming, used in lessons, the Posture Coach, and next to Lab tips when a note buzzes or dies. |
| **Games** | *Note Hunter* (find notes against the clock), *Chord Switch* (one-minute chord changes), *Strum Sync* (rhythm game with latency calibration), *Ear Trainer* (intervals, or play it back), *Fretboard Quiz* (no guitar needed). |
| **Progress** | XP and levels, daily streak, 3 daily quests, 21 achievements, practice calendar, clean-tone trend chart, settings, export. |

## How the coaching works

- **Pitch**: the YIN algorithm (`js/audio/pitch.js`) gives a frequency and a *periodicity confidence*. A clean, ringing string is very periodic. Buzz, rattle and muting lower the confidence.
- **Clean-note grade** (`js/audio/analysis.js`): each pluck is segmented by onset detection, then scored on tone (periodicity + high-frequency buzz energy), sustain, average tuning, and pitch wobble.
- **Chords** (`js/audio/chroma.js`): spectral peaks from 75–540 Hz are folded into 12 pitch classes, with overtone suppression so a low E's harmonics don't fake a G#. The result is compared to chord templates.
- **Hands** (`js/vision/hands.js`): 21 landmarks per hand. Joint angles show finger arch; the camera can't see frets, so the mic does that part.

The thresholds were tuned on synthesised guitar notes (see `tests/`). Real guitars, mics and rooms differ, so expect to adjust thresholds in `analysis.js` and `chroma.js` after trying it with your own instrument. Mic sensitivity can also be changed in Settings.

## Developer notes

- No build step and no dependencies: plain ES modules. `server.js` is a tiny static server (browsers only allow mic and camera on `localhost`/`127.0.0.1` or HTTPS).
- `npm test` runs the DSP checks (pitch accuracy, clean / muted / buzzing / sharp notes, chord recognition, muted-string detection).
- Open `http://127.0.0.1:8765/?loopback` and click once to analyse the app's own synth instead of the mic. `window.fq` exposes `engine`, `synth`, `hands` and the state store in the console.

```
js/
  audio/     engine (mic + analysis loop), pitch (YIN), analysis (note grading, trackers), chroma (chords), synth, ks
  vision/    hands (MediaPipe hand tracking + posture metrics)
  music/     theory, chords
  lessons/   data (curriculum)
  ui/        dom helpers, widgets, fretboard, chord diagrams, chord checks, hand panel, effects
  views/     home, tuner, lessons, lab, games (+ games/*), progress
  state.js   XP, levels, streaks, quests, achievements, settings (localStorage)
```
