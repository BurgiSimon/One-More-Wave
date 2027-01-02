import { describe, expect, test } from 'vitest';
import { usual } from '../../../src/game/settings.ts';
import { dateLine, goOnLine, handsTable, HOURS, hoursLine, levelWord, markSeen, rideLine, shelfLine, smallLine, stopOf, TELLS } from '../../../src/ui/phrases.ts';
import { silent } from '../../../src/ui/menu.ts';
import { hoursLine as printed } from '../../../src/print/hours.ts';

describe('the word of the hour', () => {
  test('the hour that stands for a word has that word', () => { HOURS.forEach(({ hour }, i) => expect(stopOf(hour)).toBe(i)); });
  test('it goes round midnight', () => { for (const h of [20.5, 23.9, 0, 4.9, 24, 26]) expect(HOURS[stopOf(h)]!.word).toBe('Night'); expect(HOURS[stopOf(5)]!.word).toBe('Dawn'); expect(HOURS[stopOf(18.2)]!.word).toBe('Sunset'); });
  test('the shelf says what stands on the print', () => { for (let a = 0; a < 24; a += 0.5) for (let b = 0; b < 24; b += 0.7) expect(hoursLine(a, b)).toBe(printed(a, b)); });
});
test('dates are written out; a broken one is shown as it is', () => { expect(dateLine('2026-12-30')).toBe('30 December 2026'); expect(dateLine('2027-01-01')).toBe('1 January 2027'); expect(dateLine('?')).toBe('?'); });
test('levels', () => { expect([0, 10, 100].map(levelWord)).toEqual(['Off', '10', '100']); });
test('words follow the device', () => { expect([rideLine('keys'), rideLine('mouse'), rideLine('touch'), rideLine('pad')]).toEqual(['Press any key to ride', 'Press any key to ride', 'Touch to ride', 'Press any button to ride']); expect([goOnLine('keys'), goOnLine('touch'), goOnLine('pad')]).toEqual(['Any key to go on', 'Touch to go on', 'Any button to go on']); });
describe('the small line of the title: the first that applies', () => {
  const at = { silent: false, device: 'keys', upright: false, visit: 5 } as const;
  test('sound off comes first, touching it helps only where there is touch', () => { expect(smallLine({ ...at, silent: true, visit: 1 }).words).toBe('Sound is off. Press M for sound.'); expect(smallLine({ ...at, silent: true, device: 'touch', upright: true, visit: 1 })).toEqual({ words: 'Sound is off. Touch here for sound.', acts: true }); expect(smallLine({ ...at, silent: true, device: 'pad' }).words).toBe('Sound is off. The menu turns it on.'); });
  test('the first visit, an upright phone on its second, then nothing', () => { expect([1, 2, 3].map((visit) => smallLine({ ...at, device: 'touch', upright: true, visit }).words)).toEqual(['Some waves bring flickering light. Best\u00a0held\u00a0sideways.', 'Sideways shows more of the wave.', '']); expect(smallLine({ ...at, visit: 1 }).words).toBe('Some waves bring flickering light. Best\u00a0with\u00a0sound.'); expect(smallLine(at).words).toBe(''); });
  test('whoever comes for the first time is told of flickering light, whatever they hold in their hands', () => { for (const device of ['keys', 'mouse', 'touch', 'pad'] as const) for (const upright of [true, false]) expect(smallLine({ ...at, device, upright, visit: 1 }).words).toContain('flickering light'); });
});
test('the shelf: empty, filling, nearly full, without storage', () => { expect(shelfLine(0, true)).toBe('Ride onto the sand and the day will stand here.'); expect(shelfLine(19, true)).toBe(''); expect(shelfLine(20, true)).toBe('The shelf holds 24 days. Save a print to keep it for good.'); expect(shelfLine(3, false)).toBe('This browser does not keep days. Save a print to keep it.'); });
test('the mark is seen while a hint speaks of it', () => { expect(markSeen('play', 60, 0, true)).toBe(true); expect(markSeen('play', 60, 0, false)).toBe(false); });
test('how to ride: every device hears how to lean, get low, gain speed, catch a wave and end the day; a mouse player hears of the keys', () => {
  for (const d of ['keys', 'mouse', 'touch', 'pad'] as const) { const t = handsTable(d, (id) => `hand ${id}`, (job) => `key ${job}`, 'Up arrow or W, down arrow or S', 'Space', true), names = t.map(([n]) => n); for (const n of ['Get low', 'Gain speed', 'Catch a wave', 'End the day', 'Menu']) expect(names, d).toContain(n); expect(names.some((n) => n.startsWith('Lean')), d).toBe(true); expect(t.every(([, how]) => how.length > 0 && !/!/.test(how))).toBe(true); expect(names.includes('Full screen')).toBe(d === 'keys' || d === 'mouse'); }
});
test('how to ride names the key that grabs: with keys and mouse S and the down arrow flip her in the air', () => {
  const air = (d: 'keys' | 'mouse' | 'touch' | 'pad', grab: string): string => handsTable(d, () => '', () => '', '', grab).find(([n]) => n === 'In the air')![1];
  for (const d of ['keys', 'mouse'] as const) { expect(air(d, 'Space')).toBe('Lean to spin, hold Space or a mouse button to grab'); expect(air(d, 'K')).toContain('hold K or'); expect(air(d, '')).toBe('Lean to spin, stay low to grab'); } for (const d of ['touch', 'pad'] as const) expect(air(d, 'Space')).toBe('Lean to spin, stay low to grab');
});
test('the quiet lines of the menu are one short sentence or two', () => { for (const w of [TELLS.hold, TELLS.shelf, ...Object.values(TELLS.board), ...Object.values(TELLS.lens), ...Object.values(TELLS.low)]) { expect(w.split(' ').length).toBeLessThanOrEqual(11); expect(w).toMatch(/^[A-Z][^!]*\.$/); } });
test('the mark: on the title, 6 s into play, and 4 s after 3 s of quiet', () => { expect(markSeen('title', 99, 99)).toBe(true); expect(markSeen('play', 5.9, 0)).toBe(true); expect([2.9, 3, 6.9, 7].map((idle) => markSeen('play', 60, idle))).toEqual([false, true, true, false]); expect(markSeen('watch', 1, 4)).toBe(false); });
test('sound counts as off when it is muted or turned down', () => { expect([usual(), { ...usual(), muted: true }, { ...usual(), all: 0 }].map(silent)).toEqual([false, true, true]); });
