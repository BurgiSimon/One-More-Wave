// A smooth map over the whole sea, which joins up with itself at the edges.

/** The sea repeats every SIZE metres both ways: 24 lines of swell. */
export const SIZE = 2496;

/** Where places lie between the lines of a grid, one way: the line before each of them, and the shares of the four around it. */
export class Comb { readonly n: number; readonly at: Int32Array; readonly w: Float64Array; constructor(n: number) { this.n = n; this.at = new Int32Array(n); this.w = new Float64Array(n * 4); } }
/** A map along places side by side: for every row of the grid that is asked for, the four columns around each place melted into one number. Whoever then asks for many z at the same x reads four numbers and not sixteen. */
export class Strip { readonly x: Comb; readonly h: Float64Array; readonly done: Int32Array; now = 0; constructor(x: Comb, field: Field) { this.x = x; this.h = new Float64Array(x.n * (field.n + 3)); this.done = new Int32Array(field.n + 3); } }

const ONE = new Float64Array(3);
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
  /** Finds the places p + off on the grid, along x or along z. */
  comb(p: Float64Array, off: number, o: Comb): void {
    const { n: N, cell } = this, { n, at, w } = o;
    for (let c = 0; c < n; c++) { if (c && p[c] === p[c - 1]) { const k = c * 4; at[c] = at[c - 1]!; w[k] = w[k - 4]!; w[k + 1] = w[k - 3]!; w[k + 2] = w[k - 2]!; w[k + 3] = w[k - 1]!; continue; } let g = (p[c]! + off) / cell; g -= Math.floor(g / N) * N; let i = g | 0; if (i >= N) i = g = 0; const a = g - i, a1 = 1 - a, w0 = (a1 * a1 * a1) / 6, w3 = (a * a * a) / 6, w1 = (3 * a * a * a - 6 * a * a + 4) / 6, k = c * 4; at[c] = i; w[k] = w0; w[k + 1] = w1; w[k + 2] = 1 - w0 - w1 - w3; w[k + 3] = w3; }
  }
  /** What `read` says at the places of a strip and a z for each, to the last digit, and without garbage: a number that a function hands back is put in a box. */
  along(s: Strip, z: Comb, out: Float64Array): void {
    const { h, done, now } = s, { n, at, w } = z; let was = -1;
    for (let c = 0; c < n; c++) { const j = at[c]!, p = j * n + c, k = c * 4; if (j !== was) { was = j; for (let q = j; q < j + 4; q++) if (done[q] !== now) this.melt(s, q); } out[c] = w[k]! * h[p]! + w[k + 1]! * h[p + n]! + w[k + 2]! * h[p + 2 * n]! + w[k + 3]! * h[p + 3 * n]!; }
  }
  /** The same for places that are asked for one z only. */
  spots(x: Comb, z: Comb, out: Float64Array): void {
    const { v, w: W } = this, { n, at: i, w: a } = x, { at: j, w: b } = z;
    for (let c = 0; c < n; c++) { const k = c * 4, w0 = a[k]!, w1 = a[k + 1]!, w2 = a[k + 2]!, w3 = a[k + 3]!, p = j[c]! * W + i[c]!, q = p + W, r = q + W, s = r + W; out[c] = b[k]! * (w0 * v[p]! + w1 * v[p + 1]! + w2 * v[p + 2]! + w3 * v[p + 3]!) + b[k + 1]! * (w0 * v[q]! + w1 * v[q + 1]! + w2 * v[q + 2]! + w3 * v[q + 3]!) + b[k + 2]! * (w0 * v[r]! + w1 * v[r + 1]! + w2 * v[r + 2]! + w3 * v[r + 3]!) + b[k + 3]! * (w0 * v[s]! + w1 * v[s + 1]! + w2 * v[s + 2]! + w3 * v[s + 3]!); }
  }
  private melt(s: Strip, q: number): void { const { v, w: W } = this, { h } = s, { n, at, w } = s.x, to = q * n, from = q * W; s.done[q] = s.now; for (let c = 0; c < n; c++) { const p = from + at[c]!, k = c * 4; h[to + c] = w[k]! * v[p]! + w[k + 1]! * v[p + 1]! + w[k + 2]! * v[p + 2]! + w[k + 3]! * v[p + 3]!; } }
  /** The value at (x, z), any distance from the origin. */
  read(x: number, z: number): number { ONE[0] = x; ONE[1] = z; this.look(ONE); return ONE[2]!; }
  /** The same for (o[0], o[1]), into o[2]. */
  look(o: Float64Array): void {
    const { n, v, w, cell } = this; let gx = o[0]! / cell, gz = o[1]! / cell; gx -= Math.floor(gx / n) * n; gz -= Math.floor(gz / n) * n; let i = gx | 0, j = gz | 0; if (i >= n) i = gx = 0; if (j >= n) j = gz = 0; // a hair under zero wraps to n itself
    const a = gx - i, a1 = 1 - a, w0 = (a1 * a1 * a1) / 6, w3 = (a * a * a) / 6, w1 = (3 * a * a * a - 6 * a * a + 4) / 6, w2 = 1 - w0 - w1 - w3;
    const b = gz - j, b1 = 1 - b, y0 = (b1 * b1 * b1) / 6, y3 = (b * b * b) / 6, y1 = (3 * b * b * b - 6 * b * b + 4) / 6, y2 = 1 - y0 - y1 - y3, p = j * w + i, q = p + w, r = q + w, s = r + w;
    o[2] = y0 * (w0 * v[p]! + w1 * v[p + 1]! + w2 * v[p + 2]! + w3 * v[p + 3]!) + y1 * (w0 * v[q]! + w1 * v[q + 1]! + w2 * v[q + 2]! + w3 * v[q + 3]!)
      + y2 * (w0 * v[r]! + w1 * v[r + 1]! + w2 * v[r + 2]! + w3 * v[r + 3]!) + y3 * (w0 * v[s]! + w1 * v[s + 1]! + w2 * v[s + 2]! + w3 * v[s + 3]!);
  }
}

/** The shortest way from a to b on a sea that repeats. */
export const shortest = (d: number): number => d - SIZE * Math.round(d / SIZE);
