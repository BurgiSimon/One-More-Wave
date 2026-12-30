// Two small pictures, worked out once at the start: sixteen shapes of torn water,
// and soft noise that eats the edges of mist. Bright in the shapes means thick:
// the shader cuts lower or higher, so one shape goes from a sheet to a few dots.

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, RGFormat } from 'three';
import { TAU } from '../../core/math.ts';
import { between, hash2, makeRng } from '../../core/rng.ts';

/** Shapes per side, and pixels per side of one shape. */
export const ACROSS = 4, CELL = 96;
const SIDE = ACROSS * CELL, NOISE = 128;

/** Four rows: torn sheets, loose clusters, fine sprinkles, single drops. They fly toward +x. */
export function shapes(seed = 5): Uint8Array {
  const out = new Float32Array(SIDE * SIDE), r = makeRng(seed);
  const blob = (cx: number, cy: number, x: number, y: number, long: number, wide: number, turn: number, thick: number): void => { // x, y, long, wide in halves of a cell
    const c = Math.cos(turn), s = Math.sin(turn), reach = long * 2.2, lo = (v: number): number => Math.max(0, Math.floor(((v - reach + 1) / 2) * CELL)), hi = (v: number): number => Math.min(CELL - 1, Math.ceil(((v + reach + 1) / 2) * CELL));
    for (let j = lo(y); j <= hi(y); j++) for (let i = lo(x); i <= hi(x); i++) {
      const px = ((i + 0.5) / CELL) * 2 - 1, py = ((j + 0.5) / CELL) * 2 - 1, dx = px - x, dy = py - y, a = dx * c + dy * s, b = dy * c - dx * s, tail = a < 0 ? 1 : 0.6, w = wide * (a < 0 ? Math.max(0.3, 1 + (0.6 * a) / long) : 1), q = (a / (long * tail)) ** 2 + (b / w) ** 2;
      const rim = Math.max(0, 1 - Math.max(Math.abs(px), Math.abs(py)) ** 6), g = thick * Math.exp(-q * 1.4) * rim, o = (cy * CELL + j) * SIDE + cx * CELL + i; out[o] = 1 - (1 - out[o]!) * (1 - g);
    }
  };
  // `thread`: a string of beads, the way a thin arm of water breaks
  const thread = (cx: number, cy: number, x: number, y: number, long: number, turn: number, n: number): void => { for (let i = 0; i < n; i++) { const f = i / (n - 1) - 0.5, bend = 0.5 * f * f; blob(cx, cy, x + Math.cos(turn) * f * long - Math.sin(turn) * bend * long, y + Math.sin(turn) * f * long + Math.cos(turn) * bend * long, between(r, 0.05, 0.12), between(r, 0.022, 0.05), turn + f, between(r, 0.4, 0.95)); } };
  for (let cx = 0; cx < ACROSS; cx++) {
    for (let i = 0; i < 6; i++) blob(cx, 0, between(r, -0.35, 0.35), between(r, -0.4, 0.4), between(r, 0.22, 0.46), between(r, 0.09, 0.2), between(r, -0.5, 0.5), between(r, 0.3, 0.62)); // the sheet
    for (let i = 0; i < 3; i++) thread(cx, 0, between(r, -0.3, 0.3), between(r, -0.45, 0.45), between(r, 0.6, 1.1), between(r, -0.5, 0.5), 7);
    for (let i = 0; i < 13; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.8, big = r() ** 2; blob(cx, 0, Math.cos(a) * d, Math.sin(a) * d * 0.9, 0.05 + 0.14 * big, 0.035 + 0.08 * big, between(r, -0.6, 0.6), between(r, 0.5, 1)); }
    for (let i = 0; i < 2; i++) thread(cx, 1, between(r, -0.35, 0.35), between(r, -0.4, 0.4), between(r, 0.5, 0.9), between(r, -0.5, 0.5), 5);
    for (let i = 0; i < 14; i++) { const a = r() * TAU, d = r() ** 0.7 * 0.82, big = r() ** 3; blob(cx, 1, Math.cos(a) * d, Math.sin(a) * d, 0.055 + 0.16 * big, 0.04 + 0.1 * big, between(r, -0.4, 0.4), between(r, 0.5, 1)); }
    for (let i = 0; i < 19; i++) { const a = r() * TAU, d = r() ** 0.6 * 0.88, big = r() ** 3; blob(cx, 2, Math.cos(a) * d, Math.sin(a) * d, 0.045 + 0.07 * big, 0.034 + 0.045 * big, between(r, -0.3, 0.3), between(r, 0.5, 1)); }
    blob(cx, 3, 0.1, 0, 0.5, 0.2 + 0.05 * cx, 0, 1); for (let i = 0; i < cx + 1; i++) blob(cx, 3, between(r, -0.75, -0.2), between(r, -0.3, 0.3), between(r, 0.1, 0.24), between(r, 0.06, 0.1), 0, between(r, 0.6, 0.95));
  }
  return Uint8Array.from(out, (v) => Math.min(255, v * 255));
}

/** Soft clouds that repeat, and the same clouds finer. Two bytes a pixel. */
export function clouds(seed = 9): Uint8Array {
  const out = new Uint8Array(NOISE * NOISE * 2), layer = (x: number, y: number, n: number, k: number): number => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h = (p: number, q: number): number => hash2(p % n, q % n, seed + k); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  for (let j = 0; j < NOISE; j++) for (let i = 0; i < NOISE; i++) { const x = i / NOISE, y = j / NOISE; let a = 0, b = 0; for (let k = 0; k < 4; k++) { const n = 4 << k; a += layer(x * n, y * n, n, k) * 0.5 ** (k + 1); b += layer(x * n * 2, y * n * 2, n * 2, k + 7) * 0.5 ** (k + 1); } out[(j * NOISE + i) * 2] = Math.min(255, (a / 0.9375) * 255); out[(j * NOISE + i) * 2 + 1] = Math.min(255, (b / 0.9375) * 255); }
  return out;
}

export function shapePicture(): DataTexture { const t = new DataTexture(shapes(), SIDE, SIDE, RedFormat); t.unpackAlignment = 1; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
export function cloudPicture(): DataTexture { const t = new DataTexture(clouds(), NOISE, NOISE, RGFormat); t.unpackAlignment = 1; t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
