// Everything that leaves the water lands: design/gdd/riding.md, criterion 7.
import { expect, test } from 'vitest';
import { makeRng } from '../../../src/core/rng.ts';
import { onWave, trial } from '../../helpers/ride.ts';

test('launches with random hands all land standing', () => {
  const rnd = makeRng(5), airs: number[] = []; let fell = 0, launches = 0;
  for (let k = 0; k < 60; k++) {
    const t = trial([{ secs: 40, speed: 9 + rnd() * 2, hollow: 0.2 }], rnd() < 0.5 ? 1 : -1); onWave(t, 6 + rnd() * 8, -2 - rnd() * 2, 11 + rnd() * 3, -0.5 - rnd() * 0.7); let next = 0;
    t.run(4, (b, h, at) => { if (b.mode === 'air') { if (at > next) { next = at + 0.3; h.lean = rnd() * 2 - 1; h.low = rnd() < 0.5; h.flip = rnd() < 0.2 ? (rnd() < 0.5 ? 1 : -1) : 0; } } else { h.lean = 0; h.low = false; } });
    let up = -1; for (const l of t.log) { if (l.e === 'launch') { launches++; up = l.t; } if (l.e === 'land' && up >= 0) { airs.push(l.t - up); up = -1; } if (l.e === 'fall') fell++; }
  }
  expect(launches).toBeGreaterThan(30); expect(airs.length).toBe(launches); expect(fell).toBe(0); expect(Math.min(...airs)).toBeGreaterThan(0.5); expect(Math.max(...airs)).toBeLessThan(2.1);
});
