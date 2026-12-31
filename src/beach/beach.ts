// The evening: sand ends the day, a fire burns, the print comes, and one press
// leads back to sea. When things happen is in ashore.ts, where they stand in
// spot.ts; here they are shown. Design: design/gdd/beach-and-print.md.

import { Group } from 'three';
import { clamp01, smooth } from '../core/math.ts';
import type { Game } from '../game/game.ts';
import type { Moment, Part } from '../game/moment.ts';
import type { Shared } from '../gfx/shared.ts';
import type { RideLine } from '../print/print.ts';
import { Ashore } from './ashore.ts';
import { Fire } from './fire.ts';
import { Growth } from './growth.ts';
import { sinceCrest } from '../sea/runup.ts';
import { Sand } from './sand.ts';
import { lensFor, type Pose, type Spot } from './spot.ts';

export class Beach implements Part {
  readonly group = new Group(); private readonly ashore: Ashore; private readonly fire: Fire; private readonly sand: Sand; private readonly growth: Growth; private ready: Spot | null = null; private readonly eye: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 40 };
  constructor(shared: Shared, game: Game, small = false) {
    this.ashore = new Ashore(game); this.sand = new Sand(shared, small); this.fire = new Fire(shared, this.sand.u); this.growth = new Growth(shared, this.sand.u, game.world); this.group.add(this.sand.mesh, this.growth.group, this.fire.group); this.group.visible = false;
  }
  /** A press on the beach: the print now, or as soon as she sits. */
  hurry(): void { this.ashore.hurry(); }
  /** How dark the picture is, 0..1: the calm lens dissolves instead of looking into the sky. */
  get fade(): number { return this.ashore.fade; }
  /** Steering belongs to the player. */
  get steering(): boolean { return this.ashore.steering; }

  /** How many rides this day has so far. */
  get rides(): number { return this.ashore.recorder.rides; }
  /** The rides of this day, for the next visit. */
  keep(): readonly RideLine[] { return this.ashore.recorder.keep(); }
  restore(rides: readonly RideLine[]): void { this.ashore.recorder.restore(rides); }

  update(m: Moment): void {
    this.ashore.update(m); const { spot, set } = this.ashore; if (spot !== this.ready && spot) { const e = lensFor(m.world, spot, m.lens.aspect, this.eye); this.sand.set(m.world, spot, e, this.ashore.groove); this.growth.set(m.world, spot, e, Math.atan(Math.tan((e.fov * Math.PI) / 360) * m.lens.aspect)); this.ready = spot; } if (spot) this.sand.work(set ? Infinity : 3); if (this.group.visible && !set) this.fire.out(); this.group.visible = set; if (!set || !spot) return;
    const { seat, fire } = spot, l = m.light, day = clamp01(smooth(-6, 14, l.sunUp)); this.sand.update(seat.x - m.ox, seat.z - m.oz, sinceCrest(m.sea, seat.x, seat.z), l.sunUp); this.growth.update(m.ox, m.oz); this.fire.update(m.dt, fire.x - m.ox, fire.y, fire.z - m.oz, day, 0.35);
  }
}
