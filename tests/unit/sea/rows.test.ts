// The quick sums of the sea give what the plain ones give, to the last bit: the board, the picture and the foam must stand on the same water.
import { describe, expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { linesAround, Sheet } from '../../../src/gfx/sheet.ts';
import { Comb, Field, Strip } from '../../../src/sea/field.ts';
import { restS, uAtRest } from '../../../src/sea/profile.ts';
import { lineShape, lineState, Row, Sea, spot } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';
import { World } from '../../../src/world/world.ts';
import { plainLift, plainShape, plainState } from '../../helpers/plain-sea.ts';

const SEED = 7;
/** Moments with small waves, with several on one line, behind an island and beside a giant. */
const moments = (): { name: string; sea: Sea; x: number; z: number }[] => {
  const at = (name: string, x: number, z: number, t: number): { name: string; sea: Sea; x: number; z: number } => { const w = new World(SEA, SEED); w.sea.t = t; w.settle(x, z); for (let i = 0; i < 3; i++) w.step(1 / 60, null); return { name, sea: w.sea, x, z }; };
  const out = [at('start', SEA.start.x, SEA.start.z, 300), at('start, later', SEA.start.x + 120, SEA.start.z - 80, 471.3)]; for (const r of [SEA.reefs[3]!, SEA.reefs[11]!, SEA.reefs[20]!]) out.push(at(`reef ${r.id}`, r.x, r.z, 250 + r.id * 11));
  const big = SEA.reefs.find((r) => r.deep)!; for (let t = 240; t < 1500; t += 1) { const m = at('giant', big.x, big.z, t); if (m.sea.breaks.some((b) => b.reef.id === big.id && b.size > 2.4 && Math.max(b.zetaL, b.zetaR) > 30)) { out.push(m); break; } } return out;
};
const all = moments();
/** How many numbers are not the same, and the first of them. */
class Off { n = 0; seen = 0; first = ''; same(what: string, a: number, b: number): void { this.seen++; if (a !== b && !(a === 0 && b === 0)) { this.n++; this.first ||= `${what}: ${a} for ${b}`; } } }

describe('the sums of the sea', () => {
  test('a row of places gives what every place gives by itself', () => {
    const off = new Off(); let tallest = 0, two = 0; for (const { name, sea, x, z } of all) for (const n of [1, 33]) {
      const row = new Row(n); for (let c = 0; c < n; c++) row.x[c] = x + (n > 1 ? (c - n / 2) ** 3 * 0.13 : 7.7); sea.place(row); const mid = sea.lineOf(x, z);
      for (const k of [mid - 2, mid - 1, mid, mid + 1, mid + 6, mid]) { sea.row(row, k); for (let c = 0; c < n; c++) {
        const at = row.x[c]!, sh = plainShape(sea, at, k), st = plainState(sea, SEED, at, k, sh.c), say = (what: string): string => `${name}, line ${k}, x ${at}, ${what}`; tallest = Math.max(tallest, st.amp); if (row.many[c]! > 1) two++;
        for (const q of ['c', 'b', 'a', 'sx', 'sz'] as const) off.same(say(q), row[q][c]!, sh[q]); for (const q of ['amp', 'phase', 'hollow', 'base', 'd', 'near', 'side'] as const) off.same(say(q), row[q][c]!, st[q]);
      } }
    }
    expect(off.first).toBe(''); expect(off.seen).toBeGreaterThan(5000); expect(tallest, 'a giant is among them').toBeGreaterThan(2); expect(two, 'places where two waves meet').toBeGreaterThan(20);
  });
  test('one place gives it too, whatever was asked before', () => {
    const off = new Off(), sh = lineShape(), st = lineState(), o = spot(), p = { x: 0, y: 0, z: 0 };
    for (const { name, sea, x, z } of all) for (let i = 0; i < 160; i++) {
      const at = x + ((i * 37) % 240) - 120, k = sea.lineOf(at, z + ((i * 53) % 300) - 150), s = ((i * 29) % 96) - 48, a = plainShape(sea, at, k), b = plainState(sea, SEED, at, k, a.c), q = plainLift(sea, at, s, b, a), say = `${name}, line ${k}, x ${at}, s ${s}`; sea.at(at, k, s, o); sea.shape(at, k, sh); sea.state(at, k, sh.c, st);
      off.same(`${say}, crest`, sea.crestZ(k, at), a.c); for (const w of ['c', 'b', 'a', 'sx', 'sz'] as const) { off.same(`${say}, ${w}`, sh[w], a[w]); off.same(`${say}, at ${w}`, o.sh[w], a[w]); } for (const w of ['amp', 'phase', 'hollow', 'base', 'd', 'near', 'side'] as const) { off.same(`${say}, ${w}`, st[w], b[w]); off.same(`${say}, at ${w}`, o.st[w], b[w]); }
      expect(st.brk).toBe(b.brk); off.same(`${say}, white`, o.white, q.white); for (const w of ['x', 'y', 'z'] as const) off.same(`${say}, water ${w}`, o.p[w], q[w]); // and once more for a crest that is not where it is, as a question in between
      sea.state(at, k, sh.c + 9, st); off.same(`${say}, off the crest`, st.base, plainState(sea, SEED, at, k, a.c + 9).base); sea.shape(at, k, sh); off.same(`${say}, again`, sh.b, a.b); off.same(`${say}, floating`, sea.point(at, a.c + 3 * a.b, p), plainLift(sea, at, sea.behind(a.c + 3 * a.b, a), b, a).white);
    }
    expect(off.first).toBe(''); expect(off.seen).toBeGreaterThan(9000);
  });
  test('the drawn sheet holds the same numbers', () => {
    const off = new Off(), d = { cols: 65, rows: 4, flatFront: 2, flatBack: 2, lines: 5, crowd: 5.3 }; for (const { name, sea, x, z } of all) for (const thin of [false, true]) {
      const sheet = new Sheet(d), one = new Row(1) /* the light has its own way to the curl: tests/unit/sea/shine.test.ts */, ks = linesAround(sea, x, z, 5); sheet.thin = thin; sheet.fill(sea, ks, x, 0, 0); const data = sheet.state.image.data as Float32Array, wide = d.cols * 4;
      ks.forEach((k, l) => { for (let c = 0; c < d.cols; c += thin ? 2 : 1) { const at = x + (sheet as unknown as { warp: Float32Array }).warp[c]!, sh = plainShape(sea, at, k), st = plainState(sea, SEED, at, k, sh.c); one.x[0] = at; sea.place(one); sea.row(one, k); [[at, sh.c, sh.b, sh.a], [st.amp, st.phase, st.hollow, st.base], [sh.sx, sh.sz, one.shine[0]!, one.turn[0]!]].forEach((four, r) => four.forEach((v, i) => off.same(`${name}, line ${k}, column ${c}, ${r}.${i}`, data[(l * 3 + r) * wide + c * 4 + i]!, Math.fround(v)))); } });
    }
    expect(off.first).toBe(''); expect(off.seen).toBeGreaterThan(10000);
  });
  test('a sea without a ground, or with a made-up one, is asked place by place', () => {
    const { sea, x } = all[0]!, bare = new Sea(SEED), row = new Row(9), off = new Off(); bare.t = sea.t; for (let c = 0; c < 9; c++) row.x[c] = x + c * 31; bare.place(row); bare.row(row, 2); expect(row.c[4]).toBe(plainShape(bare, row.x[4]!, 2).c);
    const w = new World(SEA, SEED); w.sea.t = 300; w.settle(x, all[0]!.z); w.step(0, null); const k = w.sea.lineOf(x, all[0]!.z), sh = lineShape(), st = lineState(); w.sea.shape(x, k, sh); w.sea.state(x, k, sh.c, st); w.sea.swellAt = () => 0.4; w.sea.delay = (a, b) => 5 * Math.sin(a / 90) + b * 1e-3; w.sea.place(row); w.sea.row(row, k);
    for (let c = 0; c < 9; c++) { const a = plainShape(w.sea, row.x[c]!, k), b = plainState(w.sea, SEED, row.x[c]!, k, a.c); off.same('c', row.c[c]!, a.c); off.same('sx', row.sx[c]!, a.sx); off.same('base', row.base[c]!, b.base); w.sea.shape(row.x[c]!, k, sh); off.same('one', sh.c, a.c); } expect(off.first).toBe('');
  });
});

test('a map read along a row gives what it gives place by place', () => {
  const n = 40, f = new Field(40, (x, z) => 30 * Math.sin(x / 77) * Math.cos(z / 53) + x * 0.01), x = Float64Array.from({ length: n }, (_, i) => -400 + i * i * 0.9), z = new Float64Array(n), s = new Strip(new Comb(n), f), comb = new Comb(n), out = new Float64Array(n), off = new Off(); f.comb(x, 0, s.x); s.now++;
  for (let round = 0; round < 4; round++) { for (let c = 0; c < n; c++) z[c] = round * 211 + 25 * Math.sin(c * 0.4 + round) - 300; f.comb(z, 0, comb); f.along(s, comb, out); for (let c = 0; c < n; c++) off.same(`along ${c}`, out[c]!, f.read(x[c]!, z[c]!)); f.spots(s.x, comb, out); for (let c = 0; c < n; c++) off.same(`spots ${c}`, out[c]!, f.read(x[c]!, z[c]!)); }
  expect(off.first).toBe('');
});
test('where the water rests and where that is on the wave are each other\'s way back', () => { let worst = 0; for (let u = 0.001; u < 1; u += 0.0007) worst = Math.max(worst, Math.abs(uAtRest(restS(u)) - u)); expect(worst).toBeLessThan(1e-4); });
test('a wave that comes, goes or grows is seen at once', () => {
  const g = new Game(SEA, SEED); g.startOnWave(SEA.start.x, SEA.start.z, 300, 1); g.step(1 / 60); const { sea } = g.world, b = g.board.o.st.brk!, x = b.xr + 4, sh = lineShape(), st = lineState(); sea.shape(x, b.line, sh); const was = sea.state(x, b.line, sh.c, st).amp; expect(was).toBeGreaterThan(0.3);
  b.sizeL *= 0.5; b.sizeR *= 0.5; sea.recount(); expect(sea.state(x, b.line, sh.c, st).amp).toBeLessThan(was * 0.7); sea.breaks.length = 0; sea.recount(); expect(sea.state(x, b.line, sh.c, st).amp).toBe(0);
});
