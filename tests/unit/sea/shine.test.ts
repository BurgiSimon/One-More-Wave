// The light on a wave never ends at an upright line (finding A2): the picture has its own distance to the curl, which goes out softly along the wave and in time where a curl loses its power.
import { expect, test } from 'vitest';
import { smooth } from '../../../src/core/math.ts';
import { Game } from '../../../src/game/game.ts';
import { CELERITY, GAP, Row } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';

const N = 201, STEP = 1.5, light = (d: number): number => 1 - 0.38 * smooth(18, 110, Math.abs(d)) /* as the shader has it for the crest */, tall = 0.5;
/** The hardest leap of that light over 1.5 m of a wave one can see, and from one picture to the next, over a minute of riding; and how often the sea's own numbers leap there. */
function leaps(seed: number): { along: number; time: number; turn: number; sea: number } {
  const g = new Game(SEA, seed), { sea } = g.world, r = new Row(N), o = { along: 0, time: 0, turn: 0, sea: 0 }, was = new Map<number, Float64Array>(); g.flow.go('watch');
  for (let i = 0; i < 60 * 150; i++) {
    g.step(1 / 60); if (i % 90 > 2) continue; const { p } = g.board; if (i % 90 === 0) { was.clear(); for (let c = 0; c < N; c++) r.x[c] = p.x + (c - N / 2) * STEP; } sea.place(r); const mid = Math.round((p.z + CELERITY * sea.t) / GAP);
    for (let k = mid - 1; k <= mid + 1; k++) { sea.row(r, k); const before = was.get(k), now = new Float64Array(N); let last = NaN; for (let c = 0; c < N; c++) { const v = now[c] = r.amp[c]! > tall ? light(r.shine[c]!) : NaN; if (Math.abs(v - last) > o.along) o.along = Math.abs(v - last); if (before && Math.abs(v - before[c]!) > o.time) o.time = Math.abs(v - before[c]!); if (c && r.amp[c]! > tall && r.amp[c - 1]! > tall) { o.turn = Math.max(o.turn, Math.abs(r.turn[c]! - r.turn[c - 1]!)); if (Math.abs(light(r.d[c]!) - light(r.d[c - 1]!)) > 0.2) o.sea++; } last = v; } was.set(k, now); }
  }
  return o;
}
test('it runs out along the wave over many metres and never goes on or off from one picture to the next, though the curl itself stops to count at once', () => {
  let sea = 0; for (const seed of [5, 11]) { const o = leaps(seed); expect(o.along).toBeLessThan(0.12); expect(o.time).toBeLessThan(0.05); expect(o.turn).toBeLessThan(0.9); sea += o.sea; } expect(sea).toBeGreaterThan(0); // else nothing was tried
});
test('near a curl in full power both are the numbers of the sea itself', () => {
  const g = new Game(SEA, 7), { sea } = g.world, r = new Row(61); g.startOnWave(SEA.start.x, SEA.start.z, 300, 1); g.step(1 / 60); const { o, p } = g.board; for (let c = 0; c < 61; c++) r.x[c] = p.x + c - 30; sea.place(r); sea.row(r, o.line); let same = 0;
  for (let c = 0; c < 61; c++) if (Math.abs(r.d[c]!) < 30 && r.power[c]! > 0.6 && Math.abs(r.half[c]! - 0.5) > 0.3 /* not halfway between its two curls */) { expect(r.shine[c]!).toBeCloseTo(r.d[c]!, 6); expect(r.turn[c]!).toBeCloseTo(r.side[c]!, 6); same++; } expect(same).toBeGreaterThan(15);
});
