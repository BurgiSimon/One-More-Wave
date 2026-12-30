// Company at sea, as a part of the picture: tells the moment to everyone who
// lives here, and draws them where they are. Six draw calls at the very most;
// who is not there costs none.

import { Group } from 'three';
import type { Shared } from '../gfx/shared.ts';
import type { Moment, Part } from '../game/moment.ts';
import { Breath } from './breath.ts';
import { Company } from './company.ts';
import { dolphin, DOLPHIN, FLYER, flyingFish, pelican, PELICAN, tern, TERN, whale, WHALE } from './shapes.ts';
import { flock, pod, type Beat, type Herd } from './skin.ts';

/** How each kind holds and beats its wings. */
export const BEATS: Record<'pelican' | 'tern' | 'flyer', Beat> = { pelican: { arm: 0.16, hand: -0.24, beatArm: 0.55, beatHand: 0.55, bob: 0.07 }, tern: { arm: 0.3, hand: -0.42, beatArm: 0.75, beatHand: 0.7, bob: 0.03 }, flyer: { arm: 0.12, hand: 0, beatArm: 0.08, beatHand: 0, bob: 0 } };

export class Life implements Part {
  /** Goes into `picture.world`. */ readonly group = new Group(); readonly company: Company;
  private readonly pelicans: Herd; private readonly terns: Herd; private readonly flyers: Herd; private readonly dolphins: Herd; private readonly whales: Herd; private readonly breath: Breath;
  constructor(shared: Shared, seed = 7) {
    const c = (this.company = new Company(seed));
    this.pelicans = flock(shared, pelican(), c.pelicans.birds.length, 'pelican', PELICAN, BEATS.pelican); this.terns = flock(shared, tern(), c.terns.colonies.reduce((n, k) => n + k.birds.length, 0), 'tern', TERN, BEATS.tern); this.flyers = flock(shared, flyingFish(), c.flyers.fish.length, 'flyer', FLYER, BEATS.flyer);
    this.dolphins = pod(shared, dolphin(), c.dolphins.pod.length, 'dolphin', DOLPHIN, true); this.whales = pod(shared, whale(), 1, 'whale', WHALE, false); this.breath = new Breath(shared);
    this.group.add(this.pelicans.mesh, this.terns.mesh, this.flyers.mesh, this.whales.mesh, this.dolphins.mesh, this.breath.mesh);
  }
  update(m: Moment): void {
    const c = this.company, { ox, oz } = m; c.update(m); for (const h of [this.pelicans, this.terns, this.flyers, this.dolphins, this.whales]) h.clear();
    for (const b of c.pelicans.birds) this.pelicans.add(b.pose, ox, oz); for (const k of c.terns.colonies) if (k.reef) for (const b of k.birds) this.terns.add(b.pose, ox, oz); for (const f of c.flyers.fish) this.flyers.add(f.pose, ox, oz); for (const d of c.dolphins.pod) this.dolphins.add(d.pose, ox, oz); this.whales.add(c.whale.pose, ox, oz);
    for (const h of [this.pelicans, this.terns, this.flyers, this.dolphins, this.whales]) h.send(); this.breath.update(c.whale.plumes, ox, oz);
  }
}
