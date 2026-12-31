// Whatever happens, she stays in the picture and nothing stands before her: art bible section 2. Each of these moments was once a fault that a player met.
import { describe, expect, test } from 'vitest';
import { wrapAngle } from '../../../src/core/math.ts';
import { makeRng } from '../../../src/core/rng.ts';
import { Game } from '../../../src/game/game.ts';
import { Lens } from '../../../src/lens/lens.ts';
import { SEA } from '../../../src/world/layout.ts';
import { between, boardCut, herInPicture } from '../../helpers/eye.ts';
import { RIDERS } from '../../helpers/hands.ts';
import { putOn } from '../help/giants.ts';

const DEG = 180 / Math.PI, LYING = 16 / 9, UPRIGHT = 390 / 844, LONG = 120_000;
/** The player's own game on a wave of a reef. */
function on(name: string, seed: number, aspect: number): Game { const g = new Game(SEA, seed); g.lens.aspect = aspect; g.flow.go('play'); g.ghostly = false; expect(putOn(g, SEA.reefs.find((r) => r.name === name)!), name).not.toBe(0); return g; }
/** Hands of somebody who has never played. */
function clumsy(g: Game, seed: number): () => void { const rnd = makeRng(seed); let left = 0; return () => { if (--left > 0) return; left = 15 + rnd() * 75; const k = rnd(); g.hands.lean = k < 0.3 ? 0 : k < 0.5 ? 1 : k < 0.7 ? -1 : rnd() * 2 - 1; g.hands.low = rnd() < 0.4; }; }

test('after a wave the picture comes round to her course the short way', () => {
  let most = 0, fast = 0, watched = 0;
  for (const [name, seed] of [['Barn Door', 1], ['Salt Road', 2], ['Doorstep', 3], ['Keyhole', 4], ['Old Rope', 5], ['Spoon', 6]] as const) {
    const g = on(name, seed, LYING), { board: b, lens: l } = g; let rode = false, free = 9, was = 0, nose = 0; const course: number[] = [];
    for (let i = 0; i < 40 * 60; i++) {
      g.step(1 / 60); const st = b.o.st, wave = st.amp > 0.4 && st.near < 45 && b.r < 9 && b.r > -14; if (wave) rode = true; free = wave ? 0 : free + 1 / 60; nose += wrapAngle(Math.atan2(b.nose.z, b.nose.x) - nose); course.push(nose); const steady = i > 90 && Math.abs(nose - course[i - 90]!) < 0.4;
      if (rode && free > 0 && free < 8 && steady && b.mode === 'ride') { watched++; if (free > 0.5) most = Math.max(most, Math.abs(wrapAngle(l.yaw - nose)) * DEG); fast = Math.max(fast, Math.abs(wrapAngle(l.yaw - was)) * DEG * 60); } was = l.yaw;
    }
  }
  expect(watched).toBeGreaterThan(600); expect(most).toBeLessThan(60); expect(fast).toBeLessThan(60);
}, LONG);

describe.each([['lying', LYING], ['upright', UPRIGHT]] as const)('screen %s', (_name, aspect) => {
  test('a launch off the lip, the drop and the landing: all of her stays in the picture', () => {
    let flew = 0, cut = 0; for (const name of ['Keyhole', 'Glass House', 'Salt Road', 'Hopscotch', 'Grandfather']) {
      const g = on(name, 1, aspect), { board: b } = g, side = b.side; let after = 99; g.step(1 / 60);
      for (let i = 0; i < 460; i++) { const k = i - 200; g.hands.low = k > 4 && k < 76; g.hands.lean = k < 0 ? 0 : k < 20 ? side * -0.7 : k < 82 ? side : 0; g.step(1 / 60); after = b.mode === 'air' ? 0 : after + 1; if (b.mode === 'air') flew++; if (after < 40 && herInPicture(g.lens, b) !== 'whole') cut++; }
    } expect(flew).toBeGreaterThan(90); expect(cut).toBeLessThan(6);
  }, LONG);
  test('with the clumsiest hands she is never gone, and no hill of water stands before her for long', () => {
    let lost = 0, cut = 0, hidden = 0, longest = 0; for (const seed of [8, 9]) {
      const g = new Game(SEA, seed), { board: b, lens: l, world: w } = g, reef = SEA.reefs[(7 * (seed - 7) + 7) % SEA.reefs.length]!, hands = clumsy(g, 700 + seed); l.aspect = aspect; g.flow.go('play'); g.ghostly = false; g.startOnWave(reef.x, reef.z, 300 + 13 * (seed - 7)); let run = 0;
      for (let i = 0; i < 80 * 60; i++) { hands(); g.step(1 / 60); if (b.mode === 'under' || i < 5) continue; const h = herInPicture(l, b); if (h !== 'whole') cut++; if (h === 'lost') lost++; if (i % 3) continue; run = b.cover < 0.05 && between(w.sea, l, b) > 0.3 ? run + 0.05 : 0; hidden += run ? 0.05 : 0; longest = Math.max(longest, run); }
    } expect(lost).toBe(0); expect(cut).toBeLessThan(30); expect(longest).toBeLessThan(0.5) /* what players noticed was half a second and more */; expect(hidden).toBeLessThan(1);
  }, LONG);
  test('off a cliff the eye stays before the rock, and sees her', () => {
    const g = new Game(SEA, 7), { board: b } = g; g.flow.go('play'); g.ghostly = false; g.start(1000, 2200, Math.PI / 2); const l = new Lens(), wall = b.p.z - 4; l.aspect = aspect; l.land = (_x, z) => (z < wall ? 40 : -20);
    for (let i = 0; i < 240; i++) { g.step(1 / 60); l.update(g.moment.dt, b, g.world.sea); expect(l.eye.z).toBeGreaterThan(wall - 0.05); expect(herInPicture(l, b)).toBe('whole'); }
  });
});

test('upright, in a jump, her board is not cut by the edge', () => {
  let air = 0, cut = 0; for (const name of ['Doorstep', 'Organ Pipes', 'Milk Run', 'Honey']) { const g = on(name, 5, UPRIGHT), { board: b } = g, think = RIDERS.updown!(0); putOn(g, SEA.reefs.find((r) => r.name === name)!, 60); for (let i = 0; i < 1200; i++) { think(b, g.hands, i / 60); g.step(1 / 60); if (b.mode !== 'air' || b.airTime < 0.1) continue; air++; if (boardCut(g.lens, b)) cut++; } }
  expect(air).toBeGreaterThan(300); expect(cut / air).toBeLessThan(0.06); // 0.15 before
}, LONG);

test('the phone is turned: the very next picture has all of her in it', () => {
  const g = on('Barn Door', 1, LYING), { board: b, lens: l } = g, hands = clumsy(g, 5); let bad = 0, turns = 0;
  for (let i = 1; i < 40 * 60; i++) { hands(); if (i % 97 === 0) { l.aspect = l.aspect > 1 ? UPRIGHT : LYING; turns++; l.update(0, b, g.world.sea); if (b.mode !== 'under' && herInPicture(l, b) !== 'whole') bad++; } g.step(1 / 60); }
  expect(turns).toBeGreaterThan(20); expect(bad).toBe(0);
}, LONG);
