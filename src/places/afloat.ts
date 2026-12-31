// What floats: bells on buoys and small boats. The swell lifts and tips them; a
// buoy swings back like a bottle, and when it tips far enough its bell speaks.

import data from '../../data/places.json' with { type: 'json' };
import { clamp, clamp01, damp } from '../core/math.ts';
import { between, hash2, makeRng } from '../core/rng.ts';
import type { Moment } from '../game/moment.ts';
import { shortest } from '../sea/field.ts';
import type { Sea } from '../sea/sea.ts';
import type { Float } from '../ride/board.ts';
import type { Buoy, Layout } from '../world/layout.ts';
import { along, courses, type Course } from './sites.ts';

const RAD = Math.PI / 180, B = data.buoys, C = data.boats, NEAR = 170, FAR = 420;
/** Something afloat as it is drawn: world place, which way it looks, how it leans (radians toward +x and +z). */
export interface Afloat { x: number; y: number; z: number; yaw: number; leanX: number; leanZ: number; /** Metres from the eye. */ far: number }
const p0 = { x: 0, y: 0, z: 0 };
/** Height of the water: exact near by, quick far away. */
const water = (sea: Sea, x: number, z: number, exact: boolean): number => { if (exact) return sea.heightAt(x, z); sea.point(x, z, p0); return p0.y; };

export class Bell {
  private readonly k: number; readonly at: Afloat = { x: 0, y: 0, z: 0, yaw: 0, leanX: 0, leanZ: 0, far: 1e9 }; readonly buoy: Buoy; private vx = 0; private vz = 0; private wait = 0; private fresh = true; private last = 0; private readonly rest: { readonly x: number; readonly z: number }; private readonly rng;
  constructor(b: Buoy, k: number, seed: number) { this.buoy = b; this.k = k; this.rng = makeRng(seed * 131 + k * 17 + 3); const a = Math.PI * (1.3 + 0.4 * hash2(k, 5, seed)), lean = B.lean * RAD; this.rest = { x: Math.cos(a) * lean, z: Math.sin(a) * lean }; this.wait = between(this.rng, 0.5, B.between[0]!); this.at.yaw = hash2(k, 9, seed) * 6; }
  update(m: Moment): void {
    const { at, buoy, rest } = this, e = m.lens.eye, dt = m.dt; at.x = e.x + shortest(buoy.x - e.x); at.z = e.z + shortest(buoy.z - e.z); at.far = Math.hypot(at.x - e.x, at.z - e.z); if (at.far > C.seen) { this.fresh = true; return; }
    const near = at.far < NEAR, sea = m.sea, r = 1.1, y = water(sea, at.x, at.z, near), sx = (water(sea, at.x + r, at.z, false) - water(sea, at.x - r, at.z, false)) / (2 * r), sz = (water(sea, at.x, at.z + r, false) - water(sea, at.x, at.z - r, false)) / (2 * r);
    const f = m.world.floats[this.k]; if (f && f.hit > 0) { this.vx += f.hx * f.hit * B.touch; this.vz += f.hz * f.hit * B.touch; this.wait = between(this.rng, B.between[0]!, B.between[1]!); m.heard.push({ what: 'bell', x: at.x, y: at.y + 1.2, z: at.z, note: buoy.note, strength: clamp01(0.5 + 0.5 * f.hit) }); f.hit = 0; } // she has touched it
    // it stands across the slope of the water, late and with a swing
    const tx = rest.x - clamp(sx, -0.7, 0.7) * 1.25, tz = rest.z - clamp(sz, -0.7, 0.7) * 1.25; if (this.fresh) { this.fresh = false; at.leanX = tx; at.leanZ = tz; at.y = y; this.vx = this.vz = 0; }
    at.y = damp(at.y, y - 0.05, 9, dt); const w = B.swing, steps = Math.max(1, Math.ceil(dt / 0.02)), h = dt / steps; for (let k = 0; k < steps; k++) { this.vx += ((tx - at.leanX) * w * w - 2 * B.calm * w * this.vx) * h; this.vz += ((tz - at.leanZ) * w * w - 2 * B.calm * w * this.vz) * h; at.leanX += this.vx * h; at.leanZ += this.vz * h; } const l = Math.hypot(at.leanX, at.leanZ), most = 48 * RAD; if (l > most) { at.leanX *= most / l; at.leanZ *= most / l; }
    // it speaks at the end of a swing; the longer it was silent, the less it takes
    this.wait -= dt; const off = Math.hypot(at.leanX - rest.x, at.leanZ - rest.z), turns = this.last > 0 && this.vz * Math.sign(at.leanZ - rest.z || 1) <= 0; this.last = this.vz * Math.sign(at.leanZ - rest.z || 1); if (at.far > B.heard || this.wait > 0 || !turns || off < B.tip * RAD * clamp01(1 + this.wait / 6)) return;
    this.wait = between(this.rng, B.between[0]!, B.between[1]!); m.heard.push({ what: 'bell', x: at.x, y: at.y + 1.2, z: at.z, note: buoy.note, strength: clamp01(0.35 + off / (16 * RAD)) });
  }
}

export class Boat {
  readonly at: Afloat = { x: 0, y: 0, z: 0, yaw: 0, leanX: 0, leanZ: 0, far: 1e9 }; readonly course: Course; private float: Float | null = null; private fresh = true; private wait = 0; private readonly way = { x: 0, z: 0, yaw: 0 };
  constructor(c: Course) { this.course = c; }
  update(m: Moment): void {
    const { at, way } = this, e = m.lens.eye; along(this.course, m.t, way); at.x = e.x + shortest(way.x - e.x); at.z = e.z + shortest(way.z - e.z); const f = (this.float ??= m.world.launch(at.x, at.z, C.touch)); f.x = at.x; f.z = at.z; if (f.hit > 0) { at.leanX += 0.1 * f.hx * f.hit; at.leanZ += 0.1 * f.hz * f.hit; f.hit = 0; } at.yaw = way.yaw; at.far = Math.hypot(at.x - e.x, at.z - e.z); if (at.far > C.seen) { this.fresh = true; return; }
    const near = at.far < NEAR, sea = m.sea; if (at.far > FAR && !this.fresh) { const k = m.t * 0.9 + this.course.from; at.y = damp(at.y, water(sea, at.x, at.z, false), 5, m.dt); at.leanX = 0.05 * Math.sin(k); at.leanZ = 0.06 * Math.sin(k * 0.8 + 2); return; } const c = Math.cos(at.yaw), n = Math.sin(at.yaw), bow = water(sea, at.x + c * 2.6, at.z + n * 2.6, false), stern = water(sea, at.x - c * 2.6, at.z - n * 2.6, false), right = water(sea, at.x - n * 1.4, at.z + c * 1.4, false), left = water(sea, at.x + n * 1.4, at.z - c * 1.4, false), mid = water(sea, at.x, at.z, near);
    const pitch = clamp((bow - stern) / 5.2, -0.4, 0.4), roll = clamp((right - left) / 2.8, -0.4, 0.4) * 0.7 - (this.course.pace ? 0.10 : 0.02), y = (mid * 2 + bow + stern) / 4 - 0.06, go = (from: number, to: number, rate: number): number => (this.fresh ? to : damp(from, to, rate, m.dt));
    const lx = -(pitch * c - roll * n), lz = -(pitch * n + roll * c); at.leanX = go(at.leanX, lx, 2.6); at.leanZ = go(at.leanZ, lz, 2.6); at.y = go(at.y, y, 5); this.fresh = false;
    // the water breaks a little along the hull, so it lies in the sea and not on it
    this.wait -= m.dt; if (at.far < C.lap && this.wait <= 0) { this.wait = 0.3; sea.point(at.x, at.z, p0); const x = 2 * at.x - p0.x - c * 0.3, z = 2 * at.z - p0.z - n * 0.3; for (const q of [1, -1]) m.mark(x - n * q * 1.0, z + c * q * 1.0, 3.1, 0.34, at.yaw, 0.4, 0.05, 0.05); }
  }
}
export const fleet = (l: Layout, seed: number): Boat[] => courses(l, seed).map((c) => new Boat(c));
