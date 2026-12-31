// Kinds of hands that ride a wave, for tests and probes that need her in every corner of it. Leaning toward `side` turns her up the wall.
import { clamp } from '../../src/core/math.ts';
import { makeRng } from '../../src/core/rng.ts';
import type { Board, Hands } from '../../src/ride/board.ts';

export type Rider = (b: Board, h: Hands, t: number) => void;
/** Low until the lip has covered her for a second, then `out`, and after `sec` seconds hands off; again and again. */
const fromTheTube = (sec: number, out: (b: Board, h: Hands) => void): (() => Rider) => () => { let since = 0, was = 0; return (b, h, t) => { const dt = t - was; was = t; if (since < 1) { h.lean = 0; h.low = true; since += b.cover > 0.5 ? dt : 0; } else { since += dt; if (since < 1 + sec) out(b, h); else { h.lean = 0; h.low = false; if (since > 3 + sec) since = 0; } } }; };
export const RIDERS: Record<string, (seed: number) => Rider> = {
  off: () => (_b, h) => { h.lean = 0; h.low = false; },
  /** A high line, close under the crest. */
  high: () => (b, h) => { h.low = false; h.lean = b.mode === 'ride' ? b.side * clamp(0.4 * (-0.8 - b.r) - 0.2 * b.climbing, -0.7, 0.7) : 0; },
  /** Down to the foot, low through the turn, and up to the lip. */
  updown: () => { let way = 'down'; return (b, h) => { if (b.mode === 'air') { h.lean = 0; h.low = false; way = 'down'; return; } if (way === 'down') { h.lean = b.side * (b.dive < 1.1 ? -0.8 : 0.09); h.low = b.r < -4; if (b.r < -6.2) way = 'bottom'; } if (way === 'bottom') { h.lean = b.side; h.low = true; if (b.dive < -0.1) way = 'up'; } if (way === 'up') { h.lean = b.side * (b.dive > -0.5 ? 0.5 : 0.1); h.low = false; if (b.r > -1.2 && b.dive > 0) way = 'down'; } }; },
  /** Low all the way. */
  low: () => (_b, h) => { h.lean = 0; h.low = true; },
  /** Out of the tube up its wall, standing. */
  climb: fromTheTube(4.5, (b, h) => { h.low = false; h.lean = b.side; }),
  /** Out of the tube through the curtain, toward the beach. */
  curtain: fromTheTube(4.5, (b, h) => { h.low = false; h.lean = -b.side; }),
  /** Up the wall of the tube and over its roof with low held: no lip fells her then. */
  hang: fromTheTube(3, (b, h) => { h.low = true; h.lean = b.side; }),
  /** Somebody who has never played. */
  wild: (seed) => { const rnd = makeRng(seed); let next = 0; return (_b, h, t) => { if (t < next) return; next = t + 0.25 + rnd() * 1.25; const k = rnd(); h.lean = k < 0.3 ? 0 : k < 0.5 ? 1 : k < 0.7 ? -1 : rnd() * 2 - 1; h.low = rnd() < 0.4; }; },
};
