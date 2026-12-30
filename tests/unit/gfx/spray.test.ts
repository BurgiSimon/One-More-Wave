// Water in the air: what is thrown lands, never overflows, and does not depend on the frame rate.
// Story: production/epics/spray/story-001-water-in-the-air.md. Numbers: data/spray.json.

import { describe, expect, test } from 'vitest';
import { FIRST } from '../../../src/world/first.ts';
import { Game } from '../../../src/game/game.ts';
import type { Moment, Splash } from '../../../src/game/moment.ts';
import type { RideEvent } from '../../../src/ride/board.ts';
import { Shared } from '../../../src/gfx/shared.ts';
import { Spray } from '../../../src/gfx/spray.ts';
import { airTime, along, GRAVITY, Pool, STRIDE, toss } from '../../../src/gfx/spray/pool.ts';
import { MIST_VERTEX } from '../../../src/gfx/spray/look.ts';
import { SPRAY, Tap, Thrower } from '../../../src/gfx/spray/thrower.ts';

/** A game on its first wave, with spray; `also` runs each picture before the spray sees the moment. */
function ride(size = 1, also: (m: Moment) => void = () => {}, seed = 11): { game: Game; spray: Spray; run: (seconds: number, hz: number) => void } {
  const game = new Game(FIRST, 7), spray = new Spray(new Shared(), seed, size); if (!game.startOnWave(300, 600, 300)) throw new Error('no wave to ride');
  game.parts.push({ update: also }, spray); return { game, spray, run: (seconds, hz) => { for (let i = 0; i < Math.round(seconds * hz); i++) game.step(1 / hz); } };
}
/** Every number that the graphics card is given is a number. */
const finite = (p: Pool): boolean => p.data.every(Number.isFinite);
const both = (s: Spray): Pool[] => [s.thrower.drops, s.thrower.mist];

describe('flight', () => {
  test('the closed sum agrees with small steps', () => {
    const drag = 0.8, sink = GRAVITY / drag; let y = 0, v = 7; const h = 1e-4; for (let i = 0; i < 9000; i++) { v += (-GRAVITY - drag * v) * h; y += v * h; }
    expect(along(7, -sink, drag, 0.9)).toBeCloseTo(y, 2);
  });
  test.each([[6, 0, 0.45], [6, 2, 1.6], [0, 3, 0.3], [-4, 1, 0.75], [12, 0.1, 0.4]])('thrown up at %d m/s from %d m it is on the water when its air time is over (drag %d)', (vy, height, drag) => {
    const sink = GRAVITY / drag, t = airTime(vy, height, drag, sink); expect(t).toBeGreaterThan(0); expect(height + along(vy, -sink, drag, t)).toBeCloseTo(0, 2);
  });
});

describe('the pool', () => {
  const one = (life = 1): ReturnType<typeof toss> => ({ ...toss(), x: 1000, y: 1, z: -500, vx: 2, vy: 3, vz: -7, life });
  test('refuses when it is full and takes again when something has landed', () => {
    const p = new Pool(50); let taken = 0; for (let i = 0; i < 80; i++) if (p.add(one(), 960, -512)) taken++; expect(taken).toBe(50); expect(p.refused).toBe(30); expect(p.load).toBe(1);
    p.step(1.01); expect(p.alive).toBe(0); expect(p.geometry.instanceCount).toBe(0); expect(p.add(one(), 960, -512)).toBe(true);
  });
  test('a jump of the origin moves nothing in the world', () => {
    const p = new Pool(4), a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }; p.add(one(), 960, -512); p.step(0.3); expect(p.where(0, 0, 4, a)).toBe(true); p.shift(64, -64); p.where(0, 0, 4, b);
    expect(b.x + 1024).toBeCloseTo(a.x + 960, 3); expect(b.z - 576).toBeCloseTo(a.z - 512, 3); expect(b.y).toBe(a.y);
  });
  test('its clock turns back without anything noticing', () => {
    const p = new Pool(4), a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }; p.step(127.95); p.add(one(), 960, -512); p.step(0.04); p.where(0, 0, 4, a); const was = p.now; p.step(0.02); expect(p.now).toBeLessThan(was); p.where(0, 0, 4, b);
    expect(p.alive).toBe(1); expect(b.x - a.x).toBeCloseTo(2 * 0.02, 2); p.step(1); expect(p.alive).toBe(0);
  });
  test('something born and gone between two pictures takes no place', () => { const p = new Pool(4); expect(p.add({ ...one(0.05), ago: 0.08 }, 0, 0)).toBe(false); expect(p.refused).toBe(0); });
});

describe('a source', () => {
  test.each([30, 60, 120, 144])('drips the same number at %d pictures a second', (hz) => { const t = new Tap(); let n = 0; for (let i = 0; i < hz * 10; i++) n += t.pour(37, 1 / hz); expect(Math.abs(n - 370)).toBeLessThanOrEqual(1); });
  test('knows when each fell inside a long step', () => { const t = new Tap(), n = t.pour(100, 0.1), ages = Array.from({ length: n }, (_, i) => t.ago(i)); expect(Math.max(...ages)).toBeLessThan(0.1); expect(Math.min(...ages)).toBeGreaterThanOrEqual(0); expect(new Set(ages.map((a) => a.toFixed(4))).size).toBe(n); });
});

describe('on a wave', () => {
  test('as much water flies at 30 as at 120 pictures a second', () => {
    // the board is steered in steps of its own, so both rides see nearly the same wave; her own spray is left out
    const seen = [30, 120].map((hz) => { const { spray, run } = ride(1, (m) => { m.events.length = 0; m.seat = { x: m.board.p.x, y: 0, z: m.board.p.z, yaw: 0, board: null }; }); run(3, hz); return both(spray).map((p) => p.thrown); });
    for (const i of [0, 1]) { expect(seen[0]![i]).toBeGreaterThan(60); expect(Math.abs(seen[0]![i]! / seen[1]![i]! - 1)).toBeLessThan(0.08); }
  }, 30_000);
  test('the fan off her rail is as thick at 30 as at 120, and grows with the turn', () => {
    const fan = (hz: number, rail: number): number => { const { game, spray } = ride(), m = game.moment, b = game.board; game.step(1 / 60); b.rail = rail; b.surge = 0; const was = spray.thrower.drops.thrown; for (let i = 0; i < hz / 2; i++) spray.rider.update(m, 1 / hz, 0.5); return spray.thrower.drops.thrown - was; };
    const slow = fan(30, 0.6), quick = fan(120, 0.6); expect(slow).toBeGreaterThan(60); expect(Math.abs(slow / quick - 1)).toBeLessThan(0.05); expect(fan(60, 0.3)).toBeLessThan(slow * 0.6); expect(fan(60, 0.02)).toBeLessThan(slow * 0.15);
  });
  test('a surge makes the fan bigger', () => {
    const size = (surge: number): { up: number; n: number } => { const { game, spray } = ride(), b = game.board, d = spray.thrower.drops; game.step(1 / 60); d.step(10); b.rail = 0.4; b.surge = surge; b.won = 5; const was = d.thrown; spray.rider.update(game.moment, 0.1, 1); let up = 0; for (let i = 0; i < d.size; i++) if (d.data[i * STRIDE + 3]! > d.now - 0.1 && d.data[i * STRIDE + 7]! > 0) up = Math.max(up, d.data[i * STRIDE + 5]!); return { up, n: d.thrown - was }; };
    const plain = size(0), won = size(1); expect(won.n).toBeGreaterThan(plain.n * 2.2); expect(won.up).toBeGreaterThan(plain.up * 1.1);
  });
  test('the fan flies to the side the board skids to', () => {
    const side = (s: number): number => { const { game, spray } = ride(), b = game.board, d = spray.thrower.drops; game.step(1 / 60); d.step(10); b.rail = 0.7; b.railSide = s; spray.rider.update(game.moment, 0.1, 1); const n = b.nose, u = b.up, r = { x: n.y * u.z - n.z * u.y, z: n.x * u.y - n.y * u.x }; let sum = 0, drops = 0; for (let i = 0; i < d.size; i++) if (d.data[i * STRIDE + 3]! > d.now - 0.1 && d.data[i * STRIDE + 7]! > 0) { sum += d.data[i * STRIDE + 4]! * r.x + d.data[i * STRIDE + 6]! * r.z; drops++; } expect(drops).toBeGreaterThan(20); return sum / drops; };
    const there = side(1), here = side(-1); // metres per second, each drop on average
    expect(there - here).toBeGreaterThan(2);
  });
  test('half a minute with every event, with splashes all around and with uneven pictures: no place too many, no broken number', () => {
    const all: RideEvent[] = ['offLip', 'launch', 'land', 'fall', 'hat', 'up', 'duck']; let k = 0, marks = 0; const splash = (m: Moment): Splash => ({ x: m.board.p.x + (k % 40) - 20, y: 0, z: m.board.p.z + (k % 17), size: 0.3 + (k % 5), up: 2 + (k % 6), mist: (k % 3) / 2 });
    const { game, spray } = ride(1, (m) => { k++; if (k % 11 === 0) m.events.push({ e: all[k % all.length]!, v: (k % 13) }); if (k % 5 === 0) m.splashes.push(splash(m)); }); game.moment.mark = () => { marks++; };
    const steps = [1 / 60, 0.1, 1 / 144, 0.034, 1 / 60, 0.0001]; for (let t = 0, i = 0; t < 30; i++) { const dt = steps[i % steps.length]!; game.step(dt); t += dt; for (const p of both(spray)) { expect(p.alive).toBeLessThanOrEqual(p.size); expect(p.geometry.instanceCount).toBeLessThanOrEqual(p.size); } }
    const o = { x: 0, y: 0, z: 0 }; expect(marks).toBe(0); /* who throws it leaves the foam, not the spray */ for (const p of both(spray)) { expect(finite(p)).toBe(true); for (let i = 0; i < p.size; i++) if (p.where(i, 0.3, 4.2, o)) { expect(Math.abs(o.y)).toBeLessThan(40); expect(Math.hypot(o.x, o.z)).toBeLessThan(900); } }
  }, 60_000);
  test('a splash on the face of a breaking wave travels with it, one on flat water stays', () => {
    const speed = (ahead: number): number => { const { game, spray } = ride(), b = game.board, d = spray.thrower.drops, m = game.moment; game.step(1 / 60); d.step(10); m.splashes.length = 0; const line = b.o.st.brk!.line, x = b.p.x; m.splashes.push({ x, y: 0, z: game.world.sea.crestZ(line, x) - ahead, size: 2, up: 5 }); const from = d.thrown; spray.rider.splashes(m, 1); let sum = 0; const n = d.thrown - from; for (let i = 0; i < d.size; i++) if (d.data[i * STRIDE + 3]! === Math.fround(d.now)) sum += d.data[i * STRIDE + 6]!; expect(n).toBeGreaterThan(50); return sum / n; };
    expect(speed(3)).toBeLessThan(-7); expect(Math.abs(speed(40))).toBeLessThan(0.5);
  }, 30_000);
  test('everything lands and is gone', () => {
    const { spray, run } = ride(1, (m) => m.splashes.push({ x: m.board.p.x + 5, y: 0, z: m.board.p.z, size: 3, up: 9 })); run(1.5, 60); const [d, w] = both(spray) as [Pool, Pool], o = { x: 0, y: 0, z: 0 }; expect(d.alive).toBeGreaterThan(200); expect(w.alive).toBeGreaterThan(50);
    let low = 9; for (let i = 0; i < 300; i++) { for (let j = 0; j < d.size; j++) if (d.where(j, 0.3, 4.2, o)) low = Math.min(low, o.y - d.data[j * STRIDE + 15]!); d.step(0.02); w.step(0.02); } expect(d.alive).toBe(0); expect(w.alive).toBe(0); expect(low).toBeGreaterThan(-0.6); // nothing falls on below the water
  }, 30_000);
  test('the same seed throws the same water', () => { const a = ride(), b = ride(); a.run(1, 60); b.run(1, 60); expect(a.spray.thrower.drops.data).toEqual(b.spray.thrower.drops.data); }, 30_000);
  test('a phone has half the places and throws less', () => {
    const a = ride(1), b = ride(0.5); a.run(1.5, 60); b.run(1.5, 60); for (const i of [0, 1]) { expect(both(b.spray)[i]!.size).toBe(both(a.spray)[i]!.size / 2); expect(both(b.spray)[i]!.thrown).toBeLessThan(both(a.spray)[i]!.thrown * 0.85); }
  }, 30_000);
  test('the calm lens sees less of it, and nothing close to the eye', () => {
    const a = ride(), b = ride(); b.game.settings.now.lens = 'calm'; a.run(1.5, 60); b.run(1.5, 60); expect(b.spray.thrower.drops.thrown).toBeLessThan(a.spray.thrower.drops.thrown * 0.8); expect(SPRAY.nearCalm[0]).toBeGreaterThan(SPRAY.near[0]!);
  }, 30_000);
  test('she throws nothing while she sits on the sand', () => {
    const { game, spray } = ride(), m = game.moment; game.step(1 / 60); game.board.rail = 0.9; m.seat = { x: 0, y: 1, z: 0, yaw: 0, board: null }; m.events.push({ e: 'fall', v: 0 }); const was = spray.thrower.drops.thrown; for (let i = 0; i < 60; i++) spray.rider.update(m, 1 / 60, 1); expect(spray.thrower.drops.thrown).toBe(was);
  });
});

describe('limits of the art bible', () => {
  test('at most 3000 drops and 300 puffs', () => { const t = new Thrower(1, 1); expect(t.drops.size).toBeLessThanOrEqual(3000); expect(t.mist.size).toBeLessThanOrEqual(300); });
  test('no puff hides more than 12 percent', () => {
    const { spray, run } = ride(1, (m) => m.splashes.push({ x: m.board.p.x + 5, y: 0, z: m.board.p.z, size: 3, up: 9, mist: 1 })); run(1, 60); const d = spray.thrower.mist.data; let most = 0; for (let i = 14; i < d.length; i += STRIDE) most = Math.max(most, d[i]!); expect(most).toBeGreaterThan(0.05); expect(most).toBeLessThanOrEqual(0.12 + 1e-6);
    const gain = /alpha = aMore\.z \* mix\(([\d.]+), ([\d.]+), back\)/.exec(MIST_VERTEX)!; expect(Number(gain[1])).toBeLessThanOrEqual(1); expect(Number(gain[2])).toBeLessThanOrEqual(1); // the picture never adds to it
  });
  test('two layers, no more', () => { const s = new Spray(new Shared()); expect(s.group.children).toHaveLength(2); });
});
