// Water in the air: what is thrown lands, never overflows, and does not depend on the frame rate.
// Story: production/epics/spray/story-001-water-in-the-air.md. Numbers: data/spray.json.

import { describe, expect, test } from 'vitest';
import { FIRST } from '../../../src/world/first.ts';
import { SEA } from '../../../src/world/layout.ts';
import { Game } from '../../../src/game/game.ts';
import type { Moment, Splash } from '../../../src/game/moment.ts';
import type { RideEvent } from '../../../src/ride/board.ts';
import { Shared } from '../../../src/gfx/shared.ts';
import { Spray } from '../../../src/gfx/spray.ts';
import { COLUMNS, Fan, RATE } from '../../../src/gfx/spray/fan.ts';
import { airTime, along, GRAVITY, Pool, STRIDE, toss } from '../../../src/gfx/spray/pool.ts';
import { MIST_VERTEX } from '../../../src/gfx/spray/look.ts';
import { SPRAY, Tap, Thrower } from '../../../src/gfx/spray/thrower.ts';
import { taken, topOf, Veil } from '../../../src/gfx/spray/veil.ts';
import { landed, WaveSpray } from '../../../src/gfx/spray/wave.ts';
import { spot } from '../../../src/sea/sea.ts';
import { LANDED } from '../../../src/gfx/water.ts';
import { smooth } from '../../../src/core/math.ts';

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

describe('a wave far away', () => {
  test('throws white only where it has broken: nothing stands before the dark foot of a hill that still comes', () => {
    const o = spot(); let thrown = 0, green = 0;
    for (const name of ['Old Mountain', 'Thunderhead']) {
      const reef = SEA.reefs.find((r) => r.name === name)!, g = new Game(SEA, 3), t = new Thrower(5, 1), w = new WaveSpray(t), { sea } = g.world; g.flow.go('watch'); g.startOnWave(reef.x, reef.z + 300, 400);
      t.puff = (x, _y, z) => { let line = 0, near = 30; for (const b of sea.breaks) { const d = Math.abs(sea.crestZ(b.line, x) - z); if (d < near) { near = d; line = b.line; } } if (near < 30 && sea.at(x, line, -6, o).st.amp > 0.25) { thrown++; if (o.st.phase < 2) green++; } return true; };
      for (let i = 0; i < 12 * 60; i++) { g.step(1 / 60); w.update(g.moment, 1 / 60, 1); }
    } expect(thrown).toBeGreaterThan(300); expect(green / thrown).toBeLessThan(0.005); // it was one in ten
  });
});

describe('the breath of the tube', () => {
  test('flies out over the shoulder in front of the wall: the wave cuts no puff off in a hard line', () => {
    let seen = 0, cut = 0; const o = { x: 0, y: 0, z: 0 };
    for (let k = 5; k < 9; k++) {
      const reef = SEA.reefs[(k * 7 + 1) % SEA.reefs.length]!, g = new Game(SEA, 1 + k), t = new Thrower(5, 1), w = new WaveSpray(t), puffs = new Tap(), drips = new Tap(); g.flow.go('watch'); g.startOnWave(reef.x, reef.z, 300 + k * 13);
      for (let i = 0; i < 12 * 60; i++) {
        g.step(1 / 60); t.mist.step(1 / 60); const { sea } = g.world, { side, line } = g.board, b = g.board.o.st.brk, right = side > 0; if (b && (right ? b.hollowR : b.hollowL) > 0.6 && i % 90 < 30) w.spit(sea, b, side, (right ? b.xr : b.xl) - side * 3.2 * Math.max(1, right ? b.sizeR : b.sizeL), right ? b.vr : b.vl, 0.3, 1 / 60, puffs, drips); if (i % 10) continue;
        for (let j = 0; j < t.mist.size; j++) { if (!t.mist.where(j, SPRAY.wind[0]!, SPRAY.wind[1]!, o)) continue; const a = j * STRIDE, d = t.mist.data, f = (t.mist.now - d[a + 3]!) / d[a + 7]!, gap = (sea.faceAt(o.x, line, Math.max(-0.4, o.y)) - o.z) / (d[a + 8]! * (1.9 - 1.3 * Math.exp(-2.4 * f))); if (f < 0.15 || f > 0.75) continue; seen++; if (Math.abs(gap) < 0.6) cut++; }
      }
    } expect(seen).toBeGreaterThan(100); expect(cut / seen).toBeLessThan(0.05); // it was one in eight
  });
});

describe('a source', () => {
  test.each([30, 60, 120, 144])('drips the same number at %d pictures a second', (hz) => { const t = new Tap(); let n = 0; for (let i = 0; i < hz * 10; i++) n += t.pour(37, 1 / hz); expect(Math.abs(n - 370)).toBeLessThanOrEqual(1); });
  test('knows when each fell inside a long step', () => { const t = new Tap(), n = t.pour(100, 0.1), ages = Array.from({ length: n }, (_, i) => t.ago(i)); expect(Math.max(...ages)).toBeLessThan(0.1); expect(Math.min(...ages)).toBeGreaterThanOrEqual(0); expect(new Set(ages.map((a) => a.toFixed(4))).size).toBe(n); });
});

describe('on a wave', () => {
  test('as much water flies at 30 as at 120 pictures a second', () => {
    // the board is steered in steps of its own, so both rides see nearly the same wave; her own spray is left out; the eye looks back at the curl, or nearly all of it would be behind it and not thrown
    const seen = [30, 120].map((hz) => { const { spray, run } = ride(1, (m) => { m.lens.yaw += Math.PI; m.events.length = 0; m.seat = { x: m.board.p.x, y: 0, z: m.board.p.z, yaw: 0, board: null }; }); run(3, hz); return both(spray).map((p) => p.thrown); });
    for (const i of [0, 1]) { expect(seen[0]![i]).toBeGreaterThan(60); expect(Math.abs(seen[0]![i]! / seen[1]![i]! - 1)).toBeLessThan(0.08); }
  }, 30_000);
  test('nothing is thrown where the eye has already passed', () => {
    const thrown = (turn: number): number => { const { spray, run } = ride(1, (m) => { m.lens.yaw += turn; m.events.length = 0; m.seat = { x: m.board.p.x, y: 0, z: m.board.p.z, yaw: 0, board: null }; }); run(2, 60); return spray.thrower.drops.thrown; };
    expect(thrown(0)).toBeLessThan(thrown(Math.PI) * 0.6);
  }, 30_000);
  test('as many drops fly off her rail at 30 as at 120, and more the harder the turn', () => {
    const fan = (hz: number, rail: number): number => { const { game, spray } = ride(), m = game.moment, b = game.board; game.step(1 / 60); b.rail = rail; b.surge = 0; const was = spray.thrower.drops.thrown; for (let i = 0; i < hz / 2; i++) spray.rider.update(m, 1 / hz, 0.5); return spray.thrower.drops.thrown - was; };
    const slow = fan(30, 0.6), quick = fan(120, 0.6); expect(slow).toBeGreaterThan(20); expect(Math.abs(slow / quick - 1)).toBeLessThan(0.05); expect(fan(60, 0.3)).toBeLessThan(slow * 0.6); expect(fan(60, 0.02)).toBeLessThan(slow * 0.15);
  });
  test('a surge throws more drops, and higher', () => {
    const size = (surge: number): { up: number; n: number } => { const { game, spray } = ride(), b = game.board, d = spray.thrower.drops; game.step(1 / 60); d.step(10); b.rail = 0.4; b.surge = surge; b.won = 5; const was = d.thrown; spray.rider.update(game.moment, 0.1, 1); let up = 0; for (let i = 0; i < d.size; i++) if (d.data[i * STRIDE + 3]! > d.now - 0.1 && d.data[i * STRIDE + 7]! > 0) up = Math.max(up, d.data[i * STRIDE + 5]!); return { up, n: d.thrown - was }; };
    const plain = size(0), won = size(1); expect(won.n).toBeGreaterThan(plain.n * 2.2); expect(won.up).toBeGreaterThan(plain.up * 1.1);
  });
  test('the drops fly to the side the board skids to', () => {
    const side = (s: number): number => { const { game, spray } = ride(), b = game.board, d = spray.thrower.drops; game.step(1 / 60); d.step(10); b.rail = 0.7; b.railSide = s; spray.rider.update(game.moment, 0.1, 1); const n = b.nose, u = b.up, r = { x: n.y * u.z - n.z * u.y, z: n.x * u.y - n.y * u.x }; let sum = 0, drops = 0; for (let i = 0; i < d.size; i++) if (d.data[i * STRIDE + 3]! > d.now - 0.1 && d.data[i * STRIDE + 7]! > 0) { sum += d.data[i * STRIDE + 4]! * r.x + d.data[i * STRIDE + 6]! * r.z; drops++; } expect(drops).toBeGreaterThan(8); return sum / drops; };
    const there = side(1), here = side(-1); // metres per second, each drop on average
    expect(there - here).toBeGreaterThan(2);
  });
  test('half a minute with every event, with splashes all around and with uneven pictures: no place too many, no broken number', () => {
    const all: RideEvent[] = ['offLip', 'launch', 'land', 'fall', 'hat', 'up', 'duck']; let k = 0, marks = 0; const splash = (m: Moment): Splash => ({ x: m.board.p.x + (k % 40) - 20, y: 0, z: m.board.p.z + (k % 17), size: 0.3 + (k % 5), up: 2 + (k % 6), mist: (k % 3) / 2 });
    const { game, spray } = ride(1, (m) => { k++; if (k % 11 === 0) m.events.push({ e: all[k % all.length]!, v: (k % 13) }); if (k % 5 === 0) m.splashes.push(splash(m)); }); game.moment.mark = () => { marks++; };
    const steps = [1 / 60, 0.1, 1 / 144, 0.034, 1 / 60, 0.0001]; for (let t = 0, i = 0; t < 30; i++) { const dt = steps[i % steps.length]!; game.step(dt); t += dt; for (const p of both(spray)) { expect(p.alive).toBeLessThanOrEqual(p.size); expect(p.geometry.instanceCount).toBeLessThanOrEqual(p.size); } expect(spray.rider.fan.most).toBeLessThan(2.5); }
    expect(spray.rider.fan.data.every(Number.isFinite)).toBe(true); for (const v of [spray.veil.near, spray.veil.far]) expect(v.data.every(Number.isFinite)).toBe(true);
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

describe('the fan off her rail', () => {
  const C = 16; /* numbers in a column */ interface Column { x: number; y: number; z: number; born: number; much: number; high: number; ax: number; az: number }
  /** The columns in the air, the newest first. */
  const columns = (f: Fan): Column[] => { const out: Column[] = []; for (let c = 1; c < COLUMNS; c++) { const d = f.data, a = c * C; if (f.now - d[a + 3]! < SPRAY.fan.life) out.push({ x: d[a]!, y: d[a + 1]!, z: d[a + 2]!, born: d[a + 3]!, much: d[a + 7]!, high: d[a + 5]! + d[a + 9]!, ax: d[a + 8]!, az: d[a + 10]! }); } return out; };
  /** Her fan after a turn of `seconds` that bites `rail`; `then` may throw the lip. */
  const turn = (rail: number, hz = 60, seconds = 0.5, then: (f: Fan) => void = () => {}): Fan => { const { game, spray } = ride(), b = game.board; game.step(1 / 60); b.rail = rail; b.surge = 0; then(spray.rider.fan); for (let i = 0; i < Math.round(hz * seconds); i++) spray.rider.update(game.moment, 1 / hz, 1); return spray.rider.fan; };
  const best = (f: Fan, of: (c: Column) => number): number => Math.max(...columns(f).map(of));

  test('holds enough columns for as long as water hangs', () => expect(COLUMNS).toBeGreaterThan(RATE * SPRAY.fan.life));
  test('is the same sheet at 30 and at 120 pictures a second', () => {
    const [a, b] = [turn(0.7, 30), turn(0.7, 120)], wet = (f: Fan): number => columns(f).filter((c) => c.much > 0.05).length; expect(wet(a!)).toBeGreaterThan(10); expect(Math.abs(wet(a!) - wet(b!))).toBeLessThanOrEqual(3); expect(best(a!, (c) => c.much) / best(b!, (c) => c.much)).toBeCloseTo(1, 1);
  }, 30_000);
  test('is thicker, higher and wider the harder the turn; a board that runs straight throws none', () => {
    const f = [0.02, 0.35, 0.6, 0.95].map((k) => turn(k)), still = columns(f[0]!)[0]!; expect(f[0]!.most).toBeLessThan(0.02); // how wide: beside what the water does when she runs straight
    for (const of of [(c: Column) => c.much, (c: Column) => c.high, (c: Column) => Math.hypot(c.ax - still.ax, c.az - still.az)]) for (const i of [2, 3]) expect(best(f[i]!, of)).toBeGreaterThan(best(f[i - 1]!, of) * 1.1);
  }, 30_000);
  test('goes up highest off the lip', () => { expect(best(turn(0.5, 60, 0.3, (f) => f.lip(1)), (c) => c.high)).toBeGreaterThan(best(turn(1, 60, 0.3), (c) => c.high) * 1.1); }, 30_000);
  test('what has left the rail never changes again, so nothing in it jumps', () => {
    const { game, spray, run } = ride(), f = spray.rider.fan; run(0.5, 60); const was = new Map<number, number[]>(); for (let c = 1; c < COLUMNS; c++) was.set(f.data[c * C + 3]!, [...f.data.subarray(c * C, c * C + C)]); run(0.3, 60); let same = 0; const jumped = game.moment.ox; for (let c = 1; c < COLUMNS; c++) { const old = was.get(f.data[c * C + 3]!); if (old && old[3]! > 0) { same++; expect([...f.data.subarray(c * C, c * C + C)]).toEqual(old); } } expect(same).toBeGreaterThan(5); expect(game.moment.ox).toBe(jumped);
  }, 30_000);
  test('a jump of the origin moves nothing in the world, and the clock turns back unnoticed', () => {
    const f = turn(0.8), a = columns(f); f.shift(64, -64); columns(f).forEach((c, i) => { expect(c.x + 64).toBeCloseTo(a[i]!.x, 3); expect(c.z - 64).toBeCloseTo(a[i]!.z, 3); });
    const { game, spray } = ride(), g = spray.rider.fan, b = game.board; game.step(1 / 60); g.now = 127.9; for (let i = 0; i < 30; i++) { b.rail = 0.8; spray.rider.update(game.moment, 1 / 60, 1); } expect(g.now).toBeLessThan(1); const ages = columns(g).map((c) => g.now - c.born); expect(ages.length).toBeGreaterThan(15); for (let i = 1; i < 15; i++) { expect(ages[i]! - ages[i - 1]!).toBeGreaterThan(0); expect(ages[i]! - ages[i - 1]!).toBeLessThan(2 / RATE); }
  }, 30_000);
  test('when she changes rails no water hangs between the two', () => {
    const { game, spray } = ride(), f = spray.rider.fan, b = game.board; game.step(1 / 60); b.rail = 0.8; b.railSide = 1; for (let i = 0; i < 20; i++) spray.rider.update(game.moment, 1 / 60, 1); b.railSide = -1; for (let i = 0; i < 10; i++) spray.rider.update(game.moment, 1 / 60, 1);
    const all = columns(f), dry = all.findIndex((c) => c.much === 0); expect(dry).toBeGreaterThan(3); expect(all[1]!.much).toBeGreaterThan(0.1); expect(all[dry + 2]!.much).toBeGreaterThan(0.1);
  }, 30_000);
});

describe('the veil off the crest', () => {
  const V = SPRAY.veil, Q = 20; /* numbers in a piece */
  test('is thickest at the curl and is gone at both ends', () => {
    expect(taken(0)).toBe(1); expect(taken(V.ahead[1]!)).toBe(0); expect(taken(V.behind[1]!)).toBe(0); let long = 0; for (let d = V.behind[1]!; d < V.ahead[1]!; d += 0.5) { if (taken(d) > 0.3) long += 0.5; expect(Math.abs(taken(d + 0.5) - taken(d))).toBeLessThan(0.06); } expect(long).toBeGreaterThan(40); expect(long).toBeLessThan(70);
  });
  test('stands on the top of the wave without a step', () => { for (const hollow of [0, 0.5, 1]) for (let p = 0; p < 6.9; p += 0.05) expect(Math.abs(topOf(p + 0.05, hollow) - topOf(p, hollow))).toBeLessThan(0.75); });
  test.each([[300, 600, 300], [1200, 900, 400]])('from (%d, %d) on: enough places, whole strips, soft ends, no fold', (x, z, r) => {
    const game = new Game(FIRST, 7), veil = new Veil(); game.lens.shows = () => true; /* an eye that sees all round */ expect(game.startOnWave(x, z, r)).toBe(true); let k = 0, seen = 0;
    game.parts.push({ update: (m) => { if (k++ % 20) return; veil.update(m, 1); for (const s of [veil.near, veil.far]) { expect(s.n).toBeLessThan(s.most); const d = s.data; for (let i = 0; i < s.n; i++) {
      const a = i * Q, joined = i > 0 && d[a] === d[a - Q + 4] && d[a + 2] === d[a - Q + 6], ends = i + 1 === s.n || d[a + 4] !== d[a + Q]; seen++; for (const o of [10, 11]) expect(d[a + o]).toBeLessThanOrEqual(V.high[1]! * 1.2);
      if (joined) { expect(d[a + 3]).toBe(d[a - Q + 7]); expect(d[a + 16]! * d[a - Q + 16]! + d[a + 17]! * d[a - Q + 17]!).toBeGreaterThan(0.7); } else if (s === veil.near) expect(d[a + 3]).toBeLessThan(0.12); if (ends && s === veil.near) expect(d[a + 7]).toBeLessThan(0.12);
    } } } }); for (let i = 0; i < 60 * 12; i++) game.step(1 / 60); expect(seen).toBeGreaterThan(1500);
  }, 60_000);
  test('a piece is left out only where nothing of it can be in the picture', () => {
    const game = new Game(FIRST, 7), all = new Veil(), some = new Veil(), { lens } = game, shows = lens.shows.bind(lens); game.startOnWave(300, 600, 300); let k = 0, drawn = 0, out = 0; const plumes = (high: number, wide: number): number => Math.hypot(high * 1.2 * (1.75 * 1.22 + 0.42), V.long * 0.52 * 1.15 * (0.45 + 0.3 * high) + V.drift + 1.2 + 2.75 * Math.sqrt(wide)), sheets = (high: number): number => Math.hypot(high * 1.2 * 1.22, V.long * 1.22 * 1.15 * (0.45 + 0.3 * high) + V.drift + 1.2); // as far as the sums of VEIL_VERTEX can carry one
    game.parts.push({ update: (m) => { if (k++ % 20) return; lens.shows = () => true; all.update(m, 1); lens.shows = shows; some.update(m, 1); for (const [a, b] of [[all.near, some.near], [all.far, some.far]] as const) for (let i = 0, j = 0; i < a.n; i++) {
      const p = a.data.subarray(i * Q, i * Q + Q), high = Math.max(p[10]!, p[11]!); if (j < b.n && p.every((v, n) => v === b.data[j * Q + n])) { j++; drawn++; continue; } out++; expect(shows(p[0]! + m.ox, p[1]!, p[2]! + m.oz, Math.max(plumes(high, p[9]!), sheets(high)))).toBe(false);
    } } }); for (let i = 0; i < 60 * 12; i++) game.step(1 / 60); expect(drawn).toBeGreaterThan(300); expect(out).toBeGreaterThan(300);
  }, 60_000);
  test('reaches the edges of the picture again when the phone is turned in the menu', () => {
    const { game, spray, run } = ride(), { lens, moment: m } = game, { near, far } = spray.veil; lens.aspect = 390 / 844; let gained = 0;
    for (let i = 0; i < 6; i++) { run(1, 60); m.dt = 0; const tall = near.n + far.n; lens.aspect = 844 / 390; spray.show(m); const wide = near.n + far.n; gained += wide - tall; expect(wide).toBeGreaterThanOrEqual(tall); lens.aspect = 390 / 844; spray.show(m); expect(near.n + far.n).toBe(tall); } expect(gained).toBeGreaterThan(60);
  }, 30_000);
  test('its pieces stand still along the sea while the curl runs on', () => { const { spray, run, game } = ride(), n = spray.veil.near; run(1, 60); const cells = (): Set<string> => new Set(Array.from({ length: n.n }, (_, i) => n.data[i * Q + 8]!.toFixed(2))); const a = cells(), at = game.board.o.st.brk!.xr; run(0.1, 60); const b = cells(); expect(game.board.o.st.brk!.xr).not.toBe(at); expect([...b].filter((c) => a.has(c)).length).toBeGreaterThan(b.size * 0.9); }, 30_000);
  test('the calm lens sees a thinner one', () => { const most = (lens: 'calm' | 'near'): number => { const { game, spray, run } = ride(); if (lens === 'calm') game.settings.now.lens = 'calm'; run(0.5, 60); let top = 0; for (let i = 0; i < spray.veil.near.n; i++) top = Math.max(top, spray.veil.near.data[i * Q + 3]!); return top; }; expect(most('calm')).toBeLessThan(most('near') * 0.85); }, 30_000);
});

describe('limits of the art bible', () => {
  test('at most 3000 drops and 300 puffs', () => { const t = new Thrower(1, 1); expect(t.drops.size).toBeLessThanOrEqual(3000); expect(t.mist.size).toBeLessThanOrEqual(300); });
  test('no puff hides more than 25 percent', () => {
    const { spray, run } = ride(1, (m) => m.splashes.push({ x: m.board.p.x + 5, y: 0, z: m.board.p.z, size: 3, up: 9, mist: 1 })); run(1, 60); const d = spray.thrower.mist.data; let most = 0; for (let i = 14; i < d.length; i += STRIDE) most = Math.max(most, d[i]!); expect(most).toBeGreaterThan(0.05); expect(most).toBeLessThanOrEqual(0.25 + 1e-6);
    const gain = /alpha = aMore\.z \* mix\(([\d.]+), ([\d.]+), back\)/.exec(MIST_VERTEX)!; expect(Number(gain[1])).toBeLessThanOrEqual(1); expect(Number(gain[2])).toBeLessThanOrEqual(1); // the picture never adds to it
  });
  test('five layers, no more, and at most 19500 triangles in all: two veils, mist, her fan, drops', () => {
    const s = new Spray(new Shared()), v = SPRAY.veil.places; expect(s.group.children).toHaveLength(5); const of = (g: { index: { count: number } | null }): number => g.index!.count / 3;
    expect(v[0]! * of(s.veil.near.geometry) + v[1]! * of(s.veil.far.geometry) + of(s.rider.fan.geometry) + s.thrower.mist.size * 2 + s.thrower.drops.size * 2).toBeLessThanOrEqual(19500);
  });
});

test('the drops know where the picture lets the sheet meet the water: the shader has the same sums', () => {
  const f = new Function('smoothstep', 'phase', 'hollow', LANDED.slice(LANDED.indexOf('{') + 1, LANDED.lastIndexOf('}'))) as (s: typeof smooth, phase: number, hollow: number) => number; let most = 0;
  for (let p = 0; p <= 7; p += 0.05) for (let h = 0; h <= 1; h += 0.1) { const v = landed(p, h); expect(f(smooth, p, h)).toBeCloseTo(v, 9); most = Math.max(most, v); }
  expect(most).toBeGreaterThan(0.9);
});
