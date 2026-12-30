// Riding a breaking wave: design/gdd/riding.md, acceptance criteria 1 to 4.
import { describe, expect, test } from 'vitest';
import { onWave, pumper, trial, turner } from '../../helpers/ride.ts';

const sec = (speed: number, hollow: number, secs = 45): { secs: number; speed: number; hollow: number }[] => [{ secs, speed, hollow }];

describe('hands off', () => {
  test.each([8, 9.5, 11, 12].flatMap((speed) => [4, 12, 20, 35].map((ahead) => [speed, ahead] as const)))('a curl of %d m/s that is %d m behind carries her', (speed, ahead) => {
    const t = trial(sec(speed, 0.2)); onWave(t, ahead, -4, 9, 0.2); t.run(3); expect(t.board.mode).toBe('ride'); expect(t.board.o.st.amp).toBeGreaterThan(0.3); t.run(12);
    expect(t.log.filter((l) => l.e === 'fall')).toHaveLength(0); expect(t.board.d).toBeGreaterThan(1); expect(t.board.d).toBeLessThan(19); expect(t.board.s).toBeGreaterThan(-9); expect(t.board.s).toBeLessThan(0.5);
  });
});

describe('the tube', () => {
  test.each([[9.5, 1], [10.5, 1], [12, 1], [10.5, -1]] as const)('low and still on a curl of %d m/s (way %d) gets her covered and keeps her there', (speed, way) => {
    const t = trial(sec(speed, 1), way); onWave(t, 8, -3.6, speed + 1, 0.2); let first = -1, deep = 99, near = -99;
    t.run(14, (b, h, at) => { h.low = true; if (b.cover > 0.5 && first < 0) first = at; if (first > 0 && at > first + 2.5) { deep = Math.min(deep, b.d); near = Math.max(near, b.d); } });
    expect(first).toBeGreaterThan(0); expect(first).toBeLessThan(4); expect(t.log.filter((l) => l.e === 'fall')).toHaveLength(0); expect(deep).toBeGreaterThan(-9); expect(near).toBeLessThan(-1.5);
  });
  test.each([9.5, 10.5, 12])('standing up lets her out again (%d m/s)', (speed) => {
    const t = trial(sec(speed, 1)); onWave(t, 8, -3.6, speed + 1, 0.2); t.run(7, (_b, h) => { h.low = true; }); expect(t.board.cover).toBeGreaterThan(0.5); let out = -1; const from = t.t;
    t.run(6, (b, h, at) => { h.low = false; if (b.cover < 0.4 && out < 0) out = at - from; }); expect(out).toBeGreaterThan(0.2); expect(out).toBeLessThan(5); expect(t.log.filter((l) => l.e === 'fall')).toHaveLength(0);
  });
});

/** The first turn that starts at the bottom: seconds from there to the lip, and what it paid. */
function bottomTurn(way: number): { lip: number; won: number; air: number } {
  const t = trial(sec(9.5, 0.2), way), think = turner(way); onWave(t, 12); let began = -1, lip = -1, won = 0;
  t.run(7, (b, h, at) => { think(b, h, at); if (began < 0 && b.s < -6.2) began = at; if (began > 0 && lip < 0 && b.s > -0.5) { lip = at - began; won = b.won; } });
  return { lip, won, air: t.log.filter((l) => l.e === 'launch').length };
}
describe('the load rule', () => {
  test.each([1, -1])('a bottom turn pays (way %d)', (way) => { const r = bottomTurn(way); expect(r.lip).toBeGreaterThan(0.9); expect(r.lip).toBeLessThan(2.1); expect(r.won).toBeGreaterThan(2.4); expect(r.air).toBeGreaterThan(0); });
  test('standing up out of a turn on flat water pays about as much as a small pump', () => { const t = trial([]); t.board.place(0, 0, -45, 9); t.sea.swellAt = () => 0; t.run(0.6, (_b, h) => { h.low = true; h.lean = 0.6; }); t.run(0.6, (_b, h) => { h.low = false; }); expect(t.board.won).toBeGreaterThan(1.5); expect(t.board.won).toBeLessThan(4.5); });
  test('small pumps are worth it', () => {
    const mean = (pump: boolean): number => { const t = trial(sec(11, 0.2)), think = pumper(1); onWave(t, 14, -4, 11, 0.1); let sum = 0, n = 0; t.run(16, (b, h, at) => { if (pump) think(b, h, at); if (at > 2) { sum += b.speed; n++; } }); return sum / n; };
    const a = mean(false), b = mean(true); expect(b - a).toBeGreaterThan(0.5);
  });
});
