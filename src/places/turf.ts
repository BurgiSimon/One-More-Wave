// Where sand ends and grass begins on a beach. The paint of the ground and the
// tufts that stand along the border ask the same question, once on the graphics
// card and once here, so a tuft always has its foot in the grass. Places are the
// island's own metres; u runs along the water, v inland. Numbers: data/places.json.

import data from '../../data/places.json' with { type: 'json' };
import { clamp01, smooth } from '../core/math.ts';

const T = data.turf, f = (n: number): string => n.toFixed(4), [IN, NEAR, FROM, TO] = [T.inland, T.horns, T.hornsFrom, T.hornsTo], [W0, S0, W1, S1, W2, S2, FAR, FREE] = [...T.broad, ...T.islands, ...T.torn, ...T.lone] as [number, number, number, number, number, number, number, number];

/** GLSL: metres into the grass at place q (over 0: grass), without the last fine fringe. Tongues of grass reach down between the huts, islands lie before them, but none so far out that it would be a lone spot on the sand, and at both ends of the beach the grass comes down to the rocks in two horns. */
export const TURF = /* glsl */ `
float turfAt(vec2 q, float u, float v) { float g = v - ${f(IN)} + (noise(q * ${f(S0)} + 5.) - .5) * ${f(W0)}, i = (noise(q * ${f(S1)} + 31.) - .5) * ${f(W1)}; return g + ${f(NEAR)} * smoothstep(${f(FROM)}, ${f(TO)}, abs(u)) + min(i, i * smoothstep(${f(FAR)}, ${f(FREE)}, g)) + (noise(q * ${f(S2)} + 11.) - .5) * ${f(W2)}; }
/** Metres from the middle of the path that leads from the fire (u, v) to the steps of a hut. way: where it begins, where it ends. */
float pathAt(vec4 way, float u, float v) { float f = (v - way.y) / max(way.w - way.y, 1.); return f < -.04 || f > 1. ? 99. : abs(u - mix(way.x, way.z, smoothstep(0., 1., f)) - ${f(T.pathBend)} * sin(f * 6.283)); }`;

const fract = (x: number): number => x - Math.floor(x);
/** The same number as `hash` of src/gfx/chunks.ts. */
const hash = (x: number, y: number): number => { let a = fract(x * 0.1031), b = fract(y * 0.103); const d = a * (b + 33.33) + b * (a + 33.33); a += d; b += d; return fract((a + b) * a); };
/** The same as `noise` of src/gfx/chunks.ts, 0..1. */
const noise = (x: number, y: number): number => { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const low = hash(i, j) * (1 - a) + hash(i + 1, j) * a, up = hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a; return low * (1 - b) + up * b; };

/** Metres into the grass at (x, z) of an island, as the paint has it. */
export const turfAt = (x: number, z: number, u: number, v: number): number => { const g = v - IN + (noise(x * S0 + 5, z * S0 + 5) - 0.5) * W0, i = (noise(x * S1 + 31, z * S1 + 31) - 0.5) * W1; return g + NEAR * smooth(FROM, TO, Math.abs(u)) + Math.min(i, i * smooth(FAR, FREE, g)) + (noise(x * S2 + 11, z * S2 + 11) - 0.5) * W2; };
/** Where a path begins and ends: (u, v) at the fire, (u, v) at the steps. */
export type Way = readonly [number, number, number, number];
/** Where the middle of a path lies, `f` of the way from the fire to the hut. */
export const onPath = (way: Way, f: number): { u: number; v: number } => ({ u: way[0] + (way[2] - way[0]) * smooth(0, 1, clamp01(f)) + T.pathBend * Math.sin(f * Math.PI * 2), v: way[1] + (way[3] - way[1]) * f });
