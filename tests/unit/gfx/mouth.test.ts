// The mouth of the tube as an eye inside sees it: the lip is drawn further on along the wave (src/gfx/mouth.ts), and only for that eye.
import { describe, expect, test } from 'vitest';
import { clamp, smooth } from '../../../src/core/math.ts';
import { Game } from '../../../src/game/game.ts';
import { bowed, DOWN, further, metresOf, Mouth, opening, toDrawn } from '../../../src/gfx/mouth.ts';
import { landed } from '../../../src/gfx/spray/wave.ts';
import { BOWED, VERTEX } from '../../../src/gfx/water.ts';
import { LIP } from '../../../src/sea/profile.ts';
import { spot, type Sea } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';
import LENS from '../../../data/lens.json' with { type: 'json' };

const M = LENS.mouth, RAD = Math.PI / 180, MORE = M.most * M.each, WIDE = Math.tan(45.7 * RAD), NARROW = Math.tan(19.8 * RAD);
/** Where a sun stands that is `aside` degrees beside the way along the wave, on the side of the beach, and `up` degrees high. */
const sun = (aside: number, up: number, side = 1): { x: number; y: number; z: number } => ({ x: side * Math.cos(aside * RAD) * Math.cos(up * RAD), y: Math.sin(up * RAD), z: -Math.sin(aside * RAD) * Math.cos(up * RAD) });

describe('the moment in which the lip is drawn', () => {
  test('goes on and never back, keeps its order along the wave, ends where the sheet is down, and is the sea its own for every other eye', () => {
    for (const more of [0.3, 1, MORE]) { let last = 0; for (let p = 0; p <= 6; p += 0.01) { const q = further(p, 0.9, more); expect(q).toBeGreaterThanOrEqual(p); expect(q).toBeGreaterThanOrEqual(last - 1e-9); if (p < DOWN) expect(q).toBeLessThanOrEqual(DOWN); if (p <= 1 || p >= DOWN) expect(q).toBe(p); last = q; } }
    for (let p = 0; p <= 6; p += 0.1) { expect(further(p, 0.9, 0)).toBe(p); expect(further(p, 0.2, 1), 'a wave that only spills has no lip to draw').toBe(p); }
  });
  test('is the same in the picture and in the spray that falls with it', () => {
    const text = /l\.phase = (min\([^;]*?\) \* smoothstep\(\.35, \.6, l\.hollow\)) \* max\(smoothstep\(-1\., 3\., r\)/.exec(VERTEX)?.[1]; expect(text).toBeDefined(); const shader = new Function('smoothstep', 'min', 'uInner', 'l', `return ${text!});`) as (...v: unknown[]) => number;
    for (const hollow of [0.4, 0.5, 0.9]) for (let p = 1.05; p < DOWN; p += 0.1) expect(shader(smooth, Math.min, { x: 1.2 }, { phase: p, hollow })).toBeCloseTo(further(p, hollow, 1.2), 6);
    expect(Number(/l\.phase > 1\. && l\.phase < ([\d.]+)\)/.exec(VERTEX)?.[1])).toBe(DOWN); // nothing before the crest topples and nothing behind the standing tube
  });
});

describe('the edge of the lip, seen by the eye in the tube', () => {
  test('comes down as the drops know it: the shader has the same sums', () => {
    const f = new Function('clamp', 'smoothstep', 'phase', 'hollow', BOWED.slice(BOWED.indexOf('{') + 1, BOWED.lastIndexOf('}')).replace('float t', 'const t')) as (c: typeof clamp, s: typeof smooth, phase: number, hollow: number) => number;
    for (let p = 0; p <= 7; p += 0.05) for (let h = 0; h <= 1; h += 0.1) expect(f(clamp, smooth, p, h)).toBeCloseTo(bowed(p, h), 9);
  });
  test('comes down in one bow: always faster, and it lies on the water where the lip is drawn furthest on', () => {
    let was = 0, step = 0; for (let p = 2.05; p <= 3.6; p += 0.05) { const v = bowed(p, 1); expect(v - was).toBeGreaterThanOrEqual(step - 1e-9); step = v - was; was = v; } expect(bowed(2, 1)).toBe(0); for (let p = 3.65; p <= 4.45; p += 0.05) expect(bowed(p, 1)).toBe(1);
  });
});

describe('the almond of sky', () => {
  test('has the sun in it: where that stands low it stays clear of the edge, also where the edge leans in over it', () => {
    for (const side of [1, -1]) for (const [aside, up, half] of [[14, 6.7, 45.7], [14, 12, 45.7], [33, 9.6, 48.9], [36, 4.8, 48.9]] as const) { const open = opening(Math.tan(half * RAD), sun(aside, up, side), side) / RAD; expect(open - M.lean * up - aside, `${aside} ${up}`).toBeGreaterThan(0); expect(open).toBeLessThan(half); }
  });
  test('is no wider than it must be: at noon, and with the sun behind her, the sheet comes down where the picture wants it', () => { for (const s of [sun(14, 55), sun(120, 5), sun(-30, 5)]) expect(opening(WIDE, s, 1) / RAD).toBeCloseTo(M.open, 5); });
  test('lies inside a tall narrow picture too', () => { expect(opening(NARROW, sun(14, 8), 1)).toBeLessThan(Math.atan(NARROW)); });
});

describe('an eye in the tube', () => {
  /** A hollow place on the first wave of a ride, and the eye `back` metres of a wave of size 1 behind the curl. */
  const ride = (): { sea: Sea; k: number; side: number; at: (near: number) => number } | null => { for (let seed = 1; seed < 40; seed++) { const g = new Game(SEA, seed), reef = SEA.reefs[(seed * 7 + 1) % SEA.reefs.length]!; g.flow.go('watch'); g.startOnWave(reef.x, reef.z, 300); for (let i = 0; i < 240; i++) g.step(1 / 60); const b = g.board, { st } = b.o; if (b.mode !== 'ride' || st.hollow < 0.75 || st.amp < 0.8) continue;
    const sea = g.world.sea, o = spot(), side = st.side < 0 ? -1 : 1, x0 = b.p.x; return { sea, k: b.line, side, at: (near) => { let x = x0; for (let i = 0; i < 40; i++) { const d = sea.atLip(x, b.line, o).st.near - near; if (Math.abs(d) < 0.01) break; x -= side * clamp(d, -2, 2); } return x; } }; } return null; };
  const here = ride()!;
  test('sees the sheet come down before it, where it would else come down beside it', () => {
    expect(here).not.toBeNull(); const { sea, k, side, at } = here, open = 31 * RAD, m = new Mouth(), o = spot(); let closed = 0, n = 0;
    for (let near = -4.5; near >= -8; near -= 0.5) { const x = at(near), g = Math.max(1, sea.atLip(x, k, o).st.amp), ez = sea.crestZ(k, x) - 2.5 * g, far = (ez - sea.crestZ(k, x) + M.edge * g) / Math.tan(open), want = m.wants(sea, k, side, x, ez, open); n++; expect(want).toBeGreaterThanOrEqual(0); expect(want).toBeLessThanOrEqual(M.most);
      const q = toDrawn(sea, x + side * far, sea.atLip(x + side * far, k, o), want * M.each); if (landed(q.st.phase, q.st.hollow) > 0.1 || want === M.most) closed++; }
    expect(closed).toBe(n);
  });
  test('and no other eye: outside nothing is drawn further on, and when she comes out the lip goes back softly, to the last bit', () => {
    const { sea, k, side, at } = here, m = new Mouth(), x = at(-6), z = sea.crestZ(k, x) - 2.5, go = (cover: number, t: number): void => { for (let i = 0; i < t * 60; i++) m.step(sea, k, side, x, z, 31 * RAD, cover, 1 / 60); };
    go(0, 1); expect(m.now.x).toBe(0); expect(m.now.y).toBe(0); go(1, 1); expect(m.now.y).toBeGreaterThan(0.95); expect(m.now.x).toBeGreaterThan(0.5); expect(metresOf(m.now.x)).toBeLessThanOrEqual(M.most); const was = m.now.x; go(0, 1 / 60); expect(m.now.x).toBeGreaterThan(0.95 * was); go(0, 8); expect(m.now.x).toBe(0); expect(m.now.y).toBe(0);
  });
  test('the edge of the lip is drawn where the spray that falls from it starts', () => { const { sea, k, at } = here, x = at(0), o = spot(), was = { ...sea.atLip(x, k, o).p }; toDrawn(sea, x, o, 0); expect(o.p).toEqual(was); toDrawn(sea, x, o, 1); expect(o.p.y).toBeLessThan(was.y); expect(sea.sOf(LIP, o.st, o.sh)).toBeCloseTo(o.s, 6); });
});
