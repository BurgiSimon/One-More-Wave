// The notes the band may play. Sound bible, section 5.
import { describe, expect, test } from 'vitest';
import { CHORDS, fits, HOME, HOMEWARD, note, partAt, PARTS, PIVOT, sing, spell, STEPS, voice, type Chord } from '../../../src/sound/harmony.ts';

/** Semitones each voice moves from one chord to the next, on average. */
const move = (a: Chord, b: Chord): number => a.notes.slice(1).reduce((s, n, i) => s + Math.abs(n - b.notes[i + 1]!), 0) / 4;

describe('chords', () => {
  test('names and numbers agree', () => { expect(note('A4')).toBe(69); expect(note('F#4')).toBe(66); expect(spell(62)).toBe('D4'); });
  test('are written from low to high, bass below, voices in the middle', () => { for (const c of CHORDS.values()) { expect(c.notes, c.name).toHaveLength(5); for (let i = 1; i < 5; i++) expect(c.notes[i]!, c.name).toBeGreaterThan(c.notes[i - 1]!); expect(c.notes[0]!, c.name).toBeLessThan(note('D3')); expect(c.notes[1]!, c.name).toBeGreaterThanOrEqual(note('G3')); expect(c.notes[4]!, c.name).toBeLessThanOrEqual(note('B4')); } });
  test('rest on D only on the sand', () => { for (const p of PARTS) for (const c of [...p.chart, p.open, PIVOT, HOMEWARD]) expect(c.notes[0]! % 12, `${p.name} ${c.name}`).not.toBe(2); expect(HOME.chart[0]!.notes[0]).toBe(note('D2')); });
});
describe('charts', () => {
  test('are whole groups of four bars', () => { for (const p of [...PARTS, HOME]) expect(p.chart.length % 4, p.name).toBe(0); });
  test('voices move by small steps, also around the corner and into the next part', () => { for (const [k, p] of PARTS.entries()) { let sum = 0; p.chart.forEach((c, i) => { const m = move(c, p.chart[(i + 1) % p.chart.length]!); sum += m; expect(m, `${p.name} bar ${i + 1}`).toBeLessThanOrEqual(4); }); expect(sum / p.chart.length, p.name).toBeLessThan(2); expect(move(PIVOT, PARTS[(k + 1) % PARTS.length]!.chart[0]!)).toBeLessThanOrEqual(4); } });
  test('follow the light', () => { expect([5, 8, 12, 15, 17.5, 19.5, 23, 2].map((h) => partAt(h).name)).toEqual(['dawn', 'morning', 'noon', 'afternoon', 'gold', 'dusk', 'night', 'night']); });
});
describe('the melody', () => {
  test('climbs a ladder of five notes', () => { expect(STEPS.map(spell)).toEqual(['D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5', 'B5']); });
  test('never rubs D against C sharp', () => { for (const c of CHORDS.values()) STEPS.forEach((_, i) => expect(fits(sing(i, c), c), `${c.name} ${i}`).toBe(true)); });
  test('voice five is the second one an octave up', () => { const c = CHORDS.get('Gmaj9')!; expect(voice(c, 5)).toBe(note('B4')); expect(voice(c, 1)).toBe(note('A3')); });
});
