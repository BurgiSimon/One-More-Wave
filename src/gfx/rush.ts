// White water that flies past right before the eye is drawn long, the way the eye goes through it: torn into shreds it would flash in the faces of
// light-sensitive players (design/accessibility-requirements.md, row 2), and a real camera blurs it too. Numbers: data/lens.json, rush.
import { Vector2, Vector3 } from 'three';
import { clamp01, damp, lerp, mod, smooth } from '../core/math.ts';
import LENS from '../../data/lens.json' with { type: 'json' };

export const RUSH = LENS.rush;
/** The streaks' picture repeats after so many metres. */
const AGAIN = 64;

/** How much near white water is drawn long, 0 to 1, after the eye went `metres` in `dt` seconds: under a roof (`cover`) it is close on all sides and flies past at every speed. A leap to another place is no ride. */
export function rushed(was: number, metres: number, cover: number, dt: number): number { if (dt <= 0) return was; const v = metres / dt, k = clamp01(cover); return v > RUSH.leap ? 0 : damp(was, smooth(lerp(RUSH.from[0]!, RUSH.tube[0]!, k), lerp(RUSH.from[1]!, RUSH.tube[1]!, k), v), RUSH.in, dt); }

/** Which way the eye goes through the water, and how far it has come in the picture of the streaks. They lie along that way: then they stand still before the eye, however fast the water goes by. */
export class Rush {
  /** x, y: the way the eye goes, as a unit along the sea's x and z; z: how much is drawn long. */ readonly way = new Vector3(1, 0, 0); /** How far the eye has come along that way, drawn long, and across it, metres. */ readonly at = new Vector2(); private x = 0; private z = 0;
  /** The eye stands at (x, z), `dt` seconds after the last time; `cover` how deep she is in a tube. */
  step(x: number, z: number, cover: number, dt: number): void {
    const { way: w, at } = this, dx = x - this.x, dz = z - this.z, far = Math.hypot(dx, dz); this.x = x; this.z = z; if (dt <= 0) return; w.z = rushed(w.z, far, cover, dt); if (far > RUSH.leap * dt || far < 1e-4) return;
    const k = w.z < 0.01 ? 1 : 1 - Math.exp(-RUSH.turn * dt), a = lerp(w.x, dx / far, k), b = lerp(w.y, dz / far, k), l = Math.hypot(a, b); if (l > 1e-3) { w.x = a / l; w.y = b / l; } at.set(mod(at.x + (dx * w.x + dz * w.y) * RUSH.long, AGAIN), mod(at.y + dz * w.x - dx * w.y, AGAIN));
  }
  /** Where the water at (px, pz) lies in the picture of the streaks; the shader says the same. */
  spot(px: number, pz: number): [number, number] { const { way: w, at } = this, x = px - this.x, z = pz - this.z; return [(x * w.x + z * w.y) * RUSH.long + at.x, z * w.x - x * w.y + at.y]; }
}
