// Hands off in a rip: design/gdd/riding.md, rule 11 and criterion 11.
import { beforeEach, describe, expect, test } from 'vitest';
import { keepIn } from '../../../src/core/store.ts';
import { Game } from '../../../src/game/game.ts';
import { shortest } from '../../../src/sea/field.ts';
import { SEA, type Rip } from '../../../src/world/layout.ts';

beforeEach(() => { const box = new Map<string, string>(); keepIn({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); }, removeItem: (k) => { box.delete(k); } }); });
const DT = 1 / 30, /** Seconds of the sea at which she is set into the lane: three different lines of a set. */ TIMES = [310, 343, 377];
/** How far along a rip (x, z) lies, and how far beside its middle. */
function where(r: Rip, x: number, z: number): { along: number; off: number; all: number } {
  let off = Infinity, along = 0, all = 0; for (let i = 0; i + 1 < r.path.length; i++) { const [ax, az] = r.path[i]!, [bx, bz] = r.path[i + 1]!, l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, px = shortest(x - ax), pz = shortest(z - az), t = Math.max(0, Math.min(l, px * ux + pz * uz)), d = Math.hypot(px - t * ux, pz - t * uz); if (d < off) { off = d; along = all + t; } all += l; } return { along, off, all };
}
/** She stands in the lane, `into` metres behind its beginning, nose out to sea. */
function inLane(r: Rip, at: number, into = 15): Game { const g = new Game(SEA, 7), b = g.board, [ax, az] = r.path[0]!, [bx, bz] = r.path[1]!, way = Math.atan2(bz - az, bx - ax); g.flow.go('play'); g.ghostly = false; g.start(ax + into * Math.cos(way), az + into * Math.sin(way), way, at); b.speed = 0; b.u = { x: 0, y: 0, z: 0 }; return g; }
/** What becomes of her hands off: seconds until she is out at its end, or what came instead. */
function drift(r: Rip, at: number): number | 'wave' | 'left' | 'sat' | 'slow' {
  const g = inLane(r, at), b = g.board; for (let t = 0; t < 55; t += DT) { g.step(DT); const q = where(r, b.p.x, b.p.z); if (q.along > q.all - 30 && q.off < 20) return t; if (g.clock.carried) return 'wave'; if (b.sitting > 0.5) return 'sat'; if (q.off > 25) return 'left'; } return 'slow';
}

describe('hands off in a rip', () => {
  const ends: (number | string)[][] = [], endsOf = (k: number): (number | string)[] => (ends[k] ??= TIMES.map((t) => drift(SEA.rips[k]!, t))), out = (e: (number | string)[]): number => e.filter((q) => typeof q === 'number').length;
  test.each(SEA.rips.map((_, k) => k + 1))('number %i carries her out within 55 s, through the waves beside it', (n) => { const e = endsOf(n - 1); expect(out(e), e.join(' ')).toBeGreaterThanOrEqual(TIMES.length - 1); }, 60_000);
  test('and nearly always', () => { const all = SEA.rips.flatMap((_, k) => endsOf(k)); expect(all).toHaveLength(SEA.rips.length * TIMES.length); expect(out(all)).toBeGreaterThanOrEqual(0.9 * all.length); }, 90_000);
  test('getting low there still asks for a wave: once, and the rip leaves her to the next one', () => {
    let carried = 0, all = 0; for (const r of SEA.rips.slice(3, 7)) for (const at of [300, 341]) { const g = inLane(r, at, 60); all++; for (let t = 0; t < 25; t += DT) { g.hands.low = t > 1 && t < 1.4; g.step(DT); if (g.clock.carried && g.clock.ride >= 3) { carried++; break; } } } expect(carried).toBeGreaterThanOrEqual(all - 2);
  }, 60_000);
});
