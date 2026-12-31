// From one wave to the next: design/gdd/riding.md, rule 8, criteria 14 and 15. Whoever does not know the sea looks after the wave that has gone.
import { describe, expect, test } from 'vitest';
import ride from '../../../data/ride.json' with { type: 'json' };
import { wrapAngle } from '../../../src/core/math.ts';
import type { Around, Board } from '../../../src/ride/board.ts';
import { onWave, trial, type Trial } from '../../helpers/ride.ts';

const W = ride.along, R = ride.round, RAD = Math.PI / 180, BEACH = -Math.PI / 2;
/** What is private of the board, for setting a scene. */
const inside = (b: Board): { since: number; own: boolean; rode: unknown } => b as unknown as { since: number; own: boolean; rode: unknown };
const heading = (b: Board): number => Math.atan2(b.nose.z, b.nose.x);
/** Flat water and somebody whose wave has just let go of her; the next one stands up at (0, 200), out at sea. */
function after(way: number, next: Around['next'] = (_x, _z, _least, out) => { out.x = 0; out.z = 200; return true; }): Trial {
  const t = trial([], 1, 0.95, 60, { next } as Partial<Around>), b = t.board; t.sea.swellAt = () => 0; t.sea.chop = () => 0; b.place(0, 0, -45, 8.5); b.nose.x = Math.cos(way); b.nose.z = Math.sin(way); b.u = { x: Math.cos(way) * 8.5, y: 0, z: Math.sin(way) * 8.5 }; b.rests = true; inside(b).own = false; inside(b).since = 0; return t;
}
/** She glides `behind` metres behind a standing crest, `ahead` metres before its curl, and looks at the beach. */
function back(behind: number, ahead: number, since = 30, way = 1): Trial {
  const t = trial([{ secs: 60, speed: 8.5, hollow: 0.2 }], way), b = t.board, k = [...t.sea.breaks].sort((p, q) => Math.max(p.zetaR, p.zetaL) - Math.max(q.zetaR, q.zetaL)).find((q) => (way > 0 ? q.zetaR : q.zetaL) > 5)!; b.place(way > 0 ? k.xr + ahead : k.xl - ahead, k.line, behind, 8.5, 1.4, way); b.rests = true; inside(b).own = true; inside(b).since = since; return t;
}
/** Seconds until she is on the front of the wave, 99 for never. */
function wait(t: Trial, secs = 12, lean = 0): number { for (let i = 0; i < secs * 10; i++) { t.run(0.1, (_b, h) => { h.lean = lean; }); const { st, r } = t.board.o; if (r < -1 && r > -13 && st.amp > 0.35 && st.near > -10 && st.near < 34) return i / 10; } return 99; }

describe('a wave has let go of her', () => {
  test.each([-90, -160, -20])('hands off the board comes round, calmly, to where the next one stands up (from %d degrees)', (deg) => { const t = after(deg * RAD), b = t.board; let most = 0; for (let i = 0; i < 60 * 7; i++) { const a = heading(b); t.run(1 / 60); most = Math.max(most, Math.abs(wrapAngle(heading(b) - a)) * 60); } expect(b.nose.z).toBeGreaterThan(0.95); expect(most).toBeGreaterThan(0.3); expect(most).toBeLessThan(R.turn * 1.05); });
  test('whoever leans has chosen a way of her own, and keeps it', () => { const t = after(BEACH), b = t.board; t.run(0.2, (_b, h) => { h.lean = 1; }); t.run(0.4, (_b, h) => { h.lean = 0; }); const a = heading(b); t.run(8); expect(Math.abs(wrapAngle(heading(b) - a)) / RAD).toBeLessThan(6); });
  test('somebody the hands of the game steer is left alone, and so is she when no wave comes', () => { const t = after(BEACH, () => false); t.run(6); expect(t.board.nose.z).toBeLessThan(-0.95); const g = after(BEACH); g.board.rests = false; inside(g.board).own = true; g.run(6); expect(g.board.nose.z).toBeLessThan(-0.95); });
  test('the first seconds after a ride it does not ask for a wave that would be there at once', () => { const asked: number[] = [], t = after(BEACH, (_x, _z, least, out) => { asked.push(least); out.x = 0; out.z = 200; return true; }); t.run(7); expect(asked[0]).toBeGreaterThan(R.calm - 0.1); expect(asked.at(-1)).toBe(0); expect(asked.length).toBeLessThanOrEqual(8); });
});

describe('Space held while the wave arrives', () => {
  /** At the foot of a wave, `ahead` metres before its curl, her nose `dive` radians down from its line; low for the first `low` seconds. */
  const meet = (way: number, size: number, ahead: number, dive: number, low: number, secs: number): Trial => { const t = trial([{ secs: 60, speed: 8.5, hollow: 0.2 }], way, size); onWave(t, ahead, -17, 8.5, dive); t.run(secs, (_b, h, now) => { h.low = now < low; }); return t; };
  test.each([1, -1].flatMap((way) => [0.7, 0.95].flatMap((size) => [20, 30].map((ahead) => [way, size, ahead] as const))))('does not lose it, wherever at the beach she looks (side %d, size %f, %d m from the curl)', (way, size, ahead) => {
    for (const dive of [1.3, 1.9]) for (const low of [0, 1.5]) { const { o } = meet(way, size, ahead, dive, low, 7).board; expect(o.r).toBeGreaterThan(-9); expect(o.st.near).toBeGreaterThan(0); expect(o.st.near).toBeLessThan(25); } // low for 1.5 s with the nose past straight in she ran off before every one of them
  });
  test('nose out to sea it is as before: standing, its foot turns her along; low, she keeps her way for a while', () => { expect(meet(1, 0.95, 25, -1.2, 0, 1).board.nose.z).toBeLessThan(-0.2); expect(meet(1, 0.95, 25, -1.2, 1, 1).board.nose.z).toBeGreaterThan(0.05); });
});

describe('behind a standing wave', () => {
  test.each([[10, 1], [20, 1], [30, 1], [20, -1]])('%d m behind its crest its water draws her over, to either side (%d)', (behind, way) => { expect(wait(back(behind, 25, 30, way))).toBeLessThan(9); });
  test('not in the first seconds after another ride: open water lies between two waves', () => { const t = back(20, 25, 0); for (let i = 0; i < (W.after - 0.5) * 10; i++) { t.run(0.1); expect(t.board.drawn).toBe(0); } });
  test('the wave that has just let go of her may take her back at once', () => { const t = back(12, 15, 0); t.run(1 / 60); inside(t.board).rode = t.board.o.st.brk; t.run(1 / 60); expect(t.board.drawn).toBeGreaterThan(0.5); });
  test('leaning away ends it, and whoever heads out to sea keeps her way', () => { const t = back(20, 25), b = t.board; t.run(2.4, (_b, h) => { const e = wrapAngle(Math.PI / 2 - heading(b)); h.lean = Math.abs(e) > 0.15 ? Math.sign(e) : 0; }); expect(b.drawn).toBeGreaterThan(0.5); const a = heading(b); t.run(2, (_b, h) => { h.lean = 0; }); expect(Math.abs(wrapAngle(heading(b) - a)) / RAD).toBeLessThan(12); expect(b.nose.z).toBeGreaterThan(0.9); });
  test('a giant draws nobody', () => { const t = back(20, 25); (t.reefs[0] as { deep?: boolean }).deep = true; for (let i = 0; i < 60; i++) { t.run(0.1); expect(t.board.drawn).toBe(0); } });
  test('nor does any wave the one who rides behind the title', () => { const t = back(20, 25); t.board.rests = false; t.run(2); expect(t.board.drawn).toBe(0); });
});
