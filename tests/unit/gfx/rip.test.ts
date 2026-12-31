// The road out to sea, and the pale water over a reef, as the picture shows them (production/qa/findings-release-1.md, QA-05; design/accessibility-requirements.md, row 16).
import { describe, expect, test } from 'vitest';
import { mod, smooth } from '../../../src/core/math.ts';
import { SIZE } from '../../../src/sea/field.ts';
import { FRAGMENT, groundPicture } from '../../../src/gfx/water.ts';
import type { Rip } from '../../../src/world/layout.ts';

const CELL = 8, N = SIZE / CELL, TOOLS = { smoothstep: smooth, mix: (a: number, b: number, k: number): number => a + (b - a) * k };
/** What a sum in the paint comes to; `find` holds it in its first brackets. */
const sum = (find: RegExp, given: Record<string, unknown>): number => { const text = find.exec(FRAGMENT)?.[1]; expect(text, String(find)).toBeDefined(); const all = { ...TOOLS, ...given }; return (new Function(...Object.keys(all), `return ${text!};`) as (...v: unknown[]) => number)(...Object.values(all)); };

describe('a rip in the ground picture', () => {
  const wide = 24, rip: Rip = { path: [[2300, 700], [2300, 820], [2640, 820]], wide, speed: 3 }, map = groundPicture({ shallow: (x: number) => (x < 100 ? 1 : 0) } as never, [rip]);
  const at = (x: number, z: number, channel: number): number => map[(mod(Math.floor(z / CELL), N) * N + mod(Math.floor(x / CELL), N)) * 4 + channel]! / 255;
  test('is full in the middle, half at its edges and nothing as far out again', () => { for (const z of [740, 764, 788]) { expect(at(2300, z, 1)).toBeGreaterThan(0.8); for (const side of [-1, 1]) { const edge = (at(2300 + side * (wide / 2 - 4), z, 1) + at(2300 + side * (wide / 2 + 4), z, 1)) / 2; expect(edge).toBeGreaterThan(0.35); expect(edge).toBeLessThan(0.65); expect(at(2300 + side * (wide + 8), z, 1)).toBe(0); } } });
  test('says which way the water runs, and goes on over the seam of the sea', () => { const way = (x: number, z: number): [number, number] => [at(x, z, 2) * 2 - 1, at(x, z, 3) * 2 - 1]; const [ax, az] = way(2300, 740), [bx, bz] = way(2440, 820), [cx] = way(2540, 820); expect(ax).toBeCloseTo(0, 1); expect(az).toBeCloseTo(1, 1); expect(bx).toBeCloseTo(1, 1); expect(bz).toBeCloseTo(0, 1); expect(cx).toBeCloseTo(1, 1); expect(at(2540, 820, 1)).toBeGreaterThan(0.8); });
  test('fades in and out at its ends, and leaves the shallow ground alone', () => { expect(at(2300, 702, 1)).toBeLessThan(0.4); expect(at(2636, 820, 1)).toBeLessThan(0.4); expect(at(50, 300, 0)).toBe(1); expect(at(50, 300, 1)).toBe(0); expect(at(300, 300, 0)).toBe(0); });
});

describe('a rip in the paint', () => {
  const rip = (lane: number): number => sum(/rip = (smoothstep\(.*?, lane\))/, { lane }), rim = (lane: number): number => sum(/rim = (smoothstep\(.*?, lane\)) \* \(1\. - rip\)/, { lane }) * (1 - rip(lane));
  test('is water at least a fifth darker, by day and by night, and gives back less of the sky and hardly a glint', () => { for (const uNight of [0, 1]) expect(sum(/c \*= (1\. - mix\([^;]*? \* rip);/, { rip: 1, uNight })).toBeLessThan(0.8); expect(sum(/brow \* \.8\)\) \* (\(1\. - [\d.]+ \* rip\))/, { rip: 1 })).toBeLessThan(0.6); expect(sum(/smoothstep\(\.6, 3\.2, dist\) \* (\(1\. - [\d.]+ \* rip\))/, { rip: 1 })).toBeLessThan(0.15); });
  test('is calm in the middle and choppy along its edges, and leaves the sea beside it as it was', () => { const calm = (lane: number): number => sum(/calm \*= (1\. - [\d.]+ \* rip \+ [\d.]+ \* rim);/, { rip: rip(lane), rim: rim(lane) }); expect(calm(0.9)).toBeLessThan(0.35); expect(calm(0.4)).toBeGreaterThan(1.3); expect(calm(0.05)).toBe(1); });
});

test('under a low sun the bed of a reef makes the water lighter, not only greener; at noon and at night nothing is added', () => {
  const more = (y: number, uNight: number): number => sum(/pale \*= (smoothstep\(.*?\) \* \(1\. - uNight\));/, { uSunDir: { y }, uNight }); expect(more(0.14, 0)).toBeGreaterThan(0.9); expect(more(0.035, 0)).toBeGreaterThan(0.5); expect(more(0.9, 0)).toBe(0); expect(more(-0.3, 1)).toBe(0);
  const reach = (dist: number): number => sum(/c = mix\(c, over, (mix\(.*?\)) \* pale\);/, { dist }); expect(reach(80)).toBeGreaterThan(0.9); expect(reach(3)).toBeLessThan(0.5);
});
test('a rip is whole as far as she steers by it, and gone where it would be a ruled line under the horizon', () => { const near = (dist: number): number => sum(/near1 = \(1\. - rising\) \* (smoothstep\([^;/]*?\)) \/\*/, { dist }); expect(near(110)).toBe(1); expect(near(300)).toBe(0); });
