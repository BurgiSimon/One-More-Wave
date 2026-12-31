// The eye never loses her behind the wave, on giants above all: art bible section 2, story water-005, finding G1 of the round on 5ade692. All kinds of hands on many reefs: node tools/probe/sight.mjs
import { describe, expect, test } from 'vitest';
import { makeRng } from '../../../src/core/rng.ts';
import { Game } from '../../../src/game/game.ts';
import { landed as onTheWater } from '../../../src/gfx/spray/wave.ts';
import { Lens } from '../../../src/lens/lens.ts';
import { landed, Sight } from '../../../src/lens/sight.ts';
import { SEA } from '../../../src/world/layout.ts';
import { drowned, hidden, wet } from '../../helpers/eye.ts';
import { RIDERS } from '../../helpers/hands.ts';
import { putOn } from '../help/giants.ts';

const LYING = 16 / 9, UPRIGHT = 390 / 844, SEC = 20, SEED = 5, LONG = 120_000;
interface Seen { /** Seconds she was hidden, and the longest time without a break. */ sum: number; longest: number; /** The fastest the eye moved against her, metres a second, her own leaps left out. */ fast: number; /** Share of the time the wave had moved the eye by more than a metre. */ moved: number }
/** Rides a wave of `name` with the hands of `who` and watches through two eyes at once, screen lying and upright. */
function watch(name: string, who: string, sight = true): Seen[] {
  const g = new Game(SEA, SEED), b = g.board, { sea } = g.world, think = RIDERS[who]!(SEED * 31 + name.length); g.flow.go('watch'); g.flow.go('play'); g.ghostly = false; expect(putOn(g, SEA.reefs.find((r) => r.name === name)!, 60), name).not.toBe(0);
  const eyes = [LYING, UPRIGHT].map((aspect) => { const l = new Lens(); l.aspect = aspect; l.land = (x, z) => g.world.land(x, z); return { l, x: 0, y: 0, z: 0, run: 0, n: 0, o: { sum: 0, longest: 0, fast: 0, moved: 0 } as Seen }; }); let { x, y, z } = b.p;
  for (let i = 0; i < SEC * 60; i++) {
    think(b, g.hands, i / 60); g.step(1 / 60); const leap = Math.hypot(b.p.x - x, b.p.y - y, b.p.z - z) * 60 > 45; ({ x, y, z } = b.p);
    for (const e of eyes) {
      const { l, o } = e; l.update(g.moment.dt, b, sea); const ex = l.eye.x - x, ey = l.eye.y - y, ez = l.eye.z - z, fast = Math.hypot(ex - e.x, ey - e.y, ez - e.z) * 60; e.x = ex; e.y = ey; e.z = ez; if (i < 6) continue;
      if (b.mode === 'under' || b.under > 0) { e.run = 0; continue; } e.n++; if (!leap) o.fast = Math.max(o.fast, fast); if (Math.hypot(l['mend'].x, l['mend'].y, l['mend'].z) > 1) o.moved++; if (!sight || i % 3) continue;
      if (hidden(sea, l, b)) { e.run += 0.05; o.sum += 0.05; o.longest = Math.max(o.longest, e.run); } else e.run = 0;
    }
  }
  return eyes.map((e) => { e.o.moved /= e.n; return e.o; });
}

describe('on giants no wave, no lip and no white water stands between the eye and her for long', () => {
  // most of these hid her for .65 to 1.05 s at a stretch before
  test.each([['The Attic', 'wild'], ['Grandfather', 'hang'], ['Cathedral', 'updown'], ['Thunderhead', 'updown'], ['Old Mountain', 'wild']])('%s, hands: %s', (name, who) => { for (const o of watch(name, who)) { expect(o.longest).toBeLessThan(0.55); expect(o.sum).toBeLessThan(0.6); expect(o.fast).toBeLessThan(100); } }, LONG);
});
test('who rides calmly has the picture she always had: the wave does not move the eye', () => { for (const [name, who] of [['Grandfather', 'off'], ['The Attic', 'high'], ['Barn Door', 'off'], ['Honey', 'high']] as const) for (const o of watch(name, who, false)) expect(o.moved, `${name} ${who}`).toBeLessThan(0.08); }, LONG);

describe('what the eye reckons with is the wave that is drawn', () => {
  test('the thrown sheet falls as it does in the picture', () => { for (let p = 0; p < 7; p += 0.13) for (const h of [0, 0.4, 0.5, 1]) expect(landed(p, h)).toBe(onTheWater(p, h)); });
  test('it says where the way is cut as well as a slow, careful look does', () => {
    const g = new Game(SEA, SEED), b = g.board, { sea } = g.world, s = new Sight(), rnd = makeRng(3); g.flow.go('watch'); expect(putOn(g, SEA.reefs.find((r) => r.name === 'Grandfather')!, 60)).not.toBe(0); let same = 0, n = 0, cut = 0;
    for (let i = 0; i < 600; i++) {
      g.step(1 / 60); if (i % 10 || b.mode !== 'ride' || drowned(sea, b)) continue; const ax = b.p.x, ay = b.p.y + 1.2, az = b.p.z; if (wet(sea, ax, ay, az)) continue; const bx = ax - b.side * (3 + 7 * rnd()), by = ay + 8 * rnd() - 3, bz = az - 10 * rnd() + 2;
      let at = 1; for (let k = 1; k <= 60 && at === 1; k++) { const t = k / 60; if (wet(sea, ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)) at = t; } s.look(sea, b.line, ax, bx); const f = s.free(ax, ay, az, bx, by, bz, 1.2); n++; if (at < 1) cut++; if (Math.abs(f - at) < 0.2) same++;
    }
    expect(n).toBeGreaterThan(30); expect(cut).toBeGreaterThan(5); expect(same / n).toBeGreaterThan(0.85);
  }, LONG);
});
