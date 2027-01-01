import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { keepIn } from '../../../src/core/store.ts';
import { Game } from '../../../src/game/game.ts';
import { Host, type Diary } from '../../../src/game/host.ts';
import { recall, type Evening } from '../../../src/game/keep.ts';
import type { RideLine } from '../../../src/print/print.ts';
import type { Hands } from '../../../src/ride/board.ts';
import { SIZE } from '../../../src/sea/field.ts';
import { FIRST } from '../../../src/world/first.ts';
import { SEA } from '../../../src/world/layout.ts';

const LAST: Evening = { hour: 19.3, bearing: -1.2, x: 1000, z: 300, rides: [{ way: 1, n: 2, data: 'AAAA' }] };
class Book implements Diary { steering = true; list: readonly RideLine[] = []; get rides(): number { return this.list.length; } keep(): readonly RideLine[] { return this.list; } restore(rides: readonly RideLine[]): void { this.list = rides; } }
const make = (last: Evening | null = null): { game: Game; host: Host; book: Book } => { const game = new Game(FIRST, 7), book = new Book(), host = new Host(game, book); host.begin(last, FIRST.start); return { game, host, book }; };
const right = (h: Hands): void => { h.lean = 1; h.low = true; h.follow = 9; };

describe('the host', () => {
  beforeEach(() => { const m = new Map<string, string>(); keepIn({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }); }); afterEach(() => keepIn(null));
  test('the first visit begins on a wave that runs toward the light, the ghost riding, the light still', () => {
    const { game } = make(); expect(game.ghostly).toBe(true); expect(game.lens.mode).toBe('title'); expect(game.board.o.st.amp).toBeGreaterThan(0.35); expect(game.board.side).toBe(1);
    for (let i = 0; i < 240; i++) game.step(1 / 60); expect(game.clock.hour).toBe(17.15); expect(game.board.mode).not.toBe('under');
  });
  test('behind the first title she tries nothing: in trim on the open face, ahead of the curl, deck up, for the whole loop', () => {
    const game = new Game(SEA, 7), host = new Host(game, new Book()); host.begin(null, SEA.start); const b = game.board; for (let i = 0; i < 25 * 60; i++) { host.drive(1 / 60, () => {}); game.step(1 / 60); if (i < 240) continue; expect(b.mode).toBe('ride'); expect(b.low).toBeLessThan(0.05); expect(b.r).toBeGreaterThan(-4.5); expect(b.r).toBeLessThan(-1); expect(b.o.st.near).toBeGreaterThan(8); expect(Math.abs(b.lean)).toBeLessThan(0.45); }
  });
  test('the next visit goes on with the evening of the last one', () => { const { game, book, host } = make(LAST); expect(game.clock.hour).toBe(19.3); expect(game.clock.bearing).toBe(-1.2); expect(book.list).toHaveLength(1); expect(game.board.side).toBe(-1); expect(Math.hypot(game.board.p.x - 1000, game.board.p.z - 300)).toBeLessThan(700); expect(host.now().rides).toEqual(LAST.rides); });
  test('a later visit begins on a wave, but never on a giant, also where the evening ended before one', () => {
    let near = 0; for (const r of SEA.reefs) if (r.deep) for (const [dx, dz] of [[40, -60], [-40, -60], [60, -160], [-60, -160]] as const) for (const seed of [3, 7]) {
      const x = r.x + dx, z = r.z + dz, game = new Game(SEA, seed), host = new Host(game, new Book()); host.begin({ ...LAST, x, z }, SEA.start); const { st } = game.board.o; game.step(1 / 60); expect(st.brk, r.name).not.toBeNull(); expect(st.brk!.reef.deep, r.name).toBeFalsy(); expect(st.amp).toBeGreaterThan(0.35);
      if (Math.hypot(game.board.p.x - x, game.board.p.z - z) < 700) near++;
    } expect(near).toBe(5 * 4 * 2);
  });
  test('a place far out is the same place in the sea nearby', () => { const { game } = make({ ...LAST, x: 1000 + 60 * SIZE, z: 300 - 41 * SIZE }); expect(Math.hypot(game.board.p.x - 1000, game.board.p.z - 300)).toBeLessThan(700); });
  test('a press takes the board without a jump', () => {
    const { game, host } = make(); for (let i = 0; i < 60; i++) { host.drive(1 / 60, right); game.step(1 / 60); } const ghost = game.hands.lean, { x, z } = game.board.p, yaw = game.lens.yaw; game.flow.go('play'); expect(game.ghostly).toBe(false); host.drive(1 / 60, right); game.step(1 / 60);
    expect(Math.abs(game.hands.lean - ghost)).toBeLessThan(0.1); expect(Math.hypot(game.board.p.x - x, game.board.p.z - z)).toBeLessThan(0.5); expect(Math.abs(game.lens.yaw - yaw)).toBeLessThan(0.05); for (let i = 0; i < 40; i++) host.drive(1 / 60, right); expect(game.hands.lean).toBe(1); expect(game.hands.low).toBe(true);
  });
  test('nobody steers on the sand, and the way back steers itself', () => { const { game, host, book } = make(); game.flow.go('play'); for (let i = 0; i < 60; i++) host.drive(1 / 60, right); game.flow.go('beach'); game.flow.go('print'); host.drive(1 / 60, right); expect(game.hands.lean).toBe(0); game.flow.go('play'); book.steering = false; host.drive(1 / 60, right); expect(game.hands.lean).toBe(0); book.steering = true; host.drive(1 / 60, right); expect(game.hands.lean).toBe(1); });
  test('"Just watch" gives the board back to the ghost', () => { const { game } = make(); game.flow.go('play'); game.flow.go('watch'); expect(game.ghostly).toBe(true); });
  test('the menu, a hidden tab and a new stage write the evening down', () => { const { game } = make(); expect(recall()).toBeNull(); game.flow.go('play'); expect(recall()?.hour).toBe(17.15); game.clock.hour = 18; game.flow.cover('hidden'); expect(recall()?.hour).toBe(18); });
  test('board and lean strength reach the board at once', () => { const { game } = make(); game.settings.set('board', 'fish'); game.settings.set('lean', 'soft'); expect([game.board.kind, game.board.quick]).toEqual(['fish', 0.75]); });
  test('a picture that lasts no time, or runs backwards, harms nothing', () => {
    const { game, host } = make(); for (const dt of [0, 0, -0.01, 1 / 60, 0, NaN, 5, 1 / 60]) { host.drive(dt, right); game.step(dt); host.after(dt); } const { board: b, lens: l, clock: c } = game;
    for (const v of [b.p.x, b.p.y, b.p.z, b.v.x, b.speed, b.load, b.rail, b.lean, l.eye.x, l.eye.y, l.eye.z, l.yaw, l.pitch, l.fov, c.hour, game.t]) expect(Number.isFinite(v)).toBe(true);
  });
  test('a ride is written down at its end, also while the light is held', () => { const { game, host, book } = make(); game.settings.set('hold', true); game.flow.go('play'); book.list = LAST.rides; host.after(1 / 60); expect(recall()?.rides).toHaveLength(1); });
  test('hold and calm reach the clock and the lens at once', () => { const { game } = make(); game.settings.set('hold', true); game.settings.set('lens', 'calm'); expect([game.clock.hold, game.clock.calm, game.lens.calm]).toEqual([true, true, true]); });
  test('the first title rides its wave again and again: whenever a press comes in two minutes, she stands on a breaking face', () => {
    const game = new Game(SEA, 7), host = new Host(game, new Book()); let again = 0; host.onAgain = () => { again++; }; host.begin(null, SEA.start); const low: string[] = [];
    for (let i = 0; i < 120 * 60; i++) { host.drive(1 / 60, right); game.step(1 / 60); host.after(1 / 60); if (i % 60 === 0 && !(game.board.mode === 'ride' && game.board.o.st.amp >= 0.35)) low.push(`${i / 60}: ${game.board.mode} ${game.board.o.st.amp.toFixed(2)}`); }
    expect(low).toEqual([]); expect(again).toBe(4); game.flow.go('play'); for (let i = 0; i < 40; i++) host.after(1); expect(again).toBe(4); expect(game.ghost.mood).toBeGreaterThan(0.3);
  });
  test('a later visit and "Just watch" are never thrown back', () => { const { game, host } = make(LAST); let again = 0; host.onAgain = () => { again++; }; for (let i = 0; i < 40; i++) host.after(1); expect(again).toBe(0); expect(game.flow.stage).toBe('title'); const o = make(); o.host.onAgain = () => { again++; }; o.game.flow.go('watch'); for (let i = 0; i < 40; i++) o.host.after(1); expect(again).toBe(0); });
});
