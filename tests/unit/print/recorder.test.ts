// What counts as a ride, and the shelf: design/gdd/beach-and-print.md, rules 5 and 7, criterion 8.
import { beforeEach, describe, expect, test } from 'vitest';
import { keepIn, type Box } from '../../../src/core/store.ts';
import type { Moment } from '../../../src/game/moment.ts';
import type { DayPrint } from '../../../src/print/print.ts';
import { Recorder } from '../../../src/print/recorder.ts';
import { AIR, FALL, LONGEST, pack, TUBE, turnsOf, unpack } from '../../../src/print/samples.ts';
import { Shelf } from '../../../src/print/shelf.ts';

/** A moment by hand: `at(t)` says what is different at time t. */
interface Say { v?: number; carried?: boolean; pulled?: boolean; mode?: 'ride' | 'air' | 'under'; cover?: number; line?: number; stage?: string; spun?: number; fall?: boolean; flip?: boolean }
const NOW = new Date(2026, 11, 30, 20, 0);
function play(r: Recorder, sec: number, at: (t: number) => Say, dt = 1 / 60): void {
  let x = 0; const board = { p: { x: 0, y: 1, z: 0 }, line: 5, mode: 'ride', rail: 0.4, cover: 0, spun: 0, o: { x: 0, sh: { c: 0, b: 1, a: 0 } } }, m = { board, sea: { point: (_x: number, z: number, o: { y: number }) => { o.y = z > -5 ? 4 : -1; } }, clock: { hour: 17, carried: false, pulled: false }, flow: { stage: 'play' }, events: [] as { e: string; v: number }[], dt };
  for (let t = 0; t < sec; t += dt) { const s = at(t); x += (s.v ?? 9) * dt; board.p.x = board.o.x = x; board.mode = s.mode ?? 'ride'; board.cover = s.cover ?? 0; board.line = s.line ?? 5; board.spun = s.spun ?? 0; m.clock.carried = s.carried ?? true; m.clock.pulled = s.pulled ?? m.clock.carried; m.clock.hour = 17 + t / 60; m.flow.stage = s.stage ?? 'play'; m.events.length = 0; if (s.fall) m.events.push({ e: 'fall', v: 0 }); if (s.flip) m.events.push({ e: 'flip', v: 1 }); r.update(m as unknown as Moment); }
}
const end = (r: Recorder): DayPrint | null => r.end('Gull Island', NOW), samples = (d: DayPrint | null, i = 0): ReturnType<typeof unpack> => unpack(d!.rides[i]!.data);

describe('a ride', () => {
  test('is kept from 3 s and 25 m', () => { const r = new Recorder(); play(r, 10, (t) => ({ carried: t > 1 && t < 3.6 })); expect(end(r)).toBeNull(); play(r, 10, (t) => ({ carried: t > 1 && t < 5, v: 5 })); expect(end(r)).toBeNull(); play(r, 10, (t) => ({ carried: t > 1 && t < 5 })); const d = end(r)!; expect(d.rides).toHaveLength(1); expect(d.date).toBe('2026-12-30'); expect(d.rides[0]!.way).toBe(1); expect(samples(d).at(-1)!.a).toBeCloseTo(36, 0); });
  test('to -x grows the same way on paper', () => { const r = new Recorder(); play(r, 6, () => ({ v: -9 })); const d = end(r); expect(d!.rides[0]!.way).toBe(-1); expect(samples(d)[0]!.a).toBe(0); expect(samples(d).at(-1)!.a).toBeGreaterThan(50); });
  test('another line of swell is another ride', () => { const r = new Recorder(); play(r, 12, (t) => ({ line: t < 6 ? 5 : 6 })); expect(end(r)!.rides).toHaveLength(2); });
  test('leaves out the end that no wave carried', () => { const r = new Recorder(); play(r, 8, (t) => ({ carried: t < 6.5, pulled: t < 5 })); expect(samples(end(r)).at(-1)!.a).toBeCloseTo(45, 0); });
  test('remembers tube, air, turns and fall', () => { const r = new Recorder(); play(r, 10, (t) => ({ cover: t > 1 && t < 3 ? 1 : 0, mode: t > 5 && t < 6 ? 'air' : t >= 9 ? 'under' : 'ride', spun: t > 5 && t < 6 ? (t - 5) * 6.6 : 0, flip: Math.abs(t - 5.2) < 0.008, carried: t < 9, fall: t >= 9 && t < 9.017 })); const list = samples(end(r)); expect(list.some((s) => s.flags & TUBE)).toBe(true); expect(Math.max(...list.filter((s) => s.flags & AIR).map((s) => turnsOf(s.flags)))).toBe(2); expect(list.at(-1)!.flags & FALL).toBe(FALL); });
  test('nothing is written while nobody steers', () => { const r = new Recorder(); play(r, 10, () => ({ stage: 'watch' })); expect(r.rides).toBe(0); expect(end(r)).toBeNull(); });
  test('ten pictures a second draw the same ride', () => { const n = [1 / 60, 0.1].map((dt) => { const r = new Recorder(); play(r, 20, () => ({}), dt); return samples(end(r)).at(-1)!.a; }); expect(Math.abs(n[0]! - n[1]!)).toBeLessThan(1); });
  test('five minutes on one wave still fit', () => { const r = new Recorder(); play(r, 300, () => ({})); expect(samples(end(r)).at(-1)!.a).toBeGreaterThan(2600); });
});
test('of 25 rides the shortest goes, never the first or the last', () => { const r = new Recorder(); for (let i = 0; i < 26; i++) play(r, 12, (t) => ({ carried: t < (i === 0 ? 4 : i === 9 ? 5 : i === 14 ? 6 : 8 + (i % 3)) })); const d = end(r)!; expect(d.rides).toHaveLength(24); const long = d.rides.map((q) => unpack(q.data).at(-1)!.a); expect(long[0]).toBeLessThan(40); expect(Math.min(...long.slice(1))).toBeGreaterThan(60); expect(end(r)).toBeNull(); });

describe('the shelf', () => {
  let kept: Map<string, string>, room = Infinity; const box: Box = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { if (v.length > room) throw new Error('full'); kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } }; beforeEach(() => { kept = new Map(); room = Infinity; keepIn(box); });
  const day = (i: number, rides = 2): DayPrint => { const r = new Recorder(); for (let k = 0; k < rides; k++) play(r, 5 + (k % 4), (t) => ({ carried: t < 4 + (k % 4), v: 8 + i / 10 })); return { ...end(r)!, id: `day-${i}` }; };
  test('24 days of 24 rides survive a visit unchanged, within the storage', () => { const s = new Shelf(), all = Array.from({ length: 24 }, (_, i) => day(i, 24)); for (const d of all) expect(s.add(d)).toBe(true); expect(new Shelf().days()).toEqual([...all].reverse()); expect(kept.get('omw.shelf')!.length).toBeLessThan(2e6); });
  test('the 25th day pushes the oldest off, and one can be let go', () => { const s = new Shelf(); for (let i = 0; i < 25; i++) s.add(day(i, 1)); expect(s.days()).toHaveLength(24); expect(s.days()[0]!.id).toBe('day-24'); s.remove('day-24'); expect(new Shelf().days()[0]!.id).toBe('day-23'); });
  test('makes room when the browser is full, then goes on from memory', () => { const s = new Shelf(); for (let i = 0; i < 6; i++) s.add(day(i, 1)); room = kept.get('omw.shelf')!.length + 5; expect(s.add(day(9, 1))).toBe(true); expect(s.days()[0]!.id).toBe('day-9'); expect(s.days().length).toBeLessThan(7); expect(s.lasting).toBe(true); room = 10; expect(s.add(day(10, 1))).toBe(false); expect(s.days()[0]!.id).toBe('day-10'); expect(s.lasting).toBe(false); });
  test('two tabs share one shelf', () => { const a = new Shelf(), b = new Shelf(); a.add(day(1, 1)); b.add(day(2, 1)); b.add(day(3, 1)); a.add(day(4, 1)); const ids = [4, 3, 2, 1].map((i) => day(i, 1).id); expect(a.days().map((d) => d.id)).toEqual(ids); b.remove(ids[1]!); expect(a.days()).toHaveLength(3); });
  test('what makes no sense is left out', () => { const good = day(1, 1); kept.set('omw.shelf', JSON.stringify({ version: 1, value: [good, { id: 'x' }, { ...good, rides: [{ way: 3, data: 'A' }] }, 7] })); expect(new Shelf().days()).toEqual([good]); });
  test('a ride longer than the game can write is left out, the rest of its day stays: drawing it would stop the page (SEC-011)', () => { const good = day(1, 1), long = (letters: number): unknown => ({ ...good, id: `of ${letters}`, rides: [...good.rides, { way: 1, data: 'A'.repeat(letters) }] }); kept.set('omw.shelf', JSON.stringify({ version: 1, value: [long(LONGEST), long(LONGEST + 4)] })); expect(new Shelf().days().map((d) => d.rides.length)).toEqual([2, 1]); });
});

test('the rides of a visit go on in the next one', () => {
  const a = new Recorder(), line = { way: 1, n: 3, data: pack([0, 20, 45].map((v, i) => ({ a: v, h: 2, lip: 4, rail: 0.2, hour: 17.5 + i * 0.1, flags: 0 }))) }; a.restore([line, { way: -1, n: 1, data: '' }]);
  expect(a.rides).toBe(1); expect(a.keep()).toEqual([line]); const day = a.end('Gull Island', new Date(2026, 11, 30))!; expect(day.from).toBeCloseTo(17.5, 1); expect(day.to).toBeCloseTo(17.7, 1); expect(a.keep()).toEqual([]);
});
test('a damaged ride of the last visit is left out, the others stay', () => {
  const a = new Recorder(), good = { way: 1, n: 3, data: pack([0, 20, 45].map((v) => ({ a: v, h: 2, lip: 4, rail: 0.2, hour: 17.5, flags: 0 }))) } as const; a.restore([{ way: 1, n: 3, data: '%%%' }, good, { way: 1, n: 1, data: '' }]); expect(a.keep()).toEqual([good]);
});
describe('a page that closes in the middle of a ride', () => {
  /** What the next visit starts with when this one is written down now, as text like the browser keeps it. */
  const next = (r: Recorder): Recorder => { const n = new Recorder(); n.restore(JSON.parse(JSON.stringify(r.keep()))); return n; };
  test('keeps what was ridden so far, so that the day has its print', () => { const r = new Recorder(); play(r, 15, () => ({})); expect(r.rides).toBe(0); const d = end(next(r))!; expect(d.rides).toHaveLength(1); expect(samples(d).at(-1)!.a).toBeGreaterThan(120); expect(d.to).toBeGreaterThan(d.from); });
  test('but nothing too short to count, and not the end that no wave carried', () => { const r = new Recorder(), s = new Recorder(), q = new Recorder(); play(r, 2.5, () => ({})); expect(r.keep()).toEqual([]); play(s, 10, () => ({ v: 1 })); expect(s.keep()).toEqual([]); play(q, 6, (t) => ({ pulled: t < 5 })); expect(samples(end(next(q))).at(-1)!.a).toBeCloseTo(45, 0); });
  test('a ride that goes on is one ride, the same as if nobody had looked', () => {
    const how = (t: number): Say => ({ carried: t < 38, cover: t > 9 && t < 20 ? 1 : 0 }), quiet = new Recorder(), r = new Recorder(); let most = 0; play(quiet, 40, how); play(r, 40, (t) => { most = Math.max(most, r.keep().length); return how(t); }, 1 / 60); // the page hidden and shown again at every picture
    expect(most).toBe(1); expect(r.rides).toBe(1); expect(r.keep()).toHaveLength(1); expect(end(r)).toEqual(end(quiet)); expect(r.keep()).toEqual([]);
  });
  test('never more rides, and never longer ones, than a day keeps', () => { const r = new Recorder(); for (let i = 0; i < 24; i++) play(r, 12, (t) => ({ carried: t < 5 + (i % 5) })); play(r, 300, (t) => ({ v: 9 * Math.cos(t), cover: t % 7 < 2 ? 1 : 0 })); expect(r.rides).toBe(24); const kept = r.keep(); expect(kept).toHaveLength(24); expect(kept.at(-1)!.n).toBeLessThanOrEqual(320); expect(r.rides).toBe(24); });
});
