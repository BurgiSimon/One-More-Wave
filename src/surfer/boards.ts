// Three boards: outline, rocker, rails, fins. Metres; x toward the nose, y up,
// z to the board's right; the origin lies on the deck in the middle. Sizes and
// pictures on them: art bible, section 6. Plain numbers, no browser.

import { clamp, clamp01, lerp, smooth, type Vec3 } from '../core/math.ts';
import type { BoardName } from '../ride/board.ts';
import { Clay, fieldOf, type Loft } from './clay.ts';

export interface BoardShape {
  readonly long: number; readonly wide: number; readonly thick: number;
  /** Where it is widest, -1 tail .. 1 nose; how full the two ends are; how far nose and tail lift. */ readonly belly: number; readonly nose: number; readonly tail: number; readonly noseLift: number; readonly tailLift: number;
  /** Depth of the cut in the tail. */ readonly notch: number;
  /** Fins: along, across, height, length. */ readonly fins: readonly (readonly [number, number, number, number])[];
}
export const BOARDS: Record<BoardName, BoardShape> = {
  egg: { long: 2.2, wide: 0.55, thick: 0.068, belly: 0.06, nose: 2.8, tail: 2.9, noseLift: 0.115, tailLift: 0.045, notch: 0, fins: [[-0.82, 0, 0.2, 0.2], [-0.72, 0.15, 0.085, 0.11], [-0.72, -0.15, 0.085, 0.11]] },
  fish: { long: 1.72, wide: 0.54, thick: 0.062, belly: 0.1, nose: 1.95, tail: 3.6, noseLift: 0.085, tailLift: 0.03, notch: 0.18, fins: [[-0.62, 0.155, 0.13, 0.26], [-0.62, -0.155, 0.13, 0.26]] },
  log: { long: 2.85, wide: 0.58, thick: 0.074, belly: 0.05, nose: 3.0, tail: 3.0, noseLift: 0.12, tailLift: 0.06, notch: 0, fins: [[-1.12, 0, 0.25, 0.24]] },
};
/** Half the width at x. */
export function halfWidth(b: BoardShape, x: number): number { const h = b.long / 2, t = clamp(x / h, -1, 1), u = t > b.belly ? (t - b.belly) / (1 - b.belly) : (b.belly - t) / (1 + b.belly), n = t > b.belly ? b.nose : b.tail; return (b.wide / 2) * Math.pow(Math.max(0, 1 - Math.pow(u, n)), 1 / (n * 0.86)); }
/** How far from the middle line the board begins at x: more than nothing only in the cut of a fish tail. */
export const inner = (b: BoardShape, x: number): number => (b.notch > 0 ? 0.105 * Math.pow(clamp01((-b.long / 2 + b.notch - x) / b.notch), 0.75) : 0);
/** Height of the deck's middle line at x. */
export const deckAt = (b: BoardShape, x: number): number => { const t = x / (b.long / 2); return t > 0 ? b.noseLift * Math.pow(t, 2.7) : b.tailLift * Math.pow(-t, 2.4); };
/** Height of the deck at (x, z): a little rounder toward the rails. */
export const deck = (b: BoardShape, x: number, z: number): number => { const w = halfWidth(b, x) || 1; return deckAt(b, x) - 0.013 * Math.min(1, (z / w) ** 2); };

export interface BoardMesh { readonly position: Float32Array; readonly normal: Float32Array; /** 1 deck, 0 rail, -1 underside, 2 fin; metres from the rail */ readonly look: Float32Array; readonly index: Uint16Array }
/** Makes one board: two halves, so that a tail may be cut. `fine` below 1: of fewer rings and points, for a small device. */
export function makeBoard(name: BoardName, fine = 1): BoardMesh {
  const b = BOARDS[name], c = new Clay(fine), N = c.less(32, 12), h = b.long / 2, RING = 1 + 2 * c.less(7, 4);
  /** Across half a board: 0 the middle of the deck .. 1 round the rail .. 2 the middle underneath. */
  const at = (x: number, k: number, side: number): Vec3 => {
    const w = Math.max(0.002, halfWidth(b, x)), i = Math.min(inner(b, x), w * 0.97), thin = Math.sqrt(clamp01(w / (b.wide * 0.3))) * lerp(1, 0.72, smooth(0.55, 1, Math.abs(x / h))), T = b.thick * thin, y0 = deckAt(b, x), rail = Math.min(0.046, (w - i) * 0.5), q = k / (RING - 1);
    let z: number, y: number; if (q < 0.34) { z = lerp(i, w - rail, q / 0.34); y = y0 - 0.013 * (z / w) ** 2; } else if (q > 0.66) { z = lerp(w - rail, i, (q - 0.66) / 0.34); y = y0 - T + 0.004 * (z / w) ** 2; } else { const a = ((q - 0.34) / 0.32) * Math.PI, top = y0 - 0.013 * ((w - rail) / w) ** 2, low = y0 - T + 0.004; z = w - rail + rail * Math.sin(a) ** 0.85; y = lerp(low, top, 0.5 + 0.5 * Math.cos(a)) - 0.004 * Math.sin(a); }
    return { x, y, z: z * side };
  };
  for (const side of [1, -1]) {
    const first = c.count; for (let i = 0; i <= N; i++) { const t = (i / N) * 2 - 1, x = Math.sign(t) * h * (1 - Math.pow(1 - Math.abs(t), 1.55)) * 0.9995; for (let k = 0; k < RING; k++) {
      const p = at(x, k, side), e = 0.01, a = at(clamp(x - e, -h, h), k, side), d = at(clamp(x + e, -h, h), k, side), lo = at(x, Math.max(0, k - 0.5), side), hi = at(x, Math.min(RING - 1, k + 0.5), side), ux = d.x - a.x, uy = d.y - a.y, uz = d.z - a.z, vx = hi.x - lo.x, vy = hi.y - lo.y, vz = hi.z - lo.z; let nx = (uz * vy - uy * vz) * side, ny = (ux * vz - uz * vx) * side, nz = (uy * vx - ux * vy) * side; const l = Math.hypot(nx, ny, nz) || 1; nx /= -l; ny /= -l; nz /= -l;
      const q = k / (RING - 1), core = deckAt(b, x) - b.thick * 0.5, half = Math.max(0, halfWidth(b, x) - 0.045); if (ny * (p.y - core) + nz * side * Math.max(0, Math.abs(p.z) - half) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      c.raw(p, { x: nx, y: ny, z: nz }, { bones: [[0, 1]], mat: q < 0.5 ? 1 : -1, edge: Math.max(0, halfWidth(b, x) - Math.abs(p.z)) }); } }
    for (let i = 0; i < N; i++) c.belt(first + i * RING, first + (i + 1) * RING, RING, b.notch > 0);
  }
  for (const [x, z, high, long] of b.fins) { const l: Loft = { o: { x, y: deckAt(b, x) - b.thick + 0.012, z }, d: { x: 0, y: -1, z: 0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 0, z: 1 }, rows: [[0, long * 0.55, long * 0.45, 0.006, 0.006, 0], [high * 0.4, long * 0.36, long * 0.4, 0.0055, 0.0055, -long * 0.2], [high * 0.8, long * 0.2, long * 0.28, 0.004, 0.004, -long * 0.52], [high, long * 0.05, long * 0.1, 0.002, 0.002, -long * 0.72]] }; c.mould({ l, s0: 0, s1: high * 0.999, rows: 5, segs: 8, field: fieldOf(l), endB: true, skin: () => ({ bones: [[0, 1]], mat: 2, edge: 0.05 }) }); }
  const look = new Float32Array(c.count * 2); for (let i = 0; i < c.count; i++) { look[i * 2] = c.look[i * 4]!; look[i * 2 + 1] = c.look[i * 4 + 3]!; }
  return { position: Float32Array.from(c.p), normal: Float32Array.from(c.n), look, index: Uint16Array.from(c.idx) };
}
