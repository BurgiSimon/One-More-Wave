import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import data from '../../../data/words.json' with { type: 'json' };
import { keepIn, load } from '../../../src/core/store.ts';
import { Hints, readingTime, soundHints, type HintId, type Seen, type Where } from '../../../src/ui/hints.ts';

const T = data.hintTime, DT = 0.05;
const store = (): { kept: Map<string, string> } => { const kept = new Map<string, string>(); keepIn({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } }); return { kept }; };
/** A calm moment on open water in which no hint has anything to say. */
const calm = (o: Partial<Seen> = {}): Seen => ({ dt: DT, playing: true, since: 60, riding: false, ride: 0, rides: 0, without: 0, mode: 'ride', covered: false, inTube: 0, inAir: 0, sinceFall: -1, sinceFlight: -1, climbed: 0, dropped: 0, low: false, surged: false, slow: 0, fast: 0, carried: 0, spun: 0, held: 0, still: false, night: false, smoke: true, menu: false, sand: false, throwing: () => false, reef: () => false, rip: () => false, beach: () => false, next: () => null, ...o });
const hand = (): string => 'Left and right arrows, or A and D';
/** Plays one kind of moment for a while and notes what was said, with its start and length. */
function play(h: Hints, sec: number, o: Partial<Seen>, on = true, room = true): { id: HintId; from: number; long: number; words: string }[] {
  const said: { id: HintId; from: number; long: number; words: string }[] = []; let was = h.voice;
  for (let t = 0; t < sec; t += DT) { const v = h.step(calm(o), hand, on, room); if (v && v !== was) said.push({ id: v.id, from: t, long: 0, words: v.words }); if (v && said.length) said[said.length - 1]!.long += DT; was = v; } return said;
}
/** Every hint but these is learned. */
const only = (...ids: HintId[]): Hints => { const h = new Hints(); (h as unknown as { kept: { done: string[] } }).kept.done = Object.keys(data.hints).filter((id) => !ids.includes(id as HintId)); return h; };

beforeEach(() => { store(); }); afterEach(() => { keepIn(null); });

describe('when each hint speaks and when it is learned', () => {
  const rows: [HintId, Partial<Seen>, Partial<Seen>, Partial<Seen> | null][] = [ // id, not yet, now, learned by
    ['lean', { since: 1.4 }, { since: 1.6 }, { climbed: 1.5, dropped: 1.5 }],
    ['low', { low: false }, { low: true }, { surged: true }],
    ['tube', {}, { throwing: () => true }, { inTube: 1 }],
    ['fall', { sinceFall: 0.4 }, { sinceFall: 0.6, mode: 'under' }, null],
    ['sun', { rides: 1, without: 1.9 }, { rides: 1, without: 2.1 }, null],
    ['pale', { without: 9, reef: () => true }, { without: 11, reef: () => true }, { rides: 2 }],
    ['glide', { slow: 14 }, { slow: 16 }, { fast: 4 }],
    ['rip', { rides: 0, rip: () => true }, { rides: 1, rip: () => true }, { carried: 40 }],
    ['fly', { riding: true, rides: 2, ride: 1 }, { riding: true, rides: 3, ride: 1 }, { inAir: 0.5 }],
    ['spin', { sinceFlight: 0.8 }, { sinceFlight: 1.1 }, { spun: Math.PI }],
    ['sand', { rides: 2, beach: () => true }, { rides: 3, beach: () => true }, { sand: true }],
    ['menu', { rides: 1, without: 9 }, { rides: 2, without: 3 }, { menu: true, playing: false }],
    ['near', { without: 39, next: () => 'left' }, { without: 41, next: () => 'left' }, null],
  ];
  test('every hint has a row here', () => { expect(rows.map(([id]) => id)).toEqual(Object.keys(data.hints)); });
  test.each(rows)('%s', (id, before, now, learned) => {
    const h = only(id); expect(play(h, 2, before)).toEqual([]); expect(play(h, 1, now).map((s) => s.id)).toEqual([id]);
    if (learned) { h.step(calm(learned), hand); play(h, 12, {}); expect(play(h, 200, now)).toEqual([]); }
  });
  test('the sun is not mentioned while it is held', () => { expect(play(only('sun'), 5, { rides: 1, without: 5, still: true })).toEqual([]); });
  test('low waits until lean is learned', () => { const h = only('lean', 'low'); expect(play(h, 60, { low: true }).map((s) => s.id)).toEqual(['lean', 'lean']); h.step(calm({ climbed: 2, dropped: 2 }), hand); expect(play(h, 20, { low: true })[0]!.id).toBe('low'); });
});

describe('manners', () => {
  test('one at a time, the upper row first, with quiet between', () => { const said = play(only('pale', 'rip', 'menu'), 40, { rides: 1, without: 20, reef: () => true, rip: () => true }); expect(said.slice(0, 2).map((s) => s.id)).toEqual(['pale', 'rip']); expect(said[1]!.from - said[0]!.from - said[0]!.long).toBeGreaterThanOrEqual(T.quiet - 2 * DT); });
  test('the same one comes back after 45 s, three times at most', () => { const said = play(only('glide'), 400, { slow: 20 }); expect(said.length).toBe(T.times); expect(said[1]!.from - said[0]!.from).toBeGreaterThanOrEqual(T.again - DT); expect(said[1]!.from - said[0]!.from).toBeLessThan(T.again + 1); });
  test('near never retires, and speaks once in 90 s', () => { const said = play(only('near'), 900, { without: 60, next: () => 'behind' }); expect(said.length).toBeGreaterThanOrEqual(9); expect(said[1]!.from).toBeGreaterThanOrEqual(data.hintWhen.nearAgain - DT); expect(said[0]!.words).toBe('One is standing up behind you.'); });
  test('near names all four sides', () => { const words = (['ahead', 'behind', 'left', 'right'] as Where[]).map((w) => play(only('near'), 1, { without: 60, next: () => w })[0]!.words); expect(words).toEqual(['One is standing up ahead of you.', 'One is standing up behind you.', 'One is standing up to your left.', 'One is standing up to your right.']); });
  test('none starts in a tube, in the air or under water, but for the fall', () => { for (const o of [{ covered: true }, { mode: 'air' }, { mode: 'under' }] as Partial<Seen>[]) expect(play(only('glide'), 3, { slow: 20, ...o })).toEqual([]); });
  test('the fall cuts in', () => { const h = only('glide', 'fall'); play(h, 2, { slow: 20 }); expect(play(h, 1, { sinceFall: 0.6, mode: 'under' })[0]!.id).toBe('fall'); });
  test('time on screen: 2 s and .45 s a word, 5 to 9 s; learned: 1.5 s more', () => {
    expect(readingTime('Need a moment?')).toBe(5); expect(readingTime(Array(40).fill('word').join(' '))).toBe(9); expect(readingTime('one two three four five six seven eight nine ten')).toBeCloseTo(6.5);
    expect(play(only('glide'), 20, { slow: 20 })[0]!.long).toBeCloseTo(readingTime(data.hints.glide.words), 0);
    const h = only('glide'); play(h, 5.2, { slow: 20 }); let t = 0; while (h.step(calm({ fast: 5 }), hand) && t < 9) t += DT; expect(t).toBeCloseTo(T.learned, 0);
  });
  test('silent when switched off, and it goes at once', () => { const h = only('glide'); expect(play(h, 20, { slow: 20 }, false)).toEqual([]); play(h, 1, { slow: 20 }); expect(h.step(calm({ slow: 20 }), hand, false)).toBeNull(); });
  test('it waits while a place says its name', () => { expect(play(only('glide'), 5, { slow: 20 }, true, false)).toEqual([]); });
  test('the first word is about leaning, even when a tube comes at once', () => { const said = play(new Hints(), 1, { since: 1.3, throwing: () => true }); expect(said).toEqual([]); expect(play(new Hints(), 1, { since: 1.6, throwing: () => true })[0]!.id).toBe('lean'); });
  test('time stands still in the menu', () => { const h = only('glide'); play(h, 1, { slow: 20 }); const v = h.voice; play(h, 60, { playing: false }); expect(h.voice).toBe(v); });
  test('night and smoke have their own words', () => { expect(play(only('sun'), 1, { rides: 1, without: 3, night: true })[0]!.words).toMatch(/^See the moon/); expect(play(only('sand'), 1, { rides: 3, beach: () => true, smoke: true })[0]!.words).toMatch(/^See the smoke/); expect(play(only('sand'), 1, { rides: 3, beach: () => true, smoke: false })[0]!.words).toMatch(/^See the fire/); });
});

describe('kept between visits', () => {
  test('what is learned stays learned, rides go on counting', () => { const a = new Hints(); a.step(calm({ climbed: 2, dropped: 2, rides: 2 }), hand); const b = new Hints(); expect(b.rides).toBe(2); expect(play(b, 5, { since: 3, rides: 2 })).toEqual([]); expect(load('omw.hints', 1, soundHints)!.done).toEqual(['lean', 'pale']); });
  test('"Hear the hints again" brings all back', () => { const h = only(); expect(play(h, 3, { since: 3 })).toEqual([]); h.again(); expect(play(h, 1, { since: 3 })[0]!.id).toBe('lean'); expect(new Hints().rides).toBe(0); });
  test('broken entries do no harm', () => { expect(soundHints(null)).toBeNull(); expect(soundHints('x')).toBeNull(); expect(soundHints({ done: ['lean', 'nonsense', 4], shown: { glide: 2, sun: 'x', other: 3 }, rides: -4 })).toEqual({ done: ['lean'], shown: { glide: 2 }, rides: 0 }); });
});
test('the words keep the house rules: one or two short sentences, at most 14 words, no mark of excitement', () => { for (const h of Object.values(data.hints)) for (const w of Object.values(h).filter((s) => s.includes(' '))) { expect(w.split(' ').length).toBeLessThanOrEqual(14); expect(w).not.toMatch(/!/); } });
