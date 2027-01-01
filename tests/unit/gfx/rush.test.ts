// White water right before the eye is drawn long when it flies past: accessibility-requirements.md, row 2. What is left of the flashing is counted by tools/probe/flash.mjs.
import { expect, test } from 'vitest';
import { RUSH, Rush, rushed } from '../../../src/gfx/rush.ts';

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
test('when the eye turns, what is close to it slides only a little across', () => {
  const r = new Rush(); let p = go(r, [0, 0], -15, -10, 2), most = 0; for (let i = 0; i < 60; i++) { const q: [number, number] = [p[0] + 4, p[1] + 3], a = r.spot(...q); p = go(r, p, -15 + i * 0.25, -10, 1 / 60); const b = r.spot(...q), off = Math.abs(a[1] - b[1]) % 64; most = Math.max(most, Math.min(off, 64 - off)); } expect(most).toBeLessThan(0.2);
});
