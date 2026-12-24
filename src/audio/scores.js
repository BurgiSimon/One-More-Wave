// THE TUNES. Five pieces, one per mood, written out like a lead sheet: real
// voicings (note names, low to high), a form, a melody that belongs to its
// changes. music.js plays them; nothing here is random.
//
// Notation
//   chord   b: bass note · p: pad voicing · g: guitar shape, string 0 = lowest
//           l: the notes the rider may play over it (never a semitone apart)
//   gtr     'step:strings:velocity'     steps are 16ths, 0-15
//   bass    'step:token:length:velocity' R root, F fifth, O octave, A approach
//   comp    'step:length:velocity'       electric piano, upper pad notes
//   lead    'bar.step:note:length'       ~ slides into the note
//   drums   16 characters, X loud, x, o, - ghost, . rest
const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export const midi = (s) => { const m = /^([A-G][#b]?)(-?\d)$/.exec(s); return PC[m[1]] + 12 * (+m[2] + 1); };
const notes = (s) => s.trim().split(/\s+/).map(midi);
const chord = (b, p, g, l) => ({ b: midi(b), p: notes(p), g: notes(g), l: l.split(' ').map((n) => PC[n]) });

const RAW = {
  // ------------------------------------------------------------------ golden
  // D major, 84. Open, sun-warmed; the borrowed Gm in the turnaround is the
  // second the sun touches the water.
  golden: {
    bpm: 84, swing: 0.58, scale: 'D E F# G A B C#', arp: 'gtr', rider: 'harm', lead: 'slide', pad: 'warm', kit: 'brushes', trem: 0.34, spring: 0.42,
    chords: {
      Dmaj9: ['D2', 'D3 A3 C#4 E4 F#4', 'D3 F#3 A3 C#4 E4 A4', 'C# E F# A B'], Dmaj9h: ['D2', 'F#3 A3 C#4 E4 A4', 'D3 F#3 A3 C#4 E4 A4', 'C# E F# A B'],
      'F#m11': ['F#2', 'F#3 A3 C#4 E4', 'F#3 A3 C#4 E4 F#4 B4', 'F# A B C# E'], Gmaj9: ['G2', 'G3 B3 D4 F#4', 'G3 B3 D4 F#4 A4 B4', 'F# A B D E'], 'Gm6/9': ['G2', 'G3 Bb3 D4 E4 G4', 'G3 Bb3 D4 E4 G4 D5', 'G A C D E'],
      Bm9: ['B1', 'D3 F#3 A3 C#4 F#4', 'B2 F#3 A3 D4 F#4 C#5', 'B C# E F# A'], Bm9h: ['B1', 'F#3 A3 D4 F#4 C#5', 'B2 F#3 A3 D4 F#4 C#5', 'B C# E F# A'], Gmaj9h: ['G2', 'G3 B3 D4 F#4 B4', 'G3 B3 D4 F#4 A4 B4', 'F# A B D E'], Em9: ['E2', 'E3 G3 B3 D4 F#4', 'E3 G3 B3 D4 F#4 B4', 'E F# A B D'], Em9h: ['E2', 'G3 B3 D4 F#4 B4', 'E3 G3 B3 D4 F#4 B4', 'E F# A B D'], A13sus: ['A1', 'G3 B3 D4 E4 A4', 'A2 G3 B3 D4 E4 A4', 'A B D E'], A13suslo: ['A1', 'E3 G3 B3 D4 E4', 'A2 G3 B3 D4 E4 F#4', 'A B D E'],
    },
    intro: 'A13suslo | A13suslo',
    sections: {
      A: { bars: 'Dmaj9 | F#m11 | Gmaj9 | A13sus | Dmaj9h | Bm9 | Em9 | A13suslo', energy: 0.85, lead: '0.4:F#4:2 0.6:A4:2 0.8:~C#5:8 1.2:B4:2 1.4:A4:8 2.4:F#4:2 2.6:A4:2 2.8:~D5:8 3.2:B4:4 3.8:A4:6 4.4:F#4:2 4.6:A4:2 4.8:~E5:8 5.2:D5:4 5.6:C#5:2 5.8:A4:6 6.4:G4:2 6.6:B4:2 6.8:A4:4 6.12:G4:2 6.14:F#4:2 7.0:E4:12', fill: { 3: '8:B3+G4:6 11:A3+F#4:5 14:G3+E4:5', 7: '6:E4:4 8:F#4:5 11:A4:5 14:B4:6' } },
      A2: { bars: 'Dmaj9 | F#m11 | Gmaj9 | Gm6/9 | F#m11 | Bm9 | Em9 | A13suslo', energy: 0.92, lead: '0.4:A4:2 0.6:B4:2 0.8:~F#5:8 1.0:E5:4 1.4:C#5:8 2.4:B4:2 2.6:D5:2 2.8:A4:8 3.0:~Bb4:6 3.6:A4:2 3.8:G4:6 4.4:A4:2 4.6:C#5:2 4.8:E5:6 5.0:D5:4 5.4:C#5:4 5.8:F#4:8 6.0:G4:4 6.4:B4:4 6.8:F#4:8 7.4:E4:10', fill: { 3: '8:Bb3+D4:5 11:D4+E4:5 14:G3+Bb3:4', 7: '4:G4+B4:5 7:F#4+A4:4 10:E4+G4:5 14:D4+F#4:4' } },
      B: { bars: 'Gmaj9 | F#m11 | Em9 | Dmaj9 | Gmaj9 | Gm6/9 | Dmaj9h | Em9,A13sus', energy: 1, lead: '0.0:D5:6 0.6:B4:2 0.8:A4:8 1.0:C#5:6 1.6:A4:2 1.8:E4:8 2.0:B4:6 2.6:G4:2 2.8:F#4:8 3.4:E4:2 3.6:F#4:2 3.8:~A4:8 4.0:D5:6 4.6:~F#5:2 4.8:E5:8 5.0:D5:6 5.6:Bb4:2 5.8:A4:8 6.0:A4:4 6.4:F#4:12 7.0:B4:4 7.4:F#4:4 7.8:E4:8', fill: { 3: '8:A3+F#4:5 11:C#4+A4:5 14:D4+B4:5', 6: '10:C#4+E4:4 12:D4+F#4:4 14:E4+A4:5' } },
      C: { bars: 'Bm9h | Bm9h | Gmaj9h | Gmaj9h | Em9h | Em9h | A13sus | A13sus', energy: 0.5, lead: '1.8:~F#4:6 1.14:E4:2 2.0:D4:12 5.4:B4:2 5.6:A4:2 5.8:~G4:8 6.4:E4:10', fill: { 3: '8:B4:4 11:D5:4', 7: '4:E4+A4:4 8:D4+G4:4 12:B3+E4:4' } },
    },
    form: 'A A2 B A C B A2 B A C',
    gtr: { sparse: ['0:0+3:6 6:5:4', '4:2:4 8:4:5'], mid: ['0:0:7 3:2:4 6:3:5 8:5:6 11:4:4', '0:0:7 3:3:4 6:4:5 10:2:5 14:3:4'], rich: ['0:0:8 2:2:4 4:3:5 6:4:6 8:5:6 11:3:4 13:4:4 14:2:4', '0:0+2:7 3:3:4 6:5:6 7:4:3 10:3:5 12:4:5 15:2:3'] },
    bass: { soft: ['0:R:14:8', '0:R:11:8 12:F:4:5'], full: ['0:R:6:9 7:R:2:4 10:F:3:7 14:A:2:6', '0:R:5:9 6:O:2:5 8:F:5:7 14:A:2:7'] },
    comp: ['2:4:4 10:3:4', '6:6:4'],
    drums: { a: { kick: 'X......o..x.....', tap: '....x..-....x...', swirl: 'o.......o.......', shaker: 'o.-.x.-.o.-.x.-.' }, b: { kick: 'X......o..x..o..', tap: '....x..-.-..x..-', swirl: 'o.......o.......', shaker: 'o.-.x.-.o.-.x.-o', ride: 'o...o...o...o...' }, fill: { kick: 'X......o..x.....', tap: '....x..-..o-xo.x', swirl: 'o...............' } },
  },

  // -------------------------------------------------------------------- dusk
  // C minor into E flat, 78. Slow soul with a dusty tine piano out front.
  dusk: {
    bpm: 78, swing: 0.61, scale: 'C D Eb F G Ab Bb', arp: 'gtr', rider: 'vibes', lead: 'ep', pad: 'tape', kit: 'soul', trem: 0.5, spring: 0.5,
    chords: {
      Cm7: ['C2', 'Eb3 G3 Bb3 C4 G4', 'C3 G3 Bb3 Eb4 G4 C5', 'C Eb F G Bb'], Fm7: ['F2', 'F3 Ab3 C4 Eb4 Ab4', 'F3 C4 Eb4 Ab4 C5 Eb5', 'F Ab Bb C Eb'], Ebmaj9h: ['Eb2', 'G3 Bb3 D4 F4 G4', 'Eb3 G3 Bb3 D4 F4 Bb4', 'D F G Bb C'],
      Cm9: ['C2', 'Eb3 G3 Bb3 D4 G4', 'C3 Eb3 G3 Bb3 D4 G4', 'C D F G Bb'], 'Cm/Bb': ['Bb1', 'Eb3 G3 C4 D4 G4', 'Bb2 Eb3 G3 C4 D4 G4', 'C D F G Bb'], Fm9: ['F2', 'Eb3 Ab3 C4 G4', 'F3 Ab3 C4 Eb4 G4 C5', 'F G Bb C Eb'], Abmaj9: ['G#1', 'Eb3 Ab3 C4 G4 Bb4', 'Ab3 C4 Eb4 G4 Bb4 Eb5', 'G Bb C Eb F'],
      Gm7: ['G2', 'D3 G3 Bb3 F4', 'G3 Bb3 D4 F4 Bb4 D5', 'G Bb C D F'], Gm7h: ['G2', 'D3 Bb3 D4 F4 Bb4', 'G3 Bb3 D4 F4 Bb4 D5', 'G Bb C D F'], Dbmaj11: ['Db2', 'F3 Ab3 C4 Eb4 G4', 'Db3 F3 Ab3 C4 Eb4 G4', 'F G Bb C Eb'], Ebmaj9: ['Eb2', 'Eb3 G3 Bb3 D4 F4', 'Eb3 G3 Bb3 D4 F4 Bb4', 'D F G Bb C'], Bb13sus: ['Bb1', 'Ab3 C4 Eb4 G4', 'Bb2 Ab3 C4 Eb4 G4 C5', 'Bb C Eb F'],
    },
    intro: 'Bb13sus | Bb13sus',
    sections: {
      A: { bars: 'Cm9 | Fm9 | Abmaj9 | Gm7h | Cm9 | Fm9 | Dbmaj11 | Bb13sus', energy: 0.85, lead: '0.4:G4:2 0.6:Bb4:2 0.8:D5:6 1.0:C5:4 1.4:Bb4:4 1.8:G4:8 2.4:G4:2 2.6:Bb4:2 2.8:Eb5:6 3.0:D5:4 3.4:Bb4:4 3.8:F4:8 4.4:G4:2 4.6:Bb4:2 4.8:G5:6 4.14:F5:2 5.0:Eb5:4 5.4:C5:4 5.8:Bb4:4 5.12:G4:4 6.0:F4:6 6.6:Ab4:2 6.8:C5:8 7.0:Bb4:6 7.6:G4:2 7.8:F4:6', fill: { 3: '8:D4+Bb4:5 11:C4+G4:4 14:Bb3+F4:4', 7: '6:G4:4 8:F4:4 11:Eb4:4 14:C4:5' } },
      A2: { bars: 'Cm7 | Cm/Bb | Abmaj9 | Gm7h | Fm9 | Gm7 | Abmaj9 | Bb13sus', energy: 0.92, lead: '0.0:Eb5:6 0.6:D5:2 0.8:G4:8 1.0:C5:6 1.6:Bb4:2 1.8:G4:6 2.4:Eb4:2 2.6:G4:2 2.8:C5:8 3.0:Bb4:6 3.6:D5:2 3.8:F4:8 4.4:C5:2 4.6:Eb5:2 4.8:G5:6 5.0:F5:4 5.4:D5:4 5.8:Bb4:8 6.0:C5:4 6.4:Bb4:4 6.8:G4:8 7.4:Eb4:4 7.8:F4:8', fill: { 7: '8:Ab4+C5:5 11:G4+Bb4:4 14:F4+Ab4:4' } },
      B: { bars: 'Abmaj9 | Gm7h | Fm7 | Ebmaj9h | Dbmaj11 | Cm7 | Fm7 | Bb13sus', energy: 1, lead: '0.0:C5:6 0.6:Eb5:2 0.8:G4:8 1.0:Bb4:6 1.6:D5:2 1.8:F4:8 2.0:Ab4:6 2.6:C5:2 2.8:Eb4:8 3.0:G4:6 3.6:Bb4:2 3.8:D5:8 4.0:F5:6 4.6:Eb5:2 4.8:C5:8 5.0:Eb5:6 5.6:D5:2 5.8:Bb4:8 6.0:Ab4:4 6.4:Bb4:4 6.8:C5:8 7.0:Bb4:4 7.4:C5:4 7.8:F4:8', fill: { 3: '8:Bb3+G4:5 11:D4+Bb4:4 14:Bb3+F4:4', 7: '4:C4+Eb4:4 8:Eb4+G4:5 12:G4+C5:4' } },
      C: { bars: 'Ebmaj9 | Ebmaj9 | Cm9 | Cm9 | Abmaj9 | Abmaj9 | Bb13sus | Bb13sus', energy: 0.5, lead: '1.4:Bb4:2 1.6:D5:2 1.8:F5:8 2.0:Eb5:12 5.4:C5:2 5.6:Bb4:2 5.8:G4:8 6.0:F4:12', fill: { 3: '10:D4+G4:4 14:Bb3+Eb4:4', 7: '8:C5:4 11:Eb5:4' } },
    },
    form: 'A B A2 C B A A2 B C',
    gtr: { sparse: ['2:3:4 10:4:4', '0:1+3:5'], mid: ['0:0:6 6:3+4:5 10:2:4 14:4:4', '2:2:4 4:3:4 7:4:5 12:3:4'], rich: ['0:0:7 3:2:4 4:3+4:6 7:2:3 10:5:5 12:3+4:5 15:2:3', '0:0:7 3:3:4 6:4:5 7:5:5 10:3:4 12:2+4:5'] },
    bass: { soft: ['0:R:14:8', '0:R:9:8 10:F:5:5'], full: ['0:R:3:9 3:R:1:4 6:O:2:5 10:F:3:7 13:A:1:4 14:A:2:7', '0:R:6:9 7:F:2:5 8:R:4:7 13:F:1:4 14:A:2:7'] },
    comp: ['0:6:6 7:1:3 10:5:5', '0:3:6 6:6:5 14:2:4'],
    drums: { a: { kick: 'X.....o..x......', stick: '....x.......x...', swirl: 'o.......o.......', shaker: 'o.-.o.-.o.-.o.-.' }, b: { kick: 'X.....o..x....o.', tap: '....X..-.-..X...', swirl: 'o.......o.......', ride: 'x.-.o.-.x.-.o.--' }, fill: { kick: 'X.....o..x......', tap: '....X..-..-oX.oo', ride: 'x...o...........' } },
  },

  // ------------------------------------------------------------------- night
  // A minor with one eye on F lydian, 76. Mostly moonlight and space.
  night: {
    bpm: 76, swing: 0.55, scale: 'A B C D E F G', arp: 'gtr', rider: 'glass', lead: 'slide', pad: 'air', kit: 'heart', trem: 0.42, spring: 0.5,
    chords: {
      Am7: ['A1', 'E3 G3 C4 E4 A4', 'A3 C4 E4 G4 A4 E5', 'A C D E G'],
      Am9: ['A1', 'E3 G3 C4 E4 B4', 'A3 C4 E4 G4 B4 E5', 'A B D E G'], Fmaj11: ['F1', 'E3 A3 C4 E4 B4', 'F3 A3 C4 E4 B4 E5', 'A B D E G'], Dm9: ['D2', 'F3 A3 C4 E4 A4', 'D3 F3 A3 C4 E4 A4', 'D E G A C'], Em7: ['E2', 'G3 B3 D4 G4', 'E3 G3 B3 D4 G4 B4', 'E G A B D'], 'G6/9': ['G1', 'G3 B3 D4 E4 A4', 'G3 B3 D4 E4 A4 D5', 'G A B D E'],
      Cmaj9: ['C2', 'E3 G3 B3 D4 G4', 'C3 G3 B3 D4 E4 G4', 'B D E G A'], Bbmaj11: ['Bb1', 'F3 A3 D4 E4 A4', 'Bb2 F3 A3 D4 E4 A4', 'D E G A C'], E7sus: ['E2', 'E3 A3 B3 D4 A4', 'E3 A3 B3 D4 E4 A4', 'E A B D'],
    },
    intro: 'E7sus | E7sus',
    sections: {
      A: { bars: 'Am9 | Am9 | Fmaj11 | Fmaj11 | Dm9 | Em7 | Fmaj11 | G6/9', energy: 0.8, lead: '0.8:~E5:8 1.0:D5:4 1.4:B4:10 2.8:A4:4 2.12:~E5:4 3.0:B4:14 4.8:A4:4 4.12:C5:4 5.0:D5:8 5.8:B4:8 6.0:E5:6 6.6:A4:8 7.0:B4:12', fill: { 3: '8:E5:4 12:C5:4', 7: '6:D4+A4:4 12:B3+E4:4' } },
      A2: { bars: 'Am9 | G6/9 | Fmaj11 | Em7 | Dm9 | Em7 | Fmaj11 | E7sus', energy: 0.88, lead: '0.4:D5:4 0.8:~G5:8 1.0:E5:4 1.4:D5:10 2.4:A4:4 2.8:~E5:8 3.0:D5:4 3.4:B4:10 4.4:A4:4 4.8:C5:8 5.0:B4:4 5.4:D5:8 6.0:~E5:8 6.8:D5:8 7.0:B4:6 7.6:A4:8', fill: { 7: '8:B3+E4:4 12:D4+A4:4' } },
      B: { bars: 'Dm9 | G6/9 | Cmaj9 | Am7 | Dm9 | Bbmaj11 | Am7 | Am9', energy: 1, lead: '0.4:A4:4 0.8:~E5:8 1.0:D5:12 2.4:G4:4 2.8:~D5:8 3.0:C5:12 4.4:F4:4 4.8:~C5:8 5.0:D5:8 5.8:E5:8 6.0:C5:8 6.8:B4:8 7.0:A4:14', fill: { 3: '8:G4:4 11:B4:4 14:E5:4' } },
      C: { bars: 'Fmaj11 | Fmaj11 | Am9 | Am9 | Fmaj11 | Fmaj11 | Cmaj9 | E7sus', energy: 0.45, lead: '3.8:~E5:6 3.14:D5:2 4.0:B4:12', fill: { 1: '8:E5:4', 5: '8:B4:4 12:E5:4' } },
    },
    form: 'A A2 C B A C A2 B',
    gtr: { sparse: ['0:0:5 8:4:4', '6:3:4'], mid: ['0:0:6 4:2:4 8:3:4 12:4:5', '0:1:5 6:3:4 10:5:5'], rich: ['0:0:6 2:1:3 4:2:4 6:3:4 8:4:5 10:5:5 12:3:4', '0:0:6 4:2:4 6:4:5 8:5:5 12:3:4 14:2:3'] },
    bass: { soft: ['0:R:15:8'], full: ['0:R:10:9 12:F:4:6', '0:R:7:9 8:O:3:4 12:F:4:6'] },
    comp: ['0:12:4', '4:8:4'],
    drums: { a: { heart: 'X.......o.......', shaker: '-...o...-...o...' }, b: { heart: 'X.......x.....o.', shaker: '-.-.o.-.-.-.o.-.', stick: '............o...', swirl: '-.......-.......' }, fill: { heart: 'X.......x...o...', shaker: '-.-.o.-.........' } },
  },

  // -------------------------------------------------------------------- dawn
  // G major, 80. Nylon string, a whistle from down the beach.
  dawn: {
    bpm: 80, swing: 0.56, scale: 'G A B C D E F#', arp: 'nylon', rider: 'harp', lead: 'whistle', pad: 'warm', kit: 'light', trem: 0, spring: 0.12,
    chords: {
      Em7: ['E2', 'D3 G3 B3 E4 B4', 'E3 B3 D4 E4 G4 B4', 'E G A B D'],
      'G6/9': ['G2', 'D3 G3 B3 E4 A4', 'G3 B3 D4 E4 A4 D5', 'G A B D E'], 'G/B': ['B1', 'D3 G3 B3 D4 A4', 'B2 G3 B3 D4 G4 A4', 'G A B D E'], Cmaj9: ['C2', 'E3 G3 B3 D4 G4', 'C3 G3 B3 D4 E4 G4', 'B D E G A'], Em9: ['E2', 'D3 G3 B3 F#4 B4', 'E3 B3 D4 F#4 G4 B4', 'E F# A B D'],
      Bm7: ['B1', 'D3 F#3 A3 D4 A4', 'B2 F#3 A3 D4 F#4 A4', 'B D E F# A'], Am9: ['A1', 'E3 G3 C4 E4 B4', 'A2 E3 G3 C4 E4 B4', 'A B D E G'], 'D/F#': ['F#2', 'D3 A3 D4 E4 A4', 'F#3 A3 D4 E4 A4 D5', 'D E F# A B'], Fmaj9: ['F2', 'E3 A3 C4 G4', 'F3 A3 C4 E4 G4 C5', 'E G A C D'], D9sus: ['D2', 'E3 A3 C4 D4 G4', 'D3 A3 C4 E4 G4 A4', 'D E G A C'],
    },
    intro: 'D9sus | D9sus',
    sections: {
      A: { bars: 'G6/9 | Cmaj9 | G6/9 | Cmaj9 | Em9 | Bm7 | Cmaj9 | D9sus', energy: 0.85, lead: '0.4:D5:2 0.6:E5:2 0.8:G5:6 0.14:E5:2 1.0:D5:12 2.4:D5:2 2.6:E5:2 2.8:A5:4 2.12:G5:4 3.0:E5:12 4.4:F#5:2 4.6:G5:2 4.8:B5:6 4.14:A5:2 5.0:F#5:6 5.6:E5:2 5.8:D5:8 6.0:E5:6 6.6:D5:2 6.8:B4:8 7.0:C5:6 7.6:B4:2 7.8:A4:8', fill: { 3: '8:D4+B4:5 10:E4+C5:4 12:D4+B4:4 14:B3+G4:4', 7: '8:C4+A4:5 11:A3+G4:4 14:G3+E4:4' } },
      A2: { bars: 'G6/9 | D/F# | Em7 | Cmaj9 | G/B | Cmaj9 | Am9 | D9sus', energy: 0.92, lead: '0.0:B4:4 0.4:D5:4 0.8:G5:8 1.0:F#5:6 1.6:E5:2 1.8:A4:8 2.4:B4:2 2.6:D5:2 2.8:G5:8 3.0:E5:6 3.6:D5:2 3.8:B4:8 4.4:D5:2 4.6:G5:2 4.8:A5:6 5.0:G5:6 5.6:E5:2 5.8:D5:8 6.0:C5:4 6.4:E5:4 6.8:B4:8 7.0:A4:12', fill: { 3: '10:B3+G4:4 12:C4+A4:4 14:D4+B4:4', 7: '6:G4:4 8:A4:4 10:C5:4 12:D5:5' } },
      B: { bars: 'Em7 | D/F# | G6/9 | Cmaj9 | Am9 | Fmaj9 | Cmaj9 | D9sus', energy: 1, lead: '0.0:B4:6 0.6:D5:2 0.8:G5:8 1.0:F#5:6 1.6:E5:2 1.8:D5:8 2.0:B4:6 2.6:D5:2 2.8:E5:8 3.0:D5:4 3.4:E5:4 3.8:G5:8 4.0:E5:6 4.6:G5:2 4.8:B5:8 5.0:A5:6 5.6:G5:2 5.8:E5:8 6.0:G5:6 6.6:E5:2 6.8:D5:8 7.0:E5:4 7.4:D5:4 7.8:A4:8', fill: { 3: '8:E4+G4:4 12:D4+B4:4', 7: '8:G4+C5:5 12:E4+A4:4' } },
      C: { bars: 'Cmaj9 | Cmaj9 | Am9 | Am9 | Em9 | Em9 | D9sus | D9sus', energy: 0.5, lead: '1.4:E5:2 1.6:G5:2 1.8:D5:8 5.4:F#5:2 5.6:G5:2 5.8:B4:8 6.0:A4:10', fill: { 3: '8:E4+C5:4 12:D4+B4:4', 7: '8:C5:4 12:D5:4' } },
    },
    form: 'A A2 B C A B A2 B',
    gtr: { sparse: ['0:0:6 6:3:4 8:4:5', '0:0+2+4:5'], mid: ['0:0:7 4:2:4 6:3:5 8:4:6 12:3:4', '0:0:7 3:2:4 6:4:5 8:3:4 11:5:5 14:3:4'], rich: ['0:0:8 2:2:4 4:3:5 6:4:6 8:1:5 10:3:4 12:5:6 14:4:4', '0:0+3:7 3:2:4 4:4:5 6:5:6 8:1:5 11:3:4 12:4:5 14:2:4'] },
    bass: { soft: ['0:R:14:8'], full: ['0:R:7:9 8:F:6:6 14:A:2:5', '0:R:7:9 8:O:3:4 12:F:4:6'] },
    comp: ['8:6:3', '0:10:4'],
    drums: { a: { kick: 'x.......o.......', shaker: 'x.-.o.-.x.-.o.-.' }, b: { kick: 'X.......x.o.....', tap: '....o.......o..-', shaker: 'x.-.o.-ox.-.o.-.', swirl: '-.......-.......' }, fill: { kick: 'X.......x.......', tap: '....o.....-oo.-o', shaker: 'x.-.o.-.x.......' } },
  },

  // -------------------------------------------------------------------- noon
  // A major, 92. Trade wind, hand drums, a bossa clave ticking in the shade.
  noon: {
    bpm: 92, swing: 0.53, scale: 'A B C# D E F# G#', arp: 'nylon', rider: 'kalimba', lead: 'gtr', pad: 'tape', kit: 'hands', trem: 0, spring: 0.18,
    chords: {
      Bm7: ['B1', 'F#3 A3 D4 F#4 B4', 'B2 F#3 A3 D4 F#4 B4', 'B D E F# A'],
      Amaj9: ['A1', 'E3 G#3 C#4 E4 B4', 'A2 E3 G#3 C#4 E4 B4', 'G# B C# E F#'], Bm9: ['B1', 'F#3 A3 D4 F#4 C#5', 'B2 F#3 A3 D4 F#4 C#5', 'B C# E F# A'], E13sus: ['E2', 'F#3 A3 D4 E4 C#5', 'E3 A3 D4 F#4 B4 C#5', 'E F# A B C#'], 'E6/9': ['E2', 'E3 G#3 B3 F#4 B4', 'E3 G#3 B3 C#4 F#4 B4', 'E F# G# B C#'],
      'C#m7': ['C#2', 'E3 G#3 B3 E4 B4', 'C#3 G#3 B3 E4 G#4 B4', 'C# E F# G# B'], 'F#m9': ['F#2', 'F#3 A3 C#4 G#4', 'F#3 A3 C#4 E4 G#4 C#5', 'F# G# B C# E'], Dmaj9: ['D2', 'F#3 A3 C#4 E4 A4', 'D3 F#3 A3 C#4 E4 A4', 'C# E F# A B'],
    },
    intro: 'E13sus | E13sus',
    sections: {
      A: { bars: 'Amaj9 | Amaj9 | Bm9 | E13sus | C#m7 | F#m9 | Bm7 | E13sus', energy: 0.88, lead: '0.2:C#5:2 0.4:E5:2 0.6:F#5:2 0.8:E5:6 1.0:C#5:3 1.3:B4:6 2.2:D5:2 2.4:F#5:2 2.6:A5:2 2.8:F#5:6 3.0:E5:3 3.3:C#5:3 3.6:B4:6 4.2:E5:2 4.4:G#5:4 4.8:E5:6 5.0:C#5:3 5.3:E5:3 5.6:A4:6 6.2:D5:2 6.4:C#5:2 6.6:B4:2 6.8:D5:6 7.0:C#5:3 7.3:B4:3 7.6:F#4:8', fill: { 3: '8:D4+B4:5 11:C#4+A4:5 14:B3+F#4:4', 7: '6:F#4+A4:4 8:A4+C#5:5 11:F#4+B4:4 14:E4+A4:4' } },
      A2: { bars: 'Amaj9 | C#m7 | Dmaj9 | E6/9 | C#m7 | F#m9 | Bm9 | E13sus', energy: 0.94, lead: '0.2:E5:2 0.4:C#5:2 0.6:B4:2 0.8:C#5:6 1.2:G#5:2 1.4:E5:2 1.6:B4:6 2.2:F#5:2 2.4:E5:2 2.6:C#5:2 2.8:A4:6 3.0:B4:3 3.3:C#5:3 3.6:E5:8 4.2:G#5:3 4.5:F#5:3 4.8:E5:6 5.0:C#5:6 5.6:A4:6 6.2:B4:2 6.4:D5:2 6.6:F#5:6 7.0:E5:3 7.3:C#5:3 7.6:B4:8', fill: { 7: '8:F#4+A4:5 11:A4+D5:5 14:B4+E5:4' } },
      B: { bars: 'Dmaj9 | C#m7 | Bm7 | Amaj9 | Dmaj9 | E6/9 | C#m7,F#m9 | Bm7,E13sus', energy: 1, lead: '0.0:F#5:6 0.6:E5:2 0.8:C#5:8 1.0:E5:6 1.6:G#4:2 1.8:B4:8 2.0:D5:6 2.6:C#5:2 2.8:A4:8 3.0:B4:6 3.6:C#5:2 3.8:E5:8 4.0:F#5:6 4.6:A5:2 4.8:E5:8 5.0:G#5:6 5.6:F#5:2 5.8:E5:8 6.0:E5:4 6.4:G#5:4 6.8:C#5:8 7.0:D5:4 7.4:C#5:4 7.8:B4:8', fill: { 3: '8:C#4+E4:4 11:E4+G#4:5 14:C#4+A4:4' } },
      C: { bars: 'Dmaj9 | Dmaj9 | C#m7 | C#m7 | Bm9 | Bm9 | E13sus | E13sus', energy: 0.55, lead: '1.4:C#5:2 1.6:E5:2 1.8:A4:8 3.4:B4:2 3.6:E5:2 3.8:G#4:8 5.4:D5:2 5.6:C#5:2 5.8:F#4:8', fill: { 7: '8:A4+C#5:4 12:F#4+B4:4' } },
    },
    form: 'A B A2 C A B A2 B C',
    gtr: { sparse: ['0:0+3+4:5 11:5:4', '6:3+4:4'], mid: ['0:0:7 3:2+3+4:5 6:2+3+4:5 8:1:5 11:2+3+4:4', '0:0:7 3:2+3+4:5 8:1:5 10:3+4+5:4 13:2+3+4:4'], rich: ['0:0:8 3:2+3+4:5 5:5:4 6:2+3+4:5 8:1:6 11:2+3+4:5 13:5:4 14:3+4:4', '0:0:8 2:3:4 3:2+3+4:5 6:3+4+5:5 8:1:6 10:3:4 11:2+3+4:5 14:4+5:5'] },
    bass: { soft: ['0:R:7:8 8:F:6:5'], full: ['0:R:5:9 6:F:2:6 8:F:5:8 14:A:2:6', '0:R:5:9 6:F:2:6 8:O:4:7 14:A:2:6'] },
    comp: ['3:2:4 10:4:4', '6:5:4'],
    drums: { a: { stick: 'x..x..o...x..o..', shaker: 'x-o-x-o-x-o-x-o-', kick: 'x..-....x..-....' }, b: { stick: 'x..x..x...x..x..', shaker: 'x-ooX-o-x-ooX-o-', kick: 'X..o....x..o....', conga1: '......o.......x.', conga0: '...-.......-...x' }, fill: { stick: 'x..x..x.........', shaker: 'x-o-x-o-x.......', kick: 'X..o....x.......', conga1: '........x.o.....', conga0: '...........ox.oX' } },
  },
};

const parse = (s, f) => s.trim().split(/\s+/).map((t) => f(t.split(':')));
const lead = (s) => parse(s, ([at, n, d]) => { const [b, st] = at.split('.').map(Number), sl = n[0] === '~'; return { bar: b, step: st, m: midi(sl ? n.slice(1) : n), dur: +d, slide: sl }; });
const VEL = { X: 1, x: 0.68, o: 0.42, '-': 0.2 };
const drums = (d) => { const o = []; for (const k in d) for (let i = 0; i < 16; i++) if (VEL[d[k][i]]) o.push({ step: i, drum: k, v: VEL[d[k][i]] }); return o.sort((a, b) => a.step - b.step); };
const compile = (name, r) => {
  const chords = {}; for (const k in r.chords) chords[k] = { name: k, ...chord(...r.chords[k]) };
  const bars = (s) => s.split('|').map((b) => b.trim().split(',').map((c) => { if (!chords[c]) throw new Error(name + ': unknown chord ' + c); return chords[c]; }));
  const sections = {}; for (const k in r.sections) { const s = r.sections[k]; const fill = {}; for (const b in s.fill || {}) fill[b] = parse(s.fill[b], ([st, n, v]) => ({ step: +st, m: n.split('+').map(midi), v: +v / 10 })); sections[k] = { name: k, bars: bars(s.bars), energy: s.energy, lead: lead(s.lead), fill }; }
  sections.intro = { name: 'intro', bars: bars(r.intro), energy: 0.2, lead: [], fill: {} };
  const g = {}; for (const k in r.gtr) g[k] = r.gtr[k].map((p) => parse(p, ([st, n, v]) => ({ step: +st, s: n.split('+').map(Number), v: +v / 10 })));
  const b = {}; for (const k in r.bass) b[k] = r.bass[k].map((p) => parse(p, ([st, t, d, v]) => ({ step: +st, t, dur: +d, v: +v / 10 })));
  return { ...r, name, chords, sections, form: r.form.split(' '), scale: r.scale.split(' ').map((n) => PC[n]), gtr: g, bass: b, comp: r.comp.map((p) => parse(p, ([st, d, v]) => ({ step: +st, dur: +d, v: +v / 10 }))), drums: { a: drums(r.drums.a), b: drums(r.drums.b), fill: drums(r.drums.fill) } };
};
export const SCORES = {}; for (const k in RAW) SCORES[k] = compile(k, RAW[k]);
