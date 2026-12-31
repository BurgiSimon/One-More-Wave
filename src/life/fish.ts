// Fish. By day and at dusk flying fish burst out of the water before the board
// and sail away over the swell. When the water glows, small fish flee from her
// and one sees nothing but their ways: short bright strokes under the surface.

import { clamp, damp, lerp, smooth, wrapAngle } from '../core/math.ts';
import { between, type Rng } from '../core/rng.ts';
import type { Moment } from '../game/moment.ts';
import { pose, type Pose } from './pose.ts';
import { bank, G, LIFE, range, type Kind, type Senses } from './senses.ts';

const N = LIFE.flyers, S = LIFE.sparks, DEEP = 0.38; // metres under the surface where nothing of a fish is left to see
interface Flyer { readonly pose: Pose; on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; way: number; pace: number; /** Seconds until it leaves the water; then seconds in the air; how long it sails. */ wait: number; age: number; long: number; bend: number; /** It has dipped in: gone with the next picture. */ under: boolean }

export class Flyers implements Kind {
  readonly fish: Flyer[] = Array.from({ length: N.fish[1]! }, () => ({ pose: pose(), on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, way: 0, pace: 0, wait: 0, age: 0, long: 0, bend: 0, under: false })); private wait = N.first; private readonly rng: Rng;
  constructor(rng: Rng) { this.rng = rng; }
  call(): void { this.wait = 0; }
  forget(): void { for (const f of this.fish) { f.on = false; f.pose.size = 0; } this.wait = Math.min(this.wait, N.first); }
  update(m: Moment, s: Senses): void {
    const { dt } = m; let any = false; for (const f of this.fish) if (f.on) { any = true; this.sail(m, s, f); } if (any) return;
    if (s.gliding > 2) this.wait -= dt * (m.settings.now.lens === 'calm' ? 0.6 : 1); if (this.wait > 0 || s.gliding <= 2 || m.board.mode !== 'ride') return; const { rng } = this, c = Math.cos(s.way), n = Math.sin(s.way), ahead = range(rng, N.ahead), side = rng() < 0.5 ? 1 : -1, aside = side * range(rng, N.aside);
    if (m.world.land(s.x + c * 70, s.z + n * 70) > -3 || s.foam(s.x + c * ahead - n * aside, s.z + n * ahead + c * aside) > 0.1) { this.wait = 4; return; } this.wait = range(rng, N.gap); const count = Math.round(range(rng, N.fish)), fan = side * between(rng, 0.12, 0.4); // they flee ahead and to one side
    for (let i = 0; i < count; i++) { const f = this.fish[i]!, a = ahead + between(rng, -3, 4), b = aside + between(rng, -1.8, 1.8); f.on = true; f.under = false; f.x = s.x + c * a - n * b; f.z = s.z + n * a + c * b; f.way = s.way + fan + between(rng, -0.2, 0.2); f.pace = range(rng, N.speed) + Math.max(0, s.speed - 9) * 0.5; f.wait = 0.02 + i * between(rng, 0.03, 0.14); f.age = 0; f.long = range(rng, N.glide); f.bend = between(rng, -0.16, 0.16); f.pose.size = 0; }
  }
  private sail(m: Moment, s: Senses, f: Flyer): void {
    const { dt } = m, g = f.pose; if (f.wait > 0) { f.wait -= dt; f.x += s.vx * dt * 0.4; f.z += s.vz * dt * 0.4; if (f.wait <= 0) { const y = s.water(f.x, f.z); f.y = y - DEEP; f.vx = Math.cos(f.way) * f.pace; f.vz = Math.sin(f.way) * f.pace; f.vy = 3.6; g.x = f.x; g.y = f.y; g.z = f.z; g.yaw = f.way; g.pitch = 0.4; g.roll = 0; g.size = N.size; s.splash(f.x, y, f.z, f.x, f.z, 0.22, 1.7, f.vx * 0.3, f.vz * 0.3); } return; }
    f.age += dt; f.way += f.bend * dt; const drag = Math.exp(-0.14 * dt), low = s.water(f.x, f.z), sailing = f.age < f.long; f.vx = Math.cos(f.way) * f.pace; f.vz = Math.sin(f.way) * f.pace; f.pace *= drag;
    f.vy += (sailing ? clamp((low + N.over - f.y) * 7 - f.vy * 3.2, -5, 9) : -G * 0.55) * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (sailing && f.age > 0.25) f.y = Math.max(f.y, low + 0.12);
    g.x = f.x; g.y = f.y; g.z = f.z; g.yaw = wrapAngle(f.way); g.pitch = damp(g.pitch, Math.atan2(f.vy, f.pace) + 0.1, 8, dt); g.roll = damp(g.roll, bank(f.pace, f.bend * 1.6, 0.5), 4, dt); g.beat += dt * 95; g.stroke = lerp(1, 0.25, smooth(0, 0.6, f.age)); g.fold = damp(g.fold, sailing && f.age > 0.05 ? 0 : 1, 14, dt); g.lift = 0; g.size = N.size * (1 + smooth(20, 70, s.far(f.x, f.y, f.z)));
    if (f.under) { f.on = false; g.size = 0; } else if (f.age > 0.3 && f.y < low - DEEP) { f.under = true; s.splash(f.x, low, f.z, f.x, f.z, 0.25, 1.5, f.vx * 0.2, f.vz * 0.2); if (s.far(f.x, low, f.z) < 40) s.say('splash', f.x, low, f.z, 0.15); }
  }
}

/** Fish that are only light: strokes of glow in the water. Nothing is drawn, the water itself remembers. */
export class Sparks implements Kind {
  private readonly fish = Array.from({ length: 10 }, () => ({ left: 0, x: 0, z: 0, way: 0, bend: 0, pace: 0, run: 0 })); private wait = 1; private readonly rng: Rng;
  constructor(rng: Rng) { this.rng = rng; }
  call(): void { this.wait = 0; }
  forget(): void { for (const f of this.fish) f.left = 0; }
  update(m: Moment, s: Senses): void {
    const { rng } = this, { dt } = m, glow = m.light.glow; for (const f of this.fish) if (f.left > 0) { f.left -= dt; f.way += f.bend * dt; const d = f.pace * dt; f.x += Math.cos(f.way) * d; f.z += Math.sin(f.way) * d; f.run += d; f.pace *= Math.exp(-0.8 * dt); if (f.run > 0.25) { m.mark(f.x, f.z, f.run * 3, 0.3, f.way, 0, 0, 0.25 * S.glow * glow * smooth(0, 0.3, f.left)); f.run = 0; } /* each mark lies over its neighbours: side by side they are beads */ }
    if (glow < 0.25 || m.board.mode === 'air' || m.seat || s.speed < 4) return; this.wait -= dt; if (this.wait > 0) return; this.wait = range(rng, S.gap); const swarm = rng() < 0.22 ? 5 : 1 + Math.floor(rng() * 2), c = Math.cos(s.way), n = Math.sin(s.way), a = range(rng, S.ahead), side = rng() < 0.5 ? 1 : -1, b = range(rng, S.aside), way = side * between(rng, 0.35, 1.1), bend = between(rng, -0.2, 0.2); let k = 0;
    // a swarm turns as one: staggered, each in its own lane; from one spot into all directions they would draw an arrow
    for (const f of this.fish) if (k < swarm && f.left <= 0) { const lane = (k - (swarm - 1) / 2) * S.lane + between(rng, -0.12, 0.12), back = (k % 2 ? 0.8 : -0.8) + between(rng, -0.8, 0.8), q = Math.cos(way), r = Math.sin(way), a1 = a + q * back - r * lane, b1 = side * (b + (swarm > 2 ? S.lane : 0)) + r * back + q * lane; k++; f.x = s.x + c * a1 - n * b1; f.z = s.z + n * a1 + c * b1; f.way = s.way + way; f.bend = bend; f.pace = range(rng, S.speed) + s.speed * 0.5; f.left = range(rng, S.last); f.run = 0; }
  }
}
