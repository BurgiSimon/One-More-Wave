// What grows: palms bent by the wind, and bushes that make a skyline uneven.

import data from '../../data/places.json' with { type: 'json' };
import { lerp, TAU } from '../core/math.ts';
import { between, type Rng } from '../core/rng.ts';
import type { Casts } from './shade.ts';
import { KIND, type More, type P3, type Paint, type Shape } from './shape.ts';

const P = data.palms, BARK: Paint = [0.23, 0.155, 0.105, KIND.wood], NUT: Paint = [0.13, 0.075, 0.035, KIND.wood];
/** Greens of the leaves, from old to young. */
const LEAVES: readonly Paint[] = [[0.115, 0.165, 0.045, KIND.leaf], [0.082, 0.175, 0.055, KIND.leaf], [0.10, 0.215, 0.06, KIND.leaf]];
const BUSH: Paint = [0.112, 0.212, 0.068, KIND.bush];

/** One palm at (x, y, z), leaning toward `way`. */
function palm(s: Shape, rng: Rng, x: number, y: number, z: number, way: number, share: number, casts: Casts | null): void {
  const tall = lerp(P.tall[0]!, P.tall[1]!, share), bend = between(rng, P.bend[0]!, P.bend[1]!) * tall, ph = rng() * 6, c = Math.cos(way), n = Math.sin(way), at = (f: number): P3 => ({ x: x + c * bend * f ** 1.7, y: y - 0.6 + (tall + 0.6) * f * (1 - 0.06 * f * (bend / tall) * 2), z: z + n * bend * f ** 1.7 });
  const rings = [0, 0.06, 0.32, 0.66, 1].map((f, i) => ({ p: at(f), r: [0.34, 0.22, 0.17, 0.145, 0.12][i]!, paint: BARK })); s.tube(rings, 4, (f): More => [0, 0, ph, 0.16 * f * f], false);
  const top = at(1), sway = 0.16; casts?.crown(x, y, z, top.x, top.y, top.z, 3.7); s.small = true; for (let k = 0; k < 2; k++) { const a = ph + k * 2.1; s.tube([{ p: { x: top.x + Math.cos(a) * 0.2, y: top.y - 0.42, z: top.z + Math.sin(a) * 0.2 }, r: 0.02, paint: NUT }, { p: { x: top.x + Math.cos(a) * 0.23, y: top.y - 0.26, z: top.z + Math.sin(a) * 0.23 }, r: 0.17, paint: NUT }, { p: { x: top.x + Math.cos(a) * 0.2, y: top.y - 0.06, z: top.z + Math.sin(a) * 0.2 }, r: 0.03, paint: NUT }], 4, () => [0, 0, ph, sway], false); }
  s.small = false; // nine leaves: the young ones stand up, the old ones hang; the wind combs them to its side
  for (let k = 0; k < P.fronds; k++) {
    const a = ((k * 0.382 + 0.1 * rng()) % 1) * TAU, age = k / (P.fronds - 1), rise = lerp(1.05, -0.12, age ** 0.8), long = between(rng, 3.5, 4.5) * (0.86 + 0.018 * tall), dx = Math.cos(a) + c * 0.28, dz = Math.sin(a) + n * 0.28, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, paint = LEAVES[k < 3 ? 2 : k < 7 ? 1 : 0]!, from = s.count, steps = 5; s.small = k % 2 === 1; let px = top.x, py = top.y, pz = top.z, up = rise;
    for (let j = 0; j <= steps; j++) {
      const f = j / steps, w = 0.62 * Math.sin(Math.PI * Math.min(1, 0.10 + f * 0.95)) ** 0.7 * (1 - 0.25 * f), fold = 0.42 + 0.3 * age, my: More = [f, 0, ph + k, sway + 0.24 * f * f], ny = Math.cos(up), nh = -Math.sin(up);
      s.corner(px, py, pz, ux * nh, ny, uz * nh, paint, my); for (const e of [-1, 1]) s.corner(px - uz * w * e, py - w * fold, pz + ux * w * e, ux * nh * 0.8 - uz * 0.5 * e, ny * 0.8, uz * nh * 0.8 + ux * 0.5 * e, paint, [f, e, ph + k, sway + 0.24 * f * f]);
      if (j < steps) { const o = from + j * 3; s.face(o, o + 3, o + 1); s.face(o + 1, o + 3, o + 4); s.face(o, o + 2, o + 3); s.face(o + 2, o + 5, o + 3); }
      const step = long / steps; px += ux * Math.cos(up) * step; py += Math.sin(up) * step; pz += uz * Math.cos(up) * step; up -= (0.31 + 0.14 * age) * (0.7 + f);
    }
  } s.small = false;
}
/** Three or five palms around (x, z), all leaning the same way but none like the other. `high` is the ground, `casts` takes their shadows. */
export function palms(s: Shape, rng: Rng, x: number, z: number, n: number, way: number, high: (x: number, z: number) => number, casts: Casts | null = null): void {
  for (let k = 0; k < n; k++) { const a = k * 2.4 + rng(), r = k ? P.apart * Math.sqrt(k) * between(rng, 0.75, 1.1) : 0, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = high(px, pz); if (y > 0.7) palm(s, rng, px, y, pz, way + between(rng, -0.55, 0.55), k ? rng() * 0.8 : 1, casts); }
}
/** A round bush or the crown of a tree, `r` across half: a dome with a few dents, dark at its foot. `light` 0..1 is the tone of the grove it belongs to. */
export function bush(s: Shape, rng: Rng, x: number, y: number, z: number, r: number, light: number): void {
  const from = s.count, sides = 6, ph = rng() * 6, dent = (): number => between(rng, 0.86, 1.1);
  for (const [h, w] of [[-0.35, 0.86], [0.18, 1], [0.62, 0.72]] as const) for (let j = 0; j < sides; j++) { const a = ((j + h) / sides) * TAU + ph, q = r * w * dent(), up = Math.max(-0.2, h) + 0.15, l = Math.hypot(w, up); s.corner(x + Math.cos(a) * q, y + h * r * dent(), z + Math.sin(a) * q, (Math.cos(a) * w) / l, up / l, (Math.sin(a) * w) / l, BUSH, [light, 0.5 + h * 0.7, ph, 0]); } const top = s.corner(x, y + 0.92 * r, z, 0, 1, 0, BUSH, [light, 1.15, ph, 0]);
  for (let k = 0; k < 2; k++) for (let j = 0; j < sides; j++) { const a = from + k * sides + j, b = from + k * sides + ((j + 1) % sides); s.face(a, a + sides, b); s.face(b, a + sides, b + sides); } for (let j = 0; j < sides; j++) s.face(from + 2 * sides + j, top, from + 2 * sides + ((j + 1) % sides));
}
