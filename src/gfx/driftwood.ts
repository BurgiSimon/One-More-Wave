// A trunk the sea has left: it lies on the beach as one sails past it (src/places)
// and beside the fire at evening (src/beach). One tree for both, so it stands here,
// below the parts, which never import each other (ADR-0006).

import { between, type Rng } from '../core/rng.ts';
import { KIND, type More, type P3, type Paint, type Shape } from './shape.ts';

const at = (x: number, y: number, z: number): P3 => ({ x, y, z });
/** Old wood, linear: greyer and darker than any sand. */
const DRIFT: Paint = [0.275, 0.245, 0.225, KIND.drift], SPLIT: Paint = [0.40, 0.33, 0.26, KIND.drift];
/** Length and thickness of such a trunk at size 1, metres. */
export const TRUNK = { long: 5.2, thick: 0.42 };
/** A trunk the sea has left, half sunk in the sand, `long` metres along x and `r` thick at the root: knotted, never evenly tapered, all its branches broken off short. `forked`: a crown of two limbs without a root. */
export function driftwood(s: Shape, rng: Rng, long: number, r: number, forked: boolean): void {
  const bow = (rng() < 0.5 ? -1 : 1) * between(rng, 0.10, 0.16), F = [0, 0.09, 0.27, 0.44, 0.62, 0.86, 1], R = forked ? [0.74, 0.9, 0.78, 0.98, 0.70, 0.54, 0.22] : [1.3, 1.02, 0.84, 1.0, 0.76, 0.70, 0.26], p = (f: number): P3 => at((f - 0.5) * long, r * (0.52 + 0.30 * Math.sin(f * 7 + 1)), long * bow * Math.sin(f * 3.4 + 0.3)), my = (at0: number, l: number) => (f: number): More => [at0 + f * l, 0, 0, 0];
  s.tube(F.map((f, i) => ({ p: p(f), r: r * R[i]! * between(rng, 0.92, 1.08), paint: DRIFT })), 7, my(0, long));
  /** A piece of branch or root: `out` metres from `q`, `wide` at its foot, blunt where it broke. */
  const stub = (q: P3, dx: number, dy: number, dz: number, out: number, wide: number, tip = 0.62): void => { const l = Math.hypot(dx, dy, dz), e = (f: number, lift: number): P3 => at(q.x + (dx / l) * out * f, q.y + (dy / l) * out * f + lift, q.z + (dz / l) * out * f); s.tube([{ p: e(0, 0), r: wide, paint: DRIFT }, { p: e(0.6, 0.05 * out), r: wide * (tip + 0.12), paint: DRIFT }, { p: e(1, 0), r: wide * tip, paint: SPLIT }], 5, my(q.x, out)); };
  if (forked) { const q = p(0.42), w = -Math.sign(bow); stub(q, 0.8, 0.22, 0.62 * w, long * 0.40, r * 0.72, 0.5); stub(p(0.7), -0.1, 0.9, 0.5 * -w, r * 1.5, r * 0.36); stub(p(0.05), -0.7, 0.45, 0.5 * w, r * 1.1, r * 0.5); return; }
  for (let k = 0; k < 5; k++) { const a = -0.35 + (k / 4) * (Math.PI + 0.7) + between(rng, -0.2, 0.2), c = Math.cos(a), n = Math.sin(a), q = p(0.02); stub(at(q.x, q.y + n * r * 0.55, q.z + c * r * 0.55), -0.55, n, c, r * between(rng, 1.0, 1.7), r * between(rng, 0.36, 0.52)); }
  stub(p(0.42), 0.45, 0.9, 0.35 * Math.sign(bow), r * between(rng, 1.7, 2.2), r * 0.40); stub(p(0.66), 0.7, 0.75, -0.5 * Math.sign(bow), r * between(rng, 1.3, 1.8), r * 0.34);
}
