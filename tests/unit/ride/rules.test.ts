// Single rules of the board, each on its own: design/gdd/riding.md, Detailed Rules and Edge Cases.
import { describe, expect, test } from 'vitest';
import ride from '../../../data/ride.json' with { type: 'json' };
import type { Around, Board, BoardName, Hands } from '../../../src/ride/board.ts';
import { Game } from '../../../src/game/game.ts';
import { SEA } from '../../../src/world/layout.ts';
import { onWave, trial, type Trial } from '../../helpers/ride.ts';

const flat = (around: Partial<Pick<Around, 'rock' | 'rip'>> = {}): Trial => { const t = trial([], 1, 0.95, 60, around); t.sea.swellAt = () => 0; t.sea.chop = () => 0; return t; };
const heading = (b: Board, a: number, v: number): void => { b.nose.x = Math.cos(a); b.nose.z = Math.sin(a); b.u = { x: Math.cos(a) * v, y: 0, z: Math.sin(a) * v }; b.v.x = b.u.x; b.v.z = b.u.z; };
/** A wall of rock: everything beyond x = 40. */
const wall: Around['rock'] = (x, _z, o) => { o.d = 40 - x; o.x = -1; o.z = 0; };
/** A round rock of 12 m, 60 m ahead. */
const round: Around['rock'] = (x, z, o) => { const l = Math.hypot(x - 60, z - 45) || 1e-6; o.d = l - 12; o.x = (x - 60) / l; o.z = (z - 45) / l; };
const events = (t: Trial): string[] => t.log.map((l) => l.e);

describe('rock', () => {
  test.each([[wall, 0], [wall, 0.7], [round, 0], [round, 0.05]] as const)('she never gets into it, whatever the hands do (%#)', (rock, a) => {
    for (const lean of [-1, 0, 1]) { const t = flat({ rock }), at = { d: 99, x: 0, z: 0 }; t.board.place(0, 0, -45, 8); heading(t.board, a, 8); let least = 99; t.run(25, (b, h) => { h.lean = b.mode === 'under' ? 0 : lean; h.low = lean !== 0; rock(b.p.x, b.p.z, at); least = Math.min(least, at.d); }); expect(least).toBeGreaterThan(0); }
  });
  test('gliding toward it she is turned away and keeps moving, without a fall', () => { const t = flat({ rock: wall }); t.board.place(20, 0, -45, 5.5); heading(t.board, 0.5, 5.5); let most = -99; t.run(12, (b) => { most = Math.max(most, b.p.x); }); expect(events(t)).not.toContain('fall'); expect(most).toBeLessThan(40); expect(t.board.speed).toBeGreaterThan(3); });
  test('hitting it hard is a fall, and she comes up ten metres off', () => { const t = flat({ rock: wall }); t.board.place(38, 0, -45, 12); heading(t.board, 0, 12); t.run(0.6); expect(events(t)).toContain('fall'); expect(t.board.p.x).toBeLessThan(32); t.run(4); expect(t.board.mode).toBe('ride'); expect(t.board.p.x).toBeLessThan(36); });
  test('hands that never may fall are only stopped', () => { const t = flat({ rock: wall }); t.board.falls = false; t.board.place(30, 0, -45, 12); heading(t.board, 0, 12); t.run(5); expect(events(t)).not.toContain('fall'); expect(t.board.p.x).toBeLessThan(40); });
});

test.each(SEA.islands.map((i) => [i.name, i] as const))('she cannot ride into %s', (_name, isl) => {
  const at = { d: 99, x: 0, z: 0 }; let least = 99;
  for (const [k, lean] of [[0, 0], [0.4, 1], [-0.4, -1]] as const) { const g = new Game(SEA, 7); g.ghostly = false; g.flow.go('play'); g.start(isl.x + k * isl.rx, isl.z + isl.rz + 25, -Math.PI / 2); for (let i = 0; i < 12 * 60; i++) { const b = g.board, a = Math.atan2(b.nose.z, b.nose.x) + Math.PI / 2; g.hands.lean = i < 360 ? Math.max(-1, Math.min(1, -3 * Math.atan2(Math.sin(a), Math.cos(a)))) : lean; g.hands.low = lean !== 0; g.step(1 / 60); if (g.world.beach(b.p.x, b.p.z, 40)) break; /* that is how one lands */ g.world.rock(b.p.x, b.p.z, at); least = Math.min(least, at.d); } }
  expect(least).toBeGreaterThan(0);
});

test('a rip carries her out to sea', () => {
  const z = [0, 2.5].map((pull) => { const t = flat({ rip: (_x, _z, o) => { o.z += pull; } }); t.board.place(0, 0, -45, 6); const z0 = t.board.p.z; t.run(10); return t.board.p.z - z0; }); expect(z[1]! - z[0]!).toBeGreaterThan(20); expect(z[1]! - z[0]!).toBeLessThan(30);
});

describe('open swell', () => {
  test.each([1, -1])('low up the hill and up near the top makes a small hop (way %d)', (way) => {
    for (const wait of [0.4, 0.8]) { const t = trial([]); t.board.place(0, 0, -14, 8, -1.4, way); t.run(wait, (_b, h) => { h.low = true; }); expect(events(t)).not.toContain('pop'); t.run(0.1, (_b, h) => { h.low = false; }); expect(events(t)).toContain('pop'); t.run(2.5); expect(t.board.mode).toBe('ride'); }
  });
});

describe('on the wave', () => {
  test('broken water pushes her toward the beach and holds her speed down', () => { const t = trial([{ secs: 40, speed: 9.5, hollow: 0.2 }]); onWave(t, -25, -6, 9); const z0 = t.board.p.z; let foam = 0; t.run(4, (b) => { foam = Math.max(foam, b.foam); }); expect(foam).toBeGreaterThan(0.8); expect(z0 - t.board.p.z).toBeGreaterThan(4 * 7); expect(t.board.speed).toBeLessThan(ride.foamSpeed + 1.5); });
  test.each([[28, true], [39, false]] as const)('climbing over the top %d m ahead of the curl throws her: %s', (ahead, throws) => { const t = trial([{ secs: 40, speed: 9.5, hollow: 0.2 }]); onWave(t, ahead, -4, 10, -1.3); let up = 0; t.run(1.6, (b, h) => { h.lean = 0.09; up = Math.max(up, b.climb); }); expect(up).toBeGreaterThan(ride.launchClimb); expect(events(t).includes('launch')).toBe(throws); });
  test('climbing where the curl is close she floats over the broken lip for a moment, then drops', () => {
    let floats = 0; for (const ahead of [1, 2, 3]) for (const up of [-0.45, -0.7]) { const t = trial([{ secs: 40, speed: 9, hollow: 0.1 }]); onWave(t, ahead, -1.2, 9, up); t.run(3.5, (_b, h) => { h.lean = 0; }); if (events(t).includes('floater')) { floats++; expect(t.board.floating).toBe(0); } } expect(floats).toBeGreaterThan(0);
  });
  test('straight out to sea and low she ducks the lip: it costs speed, never a fall', () => {
    let ducks = 0; for (const secs of [6, 9]) for (const ahead of [-2, -4]) for (const s of [-16, -13]) { const t = trial([{ secs: 40, speed: 9.5, hollow: 1 }]); t.run(secs); onWave(t, ahead, s, 9, -1.5); let v = 0, after = 0; const on = t.board.on; t.board.on = (e, x) => { on(e, x); if (e === 'duck') after = Math.hypot(t.board.u.x, t.board.u.y, t.board.u.z) / v; };
      t.run(3, (b, h) => { v = b.speed; h.low = true; const a = Math.atan2(b.nose.z, b.nose.x), e = Math.atan2(Math.sin(Math.PI / 2 - a), Math.cos(Math.PI / 2 - a)); h.lean = Math.max(-1, Math.min(1, e * 3)); }); if (events(t).includes('duck')) { ducks++; expect(after).toBeLessThan(0.75); expect(events(t)).not.toContain('fall'); } }
    expect(ducks).toBeGreaterThan(4);
  });
});

test('fish turns quicker than egg, egg quicker than log; a log glides on longest', () => {
  const measure = (kind: BoardName, think: (b: Board, h: Hands) => void): Board => { const t = flat(); t.board.kind = kind; t.board.place(0, 0, -45, 11); t.run(1.6, think); return t.board; };
  const turned = (k: BoardName): number => { let sum = 0; measure(k, (b, h) => { h.lean = 1; sum += Math.abs(b.turn); }); return sum; }, speed = (k: BoardName): number => measure(k, () => {}).speed;
  expect(turned('fish')).toBeGreaterThan(turned('egg') * 1.05); expect(turned('egg')).toBeGreaterThan(turned('log') * 1.1); expect(speed('log')).toBeGreaterThan(speed('egg')); expect(speed('egg')).toBeGreaterThan(speed('fish'));
});

test('a fall at a rock puts her aside, it does not make her fast', () => {
  const t = trial([], 1, 0.95, 60, { rock: (x, _z, o) => { o.d = 30 - x; o.x = -1; o.z = 0; } }); t.board.place(24, 0, -20, 13); t.board.u = { x: 13, y: 0, z: 0 }; let fast = 0, fell = false; t.run(4, (b) => { if (b.mode === 'under') { fell = true; fast = Math.max(fast, Math.hypot(b.v.x, b.v.z)); } }); expect(fell).toBe(true); expect(fast).toBeLessThan(16);
});

test.each(['egg', 'fish', 'log'] as const)('Lean "Soft" and "Quick" turn 0.75 and 1.2 times as fast, standing and low, at every speed (%s)', (kind) => {
  const turned = (quick: number, low: boolean, v: number): number => { const t = flat(), b = t.board; b.kind = kind; b.quick = quick; b.place(0, 0, -45, v); heading(b, 0, v); b.low = low ? 1 : 0; t.hands.low = low; t.hands.lean = 1; let most = 0; t.run(1, () => { const k = v / Math.hypot(b.u.x, b.u.y, b.u.z); b.u.x *= k; b.u.y *= k; b.u.z *= k; most = Math.max(most, Math.abs(b.turn)); }); return most; };
  for (const low of [false, true]) for (const v of [6, 9, 13]) { const even = turned(ride.lean.even, low, v); expect(even).toBeGreaterThan(0.5); expect(turned(ride.lean.soft, low, v) / even, `soft ${low} ${v}`).toBeCloseTo(0.75, 1); expect(turned(ride.lean.quick, low, v) / even, `quick ${low} ${v}`).toBeCloseTo(1.2, 1); }
});
