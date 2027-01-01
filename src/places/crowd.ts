// Many copies of one solid thing, each with its own place and attitude: bells,
// boats, rocks. One draw call for all of a kind, none when none is in the picture.

import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type ShaderMaterial } from 'three';
import type { Shared, Uniforms } from '../gfx/shared.ts';
import { solid } from './paint.ts';
import type { Shape } from '../gfx/shape.ts';

export class Crowd {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; private readonly at: InstancedBufferAttribute; private readonly turn: InstancedBufferAttribute; private readonly long: InstancedBufferAttribute; private count = 0; private readonly most: number; /** Metres from the place of one to its furthest corner, and a little more. */ readonly reach: number;
  constructor(s: Shared, shape: Shape, most: number, u: Uniforms) {
    const body = shape.geometry(), { center, radius } = body.boundingSphere!, g = new InstancedBufferGeometry(); this.reach = 1.1 * (center.length() + radius); g.index = body.index; for (const k of ['position', 'normal', 'aPaint', 'aMore']) g.setAttribute(k, body.getAttribute(k)); this.most = most;
    const attr = (name: string): InstancedBufferAttribute => { const a = new InstancedBufferAttribute(new Float32Array(Math.max(1, most) * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); return a; }; this.at = attr('aAt'); this.turn = attr('aTurn'); this.long = attr('aLong'); this.mesh = new Mesh(g, solid(s, u, true)); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  clear(): void { this.count = 0; }
  /** Adds one: place in the picture's world, size, which way it looks, how its mast leans toward +x and +z, how it is stretched, the water beside it, its number. */
  add(x: number, y: number, z: number, size: number, yaw: number, leanX = 0, leanZ = 0, ax = 0, az = 0, water = 0, id = 0): void {
    if (this.count >= this.most) return; const i = this.count++, l = Math.hypot(leanX, leanZ), h = l / 2, k = l > 1e-5 ? Math.sin(h) / l : 0, tx = leanZ * k, tz = -leanX * k, tw = Math.cos(h), sy = Math.sin(-yaw / 2), cy = Math.cos(yaw / 2); this.at.setXYZW(i, x, y, z, size); this.turn.setXYZW(i, tx * cy - tz * sy, tw * sy, tz * cy + tx * sy, tw * cy); this.long.setXYZW(i, ax, az, water, id);
  }
  send(): void { this.mesh.visible = this.count > 0; this.mesh.geometry.instanceCount = this.count; if (this.count) for (const a of [this.at, this.turn, this.long]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * 4); a.needsUpdate = true; } }
}
