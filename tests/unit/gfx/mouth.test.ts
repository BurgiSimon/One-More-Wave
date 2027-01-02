// The mouth of the tube as an eye inside sees it: the lip is drawn further on along the wave (src/gfx/mouth.ts), and only for that eye.
import { Vector4 } from 'three';
import { describe, expect, test } from 'vitest';
import { clamp, lerp, smooth } from '../../../src/core/math.ts';
import { Game } from '../../../src/game/game.ts';
import { atEdge, begins, bowed, DONE, DOWN, further, metresOf, Mouth, opening, share, toDrawn } from '../../../src/gfx/mouth.ts';
import { landed } from '../../../src/gfx/spray/wave.ts';
import { BOWED, FURTHER, SHARE, VERTEX } from '../../../src/gfx/water.ts';
import { LIP, readProfile, uAtRest } from '../../../src/sea/profile.ts';
import { phaseAt, spot, type Sea } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';
import LENS from '../../../data/lens.json' with { type: 'json' };

const M = LENS.mouth, RAD = Math.PI / 180, MORE = M.most * M.each, WIDE = Math.tan(45.7 * RAD), NARROW = Math.tan(19.8 * RAD);
/** Where a sun stands that is `aside` degrees beside the way along the wave, on the side of the beach, and `up` degrees high. */
const sun = (aside: number, up: number, side = 1): { x: number; y: number; z: number } => ({ x: side * Math.cos(aside * RAD) * Math.cos(up * RAD), y: Math.sin(up * RAD), z: -Math.sin(aside * RAD) * Math.cos(up * RAD) });

describe('the moment in which the lip is drawn', () => {
  test('goes on and never back, keeps its order along the wave, has no crease, goes over softly into the standing tube, and is the sea its own for every other eye', () => {
    for (const more of [0.3, 1, MORE]) { let last = 0, was = 0; for (let p = 0; p <= 6; p += 0.01) { const q = further(p, 0.9, more), step = q - last; expect(q).toBeGreaterThanOrEqual(p - 1e-9); expect(step).toBeGreaterThanOrEqual(-1e-9); if (p > 0.02) expect(Math.abs(step - was), `a crease at ${p}: the light makes a jagged line of it`).toBeLessThan(0.002); if (p < DOWN) expect(q).toBeLessThanOrEqual(DOWN + 0.2); if (p <= 1 || p >= DONE) expect(q).toBe(p); last = q; was = step; } }
    for (let p = 0; p <= 6; p += 0.1) { expect(further(p, 0.9, 0)).toBe(p); expect(further(p, 0.2, 1), 'a wave that only spills has no lip to draw').toBe(p); }
  });
  test('is the same in the picture and in the spray that falls with it', () => {
    const js = FURTHER.replace(/float (\w+)\(([^)]*)\) \{/g, (_, name: string, args: string) => `function ${name}(${args.replaceAll('float ', '')}) {`).replaceAll('float ', 'const '), shader = new Function('smoothstep', 'min', 'max', 'abs', `${js} return further;`)(smooth, Math.min, Math.max, Math.abs) as (phase: number, m: number) => number;
    expect(VERTEX).toContain('further(l.phase, uInner.x * smoothstep(.35, .6, l.hollow) * m * hers(l))'); expect(VERTEX).toContain('further(l.phase, uInner.x * smoothstep(.35, .6, l.hollow) * share(7.1, uInner.z) * hers(l))'); for (const hollow of [0.4, 0.5, 0.9]) for (const more of [0.2, 1.2]) for (let p = 0; p < 7; p += 0.1) expect(shader(p, more * smooth(0.35, 0.6, hollow))).toBeCloseTo(further(p, hollow, more), 6);
  });
});

describe('where she stands', () => {
  interface Line { x: number; c: number; b: number; a: number; amp: number; phase: number; hollow: number }
  /** The shader's own sums: in which moment of breaking a place of the sheet is drawn, told where she is and how the lip is drawn. */
const part = (name: string): string => { const from = VERTEX.search(new RegExp(`(?:float|Line) ${name}\\(`)); let i = VERTEX.indexOf('{', from), deep = 1; while (deep) deep += { '{': 1, '}': -1 }[VERTEX[++i]!] ?? 0; return VERTEX.slice(from, i + 1); };
  const js = ['inSmall', 'lesser', 'further', 'landed', 'bowed', 'hits', 'share', 'hers', 'shut', 'struck'].map((name) => part(name).replace(/^(?:float|Line) (\w+)\(([^)]*)\)/, (_, name: string, args: string) => `function ${name}(${args.replace('inout ', '').replace(/\w+ (\w+)/g, '$1')})`)).join('\n').replace(/\bfloat (?=\w+ =)/g, 'let ');
  const env = { smoothstep: smooth, clamp, mix: lerp, min: Math.min, max: Math.max, abs: Math.abs, vec2: Math.hypot, length: (v: number) => v }, asks = (want: string) => { const f = new Function(...Object.keys(env), 'uInner', 'uRider', 'l', 's', `${js}\nreturn ${want};`) as (...v: unknown[]) => number; return (l: Line, s: number, inner: object, rider: object): number => f(...Object.values(env), inner, rider, { ...l }, s); }, moment = asks('shut(l, s, 0).phase'), white = asks('struck(l)');
  const at = (r: number, phase: number, hollow: number): Float64Array => { const o = new Float64Array(3); readProfile(uAtRest(r), phase, hollow, o); return o; };
  /** Metres from where the sea has the water `r` behind the crest to where it is drawn, while she is at `rest`. */
  const off = (l: Line, rest: number, r: number, inner = { x: MORE, y: 1, z: begins(rest, l.amp) }): number => { const a = at(r, l.phase, l.hollow), b = at(r, moment(l, r * l.amp, inner, { x: 0, y: rest * l.amp }), l.hollow); return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!) * l.amp; };
  test('the drawn water is the sea its own, under the whole board, from the foot of the wall up to the lip and on a giant as well: she never sinks into the roof', () => {
    let roof = 0; for (const amp of [1, 1.6, 2.1, 4]) for (let near = 1; near > -5; near -= 0.5) for (let rest = -5; rest < 8; rest += 0.2) { const l = { x: 0, c: 0, b: 1, a: 0, amp, phase: phaseAt(near, 0.9), hollow: 0.9 }; for (const d of [-1.45, -0.7, 0, 0.7, 1.45]) expect(off(l, rest, rest + d / amp), `size ${amp}, ${near} m from the curl, ${rest} behind the crest, ${d} m along the board`).toBeLessThan(0.05); roof = Math.max(roof, off(l, 0.4, 0.8, { x: MORE, y: 1, z: -1 })); }
    expect(roof, 'without it the roof goes through her').toBeGreaterThan(0.5);
  });
  test('and the mouth keeps its bow while she rides the wall: only where she climbs to the lip the roof goes up before her, and its edge last', () => {
    for (const amp of [1, 2.1, 4]) { for (let rest = -9; rest < -2.8; rest += 0.1) expect(begins(rest, amp)).toBe(-1); expect(atEdge(new Vector4(MORE, 1, begins(0.4, amp), 0))).toBeGreaterThan(0.99 * MORE); expect(atEdge(new Vector4(MORE, 1, begins(7.5, amp), 0))).toBe(0); }
  });
  test('the floor before the wall is never bent, and the white water where the sheet comes down rises in every column by how far its edge is down: a border on the floor folds the rings like paper', () => {
    const inner = { x: MORE, y: 1, z: -1, w: 0 }, her = { x: 3, y: -12 }; let last = 0; for (let near = 6; near > -8; near -= 0.1) { const l = { x: 0, c: 0, b: 1, a: 0, amp: 2.1, phase: phaseAt(near, 0.9), hollow: 0.9 }; for (let s = -50; s < -2.2; s += 0.5) expect(moment(l, s, inner, her), `${near} ${s}`).toBe(l.phase);
      const down = bowed(further(l.phase, 0.9, MORE), 0.9), much = white(l, 0, inner, her); if (down < 0.8) expect(much).toBe(0); expect(white(l, 0, { ...inner, w: 1 }, her), 'where the tube ends the foam stays longer than the sheet').toBeGreaterThanOrEqual(much); if (down > 0.99) expect(much).toBeGreaterThan(0.99); if (l.phase < 4) { expect(much).toBeGreaterThanOrEqual(last - 1e-9); last = much; } }
  });
  test('where the tube comes to its end the sheet goes up again and its foam stays on the water, until the eye is out of the tube', () => {
    const her = { x: 3, y: -12 }, l = { x: 0, c: 0, b: 1, a: 0, amp: 2.1, phase: 4, hollow: 0.35 }, much = (y: number, w: number): number => white(l, 0, { x: 0, y, z: -1, w }, her);
    expect(bowed(l.phase, l.hollow), 'the sheet is up').toBe(0); expect(much(1, 0), 'and no end is near').toBe(0); expect(much(1, 1)).toBeGreaterThan(0.9); let last = 1; for (let y = 1; y >= 0; y -= 0.05) { const now = much(y, 1); expect(now).toBeLessThanOrEqual(last + 1e-9); expect(last - now, 'in no step').toBeLessThan(0.12); last = now; } expect(much(0, 1)).toBe(much(0, 0));
  });
  test('the shader has the same sums', () => { const f = new Function('smoothstep', 'r', 'from', SHARE.slice(SHARE.indexOf('{') + 1, -1)) as (s: typeof smooth, r: number, from: number) => number; for (let r = -12; r < 12; r += 0.5) for (const from of [-1, 1.3, 12]) expect(f(smooth, r, from)).toBeCloseTo(share(r, from), 9); expect(VERTEX).toContain('share(r, uInner.z)'); });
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
  /** The eye goes along the wave from `from` to `to` metres of the curl in `time` seconds, `r` metres before its crest; what is drawn at every step. */
  const goes = (m: Mouth, from: number, to: number, time: number, tube = 1, r = 2): { x: number; y: number }[] => { const { sea, k, side, at } = here, a = at(from), b = at(to), n = Math.round(time * 60), all = []; for (let i = 0; i <= n; i++) { const x = a + ((b - a) * i) / n; m.step(sea, k, side, x, sea.crestZ(k, x) - r * Math.max(1, sea.atLip(x, k, spot()).st.amp), 31 * RAD, tube, 1 / 60); all.push({ x: m.now.x, y: m.now.y }); } return all; };
  test('sees the sheet come over it with the wave, never like a lid: nothing outside, no jump on the way in, closed inside, no jump on the way out, gone outside', () => {
    const m = new Mouth(), still = goes(m, 9, 5, 1); expect(still.at(-1)!.x).toBeLessThan(1e-3); expect(still.at(-1)!.y).toBeLessThan(1e-3);
    const into = goes(m, 5, -6, 2.5), deep = goes(m, -6, -6.2, 1), out = goes(m, -6.2, 9, 3); for (const way of [into, deep, out]) for (let i = 1; i < way.length; i++) { expect(Math.abs(way[i]!.x - way[i - 1]!.x), 'the whole way takes more than half a second').toBeLessThan(MORE / 30); expect(Math.abs(way[i]!.y - way[i - 1]!.y)).toBeLessThan(1 / 30); }
    expect(into[Math.round(into.length * 0.5)]!.x, 'it begins before she is covered').toBeGreaterThan(0.1); expect(deep.at(-1)!.y).toBeGreaterThan(0.95); expect(deep.at(-1)!.x).toBeGreaterThan(0.5); expect(metresOf(deep.at(-1)!.x)).toBeLessThanOrEqual(M.most); goes(m, 9, 9.1, 1); expect(m.now.x).toBeLessThan(1e-3); expect(m.now.y).toBeLessThan(1e-3);
  });
  test('and no other eye: one on the beach side or behind the crest, or one that does not look as in a tube, has the sea its own', () => {
    for (const [tube, r] of [[0, 2], [1, 8], [1, -5]] as const) { const m = new Mouth(); for (const q of goes(m, 5, -6, 2.5, tube, r)) { expect(q.x).toBe(0); expect(q.y).toBe(0); } }
  });
  test('knows that the tube comes to its end by the wave round it, which grows less hollow: a hollow that stays or grows is no end', () => {
    let hollow = 0.9; const sea = { shape: (_x: number, _k: number, sh: { c: number }) => { sh.c = 0; }, state: (_x: number, _k: number, _c: number, st: { hollow: number; amp: number; near: number }) => { st.hollow = hollow; st.amp = 1; st.near = -5; } } as unknown as Sea, m = new Mouth(), rides = (change: number, steps: number): number => { for (let i = 0; i < steps; i++) { hollow += change / 60; m.step(sea, 0, 1, 0, -2, 31 * RAD, 1, 1 / 60); } return m.now.w; };
    expect(rides(0, 60)).toBeLessThan(0.01); expect(rides(-0.3, 30)).toBeGreaterThan(0.9); expect(rides(0.2, 60)).toBeLessThan(0.02);
  });
  test('an eye that is set to another place has the lip there at once: only water moves', () => { const m = new Mouth(), once = goes(m, -6, -6.01, 1 / 60)[0]!, { x, y } = goes(new Mouth(), -6, -6.01, 2).at(-1)!; expect(once.x).toBeCloseTo(x, 1); expect(once.y).toBeCloseTo(y, 1); });
  test('the edge of the lip is drawn where the spray that falls from it starts', () => { const { sea, k, at } = here, x = at(0), o = spot(), was = { ...sea.atLip(x, k, o).p }; toDrawn(sea, x, o, 0); expect(o.p).toEqual(was); toDrawn(sea, x, o, 1); expect(o.p.y).toBeLessThan(was.y); expect(sea.sOf(LIP, o.st, o.sh)).toBeCloseTo(o.s, 6); });
});
