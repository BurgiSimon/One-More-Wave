// The ground under the sea and above it: reefs and islands, and what they do to
// the swell. "Mounds, drowned or dry": one hill of the sea bed is a wave when it
// stays under water and an island when it does not.

import { clamp01, lerp, smooth } from '../core/math.ts';
import { noise1 } from '../core/rng.ts';
import { Field, shortest } from './field.ts';
import { shallowness, type Reef } from './reef.ts';

/** An island as far as the swell cares: where it stands, half its width and depth, and how many metres of water lie before it. */
export interface Isle { readonly x: number; readonly z: number; readonly rx: number; readonly rz: number; away(x: number, z: number): number; /** The still water in front of its sand. */ readonly cove?: { readonly x: number; readonly z: number } | null }


const CELLS = 156; // 16 m
const gauss = (d: number, s: number): number => Math.exp(-(d * d) / (2 * s * s));

export class Ground {
  readonly reefs: readonly Reef[]; readonly islands: readonly Isle[];
  /** Metres the swell is held back, and how tall it stands. */
  readonly held: Field; readonly tall: Field; private readonly hold: readonly { readonly late: number; readonly long: number; readonly wide: number }[];
  constructor(reefs: readonly Reef[], islands: readonly Isle[]) {
    this.reefs = reefs; this.islands = islands;
    this.held = new Field(CELLS, (x, z) => {
      let h = 0;
      for (const r of reefs) {
        const zeta = -shortest(z - r.z), dx = shortest(x - r.x), run = Math.max(r.right?.run ?? 0, r.left?.run ?? 0);
        if (zeta < -160 || zeta > run + 620 || Math.abs(dx) > 520) continue;
        // it slows down over the reef, and the crest straightens again behind it
        const grow = smooth(-90, 90, zeta), heal = 1 - smooth(run * 0.6, run + 560, zeta), wide = 58 + 0.16 * Math.max(0, zeta);
        h += (r.deep ? 9 : lerp(13, 21, clamp01(r.size - 0.4))) * grow * heal * gauss(dx, wide);
      }
      for (const i of islands) {
        const zeta = -shortest(z - i.z), dx = shortest(x - i.x); if (zeta < -300 || zeta > 760 || Math.abs(dx) > 600) continue;
        h += 30 * smooth(-i.rz - 90, i.rz, zeta) * (1 - smooth(i.rz, i.rz + 620, zeta)) * gauss(dx, i.rx * 0.9 + 46 + 0.12 * Math.max(0, zeta));
      }
      return h;
    });
    this.hold = reefs.map((r) => ({ late: this.held.read(r.x, r.z), long: Math.max(r.right?.run ?? 0, r.left?.run ?? 0) + 60, wide: Math.max(r.right?.offset(1e9) ?? 0, r.left?.offset(1e9) ?? 0) + 60 }));
    this.tall = new Field(CELLS, (x, z) => {
      let t = 0.94 + 0.16 * noise1(x / 310 + 3, 4) * noise1(z / 270 + 9, 5) * 2 - 0.08;
      // over an outer reef every line lifts its back, also those that do not break: the place can be learnt
      for (const r of reefs) if (r.deep) { const zeta = -shortest(z - r.z), side = r.right ? 1 : -1, dx = shortest(x - r.x) * side, e = (r.right ?? r.left)!, long = e.offset(1e9); if (zeta > -120 && zeta < e.run + 80 && dx > -120 && dx < long + 120) t *= 1 + 0.45 * smooth(-120, 0, zeta) * (1 - smooth(e.run - 60, e.run + 80, zeta)) * smooth(-120, 0, dx) * (1 - smooth(long - 60, long + 120, dx)); }
      // the sea is quiet behind an island
      for (const i of islands) {
        const zeta = -shortest(z - i.z), dx = shortest(x - i.x); if (zeta < -i.rz * 1.2 || zeta > 640) continue;
        const wide = i.rx * lerp(1.12, 0.55, clamp01(zeta / 560)); t *= 1 - 0.94 * smooth(-i.rz * 0.9, i.rz * 0.3, zeta) * (1 - smooth(150, 620, zeta)) * (1 - smooth(wide * 0.75, wide + 34 + Math.max(0, zeta) * 0.1, Math.abs(dx)));
      }
      for (const { cove } of islands) if (cove) t *= 0.05 + 0.95 * smooth(48, 112, Math.hypot(shortest(x - cove.x), shortest(z - cove.z)));
      return t;
    });
  }
  /** 0 deep .. 1 just under the surface. */
  shallow(x: number, z: number): number {
    let v = 0;
    // the reef lies where the curl passes: a line that runs ahead out there breaks nearer to the beach
    const late = this.held.read(x, z); this.reefs.forEach((r, i) => { const dx = shortest(x - r.x), h = this.hold[i]!, dz = shortest(z - r.z) + h.late - late; if (Math.abs(dx) < h.wide && dz < 60 && dz > -h.long) v = Math.max(v, shallowness(r, r.x + dx, r.z + dz) * (r.deep ? 0.45 : 1)); });
    for (const i of this.islands) { const d = i.away(x, z); if (d < 60) v = Math.max(v, 1 - smooth(4, 60, d)); }
    return v;
  }
  /** The nearest copy of a place, for somebody at (x, z). */
  static near<T extends { x: number; z: number }>(p: T, x: number, z: number): { x: number; z: number } { return { x: x + shortest(p.x - x), z: z + shortest(p.z - z) }; }
}
