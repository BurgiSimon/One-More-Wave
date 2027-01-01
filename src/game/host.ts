// The host of the evening: who rides when, where a visit begins, what the menu
// changes in the sea, and when the evening is written down. No page, no picture:
// main.ts gives it hands and a clock. Rules: design/ux/screens-and-words.md
// (table "Screens") and design/gdd/clock-and-light.md, rules 10 and 11.

import { clamp01, lerp, mod } from '../core/math.ts';
import { SIZE } from '../sea/field.ts';
import ride from '../../data/ride.json' with { type: 'json' };
import { hands, type Hands } from '../ride/board.ts';
import type { RideLine } from '../print/print.ts';
import type { Game } from './game.ts';
import { Keeper, type Evening } from './keep.ts';

/** The day's rides, as far as the host cares: the beach keeps them. */
export interface Diary { /** False while the way back to sea steers itself. */ readonly steering: boolean; /** Rides so far. */ readonly rides: number; /** The rides of this day, to be kept. */ keep(): readonly RideLine[]; restore(rides: readonly RideLine[]): void }
/** The first evening: gold, the sun on the way she rides. */
export const GOLD = 17.15;
/** Seconds in which the player's hands take over from the ghost's. */ const TAKE = 0.6;
/** Seconds after which the first title begins its ride again, about 4 s before that wave ends: a press always finds her on a standing face. */ const AGAIN = 25.5;

export class Host {
  readonly game: Game; readonly keeper: Keeper; private readonly diary: Diary; private take = 1; private rides = 0; private readonly mine: Hands = hands();
  /** Where the first title began, and how long ago; none on later visits. */ private first: { x: number; z: number; t: number; side: number; ago: number; mood: number } | null = null;
  /** The picture is about to jump back to the start of the ride: time to keep the old one and let it dissolve. */ onAgain: () => void = () => {};
  constructor(game: Game, diary: Diary) {
    this.game = game; this.diary = diary; this.keeper = new Keeper(() => this.now()); const { flow, lens, clock } = game; game.ghostly = !flow.playing;
    game.settings.on((s) => { clock.hold = s.hold; clock.calm = lens.calm = s.lens === 'calm'; game.board.quick = ride.lean[s.lean]; game.board.kind = s.board; });
    flow.on((e) => {
      if (e.e === 'over') { if (e.to !== 'none') this.keeper.now(); return; } lens.mode = e.to === 'title' ? 'title' : 'play';
      if (e.to === 'watch' || e.to === 'title') game.ghostly = true; else { this.take = game.ghostly ? 0 : 1; game.ghostly = false; } this.keeper.now();
    });
  }
  /** Begins a visit: the evening of the last one, or gold at `first`. The ghost is already riding when the picture comes. */
  begin(last: Evening | null, first: { x: number; z: number }): void {
    const { clock, lens, flow, world } = this.game; if (last) { clock.hour = last.hour; clock.bearing = last.bearing; this.diary.restore(last.rides); this.rides = this.diary.rides; } const p = last ? { x: mod(last.x, SIZE), z: mod(last.z, SIZE) } : first, /* the sea repeats: nobody drifts away from it over many visits */ side = clock.bearing < 0 ? -1 : 1; lens.mode = flow.stage === 'title' ? 'title' : 'play';
    // the nearest wave that runs toward the light and has just begun: look a little ahead when none stands right now. Never a giant: nobody is put on one
    let best = { t: 0, cost: Infinity }; for (let t = 300; t < 360; t += 2) { const f = this.game.waveNear(p.x, p.z, t, side, false); if (f && f.cost < best.cost) best = { t, cost: f.cost }; }
    const rides = best.cost < Infinity && this.game.startOnWave(p.x, p.z, best.t, side, false); if (!rides) { world.settle(p.x, p.z); this.game.start(p.x, p.z); } this.first = last || !rides ? null : { ...p, t: best.t, side, ago: 0, mood: this.game.ghost.mood }; if (this.first) this.game.ghost.mood = 0; // no tricks before the first press: with some she falls now and then
  }
  /** Before every step of the game: the player's hands, or what they fade in from. */
  drive(dt: number, give: (to: Hands) => void): void {
    const { game, mine } = this, h = game.hands; if (!game.flow.playing || !this.diary.steering) { if (game.flow.playing || game.flow.stage === 'print') { h.lean = 0; h.low = false; } return; }
    give(mine); this.take = clamp01(this.take + dt / TAKE); h.lean = this.take < 1 ? lerp(h.lean, mine.lean, this.take) : mine.lean; h.low = mine.low; h.follow = mine.follow; if (mine.flip) { h.flip = mine.flip; mine.flip = 0; } if (mine.press) { h.press = true; mine.press = false; }
  }
  /** After every step: writes the evening down when it is time. */
  after(dt: number): void {
    const f = this.first; if (f && this.game.flow.stage !== 'title') { this.first = null; this.game.ghost.mood = f.mood; } else if (f && !this.game.flow.still && (f.ago += dt) >= AGAIN) { this.onAgain(); f.ago = 0; this.game.startOnWave(f.x, f.z, f.t, f.side, false); }
    const { rides } = this.diary; if (rides !== this.rides) { this.rides = rides; if (this.game.flow.playing) this.keeper.now(); } // also when the light is held
    if (!this.game.flow.still && this.game.flow.stage !== 'title') this.keeper.step(dt, this.game.clock.pull);
  }
  /** The evening as it is now. */
  now(): Evening { const { clock, board } = this.game, rides = this.diary.keep(); return { hour: clock.hour, bearing: clock.bearing, x: board.p.x, z: board.p.z, rides }; }
}
