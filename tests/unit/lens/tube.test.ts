// In the closing tube the light in its mouth stays in the picture, and whatever has pulled the eye to her lets go of it again: art bible section 2, last checks on 97c44d0 (eye-1, eye-3). All kinds of hands on many reefs: node tools/probe/sight.mjs
import { describe, expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { Lens } from '../../../src/lens/lens.ts';
import { SEA } from '../../../src/world/layout.ts';
import { hidden, mouthOut } from '../../helpers/eye.ts';
import { RIDERS } from '../../helpers/hands.ts';
import { putOn } from '../help/giants.ts';

const LYING = 16 / 9, UPRIGHT = 390 / 844, LONG = 120_000, KINDS = [['lying, lively', LYING, false], ['lying, calm', LYING, true], ['upright, lively', UPRIGHT, false], ['upright, calm', UPRIGHT, true]] as const;
interface Seen { /** The longest time without a break, seconds: the mouth outside the picture under the roof, she hidden, the eye right above her. */ mouth: number; hid: number; above: number; /** In how many tenths of a second the eye moved by more than 2.5 m against her. */ leaps: number }
/** Rides a wave of `name` with the hands of `who` for `sec` seconds and watches through the eyes of `kinds`. */
function watch(name: string, who: string, seed: number, sec: number, kinds: readonly (typeof KINDS)[number][]): (Seen & { kind: string })[] {
  const g = new Game(SEA, seed), b = g.board, { sea } = g.world, think = RIDERS[who]!(seed * 31 + name.length); g.flow.go('watch'); g.flow.go('play'); g.ghostly = false; expect(putOn(g, SEA.reefs.find((r) => r.name === name)!, 14 + 23 * (seed % 3)), name).not.toBe(0);
  const eyes = kinds.map(([kind, aspect, calm]) => { const l = new Lens(); l.aspect = aspect; l.calm = calm; l.land = (x, z) => g.world.land(x, z); return { l, now: { mouth: 0, hid: 0, above: 0 }, was: [NaN, 0, 0], o: { kind, mouth: 0, hid: 0, above: 0, leaps: 0 } }; });
  for (let i = 0; i < sec * 60; i++) { think(b, g.hands, i / 60); g.step(1 / 60); for (const e of eyes) {
    const { l, now, was, o } = e; l.update(g.moment.dt, b, sea); if (i % 6 === 0) { const at = [l.eye.x - b.p.x, l.eye.y - b.p.y, l.eye.z - b.p.z]; if (b.mode !== 'under' && b.under === 0 && Math.hypot(...at.map((v, k) => v - was[k]!)) > 2.5) o.leaps++; e.was = b.mode === 'under' ? [NaN, 0, 0] : at; } if (i < 6 || i % 3) continue;
    const is = { mouth: b.mode === 'ride' && b.cover > 0.4 && mouthOut(sea, l, b), hid: b.mode !== 'under' && hidden(sea, l, b), above: b.mode === 'ride' && Math.hypot(l.eye.x - b.p.x, l.eye.z - b.p.z) < 2.4 }; for (const k of ['mouth', 'hid', 'above'] as const) { now[k] = is[k] ? now[k] + 0.05 : 0; o[k] = Math.max(o[k], now[k]); }
  } }
  return eyes.map((e) => e.o);
}

describe('low through the tube of a giant, until it closes behind her', () => {
  // the mouth was away for up to 5.7 s: the eye went beside her, though she could be seen from behind
  test.each(['Grandfather', 'Cathedral', 'Thunderhead'])('%s: its mouth stays in the picture, and she is seen', (name) => { for (const o of watch(name, 'low', 21, 20, KINDS)) { expect(o.mouth, o.kind).toBeLessThan(1); expect(o.hid, o.kind).toBeLessThan(0.35); } }, LONG);
});
// the leash held itself: with her in the middle no turn of the picture was asked for, and the eye stayed above her hat for up to 14 s
test.each([['low', 5], ['wild', 23]] as const)('an eye that was pulled above her comes away again: Barn Door, hands: %s', (who, seed) => { for (const o of watch('Barn Door', who, seed, 34, [KINDS[3]])) { expect(o.above).toBeLessThan(4); } }, LONG);
// 17 of them with the calm lens on these three rides before, 8 without its own limit
test('the calm lens moves the eye softly on giants too', () => { let leaps = 0; for (const name of ['Grandfather', 'Cathedral', 'The Attic']) for (const o of watch(name, 'updown', 21, 20, [KINDS[1], KINDS[3]])) leaps += o.leaps; expect(leaps).toBeLessThan(4); }, LONG);
