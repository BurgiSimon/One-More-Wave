// The lip and she, and the lip and the lens: it swallows neither (production/qa/findings-release-1.md, QA-12 and QA-22).
import { describe, expect, test } from 'vitest';
import { lerp, smooth } from '../../../src/core/math.ts';
import { makeRng } from '../../../src/core/rng.ts';
import { Game } from '../../../src/game/game.ts';
import type { Moment } from '../../../src/game/moment.ts';
import { Veil } from '../../../src/gfx/spray/veil.ts';
import { FRAGMENT, held, parted, upOf, VERTEX } from '../../../src/gfx/water.ts';
import { spot } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';
import { body } from '../../helpers/eye.ts';

type Sum = (...v: unknown[]) => number;
const TOOLS = { smoothstep: smooth, abs: Math.abs, max: Math.max, min: Math.min, mix: lerp, step: (edge: number, v: number): number => (v < edge ? 0 : 1), clamp: (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)) };
/** A sum of the shader as numbers. */
const sum = (text: string, find: RegExp, names: readonly string[]): Sum => { const q = find.exec(text)?.[1]; expect(q, String(find)).toBeDefined(); const f = new Function(...Object.keys(TOOLS), ...names, `return ${q!};`) as Sum; return (...v) => f(...Object.values(TOOLS), ...v); };

/** Rides that go up to the lip again and again and leave the wave there, as a player does who wants to fly. */
function climbs(rides: number, seconds: number, each: (g: Game) => void): void {
  for (let k = 0; k < rides; k++) {
    const g = new Game(SEA, 1 + k), rnd = makeRng(k * 17 + 1), reef = SEA.reefs[(k * 7 + 1) % SEA.reefs.length]!; let i = 0, way = 1; g.flow.go('watch');
    g.ghost.think = (_b, _w, h) => { const t = i % 260; if (t === 0) way = rnd() < 0.5 ? -1 : 1; h.low = t > 100 && t < 160; h.lean = t > 70 && t < 165 ? way : t > 165 && t < 200 ? -way * 0.5 : 0; };
    g.startOnWave(reef.x, reef.z, 300 + k * 13); for (i = 0; i < seconds * 60; i++) { g.step(1 / 60); each(g); }
  }
}

describe('at the lip', () => {
  test('the drawn water leans out over nobody: her body is clear of it on the way up, in the air and on the way down', () => {
    const out = sum(VERTEX, /out1 = (lean \* [\s\S]*?);\n/, ['lean', 'l', 'uRider', 'on', 'r', 'big']), [, back, up] = /p\.xz -= l\.back \* out1 \* ([\d.]+); p\.y \+= out1 \* \(lean - ([\d.]+)\)/.exec(VERTEX)!.map(Number) as [number, number, number], o = spot(), q = { x: 0, y: 0, z: 0 }; let near = 0, flown = 0, bad = 0, high = 0, n = 0;
    /** Is this place under the skin of the water, as the sea counts it (lean 0) or as it is drawn? The skin is counted from there up. */
    const wet = (g: Game, lean: number): boolean => { const b = g.board; let over = false, pz = 0, py = 0; for (let i = 0; i <= 60; i++) { g.world.sea.at(q.x, b.line, (-16 + i * 0.6) * Math.max(1, b.big), o); const { st, sh, p } = o, a = lean && out(lean, { x: q.x, c: sh.c, amp: st.amp, phase: st.phase }, { x: b.p.x, y: b.p.z, z: high }, smooth(0.15, 0.5, st.amp), o.r, Math.max(1, st.amp)), y = p.y + a * (lean - up), z = p.z - sh.sz * a * back; if (i && (pz - q.z) * (z - q.z) <= 0 && py + ((y - py) * (q.z - pz)) / (z - pz || 1e-6) > q.y) over = !over; pz = z; py = y; } return over; };
    climbs(11, 4.2, (g) => { const b = g.board, { st } = b.o; high = held(high, upOf(b), 1 / 60); if ((n++ % 3 && b.mode !== 'air') || b.mode === 'under' || st.amp < 0.3 || b.r < -4 || b.r > 10 || st.phase < 0.4 || st.phase > 2.8) return; near++; if (b.mode === 'air') flown++; for (const at of [0.4, 0.7, 1]) { body(b, at, q); if (wet(g, 1.1) && !wet(g, 0)) { bad++; break; } } });
    expect(near).toBeGreaterThan(60); expect(flown).toBeGreaterThan(10); expect(bad).toBeLessThanOrEqual(1); // it was one picture in fourteen, up to 20 in a row at one take-off
  });
  test('it stands back before she comes to it, stays back while she flies, and returns without a jump', () => { let v = 0; for (let i = 0; i < 6; i++) v = held(v, 0.6, 1 / 60); expect(v).toBeGreaterThan(0.9); expect(held(0, -4, 1)).toBe(0); expect(held(1, 9, 1)).toBeCloseTo(1, 5); expect(held(1, -9, 1 / 60)).toBeGreaterThan(0.9); expect(held(1, -9, 2)).toBeLessThan(0.01); });
  test('the veil of spray stands on the lip that is drawn: where that stands back from her, so does its foot', () => {
    const g = new Game(SEA, 7); g.flow.go('watch'); g.startOnWave(SEA.start.x, SEA.start.z, 300, 1); for (let i = 0; i < 60; i++) g.step(1 / 60); const m = g.moment, b = g.board, foot = (mode: string): { x: number; y: number }[] => { const v = new Veil(), her = Object.create(b, { mode: { value: mode }, r: { value: -6 }, s: { value: -6 } }) as typeof b; v.update({ ...m, dt: 1, board: her } as Moment, 1); return Array.from({ length: v.near.n }, (_, i) => ({ x: v.near.data[i * 20]! + m.ox - b.p.x, y: v.near.data[i * 20 + 2]! })); };
    const flying = foot('air'), riding = foot('ride'), moved = (from: number, to: number): number[] => riding.map((q, i) => ({ d: Math.abs(q.x), by: Math.abs(flying[i]!.y - q.y) })).filter((q) => q.d >= from && q.d < to).map((q) => q.by);
    expect(riding.length).toBeGreaterThan(10); expect(flying.length).toBe(riding.length); expect(Math.max(...moved(0, 1.5))).toBeGreaterThan(0.2); expect(Math.max(...moved(9, 99))).toBeLessThan(0.03);
  });
});

describe('the lens and the falling sheet', () => {
  test('it parts while the eye has still to go through it, closes behind it, and opens again when the eye falls back', () => {
    let v = 1; for (let i = 0; i < 30; i++) v = parted(v, 0.5, 3, 1 / 60); expect(v).toBe(1); for (let i = 0; i < 60; i++) v = parted(v, 0.95, 3, 1 / 60); expect(v).toBe(0); let n = 0; for (; v < 0.95 && n < 60; n++) v = parted(v, 0.95, 0, 1 / 60); expect(n).toBeLessThan(15); expect(parted(1, 0.95, 3, 1 / 60)).toBeGreaterThan(0.95); // never at a blow
  });
  test('coming out of the tube the sheet stays whole, and parts only where the eye has to go through it', () => {
    const after = (mouth: number, in1: number, above = -2): number => { let v = 0; for (let i = 0; i < 30; i++) v = parted(v, 0, in1, 1 / 60, mouth, above); return v; };
    expect(after(0, 7)).toBe(1); /* an eye outside: as it was */ expect(after(1, 4)).toBe(0); expect(after(0.7, 7)).toBe(0); // covered no more, and the eye still in the mouth
    expect(after(0.5, 1)).toBe(1); /* the eye goes out through it */ expect(after(0.5, 1, 3)).toBe(0); // its edge hangs high over the eye: it is drawn up whole
  });
  test('it thins out into threads toward the eye: whole far away, less and less of it nearer, and nothing right before the lens', () => {
    const whole = sum(FRAGMENT, /float whole1 = ([^;]*?);/, ['dist', 'much', 'dot', 'N', 'V', 'inside1', 'uRider']), gap = sum(FRAGMENT, /, gap = ([^;]*?), soft1/, ['whole1', 'fil', 'tip', 'close1', 'dist', 'uBelow']), at = (dist: number, much: number, fil: number, inside = 0): number => { const w = whole(dist, much, () => 1, 0, 0, inside, { w: much }); return w >= 1 ? 1 : gap(w, fil, 9, smooth(1, 0.6, w), dist, 0); }, share = (dist: number, much = 1, inside = 0): number => { let n = 0; for (let f = 0; f <= 50; f++) if (at(dist, much, f / 50, inside) > 0) n++; return n / 51; };
    expect(share(0.6)).toBe(0); expect(share(8)).toBeGreaterThan(0.95); let last = 0; for (let d = 0.5; d < 8; d += 0.25) { const s = share(d); expect(s).toBeGreaterThanOrEqual(last); last = s; } expect(share(3)).toBeGreaterThan(0.05); expect(share(3)).toBeLessThan(0.8); expect(share(2, 0.12), 'closed').toBe(1); for (const d of [5, 7]) expect(share(d, 1, 1), 'out of the tube through it: it opens wider').toBeLessThan(share(d) * 0.8); expect(share(2.5, 0.12, 1), 'in the tube, closed').toBe(1);
  });
  test('seen from under water the threads run out before the parting ends, no straight cut across the sheet; in the air they stay open as far as it goes, or more of her is hidden', () => {
    const gap = sum(FRAGMENT, /, gap = ([^;]*?), soft1/, ['whole1', 'fil', 'tip', 'close1', 'dist', 'uBelow']), open = (w: number, below: number): number => { let n = 0; for (let f = 0; f <= 50; f++) if (gap(w, f / 50, 9, smooth(1, 0.6, w), 8, below) <= 0) n++; return n / 51; }; // before, a third of them still stood open at the very end, under water as well
    expect(open(0.97, 1)).toBe(0); expect(open(0.5, 1)).toBeGreaterThan(0.2); for (let w = 0.5; w < 1; w += 0.02) expect(open(w, 1) - open(w + 0.02, 1), String(w)).toBeLessThan(0.12);
    for (const below of [0, 0.4]) for (let w = 0.7; w < 0.98; w += 0.03) expect(open(w, below), `${below} ${w}`).toBeGreaterThan(0.3);
  });
  test('the edge tears into fingers for an eye in the air only: from inside the water it is one skin, and a gap in it is a dark wedge in the foam', () => {
    const finger = sum(FRAGMENT, /float finger = ([\s\S]*?); if \(tip < torn \* finger\) discard;/, ['noise', 'fp', 'huge', 'uT', 'phase', 'fall', 'close1', 'uBelow', 'inside1', 'r']), at = (phase: number, below: number, inside = 0): number => finger(() => 0.5, 0, 0, 0, phase, 0.2, 0, below, inside, 6);
    for (const phase of [2.4, 3, 3.6, 4.2]) { expect(at(phase, 0)).toBeGreaterThan(0.05); expect(at(phase, 0.4), 'as it comes up').toBe(at(phase, 0)); expect(at(phase, 1)).toBe(0); expect(at(phase, 0, 1), 'seen from in the tube the edge is one clean line with a fringe of its own').toBe(0); }
  });
  test('no wall of white water stands before the eye without holes: up close that is a cone of folded paper', () => {
    const away = sum(VERTEX, /float away = (smoothstep\([^;]*?) \/\*/, ['p', 'uEye', 'length', 'sqrt', 'big']), low = sum(FRAGMENT, /low1 = torn \* smoothstep\(-5\., -7\., r\) \* ([^;]*?);/, ['vP', 'uEye', 'length', 'sqrt', 'amp']), closed = Number(/\+ ([\d.]+) \* low1 \/\*/.exec(FRAGMENT)?.[1]); expect(closed).toBeGreaterThan(1);
    const high = (d: number): number => away({ xz: d }, { xz: 0 }, Math.abs, Math.sqrt, 1), shut = (d: number): number => low({ xz: d }, { xz: 0 }, Math.abs, Math.sqrt, 1); let worst = 0; for (let d = 0; d < 20; d += 0.25) worst = Math.max(worst, high(d) * closed * shut(d)); // it was .8 at 8 m
    expect(worst).toBeLessThan(0.35); expect(high(5)).toBe(0); expect(high(16)).toBe(1); expect(shut(16)).toBe(0); expect(shut(5)).toBe(1);
  });
  test('is whole while the eye goes in or out of the tube: nothing is cut off the sheet before the eye is well in, or the sky shows through it', () => {
    const full = sum(FRAGMENT, /float full = ([^;]*?);/, ['inside1']), finger = sum(FRAGMENT, /\(1\. - close1\) \* (smoothstep\([^;]*?\)) \/\* nor while/, ['inside1']);
    expect(FRAGMENT).toContain('if (full > .5 && r > 7.1 && dot(vN, V) < 0.) discard;'); expect(FRAGMENT).toMatch(/here = full \* /); expect(FRAGMENT).toMatch(/deep = here \* /); // one skin and the fringe: both only by `full`
    for (let inside = 0.01; inside < 0.78; inside += 0.01) expect(full(inside), `${inside}`).toBe(0); // filmed: slits at .03, .15, .35 to .5 and .65
    for (let inside = 0.3; inside <= 1; inside += 0.01) expect(finger(inside), `${inside}`).toBe(0);
    expect(full(1)).toBe(1); expect(finger(0)).toBe(1);
  });
  test('has no cut end where the tube closes: there it goes over into white water', () => { const white = sum(FRAGMENT, /self = max\(self, max\((smoothstep\([^;]*?) \/\*/, ['phase', 'grow', 'strand1', 'r', 'inside1']); for (const inside of [0, 1]) { for (const c of [0.2, 0.5, 0.8]) { expect(white(4.6, c, c, 7, inside)).toBeGreaterThan(0.9); expect(white(3.5, c, c, 7, inside)).toBeLessThan(0.05); } expect(white(4.6, 0.8, 0.8, 1, inside)).toBe(0); } });
  test('on a giant it turns white there in long falls: patches as small as its foam were hard dashes beside the smooth water before the eye', () => {
    const [, across, lean, down] = /grow = huge > 0\. \? mix\(churn, noise\(vec2\(rest\.x \* ([\d.]+) \+ r \* ([\d.]+), r \* ([\d.]+) - uT \* [\d.]+\)\), huge\) : churn/.exec(FRAGMENT)!.map(Number) as [number, number, number, number]; for (const size of [2.6, 3.8]) expect((across * size) / Math.hypot(lean, down), `size ${size}`).toBeGreaterThan(2); // r is counted in metres of a wave of size 1
  });
});
