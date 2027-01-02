import { beforeEach, describe, expect, test } from 'vitest';
import { keepIn, type Box } from '../../../src/core/store.ts';
import { evening, Keeper, recall, type Evening } from '../../../src/game/keep.ts';
import { LONGEST } from '../../../src/print/samples.ts';

const box = (): Box & { writes: number } => { const m = new Map<string, string>(); return { writes: 0, getItem: (k) => m.get(k) ?? null, setItem(k, v) { this.writes++; m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; };
const E: Evening = { hour: 18.25, bearing: -1.2, x: 400, z: -90, rides: [{ way: 1, n: 3, data: 'AAAA' }] };

describe('the evening between visits', () => {
  let b = box(); beforeEach(() => { b = box(); keepIn(b); });
  test('comes back as it was', () => { expect(recall()).toBeNull(); new Keeper(() => E).now(); expect(recall()).toEqual(E); });
  test('a page opened for a check leaves it alone', () => { new Keeper(() => E).now(); const k = new Keeper(() => ({ ...E, hour: 3, rides: [] })); k.off = true; k.now(); expect(recall()).toEqual(E); });
  test('is written every ten seconds of moving light, and once when it comes to rest', () => { const k = new Keeper(() => E); for (let i = 0; i < 25 * 60; i++) k.step(1 / 60, 1); expect(b.writes).toBe(2); k.step(1 / 60, 0); expect(b.writes).toBe(3); for (let i = 0; i < 6000; i++) k.step(1 / 60, 0); expect(b.writes).toBe(3); });
  test('nonsense is refused, broken rides are dropped but the hour is kept', () => { expect(evening({ hour: 'late' })).toBeNull(); expect(evening({ ...E, hour: NaN })).toBeNull(); expect(evening({ ...E, rides: [{ way: 1 }] })).toEqual({ ...E, rides: [] }); });
  test('a ride longer than the game can write is not taken up again (SEC-011)', () => { const of = (letters: number): Evening => ({ ...E, rides: [{ way: 1, n: 3, data: 'A'.repeat(letters) }] }); expect(evening(of(LONGEST))).toEqual(of(LONGEST)); expect(evening(of(LONGEST + 4))).toEqual({ ...E, rides: [] }); });
});
