import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import board from '../../../data/ride.json' with { type: 'json' };
import data from '../../../data/words.json' with { type: 'json' };
import { keepIn, load } from '../../../src/core/store.ts';
import { glance, Hints, readingTime, soundHints, type HintId, type Seen, type Turn } from '../../../src/ui/hints.ts';

const T = data.hintTime, W = data.hintWhen, DT = 0.05;
const store = (): { kept: Map<string, string> } => { const kept = new Map<string, string>(); keepIn({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } }); return { kept }; };
/** A calm moment on open water in which no hint has anything to say. */
const calm = (o: Partial<Seen> = {}): Seen => ({ dt: DT, sitting: false, sat: 0, idle: o.sitting === true, playing: true, away: false, since: 60, riding: false, ride: 0, rides: 0, without: 0, sinceWave: -1, face: o.standing === true, standing: false, mode: 'ride', covered: false, behind: false, inTube: 0, inAir: 0, sinceFall: -1, sinceFlight: -1, climbed: 0, dropped: 0, low: false, crouched: false, surged: false, open: o.slow ?? 0, slow: 0, fast: 0, carried: 0, spun: 0, held: 0, still: false, night: false, dark: false, smoke: true, clear: true, bright: true, menu: false, sand: false, throwing: () => false, reef: () => false, rip: () => false, beach: () => false, disc: () => false, shore: () => false, homing: () => false, coming: () => -1, reach: () => false, fire: () => 'ahead', next: () => null, turns: (told) => o.next?.() === told, ...o });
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
    ['lean', { standing: true, since: 1.4 }, { standing: true, since: 1.6 }, { climbed: 1.5, dropped: 1.5 }],
    ['low', { low: false }, { low: true }, { surged: true }],
    ['tube', {}, { throwing: () => true }, { inTube: 1 }],
    ['fall', { sinceFall: 0.4 }, { sinceFall: 0.6, mode: 'under' }, null],
    ['sand', { rides: 0, beach: () => true }, { rides: 1, beach: () => true }, { sand: true }],
    ['glide', { slow: 4.9 }, { slow: 5.1 }, { fast: 4 }],
    ['sun', { rides: 1, without: 3.9 }, { rides: 1, without: 4.1 }, null],
    ['pale', { without: 9, reef: () => true }, { without: 11, reef: () => true }, { rides: 2 }],
    ['rip', { rides: 0, rip: () => true }, { rides: 1, rip: () => true }, { carried: 40 }],
    ['fly', { riding: true, rides: 2, ride: 1 }, { riding: true, rides: 3, ride: 1 }, { inAir: 0.5 }],
    ['spin', { sinceFlight: 2 }, { sinceFlight: 1.1, riding: true, face: true }, { spun: Math.PI }],
    ['home', { rides: 1 }, { rides: 1, dark: true }, { sand: true }],
    ['near', { without: 4.9, next: () => 'left' }, { without: 5.1, next: () => 'left' }, null],
    ['wake', { sitting: true, sat: 9, coming: () => W.wakeFrom - 0.1 }, { sitting: true, sat: 9, coming: () => W.wakeFrom }, null],
    ['reach', { sitting: true, sat: W.reachSat - 0.1, reach: () => true }, { sitting: true, sat: W.reachSat, reach: () => true }, null],
    ['menu', { rides: 1, without: 9 }, { rides: 2, without: 4 }, { menu: true, playing: false }],
  ];
  test('every hint has a row here', () => { expect(rows.map(([id]) => id)).toEqual(Object.keys(data.hints)); });
  test.each(rows)('%s', (id, before, now, learned) => {
    const h = only(id); expect(play(h, 2, before)).toEqual([]); expect(play(h, 1, now).map((s) => s.id)).toEqual([id]);
    if (learned) { h.step(calm(learned), hand); play(h, 12, {}); expect(play(h, 200, now)).toEqual([]); }
  });
  test('a wave that takes her ends "The sun stands still now": from here on it moves', () => { const h = only('sun'); play(h, 4, { rides: 1, without: 5 }); expect(h.voice!.words).toMatch(/^The sun stands still/); play(h, T.over + 0.5, { rides: 1, riding: true }); expect(h.voice).toBeNull(); });
  test('the sun is not mentioned while it is held', () => { expect(play(only('sun'), 5, { rides: 1, without: 5, still: true })).toEqual([]); });
  test('low waits until lean is learned', () => { const h = only('lean', 'low'); expect(play(h, 60, { low: true, standing: true }).map((s) => s.id)).toEqual(['lean', 'lean']); h.step(calm({ climbed: 2, dropped: 2 }), hand); expect(play(h, 30, { low: true, standing: true })[0]!.id).toBe('low'); });
  test('leaning is not explained on flat water', () => { const h = new Hints(); expect(play(h, 60, { since: 5 })).toEqual([]); expect(play(h, 1, { since: 65, standing: true })[0]!.id).toBe('lean'); });
  test('the rip waits until the sun has had its say, or is held', () => { const h = only('sun', 'rip'), o = { rides: 1, without: 9, rip: () => true }; expect(play(h, 60, o).map((s) => s.id)).toEqual(['sun', 'rip']); expect(play(only('sun', 'rip'), 60, { ...o, without: 3 })).toEqual([]); expect(play(only('sun', 'rip'), 5, { ...o, still: true })[0]!.id).toBe('rip'); });
  test('gliding is explained at a speed the water allows', () => { expect(W.glideSlow).toBeGreaterThan(board.floorSpeed); expect(W.glideFast).toBeGreaterThan(W.glideSlow); });
  test('what needs a hand names it: leaning, low, the tube, the menu', () => { for (const id of ['lean', 'low', 'tube', 'menu'] as const) expect(data.hints[id].hand, id).toBeTruthy(); });
});

describe('manners', () => {
  test('one at a time, the upper row first, with quiet between', () => { const said = play(only('pale', 'rip', 'menu'), 45, { rides: 1, without: 20, reef: () => true, rip: () => true }); expect(said.slice(0, 2).map((s) => s.id)).toEqual(['pale', 'rip']); expect(said[1]!.from - said[0]!.from - said[0]!.long).toBeGreaterThanOrEqual(T.quiet - 2 * DT); });
  test('the same one comes back after 45 s, three times at most', () => { const said = play(only('glide'), 400, { slow: 20 }); expect(said.length).toBe(T.times); expect(said[1]!.from - said[0]!.from).toBeGreaterThanOrEqual(T.again - DT); expect(said[1]!.from - said[0]!.from).toBeLessThan(T.again + 1); });
  test('near never retires; it speaks three times in one search, then once a minute, and a ride begins a new one', () => {
    const h = only('near'), o: Partial<Seen> = { without: 60, next: () => 'behind' as Turn }, said = play(h, 400, o), gaps = said.slice(1).map((s, i) => s.from - said[i]!.from); expect(gaps.slice(0, 2).every((g) => Math.abs(g - W.nearAgain) < 1)).toBe(true); expect(gaps.slice(2).every((g) => Math.abs(g - W.nearRest) < 1)).toBe(true); expect(said.length).toBeGreaterThanOrEqual(8); expect(said[0]!.words).toBe('Turn round. The next one comes from behind you.');
    play(h, 1, { riding: true, ride: 1 }); const again = play(h, 90, o); expect(again[1]!.from - again[0]!.from).toBeCloseTo(W.nearAgain, 0);
  });
  test('near says which way to turn', () => { const words = (['behind', 'left', 'right'] as Turn[]).map((w) => play(only('near'), 1, { without: 60, next: () => w })[0]!.words); expect(words.map((w) => w.split('.')[0])).toEqual(['Turn round', 'Turn left', 'Turn right']); });
  test('whoever has ridden a dozen waves is left to look for herself a little longer', () => { const o: Partial<Seen> = { rides: W.nearKnown, next: () => 'left' as Turn }; expect(play(only('near'), 1, { ...o, without: W.nearLater - 0.1 })).toEqual([]); expect(play(only('near'), 1, { ...o, without: W.nearLater }).length).toBe(1); });
  test('none starts in a tube, in the air or under water, but for the fall', () => { for (const o of [{ covered: true }, { mode: 'air' }, { mode: 'under' }] as Partial<Seen>[]) expect(play(only('glide'), 3, { slow: 20, ...o })).toEqual([]); });
  test('the fall cuts in', () => { const h = only('glide', 'fall'); play(h, 2, { slow: 20 }); expect(play(h, 1, { sinceFall: 0.6, mode: 'under' })[0]!.id).toBe('fall'); });
  test('time on screen: 2 s and .45 s a word, 5 to 9 s; learned: 1.5 s more', () => {
    expect(readingTime('Need a moment?')).toBe(5); expect(readingTime(Array(40).fill('word').join(' '))).toBe(9); expect(readingTime('one two three four five six seven eight nine ten')).toBeCloseTo(6.5);
    expect(play(only('glide'), 20, { slow: 20 })[0]!.long).toBeCloseTo(readingTime(data.hints.glide.words + ' ' + hand()), 0);
    const h = only('glide'); play(h, 5.2, { slow: 20 }); let t = 0; while (h.step(calm({ fast: 5 }), hand) && t < 9) t += DT; expect(t).toBeCloseTo(T.learned, 0);
  });
  test('silent when switched off, and it goes at once', () => { const h = only('glide'); expect(play(h, 20, { slow: 20 }, false)).toEqual([]); play(h, 1, { slow: 20 }); expect(h.step(calm({ slow: 20 }), hand, false)).toBeNull(); });
  test('it waits while a place says its name', () => { expect(play(only('glide'), 5, { slow: 20 }, true, false)).toEqual([]); });
  test('nothing speaks in the first 1.5 s; the first word is about leaning, unless she is under the lip already', () => { const h = new Hints(); expect(play(h, 1, { since: 1.3, standing: true, throwing: () => true, sinceFall: 1 })).toEqual([]); expect(play(h, 1, { since: 1.6, standing: true, throwing: () => true })[0]!.id).toBe('lean'); expect(play(new Hints(), 1, { since: 1.6, throwing: () => true })[0]!.id).toBe('tube'); });
  test('time stands still in the menu', () => { const h = only('glide'); play(h, 1, { slow: 20 }); const v = h.voice; play(h, 60, { playing: false }); expect(h.voice).toBe(v); });
  test('night and smoke have their own words', () => { expect(play(only('sun'), 1, { rides: 1, without: 5, night: true, disc: () => true })[0]!.words).toMatch(/^See the moon/); expect(play(only('sand'), 1, { rides: 3, beach: () => true, smoke: true })[0]!.words).toMatch(/^See the smoke/); expect(play(only('sand'), 1, { rides: 3, beach: () => true, smoke: false })[0]!.words).toMatch(/^See the fire/); });
});

describe('the first minutes', () => {
  const tube = { standing: true, throwing: () => true }, shown = (id: HintId): number | undefined => load('omw.hints', 1, soundHints)!.shown[id];
  test('the tube takes the place of a hint that has stood 5 s, and that one does not count as shown', () => {
    const h = new Hints(); expect(play(h, 1, { standing: true })[0]!.id).toBe('lean'); expect(shown('lean')).toBe(1); const [said] = play(h, 9, tube); expect(said!.id).toBe('tube'); expect(said!.from + 1).toBeCloseTo(T.stand, 0); expect(said!.from + 1).toBeGreaterThanOrEqual(T.stand - DT); expect(shown('lean')).toBe(0); expect(shown('tube')).toBe(1);
  });
  test('a hint told once comes back when the tube took its place', () => { const h = only('sun', 'tube'); play(h, 1, { rides: 1, without: 5 }); expect(play(h, 6, tube)[0]!.id).toBe('tube'); play(h, 60, {}); expect(play(h, 1, { rides: 1, without: 5 })[0]!.id).toBe('sun'); });
  test('the tube does not wait for the quiet, others do; no other hint takes a place', () => { const after = (id: HintId, o: Partial<Seen>): number => { const h = only('fall', id); play(h, 1, { sinceFall: 1 }); while (h.voice) h.step(calm(), hand); return play(h, 60, o)[0]!.from; }; expect(after('tube', tube)).toBeLessThan(2 * DT); expect(after('pale', { without: 20, reef: () => true })).toBeCloseTo(T.quiet + T.steady, 0); expect(after('sun', { rides: 1, without: 20 })).toBeCloseTo(T.hush, 0); expect(after('lean', { standing: true })).toBeCloseTo(T.hush, 0); const h = only('glide', 'pale'); play(h, 1, { slow: 20 }); expect(play(h, 5, { slow: 20, without: 20, reef: () => true }).map((s) => s.id)).toEqual([]); });
  test('the second word about leaning waits for the usual quiet', () => { const h = only('lean', 'glide'); play(h, 1, { standing: true }); play(h, 50, {}); play(h, 1, { slow: 20 }); expect(h.voice!.id).toBe('glide'); while (h.voice) h.step(calm(), hand); expect(play(h, 60, { standing: true })[0]!.from).toBeCloseTo(T.quiet, 0); });
  test('for 4 s after a wave lets go only a fall is spoken of; the next wave ends the silence', () => {
    const just = { sinceWave: T.hush - 0.1, rides: 5, without: 90, slow: 20, reef: () => true, rip: () => true, beach: () => true, next: () => 'left' as Turn, throwing: () => true }; expect(play(new Hints(), 5, just)).toEqual([]); for (const id of Object.keys(data.hints) as HintId[]) if (id !== 'fall') expect(play(only(id), 1, just), id).toEqual([]);
    expect(play(only('fall'), 1, { ...just, sinceFall: 1, mode: 'under' })[0]!.id).toBe('fall'); expect(play(only('sun'), 1, { ...just, sinceWave: T.hush })[0]!.id).toBe('sun'); expect(play(only('tube'), 1, { ...just, riding: true })[0]!.id).toBe('tube');
  });
  test('until leaning was spoken of only what belongs to the moment and to open water may speak; a replaced word was spoken', () => {
    const all: Partial<Record<HintId, Partial<Seen>>> = { low: { low: true }, tube: { throwing: () => true }, fall: { sinceFall: 1, mode: 'under' }, sun: { rides: 1, without: 9 }, pale: { without: 11, reef: () => true }, glide: { slow: 20 }, rip: { rides: 1, rip: () => true, still: true }, fly: { riding: true, rides: 3, ride: 1 }, spin: { sinceFlight: 2, riding: true, face: true }, sand: { rides: 3, beach: () => true }, home: { rides: 1, dark: true }, menu: { rides: 2, without: 5 }, near: { without: 11, next: () => 'left' }, wake: { sitting: true, sat: 9, coming: () => 6 }, reach: { sitting: true, sat: W.reachSat, reach: () => true } };
    const first = Object.entries(all).filter(([id, o]) => play(only('lean', id as HintId), 1, o).length > 0).map(([id]) => id); expect(first).toEqual(['tube', 'fall', 'sun', 'pale', 'glide', 'sand', 'home', 'near', 'wake', 'reach']); const h = only('lean', 'tube', 'glide'); play(h, 1, { standing: true }); play(h, 6, tube); expect(shown('lean')).toBe(0); expect(play(h, 60, { slow: 20 })[0]!.id).toBe('glide');
  });
  test('where the next wave comes from is told 5 s after the last one, also to somebody who has not met any', () => { const o = { next: () => 'left' as Turn }; for (const h of [() => only('lean', 'near'), () => only('near')]) { expect(play(h(), 1, { ...o, without: W.nearAfter - 0.1 })).toEqual([]); expect(play(h(), 1, { ...o, without: W.nearAfter })[0]!.id).toBe('near'); } });
});

describe('kept between visits', () => {
  test('what is learned stays learned, rides go on counting', () => { const a = new Hints(); a.step(calm({ climbed: 2, dropped: 2, rides: 2 }), hand); const b = new Hints(); expect(b.rides).toBe(2); expect(play(b, 5, { since: 3, rides: 2 })).toEqual([]); expect(load('omw.hints', 1, soundHints)!.done).toEqual(['lean', 'pale']); });
  test('"Hear the hints again" brings all back', () => { const h = only(); expect(play(h, 3, { since: 3, standing: true })).toEqual([]); h.again(); expect(play(h, 1, { since: 3, standing: true })[0]!.id).toBe('lean'); expect(new Hints().rides).toBe(0); });
  test('broken entries do no harm', () => { expect(soundHints(null)).toBeNull(); expect(soundHints('x')).toBeNull(); expect(soundHints({ done: ['lean', 'nonsense', 4], shown: { glide: 2, sun: 'x', other: 3, tube: 0 }, rides: -4 })).toEqual({ done: ['lean'], shown: { glide: 2, tube: 0 }, rides: 0 }); });
});
describe('a hint speaks of what is there, and only as long as it is there', () => {
  /** Seconds a hint stays that began while `o` was so, when `then` is so from `sec` on. */
  const stays = (id: HintId, o: Partial<Seen>, then: Partial<Seen>, sec = 1): number => { const h = only(id); let t = 0; while (h.voice?.id !== id && t < 3) { h.step(calm(o), hand); t += DT; } expect(h.voice?.id).toBe(id); for (t = 0; h.voice && t < 20; t += DT) h.step(calm(t < sec ? o : then), hand); return t; };
  const moments: [HintId, Partial<Seen>][] = [['lean', { standing: true }], ['low', { standing: true, low: true }], ['tube', { standing: true, throwing: () => true }], ['sand', { rides: 1, beach: () => true }], ['glide', { slow: 20 }], ['sun', { rides: 1, without: 9 }], ['pale', { without: 20, reef: () => true }], ['rip', { rides: 1, rip: () => true }], ['fly', { riding: true, rides: 3, ride: 1 }], ['spin', { riding: true, face: true, sinceFlight: 2 }], ['home', { rides: 1, dark: true }], ['menu', { rides: 2, without: 9 }]];
  test.each(moments)('%s goes when its moment is over, but never before it could be read', (id, o) => {
    const all = play(only(id), 1, o)[0]!.words + ('hand' in data.hints[id] ? ' ' + hand() : ''), other: Partial<Seen> = o.riding || o.standing ? {} : id === 'sun' ? { covered: true } : { riding: true, ride: 1 }, long = stays(id, o, other), whole = stays(id, o, o);
    expect(long).toBeGreaterThanOrEqual(glance(all) - 2 * DT); expect(long).toBeLessThan(Math.max(glance(all), 1 + T.over) + 3 * DT); expect(whole).toBeCloseTo(readingTime(all), 0); expect(stays(id, o, other, 0)).toBeGreaterThanOrEqual(glance(all) - 2 * DT);
  });
  test('a moment that is gone for less than a second does not end it', () => { const h = only('pale'), o = { without: 20, reef: () => true }; play(h, 1, o); let t = 1; for (; h.voice && t < 20; t += DT) h.step(calm(t % 2 < 0.8 ? { ...o, reef: () => false } : o), hand); expect(t).toBeCloseTo(T.steady + readingTime(data.hints.pale.words), 0); });
  test('what a hint points at has been in the picture for half a second', () => { for (const [id, o] of moments.filter(([i]) => ['sand', 'pale', 'rip'].includes(i))) { const [said] = play(only(id), 2, o); expect(said!.from, id).toBeCloseTo(T.steady, 1); const h = only(id); for (let t = 0; t < 20; t += DT) h.step(calm(t % 0.6 < 0.4 ? o : {}), hand); expect(h.voice, id).toBeNull(); } });
  test('under a low sun the reef is told by its white water, not by a colour that cannot be seen', () => { const say = (o: Partial<Seen>): string => play(only('pale'), 5, { without: 20, reef: () => true, ...o })[0]!.words; expect(say({})).toMatch(/^Pale water/); expect(say({ bright: false })).toMatch(/^White water marks a reef/); });
  test('no light, no word about what lies under water', () => { expect(play(only('pale'), 5, { without: 20, reef: () => true, clear: false })).toEqual([]); expect(play(only('rip'), 5, { rides: 1, rip: () => true, clear: false })).toEqual([]); });
  test('"See the sun?" only with the sun in the picture', () => { const say = (o: Partial<Seen>): string => play(only('sun'), 1, { rides: 1, without: 5, ...o })[0]!.words; expect(say({ disc: () => true })).toMatch(/^See the sun\?/); expect(say({})).toBe(data.hints.sun.words); expect(say({})).not.toMatch(/^See/); expect(say({ dark: true })).toBe(data.hints.sun.night); });
  test('"Get low" is not said to somebody who is low, "No wave?" not in a tube or before a beach', () => { expect(play(only('low'), 5, { standing: true, low: true, crouched: true })).toEqual([]); expect(play(only('glide'), 5, { slow: 20, shore: () => true })).toEqual([]); expect(play(only('glide'), 5, { slow: 20, covered: true })).toEqual([]); });
  test('the menu is spoken of once', () => { expect(play(only('menu'), 300, { rides: 2, without: 9 }).length).toBe(1); });
});

describe('the first open water, and the way to the beach', () => {
  const all: Partial<Seen> = { rides: 1, without: 90, slow: 20, reef: () => true, rip: () => true, next: () => 'left' };
  test('the speed on flat water comes first, then where the next wave is, then the sun; the others wait', () => { const h = only('glide', 'sun', 'pale', 'near', 'menu', 'rip'); expect(play(h, 50, { ...all, rides: 1 }).map((s) => s.id).slice(0, 3)).toEqual(['glide', 'near', 'sun']); store(); expect(play(only('glide', 'pale'), 5, { ...all, slow: 2, without: 20 })).toEqual([]); });
  test('the sand does not wait for quiet or for the name of a place, and takes the place of what could be read', () => {
    const fire: Partial<Seen> = { ...all, beach: () => true }, h = only('glide', 'sun', 'sand'); play(h, 1, all); expect(h.voice!.id).toBe('glide'); const [said] = play(h, 20, fire, true, false); expect(said!.id).toBe('sand'); expect(said!.from).toBeLessThan(T.stand); const g = only('fall', 'sand'); play(g, 1, { sinceFall: 1 }); while (g.voice) g.step(calm(), hand); expect(play(g, 2, fire, true, false)[0]!.from).toBeCloseTo(T.steady, 1);
  });
  test('when the sun is down she hears once where a fire is, unless she keeps the light or knows the sand', () => {
    const o: Partial<Seen> = { rides: 1, dark: true, fire: () => 'right' }, said = play(only('home'), 300, o); expect(said.map((s) => s.words)).toEqual(['The sun is down. Done for today? A fire waits to your right.']); expect(play(only('home'), 5, { ...o, still: true })).toEqual([]); expect(play(only('home'), 5, { ...o, riding: true })).toEqual([]); const h = only('home', 'sand'); h.step(calm({ sand: true }), hand); expect(play(h, 60, { ...o, beach: () => true })).toEqual([]);
  });
});
test('the words keep the house rules: one or two short sentences, at most 14 words, no mark of excitement', () => { for (const h of Object.values(data.hints)) for (const w of Object.values(h).filter((s) => s.includes(' '))) { expect(w.split(' ').length).toBeLessThanOrEqual(14); expect(w).not.toMatch(/!/); } });

describe('nobody has to read in haste', () => {
  const all = (id: 'sun' | 'tube'): string => data.hints[id].words + (id === 'tube' ? ' ' + hand() : ''), look: Partial<Seen> = { rides: 1, without: 9 };
  test('what is of use only now waits until the sentence before could be read', () => { const h = only('tube', 'glide'), need = glance(`${data.hints.glide.words} ${hand()}`); play(h, 0.5, { slow: 20 }); expect(h.voice!.id).toBe('glide'); expect(need).toBeGreaterThan(T.stand + 0.2); const [said] = play(h, 20, { slow: 20, throwing: () => true }); expect(said!.id).toBe('tube'); expect(0.5 + said!.from).toBeGreaterThanOrEqual(need - 2 * DT); });
  test('a sentence that follows at once is seen only when the last one has faded: that time is added', () => { const h = only('tube', 'sun'); play(h, 8, look); const [said] = play(h, 20, { ...look, throwing: () => true }); expect(said!.id).toBe('tube'); expect(said!.long).toBeCloseTo(readingTime(all('tube')) + T.fade, 0); const g = only('tube', 'sun'); play(g, 8, look); g.step(calm({ ...look, throwing: () => true }), hand); let t = 0; while (g.voice?.id === 'tube' && t < 20) { g.step(calm(look), hand); t += DT; } expect(t).toBeGreaterThanOrEqual(T.fade + glance(all('tube')) - 3 * DT); });
  test('a wave that passes straight behind her does not end "Turn right": it is still one way round to it', () => { const h = only('near'); play(h, 1, { without: 60, next: () => 'right' }); let t = 1; while (h.voice && t < 20) { h.step(calm({ without: 60, next: () => 'behind', turns: (told) => told !== 'left' }), hand); t += DT; } expect(t).toBeCloseTo(readingTime(data.nearTurn.right), 0); });
});

describe('words that are true: they go as soon as they are not', () => {
  /** Seconds a hint goes on standing when the moment changes to `then` after `sec`. */
  const after = (id: HintId, o: Partial<Seen>, then: Partial<Seen>, sec: number): number => { const h = only(id); play(h, sec, o); expect(h.voice?.id).toBe(id); let t = 0; while (h.voice && t < 20) { h.step(calm(then), hand); t += DT; } return t; };
  const near: Partial<Seen> = { without: 60, next: () => 'left' }, soon = T.off + 3 * DT;
  test('"Turn left" goes once she has turned, once the wave comes from elsewhere, and once she heads for a beach', () => {
    for (const then of [{ next: () => null }, { next: () => 'behind' as Turn }, { homing: () => true }, { riding: true, ride: 1 }]) { expect(after('near', near, { ...near, ...then }, 3)).toBeLessThan(soon); const whole = 0.5 + after('near', near, { ...near, ...then }, 0.5); expect(whole).toBeGreaterThanOrEqual(glance('Turn left') - 2 * DT); expect(whole).toBeLessThan(glance('Turn left') + soon); }
    expect(after('near', near, near, 3)).toBeGreaterThan(1); expect(play(only('near'), 60, { ...near, homing: () => true })).toEqual([]);
  });
  test('a word that stood at the landing is gone after the beach', () => { for (const [id, o] of [['sand', { rides: 1, beach: () => true }], ['near', near]] as [HintId, Partial<Seen>][]) { const h = only(id); play(h, 1, o); expect(h.voice?.id).toBe(id); expect(h.step(calm({ playing: false, away: true, sand: true }), hand)).toBeNull(); expect(h.step(calm(), hand)).toBeNull(); } });
  test('the tube is not promised to somebody whose wave has gone on', () => { const tube = { standing: true, throwing: () => true }; expect(after('tube', tube, { behind: true }, 3)).toBeLessThan(soon); expect(after('tube', tube, { covered: true, behind: true }, 3)).toBeGreaterThan(1); });
  test('the word about turning in the air belongs to the flight just over', () => { expect(play(only('spin'), 5, { riding: true, face: true, sinceFlight: W.spinUntil })).toEqual([]); expect(play(only('spin'), 1, { riding: true, face: true, sinceFlight: W.spinUntil - 1 }).length).toBe(1); });
  test('and it does not wait for the quiet: three seconds later its moment is over', () => { const h = only('fly', 'spin'); play(h, 6, { riding: true, rides: 3, ride: 1 }); expect(h.voice?.id).toBe('fly'); expect(play(h, 2, { riding: true, face: true, sinceFlight: 2 }).some((v) => v.id === 'spin')).toBe(true); });
  test('nobody is comforted long after she stands again', () => { expect(after('fall', { sinceFall: 1, mode: 'under' }, {}, 3)).toBeLessThan(T.over + 3 * DT); });
});

describe('a wave is coming, and nobody pushes', () => {
  const sits: Partial<Seen> = { sitting: true, sat: 9, without: 300, rides: 30, slow: 20, reef: () => true, next: () => 'behind', coming: () => 6 }, idle: Partial<Seen> = { idle: true, without: 60, rides: 1, coming: () => 6 };
  test('whoever sits hears that and what to do, twice at most, and nothing else', () => {
    const h = only('near', 'glide', 'pale', 'sun', 'wake', 'menu'), said = play(h, 400, sits); expect(said.map((v) => v.id)).toEqual(Array(W.wakeTimes).fill('wake')); expect(said[1]!.from - said[0]!.from).toBeGreaterThanOrEqual(W.wakeAgain - DT); expect(said[0]!.words).toMatch(/get low.*stand up/i); expect(play(only('wake'), 20, { ...sits, sat: W.wakeSat - 0.1 })).toEqual([]); expect(play(only('near', 'glide', 'wake'), 60, { ...sits, coming: () => -1 })).toEqual([]);
    play(h, 1, {}); play(h, W.wakeAgain, sits); expect(play(only('wake'), 1, sits).length).toBe(1);
  });
  test('she has pushed, or rides: it has done its work', () => { for (const then of [{ idle: false }, { riding: true, ride: 1 }]) { const h = only('wake'); play(h, 4, sits); let t = 0; while (h.voice && t < 20) { h.step(calm(then), hand); t += DT; } expect(t).toBeLessThan(T.off + 3 * DT); } });
  /** What somebody hears who sits for `sec` seconds; `at` says what the sea does by then. */
  const sat = (h: Hints, sec: number, at: (t: number) => Partial<Seen>): string[] => { const said: string[] = []; let was = h.voice; for (let t = 0; t < sec; t += DT) { const v = h.step(calm({ ...sits, coming: () => -1, sat: t, ...at(t) }), hand); if (v && v !== was) said.push(`${v.id} ${Math.round(t)}`); was = v; } return said; };
  test('nobody has said a word for 40 s and a wave is within reach: that is said once, and what to do', () => {
    const near = { reach: () => true }, h = new Hints(); expect(sat(h, 400, () => near)).toEqual([`reach ${W.reachSat}`]); expect(data.hints.reach.words).toMatch(/get low.*stand up.*times/i); expect(sat(new Hints(), 400, () => ({}))).toEqual([]); expect(sat(new Hints(), 400, (t) => (t > 90 ? near : {}))).toEqual(['reach 90']);
    play(h, 1, {}); expect(sat(h, 60, () => near)).toEqual([`reach ${W.reachSat}`]); // she sits down anew
  });
  test('who has heard of a coming wave already is not told of one farther off, and no more than two words in all', () => {
    const near = { reach: () => true }, come = { ...near, coming: () => 6 }; expect(sat(new Hints(), 400, (t) => (t > 8 && t < 12 ? come : near))).toEqual(['wake 8']); expect(sat(new Hints(), 400, (t) => (t > 60 ? come : near))).toEqual([`reach ${W.reachSat}`, 'wake 60']);
  });
  test('whoever glides without having pushed hears it too, in her first dozen rides, after the word about speed and not on the way to a beach', () => {
    expect(play(only('wake'), 1, idle).length).toBe(1); for (const o of [{ idle: false }, { rides: W.nearKnown }, { homing: () => true }, { without: W.nearAfter - 0.1 }]) expect(play(only('wake'), 5, { ...idle, ...o })).toEqual([]); expect(play(only('glide', 'wake'), 1, idle)).toEqual([]);
  });
});
