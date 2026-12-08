// Curriculum. Each lesson is a list of steps rendered by the lesson player (views/lessons.js).
// Step types:
//   text      { html }
//   illo      { html, pair:'name' } or { html, items:[[name, good, caption]] }   illustrations
//   fret      { html, markers:[{s,f,label,cls}], frets }      interactive fretboard (click to hear)
//   chord     { chords:[name], html }                         chord diagram(s) with a play button
//   listen    { html, items:[{label, notes:[midi], mode:'seq'|'strum'}] }
//   quiz      { q, options:[], answer, explain }
//   play      { html, targets:[{s,f}], mode:'clean'|'seq', minScore }   mic-checked notes
//   playPc    { html, pc, label }                             play any note of a pitch class
//   chordcheck{ chord, html }                                 mic-checked strum
//   tune      { html }                                        tune all six strings
//   hand      { html }                                        optional camera posture check
//   metronome { html, bpm }
//   link      { html, href, label }
// Strings: s = 0 is the low E (6th) string, s = 5 is the high e (1st) string.

const E = 0, A = 1, D = 2, G = 3, B = 4, e = 5;

export const UNITS = [
  {
    id: 'start', title: 'Start Here', kind: 'technique', icon: '🎸',
    blurb: 'Your guitar, tuning, posture and your very first clean notes.',
    lessons: [
      {
        id: 'g1', title: 'Meet your guitar', xp: 30, minutes: 4,
        steps: [
          { t: 'text', html: `<h3>The parts that matter</h3>
            <ul><li><b>Headstock & tuning pegs</b> — turn them to tune each string.</li>
            <li><b>Nut</b> — the slotted strip where the strings leave the headstock.</li>
            <li><b>Neck & fretboard</b> — where your fretting hand presses the strings.</li>
            <li><b>Frets</b> — the metal strips across the neck. Pressing between two frets shortens the string and raises the pitch.</li>
            <li><b>Body & bridge</b> — where you pick or strum, and where the strings are anchored.</li></ul>
            <p>The strings are numbered from <b>1 (thinnest, highest sound)</b> to <b>6 (thickest, lowest sound)</b>.</p>` },
          { t: 'fret', frets: 5, markers: [0, 1, 2, 3, 4, 5].map((s) => ({ s, f: 0, label: 'EADGBE'[s], cls: 'root' })),
            html: `<p>Standard tuning, from the thickest string to the thinnest: <b>E A D G B E</b>.<br>
            A classic way to remember it: <i><b>E</b>ddie <b>A</b>te <b>D</b>ynamite, <b>G</b>ood <b>B</b>ye <b>E</b>ddie</i>.</p>
            <p class="hint">Click the dots to hear each open string.</p>` },
          { t: 'quiz', q: 'Which string is "string 1"?', options: ['The thickest one (low E)', 'The thinnest one (high e)', 'The middle one (G)'], answer: 1,
            explain: 'Strings are numbered from the thinnest (1) to the thickest (6).' },
          { t: 'quiz', q: 'The open strings, from thickest to thinnest, are…', options: ['E A D G B E', 'E B G D A E', 'A D G C E A'], answer: 0,
            explain: 'E A D G B E. Both outer strings are E, two octaves apart.' },
          { t: 'play', mode: 'clean', minScore: 30, targets: [{ s: E, f: 0 }],
            html: '<p>Let\'s check your microphone. Pluck the open <b>low E string</b> (the thickest) and let it ring.</p>' },
        ],
      },
      {
        id: 'g2', title: 'Tune up', xp: 30, minutes: 4,
        steps: [
          { t: 'text', html: `<h3>Every session starts in tune</h3>
            <p>An out-of-tune guitar makes even perfect technique sound wrong, so tuning is always step one.</p>
            <ul><li>Pluck one string and watch the tuner.</li>
            <li><b>Flat</b> (needle left): tighten the peg slowly — the pitch goes up.</li>
            <li><b>Sharp</b> (needle right): loosen it a little, then come back <i>up</i> to the note. Tuning up from below keeps the string from slipping.</li>
            <li>Turn in small steps. Strings react quickly.</li></ul>` },
          { t: 'tune', html: '<p>Tune all six strings. Each one turns green after it holds within ±10 cents.</p>' },
        ],
      },
      {
        id: 'g3', title: 'Posture & holding the guitar', xp: 30, minutes: 5,
        steps: [
          { t: 'text', html: `<h3>Sit so your hands can relax</h3>
            <ul><li>Sit tall, shoulders loose. The guitar's waist rests on your strumming-side leg.</li>
            <li>Tilt the neck slightly upward and keep the body upright against you; don't lean it back to look at the fretboard.</li>
            <li><b>Strumming arm:</b> the forearm rests on the edge of the body. Strum from the wrist, not the whole arm.</li>
            <li><b>Fretting hand:</b> thumb behind the neck, roughly behind your middle finger. Leave a small gap between your palm and the neck.</li>
            <li>Keep the fretting wrist fairly straight. A sharply bent wrist tires quickly and can hurt.</li></ul>` },
          { t: 'illo', pair: 'postureFront', good: 'Relaxed and upright', bad: 'Hunched, neck pointing down',
            html: '<p>Here is what that looks like from the front, the same view the Posture Coach camera has:</p>' },
          { t: 'illo', items: [['sitTall', true, 'Back long, feet flat'], ['sitTall', false, 'Slouching rounds the back']], html: '<p>And from the side:</p>' },
          { t: 'text', html: `<h3>Fingertips, not finger pads</h3>
            <p>Press with the very <b>tip</b> of the finger, with the finger arched like a claw. That way it touches only its own string and the strings next to it ring freely.</p>
            <p>Place the fingertip <b>just behind the fret wire</b>. That spot needs the least pressure and gives the cleanest sound. Keep your fretting-hand nails short.</p>` },
          { t: 'illo', pair: 'fretHand', good: 'Arched: the next strings ring', bad: 'Flat: the pad mutes the next string',
            html: '<p>Looking down the neck from the headstock. Compare the two finger shapes:</p>' },
          { t: 'illo', items: [['fingerPlacement', true, 'Where to press inside a fret']], html: '' },
          { t: 'quiz', q: 'Where should your fingertip press the string?', options: ['Right in the middle between two frets', 'Just behind the fret wire', 'Directly on top of the fret wire'], answer: 1,
            explain: 'Just behind the fret: less pressure, less buzz. On top of the fret the note sounds thin or muted; too far back and it buzzes.' },
          { t: 'link', html: '<p><b>Check yourself live:</b> the <b>Posture Coach</b> watches you through the webcam and gives hints, on screen or spoken, about your shoulders, head, back, guitar angle, fretting wrist and fingertips.</p>', href: '#/posture', label: 'Open the Posture Coach' },
        ],
      },
      {
        id: 'g4', title: 'Your first clean notes', xp: 40, minutes: 6,
        steps: [
          { t: 'text', html: `<h3>The recipe for a clean note</h3>
            <ol><li>Arch your finger and place the <b>tip</b> just behind the fret.</li>
            <li>Press just hard enough. Too little and it buzzes; too much and it goes sharp and tires your hand.</li>
            <li>Pluck the string and let it <b>ring</b>. Keep your other fingers off it.</li></ol>
            <p>The coach grades each note on <b>tone</b> (no buzz), <b>sustain</b> (how long it rings), <b>tuning</b> and <b>stability</b>.</p>` },
          { t: 'illo', items: [['fingerPlacement', true, 'Just behind the fret = clean'], ['fretHand', true, 'Fingertip straight down']], html: '' },
          { t: 'fret', frets: 5, markers: [{ s: B, f: 1, label: 'C', cls: 'target' }, { s: G, f: 2, label: 'A', cls: 'target' }, { s: B, f: 3, label: 'D', cls: 'target' }],
            html: '<p>Here are your first three notes. Click a dot to hear how it should sound.</p>' },
          { t: 'play', mode: 'clean', minScore: 55, targets: [{ s: B, f: 1 }],
            html: '<p>Use your <b>index finger</b> on the <b>B string, 1st fret</b> (that\'s a C). Get it to ring clean.</p>' },
          { t: 'play', mode: 'clean', minScore: 55, targets: [{ s: G, f: 2 }],
            html: '<p>Now your <b>middle finger</b> on the <b>G string, 2nd fret</b> (an A).</p>' },
          { t: 'play', mode: 'clean', minScore: 55, targets: [{ s: B, f: 3 }],
            html: '<p>Now your <b>ring finger</b> on the <b>B string, 3rd fret</b> (a D).</p>' },
          { t: 'text', html: `<h3>Drill: find the minimum pressure</h3>
            <p>Press so lightly that the note buzzes, then add pressure bit by bit until it <i>just</i> rings clean. That's all the pressure you need. Practise this and your hand will tire much less.</p>
            <p>Want more practice? The <a href="#/lab">Clean Sound Lab</a> grades every note you play.</p>` },
        ],
      },
    ],
  },
  {
    id: 'theory', title: 'Music Theory Basics', kind: 'theory', icon: '🧠',
    blurb: 'The musical alphabet, the fretboard, scales, intervals, chords, keys and rhythm.',
    lessons: [
      {
        id: 't1', title: 'The musical alphabet', xp: 30, minutes: 4,
        steps: [
          { t: 'text', html: `<h3>Only 12 notes</h3>
            <p>Music uses seven letters: <b>A B C D E F G</b>. After G it starts again at A.</p>
            <p>Between most letters there's an extra note. A <b>sharp (♯)</b> raises a note by one step and a <b>flat (♭)</b> lowers it, so A♯ and B♭ are the same note.</p>
            <p>Two pairs have nothing in between: <b>B–C</b> and <b>E–F</b>. That leaves 12 notes in total:</p>
            <p class="big-notes">A · A♯ · B · C · C♯ · D · D♯ · E · F · F♯ · G · G♯</p>` },
          { t: 'quiz', q: 'Which pair has NO note in between?', options: ['C and D', 'E and F', 'G and A'], answer: 1, explain: 'E–F and B–C are only a half step apart.' },
          { t: 'quiz', q: 'A♯ is the same note as…', options: ['B♭', 'A♭', 'B'], answer: 0, explain: 'Raising A by a half step gives the same note as lowering B by a half step.' },
          { t: 'quiz', q: 'How many different notes are there before the pattern repeats?', options: ['7', '10', '12'], answer: 2, explain: 'Seven letter names plus five sharps/flats make 12.' },
        ],
      },
      {
        id: 't2', title: 'Notes on the fretboard', xp: 40, minutes: 6,
        steps: [
          { t: 'text', html: `<h3>One fret = one half step</h3>
            <p>Each fret raises a note by a <b>half step</b>, the smallest step in Western music. So if you know a string's open note, you can count up the alphabet to find any fret.</p>
            <p>At the <b>12th fret</b> (the double dot) the note comes back to the open string's name, one octave higher.</p>` },
          { t: 'fret', frets: 12, markers: Array.from({ length: 13 }, (_, f) => ({ s: E, f, label: ['E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B', 'C', 'C♯', 'D', 'D♯', 'E'][f], cls: f === 0 || f === 12 ? 'root' : 'scale' })),
            html: '<p>The low E string, fret by fret. Notice that E→F and B→C are only one fret apart.</p>' },
          { t: 'quiz', q: 'What note is on the low E string, 1st fret?', options: ['F', 'F♯', 'D♯'], answer: 0, explain: 'E and F are a half step apart, so one fret up from E is F.' },
          { t: 'quiz', q: 'What note is on the low E string, 5th fret?', options: ['A', 'G', 'B'], answer: 0,
            explain: 'E → F → F♯ → G → G♯ → A. The 5th fret matches the next open string (A), which is why you can tune by matching the 5th fret to the next string.' },
          { t: 'play', mode: 'seq', targets: [{ s: E, f: 0 }, { s: E, f: 1 }, { s: E, f: 3 }, { s: E, f: 5 }],
            html: '<p>Play <b>E, F, G, A</b> on the low E string (frets 0, 1, 3, 5). Each one lights up when the coach hears it.</p>' },
        ],
      },
      {
        id: 't3', title: 'Octaves', xp: 30, minutes: 4,
        steps: [
          { t: 'text', html: `<h3>Same name, double the frequency</h3>
            <p>Two notes an <b>octave</b> apart share a letter name and sound like the same note, just higher or lower. Physically, the higher note vibrates exactly twice as fast. The A your tuner uses is 440 Hz; the A an octave above is 880 Hz.</p>` },
          { t: 'listen', html: '<p>Three As, each one octave higher than the last:</p>', items: [{ label: 'A2 → A3 → A4', notes: [45, 57, 69], mode: 'seq' }, { label: 'E2 → E3 → E4', notes: [40, 52, 64], mode: 'seq' }] },
          { t: 'fret', frets: 12, markers: [{ s: A, f: 0 }, { s: E, f: 5 }, { s: G, f: 2 }, { s: D, f: 7 }, { s: e, f: 5 }, { s: B, f: 10 }, { s: A, f: 12 }].map((m) => ({ ...m, label: 'A', cls: 'root' })),
            html: '<p>Every A between the nut and the 12th fret. Learning octave shapes, like "two strings up, two frets up", helps you find notes fast.</p>' },
          { t: 'quiz', q: 'If a note vibrates at 220 Hz, the note one octave higher is…', options: ['330 Hz', '440 Hz', '880 Hz'], answer: 1, explain: 'One octave up doubles the frequency: 220 × 2 = 440 Hz.' },
          { t: 'playPc', pc: 9, label: 'A', html: '<p>Play <b>any A</b> on your guitar, in any octave.</p>' },
        ],
      },
      {
        id: 't4', title: 'Steps and the major scale', xp: 40, minutes: 6,
        steps: [
          { t: 'text', html: `<h3>Whole steps and half steps</h3>
            <p>A <b>half step</b> (H) is 1 fret. A <b>whole step</b> (W) is 2 frets.</p>
            <p>The <b>major scale</b>, the "do-re-mi" sound, always follows this pattern:</p>
            <p class="big-notes">W · W · H · W · W · W · H</p>
            <p>Start on C and you get <b>C D E F G A B C</b>, with no sharps or flats.</p>` },
          { t: 'fret', frets: 5, markers: [{ s: A, f: 3, label: 'C', cls: 'root' }, { s: D, f: 0, label: 'D' }, { s: D, f: 2, label: 'E' }, { s: D, f: 3, label: 'F' }, { s: G, f: 0, label: 'G' }, { s: G, f: 2, label: 'A' }, { s: B, f: 0, label: 'B' }, { s: B, f: 1, label: 'C', cls: 'root' }].map((m) => ({ cls: 'scale', ...m })),
            html: '<p>C major scale in open position. Click the notes in order to hear the pattern.</p>' },
          { t: 'listen', html: '', items: [{ label: '▶ C major scale', notes: [48, 50, 52, 53, 55, 57, 59, 60], mode: 'seq' }] },
          { t: 'quiz', q: 'The major scale pattern is…', options: ['W W H W W W H', 'W H W W H W W', 'H W W W H W W'], answer: 0, explain: 'W W H W W W H. Learn it once and you can build a major scale from any note.' },
          { t: 'play', mode: 'seq', targets: [{ s: A, f: 3 }, { s: D, f: 0 }, { s: D, f: 2 }, { s: D, f: 3 }, { s: G, f: 0 }, { s: G, f: 2 }, { s: B, f: 0 }, { s: B, f: 1 }],
            html: '<p>Play the C major scale shown above, one note at a time.</p>' },
        ],
      },
      {
        id: 't5', title: 'Intervals', xp: 40, minutes: 5,
        steps: [
          { t: 'text', html: `<h3>The distance between two notes</h3>
            <table class="mini-table"><tr><th>Interval</th><th>Half steps</th><th>Sound</th></tr>
            <tr><td>Minor 3rd</td><td>3</td><td>sad, dark</td></tr>
            <tr><td>Major 3rd</td><td>4</td><td>bright, happy</td></tr>
            <tr><td>Perfect 4th</td><td>5</td><td>open, "Here Comes the Bride"</td></tr>
            <tr><td>Perfect 5th</td><td>7</td><td>strong, stable (power chords!)</td></tr>
            <tr><td>Octave</td><td>12</td><td>same note, higher</td></tr></table>` },
          { t: 'listen', html: '<p>Listen and compare:</p>', items: [
            { label: 'Minor 3rd (C–E♭)', notes: [48, 51], mode: 'seq' }, { label: 'Major 3rd (C–E)', notes: [48, 52], mode: 'seq' },
            { label: 'Perfect 4th (C–F)', notes: [48, 53], mode: 'seq' }, { label: 'Perfect 5th (C–G)', notes: [48, 55], mode: 'seq' }, { label: 'Octave (C–C)', notes: [48, 60], mode: 'seq' }] },
          { t: 'quiz', q: 'How many frets is a perfect 5th?', options: ['5', '7', '4'], answer: 1, explain: '7 half steps = 7 frets. It\'s the interval in every power chord.' },
          { t: 'quiz', q: 'Which is larger?', options: ['Major 3rd (4 half steps)', 'Minor 3rd (3 half steps)', 'They\'re the same size'], answer: 0, explain: 'The major 3rd is one half step wider, and that one half step is the whole difference between major and minor.' },
          { t: 'link', html: '<p>Train your ear on these in the <b>Ear Trainer</b> game.</p>', href: '#/game/ear', label: 'Open Ear Trainer' },
        ],
      },
      {
        id: 't6', title: 'How chords are built', xp: 40, minutes: 5,
        steps: [
          { t: 'text', html: `<h3>Stack thirds, get a chord</h3>
            <p>A <b>chord</b> is three or more notes played together. The basic one is the <b>triad</b>: a root, a 3rd and a 5th.</p>
            <ul><li><b>Major</b> = root + <b>major 3rd</b> + 5th → bright. C major = C E G.</li>
            <li><b>Minor</b> = root + <b>minor 3rd</b> + 5th → darker. C minor = C E♭ G.</li></ul>
            <p>Only one note changes, and that changes the whole mood. Guitar chords repeat some of these notes on several strings.</p>` },
          { t: 'listen', html: '<p>Major vs minor:</p>', items: [
            { label: 'A major', notes: [45, 52, 57, 61, 64], mode: 'strum' }, { label: 'A minor', notes: [45, 52, 57, 60, 64], mode: 'strum' },
            { label: 'E major', notes: [40, 47, 52, 56, 59, 64], mode: 'strum' }, { label: 'E minor', notes: [40, 47, 52, 55, 59, 64], mode: 'strum' }] },
          { t: 'quiz', q: 'A C major chord contains the notes…', options: ['C E G', 'C E♭ G', 'C F A'], answer: 0, explain: 'C (root), E (major 3rd), G (5th).' },
          { t: 'quiz', q: 'What makes a chord minor?', options: ['A lowered (minor) 3rd', 'A lowered 5th', 'An added 7th'], answer: 0, explain: 'The minor 3rd is a half step lower than the major 3rd.' },
          { t: 'text', html: `<h3>Bonus: power chords and 7ths</h3>
            <p><b>Power chords</b> (written like E5) are just root + 5th. With no 3rd they're neither major nor minor, which is why distorted rock guitar uses them so much.</p>
            <p><b>Seventh chords</b> (like G7) add a fourth note and sound bluesy and restless, as if they want to move to another chord.</p>` },
        ],
      },
      {
        id: 't7', title: 'Keys & chord progressions', xp: 40, minutes: 6,
        steps: [
          { t: 'text', html: `<h3>A key is a home base</h3>
            <p>A <b>key</b> is a home note plus its scale. Build a triad on each note of the major scale and you get the key's family of chords, numbered with Roman numerals:</p>
            <table class="mini-table"><tr><th></th><th>I</th><th>ii</th><th>iii</th><th>IV</th><th>V</th><th>vi</th></tr>
            <tr><td>Key of C</td><td>C</td><td>Dm</td><td>Em</td><td>F</td><td>G</td><td>Am</td></tr>
            <tr><td>Key of G</td><td>G</td><td>Am</td><td>Bm</td><td>C</td><td>D</td><td>Em</td></tr></table>
            <p>Upper case = major, lower case = minor. A huge number of songs use only I, IV, V and vi.</p>` },
          { t: 'listen', html: '<p>Hear two common progressions:</p>', items: [
            { label: 'I–IV–V–I in G (G C D G)', chords: ['G', 'C', 'D', 'G'] },
            { label: 'I–V–vi–IV in C (C G Am F)', chords: ['C', 'G', 'Am', 'F'] }] },
          { t: 'quiz', q: 'In the key of G, the IV chord is…', options: ['C', 'D', 'Em'], answer: 0, explain: 'Count up the G major scale: G (I), A (ii), B (iii), C (IV).' },
          { t: 'quiz', q: 'In a major key, which chord is minor?', options: ['vi', 'IV', 'V'], answer: 0, explain: 'ii, iii and vi are minor; I, IV and V are major.' },
        ],
      },
      {
        id: 't8', title: 'Rhythm basics', xp: 40, minutes: 5,
        steps: [
          { t: 'text', html: `<h3>Beats, bars and tempo</h3>
            <ul><li>The <b>beat</b> is the steady pulse you tap your foot to. <b>Tempo</b> is measured in beats per minute (BPM).</li>
            <li>Most songs are in <b>4/4</b>: four beats per bar, counted "<b>1 2 3 4</b>".</li>
            <li>A <b>quarter note</b> lasts one beat. <b>Eighth notes</b> split each beat in two: "1 <b>&</b> 2 <b>&</b> 3 <b>&</b> 4 <b>&</b>".</li>
            <li>Strumming rule of thumb: <b>down</b> strums on the numbers, <b>up</b> strums on the "&"s.</li></ul>` },
          { t: 'metronome', bpm: 70, html: '<p>Start the metronome and count out loud: "1 2 3 4". The accented click is beat 1. Then tap your foot along with it.</p>' },
          { t: 'quiz', q: 'At 60 BPM, how many beats happen each second?', options: ['1', '2', '0.5'], answer: 0, explain: '60 beats per minute = 1 beat per second.' },
          { t: 'quiz', q: 'Counting "1 & 2 & 3 & 4 &", which strums are usually up-strums?', options: ['The "&"s', 'The numbers', 'Beats 2 and 4'], answer: 0, explain: 'Down on the numbers, up on the "&"s, so your hand moves like a pendulum.' },
        ],
      },
    ],
  },
  {
    id: 'chords', title: 'First Chords', kind: 'technique', icon: '🎶',
    blurb: 'Em, E, Am, A, D, C and G, played clean and changed smoothly.',
    lessons: [
      {
        id: 'c1', title: 'E minor, your first chord', xp: 50, minutes: 5,
        steps: [
          { t: 'chord', chords: ['Em'], html: `<p><b>Em</b> uses only two fingers:</p>
            <ul><li>Middle finger (2): <b>A string, 2nd fret</b></li><li>Ring finger (3): <b>D string, 2nd fret</b></li></ul>
            <p>Strum all six strings. Keep both fingers arched so the open G, B and E strings ring.</p>` },
          { t: 'chordcheck', chord: 'Em', html: '<p>Strum <b>Em</b> once and let it ring. The coach checks that every note of the chord is sounding.</p>' },
          { t: 'text', html: `<h3>If it sounds muddy</h3>
            <p>Usually a finger is leaning on the next string. Pick the strings one at a time, from low to high, and listen for a dead one. The <a href="#/lab">Clean Sound Lab</a> has a <b>String by string</b> check that does this with you.</p>` },
          { t: 'illo', pair: 'fretHand', good: 'Arched finger: open strings ring', bad: 'Flat finger: the next string dies', html: '' },
        ],
      },
      {
        id: 'c2', title: 'E major & A minor', xp: 50, minutes: 6,
        steps: [
          { t: 'chord', chords: ['E'], html: '<p><b>E major</b> is Em plus your index finger (1) on the <b>G string, 1st fret</b>. That one note turns sad into bright.</p>' },
          { t: 'chordcheck', chord: 'E', html: '<p>Strum <b>E</b>.</p>' },
          { t: 'chord', chords: ['Am', 'E'], html: '<p><b>A minor</b> is the <i>same finger shape</i> as E, moved over one string. Don\'t play the low E string (marked ✕).</p>' },
          { t: 'chordcheck', chord: 'Am', html: '<p>Strum <b>Am</b>, starting from the A string.</p>' },
        ],
      },
      {
        id: 'c3', title: 'A, D & D minor', xp: 50, minutes: 6,
        steps: [
          { t: 'chord', chords: ['A'], html: '<p><b>A major</b> puts three fingers side by side on the 2nd fret of the D, G and B strings. It\'s crowded, so angle your fingers and let the high e ring.</p>' },
          { t: 'chordcheck', chord: 'A', html: '<p>Strum <b>A</b> from the A string.</p>' },
          { t: 'chord', chords: ['D', 'Dm'], html: '<p><b>D</b> and <b>Dm</b> use only the top four strings. Start your strum on the open D string.</p>' },
          { t: 'chordcheck', chord: 'D', html: '<p>Strum <b>D</b>.</p>' },
          { t: 'chordcheck', chord: 'Dm', html: '<p>Strum <b>Dm</b>.</p>' },
        ],
      },
      {
        id: 'c4', title: 'C & G', xp: 60, minutes: 7,
        steps: [
          { t: 'chord', chords: ['C'], html: '<p><b>C major</b> has a stretch: ring finger on the <b>A string, 3rd fret</b>. Arch your index finger (B string, 1st fret) high so the open high e can ring.</p>' },
          { t: 'chordcheck', chord: 'C', html: '<p>Strum <b>C</b> from the A string.</p>' },
          { t: 'chord', chords: ['G'], html: '<p><b>G major</b> uses all six strings. Middle finger on the low E string, 3rd fret; index on the A string, 2nd fret; ring on the high e, 3rd fret.</p>' },
          { t: 'chordcheck', chord: 'G', html: '<p>Strum <b>G</b>.</p>' },
        ],
      },
      {
        id: 'c5', title: 'Smooth chord changes', xp: 50, minutes: 5,
        steps: [
          { t: 'text', html: `<h3>Changing chords is a skill of its own</h3>
            <ol><li><b>Find shared fingers.</b> Going from Am to C, your index and middle fingers don't move.</li>
            <li><b>Move the shape as one unit.</b> Land all fingers together instead of one at a time.</li>
            <li><b>Stay close.</b> Lift your fingers just off the strings, not up into the air.</li>
            <li><b>Practise only the change,</b> slowly, back and forth.</li>
            <li><b>One-minute changes:</b> count how many clean switches you make in 60 seconds, and try to beat it tomorrow.</li></ol>` },
          { t: 'chord', chords: ['Am', 'C'], html: '<p>Compare Am and C. Two fingers stay in place and only the ring finger moves.</p>' },
          { t: 'quiz', q: 'Going from Am to C, which fingers can stay where they are?', options: ['Index and middle', 'Ring and pinky', 'None of them'], answer: 0, explain: 'Index (B string, 1st fret) and middle (D string, 2nd fret) are the same in both chords.' },
          { t: 'link', html: '<p>Put it into practice with the <b>Chord Switch</b> game. The camera can also show how far your fingers lift.</p>', href: '#/game/switch', label: 'Play Chord Switch' },
        ],
      },
    ],
  },
  {
    id: 'rhythm', title: 'Rhythm & Strumming', kind: 'technique', icon: '🥁',
    blurb: 'Steady strumming, the pendulum motion and your first patterns.',
    lessons: [
      {
        id: 'r1', title: 'Steady down-strums', xp: 40, minutes: 5,
        steps: [
          { t: 'text', html: `<h3>Strum from the wrist</h3>
            <ul><li>Hold the pick loosely between thumb and index, with only a few millimetres showing.</li>
            <li>Move from the wrist, like flicking water off your fingers. The arm just follows.</li>
            <li>Aim for even volume, and keep counting "1 2 3 4" out loud.</li></ul>` },
          { t: 'illo', items: [['pickGrip', true, 'Holding the pick'], ['strum', true, 'Wrist motion, forearm as a pivot'], ['strum', false, 'Whole-arm swinging']], html: '' },
          { t: 'metronome', bpm: 70, html: '<p>Hold an Em chord and strum <b>down</b> once on every click. Start slow, because steady beats fast.</p>' },
          { t: 'link', html: '<p>Ready to be scored? Play <b>Strum Sync</b> at 70 BPM and aim for 80%+.</p>', href: '#/game/rhythm', label: 'Play Strum Sync' },
        ],
      },
      {
        id: 'r2', title: 'The down-up pendulum', xp: 50, minutes: 6,
        steps: [
          { t: 'text', html: `<h3>Your hand never stops</h3>
            <p>Your strumming hand moves <b>down on every beat</b> and <b>up on every "&"</b>, all the time, like a pendulum, even when you don't hit the strings. Patterns come from choosing which swings make contact.</p>
            <p>The most common pattern in pop and folk:</p>
            <p class="big-notes">D · D U · U D U</p>
            <p>Count it: <b>1</b>, <b>2 &</b>, <b>& 4 &</b>. On beat 3 your hand swings down without touching the strings.</p>` },
          { t: 'quiz', q: 'In a pendulum strum, on the "&" your hand is moving…', options: ['Up', 'Down', 'It stops and waits'], answer: 0, explain: 'Down on numbers, up on "&"s, always moving.' },
          { t: 'hand', html: '<p><b>Optional:</b> turn on the camera and strum steady eighth notes. The coach measures your strumming hand\'s strokes per minute and how even they are.</p>' },
          { t: 'metronome', bpm: 60, html: '<p>Try <b>D · D U · U D U</b> along with the metronome at 60 BPM.</p>' },
        ],
      },
    ],
  },
  {
    id: 'lead', title: 'Single Notes & Scales', kind: 'technique', icon: '🎼',
    blurb: 'Finger independence, alternate picking and the minor pentatonic scale.',
    lessons: [
      {
        id: 's1', title: 'Finger independence: the spider', xp: 40, minutes: 6,
        steps: [
          { t: 'text', html: `<h3>One finger per fret</h3>
            <p>Put your index finger on fret 5, middle on 6, ring on 7, pinky on 8. Play the four notes in order on one string, then move to the next string.</p>
            <ul><li>Pick <b>down–up–down–up</b> (alternate picking).</li>
            <li>Keep each finger hovering over its fret, and keep the pinky close.</li>
            <li>Slow and clean beats fast and sloppy.</li></ul>` },
          { t: 'fret', frets: 9, markers: [5, 6, 7, 8].flatMap((f, i) => [{ s: E, f, label: String(i + 1), cls: 'scale' }, { s: A, f, label: String(i + 1), cls: 'scale' }]),
            html: '<p>The numbers show which finger to use.</p>' },
          { t: 'play', mode: 'seq', targets: [{ s: E, f: 5 }, { s: E, f: 6 }, { s: E, f: 7 }, { s: E, f: 8 }, { s: A, f: 5 }, { s: A, f: 6 }, { s: A, f: 7 }, { s: A, f: 8 }],
            html: '<p>Play the spider on the low E and A strings, frets 5 to 8.</p>' },
        ],
      },
      {
        id: 's2', title: 'The minor pentatonic scale', xp: 60, minutes: 8,
        steps: [
          { t: 'text', html: `<h3>The scale behind countless solos</h3>
            <p>The <b>minor pentatonic</b> has just five notes, which makes it easy to play and hard to sound wrong. In A it's <b>A C D E G</b>.</p>
            <p>"Box 1" sits at the 5th fret. Two notes per string, and your index finger stays on fret 5.</p>` },
          { t: 'fret', frets: 9, markers: [[E, 5], [E, 8], [A, 5], [A, 7], [D, 5], [D, 7], [G, 5], [G, 7], [B, 5], [B, 8], [e, 5], [e, 8]].map(([s, f]) => {
            const n = [40, 45, 50, 55, 59, 64][s] + f;
            return { s, f, label: ['C', '', 'D', '', 'E', '', '', 'G', '', 'A', '', ''][n % 12] || '', cls: n % 12 === 9 ? 'root' : 'scale' };
          }), html: '<p>A minor pentatonic, box 1. The highlighted notes are A, the root.</p>' },
          { t: 'listen', html: '', items: [{ label: '▶ Hear it', notes: [45, 48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72], mode: 'seq' }] },
          { t: 'play', mode: 'seq', targets: [[E, 5], [E, 8], [A, 5], [A, 7], [D, 5], [D, 7], [G, 5], [G, 7], [B, 5], [B, 8], [e, 5], [e, 8]].map(([s, f]) => ({ s, f })),
            html: '<p>Play the box from the lowest note to the highest.</p>' },
          { t: 'text', html: `<h3>Now improvise</h3>
            <p>Play the notes of this box in any order over an Am chord or backing track. Start and end your phrases on A. That's how many guitarists start improvising.</p>` },
        ],
      },
    ],
  },
];

export const ALL_LESSONS = UNITS.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u.id })));
export const lessonById = (id) => ALL_LESSONS.find((l) => l.id === id);
