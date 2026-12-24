// Small math helpers shared by every module. No three.js in here so the
// simulation can run headless in node.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => sat((v - a) / (b - a));
export const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt)); // frame-rate independent lerp
export const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

export function rng(seed) { // mulberry32
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash1 = (n) => { let t = Math.imul((n | 0) ^ 0x5bd1e995, 0x27d4eb2d); t ^= t >>> 15; t = Math.imul(t, 0x85ebca6b); t ^= t >>> 13; return (t >>> 0) / 4294967296; };
export function noise1(x) { // smooth value noise, -1..1
  const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10);
  return lerp(hash1(i), hash1(i + 1), u) * 2 - 1;
}

// plain-array vec3 helpers: v3 = {x,y,z}
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const set3 = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
export const copy3 = (o, a) => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
export const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len3 = (a) => Math.hypot(a.x, a.y, a.z);
export const cross3 = (o, a, b) => { const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x; o.x = x; o.y = y; o.z = z; return o; };
export const norm3 = (o) => { const l = Math.hypot(o.x, o.y, o.z) || 1; o.x /= l; o.y /= l; o.z /= l; return o; };
export const addScaled3 = (o, a, s) => { o.x += a.x * s; o.y += a.y * s; o.z += a.z * s; return o; };

// critically-ish damped spring, returns via object {v, d}
export class Spring {
  constructor(value = 0, stiffness = 120, damping = 18) { this.x = value; this.v = 0; this.k = stiffness; this.c = damping; this.target = value; }
  step(dt, target = this.target) {
    this.target = target;
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (this.k * (target - this.x) - this.c * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  kick(dv) { this.v += dv; }
}
