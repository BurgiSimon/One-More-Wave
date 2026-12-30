// Flat water, open swell, falls and time steps: design/gdd/riding.md, criteria 5, 6, 9, 10.
import { describe, expect, test } from 'vitest';
import { makeRng } from '../../../src/core/rng.ts';
import { spot } from '../../../src/sea/sea.ts';
import { onWave, trial } from '../../helpers/ride.ts';

test('a glide on flat water lasts', () => { const t = trial([]); t.sea.swellAt = () => 0; t.sea.chop = () => 0; t.board.place(0, 0, -45, 12); let at = -1, x = 0; t.run(12, (b, _h, now) => { if (at < 0 && b.speed < 9) { at = now; x = b.p.x; } }); expect(at).toBeGreaterThan(2.8); expect(at).toBeLessThan(4.2); expect(x).toBeGreaterThan(30); expect(t.board.speed).toBeCloseTo(8.5, 1); });

describe('open swell', () => {
  test.each([0, Math.PI, -Math.PI / 2, 0.6])('hands off never stops her (heading %d)', (a) => { const t = trial([]); t.board.place(0, 0, -20, 8); const b = t.board; b.nose.x = Math.cos(a); b.nose.z = Math.sin(a); b.u = { x: Math.cos(a) * 8, y: 0, z: Math.sin(a) * 8 }; let low = 99; t.run(60, (q) => { low = Math.min(low, q.speed); }); expect(low).toBeGreaterThan(5.2); });
  test('pumping crosses deep water', () => { const t = trial([]); t.board.place(0, 0, -8, 8.5, 0.1, 1); const x0 = t.board.p.x; t.run(35, (_b, h, at) => { const q = (at % 2.4) / 2.4; h.low = q < 0.55; h.lean = q < 0.25 ? -0.5 : q < 0.55 ? 0.55 : 0; }); expect(Math.abs(t.board.p.x - x0)).toBeGreaterThan(225); });
});

describe('falls', () => {
  test('hands off she never falls', () => { const t = trial([{ secs: 10, speed: 9, hollow: 0.2 }, { secs: 10, speed: 11, hollow: 1 }, { secs: 10, speed: 9.5, hollow: 0.5 }]); onWave(t, 10); t.run(60); expect(t.log.filter((l) => l.e === 'fall')).toHaveLength(0); });
  test('a fall lasts three seconds and gives her back', () => { const t = trial([{ secs: 40, speed: 10, hollow: 1 }]); onWave(t, 12); const b = t.board as unknown as { fall(): void }; b.fall(); let back = -1; t.run(4, (q, _h, at) => { if (back < 0 && at > 0.1 && q.mode === 'ride') back = at; }); expect(back).toBeGreaterThan(2.93); expect(back).toBeLessThan(3.07); expect(t.log.map((l) => l.e)).toEqual(expect.arrayContaining(['fall', 'hat', 'up'])); });
  test('wild hands fall seldom and never break anything', () => {
    let falls = 0, bad = 0; for (let k = 0; k < 4; k++) { const rnd = makeRng(11 + k), t = trial([{ secs: 14, speed: 9.5, hollow: 0.3 }, { secs: 14, speed: 10.5, hollow: 1 }, { secs: 14, speed: 9, hollow: 0.5 }]); onWave(t, 10); let next = 0; t.run(38, (b, h, at) => { if (at > next) { next = at + 0.15 + rnd() * 0.9; h.lean = rnd() < 0.3 ? 0 : rnd() * 2 - 1; h.low = rnd() < 0.5; h.flip = rnd() < 0.1 ? 1 : 0; } if (!Number.isFinite(b.p.x + b.p.y + b.p.z + b.speed) || b.speed > 26) bad++; }); falls += t.log.filter((l) => l.e === 'fall').length; }
    expect(bad).toBe(0); expect(falls).toBeLessThanOrEqual(4);
  });
});

describe('time', () => {
  test('30, 50, 60 and 144 pictures a second give the same ride', () => { const end = [30, 60, 144, 50].map((fps) => { const t = trial([{ secs: 40, speed: 10, hollow: 0.3 }], 1, 0.95, fps); onWave(t, 10); t.run(8, (_b, h, at) => { const s = Math.floor(at * 2.5) % 4; h.lean = s === 1 ? 0.5 : s === 3 ? -0.5 : 0; h.low = s < 2; }); return t.board.p; }); expect(Math.hypot(end[0]!.x - end[1]!.x, end[0]!.z - end[1]!.z)).toBeLessThan(1.5); for (const k of [2, 3]) expect(Math.hypot(end[k]!.x - end[1]!.x, end[k]!.z - end[1]!.z)).toBeLessThan(1.5); });
  test('the board stands on the water it rides', () => { const t = trial([{ secs: 40, speed: 10, hollow: 1 }]); onWave(t, 10); const o = spot(); let worst = 0; t.run(12, (b) => { if (b.mode !== 'ride') return; t.sea.at(b.x, b.line, b.s, o); worst = Math.max(worst, Math.hypot(o.p.x - b.p.x, o.p.y - b.p.y, o.p.z - b.p.z)); }); expect(worst).toBeLessThan(0.02); });
  test('a key turns the board at once', () => { const t = trial([]); t.sea.swellAt = () => 0; t.board.place(0, 0, -45, 9); const a0 = Math.atan2(t.board.nose.z, t.board.nose.x); t.run(0.05, (_b, h) => { h.lean = 1; }); expect(Math.abs(Math.atan2(t.board.nose.z, t.board.nose.x) - a0)).toBeGreaterThan(0.004); t.run(0.12); expect(Math.abs(t.board.turn)).toBeGreaterThan(0.6 * Math.min(2.8, (9.81 * 1.4) / 9)); });
});

describe('speed without a wave', () => {
  const push = (beat: number, sec = 14): number => { const t = trial([]); t.sea.swellAt = () => 0; t.sea.chop = () => 0; t.board.place(0, 0, -45, 6); let sum = 0, n = 0; t.run(sec, (b, h, at) => { h.low = at % beat < beat / 2; if (at > 6) { sum += b.speed; n++; } }); return sum / n; };
  test('low and up, again and again, makes 12 m/s on flat water', () => { expect(push(1.6)).toBeGreaterThan(12); expect(push(1.6)).toBeLessThan(13.5); });
  test('hammering the button is worth less than a rhythm', () => { expect(push(0.3)).toBeLessThan(push(1.6) - 2); });
  test('no haste beats the calm rhythm', () => { const calm = push(1.6); for (const beat of [0.4, 0.6, 0.8, 1, 1.2]) expect(push(beat), `${beat} s`).toBeLessThan(calm + 0.5); });
  test('out of a turn it is worth more', () => { const won = [0, 0.9].map((lean) => { const t = trial([]); t.sea.swellAt = () => 0; t.board.place(0, 0, -45, 10); t.run(0.7, (_b, h) => { h.low = true; h.lean = lean; }); t.run(0.2, (_b, h) => { h.low = false; h.lean = 0; }); return t.board.won; }); expect(won[1]!).toBeGreaterThan(won[0]! * 1.3); });
});
