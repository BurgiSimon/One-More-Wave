// The whale. Rare, far off, slow: a breath as high as a house, a back that rolls
// by, a few times over; then it arches, the fluke stands in the air, and it is
// gone for minutes. It never minds her, but it does not let her come close. At
// night nobody sees it: one hears a breath, and sometimes the song.

import { clamp, damp, lerp, smooth } from '../core/math.ts';
import { between, type Rng } from '../core/rng.ts';
import type { Moment } from '../game/moment.ts';
import { pose, type Pose } from './pose.ts';
import { LIFE, range, type Kind, type Senses } from './senses.ts';

const N = LIFE.whale, HOURS = LIFE.hours.whales;
/** A keyframe: second, height of its middle over the water, pitch, how far the back is arched, tail lifted. */
type Key = readonly [t: number, y: number, pitch: number, arch: number, tail: number];
const BREATH: readonly Key[] = [[0, -5.4, 0.34, 0, 0], [1.1, -1.7, 0.24, 0.05, 0], [2, -0.62, 0.1, 0.2, 0], [3.2, -0.5, -0.02, 0.42, 0], [4.6, -0.85, -0.14, 0.6, 0], [6, -1.9, -0.18, 0.5, 0], [7.6, -3.6, -0.1, 0.2, 0], [9.5, -5.6, 0, 0, 0]];
const DIVE: readonly Key[] = [[0, -5.4, 0.34, 0, 0], [1.1, -1.7, 0.24, 0.05, 0], [2, -0.6, 0.1, 0.25, 0], [3.2, -0.45, -0.08, 0.6, 0], [4.4, -1, -0.34, 0.95, 0], [5.6, -2.5, -0.72, 0.9, 0.05], [6.8, -3.7, -1.08, 0.5, 0.1], [8, -4.4, -1.3, 0.15, 0.1], [9.4, -5.5, -1.42, 0, -0.25], [11, -8, -1.48, 0, -0.35], [13, -13, -1.5, 0, 0], [15, -20, -1.5, 0, 0]];
/** Smoothly through the keyframes. */
function read(keys: readonly Key[], t: number, c: 1 | 2 | 3 | 4): number { let i = 0; while (i < keys.length - 2 && t > keys[i + 1]![0]) i++; const a = keys[Math.max(0, i - 1)]!, b = keys[i]!, d = keys[i + 1]!, e = keys[Math.min(keys.length - 1, i + 2)]!, h = d[0] - b[0], u = clamp((t - b[0]) / h, 0, 1), m0 = ((d[c] - a[c]) / (d[0] - a[0] || 1)) * h, m1 = ((e[c] - b[c]) / (e[0] - b[0] || 1)) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b[c] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * d[c] + (u3 - u2) * m1; }

/** A breath in the air: where it left the water, how high it goes, and how long ago. */
export interface Plume { x: number; y: number; z: number; high: number; age: number; seed: number }

export class Whale implements Kind {
  readonly pose: Pose = pose(); /** off, or how it moves now. */ mode: 'off' | 'breath' | 'between' | 'dive' = 'off'; readonly plumes: Plume[] = Array.from({ length: 3 }, () => ({ x: 0, y: 0, z: 0, high: 0, age: 99, seed: 0 }));
  private wait = N.first; private t = 0; private left = 0; private x = 0; private z = 0; private vx = 0; private vz = 0; private level = 0; private blown = false; private slapped = false; private turn = 0; private night = 40; private song = 50; private readonly rng: Rng;
  constructor(rng: Rng) { this.rng = rng; }
  call(): void { this.wait = 0; }
  forget(): void { this.wait = this.mode === 'off' ? Math.min(this.wait, N.first) : N.first; this.mode = 'off'; this.pose.size = 0; for (const p of this.plumes) p.age = 99; }

  update(m: Moment, s: Senses): void {
    const { dt } = m, { hour } = m.light; for (const p of this.plumes) if (p.age < 20) p.age += dt; this.dark(m, s);
    if (this.mode === 'off') { if (!HOURS.some((h) => hour > h[0]! && hour < h[1]!)) return; this.wait -= dt; if (this.wait <= 0 && !this.come(m, s)) this.wait = 1.5; return; }
    if (dt <= 0) return; this.t += dt; const g = this.pose, near = Math.hypot(this.x - s.x, this.z - s.z); this.x += this.vx * dt; this.z += this.vz * dt; this.level = damp(this.level, s.water(this.x, this.z), 1.6, dt);
    if (this.mode === 'between') { g.size = 0; if (near < N.shy) this.left = 0; if (this.t > this.turn) { this.mode = this.left > 0 ? 'breath' : 'dive'; this.t = 0; this.blown = this.slapped = false; } return; }
    const keys = this.mode === 'dive' ? DIVE : BREATH, t = this.t, c = Math.cos(g.yaw), n = Math.sin(g.yaw), under = Math.max(0, -read(keys, t, 2)), big = 1 + N.grow * smooth(70, 230, s.far(this.x, 0, this.z)); g.x = this.x; g.z = this.z; g.y = this.level + read(keys, t, 1) * big; g.pitch = read(keys, t, 2); g.fold = read(keys, t, 3); g.lift = read(keys, t, 4); g.beat += dt * 1.6; g.stroke = 0.12 * (1 - smooth(0.3, 0.9, under)); g.size = big; // a long lens remembers it larger than it was
    if (!this.blown && t > 1.75) { this.blown = true; const p = this.plumes.reduce((a, b) => (b.age > a.age ? b : a)), hx = this.x + c * 4.4 * big, hz = this.z + n * 4.4 * big; p.x = hx; p.z = hz; p.y = this.level + 0.5 * big; p.high = N.blow * big * between(this.rng, 0.9, 1.15); p.age = 0; p.seed = this.rng() * 99; s.say('whale', hx, 1, hz, 1); m.mark(this.x, this.z, 6, 1.6, g.yaw, 0.35, 0.5, 0.3); }
    if (this.mode === 'dive' && !this.slapped && t > 9.8) { this.slapped = true; const tx = this.x - c * 1.2, tz = this.z - n * 1.2; s.splash(tx, this.level, tz, tx, tz, 2.4, 2.2); m.mark(tx, tz, 5, 4, 0, 0.3, 0.8, 0.5); }
    if (t > keys[keys.length - 1]![0]) { g.size = 0; if (this.mode === 'dive') { this.mode = 'off'; this.wait = range(this.rng, N.gap); } else { this.mode = 'between'; this.left--; this.t = 0; this.turn = range(this.rng, N.between); this.vx = lerp(this.vx, this.vx * 0.9, 0.5); } }
  }

  /** A stretch of deep open water that she can see, across her way, and nothing in between. */
  private come(m: Moment, s: Senses): boolean {
    const { rng } = this, l = m.lens, e = l.eye, w = m.world, half = Math.atan(Math.tan((l.fov * Math.PI) / 360) * l.aspect);
    for (let i = 0; i < 5; i++) {
      const a = l.yaw + between(rng, -0.8, 0.8) * half, d = between(rng, N.near, N.far), x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d; let free = true; const way = a + (rng() < 0.5 ? 1 : -1) * between(rng, 1.1, 1.75), vx = Math.cos(way) * N.speed, vz = Math.sin(way) * N.speed;
      for (let k = 1; k <= 12 && free; k++) free = w.land(e.x + ((x - e.x) * k) / 12, e.z + ((z - e.z) * k) / 12) < -1; for (let k = 0; k <= 6 && free; k++) { const px = x + vx * k * 10, pz = z + vz * k * 10; free = w.land(px, pz) < -6 && w.ground.shallow(px, pz) < 0.05; }
      if (!free) continue; this.x = x; this.z = z; this.vx = vx; this.vz = vz; this.pose.yaw = way; this.pose.roll = 0; this.level = s.water(x, z); this.mode = 'breath'; this.t = 0; this.left = Math.round(range(rng, N.breaths)); this.blown = this.slapped = false; return true;
    }
    return false;
  }

  /** At night: a breath somewhere in the dark, and the song from below. */
  private dark(m: Moment, s: Senses): void {
    if (m.light.stars < 0.3 || this.mode !== 'off') return; const { rng } = this; this.night -= m.dt; this.song -= m.dt; if (this.night > 0 && this.song > 0) return;
    const a = m.lens.yaw + Math.PI + between(rng, -1.2, 1.2), d = between(rng, 60, 130), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (this.night <= 0) { this.night = range(rng, N.night); s.say('whale', x, 0, z, 0.7); } else { this.song = range(rng, N.song); s.say('whaleSong', x, -8, z, 0.8, Math.floor(rng() * 4)); }
  }
}
