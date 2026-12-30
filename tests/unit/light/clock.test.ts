// The hour moves only while a breaking wave carries her: design/gdd/clock-and-light.md.
import { describe, expect, test } from 'vitest';
import { makeRng } from '../../../src/core/rng.ts';
import { DayClock } from '../../../src/light/clock.ts';
import { Light, paceAt } from '../../../src/light/light.ts';
import { Board } from '../../../src/ride/board.ts';
import { onWave, trial } from '../../helpers/ride.ts';

/** A board that is being carried, without a sea. */
const carriedBoard = (side = 1): Board => { const b = trial([]).board; b.mode = 'ride'; b.o.st.amp = 1; b.o.st.d = b.o.st.near = 8; b.o.st.side = side; b.side = side; b.s = b.o.r = -4; b.v.z = -7; b.foam = 0; return b; };
const ride = (c: DayClock, b: Board, sec: number, out = 0): void => { for (let i = 0; i < sec * 60; i++) c.update(1 / 60, b, out); };
const rest = (c: DayClock, b: Board, sec: number): void => { const s = b.s; b.s = b.o.r = -40; for (let i = 0; i < sec * 60; i++) c.update(1 / 60, b, 0); b.s = b.o.r = s; };

describe('the hour', () => {
  test('seven rides go from gold to dark, about eighteen make a day', () => {
    const c = new DayClock(), b = carriedBoard(), at: number[] = []; c.hour = 17.15; let n = 0, last = c.hour, gone = 0;
    while (gone < 24 && n < 40) { ride(c, b, 35); rest(c, b, 5); n++; gone += (c.hour - last + 24) % 24; last = c.hour; at.push(c.hour); }
    expect(at[2]).toBeGreaterThan(18.35); expect(at[2]).toBeLessThan(18.52); expect(at[4]).toBeGreaterThan(19.42); expect(at[4]).toBeLessThan(19.58); expect(at[5]).toBeGreaterThan(20.32); expect(at[5]).toBeLessThan(20.5); expect(n).toBeGreaterThanOrEqual(17); expect(n).toBeLessThanOrEqual(19);
  });
  test('gliding, foam and falls leave it alone', () => {
    const t = trial([]), c = new DayClock(), rnd = makeRng(2); t.board.place(0, 0, -10, 9); const h0 = c.hour, b0 = c.bearing; let next = 0;
    t.run(120, (b, h, at) => { if (at > next) { next = at + rnd(); h.lean = rnd() * 2 - 1; h.low = rnd() < 0.5; } c.update(1 / 60, b, 30); }); expect(c.hour).toBe(h0); expect(c.bearing).toBe(b0); expect(c.pull).toBe(0);
    const b = carriedBoard(); b.foam = 0.9; ride(c, b, 5); b.foam = 0; b.mode = 'under'; ride(c, b, 5); expect(c.hour).toBe(h0);
  });
  test('a real ride moves it', () => { const t = trial([{ secs: 40, speed: 9.5, hollow: 0.3 }]), c = new DayClock(); onWave(t, 9); const h0 = c.hour; t.run(20, (b) => c.update(1 / 60, b, 0)); expect(c.hour).toBeGreaterThan(h0 + 0.15); expect(c.carried).toBe(true); });
  test('a turn off the top or a leap does not stop it, going out to sea does', () => { const c = new DayClock(), b = carriedBoard(); ride(c, b, 10); expect(c.pull).toBeGreaterThan(0.95); b.v.z = 4; ride(c, b, 2); expect(c.pull).toBeGreaterThan(0.95); ride(c, b, 3); expect(c.pull).toBeLessThan(0.5); });
  test('held, it stands still', () => { const c = new DayClock(), b = carriedBoard(); ride(c, b, 10); c.hold = true; rest(c, b, 0); ride(c, b, 3.1); const h = c.hour, a = c.bearing; ride(c, b, 60); expect(c.hour).toBe(h); expect(c.bearing).toBe(a); expect(c.carried).toBe(true); });
});

test('the sun comes round to the way she rides, slowly inside the picture', () => {
  const c = new DayClock(), b = carriedBoard(-1); let t = 0, most = 0, was = c.bearing, inside = -1; const RAD = Math.PI / 180;
  while (t < 30 && Math.abs(c.bearing + 76 * RAD) > 1 * RAD) { const off = Math.abs(c.bearing + 90 * RAD) / RAD, out = Math.max(0, off - 33); if (out === 0 && inside < 0) inside = t; c.update(1 / 60, b, out); t += 1 / 60; most = Math.max(most, Math.abs(c.bearing - was) / RAD * 60); was = c.bearing; }
  expect(most).toBeLessThan(14.1); expect(inside).toBeGreaterThan(8); expect(inside).toBeLessThan(14); expect(t).toBeLessThan(24);
});

test('no colour jumps', () => {
  const l = new Light(); const seen = (h: number): number[] => { l.at(h); return Object.values(l.c).flatMap((c) => [c.r, c.g, c.b]); }; let was = seen(0), most = 0;
  for (let i = 1; i <= 24 * 60 * 4; i++) { const h = (i / 240) % 24, now = seen(h); now.forEach((v, k) => { most = Math.max(most, Math.abs(v - was[k]!)); }); was = now; } expect(most).toBeLessThan(0.03); expect(paceAt(17.5)).toBeGreaterThan(0.6); expect(paceAt(17.5)).toBeLessThan(0.85);
});
test.each([['mid', 15, 17], ['lip', 19.2, 20.2]] as const)('%s never goes through grey from %f to %f', (key, from, to) => {
  const l = new Light(), hsl = { h: 0, s: 0, l: 0 }; for (let h = from; h <= to; h += 0.05) { l.at(h).c[key].getHSL(hsl); expect(hsl.s, `at ${h.toFixed(2)}`).toBeGreaterThan(0.12); }
});
