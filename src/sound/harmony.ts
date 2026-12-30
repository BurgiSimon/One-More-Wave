// What the band may play: chords, the chart of every part of the day, and the
// ladder the melody climbs. Everything belongs to one family of notes, so any
// two charts can follow each other. Sound bible, section 5.

import data from '../../data/audio.json' with { type: 'json' };

const M = data.music, NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** "F#4" to its note number, and back. */
export const note = (s: string): number => { const r = /^([A-G]#?)(\d)$/.exec(s); if (!r) throw new Error(`no such note: ${s}`); return NAMES.indexOf(r[1]!) + 12 * (Number(r[2]) + 1); };
export const spell = (midi: number): string => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;

/** A bass note and four voices above it, lowest first. */
export interface Chord { readonly name: string; readonly notes: readonly number[] }
export interface Part { readonly name: string; /** The hour it starts. */ readonly from: number; readonly chart: readonly Chord[]; /** The chord that is left ringing when a wave lets go. */ readonly open: Chord; /** Which voice the nylon plucks on each eighth; 5 is the second voice an octave up, a dot is a rest. */ readonly pluck: string; readonly drums: number; /** How bright the pad is, Hz. */ readonly lp: number }

export const CHORDS: ReadonlyMap<string, Chord> = new Map(Object.entries(M.chords).map(([name, s]) => [name, { name, notes: s.split(' ').map(note) }]));
/** A chord by its name. */
export const chord = (name: string): Chord => { const c = CHORDS.get(name); if (!c) throw new Error(`no such chord: ${name}`); return c; };
const part = (p: (typeof M.parts)[number]): Part => ({ name: p.name, from: p.from, chart: p.chart.split(' ').map(chord), open: chord(p.open), pluck: p.pluck, drums: p.drums, lp: p.lp });
export const PARTS: readonly Part[] = M.parts.map(part);
/** The only place where the music comes to rest on D: the sand. */
export const HOME: Part = part(M.home);
/** Belongs to every chart, so it can stand between any two. */
export const PIVOT = chord(M.pivot);
/** Leans toward home. */
export const HOMEWARD = chord(M.homeward);

/** The part of the day an hour belongs to. */
export function partAt(hour: number): Part { let p = PARTS[PARTS.length - 1]!; for (const q of PARTS) if (hour >= q.from) p = q; return p; }

/** The melody's steps from D4 up; the first `BELOW` of them are only for coming home. */
export const STEPS: readonly number[] = [...M.below, ...M.ladder].map(note);
export const BELOW = M.below.length, RUNGS = M.ladder.length;
/** Does the chord hold a C sharp? Then a D would rub against it. */
const sharp = (c: Chord): boolean => c.notes.some((n) => n % 12 === 1);
/** The note of a step over a chord: E stands in for D where there is a C sharp. */
export const sing = (step: number, c: Chord): number => { const n = STEPS[Math.max(0, Math.min(STEPS.length - 1, step))]!; return n % 12 === 2 && sharp(c) ? n + 2 : n; };
/** May the melody play this note over this chord? */
export const fits = (midi: number, c: Chord): boolean => [2, 4, 6, 9, 11].includes(midi % 12) && !(midi % 12 === 2 && sharp(c));
/** What voice 1 to 5 of a chord is; 5 is voice 2 an octave up. */
export const voice = (c: Chord, v: number): number => (v === 5 ? c.notes[2]! + 12 : c.notes[v]!);
