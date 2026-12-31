// Small maths shared by the simulation and the picture. No browser, no three.js.

export interface Vec3 { x: number; y: number; z: number }

export const TAU = Math.PI * 2;
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 at `a`, 1 at `b`, straight in between, held outside. Works for a > b too. */
export const ramp = (a: number, b: number, v: number): number => clamp01((v - a) / (b - a));
/** Like `ramp`, eased at both ends (GLSL smoothstep, also for a > b). */
export const smooth = (a: number, b: number, v: number): number => { let t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }; // written out: it is called thousands of times a picture
/** The length of (x, z). Math.hypot does more, but makes a list of its numbers every time. */
export const flat = (x: number, z: number): number => Math.sqrt(x * x + z * z);
/** Moves `v` toward `to` at `rate` per second whatever the step length. */
export const damp = (v: number, to: number, rate: number, dt: number): number => to + (v - to) * Math.exp(-rate * dt);
/** Moves `v` toward `to` by at most `step`. */
export const approach = (v: number, to: number, step: number): number => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
/** The angle brought into -PI..PI. */
export const wrapAngle = (a: number): number => a - TAU * Math.round(a / TAU);
export const mod = (a: number, n: number): number => ((a % n) + n) % n;

export const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const set = (o: Vec3, x: number, y: number, z: number): Vec3 => { o.x = x; o.y = y; o.z = z; return o; };
export const copy = (o: Vec3, a: Vec3): Vec3 => set(o, a.x, a.y, a.z);
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const cross = (o: Vec3, a: Vec3, b: Vec3): Vec3 => set(o, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const norm = (o: Vec3): Vec3 => { const l = len(o) || 1; o.x /= l; o.y /= l; o.z /= l; return o; };
/** o += a * s */
export const addScaled = (o: Vec3, a: Vec3, s: number): Vec3 => { o.x += a.x * s; o.y += a.y * s; o.z += a.z * s; return o; };

/** A damped spring that can overshoot: the body, the lens and the menu all lean on it. */
export class Spring {
  v = 0; x: number; stiffness: number; damping: number;
  constructor(x = 0, stiffness = 120, damping = 14) { this.x = x; this.stiffness = stiffness; this.damping = damping; }
  step(to: number, dt: number): number {
    // Small fixed sub-steps keep stiff springs stable on a slow frame.
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += ((to - this.x) * this.stiffness - this.v * this.damping) * h; this.x += this.v * h; }
    return this.x;
  }
  reset(x = 0): void { this.x = x; this.v = 0; }
}
