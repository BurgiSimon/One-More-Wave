// design/gdd/riding.md rules 6, 10 and 15: what the water does with her where it leans over her, foams or towers.
import { describe, expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import type { Board, Hands } from '../../../src/ride/board.ts';
import { SEA } from '../../../src/world/layout.ts';
import { onWave, trial } from '../../helpers/ride.ts';

/** A game whose board sits on one reef's wave, `near` metres ahead of the curl and `s` behind the crest (both times its size), once the curl has run `from`..`to` metres. */
function ride(name: string, from: number, to: number, near: number, s: number, dive: number, speed = 12, seed = 7): Game {
  const g = new Game(SEA, seed), w = g.world, reef = SEA.reefs.find((r) => r.name === name)!, side = reef.right ? 1 : -1; w.settle(reef.x, reef.z); g.flow.go('play'); g.ghostly = false;
  for (let t = 240; t < 400; t += 0.25) { w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); const q = w.sea.breaks.find((k) => k.reef.id === reef.id && (side > 0 ? k.zetaR : k.zetaL) > from && (side > 0 ? k.zetaR : k.zetaL) < to); if (q) { const big = Math.max(1, side > 0 ? q.sizeR : q.sizeL); g.board.place((side > 0 ? q.xr : q.xl) + side * near * big, q.line, s * big, speed, dive, side); return g; } }
  throw new Error(`no wave on ${name}`);
}

describe('under the roof', () => {
  /** Low into the tube, then `up` seconds of steering up its wall from second `at` on. */
  const seen = new Map<string, { hangs: number; falls: number; inside: number }>(), steer = (name: string, at: number, up: number): { hangs: number; falls: number; inside: number } => {
    const key = `${name} ${at} ${up}`, before = seen.get(key); if (before) return before; const g = ride(name, 60, 90, 8, -4, 0.4), b = g.board, out = { hangs: 0, falls: 0, inside: 0 }; let long = 0, was: Board['mode'] = 'ride';
    for (let i = 0; i < (at + 3) * 60; i++) { const t = i / 60, far = t >= at && t < at + up; g.hands.lean = far ? b.side : 0; g.hands.low = t < at; g.step(1 / 60); long = b.mode === 'ride' && b.up.y < -0.35 ? long + 1 / 60 : 0; out.hangs = Math.max(out.hangs, long); if (b.mode === 'under' && was !== 'under') out.falls++; was = b.mode; if (b.cover > 0.5) out.inside += 1 / 60; } seen.set(key, out); return out;
  };
  const HOLLOW = ['Glass House', 'The Shoulder', 'Organ Pipes'].flatMap((name) => [3, 4, 5].map((at) => [name, at] as const));
  test('nobody hangs head down from the lip for longer than a moment, whatever she steers', () => { for (const [name, at] of HOLLOW) for (const up of [0.5, 4]) expect(steer(name, at, up).hangs, `${name} from ${at} s, ${up} s up`).toBeLessThan(1.7); });
  test('who steers on up into it slips off softly, now and then', () => { const falls = HOLLOW.reduce((n, [name, at]) => n + steer(name, at, 4).falls, 0); expect(falls).toBeGreaterThan(0); });
  test('who lets go in time slides down the wall and keeps the ride', () => { let falls = 0, inside = 0; for (const [name, at] of HOLLOW) { const r = steer(name, at, 0.5); falls += r.falls; inside += r.inside; } expect(falls).toBeLessThan(2); expect(inside).toBeGreaterThan(HOLLOW.length); });
});

describe('out to sea through white water', () => {
  /** Seconds until the bore of a wave of this size is behind her, the slowest she gets, and how far it takes her back. */
  const wade = (size: number, ahead: number, low: boolean): { secs: number; slow: number; back: number; ducks: number } => {
    const t = trial([{ secs: 40, speed: 9.5, hollow: 0.2 }], 1, size); t.run(12); onWave(t, ahead * size, -8 * size, 8.5, -Math.PI / 2); const line = t.board.line, z0 = t.board.p.z, out = { secs: 99, slow: 99, back: 0, ducks: 0 };
    const think = (b: Board, h: Hands): void => { const e = Math.PI / 2 - Math.atan2(b.nose.z, b.nose.x); h.lean = Math.abs(e) < 0.1 ? 0 : Math.max(-1, Math.min(1, e * 3)); h.low = low; };
    for (let i = 0; i < 200 && out.secs === 99; i++) { t.run(0.1, think); if (t.board.r > 13 || t.board.line !== line) out.secs = i / 10; out.slow = Math.min(out.slow, t.board.speed); out.back = Math.max(out.back, z0 - t.board.p.z); } out.ducks = t.log.filter((l) => l.e === 'duck').length; expect(t.log.map((l) => l.e)).not.toContain('fall'); return out;
  };
  test.each([0.95, 1.6, 2])('a bore of size %d lets her through, and sooner when she is low', (size) => {
    for (const ahead of [-20, -30, -60]) { const up = wade(size, ahead, false), low = wade(size, ahead, true); expect(up.secs, `standing ${ahead}`).toBeLessThan(6); expect(up.back).toBeLessThan(12); expect(low.ducks).toBe(1); expect(low.secs).toBeLessThan(up.secs); expect(low.slow).toBeGreaterThan(5); expect(low.back).toBeLessThan(6); }
  });
  test('whoever goes with it is still carried to the beach, low or not', () => { for (const low of [false, true]) { const t = trial([{ secs: 40, speed: 9.5, hollow: 0.2 }], 1, 1.6); t.run(12); onWave(t, -48, -8, 8.5, Math.PI / 2); const z = t.board.p.z; t.run(4, (_b, h) => { h.low = low; }); expect(z - t.board.p.z).toBeGreaterThan(24); expect(t.log.map((l) => l.e)).not.toContain('duck'); } });
});

describe('the back of a giant', () => {
  test.each([['Grandfather', 20, 7, 1], ['Cathedral', 8, 7, 0.1], ['The Attic', 8, 7, 0.1], ['Thunderhead', 8, 7, 0.1]] as const)('%s holds nobody behind its crest for long', (name, near, r, dive) => { // held: within 8 m of one distance
    const g = ride(name, 90, 120, near, r, dive), b = g.board, way: number[] = []; let held = 0;
    for (let i = 0; i < 12 * 60; i++) { g.step(1 / 60); const o = b.o; if (o.st.amp < 0.3 || o.big < 1.4 || o.m < 4 || o.m > 60) { way.length = 0; continue; } way.push(o.m); let k = way.length - 1, lo = o.m, hi = o.m; while (k > 0 && hi - lo <= 8) { k--; lo = Math.min(lo, way[k]!); hi = Math.max(hi, way[k]!); } held = Math.max(held, (way.length - k) / 60); }
    expect(held).toBeLessThan(4.5);
  });
});
