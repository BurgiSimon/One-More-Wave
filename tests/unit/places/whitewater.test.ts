// The foam on rock, reckoned from the text of its paint: as clear near by as the foam on the water, calm from afar (N9).
import { expect, test } from 'vitest';
import { smooth } from '../../../src/core/math.ts';
import { Shared } from '../../../src/gfx/shared.ts';
import { solid } from '../../../src/places/paint.ts';

const paint = solid(new Shared(), {}).fragmentShader, sum = (name: string): string => new RegExp(`\\b${name} = ([^;]*?)(?:;|, [a-z]+1? = )`).exec(paint)![1]!;
const run = (text: string, given: Record<string, number>): number => (new Function('smoothstep', ...Object.keys(given), `return ${text};`) as (...v: unknown[]) => number)(smooth, ...Object.values(given));
/** What stands in the paint for a place `far` metres off, on rock. */ const at = (far: number): Record<string, number> => { const px = far * 0.0013; return { px, sandy: 0, near1: run(sum('near1'), { px, sandy: 0 }), mid: 0.5, fine: 0.5, thick: 0.1, high1: 1, tide: 0 }; };
/** Over how many points of a picture 360 high the white fades out, from nine tenths to one, `white(h)` going down with the height. */ const fades = (far: number, white: (h: number) => number): number => { let top = 0, low = 0; for (let h = -1; h < 4; h += 0.002) { const w = white(h); if (w > 0.9) low = h; if (w > 0.1) top = h; } return (top - low) / (far * 2 * Math.tan(Math.PI / 8) / 360); };
const line = (far: number) => (h: number): number => run(sum('solid').replace('vTide.x', 'tide'), { ...at(far), h, grit: 0 }), torn = (far: number) => (h: number): number => run(sum('torn'), { ...at(far), up: (h - 0.1) / 0.8, grit: 0 });

test('from less than 5 m its edges are no wider than a few points of the picture, not out of focus', () => { for (const far of [3, 4.5]) { expect(fades(far, line(far)), `the line, ${far} m`).toBeLessThan(4); expect(fades(far, torn(far)), `the torn edge, ${far} m`).toBeLessThan(10); } });
test('the finest step of the tear is for near by only: from 14 m on nothing is added that could break into dots', () => { expect(at(4).near1).toBe(1); for (const far of [14, 30, 110]) expect(at(far).near1, `${far} m`).toBe(0); expect(sum('grit')).toMatch(/^near1 > 0\. \? \(noise\(q \* 13\./); /* a step is at least two points wide where it is still seen */ expect(1 / 13 / (14 * 0.0023)).toBeGreaterThan(2); });
test('foam that has only begun to climb grows from below, it does not hang on the rock as a grey veil', () => { expect(run(sum('torn'), { ...at(4), high1: 0, up: 0.1, mid: 0.8, fine: 0.8, grit: 0.3 })).toBe(0); });
