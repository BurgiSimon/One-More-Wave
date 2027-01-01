// Where the next wave comes from: design/gdd/sea-and-places.md, Formula 2.
import { describe, expect, test } from 'vitest';
import { makeRng } from '../../../src/core/rng.ts';
import { SIZE } from '../../../src/sea/field.ts';
import { SEA } from '../../../src/world/layout.ts';
import { World } from '../../../src/world/world.ts';

/** Many moments on open water, each with the place where she is told the next wave stands up. */
function* moments(n = 300, least = 0): Generator<{ w: World; x: number; z: number; to: { x: number; z: number } | null }> {
  const w = new World(SEA, 3), rnd = makeRng(5), rock = { d: 0, x: 0, z: 0 }; for (let k = 0; k < n; k++) { const x = rnd() * SIZE, z = rnd() * SIZE; w.sea.t = 200 + rnd() * 400; w.settle(x, z); w.rock(x, z, rock); if (rock.d < 20) continue; const to = { x: 0, z: 0 }; yield { w, x, z, to: w.next(x, z, least, to) ? to : null }; }
}
describe('the next wave', () => {
  test('there is one within half a minute nearly everywhere', () => { let all = 0, none = 0; for (const { to } of moments()) { all++; if (!to) none++; } expect(all).toBeGreaterThan(200); expect(none / all).toBeLessThan(0.12); });
  test('it comes toward her: its crest has not passed her yet, and it is no giant', () => {
    for (const { w, x, z, to } of moments()) if (to) { const m = w.meet(x, z, 8.5, 30, null, 0, false, 0)!, { sea } = w, now = sea.t; expect(m.reef.deep).toBeFalsy(); sea.t = now + m.t; let line = 0, least = 99; for (let k = -60; k < 120; k++) { const d = Math.abs(sea.crestZ(k, to.x) - to.z); if (d < least) { least = d; line = k; } } expect(least).toBeLessThan(12); sea.t = now; expect(sea.crestZ(line, x)).toBeGreaterThan(z); }
  });
  test('no land lies in the way', () => { for (const { w, x, z, to } of moments()) if (to) for (let i = 0; i <= 20; i++) expect(w.land(x + ((to.x - x) * i) / 20, z + ((to.z - z) * i) / 20)).toBeLessThan(0); });
  test('nor in the way of anybody who only asks for the soonest wave, as the ghost does: from all round every island', () => {
    const w = new World(SEA, 3), rock = { d: 0, x: 0, z: 0 }; let asked = 0, over = 0; for (const i of SEA.islands) for (const far of [30, 90]) for (let a = 0; a < 2 * Math.PI; a += Math.PI / 6) for (const t of [300, 307]) {
      const r = Math.max(i.rx, i.rz) + far, x = i.x + Math.cos(a) * r, z = i.z + Math.sin(a) * r; w.sea.t = t; w.settle(x, z); w.rock(x, z, rock); if (rock.d < 12 || w.land(x, z) > -1) continue; const m = w.meet(x, z, 8, 45, null, 20); if (!m) continue; asked++; for (let k = 1; k <= 80; k++) if (w.land(x + ((m.x - x) * k) / 80, z + ((m.z - z) * k) / 80) > 0) { over++; break; }
    } expect(asked).toBeGreaterThan(150); expect(over).toBe(0);
  });
  test('no sooner than she is told to wait', () => { for (const { w, x, z, to } of moments(150, 9)) if (to) expect(w.meet(x, z, 8.5, 30, null, 0, false, 9)!.t).toBeGreaterThanOrEqual(9); });
});
