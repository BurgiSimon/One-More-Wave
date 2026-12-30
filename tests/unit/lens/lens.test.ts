// The eye on a minute of the ghost's ride: accessibility-requirements.md row 1, art bible section 2.
import { beforeAll, describe, expect, test } from 'vitest';
import { wrapAngle } from '../../../src/core/math.ts';
import { makeRng } from '../../../src/core/rng.ts';
import { Game } from '../../../src/game/game.ts';
import { spot } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';

const DEG = 180 / Math.PI;
interface Ride { turn: number; low: number; high: number; lost: number; wet: number }
/** One minute with a calm or a lively lens. */
function ride(calm: boolean, aspect: number): Ride {
  const g = new Game(SEA, 7), l = g.lens, at = spot(), o: Ride = { turn: 0, low: 1e9, high: 0, lost: 0, wet: 0 }; l.calm = g.clock.calm = calm; l.aspect = aspect; g.flow.go('watch'); g.startOnWave(SEA.start.x, SEA.start.z, 240, 1); let yaw = 0;
  for (let i = 0; i < 3600; i++) {
    g.step(1 / 60); const b = g.board, dx = b.p.x - l.eye.x, dy = b.p.y + 0.8 - l.eye.y, dz = b.p.z - l.eye.z, half = Math.tan(l.fov / DEG / 2);
    if (i > 5) { o.turn = Math.max(o.turn, Math.abs(wrapAngle(l.yaw - yaw)) * DEG * 60); o.low = Math.min(o.low, l.fov); o.high = Math.max(o.high, l.fov); } yaw = l.yaw;
    if (Math.abs(wrapAngle(Math.atan2(dz, dx) - l.yaw)) > Math.atan(half * aspect) || Math.abs(Math.atan2(dy, Math.hypot(dx, dz)) - l.pitch) > Math.atan(half)) o.lost++;
    const h = g.world.sea.heightAt(l.eye.x, l.eye.z, at), roof = at.st.hollow > 0.25 && (at.st.phase > 1.5 || (at.st.phase > 1.35 && at.s > 6)) && at.st.phase < 4.75 && l.eye.z < at.sh.c + 1.5; if (l.under < 0.1 && !roof && l.eye.y < h) o.wet++; // under the lip the highest water is the roof
  }
  return o;
}
describe.each([['lying', 16 / 9], ['upright', 9 / 19.5]] as const)('the eye, screen %s', (_name, aspect) => {
  let calm: Ride, lively: Ride; beforeAll(() => { calm = ride(true, aspect); lively = ride(false, aspect); }, 240_000);
  test('calm: at most 40 degrees a second, and one field of view', () => { expect(calm.turn).toBeLessThanOrEqual(40.5); expect(calm.high - calm.low).toBeLessThan(0.01); });
  test('lively: never a whip', () => { expect(lively.turn).toBeLessThan(100); });
  test('she stays in the picture and the eye above the water', () => { for (const o of [calm, lively]) { expect(o.lost).toBeLessThan(36); expect(o.wet).toBe(0); } });
});

test('when she leaves a hollow wave over its back, the eye comes with her', () => {
  let left = 0; for (const [i, r] of SEA.reefs.entries()) for (const side of [1, -1]) {
    const g = new Game(SEA, 3), b = g.board; g.flow.go('play'); g.ghostly = false; if (!g.startOnWave(r.x, r.z, 260 + i, side)) continue; let far = 0;
    for (let f = 0; f < 14 * 60; f++) { const a = Math.atan2(b.nose.z, b.nose.x), e = wrapAngle(Math.PI / 2 - a); g.hands.low = f < 5 * 60; g.hands.lean = f < 5 * 60 ? 0 : Math.max(-1, Math.min(1, e * 2)); g.step(1 / 60); if (b.s > 12) left++; if (f > 5) far = Math.max(far, Math.hypot(g.lens.eye.x - b.p.x, g.lens.eye.z - b.p.z)); }
    expect(far, r.name).toBeLessThan(20);
  } expect(left).toBeGreaterThan(1000);
}, 240_000);

test('her whole board stays in the picture, over the water and in the foam', () => {
  const g = new Game(SEA, 7), l = g.lens, b = g.board; l.aspect = 16 / 9; g.flow.go('watch'); g.flow.go('play'); g.ghostly = false; g.startOnWave(SEA.start.x, SEA.start.z, 340); let cut = 0, tilt = 0, was = 0; const rnd = makeRng(11);
  for (let i = 0; i < 90 * 60; i++) {
    if (i % 40 === 0) { g.hands.lean = rnd() * 2 - 1; g.hands.low = rnd() < 0.33; } g.step(1 / 60); if (i > 5) tilt = Math.max(tilt, Math.abs(l.pitch - was) * DEG * 60); was = l.pitch; if (b.mode !== 'ride') continue; const half = Math.tan(l.fov / DEG / 2);
    for (const o of [-1, 1]) { const x = b.p.x + o * b.nose.x - l.eye.x, y = b.p.y + o * b.nose.y - 0.08 - l.eye.y, z = b.p.z + o * b.nose.z - l.eye.z, deep = x * Math.cos(l.yaw) + z * Math.sin(l.yaw); if (Math.tan(Math.atan2(y, deep) - l.pitch) < -half) { cut++; break; } }
  }
  expect(cut / 5400).toBeLessThan(0.004); expect(tilt).toBeLessThan(45);
});

test('on the title the picture stands still as long as the wave runs, so the sun stays in its letter', () => {
  const g = new Game(SEA, 7), l = g.lens, b = g.board; l.aspect = 16 / 9; l.mode = 'title'; g.ghost.mood = 0; g.startOnWave(SEA.start.x, SEA.start.z, 340, 1); let low = 1e9, high = -1e9, i = 0;
  for (; i < 25 * 60 && b.o.st.amp > 0.35; i++) { g.step(1 / 60); low = Math.min(low, l.yaw * DEG); high = Math.max(high, l.yaw * DEG); }
  expect(i).toBeGreaterThan(15 * 60); expect(high - low).toBeLessThan(1.5);
});
