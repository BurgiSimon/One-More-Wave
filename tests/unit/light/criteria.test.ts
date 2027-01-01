// Acceptance criteria 2, 4 and 10 of design/gdd/clock-and-light.md, in the words they are written in. The others: clock.test.ts.
import { describe, expect, test } from 'vitest';
import { makeRng } from '../../../src/core/rng.ts';
import { Game } from '../../../src/game/game.ts';
import { DayClock } from '../../../src/light/clock.ts';
import { Light, paceAt } from '../../../src/light/light.ts';
import { SEA } from '../../../src/world/layout.ts';
import { trial } from '../../helpers/ride.ts';

const LONG = 240_000, /** A light that was let go sinks away for this long, seconds. */ SINKS = 3.05;

test('10: random hands on a sea without reefs, 20 minutes: the light never stirs', () => {
  const t = trial([]), c = new DayClock(), rnd = makeRng(11), h0 = c.hour; t.board.place(0, 0, -10, 9); let next = 0, most = 0;
  t.run(1200, (b, h, at) => { if (at > next) { next = at + 0.3 + rnd() * 2; h.lean = rnd() * 2 - 1; h.low = rnd() < 0.5; } c.update(1 / 60, b, 30); most = Math.max(most, c.pull); }); expect(most).toBe(0); expect(c.hour).toBe(h0);
}, LONG);

test('2: whatever she does without a breaking wave, hour, bearing and clouds stay bit for bit', () => {
  const rnd = makeRng(4), did = { sits: 0, glides: 0, pumps: 0, foam: 0, rip: 0, rides: 0 }, out = { x: 0, z: 0 }; let moved = 0, still = 0, stirred = 0;
  for (const [n, [x, z]] of ([...SEA.rips.map((r) => r.path[0]!), [1000, 2200], [600, 1900], [300, 1000]] as readonly (readonly [number, number])[]).entries()) {
    const g = new Game(SEA, 20 + n), { board: b, clock: c, hands: h, world: w } = g; g.flow.go('play'); g.ghostly = false; g.start(x, z); let free = 9, left = 0, low = false; const hands = n % 3 === 0 ? 'pumps' : n % 3 === 1 ? 'nothing' : 'anything';
    for (let i = 0; i < 45 * 60; i++) {
      if (hands === 'pumps') { h.low = i % 80 < 40; h.lean = 0; } else if (hands === 'anything' && --left <= 0) { left = 20 + rnd() * 90; h.lean = rnd() * 2 - 1; h.low = rnd() < 0.4; }
      const { hour, bearing, drift } = c; g.step(1 / 60); free = c.pulled ? 0 : free + 1 / 60; if (free < SINKS) { did.rides++; if (c.hour !== hour) moved++; continue; }
      if (c.hour !== hour || c.bearing !== bearing || c.drift !== drift) stirred++; still++; out.x = out.z = 0; w.rip(b.p.x, b.p.z, out); if (b.sitting > 0.5) did.sits++; else if (b.foam > 0.5) did.foam++; else if (Math.hypot(out.x, out.z) > 1) did.rip++; else if (h.low !== low) did.pumps++; else did.glides++; low = h.low;
    }
  }
  expect(stirred).toBe(0); expect(still).toBeGreaterThan(2 * 3600); expect(moved).toBeGreaterThan(0); for (const [k, v] of Object.entries(did)) expect(v, k).toBeGreaterThan(20);
}, LONG);

describe('4: no colour of the sky steps by more than 1/255 a picture', () => {
  test.each([[0, 6], [6, 12], [12, 18], [18, 24]] as const)('from %i to %i h', (from, to) => {
    const l = new Light(), seen = (h: number): number[] => { l.at(h % 24); return Object.values(l.c).flatMap((c) => [c.r, c.g, c.b]); }; let was = seen(from), worst = 0, at: number = from;
    for (let h: number = from; h < to; ) { h += paceAt(h) / 3600; const now = seen(h); for (let i = 0; i < now.length; i++) { const d = Math.abs(now[i]! - was[i]!); if (d > worst) { worst = d; at = h; } } was = now; }
    expect(worst, `at ${at.toFixed(2)} h`).toBeLessThan(1 / 255);
  }, LONG);
});
