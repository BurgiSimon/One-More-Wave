// Two small pictures, worked out once at the start: clusters of drops, and
// the combed threads that veils, fans and mist are torn from. Their edges fall off
// slowly; how crisp a drop or a thread stands in the picture is cut by who draws it.

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, RGFormat } from 'three';
import { TAU } from '../../core/math.ts';
import { between, makeRng, type Rng } from '../../core/rng.ts';

/** Shapes per side, and pixels per side of one shape. */
export const ACROSS = 4, CELL = 64;
const SIDE = ACROSS * CELL;
/** Pixels per side of the picture of threads; it repeats. */
export const WEAVE = 256;

/** Four rows: torn water, haze and drops together, loose clusters, fine sprinkles (half of them streaks), single drops. They fly toward +x. Two bytes a pixel: how thick, and how bright that drop is. */
export function shapes(seed = 5): Uint8Array {
  const thick = new Float32Array(SIDE * SIDE), tone = new Float32Array(SIDE * SIDE), r = makeRng(seed);
  const drop = (cx: number, cy: number, x: number, y: number, long: number, wide: number, turn: number, much: number, light: number): void => { // x, y, long, wide in halves of a cell
    const c = Math.cos(turn), s = Math.sin(turn), reach = long * 2.1, lo = (v: number): number => Math.max(0, Math.floor(((v - reach + 1) / 2) * CELL)), hi = (v: number): number => Math.min(CELL - 1, Math.ceil(((v + reach + 1) / 2) * CELL));
    for (let j = lo(y); j <= hi(y); j++) for (let i = lo(x); i <= hi(x); i++) {
      const px = ((i + 0.5) / CELL) * 2 - 1, py = ((j + 0.5) / CELL) * 2 - 1, dx = px - x, dy = py - y, a = dx * c + dy * s, b = dy * c - dx * s, w = a < 0 ? wide * Math.max(0.35, 1 + (0.5 * a) / long) : wide, rim = 1 - Math.max(px * px, py * py) ** 4;
      const g = much * Math.max(0, rim) * Math.exp(-1.5 * ((a / long) ** 2 + (b / w) ** 2)), o = (cy * CELL + j) * SIDE + cx * CELL + i, was = thick[o]!, now = 1 - (1 - was) * (1 - g); if (g < 0.004) continue; tone[o] = (tone[o]! * was + light * g) / (was + g); thick[o] = now;
    }
  };
  for (let cx = 0; cx < ACROSS; cx++) {
    for (let i = 0; i < 6; i++) drop(cx, 0, between(r, -0.35, 0.3), between(r, -0.35, 0.35), between(r, 0.16, 0.34), between(r, 0.09, 0.17), between(r, -0.4, 0.4), between(r, 0.07, 0.20), r()); // a haze too fine to see its drops, and the drops in it
    for (let i = 0; i < 46; i++) { const a = r() * TAU, d = r() ** 0.8 * 0.86, big = r() ** 5; drop(cx, 0, Math.cos(a) * d, Math.sin(a) * d * 0.85, 0.034 + 0.035 * big, 0.026 + 0.024 * big, between(r, -0.3, 0.3), between(r, 0.25, 1), r()); }
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = r() ** 0.7 * 0.84, big = r() ** 4; drop(cx, 1, Math.cos(a) * d, Math.sin(a) * d * 0.9, 0.038 + 0.045 * big, 0.028 + 0.028 * big, between(r, -0.3, 0.3), between(r, 0.3, 1), r()); }
    if (cx < ACROSS / 2) for (let i = 0; i < 26; i++) { const a = r() * TAU, d = r() ** 0.6 * 0.86, big = r() ** 4; drop(cx, 2, Math.cos(a) * d, Math.sin(a) * d, 0.033 + 0.036 * big, 0.025 + 0.022 * big, between(r, -0.25, 0.25), between(r, 0.3, 1), r()); }
    else for (let i = 0; i < 9; i++) { const a = r() * TAU, d = r() ** 0.6 * 0.78, big = r() ** 2.5; drop(cx, 2, Math.cos(a) * d, Math.sin(a) * d, 0.06 + 0.16 * big, 0.028 + 0.035 * big, between(r, -0.15, 0.15), between(r, 0.5, 1), r()); } // few, some big and most small, drawn out along their way: what her rail throws
    drop(cx, 3, 0.1, 0, 0.30, 0.22, 0, 1, 1); for (let i = 0; i < cx; i++) drop(cx, 3, between(r, -0.8, -0.35), between(r, -0.2, 0.2), 0.1, 0.07, 0, between(r, 0.5, 0.9), r());
  }
  const out = new Uint8Array(SIDE * SIDE * 2); for (let i = 0; i < thick.length; i++) { out[i * 2] = thick[i]! * 255; out[i * 2 + 1] = tone[i]! * 255; } return out;
}

/** Soft noise that repeats, `nx` by `ny` bumps, added to `out` times `k`. Its columns bend a little, so no thread is ruled. */
function layer(out: Float32Array, r: Rng, nx: number, ny: number, k: number, sway: readonly number[]): void {
  const g = Float32Array.from({ length: nx * ny }, r), ease = (f: number): number => f * f * (3 - 2 * f);
  for (let j = 0, o = 0; j < WEAVE; j++) { const y = (j / WEAVE) * ny, j0 = Math.floor(y), v = ease(y - j0), a = j0 * nx, b = ((j0 + 1) % ny) * nx, bend = sway[j]! * nx + nx;
    for (let i = 0; i < WEAVE; i++, o++) { const x = (i / WEAVE) * nx + bend, i0 = Math.floor(x), u = ease(x - i0), p = i0 % nx, q = (p + 1) % nx, top = g[a + p]! + (g[a + q]! - g[a + p]!) * u, low = g[b + p]! + (g[b + q]! - g[b + p]!) * u; out[o]! += k * (top + (low - top) * v); } }
}
/** Threads along y that repeat both ways. Four bytes a pixel: fine threads, broad wisps, soft cloud, loose round drops. */
export function weave(seed = 9): Uint8Array {
  const n = WEAVE * WEAVE, r = makeRng(seed), out = new Uint8Array(n * 4), still = new Array<number>(WEAVE).fill(0), sway = still.map((_, j) => 0.014 * Math.sin((TAU * j) / WEAVE) + 0.006 * Math.sin((TAU * 3 * j) / WEAVE + 1.7));
  const put = (c: number, layers: readonly (readonly [number, number, number])[], bent: boolean, gain: number): void => { const a = new Float32Array(n); for (const [x, y, k] of layers) layer(a, r, x, y, k, bent ? sway : still); for (let i = 0; i < n; i++) out[i * 4 + c] = Math.max(0, Math.min(255, ((a[i]! - 0.5) * gain + 0.5) * 255)); };
  put(0, [[22, 3, 0.32], [46, 6, 0.38], [92, 11, 0.3]], true, 1.75); put(1, [[5, 2, 0.42], [11, 4, 0.33], [24, 7, 0.25]], true, 1.6); put(2, [[4, 4, 0.5], [8, 8, 0.27], [17, 17, 0.15], [36, 36, 0.08]], false, 1.5);
  for (let i = 0; i < 900; i++) { const x = r() * WEAVE, y = r() * WEAVE, big = r() ** 4, w = 0.85 + 0.95 * big, l = w * (0.7 + 0.6 * r()), much = 0.4 + 0.6 * r(); for (let dy = -Math.ceil(l * 2); dy <= l * 2; dy++) for (let dx = -4; dx <= 4; dx++) { const p = Math.floor(x + dx), q = Math.floor(y + dy), g = much * Math.exp(-1.4 * (((p + 0.5 - x) / w) ** 2 + ((q + 0.5 - y) / l) ** 2)) * 255, o = (((q + WEAVE) % WEAVE) * WEAVE + ((p + WEAVE) % WEAVE)) * 4 + 3; if (g > out[o]!) out[o] = g; } }
  return out;
}

const smooth = (t: DataTexture): DataTexture => { t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
/** The clusters of drops. */ export const shapePicture = (): DataTexture => smooth(new DataTexture(shapes(), SIDE, SIDE, RGFormat));
/** The threads. */ export function weavePicture(): DataTexture { const t = new DataTexture(weave(), WEAVE, WEAVE, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4; return smooth(t); }
