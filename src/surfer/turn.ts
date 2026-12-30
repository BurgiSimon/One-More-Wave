// Turns in space, for bones. Everything writes into its first argument, so a
// picture makes no garbage.

import type { Vec3 } from '../core/math.ts';

export interface Quat { x: number; y: number; z: number; w: number }
export const quat = (): Quat => ({ x: 0, y: 0, z: 0, w: 1 });
export const copyTurn = (o: Quat, a: Quat): Quat => { o.x = a.x; o.y = a.y; o.z = a.z; o.w = a.w; return o; };
/** First `b`, then `a`. */
export const mul = (o: Quat, a: Quat, b: Quat): Quat => {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  o.x = x; o.y = y; o.z = z; o.w = w; return o;
};
/** Turns a direction. */
export const turnVec = (o: Vec3, q: Quat, v: Vec3): Vec3 => {
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
  const x = v.x + q.w * tx + q.y * tz - q.z * ty, y = v.y + q.w * ty + q.z * tx - q.x * tz, z = v.z + q.w * tz + q.x * ty - q.y * tx; o.x = x; o.y = y; o.z = z; return o;
};
/** Turns a direction back. */
export const unturnVec = (o: Vec3, q: Quat, v: Vec3): Vec3 => { const { x, y, z } = q; q.x = -x; q.y = -y; q.z = -z; turnVec(o, q, v); q.x = x; q.y = y; q.z = z; return o; };
/** A turn of `a` radians about the unit axis (x, y, z). */
export const about = (o: Quat, x: number, y: number, z: number, a: number): Quat => { const s = Math.sin(a / 2); o.x = x * s; o.y = y * s; o.z = z * s; o.w = Math.cos(a / 2); return o; };
/** The turn that brings x, y, z onto the three unit directions X, Y, Z. */
export const fromAxes = (o: Quat, X: Vec3, Y: Vec3, Z: Vec3): Quat => {
  const t = X.x + Y.y + Z.z; let s: number;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; o.w = s / 4; o.x = (Y.z - Z.y) / s; o.y = (Z.x - X.z) / s; o.z = (X.y - Y.x) / s; }
  else if (X.x > Y.y && X.x > Z.z) { s = Math.sqrt(1 + X.x - Y.y - Z.z) * 2; o.w = (Y.z - Z.y) / s; o.x = s / 4; o.y = (Y.x + X.y) / s; o.z = (Z.x + X.z) / s; }
  else if (Y.y > Z.z) { s = Math.sqrt(1 + Y.y - X.x - Z.z) * 2; o.w = (Z.x - X.z) / s; o.x = (Y.x + X.y) / s; o.y = s / 4; o.z = (Z.y + Y.z) / s; }
  else { s = Math.sqrt(1 + Z.z - X.x - Y.y) * 2; o.w = (X.y - Y.x) / s; o.x = (Z.x + X.z) / s; o.y = (Z.y + Y.z) / s; o.z = s / 4; }
  return o;
};
/** From `a` toward `b` by `t`, the short way. */
export const between = (o: Quat, a: Quat, b: Quat, t: number): Quat => {
  const k = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -t : t, i = 1 - t, x = a.x * i + b.x * k, y = a.y * i + b.y * k, z = a.z * i + b.z * k, w = a.w * i + b.w * k, l = Math.hypot(x, y, z, w) || 1;
  o.x = x / l; o.y = y / l; o.z = z / l; o.w = w / l; return o;
};
