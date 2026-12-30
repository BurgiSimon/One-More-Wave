// A smooth map over the whole sea, which joins up with itself at the edges.

/** The sea repeats every SIZE metres both ways: 24 lines of swell. */
export const SIZE = 2496;

/** Values on a grid, read back as a surface without corners (cubic B-spline). */
export class Field {
  readonly n: number; readonly cell: number;
  /** The grid with a rim: one value before it and two after it, copied from the other side, so that reading never has to wrap around. */
  private readonly v: Float32Array; private readonly w: number;
  constructor(n: number, f: (x: number, z: number) => number) {
    this.n = n; this.cell = SIZE / n; const w = this.w = n + 3, v = this.v = new Float32Array(w * w), at = (i: number): number => (i - 1 + n) % n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) v[(j + 1) * w + i + 1] = f(i * this.cell, j * this.cell);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) v[j * w + i] = v[(at(j) + 1) * w + at(i) + 1]!;
  }
  /** The value at (x, z), any distance from the origin. */
  read(x: number, z: number): number {
    const { n, v, w, cell } = this; let gx = x / cell, gz = z / cell; gx -= Math.floor(gx / n) * n; gz -= Math.floor(gz / n) * n; let i = gx | 0, j = gz | 0; if (i >= n) i = gx = 0; if (j >= n) j = gz = 0; // a hair under zero wraps to n itself
    const a = gx - i, a1 = 1 - a, w0 = (a1 * a1 * a1) / 6, w3 = (a * a * a) / 6, w1 = (3 * a * a * a - 6 * a * a + 4) / 6, w2 = 1 - w0 - w1 - w3;
    const b = gz - j, b1 = 1 - b, y0 = (b1 * b1 * b1) / 6, y3 = (b * b * b) / 6, y1 = (3 * b * b * b - 6 * b * b + 4) / 6, y2 = 1 - y0 - y1 - y3, p = j * w + i, q = p + w, r = q + w, s = r + w;
    return y0 * (w0 * v[p]! + w1 * v[p + 1]! + w2 * v[p + 2]! + w3 * v[p + 3]!) + y1 * (w0 * v[q]! + w1 * v[q + 1]! + w2 * v[q + 2]! + w3 * v[q + 3]!)
      + y2 * (w0 * v[r]! + w1 * v[r + 1]! + w2 * v[r + 2]! + w3 * v[r + 3]!) + y3 * (w0 * v[s]! + w1 * v[s + 1]! + w2 * v[s + 2]! + w3 * v[s + 3]!);
  }
}

/** The shortest way from a to b on a sea that repeats. */
export const shortest = (d: number): number => d - SIZE * Math.round(d / SIZE);
