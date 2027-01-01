// Clay: smooth bodies from rings. A loft is a row of ovals along an axis; several
// lofts melt into each other where they meet, because every point is moved out to
// the surface of all of them together. Plain numbers, no browser.

import { clamp, clamp01, type Vec3 } from '../core/math.ts';

/** One oval: [place along the axis, reach to +u, -u, +v, -v, centre u, centre v], metres. */
export type Row = readonly [s: number, up: number, um: number, vp: number, vm: number, cu?: number, cv?: number];
export interface Loft { /** Where the axis starts, its unit way, and the two unit ways across it. */ readonly o: Vec3; readonly d: Vec3; readonly u: Vec3; readonly v: Vec3; readonly rows: readonly Row[] }
/** How far a point is from a surface, metres; negative inside. */
export type Field = (p: Vec3) => number;

const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const oval = new Float64Array(6);
/** The oval at `s`, on a curve that does not swing past the rows. */
function read(l: Loft, s: number): Float64Array {
  const r = l.rows, n = r.length; let i = 0; while (i < n - 2 && s > r[i + 1]![0]) i++; const a = r[i]!, b = r[i + 1]!, h = b[0] - a[0], t = clamp01((s - a[0]) / h), t2 = t * t, t3 = t2 * t, p = r[i - 1], q = r[i + 2];
  for (let k = 0; k < 6; k++) {
    const y0 = a[k + 1] ?? 0, y1 = b[k + 1] ?? 0, d = (y1 - y0) / h, d0 = p ? (y0 - (p[k + 1] ?? 0)) / (a[0] - p[0]) : d, d1 = q ? ((q[k + 1] ?? 0) - y1) / (q[0] - b[0]) : d, flat = (e: number, f: number): number => (e * f <= 0 ? 0 : (2 * e * f) / (e + f)), m0 = (p ? flat(d0, d) : d) * h, m1 = (q ? flat(d, d1) : d) * h;
    oval[k] = (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1;
  }
  return oval;
}
/** The field of one loft. */
export const fieldOf = (l: Loft): Field => {
  const s0 = l.rows[0]![0], s1 = l.rows[l.rows.length - 1]![0];
  return (p) => {
    const q = { x: p.x - l.o.x, y: p.y - l.o.y, z: p.z - l.o.z }, s = dot(q, l.d), at = clamp(s, s0, s1), e = read(l, at), x = dot(q, l.u) - e[4]!, y = dot(q, l.v) - e[5]!, r = Math.hypot(x, y) || 1e-6, R = 1 / Math.hypot(x / r / (x > 0 ? e[0]! : e[1]!), y / r / (y > 0 ? e[2]! : e[3]!)), out = r - R, over = Math.abs(s - at);
    return over > 0 ? (out > 0 ? Math.hypot(out, over) : Math.max(out, over)) : out;
  };
};
/** Two fields melted together over about `k` metres. */
export const melt = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const union = (k: number, ...f: Field[]): Field => (p) => { let d = f[0]!(p); for (let i = 1; i < f.length; i++) d = melt(d, f[i]!(p), k); return d; };

/** What a point is made of and which bones carry it. */
export interface Skin { /** Up to four bones and their shares; shares are brought to 1. */ bones: [number, number][]; mat: number; /** 0..1 how freely it blows. */ loose?: number; /** 0..1 how open to the light. */ open?: number; /** Metres from a line between two colours. */ edge?: number }
export interface Mould { readonly l: Loft; readonly s0: number; readonly s1: number; readonly rows: number; readonly segs: number; readonly field: Field; readonly skin: (p: Vec3, s: number, a: number) => Skin; /** Moves a point along the axis: hems that are not straight. */ readonly shift?: (s: number, a: number) => number; readonly endA?: boolean; readonly endB?: boolean; /** The last ring turns in by so much: cloth has a thickness. */ readonly hem?: number; readonly crowd?: (t: number) => number; /** Metres a ring is drawn in under the surface: beginnings that hide in something else. */ readonly sink?: (s: number) => number }

/** Collects points and triangles for one mesh. */
export class Clay {
  readonly p: number[] = []; readonly n: number[] = []; readonly bone: number[] = []; readonly share: number[] = []; readonly look: number[] = []; readonly idx: number[] = [];
  private readonly fine: number;
  /** `fine` below 1 makes every loft of fewer rings and points: the same shape for a small device. */
  constructor(fine = 1) { this.fine = fine; }
  get count(): number { return this.p.length / 3; }
  /** A count of rings or points for this device, `least` at the least. */
  less(n: number, least: number): number { return Math.max(least, Math.round(n * this.fine)); }
  /** Adds a point; its normal is the way the field grows. */
  add(p: Vec3, f: Field, s: Skin): number {
    const e = 0.004, q = { ...p }, g = (k: 'x' | 'y' | 'z'): number => { q[k] = p[k] + e; const a = f(q); q[k] = p[k] - e; const b = f(q); q[k] = p[k]; return a - b; }, nx = g('x'), ny = g('y'), nz = g('z'), l = Math.hypot(nx, ny, nz) || 1;
    return this.raw(p, { x: nx / l, y: ny / l, z: nz / l }, s);
  }
  raw(p: Vec3, n: Vec3, s: Skin): number {
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); const b = s.bones.filter((x) => x[1] > 0.004).sort((x, y) => y[1] - x[1]).slice(0, 4), sum = b.reduce((t, x) => t + x[1], 0) || 1;
    for (let i = 0; i < 4; i++) { this.bone.push(b[i]?.[0] ?? 0); this.share.push((b[i]?.[1] ?? 0) / sum); } this.look.push(s.mat, s.loose ?? 0, s.open ?? 1, s.edge ?? 1); return this.count - 1;
  }
  /** A strip of triangles between two rings of `segs` points that close in themselves; the outside faces the normals. */
  belt(a: number, b: number, segs: number, closed = true): void { for (let i = 0; i < (closed ? segs : segs - 1); i++) { const j = (i + 1) % segs; this.face(a + i, b + i, b + j); this.face(a + i, b + j, a + j); } }
  /** One triangle, turned so that it faces the way its points do. */
  face(a: number, b: number, c: number): void {
    const { p, n } = this, k = (i: number, j: number): number => p[i * 3 + j]!, ux = k(b, 0) - k(a, 0), uy = k(b, 1) - k(a, 1), uz = k(b, 2) - k(a, 2), vx = k(c, 0) - k(a, 0), vy = k(c, 1) - k(a, 1), vz = k(c, 2) - k(a, 2), x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (x * x + y * y + z * z < 1e-16) return;
    const s = x * (n[a * 3]! + n[b * 3]! + n[c * 3]!) + y * (n[a * 3 + 1]! + n[b * 3 + 1]! + n[c * 3 + 1]!) + z * (n[a * 3 + 2]! + n[b * 3 + 2]! + n[c * 3 + 2]!); if (s >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  /** Rings along a loft, moved out to the surface of the whole field. */
  mould(m: Mould): void {
    const { l } = m, segs = this.less(m.segs, 5), rows = this.less(m.rows, 3), crowd = m.crowd ?? ((t): number => t); let last = -1;
    for (let i = 0; i <= rows; i++) {
      const s = m.s0 + (m.s1 - m.s0) * crowd(i / rows), first = this.count;
      for (let j = 0; j < segs; j++) {
        const a = (j / segs) * Math.PI * 2, at = clamp(s + (m.shift?.(s, a) ?? 0), l.rows[0]![0], l.rows[l.rows.length - 1]![0]), e = read(l, at), c = Math.cos(a), d = Math.sin(a), x = c * (c > 0 ? e[0]! : e[1]!), y = d * (d > 0 ? e[2]! : e[3]!), R = Math.hypot(x, y) || 1e-6, cu = e[4]!, cv = e[5]!;
        const put = (r: number): Vec3 => { const X = cu + (x / R) * r, Y = cv + (y / R) * r; return { x: l.o.x + l.d.x * at + l.u.x * X + l.v.x * Y, y: l.o.y + l.d.y * at + l.u.y * X + l.v.y * Y, z: l.o.z + l.d.z * at + l.u.z * X + l.v.z * Y }; };
        let r = R; for (let k = 0; k < 7; k++) { const f = m.field(put(r)); if (Math.abs(f) < 2e-4) break; r = clamp(r - f * 0.9, R * 0.8, R + 0.055); } r -= m.sink?.(s) ?? 0; this.add(put(r), m.field, m.skin(put(r), at, a));
      }
      if (last >= 0) this.belt(last, first, segs); if ((i === 0 && m.endA) || (i === rows && m.endB)) this.cap(first, segs); last = first;
    }
    if (m.hem) { const first = this.count; for (let j = 0; j < segs; j++) { const k = last + j, i3 = k * 3, b: [number, number][] = []; for (let q = 0; q < 4; q++) b.push([this.bone[k * 4 + q]!, this.share[k * 4 + q]!]); this.raw({ x: this.p[i3]! - this.n[i3]! * m.hem, y: this.p[i3 + 1]! - this.n[i3 + 1]! * m.hem, z: this.p[i3 + 2]! - this.n[i3 + 2]! * m.hem }, { x: this.n[i3]!, y: this.n[i3 + 1]!, z: this.n[i3 + 2]! }, { bones: b, mat: this.look[k * 4]!, loose: this.look[k * 4 + 1]!, open: 0.75, edge: this.look[k * 4 + 3]! }); } this.belt(last, first, segs); }
  }
  /** Closes a ring with a point in its middle. */
  cap(first: number, segs: number): void {
    const c = { x: 0, y: 0, z: 0 }, n = { x: 0, y: 0, z: 0 }; for (let j = 0; j < segs; j++) { const i = (first + j) * 3; c.x += this.p[i]! / segs; c.y += this.p[i + 1]! / segs; c.z += this.p[i + 2]! / segs; n.x += this.n[i]!; n.y += this.n[i + 1]!; n.z += this.n[i + 2]!; }
    const l = Math.hypot(n.x, n.y, n.z) || 1, b: [number, number][] = []; for (let q = 0; q < 4; q++) b.push([this.bone[first * 4 + q]!, this.share[first * 4 + q]!]); const k = this.raw(c, { x: n.x / l, y: n.y / l, z: n.z / l }, { bones: b, mat: this.look[first * 4]!, loose: this.look[first * 4 + 1]!, open: this.look[first * 4 + 2]!, edge: this.look[first * 4 + 3]! });
    for (let j = 0; j < segs; j++) this.face(k, first + j, first + ((j + 1) % segs));
  }
  /** A ball of points round `c`, each moved along its ray to the surface. `way` gives the ray for a row and a column. */
  star(c: Vec3, rows: number, segs: number, far: number, f: Field, skin: (p: Vec3) => Skin, way: (i: number, j: number) => Vec3): void {
    let last = -1; for (let i = 0; i <= rows; i++) { const first = this.count; for (let j = 0; j < segs; j++) { const d = way(i, j), l = Math.hypot(d.x, d.y, d.z) || 1; let r = far; const p = (): Vec3 => ({ x: c.x + (d.x / l) * r, y: c.y + (d.y / l) * r, z: c.z + (d.z / l) * r }); for (let k = 0; k < 24; k++) { const v = f(p()); r -= v * 0.8; if (Math.abs(v) < 1e-4) break; } this.add(p(), f, skin(p())); } if (last >= 0) this.belt(last, first, segs); last = first; }
  }
  /** A sheet of rings given point by point; its normals are those of the surface itself. */
  sheet(rows: number, segs: number, at: (i: number, j: number) => Vec3, skin: (i: number, p: Vec3) => Skin): void {
    let last = -1; for (let i = 0; i < rows; i++) {
      const first = this.count; for (let j = 0; j < segs; j++) {
        const p = at(i, j), a = at(Math.max(0, i - 1), j), b = at(Math.min(rows - 1, i + 1), j), c = at(i, (j + segs - 1) % segs), d = at(i, (j + 1) % segs), ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = d.x - c.x, vy = d.y - c.y, vz = d.z - c.z, x = uz * vy - uy * vz, y = ux * vz - uz * vx, z = uy * vx - ux * vy, l = Math.hypot(x, y, z) || 1;
        this.raw(p, { x: x / l, y: y / l, z: z / l }, skin(i, p));
      }
      if (last >= 0) this.belt(last, first, segs); last = first;
    }
  }
}
