// The wave's cross-section for every phase, hollowness and size: docs/architecture/adr-0002-wave-surface.md.
import { expect, test } from 'vitest';
import { grown, readProfile, S_BACK, S_FRONT, uAtRest } from '../../../src/sea/profile.ts';

type P = readonly [number, number, number]; const N = 260, out = new Float64Array(3);
/** The skin of the water from the foot of the face over the lip to the back: place, height, and where it rests. */
const skin = (phase: number, hollow: number, amp: number): P[] => Array.from({ length: N + 1 }, (_, i) => { const s = S_FRONT + ((S_BACK - S_FRONT) * i) / N; readProfile(uAtRest(s / grown(amp, phase)), phase, hollow, out); return [s + out[0]! * amp, out[1]! * amp, s] as const; });
const turn = (a: P, b: P, c: P): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const cross = (a: P, b: P, c: P, d: P): boolean => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

test.each([0.45, 0.7, 0.95, 1.1])('the skin of a wave of size %d never runs through itself, but for the lip where it lands', (amp) => {
  for (let phase = 0; phase <= 7; phase += 0.25) for (let hollow = 0; hollow <= 1; hollow += 0.125) { const l = skin(phase, hollow, amp); for (let i = 0; i < N; i++) for (let j = i + 2; j < N; j++) if (cross(l[i]!, l[i + 1]!, l[j]!, l[j + 1]!)) expect([l[i]![2] < -3.5 && l[j]![2] > 2.5, phase, hollow]).toEqual([true, phase, hollow]); }
});
test('it is one line without gaps', () => {
  for (const amp of [0.45, 0.95]) for (let phase = 0; phase <= 7; phase += 0.25) for (let hollow = 0; hollow <= 1; hollow += 0.125) { const l = skin(phase, hollow, amp); for (let i = 0; i < N; i++) expect(Math.hypot(l[i + 1]![0] - l[i]![0], l[i + 1]![1] - l[i]![1])).toBeLessThan(0.7); }
});
