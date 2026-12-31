import { describe, expect, test } from 'vitest';
import { SIZE } from '../../../src/sea/field.ts';
import { away, heightOf, HILLS, island, rockOf, sandOf, type Look } from '../../../src/world/terrain.ts';

const SAND = { name: 'Sand', island: 'Isle', x: 400, z: 370, wide: 56, yaw: -Math.PI / 2, rx: 0, rz: 0 }, LOOKS = Object.keys(HILLS) as Look[];
const everywhere = (f: (x: number, z: number) => void): void => { for (let x = 200; x <= 600; x += 5) for (let z = 300; z <= 700; z += 5) f(x, z); };

describe('the land', () => {
  test.each(LOOKS)('%s stands as high as it says and has no steps', (look) => {
    const i = island(3, 'Isle', look, 400, 500, 1); let top = -99, step = 0; everywhere((x, z) => { const h = heightOf(i, x, z); expect(Number.isFinite(h)).toBe(true); top = Math.max(top, h); if (h > 0) step = Math.max(step, Math.abs(heightOf(i, x + 0.25, z) - h) / 0.25); });
    expect(top).toBeGreaterThan(i.height * 0.8); expect(top).toBeLessThan(i.height * 1.25); expect(step).toBeLessThan(60); // cliffs, not jumps
  });
  test('water, rock and ground agree about the shore', () => {
    const i = island(5, 'Isle', 'green', 400, 500, 1), o = { d: 99, x: 0, z: 0 }; everywhere((x, z) => { o.d = 99; rockOf(i, x, z, o); const h = heightOf(i, x, z); if (o.d < -1) expect(h).toBeGreaterThan(0); if (o.d > 1) expect(h).toBeLessThan(0); if (o.d > 1 && o.d < 40) expect(away(i, x, z)).toBeCloseTo(o.d, 3); });
  });
  test('the way out of the rock leads out', () => { const i = island(5, 'Isle', 'head', 400, 500, -1), o = { d: 99, x: 0, z: 0 }; rockOf(i, 420, 512, o); expect(o.d).toBeLessThan(0); const was = o.d, x = 420 + o.x * 8, z = 512 + o.z * 8; o.d = 99; rockOf(i, x, z, o); expect(o.d).toBeGreaterThan(was + 5); });
  test('sand is flat enough to ride onto, and nothing there is rock', () => {
    const i = island(1, 'Isle', 'green', 400, 500, 1, SAND), o = { d: 99, x: 0, z: 0 };
    for (let u = -24; u <= 24; u += 4) for (let v = -20; v <= 30; v += 2) { const h = heightOf(i, 400 + u, 370 + v), up = heightOf(i, 400 + u, 370 + v + 0.5); o.d = 99; rockOf(i, 400 + u, 370 + v, o); expect(o.d).toBeGreaterThan(20); expect(Math.abs(up - h) / 0.5).toBeLessThan(0.16); if (v < -1) expect(h).toBeLessThan(0); if (v > 1) expect(h).toBeGreaterThan(0); }
  });
  test('the board and the painter agree what is sand: a cay all round, any other island only at its beach', () => {
    for (const look of LOOKS) { const i = island(4, 'Isle', look, 400, 500, 1), o = { d: 99, x: 0, z: 0, soft: false }; let seen = 0; everywhere((x, z) => { o.d = 99; rockOf(i, x, z, o); if (Math.abs(o.d) > 3) return; seen++; expect(o.soft).toBe(sandOf(i, 0, heightOf(i, x, z)) > 0.5); expect(o.soft).toBe(look === 'cay'); }); expect(seen).toBeGreaterThan(5); }
    expect(sandOf(island(4, 'Isle', 'green', 0, 0), 1, 0)).toBe(1); expect(sandOf(island(4, 'Isle', 'cay', 0, 0), 0, 6)).toBe(0);
  });
  test('a mirror image is a mirror image, one sea further on is the same place', () => { const a = island(2, 'Isle', 'sisters', 0, 0, 1), b = island(2, 'Isle', 'sisters', 0, 0, -1); for (let x = -50; x < 50; x += 3.7) for (let z = -20; z < 20; z += 3.1) { expect(heightOf(b, -x, z)).toBeCloseTo(heightOf(a, x, z), 6); expect(heightOf(a, x + SIZE, z - SIZE)).toBeCloseTo(heightOf(a, x, z), 6); } });
  test('one can ride through the Eye', () => { const i = island(2, 'Isle', 'eye', 0, 0, 1), o = { d: 99, x: 0, z: 0 }; for (let z = -30; z <= 30; z++) { o.d = 99; rockOf(i, 0, z, o); expect(o.d).toBeGreaterThan(4.5); } });
});
