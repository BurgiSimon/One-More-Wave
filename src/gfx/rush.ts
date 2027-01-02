// White water that flies past right before the eye is drawn long, the way the eye goes through it: torn into shreds it would flash in the faces of
// light-sensitive players (design/accessibility-requirements.md, row 2), and a real camera blurs it too. Numbers: data/lens.json, rush.
import { Vector3, Vector4 } from 'three';
import { damp, lerp, mod, smooth } from '../core/math.ts';
import LENS from '../../data/lens.json' with { type: 'json' };

export const RUSH = LENS.rush;
/** The streaks' picture repeats after so many metres. */
const AGAIN = 64;
/** And what goes along with the eye, after so many: it has no picture that repeats, so the jump must lie further off than anybody rides, and no further than the numbers stay fine enough. */
const FAR = 4096;

/** How much near white water is drawn long, 0 to 1, after the eye went `metres` in `dt` seconds. A leap to another place is no ride. */
export function rushed(was: number, metres: number, dt: number): number { if (dt <= 0) return was; const v = metres / dt; return v > RUSH.leap ? 0 : damp(was, smooth(RUSH.from[0]!, RUSH.from[1]!, v), RUSH.in, dt); }

/** Which way the eye goes through the water, and how far it has come in the picture of the streaks. They lie along that way: then they stand still before the eye, however fast the water goes by. */
export class Rush {
  /** x, y: the way the eye goes, as a unit along the sea's x and z; z: how much is drawn long; w: how fast the eye goes, m/s. */ readonly way = new Vector4(1, 0, 0, 0); /** x, y: how far the eye has come along that way, drawn long, and across it, metres; z: how far along the sea's x, drawn long too, less when it comes back: it goes on without a jump when the eye turns round. */ readonly at = new Vector3(); private x = 0; private z = 0;
  /** The eye stands at (x, z), `dt` seconds after the last time. */
  step(x: number, z: number, dt: number): void {
    const { way: w, at } = this, dx = x - this.x, dz = z - this.z, far = Math.hypot(dx, dz); this.x = x; this.z = z; if (dt <= 0) return; w.z = rushed(w.z, far, dt); if (far > RUSH.leap * dt || far < 1e-4) return;
    const k = w.z < 0.01 ? 1 : 1 - Math.exp(-RUSH.turn * dt); w.w = lerp(w.w, far / dt, k); const a = lerp(w.x, dx / far, k), b = lerp(w.y, dz / far, k), l = Math.hypot(a, b); if (l > 1e-3) { w.x = a / l; w.y = b / l; } at.set(mod(at.x + (dx * w.x + dz * w.y) * RUSH.long, AGAIN), mod(at.y + dz * w.x - dx * w.y, AGAIN), mod(at.z + dx * RUSH.long + FAR / 2, FAR) - FAR / 2);
  }
  /** Where the water at (px, pz) lies in the picture of the streaks; the shader says the same. */
  spot(px: number, pz: number): [number, number] { const { way: w, at } = this, x = px - this.x, z = pz - this.z; return [(x * w.x + z * w.y) * RUSH.long + at.x, z * w.x - x * w.y + at.y]; }
}
