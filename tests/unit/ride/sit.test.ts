// Whoever sits still keeps the light: design/gdd/riding.md, rule 14 and criterion 11.
import { describe, expect, test } from 'vitest';
import ride from '../../../data/ride.json' with { type: 'json' };
import { Ashore } from '../../../src/beach/ashore.ts';
import { wrapAngle } from '../../../src/core/math.ts';
import { Game } from '../../../src/game/game.ts';
import { Host } from '../../../src/game/host.ts';
import type { Around, Board, Hands } from '../../../src/ride/board.ts';
import { SEA } from '../../../src/world/layout.ts';
import { onWave, trial, type Trial } from '../../helpers/ride.ts';

const S = ride.sit, RAD = Math.PI / 180;
/** Flat water and somebody who may sit down, gliding along `a`. */
function calm(around: Partial<Around> = {}, a = 0, x = 0): Trial { const t = trial([], 1, 0.95, 60, around), b = t.board; t.sea.swellAt = () => 0; t.sea.chop = () => 0; b.place(x, 0, -45, 6); b.nose.x = Math.cos(a); b.nose.z = Math.sin(a); b.u = { x: Math.cos(a) * 6, y: 0, z: Math.sin(a) * 6 }; b.rests = true; return t; }
/** The real sea with nobody's hands on the board. */
function quiet(): Game { const g = new Game(SEA, 7); g.ghostly = false; g.flow.go('play'); return g; }
/** She sits at (x, z) on the reef called `name`, `along` metres down its edge and `off` metres outside the curl's way. */
function onReef(name: string, along = 40, off = 6): Game { const r = SEA.reefs.find((q) => q.name === name)!, side = r.right ? 1 : -1, g = quiet(); g.start(r.x + side * ((r.right ?? r.left)!.offset(along) + off), r.z - along, 0.5); g.board.rests = true; g.board.quiet = S.after; g.step(1 / 60); for (let i = 0; i < 60 * 15; i++) { (g.board as unknown as { since: number }).since = S.breath + 1; g.step(1 / 60); } return g; }

describe('sitting down', () => {
  test('hands off she glides for twenty seconds, then the board runs out and she sits', () => { const t = calm(), b = t.board; t.run(S.after - 0.2); expect(b.speed).toBeGreaterThan(5.3); expect(b.sitting).toBe(0); t.run(2.2); expect(b.speed).toBeCloseTo(ride.open.cruise - 2 * S.slow, 1); expect(b.sitting).toBe(0); t.run(ride.open.cruise / S.slow); expect(b.speed).toBe(0); expect(b.sitting).toBe(1); });
  test('a ride goes to its end first, three seconds later no wave takes her, and for ten she keeps her speed', () => { const t = trial([{ secs: 60, speed: 9, hollow: 0.2 }]), b = t.board; onWave(t, 10); b.rests = b.carried = true; t.run(S.after + 5); expect(b.speed).toBeGreaterThan(7); expect(b.o.st.amp).toBeGreaterThan(0.3); b.carried = false; t.run(S.free + 0.2); const V = b.speed; expect(V).toBeGreaterThan(7); t.run(S.breath - S.free - 0.4); expect(b.speed).toBe(V); expect(b.carried).toBe(false); t.run(22); expect(b.sitting).toBe(1); });
  test('the ghost never does, nor who holds low', () => {
    const g = new Game(SEA, 7); g.ghost.think = () => {}; g.flow.go('watch'); g.start(SEA.start.x, SEA.start.z, 0); for (let i = 0; i < 40 * 30; i++) { g.step(1 / 30); expect(g.board.sitting).toBe(0); }
    const t = calm(); t.run(S.after + 12, (_b, h) => { h.low = true; }); expect(t.board.sitting).toBe(0);
  });
  test('low that stays on by a choice in the menu is nobody\'s hand, but its change is', () => { const t = calm(), b = t.board, low = (on: boolean) => (_b: Board, h: Hands): void => { h.low = on; }; b.lowStays = true; t.run(S.after + 1 + ride.open.cruise / S.slow, low(true)); expect(b.sitting).toBe(1); expect(b.low).toBeLessThan(0.01); t.run(1, low(false)); expect(b.sitting).toBe(0); });
  test('the menu tells her which low that is', () => { const g = quiet(); g.step(1 / 60); expect(g.board.lowStays).toBe(false); g.settings.set('low', 'press'); g.step(1 / 60); expect(g.board.lowStays).toBe(true); g.settings.set('low', 'hold'); });
});

describe('not just anywhere', () => {
  test('rock stops her and she keeps off it', () => { const wall: Around['rock'] = (x, _z, o) => { o.d = 40 - x; o.x = -1; o.z = 0; }, t = calm({ rock: wall }, 0, 22), b = t.board; b.quiet = S.after; (b as unknown as { since: number }).since = S.breath + 1; let least = 99; t.run(40, (q) => { least = Math.min(least, 40 - q.p.x); }); expect(b.sitting).toBe(1); expect(least).toBeGreaterThan(7); expect(40 - b.p.x).toBeGreaterThan(10); });
  test('she does not sit where her feet would touch the sand', () => { const slope = (x: number): number => (x - 60) / 12, t = calm({ land: slope }, 0, 25), b = t.board; b.quiet = S.after; (b as unknown as { since: number }).since = S.breath + 1; let least = 99; t.run(40, (q) => { least = Math.min(least, -slope(q.p.x)); }); expect(b.sitting).toBe(1); expect(least).toBeGreaterThan(S.deep); expect(-slope(b.p.x)).toBeGreaterThan(S.deep * 1.5); });
  test('hands off, a rip takes her all the way out before she rests', () => { const t = calm({ rip: (_x, z, o) => { if (z < 400) o.z += 3.5; } }, Math.PI / 2), b = t.board; let secs = 0; while (b.p.z < 395 && secs < 90) { t.run(0.5); secs += 0.5; expect(b.sitting).toBe(0); expect(b.quiet).toBeLessThan(1); } expect(secs).toBeGreaterThan(S.after + 2); expect(secs).toBeLessThan(60); t.run(S.after + 12); expect(b.sitting).toBe(1); });
  test('a rip lets go of somebody who rests', () => { const t = calm({ rip: (_x, _z, o) => { o.z += 3.5; } }, Math.PI / 2), b = t.board; t.run(2); expect(b.v.z).toBeGreaterThan(8); b.quiet = S.after; t.run(23); expect(b.sitting).toBe(1); const { x, z } = b.p; t.run(10); expect(Math.hypot(b.p.x - x, b.p.z - z)).toBeLessThan(0.05); });
});

describe('up again', () => {
  const asks: readonly (readonly [string, (h: Hands) => void])[] = [['a lean', (h) => { h.lean = 0.6; }], ['low', (h) => { h.low = true; }], ['a flip', (h) => { h.flip = 1; }], ['any press', (h) => { h.press = true; }]];
  test.each(asks)('%s stands her up in 0.6 s and gives her speed back', (_name, ask) => { const t = calm(), b = t.board; t.run(S.after + 10); expect(b.sitting).toBe(1); let first = true; const think = (_b: Board, h: Hands): void => { if (first) ask(h); first = false; }; t.run(S.pose + 0.05, think); expect(b.sitting).toBe(0); t.run(1.9); expect(b.speed).toBeGreaterThan(5.4); expect(t.hands.press ?? false).toBe(false); });
  test('the hands steer from the first moment', () => { const t = calm(), b = t.board; t.run(S.after + 10); const way = (): number => Math.atan2(b.nose.z, b.nose.x), a = way(); t.run(0.3, (_b, h) => { h.lean = 1; }); expect(wrapAngle(way() - a)).toBeGreaterThan(20 * RAD); });
  test.each([0, 2, 4, 6, 8, 10])('out in the swell she stands up without a jolt, %d s later too', (later) => { const t = trial([]), b = t.board; b.place(0, 0, -45, 6); b.rests = true; t.run(S.after + 12 + later); expect(b.sitting).toBe(1); let far = 0, most = 0, least = 9, first = true, { x, y, z } = b.p; t.run(1.5, (q, h) => { h.press = first; first = false; far = Math.max(far, Math.hypot(q.p.x - x, q.p.y - y, q.p.z - z)); ({ x, y, z } = q.p); const n = (q as unknown as { n: number }).n / 9.81; most = Math.max(most, n); least = Math.min(least, n); }); expect(far).toBeLessThan(0.25); expect(most).toBeLessThan(1.4); expect(least).toBeGreaterThan(0.7); });
});

test.each(['The Shoulder', 'Organ Pipes', 'Lamplighter'])('where %s breaks, it goes over her: nothing moves, throws or carries her', (name) => {
  const g = onReef(name), { board: b, clock, world } = g, { x, z } = b.p, hour = clock.hour, yaw = Math.atan2(b.nose.z, b.nose.x); let far = 0, tall = 0, over = 0, longest = 0, fell = 0; b.on = (e) => { if (e === 'fall' || e === 'launch' || e === 'pop') fell++; }; expect(b.sitting).toBe(1);
  for (let i = 0; i < 45 * 60; i++) { g.step(1 / 60); const top = world.sea.heightAt(b.p.x, b.p.z); far = Math.max(far, Math.hypot(b.p.x - x, b.p.z - z)); tall = Math.max(tall, top); over = top - b.p.y > 0.4 ? over + 1 / 60 : 0; longest = Math.max(longest, over); expect(clock.pulled).toBe(false); expect(b.mode).toBe('ride'); }
  expect(tall).toBeGreaterThan(2.5); expect(over).toBe(0); expect(longest).toBeLessThan(1.6); expect(far).toBeLessThan(0.05); expect(fell).toBe(0); expect(b.speed).toBe(0); expect(clock.hour).toBe(hour); expect(Math.abs(wrapAngle(Math.atan2(b.nose.z, b.nose.x) - yaw))).toBeLessThan(1e-6); expect(b.o.st.amp).toBe(0);
}, 60_000);

test.each(['The Shoulder', 'Organ Pipes'])('woken while a wave of %s goes over her, she gets up behind it', (name) => {
  const g = onReef(name), { board: b, world, hands } = g, over = (): number => world.sea.heightAt(b.p.x, b.p.z) - b.p.y; for (let i = 0; i < 40 * 60 && over() < 1.5; i++) g.step(1 / 60); expect(over()).toBeGreaterThan(1.4); let fell = 0; b.on = (e) => { if (e === 'fall') fell++; };
  const way = (): number => Math.atan2(b.nose.z, b.nose.x), a = way(); hands.lean = 1; for (let i = 0; i < 18; i++) g.step(1 / 60); expect(over()).toBeGreaterThan(0.2); expect(Math.abs(wrapAngle(way() - a))).toBeGreaterThan(15 * RAD); hands.lean = 0; for (let i = 0; i < 21; i++) g.step(1 / 60); expect(b.sitting).toBe(0); for (let i = 0; i < 111; i++) g.step(1 / 60); expect(b.speed).toBeGreaterThan(5.4); expect(over()).toBeLessThan(0.1); expect(fell).toBe(0);
}, 60_000);

test('woken at any moment of a line she has her speed back in time, up the back of the swell too', () => {
  const late: number[] = []; for (let at = 0; at < 15; at += 1.5) {
    const g = onReef('Whistler'), b = g.board; for (let i = 0; i < at * 60; i++) g.step(1 / 60); g.hands.press = true; let t = 0; for (; t < 5 && (b.sitting > 0 || b.speed < 5.4); t += 1 / 60) g.step(1 / 60); late.push(t); expect(b.mode).toBe('ride');
  } expect(Math.max(...late)).toBeLessThan(2.6);
}, 60_000);

test('the eye beside her is as calm as she is', () => {
  const g = onReef('The Shoulder'), { lens: l } = g; let turn = 0, way = 0, rise = 0; for (let i = 0; i < 40 * 60; i++) { const y = l.yaw, p = l.pitch, e = { ...l.eye }; g.step(1 / 60); turn = Math.max(turn, Math.hypot(wrapAngle(l.yaw - y), l.pitch - p) * 60); way = Math.max(way, Math.hypot(l.eye.x - e.x, l.eye.z - e.z) * 60); rise = Math.max(rise, Math.abs(l.eye.y - e.y) * 60); }
  expect(turn / RAD).toBeLessThan(23) /* white water lifts her 3 m in a third of a second */; expect(way).toBeLessThan(0.5); expect(rise).toBeLessThan(5.5);
}, 60_000);

describe('minutes without a hand', () => {
  const starts: readonly (readonly [string, number, (g: Game) => void])[] = [['the first visit', 10, (g) => { new Host(g, { steering: true, rides: 0, keep: () => [], restore: () => {} }).begin(null, SEA.start); }], ...SEA.beaches.map((q) => [q.name, 2.5, (g: Game): void => g.start(q.x + 45 * Math.cos(q.yaw + 1), q.z + 45 * Math.sin(q.yaw + 1), q.yaw + 2)] as const)];
  test.each(starts)('from %s, %f of them: the ride she is on, and then the light stands still', (_name, min, begin) => {
    const g = quiet(), { board: b, clock, flow } = g; g.parts.push(new Ashore(g)); begin(g); let late = 0, was = clock.carried, falls = 0, hour = NaN, x = 0, z = 0; b.on = (e) => { if (e === 'fall') falls++; };
    for (let t = 0; t < min * 60; t += 0.1) { g.step(0.1); if (clock.carried && !was && t > S.after) late++; was = clock.carried; if (t < 90) { hour = clock.hour; ({ x, z } = b.p); } else { expect(b.speed).toBe(0); expect(clock.hour).toBe(hour); } }
    expect(late).toBe(0); expect(falls).toBe(0); expect(flow.stage).toBe('play'); expect(b.sitting).toBe(1); expect(Math.hypot(b.p.x - x, b.p.z - z)).toBeLessThan(0.5); expect(g.world.land(b.p.x, b.p.z)).toBeLessThan(-S.deep);
  }, 300_000);
});

test.each([[1098, 1212], [1090, 1212], [934, 1347]])('a crest that only spills lifts her: nobody watches her drown (%d, %d)', (x, z) => {
  const g = quiet(), b = g.board, own = b as unknown as { since: number }; g.start(x, z, 0.26, 360); b.rests = true; b.u = { x: 0, y: 0, z: 0 }; b.speed = 0; b.quiet = own.since = 99; let tall = 0, under = 0, longest = 0;
  for (let i = 0; i < 50 * 60; i++) { g.step(1 / 60); if (b.sitting < 1) continue; const top = g.world.sea.heightAt(b.p.x, b.p.z); tall = Math.max(tall, top); under = top - b.p.y > 0.3 ? under + 1 / 60 : 0; longest = Math.max(longest, under); }
  expect(tall).toBeGreaterThan(2); expect(longest).toBeLessThan(0.45);
});
