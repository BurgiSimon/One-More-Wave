// How far the water runs up the sand. Each line of swell sends one long tongue
// and a smaller one after it; both come fast and leave slowly. The shader in
// src/beach/sand.ts says the same in its own words; SWASH below is the rule for
// every other shore, read by the ground (src/places/paint.ts) and by the water in
// front of it (src/gfx/coast.ts), so that a tongue starts where a wave comes in.

import data from '../../data/shore.json' with { type: 'json' };
import places from '../../data/places.json' with { type: 'json' };
import { clamp01, lerp, mod, smooth } from '../core/math.ts';
import { SIZE } from './field.ts';
import { CELERITY, GAP, type Sea } from './sea.ts';

/** Seconds between two lines of swell. */
export const PERIOD = GAP / CELERITY;
/** The tongues of one line: seconds after the crest, and how high the water climbs, metres above rest. */
export const TONGUES = [{ at: 0, high: 0.27 }, { at: 7.1, high: 0.17 }] as const;
export const UP = 2.1, DOWN = 5.6;
/** Lines of swell in the whole sea; then it repeats. */ const LINES = SIZE / GAP;

/** 0..1..0 over the life of a tongue, `t` seconds old. */
export const tongue = (t: number): number => (t < 0 || t > UP + DOWN ? 0 : t < UP ? Math.sin(((t / UP) * Math.PI) / 2) : Math.cos((((t - UP) / DOWN) * Math.PI) / 2) ** 2);
/** Seconds since a crest passed (x, z). */
export function crestAge(sea: Sea, x: number, z: number): number { const past = (z - sea.delay(x, z) + CELERITY * sea.t) / GAP; return (past - Math.floor(past)) * PERIOD; }
/** The same, and which line of swell it was. */
export function sinceCrest(sea: Sea, x: number, z: number): { t: number; line: number } { const past = (z - sea.delay(x, z) + CELERITY * sea.t) / GAP, line = Math.floor(past); return { t: (past - line) * PERIOD, line }; }
/** Height the water reaches on the sand at this moment, metres above rest. */
export function reachAt(t: number): number { let high = 0; for (const q of TONGUES) high = Math.max(high, q.high * Math.max(tongue(t - q.at), tongue(t - q.at + PERIOD))); return high; }

/** Lines of swell that have passed the middle of an island at `z`, counted round in the sea that repeats: every copy of it says the same. */
export const passed = (sea: Sea, z: number): number => mod((z + CELERITY * sea.t) / GAP, LINES);
/** How many lines sooner (more) or later (less) than that they pass (x, z), a place of the island whose middle is at `mid`. The two added are what SWASH calls `past`: how far the sea has come here. */
export const ahead = (sea: Sea, x: number, z: number, mid: number): number => (z - mid - sea.delay(x, z)) / GAP;
/** How much the sea works at a piece of shore, 0..1: full where the swell arrives (+z), almost nothing in the lee. */
export const works = (sea: Sea, x: number, z: number, nz: number): number => clamp01(lerp(places.shore.lee, 1, smooth(-0.35, 0.75, nz)) * smooth(0.02, 0.85, sea.swellAt(x, z)));

const f = (v: number): string => v.toFixed(4), W = data.swash;
/** The same in the shader. q: the place in the world; past: lines of swell that have passed it, whole ones and the share of the next. */
export const SWASH = /* glsl */ `
const float PERIOD = ${f(PERIOD)};
float tongue(float t) { return t < 0. || t > ${f(UP + DOWN)} ? 0. : t < ${f(UP)} ? sin(t / ${f(UP)} * PI * .5) : pow(cos((t - ${f(UP)}) / ${f(DOWN)} * PI * .5), 2.); }
/** One tongue, the long one of a line (small 0) or the one after it (1), of the line that passed "before" lines ago (-1: the next one): seconds since it began to climb here, less than 0 while it still comes; how high it will climb, metres; its own number. No two climb alike, and none all along the shore at once. */
vec3 tongueAt(float before, float small, vec2 q, float past) { float key = mod(floor(past) - before, ${f(LINES)}) * 2. + small; return vec3((fract(past) + before) * PERIOD - small * ${f(TONGUES[1].at)} - ${f(W.lag)} * noise(q * .075 + key * 3.7), mix(${f(TONGUES[0].high)}, ${f(TONGUES[1].high)}, small) * (.58 + .58 * noise(q * .21 + key * 5.3) + .14 * noise(q * .83 + key * 7.1)), key); }
/** The water on the sand: how high it stands now, metres above rest; how old that tongue is, seconds; how high the sand is still wet; how fresh that is, 0..1. */
vec4 swash(vec2 q, float past) {
  vec4 o = vec4(0., 9., ${f(W.always)}, 0.);
  for (int i = 0; i < 4; i++) { vec3 r = tongueAt(i < 2 ? 0. : 1., float(i & 1), q, past); if (r.x < 0.) continue; float now = r.y * tongue(r.x), dry = exp(-max(0., r.x - ${f(UP)}) / ${f(W.dries)}); if (now > o.x) { o.x = now; o.y = r.x; } o.z = max(o.z, r.x < ${f(UP)} ? now : r.y * (.45 + .55 * dry)); o.w = max(o.w, r.x < ${f(UP)} ? 1. : dry); }
  return o;
}
`;
