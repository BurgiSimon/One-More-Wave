// How the water stands along a shore, for the paint of the ground: at every few
// metres its height now, and how high it has just climbed and is running back
// from. On rock the swell shoots up and drains; on sand each line of swell sends
// the tongues the beach itself knows (src/sea/runup.ts).

import data from '../../data/places.json' with { type: 'json' };
import { clamp, damp } from '../core/math.ts';
import { ahead, crestAge, passed, reachAt, works } from '../sea/runup.ts';
import type { Sea } from '../sea/sea.ts';
import type { Shore } from './land.ts';

const T = data.tide, p = { x: 0, y: 0, z: 0 };
/** Most places along one island's shore; the shader gets one vector for each. */
export const TIDES = 128; /** Numbers for one place. */ export const EACH = 4;

export class Tide {
  /** For each place: height of the water, and of the wash above it, metres over the water at rest; lines of swell that have passed it (see SWASH); how much the sea works at it, 0..1. */ readonly at = new Float32Array(TIDES * EACH);
  private readonly spots: readonly Shore[]; private readonly goal: Float32Array; private readonly rate: Float32Array; private readonly age: Float32Array; private readonly lines: Float32Array; private turn = 0; private fresh = true;
  constructor(spots: readonly Shore[]) { this.spots = spots; const n = spots.length; this.goal = new Float32Array(n); this.rate = new Float32Array(n); this.age = new Float32Array(n); this.lines = new Float32Array(n); }
  /** `x`, `z`: the copy of the island that is in the picture; (ex, ez): the eye. Only `perPicture` places ask the sea in one picture, those near the eye first; the others go on as they went. */
  update(sea: Sea, x: number, z: number, ex: number, ez: number, dt: number): void {
    const { spots, at, goal, rate, age } = this, n = spots.length, all = this.fresh; this.fresh = false; if (all) for (let k = 0; k < n; k++) this.lines[k] = ahead(sea, x + spots[k]!.x, z + spots[k]!.z, z);
    for (let tried = 0, asked = 0; tried < n && (all || asked < T.perPicture); tried++) {
      const k = (this.turn = (this.turn + 1) % n), s = spots[k]!, wx = x + s.x + s.nx * 0.6, wz = z + s.z + s.nz * 0.6; if (!all && age[k]! < T.late && Math.abs(wx - ex) + Math.abs(wz - ez) > T.near) continue; asked++;
      sea.point(wx, wz, p); if (Math.abs(p.x - wx) + Math.abs(p.z - wz) > 0.5) sea.point(2 * wx - p.x, 2 * wz - p.z, p); // the water that stands here now rests a little beside
      const y = clamp(p.y, -2.5, 6); rate[k] = all || age[k]! > 0.4 ? 0 : clamp((y - goal[k]!) / Math.max(age[k]!, 0.01), -T.fastest, T.fastest); goal[k] = y; age[k] = 0; if (all) { at[k * EACH] = y; at[k * EACH + 3] = works(sea, wx, wz, s.nz); }
    }
    const now = passed(sea, z); for (let k = 0; k < n; k++) {
      const s = spots[k]!, o = k * EACH; at[o + 2] = now + this.lines[k]!; age[k] = age[k]! + dt; at[o] = damp(at[o]!, goal[k]! + rate[k]! * Math.min(age[k]!, 0.2), 14, dt);
      if (s.sand) at[o + 1] = reachAt(crestAge(sea, x + s.x, z + s.z)); else at[o + 1] = Math.max(at[o]! + T.climb * Math.max(0, rate[k]!), at[o + 1]! - T.drain * dt, at[o]!);
    }
  }
}
