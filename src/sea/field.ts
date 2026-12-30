// A smooth map over the whole sea, which joins up with itself at the edges.

import { mod } from '../core/math.ts';

/** The sea repeats every SIZE metres both ways: 24 lines of swell. */
export const SIZE = 2496;

/** Values on a grid, read back as a surface without corners (cubic B-spline). */
export class Field {
  readonly n: number; readonly cell: number; readonly v: Float32Array;
  constructor(n: number, f: (x: number, z: number) => number) {
    this.n = n; this.cell = SIZE / n; this.v = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.v[j * n + i] = f(i * this.cell, j * this.cell);
  }
  /** The value at (x, z), any distance from the origin. */
  read(x: number, z: number): number {
    const { n, v } = this, gx = mod(x, SIZE) / this.cell, gz = mod(z, SIZE) / this.cell, i = Math.floor(gx), j = Math.floor(gz), a = gx - i, b = gz - j;
    const a1 = 1 - a, w0 = (a1 * a1 * a1) / 6, w3 = (a * a * a) / 6, w1 = (3 * a * a * a - 6 * a * a + 4) / 6, w2 = 1 - w0 - w1 - w3;
    const b1 = 1 - b, y0 = (b1 * b1 * b1) / 6, y3 = (b * b * b) / 6, y1 = (3 * b * b * b - 6 * b * b + 4) / 6, y2 = 1 - y0 - y1 - y3;
    const i0 = (i - 1 + n) % n, i1 = i % n, i2 = (i + 1) % n, i3 = (i + 2) % n, j0 = ((j - 1 + n) % n) * n, j1 = (j % n) * n, j2 = ((j + 1) % n) * n, j3 = ((j + 2) % n) * n;
    return y0 * (w0 * v[j0 + i0]! + w1 * v[j0 + i1]! + w2 * v[j0 + i2]! + w3 * v[j0 + i3]!) + y1 * (w0 * v[j1 + i0]! + w1 * v[j1 + i1]! + w2 * v[j1 + i2]! + w3 * v[j1 + i3]!)
      + y2 * (w0 * v[j2 + i0]! + w1 * v[j2 + i1]! + w2 * v[j2 + i2]! + w3 * v[j2 + i3]!) + y3 * (w0 * v[j3 + i0]! + w1 * v[j3 + i1]! + w2 * v[j3 + i2]! + w3 * v[j3 + i3]!);
  }
}

/** The shortest way from a to b on a sea that repeats. */
export const shortest = (d: number): number => d - SIZE * Math.round(d / SIZE);
