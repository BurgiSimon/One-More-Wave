// White water right before the eye is drawn long when it flies past: accessibility-requirements.md, row 2. What is left of the flashing is counted by tools/probe/flash.mjs.
import { expect, test } from 'vitest';
import { smooth } from '../../../src/core/math.ts';
import { RUSH, Rush, rushed } from '../../../src/gfx/rush.ts';
import { FRAGMENT } from '../../../src/gfx/water.ts';

/** Lets the eye go `vx, vz` metres a second for `sec` seconds, `hz` pictures a second. */
const go = (r: Rush, from: [number, number], vx: number, vz: number, sec: number, hz = 60): [number, number] => { let [x, z] = from; for (let i = 0; i < sec * hz; i++) { x += vx / hz; z += vz / hz; r.step(x, z, 1 / hz); } return [x, z]; };

test('on a wave it is drawn long at every speed a curl has, and not where she drifts in the foam or lies still', () => {
  const r = (v: number): Rush => { const r = new Rush(); r.step(0, 0, 1 / 60); go(r, [0, 0], v, 0, 2); return r; };
  for (const v of [10, 14, 20]) { expect(r(v).way.z, `${v} m/s`).toBeGreaterThan(0.9); expect(r(v).way.w, `${v} m/s`).toBeCloseTo(v, 0); } for (const v of [0, 2, 5.5]) expect(r(v).way.z, `${v} m/s`).toBe(0);
});
test('a leap to another place draws nothing long, and a picture without time changes nothing', () => { expect(rushed(1, 300, 1 / 60)).toBe(0); expect(rushed(0.4, 0, 0)).toBe(0.4); });
test('it comes as fast with 30 pictures a second as with 120', () => { const at = [30, 120].map((hz) => { const r = new Rush(); go(r, [0, 0], 15, 0, 0.4, hz); return r.way.z; }); expect(Math.abs(at[0]! - at[1]!)).toBeLessThan(0.03); });
test('the streaks are fast in the water: a spot of it keeps its place in their picture while the eye goes by', () => {
  for (const [vx, vz] of [[14, -9], [-17, -10], [3, -12]] as const) { const r = new Rush(); let p = go(r, [500, 900], vx, vz, 2); const a = r.spot(p[0] + 4, p[1] + 3), q: [number, number] = [p[0] + 4, p[1] + 3]; p = go(r, p, vx, vz, 0.25); const b = r.spot(...q); for (const i of [0, 1]) { const off = Math.abs(a[i]! - b[i]!) % 64; expect(Math.min(off, 64 - off), `${vx}, ${vz}`).toBeLessThan(0.01); } }
});
test('and they lie along its way: what goes along with the eye sees them stand still across, and slow along', () => {
  const r = new Rush(); let p = go(r, [0, 0], -15, -10, 2); const a = r.spot(p[0] + 4, p[1] + 3); p = go(r, p, -15, -10, 0.5); const b = r.spot(p[0] + 4, p[1] + 3); expect(Math.abs(a[1] - b[1])).toBeLessThan(0.01); expect(Math.abs(a[0] - b[0])).toBeCloseTo(Math.hypot(15, 10) * 0.5 * RUSH.long, 1);
});
test('what goes along with the eye in the tube never leaps: not when the eye turns back, and not where the picture of the streaks begins anew', () => {
  for (const [turn, sec] of [[true, 4], [false, 90]] as const) { const r = new Rush(); let p = go(r, [500, 900], 15, -9, 2), was = r.at.z, most = 0; for (let i = 0; i < sec * 60; i++) { p = go(r, p, turn ? 15 * Math.cos(i / 40) : 15, -9, 1 / 60); most = Math.max(most, Math.abs(r.at.z - was)); was = r.at.z; } expect(most).toBeLessThan(15 / 60 * RUSH.long + 1e-6); }
});
test('when the eye turns, what is close to it slides only a little across', () => {
  const r = new Rush(); let p = go(r, [0, 0], -15, -10, 2), most = 0; for (let i = 0; i < 60; i++) { const q: [number, number] = [p[0] + 4, p[1] + 3], a = r.spot(...q); p = go(r, p, -15 + i * 0.25, -10, 1 / 60); const b = r.spot(...q), off = Math.abs(a[1] - b[1]) % 64; most = Math.max(most, Math.min(off, 64 - off)); } expect(most).toBeLessThan(0.2);
});
test('the torn lace has melted before the streaks are half there, or the two cross like threads in cloth; her own track keeps its lace', () => {
  const [, when, own] = /vec4 f1 = vec4\(\.5\)[^;]*; if \((rush < [^)]*)\)[^{]*\{[^}]*\} (vec4 g2 = [^;]*;)\s*if \(rush > \.004\)/.exec(FRAGMENT)!, [, melt, mixed] = /melt = ([^;]*); f1 = ([^;]*);/.exec(FRAGMENT)!, mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  const f1 = (f1: number, l1: number, rush: number): number => new Function('mix', 'vec4', 'f1', 'l1', 'rush', 'melt', `return ${mixed!};`)(mix, (v: number) => v, f1, l1, rush, new Function('smoothstep', 'rush', `return ${melt!};`)(smooth, rush)) as number;
  expect(own).toBe('vec4 g2 = f2, g3 = f3;'); // what her track keeps is taken before the streaks come, and the lace is always read for it
  const read = new Function('rush', 'fm', `return ${when!};`) as (rush: number, fm: { a: number }) => boolean; for (const rush of [0, 0.3, 1]) expect(read(rush, { a: 0.5 })).toBe(true);
  for (let rush = 0; rush <= 1; rush += 0.01) if (!read(rush, { a: 0 })) expect(f1(1, 0.3, rush), `lace that is not read at ${rush}`).toBeCloseTo(f1(0, 0.3, rush), 9); // it is left out only where nothing of it would show
  expect(f1(1, 0, 0)).toBe(1); /* a hole and solid foam differ by 1 */ for (const rush of [0.4, 0.6, 1]) expect(f1(1, 0.3, rush) - f1(0, 0.3, rush), `lace at ${rush}`).toBeLessThan(0.02); // it was .6 at .4, as strong as the streaks
  for (const rush of [0.1, 0.25, 0.4, 0.7]) expect(f1(0.5, 1, rush) - f1(0.5, 0, rush), `streaks at ${rush}`).toBeCloseTo(rush, 5);
});
