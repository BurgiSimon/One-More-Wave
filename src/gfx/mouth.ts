// The mouth of the tube, as an eye inside sees it. The sea lets the lip come down beside that eye or behind it, outside the picture, and the ring round
// the light stays open. So for an eye in the tube the thrown sheet is drawn as it stands some metres further back along the wave: it comes down before the
// eye, on the side of the beach, into white water, and what is left is an almond of sky with the sun in it. Drawn only: the wall she rides, the lip that
// can hit her and all her points are the sea's own. Look: design/art/art-bible.md, section 5. Numbers: data/lens.json, mouth.
import { Vector2 } from 'three';
import { clamp, damp, smooth, type Vec3 } from '../core/math.ts';
import { LIP } from '../sea/profile.ts';
import { lineShape, lineState, type Sea, type Spot } from '../sea/sea.ts';
import LENS from '../../data/lens.json' with { type: 'json' };

const M = LENS.mouth, RAD = Math.PI / 180;
/** The moment of breaking up to which the lip is drawn further on: there the tube stands, and the sheet is down. */
export const DOWN = 3.94;
/** The moment of breaking in which the thrown sheet is drawn, `more` moments further on than the sea has it. The same sums as `shut` in water.ts, for its edge. */
export const further = (phase: number, hollow: number, more: number): number => (phase > 1 && phase < DOWN ? Math.min(DOWN, phase + more * smooth(1, 2.1, phase) * smooth(0.35, 0.6, hollow)) : phase);

/** 0..1: how far down on the water the thrown sheet is drawn for that eye: slowly at first and then faster, as what is thrown falls. The same sums as BOWED in water.ts; a test holds them together. */
export const bowed = (phase: number, hollow: number): number => clamp((phase - 2.05) / 1.57, 0, 1) ** 2 * smooth(4.68, 4.46, phase) * smooth(0.35, 0.6, hollow);

/** Metres, for a wave of size 1, by which the place where the sheet comes down is drawn further along the wave, when it is drawn `more` moments further on. */
export const metresOf = (more: number): number => more / M.each;

/** Brings a spot on the edge of the lip, as the sea has it, to where it is drawn with the lip `more` moments further on. */
export function toDrawn(sea: Sea, x: number, o: Spot, more: number): Spot { if (more > 0) { const { st, sh } = o; st.phase = further(st.phase, st.hollow, more); sea.lift(x, sea.sOf(LIP, st, sh), st, sh, o.p); } return o; }

/** How far the mouth stands open, radians beside the way along the wave, at the height of the eye: as the picture wants it (`wide`: half its width one metre away), and wider where a low sun or moon stands further to the side, or the lip would hide it. `light`: where that stands; `side`: which way the wave breaks. */
export function opening(wide: number, light: Vec3, side: number): number {
  const up = Math.asin(clamp(light.y, -1, 1)) / RAD, aside = Math.atan2(-light.z, light.x * side) / RAD, low = smooth(M.high[1]!, M.high[0]!, up) * smooth(M.aside[1]!, M.aside[0]!, aside);
  return Math.min(Math.max(M.open, low * (aside + M.lean * up + M.free)) * RAD, Math.atan(wide) * M.share);
}

export class Mouth {
  /** x: how much further on the lip is drawn, in moments of breaking; y: 0..1, the eye is in the tube. */ readonly now: Vector2;
  private readonly st = lineState(); private readonly sh = lineShape();
  constructor(now = new Vector2()) { this.now = now; }
  /** How many metres, for a wave of size 1, the sheet has to be drawn further on, so that an eye at (ex, ez) sees it come down at the angle `open` beside the way along the wave: on line `k`, toward `side`. */
  wants(sea: Sea, k: number, side: number, ex: number, ez: number, open: number): number {
    const { st, sh } = this, t = Math.tan(open); let far = 6, near = 9;
    for (let i = 0; i < 3; i++) { const x = ex + side * far; sea.shape(x, k, sh); sea.state(x, k, sh.c, st); const g = Math.max(1, st.amp); near = st.near; far = clamp((ez - sh.c + M.edge * g) / t, 2 * g, 14 * g); }
    return clamp(near + M.down, 0, M.most);
  }
  /** `dt` seconds later; `open`: see opening(); `cover`: how deep she is in a tube. */
  step(sea: Sea, k: number, side: number, ex: number, ez: number, open: number, cover: number, dt: number): void {
    const { now } = this, inside = smooth(0.2, 0.8, cover), to = inside > 0 ? inside * M.each * this.wants(sea, k, side, ex, ez, open) : 0;
    now.x = damp(now.x, to, inside > 0.5 || to > now.x ? M.in : M.out, dt); /* quick while she is in there: the edge stays at its place in the picture when she falls back; slow as she comes out */ now.y = damp(now.y, inside, inside > now.y ? 2 * M.in : M.out, dt); if (inside === 0 && now.x < 1e-3) now.x = 0; if (inside === 0 && now.y < 1e-3) now.y = 0;
  }
}
