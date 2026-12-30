// A fixed number of places for things in the air. What a drop does after it left
// the water is known the moment it leaves, so only its birth is stored; the
// graphics card works out where it is now, with the same sums as `where`.

import { BufferAttribute, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute } from 'three';
import type { Vec3 } from '../../core/math.ts';

/** Metres per second squared. */
export const GRAVITY = 9.81;
/** Numbers kept for each: place and time of birth; speed and life; size, drag, sinking speed, seed; light, glow, torn, floor. */
export const STRIDE = 16;

/** One thing thrown into the air. Fill in one and hand it to `Pool.add`; it is copied. */
export interface Toss {
  /** World place and speed when it leaves the water. */ x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Seconds since it left: things are born between two pictures. */ ago: number;
  /** Seconds it lasts. */ life: number;
  /** Half its size in metres. */ size: number;
  /** How quickly the air takes its speed away, per second. */ drag: number;
  /** The speed at which it falls when the air holds it, m/s; negative for bubbles, which rise. */ sink: number;
  /** 0..1, chooses its shape. */ seed: number;
  /** How much light it gets, 0..1; how much it glows at night, 0..1. */ light: number; glow: number;
  /** Drops: 0 a whole sheet of water .. 1 single dots. Mist: how opaque, 0..1. */ torn: number;
  /** Height of the water under it, metres. */ floor: number;
}
export const toss = (): Toss => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ago: 0, life: 1, size: 0.1, drag: 1, sink: 5, seed: 0, light: 0.5, glow: 0, torn: 0.5, floor: 0 });

/** Metres along one direction after `t` seconds: started with `v`, the air pulls it toward the speed `end`. */
export const along = (v: number, end: number, drag: number, t: number): number => end * t + ((v - end) * (1 - Math.exp(-drag * t))) / drag;

/** Seconds until something thrown up with `vy` from `height` above the water is back on it. */
export function airTime(vy: number, height: number, drag: number, sink: number): number {
  let t = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * Math.max(0, height))) / GRAVITY + 0.05;
  t = Math.max(t, height / Math.max(0.1, sink)); // from the late side Newton cannot run away: the path is an arch
  for (let i = 0; i < 5; i++) { const y = height + along(vy, -sink, drag, t), v = -sink + (vy + sink) * Math.exp(-drag * t); if (v > -0.01) break; t = Math.max(0, t - y / v); }
  return t;
}

export class Pool {
  readonly size: number; readonly data: Float32Array; readonly geometry = new InstancedBufferGeometry();
  /** Its own clock, seconds; set back now and then so that small times stay exact. */
  now = 0;
  /** How many are in the air. */
  alive = 0;
  /** How many were thrown, and how many found no place, since the start. */
  thrown = 0; refused = 0;
  private readonly buffer: InstancedInterleavedBuffer; private readonly dies: Float32Array; private next = 0; private first = -1; private last = -1;
  constructor(size: number) {
    this.size = size; this.data = new Float32Array(size * STRIDE); this.dies = new Float32Array(size).fill(-1); this.buffer = new InstancedInterleavedBuffer(this.data, STRIDE, 1); this.buffer.setUsage(DynamicDrawUsage);
    for (let i = 0; i < size; i++) this.data[i * STRIDE + 7] = -1;
    const g = this.geometry; g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ['aBorn', 'aFly', 'aKind', 'aMore'].forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(this.buffer, 4, i * 4))); g.instanceCount = 0;
  }
  /** Full, 0..1. Sources that can wait throw less when it is high. */
  get load(): number { return this.alive / this.size; }
  /** Lets `dt` seconds pass. */
  step(dt: number): void {
    this.now += dt; if (this.now > 128) { this.turnBack(this.now); this.touchAll(); }
    let n = 0, most = 0; const { dies, now } = this; for (let i = 0; i < this.size; i++) if (dies[i]! > now) { n++; most = i; } this.alive = n; this.geometry.instanceCount = n ? most + 1 : 0;
  }
  /** Throws one; its place is kept relative to the origin (ox, oz). False when every place is taken. */
  add(o: Toss, ox: number, oz: number): boolean {
    const born = this.now - o.ago; if (!(born + o.life > this.now) || !(o.size > 0)) return false;
    let i = this.next; const { dies, now, size } = this; for (let k = 0; dies[i]! > now; k++) { if (k >= 24) { this.refused++; this.next = (i + 1) % size; return false; } i = (i + 1) % size; } // looks a little further, never everywhere
    const d = this.data, a = i * STRIDE; d[a] = o.x - ox; d[a + 1] = o.y; d[a + 2] = o.z - oz; d[a + 3] = born; d[a + 4] = o.vx; d[a + 5] = o.vy; d[a + 6] = o.vz; d[a + 7] = o.life; d[a + 8] = o.size; d[a + 9] = o.drag; d[a + 10] = o.sink; d[a + 11] = o.seed; d[a + 12] = o.light; d[a + 13] = o.glow; d[a + 14] = o.torn; d[a + 15] = o.floor;
    dies[i] = born + o.life; this.next = (i + 1) % size; this.alive++; this.thrown++; if (i >= this.geometry.instanceCount) this.geometry.instanceCount = i + 1; if (this.first < 0) this.first = this.last = i; else { this.first = Math.min(this.first, i); this.last = Math.max(this.last, i); } return true;
  }
  /** The origin of the picture jumped by (dx, dz) metres: everything keeps its place in the world. */
  shift(dx: number, dz: number): void { const d = this.data; for (let a = 0; a < d.length; a += STRIDE) { d[a]! -= dx; d[a + 2]! -= dz; } this.touchAll(); }
  /** Hands what is new to the graphics card. */
  send(): void {
    if (this.first < 0) return; const b = this.buffer; if (b.updateRanges.length > 8) { b.clearUpdateRanges(); b.addUpdateRange(0, this.data.length); } else b.addUpdateRange(this.first * STRIDE, (this.last - this.first + 1) * STRIDE);
    b.needsUpdate = true; this.first = this.last = -1;
  }
  /** Where number `i` is now, relative to the origin; false when it is not in the air. */
  where(i: number, windX: number, windZ: number, o: Vec3): boolean {
    const d = this.data, a = i * STRIDE, t = this.now - d[a + 3]!, k = d[a + 9]!, sink = d[a + 10]!, w = sink < 0 ? 0 : 1; if (!(this.dies[i]! > this.now)) return false;
    o.x = d[a]! + along(d[a + 4]!, windX * w, k, t); o.y = d[a + 1]! + along(d[a + 5]!, -sink, k, t); o.z = d[a + 2]! + along(d[a + 6]!, windZ * w, k, t); return true;
  }
  private touchAll(): void { this.first = 0; this.last = this.size - 1; }
  private turnBack(by: number): void { this.now -= by; for (let i = 0; i < this.size; i++) { this.dies[i]! -= by; this.data[i * STRIDE + 3]! -= by; } }
}
