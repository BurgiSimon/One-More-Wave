// The sums of the sea written out plainly, one place at a time, nothing kept and nothing shared between places. The game works them out for
// whole rows (src/sea/sea.ts: Row), which is several times as fast; tests/unit/sea/rows.test.ts holds the two against each other to the last bit.
import { clamp01, lerp, smooth, type Vec3 } from '../../src/core/math.ts';
import { noise1 } from '../../src/core/rng.ts';
import { BACK, FRONT, grown, MOST, onTable, readProfile, S_BACK, S_FRONT, uAtRest } from '../../src/sea/profile.ts';
import { CELERITY, CREST_REST, GAP, HALF, LONG, phaseAt, TROUGH, type Break, type LineShape, type LineState, type Sea } from '../../src/sea/sea.ts';

const LONGER = 0.4, prof = new Float64Array(3);
export const plainAmount = (b: Break, x: number): number => {
  const ahead = x - b.xr, before = b.xl - x, d = Math.max(ahead, before), wide = 34 * Math.max(1, b.size), half = smooth(-wide, wide, ahead - before), whole = lerp(b.sizeL, b.sizeR, half), g = Math.max(1, whole), l = d / g ** LONGER;
  const reach = d > 0 ? (1 / (1 + (l / 62) ** 2)) * (1 - smooth(110, 185, l)) : 1 - 0.3 * smooth(-20, -110, l), spent = smooth(-16, -34, d / g);
  return whole * reach * smooth(0, 1, Math.max(b.hill, lerp(b.powerL, b.powerR, half)) + 0.5 * spent * (b.born ? 1 : 0)) * (1 - 0.9 * smooth(-70, -170, l)) * b.last;
};
const tall = (sea: Sea): boolean => sea.breaks.some((b) => b.size > 1.15);
export const plainOver = (sea: Sea, x: number, k: number): number => Math.min(sea.breaks.reduce((m, b) => (b.line === k && b.size > 1.15 ? Math.max(m, plainAmount(b, x) - 1) : m), 0), MOST - 1);
export const plainCrest = (sea: Sea, x: number, target: number): number => { let z = target + sea.delay(x, target); for (let i = 0; i < 2; i++) z = target + sea.delay(x, z); return z; };
export function plainShape(sea: Sea, x: number, k: number): LineShape {
  const at = k * GAP - CELERITY * sea.t, c = plainCrest(sea, x, at); let front = plainCrest(sea, x, at - HALF) - c, back = plainCrest(sea, x, at + HALF) - c;
  if (tall(sea)) { const own = plainOver(sea, x, k), next = plainOver(sea, x, k + 1), last = plainOver(sea, x, k - 1); front += BACK * last - FRONT * own; back += BACK * own - FRONT * next; }
  const dx = (sea.delay(x + 3, c) - sea.delay(x - 3, c)) / 6, l = Math.sqrt(dx * dx + 1); return { c, b: (back - front) / GAP, a: (back + front) / (2 * HALF * HALF), sx: -dx / l, sz: 1 / l };
}
export function plainState(sea: Sea, seed: number, x: number, k: number, z: number): LineState {
  const group = 0.72 + 0.28 * noise1(k * 0.37 + 5.1, seed) + 0.2 * noise1(x / 130 + k * 7.7, seed + 1) + 0.1 * noise1(x / 47 + k * 3.1, seed + 2), open = sea.swellAt(x, z), lee = smooth(0.12, 0.5, open), quiet = tall(sea) ? 1 - smooth(1.15, 2.1, Math.max(plainOver(sea, x, k - 1), plainOver(sea, x, k + 1))) : 1;
  const o: LineState = { base: 0.34 * group * open * sea.tallness(k) * quiet, amp: 0, phase: 0, hollow: 0, d: 999, near: 999, side: 1, brk: null, white: 0 }; if (lee < 0.01) return o;
  let sum = 0, phases = 0, hollows = 0, many = 0; const more = plainOver(sea, x, k), least = more > 0.3 ? 0.6 * (1 + more) : 0;
  for (const b of sea.breaks) {
    const far = 190 * Math.max(1, b.size) ** LONGER; if (b.line !== k || x < b.xl - far || x > b.xr + far) continue;
    const ahead = x - b.xr, before = b.xl - x, d = Math.max(ahead, before), side = ahead > before ? 1 : -1, wide = 34 * Math.max(1, b.size), half = smooth(-wide, wide, ahead - before), whole = lerp(b.sizeL, b.sizeR, half), near = d / Math.max(1, whole), hollow = lerp(b.hollowL, b.hollowR, half), power = lerp(b.powerL, b.powerR, half);
    const full = phaseAt(near, hollow), amp = plainAmount(b, x) * lee, phase = lerp(full * smooth(0, 0.8, power), full, smooth(-16, -34, near)), hol = hollow * smooth(0.45, 0.95, power) * smooth(0.4, 0.6, whole * lee), w = amp ** 4, curl = power > 0.35 && d < o.d && amp > least; many++; sum += w; phases += w * phase; hollows += w * hol;
    if (curl) { o.d = d; o.near = near; o.side = side; } if (o.brk && amp <= o.amp) continue; o.phase = phase; o.hollow = hol; o.amp = amp; o.side = side; o.brk = b;
  }
  if (many > 1 && sum > 1e-12) { o.phase = phases / sum; o.hollow = hollows / sum; } o.amp *= quiet; o.base *= 1 - 0.75 * clamp01(o.amp); return o;
}
/** Where the water resting `s` metres behind the crest is, and how white. */
export function plainLift(sea: Sea, x: number, s: number, st: LineState, sh: LineShape): Vec3 & { white: number } {
  const zr = sh.c + s * (sh.b + sh.a * s), w = smooth(1, 1.6, st.amp); let dy = 0.55 * (st.base / 0.34) * (Math.cos(LONG * (s - CREST_REST)) - TROUGH), dz = 0, white = 0;
  if (s > S_FRONT && s < S_BACK) { readProfile(uAtRest(s), 0, 0, prof); dz = prof[0]! * st.base; dy += prof[1]! * st.base; }
  if (st.amp > 1e-4) { const u = uAtRest(onTable(w === 0 ? s : s + w * (s * (sh.b + sh.a * s) - s), grown(st.amp, st.phase))); if (u > 0 && u < 1) { readProfile(u, st.phase, st.hollow, prof); dz += prof[0]! * st.amp; dy += prof[1]! * st.amp; white = prof[2]!; } }
  return { x: x + dz * sh.sx, y: dy + sea.chop(x, zr), z: zr + dz * sh.sz, white };
}
