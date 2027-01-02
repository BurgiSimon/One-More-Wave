// The mouth of the tube, as an eye inside sees it. The sea lets the lip come down beside that eye or behind it, outside the picture, and the ring round
// the light stays open. So for an eye in the tube the thrown sheet is drawn as it stands some metres further back along the wave: it comes down before the
// eye, on the side of the beach, into white water, and what is left is an almond of sky with the sun in it. Drawn only: the wall she rides, the lip that
// can hit her and all her points are the sea's own. Look: design/art/art-bible.md, section 5. Numbers: data/lens.json, mouth.
import { Vector4 } from 'three';
import { clamp, damp, smooth, type Vec3 } from '../core/math.ts';
import { LIP } from '../sea/profile.ts';
import { lineShape, lineState, type Sea, type Spot } from '../sea/sea.ts';
import LENS from '../../data/lens.json' with { type: 'json' };

const M = LENS.mouth, RAD = Math.PI / 180;
/** The moment of breaking up to which the lip is drawn further on: there the tube stands, and the sheet is down. */
export const DOWN = 3.94;
/** From here on the sheet is drawn as the sea has it: between DOWN and this moment the one runs softly into the other. */
export const DONE = DOWN + 0.8;
/** The smaller of two numbers, rounded off where they meet, `k` wide: a hard meeting is a crease in the roof, and the light makes a jagged line of it. */
const lesser = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
/** The moment of breaking in which the thrown sheet is drawn, `more` moments further on than the sea has it. The same sums as FURTHER in water.ts; a test holds them together. */
export const further = (phase: number, hollow: number, more: number): number => { const m = more * smooth(0.35, 0.6, hollow); if (!(m > 1e-4) || phase <= 1 || phase >= DONE) return phase; const k = Math.min(0.8, m); return lesser(phase + m * smooth(1, 2.1, phase), -lesser(-DOWN, -phase, k), k); };

/** 0..1: how far down on the water the thrown sheet is drawn for that eye: slowly at first and then faster, as what is thrown falls. The same sums as BOWED in water.ts; a test holds them together. */
export const bowed = (phase: number, hollow: number): number => clamp((phase - 2.05) / 1.57, 0, 1) ** 2 * smooth(4.68, 4.46, phase) * smooth(0.35, 0.6, hollow);

/** Where the sheet begins to be drawn further on, in metres of rest behind the crest for a wave of size 1, while she rides `rest` metres behind it on one `amp` times as big: at the top of the wall, and always past the end of her board. Where she climbs to the lip it goes up before her, and the roof with it: what bears her is the sea's own, or she sinks into what is drawn. */
export const begins = (rest: number, amp: number): number => clamp(rest + 0.3 + M.room / Math.max(amp, 0.5), -1, 12);
/** 0..1: how much of it the water `r` metres of rest behind the crest gets, where the sheet begins at `from`. The same sums as SHARE in water.ts; a test holds them together. */
export const share = (r: number, from: number): number => smooth(from, from + 4, r);
/** How much further on the edge of the lip is drawn: `now` as in Mouth. */
export const atEdge = (now: Vec3): number => now.x * share(LIP, now.z);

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
  /** x: how much further on the lip is drawn, in moments of breaking; y: 0..1, the eye is in the tube; z: where the sheet begins, see begins(); w: 0..1, the tube comes to its end: the wave round the eye is less hollow from moment to moment. */ readonly now: Vector4;
  private readonly st = lineState(); private readonly sh = lineShape(); private x = NaN; private z = NaN; private hollow = 0;
  constructor(now = new Vector4(0, 0, -1, 0)) { this.now = now; }
  /** How many metres, for a wave of size 1, the sheet has to be drawn further on, so that an eye at (ex, ez) sees it come down at the angle `open` beside the way along the wave: on line `k`, toward `side`. */
  wants(sea: Sea, k: number, side: number, ex: number, ez: number, open: number): number {
    const { st, sh } = this, t = Math.tan(open); let far = 6, near = 9;
    for (let i = 0; i < 3; i++) { const x = ex + side * far; sea.shape(x, k, sh); sea.state(x, k, sh.c, st); const g = Math.max(1, st.amp); near = st.near; far = clamp((ez - sh.c + M.edge * g) / t, 2 * g, 14 * g); }
    return clamp(near + M.down, 0, M.most);
  }
  /** `dt` seconds later; `open`: see opening(); `tube`: 0..1, the lens looks as in a tube. How far on the lip is drawn hangs on where the eye stands in the wave, and never on the clock: from a little before the curl to a good way behind it the sheet comes over, and it leaves the same way, with the water. By the clock it dropped like a lid the moment she was covered. */
  step(sea: Sea, k: number, side: number, ex: number, ez: number, open: number, tube: number, dt: number): void {
    const { now, st, sh } = this; sea.shape(ex, k, sh); sea.state(ex, k, sh.c, st); const r = (sh.c - ez) / Math.max(1, st.amp), { near } = st, inside = tube * smooth(M.before[1]!, M.before[0]!, r) * smooth(M.behind[0]!, M.behind[1]!, r) * smooth(0.35, 0.6, st.hollow) * (st.amp > 0.3 ? 1 : 0), leap = !(Math.hypot(ex - this.x, ez - this.z) < M.leap * dt + 0.5), go = (from: number, to: number): number => (leap ? to : damp(from, to, M.calm, dt)); this.x = ex; this.z = ez; if (leap) now.w = 0; else if (dt > 0) now.w = damp(now.w, inside > 0 ? smooth(-0.03, -0.15, (st.hollow - this.hollow) / dt) : 0, 12, dt); this.hollow = st.hollow;
    now.x = go(now.x, inside > 0 ? inside * smooth(M.over[0]!, M.over[1]!, near) * M.each * this.wants(sea, k, side, ex, ez, open) : 0); now.y = go(now.y, inside * smooth(M.look[0]!, M.look[1]!, near)); if (inside === 0 && now.x < 1e-3) now.x = 0; if (inside === 0 && now.y < 1e-3) now.y = 0;
  }
}
