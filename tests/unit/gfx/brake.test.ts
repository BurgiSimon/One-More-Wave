// The brake against flashing (src/gfx/brake.ts): accessibility-requirements.md, row 2. It runs the shaders' own rules, cell by cell.
import { describe, expect, it } from 'vitest';
import LENS from '../../../data/lens.json' with { type: 'json' };
import { cells, FLASHING, GATE, RULE, WATCH } from '../../../src/gfx/brake.ts';

type Cell = { held: number; edge: number; turn: number; stir: number }; type Seen = { edge: number; turn: number };
const names = 'max min abs exp sign'.split(' ').map((n) => `${n} = Math.${n}`).join(', ') + ', clamp = (v, a, b) => Math.min(Math.max(v, a), b), smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }';
/** A rule as JavaScript: the same words, but for `float`. */
const script = (args: string, body: string): unknown => new Function(...args.split(' '), `const ${names}; ${body.replace(/\bfloat\b/g, 'let')}`);
const rule = script('cell light was near gate under led dt', `let { held, edge, turn, stir } = cell; ${RULE} return { held, edge, turn, stir };`) as (cell: Cell, light: number, was: number, near: number, gate: number, under: number, led: number, dt: number) => Cell;
const watch = script('seen light led dt', `let { edge, turn } = seen; ${WATCH} return { edge, turn };`) as (seen: Seen, light: number, led: number, dt: number) => Seen;
const flashing = script('turn', `return ${FLASHING};`) as (turn: number) => number, opened = script('crowd', `return ${GATE};`) as (crowd: number) => number;
/** What is shown of a light that changes as `f` says over this share of the picture, while the rest stands still; the whole neighbourhood alike, at so many pictures a second. */
const shown = (f: (t: number) => number, seconds = 5, fps = 60, share = 1, under = (_: number): number => 0, led = (_: number): number => 0): number[] => { let c: Cell = { held: 0, edge: 0, turn: 0, stir: 0 }, e: Seen = { edge: 0, turn: 0 }, was = 0; const out: number[] = [], dt = 1 / fps; for (let i = 0; i < seconds * fps; i++) { const l = f(i / fps); e = watch(e, l, led(i / fps), dt); c = rule(c, l, was, Math.max(Math.abs(c.turn) - 1, 0), opened(share * flashing(e.turn)), under(i / fps), led(i / fps), dt); was = l; out.push(c.held); } return out; };
/** The most flashes in any second: pairs of opposite changes of a tenth or more, the darker under .8. */
const flashes = (v: readonly number[], fps = 60): number => { let lo = v[0]!, hi = lo, way = 0; const at: number[] = []; v.forEach((x, i) => { if (way >= 0) { hi = Math.max(hi, x); if (hi - x >= 0.1 && x < 0.8) { at.push(i); way = -1; lo = x; } } if (way <= 0) { lo = Math.min(lo, x); if (x - lo >= 0.1 && lo < 0.8) { at.push(i); way = 1; hi = x; } } }); return Math.max(0, ...at.map((i) => at.filter((q) => q > i - fps && q <= i).length)) / 2; };
const swing = (a: number, hz: number, mid = 0.5) => (t: number): number => mid + (a / 2) * (Math.floor(t * hz * 2 + 1e-6) % 2 ? 1 : -1);

describe('the brake against flashing', () => {
  it.each([0.12, 0.2, 0.3, 0.4, 0.5, 0.6])('a swing of %f, however quick, flashes three times a second at most', (a) => {
    for (const hz of [3.5, 4, 5, 6, 7.5, 10]) for (const mid of [0.35, 0.5, 0.65]) for (const fps of [30, 60, 120]) { const before = flashes(Array.from({ length: fps * 5 }, (_, i) => swing(a, hz, mid)(i / fps)), fps); expect(before).toBeGreaterThan(3); expect(flashes(shown(swing(a, hz, mid), 5, fps), fps), `${hz} a second around ${mid}, ${fps} pictures`).toBeLessThanOrEqual(3); }
  });
  it('lets one change through untouched, however great, and a slow one, and a picture that only drifts', () => {
    for (const f of [(t: number) => (t < 2 ? 0.1 : 0.95), (t: number) => 0.5 + 0.4 * Math.sin(t * 1.5), (t: number) => 0.2 + 0.1 * t, swing(0.06, 9), swing(0.5, 1)]) shown(f).forEach((v, i) => expect(v).toBeCloseTo(f(i / 60), 6));
  });
  it('holds as soon as a quarter of the picture flashes, and leaves the sun on the water alone', () => {
    for (const hz of [4, 6, 10]) { const f = swing(0.5, hz); expect(flashes(shown(f, 5, 60, 0.25))).toBeLessThanOrEqual(3); shown(f, 5, 60, 0.1).forEach((v, i) => expect(v).toBeCloseTo(f(i / 60), 6)); }
  });
  it('lets go within half a second once the place is quiet', () => {
    const f = (t: number): number => (t < 3 ? swing(0.3, 6)(t) : 0.8), v = shown(f); let most = 0; v.slice(60, 180).forEach((x, i) => { most = Math.max(most, Math.abs(x - f(1 + i / 60))); }); expect(most).toBeGreaterThan(0.1); v.slice(210).forEach((x) => expect(Math.abs(x - 0.8)).toBeLessThan(0.05)); v.slice(240).forEach((x) => expect(Math.abs(x - 0.8)).toBeLessThan(0.01));
  });
  it('lifts nothing while the eye is under water, so no old foam hangs in the deep after a fall, but still dims', () => {
    const f = (t: number): number => (t < 2 ? swing(0.5, 6)(t) : 0.05), dives = (t: number): number => Math.min(Math.max((t - 2) / 0.2, 0), 1), off = (v: readonly number[], t: number): number => v[Math.round(t * 60)]! - 0.05;
    expect(off(shown(f), 2.2)).toBeGreaterThan(0.05); expect(off(shown(f, 5, 60, 1, dives), 2.2)).toBeLessThan(0.001);
    const foam = swing(0.5, 6), under = shown(foam, 5, 60, 1, () => 1); under.forEach((v, i) => expect(v).toBeLessThanOrEqual(foam(i / 60) + 1e-9)); expect(Math.max(...under.slice(120))).toBeLessThan(0.55); // .75 where it is not dimmed
  });
  it('rests while the beach leads the eye: what hung in the picture is gone at once, and nothing new stays behind', () => {
    const f = (t: number): number => (t < 2 ? swing(0.5, 6)(t) : t < 2.3 ? 0.1 : 0.6), off = (v: readonly number[]): number => Math.max(...v.slice(121, 300).map((x, i) => Math.abs(x - f((i + 121) / 60)))); expect(off(shown(f))).toBeGreaterThan(0.1);
    expect(off(shown(f, 5, 60, 1, undefined, (t) => (t >= 2 ? 1 : 0)))).toBeLessThan(1e-9);
  });
  it('remembers nothing of the swing the beach led: once the eye is hers again the first changes stand as they are, and real flashes are held as ever', () => {
    const back = (t: number): number => (t < 2 ? 1 : 0), f = (t: number): number => (t < 2 ? swing(0.5, 6)(t) : t < 2.2 ? 0.1 : t < 2.4 ? 0.5 : 0.1), off = (v: readonly number[]): number => Math.max(...v.slice(120, 300).map((x, i) => Math.abs(x - f((i + 120) / 60))));
    expect(off(shown(f))).toBeGreaterThan(0.1); expect(off(shown(f, 5, 60, 1, undefined, back))).toBeLessThan(1e-9); expect(flashes(shown(swing(0.5, 6), 6, 60, 1, undefined, back).slice(120))).toBeLessThanOrEqual(3);
  });
  it('never dims or lifts more than its play', () => {
    const f = swing(0.4, 8), v = shown(f), off = v.map((x, i) => x - f(i / 60)), { most, up } = LENS.brake; expect(Math.min(...off)).toBeGreaterThanOrEqual(-most * (1 - up) - 1e-9); expect(Math.max(...off)).toBeLessThanOrEqual(most * up + 1e-9);
  });
  it('has square cells, lying and upright', () => { for (const [w, h] of [[1920, 1080], [390, 844], [256, 144], [1000, 1000]] as const) { const [c, r] = cells(w, h); expect(Math.min(c, r)).toBe(LENS.brake.cells); expect(w / c / (h / r)).toBeGreaterThan(0.95); expect(w / c / (h / r)).toBeLessThan(1.05); } });
});
