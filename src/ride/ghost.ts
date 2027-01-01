// Hands that ride by themselves: behind the title, for "Just watch", and to test
// every place in the sea. Relaxed on purpose: it trims, turns, takes the tube
// when there is one, and swims on to the next wave.

import { clamp, wrapAngle } from '../core/math.ts';
import type { Reef } from '../sea/reef.ts';
import type { World } from '../world/world.ts';
import type { Board, Hands } from './board.ts';

type Plan = 'trim' | 'down' | 'bottom' | 'up' | 'cut' | 'back' | 'tube' | 'go';
/** Seconds the ghost would wait longer for a wave that still has a long way to run. */ const LONG = 20;

/** How many reefs it keeps away from. */ const MANY = 12; /** Ground higher than this is land to it, metres: a little under the water. */ const SHOAL = -1;
export class Ghost {
  plan: Plan = 'go'; /** 0 only trims, 1 turns all the time. */ mood = 0.6; private left = 0; private look = 0; private goal: { x: number; z: number } | null = null; private turns = 0; private air = 0; /** Which way it turns from the land ahead, 0 from none. */ private aside = 0; /** The reefs of the last rides, the newest last. */ private readonly seen: Reef[] = [];
  private readonly rnd: () => number; constructor(rnd: () => number) { this.rnd = rnd; }
  think(b: Board, w: World, h: Hands, dt: number): void {
    h.follow = 7; this.left -= dt; const st = b.o.st, face = b.mode === 'ride' && st.amp > 0.35 && b.r > -17 && b.r < 5 && b.foam < 0.5 && st.near < 60, way = Math.cos(Math.atan2(b.nose.z, b.nose.x)) >= 0 ? 1 : -1, to = b.side; // leaning `to` turns toward the wave while she rides with it
    if (b.mode === 'air') { h.low = b.airLeft < 0.45 && b.airTime > 0.3; if (this.air === 0) this.air = this.rnd() < 0.35 ? (this.rnd() < 0.5 ? 1 : -1) : 0.001; h.lean = Math.abs(this.air) > 0.5 && b.airLeft > 0.25 ? this.air : 0; this.plan = 'trim'; this.left = 0.8; return; } this.air = 0;
    if (b.mode === 'under') { h.lean = 0; h.low = false; this.plan = 'go'; return; }
    if (b.mode === 'ride' && st.amp > 0.35 && st.near > -3 && st.near < 45 && b.r >= 2 && b.r < 13 && this.plan !== 'go') { h.low = false; h.lean = b.dive < 1.15 ? -to : 0; return; } // over the crest: turn back down the face
    if (b.mode === 'ride' && st.amp > 0.35 && st.near < 1.5 && st.near > -13 && b.r > -15 && b.r < 5 && st.hollow < 0.5) { // the curl is at her heels: no turns, run for the shoulder
      this.plan = 'trim'; this.left = 1.2; h.low = false; h.lean = way !== to ? to : clamp((b.dive - 0.3 - 0.16 * clamp(b.r + 4.5, 0, 6)) * 1.6, -0.8, 0.8) * to; return; // the higher, the more nose down: the water climbs fast here
    }
    if (!face) { this.travel(b, w, h, dt); return; }
    if (this.plan === 'go') { this.plan = 'trim'; this.left = 1.5; this.remember(st.brk?.reef); }
    const hollow = st.hollow > 0.6 && st.phase > 0.4 && st.near < 13 && st.near > -13; // a tube is coming: be low and still
    if (hollow && this.plan !== 'tube' && this.plan !== 'cut' && this.plan !== 'back') { this.plan = 'tube'; this.left = 9 + this.rnd() * 4; } if (this.plan === 'tube') { const wrong = way !== to || b.dive > 0.95; h.lean = wrong ? to : 0; h.low = !wrong && this.left > 0 && st.hollow > 0.5; if (st.hollow < 0.45 || this.left < -2.5) { this.plan = 'trim'; this.left = 1; } return; }
    if (this.plan === 'trim') { h.lean = 0; h.low = false; if (way !== to) h.lean = to; if (this.left < 0) { if (st.near < 4.5) this.left = 0.3; /* first some room, then a turn */ else if (st.near > 19 && b.r > -6) { this.plan = 'cut'; this.left = 1.7; } else if (this.rnd() < this.mood || this.turns < 1) { this.plan = 'down'; this.left = 1.6; } else this.left = 1.5 + this.rnd() * 2; } return; }
    if (this.plan === 'down') { h.lean = to * (b.dive < 1 ? -0.7 : 0); h.low = b.r < -4; if (b.r < -6.2 || this.left < 0) { this.plan = 'bottom'; this.left = 1.8; } return; }
    if (this.plan === 'bottom') { h.lean = to * 0.95; h.low = true; if (b.dive < 0.1 + 0.5 * clamp((0.95 - st.amp) / 0.2, 0, 1) || this.left < 0) { this.plan = 'up'; /* a small wave is climbed before a full turn is done: she would shoot out over its back */ this.left = 1.1; } return; }
    if (this.plan === 'up') { h.low = false; const high = this.turns % 3 === 2 && st.near > 6; const over = b.r + b.climbing * (0.34 + 0.12 * clamp(-b.dive * 2, 0, 1)); h.lean = high ? to * 0.3 : over > -2 ? -to : to * (b.dive > -0.45 ? 0.35 : 0); if (this.left < 0 || (b.r > -1.5 && b.dive > 0.35)) { this.plan = 'trim'; this.turns++; this.left = 0.5 + this.rnd() * 2.2; } return; }
    if (this.plan === 'cut') { h.low = true; h.lean = -to; if ((way !== to && b.dive < 0.5) || this.left < 0) { this.plan = 'back'; this.left = 2; } return; }
    if (this.plan === 'back') { h.low = this.left > 1.2; h.lean = to; if ((way === to && b.dive < 0.4) || this.left < 0) { this.plan = 'trim'; this.left = 1.4; } }
  }
  /** Whoever only watches sees the sea: not back to one of the last reefs, or to the one that is longest ago where no other is near. */
  private remember(reef: Reef | undefined): void { if (!reef) return; const { seen } = this, i = seen.indexOf(reef); if (i >= 0) seen.splice(i, 1); seen.push(reef); if (seen.length > MANY) seen.shift(); }
  private travel(b: Board, w: World, h: Hands, dt: number): void {
    this.plan = 'go'; this.look -= dt; if (this.look < 0) { this.look = 0.5; const { x, z } = b.p; const pace = clamp(b.speed, 6, 8.5); let n = this.seen.length; do this.goal = w.meet(x, z, pace, 45, this.seen.slice(-n), LONG); while (!this.goal && (n >>= 1) > 0); this.goal ??= w.meet(x, z, pace, 45, null, LONG); }
    h.low = false; if (!this.goal) { h.lean = 0; this.shun(b, w, h); return; } const want = Math.atan2(this.goal.z - b.p.z, this.goal.x - b.p.x), e = wrapAngle(want - Math.atan2(b.nose.z, b.nose.x)); h.lean = Math.abs(e) < 0.08 ? 0 : clamp(e * 1.4, -0.8, 0.8); this.shun(b, w, h);
  }
  /** Land ahead turns it away 30 m before, to the side where there is less of it, and that side until the way is free. */
  private shun(b: Board, w: World, h: Hands): void { if (this.high(b, w, 0) < SHOAL) this.aside = 0; else h.lean = this.aside ||= this.high(b, w, 0.9) <= this.high(b, w, -0.9) ? 1 : -1; }
  /** How high the ground is 15 and 30 m ahead, `off` radians to the right of her nose, metres over the water. */
  private high(b: Board, w: World, off: number): number { const a = Math.atan2(b.nose.z, b.nose.x) + off, c = Math.cos(a), s = Math.sin(a), { x, z } = b.p; return Math.max(w.land(x + 15 * c, z + 15 * s), w.land(x + 30 * c, z + 30 * s)); }
}
