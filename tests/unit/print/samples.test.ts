// Rides as bytes: design/gdd/beach-and-print.md, rule 5, formula 2, criterion 4.
import { describe, expect, test } from 'vitest';
import { makeRng } from '../../../src/core/rng.ts';
import { flagsOf, hourBetween, pack, thin, turnsOf, unpack, type Sample } from '../../../src/print/samples.ts';

/** A lively ride of `sec` seconds: bottom turns and trims at 9 m/s, a tube, a leap. */
const ride = (sec: number, seed = 1): Sample[] => { const r = makeRng(seed), w = 0.9 + r(), tall = 1.6 + r(); let a = 0; return Array.from({ length: sec * 20 + 1 }, (_, i) => { const t = i / 20; a += 9 / 20; return { a, h: 2.6 + tall * Math.sin(t * w) + 0.3 * Math.sin(t * 2.7 * w), lip: 5 + 0.6 * Math.sin(t / 3), rail: Math.max(0, Math.sin(t * w + 2)) ** 2, hour: 17 + t / 60, flags: flagsOf(t > 5 && t < 9, t > 12 && t < 13.2, t > 12.6 ? 1 : 0) }; }); };
/** Metres from a spot to the nearest stretch of the path that spans it. */
const off = (s: Sample, path: readonly Sample[]): number => { let best = 99; for (let i = 1; i < path.length; i++) { const p = path[i - 1]!, q = path[i]!, dx = q.a - p.a, dy = q.h - p.h, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((s.a - p.a) * dx + (s.h - p.h) * dy) / l)); best = Math.min(best, Math.hypot(s.a - p.a - dx * t, s.h - p.h - dy * t)); } return best; };

describe('packing', () => {
  test('what comes back packs to the same text', () => { for (let k = 1; k < 6; k++) { const text = pack(ride(20, k)); expect(pack(unpack(text))).toBe(text); expect(unpack(pack(unpack(text)))).toEqual(unpack(text)); } });
  test('takes seven bytes a sample and keeps every value within its step', () => { const list = ride(10), back = unpack(pack(list)); expect(atob(pack(list)).length).toBe(list.length * 7); back.forEach((b, i) => { const s = list[i]!; expect(Math.abs(b.a - s.a)).toBeLessThan(0.0251); expect(Math.abs(b.h - s.h)).toBeLessThan(0.0251); expect(Math.abs(b.rail - s.rail)).toBeLessThan(0.002); expect(Math.abs(b.hour - s.hour)).toBeLessThan(0.048); expect(b.flags).toBe(s.flags); }); });
  test('holds what does not fit at the edge instead of turning over', () => { const [b] = unpack(pack([{ a: 9000, h: 40, lip: -2, rail: 3, hour: 23.99, flags: flagsOf(false, true, 40) }])); expect(b!.a).toBeCloseTo(3276.75); expect(b!.h).toBeCloseTo(12.75); expect(b!.lip).toBe(0); expect(b!.rail).toBe(1); expect(b!.hour).toBe(0); expect(turnsOf(b!.flags)).toBe(15); });
});
test('hours go over midnight the short way', () => { expect(hourBetween(23, 1, 0.5)).toBe(0); expect(hourBetween(1, 23, 0.25)).toBe(0.5); expect(hourBetween(17, 18, 0.5)).toBe(17.5); });
describe('thinning', () => {
  test.each([1, 2, 3, 4, 5, 6])('the path stays within 0.15 m of the raw one, 40 s in 200 samples (ride %d)', (k) => { const raw = ride(40, k), kept = unpack(pack(thin(raw, 0.105))); expect(kept.length).toBeLessThanOrEqual(200); let worst = 0; for (const s of raw) worst = Math.max(worst, off(s, kept)); expect(worst).toBeLessThanOrEqual(0.15); });
  test('keeps both ends and every change of flags', () => { const raw = ride(20), kept = thin(raw); expect(kept[0]).toBe(raw[0]); expect(kept.at(-1)).toBe(raw.at(-1)); const changes = (l: Sample[]): number => l.filter((s, i) => i && s.flags !== l[i - 1]!.flags).length; expect(changes(kept)).toBe(changes(raw)); });
  test('a very long ride is made coarser until it fits', () => { expect(thin(ride(160, 3), 0.12, 320).length).toBeLessThanOrEqual(320); });
  test('ends also when the changes of flags alone are too many', () => { const raw = ride(200).map((s, i) => ({ ...s, flags: Math.floor(i / 2) % 2 })), kept = thin(raw, 0.12, 100); expect(kept.length).toBeGreaterThan(100); expect(kept.length).toBeLessThanOrEqual(raw.length); });
  test('leaves the smallest rides alone', () => { expect(thin([])).toEqual([]); expect(thin(ride(20).slice(0, 2))).toHaveLength(2); });
});
