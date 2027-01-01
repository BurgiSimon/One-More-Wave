// The animals' bodies, modelled by code: rings make a trunk, blades make fins,
// thin sheets make wings. Nose toward +x, back toward +y, right side toward +z,
// metres. How a body moves is the shader's work: see skin.ts.

import { BufferGeometry, Float32BufferAttribute } from 'three';
import { lerp } from '../core/math.ts';

/** One ring of a trunk: where along it, height of its middle, half width, how far it reaches up and down. */
type Ring = readonly [x: number, y: number, wide: number, up: number, down: number];
/** One rib of a wing: metres from the shoulder, front edge, back edge. */
type Rib = readonly [reach: number, front: number, back: number];
/** What a corner belongs to, for the painter. */
export const TRUNK = 0, FIN = 1, WING = 2, TAIL = 3;

/** A quadratic curve from a over b to c. */
const curve = (a: number, b: number, c: number, t: number): number => a * (1 - t) * (1 - t) + 2 * b * t * (1 - t) + c * t * t;

/** A lump of clay that becomes a mesh. Every corner knows its `limb`: signed metres from the shoulder (0 on the trunk), 0 front .. 1 back, and its part. */
class Clay {
  private readonly at: number[] = []; private readonly limb: number[] = []; private readonly faces: number[] = []; private readonly fine: number;
  constructor(fine: number) { this.fine = fine; }
  /** A count of corners for this device, `least` at the least. */
  private less(n: number, least: number): number { return Math.min(n, Math.max(least, Math.round(n * this.fine))); }
  private corner(x: number, y: number, z: number, reach = 0, chord = 0, part = TRUNK): number { this.at.push(x, y, z); this.limb.push(reach, chord, part); return this.at.length / 3 - 1; }
  /** A closed trunk through rings, nose first. */
  trunk(rings: readonly Ring[], around: number): this {
    around = this.less(around, 8); const n = rings.length, first = this.at.length / 3;
    for (const [x, y, wide, up, down] of rings) for (let k = 0; k < around; k++) { const a = (k / around) * Math.PI * 2, s = Math.sin(a); this.corner(x, y + (s > 0 ? up : down) * s, wide * Math.cos(a)); }
    for (let r = 0; r < n - 1; r++) for (let k = 0; k < around; k++) { const a = first + r * around + k, b = first + r * around + ((k + 1) % around); this.faces.push(a, a + around, b, b, a + around, b + around); }
    const nose = this.corner(rings[0]![0], rings[0]![1], 0), end = this.corner(rings[n - 1]![0], rings[n - 1]![1], 0), last = first + (n - 1) * around;
    for (let k = 0; k < around; k++) { const j = (k + 1) % around; this.faces.push(nose, first + k, first + j, end, last + j, last + k); }
    return this;
  }
  /** A fin with two sides: `f(t, s)` is its middle sheet, t root to tip, s front to back; `thick` half its thickness at the root. */
  fin(f: (t: number, s: number) => readonly [number, number, number], thick: readonly [number, number, number], along = 6, across = 4): this {
    along = this.less(along, 3); across = this.less(across, 2);
    // which way the middle sheet faces decides the winding, so a mirrored fin needs no thought
    const o = f(0.5, 0.5), a1 = f(0.6, 0.5), b1 = f(0.5, 0.6), t0 = [a1[0] - o[0], a1[1] - o[1], a1[2] - o[2]] as const, s0 = [b1[0] - o[0], b1[1] - o[1], b1[2] - o[2]] as const, faces = (t0[1] * s0[2] - t0[2] * s0[1]) * thick[0] + (t0[2] * s0[0] - t0[0] * s0[2]) * thick[1] + (t0[0] * s0[1] - t0[1] * s0[0]) * thick[2];
    for (const side of [1, -1]) {
      const first = this.at.length / 3;
      for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) { const t = i / along, s = j / across, p = f(t, s), k = side * (1 - (2 * s - 1) ** 2) * (1 - t * 0.85); this.corner(p[0] + thick[0] * k, p[1] + thick[1] * k, p[2] + thick[2] * k, 0, s, FIN); }
      for (let i = 0; i < along; i++) for (let j = 0; j < across; j++) { const a = first + i * (across + 1) + j, b = a + across + 1; if (side * faces > 0) this.faces.push(a, b, a + 1, a + 1, b, b + 1); else this.faces.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    return this;
  }
  /** A pair of thin wings through ribs, a little hollow below; the shoulder is at (y, z). */
  wings(ribs: readonly Rib[], y: number, z: number, hollow: number, across = 4, part = WING): this {
    across = this.less(across, 2);
    for (const side of [1, -1]) {
      const first = this.at.length / 3;
      for (const [reach, front, back] of ribs) for (let j = 0; j <= across; j++) { const c = j / across; this.corner(lerp(front, back, c), y + hollow * (front - back) * 4 * c * (1 - c) * (1 - 0.5 * c), side * (z + reach), side * (reach + 1e-4), c, part); }
      for (let i = 0; i < ribs.length - 1; i++) for (let j = 0; j < across; j++) { const a = first + i * (across + 1) + j, b = a + across + 1; this.sheet(side, a, a + 1, b, b + 1); }
    }
    return this;
  }
  /** Spread feathers at the end of a wing: each from a root rib to its own tip. */
  fingers(list: readonly { root: readonly [reach: number, front: number, back: number]; tip: readonly [reach: number, x: number] }[], y: number, z: number): this {
    for (const side of [1, -1]) for (const { root, tip } of list) {
      const first = this.at.length / 3, mid = (root[1] + root[2]) / 2, half = (root[1] - root[2]) / 2;
      for (const [t, w] of [[0, 1], [0.55, 0.92], [0.88, 0.6]] as const) { const r = lerp(root[0], tip[0], t), x = lerp(mid, tip[1], t); this.corner(x + half * w, y, side * (z + r), side * r, 0.62, WING); this.corner(x - half * w, y, side * (z + r), side * r, 1, WING); }
      const end = this.corner(tip[1], y, side * (z + tip[0]), side * tip[0], 0.9, WING); this.sheet(side, first, first + 1, first + 2, first + 3); this.sheet(side, first + 2, first + 3, first + 4, first + 5); if (side > 0) this.faces.push(first + 4, first + 5, end); else this.faces.push(first + 4, end, first + 5);
    }
    return this;
  }
  /** A flat tail: rows of points from the root to the end, left to right. */
  fan(rows: readonly (readonly (readonly [x: number, z: number])[])[], y: number, droop = 0): this {
    const n = rows[0]!.length, first = this.at.length / 3; rows.forEach((row, i) => row.forEach(([x, z], k) => this.corner(x, y + droop * i - 0.02 * Math.abs(k / (n - 1) - 0.5) * i, z, 0, i / (rows.length - 1), TAIL)));
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n - 1; k++) { const a = first + i * n + k; this.faces.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    return this;
  }
  private sheet(side: number, a: number, a1: number, b: number, b1: number): void { if (side > 0) this.faces.push(a, a1, b, b, a1, b1); else this.faces.push(a, b, a1, b, b1, a1); }
  done(): BufferGeometry { const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(this.at, 3)); g.setAttribute('aLimb', new Float32BufferAttribute(this.limb, 3)); g.setIndex(this.faces); g.computeVertexNormals(); return g; }
}

/** Shoulder height and side, reach of the wrist and of the whole wing: the shader bends the wing there. */
export interface Wing { readonly y: number; readonly z: number; readonly wrist: number; readonly long: number; /** Where the wrist sits along the body. */ readonly wristX: number }
export const PELICAN: Wing = { y: 0.075, z: 0.1, wrist: 0.45, long: 1.06, wristX: 0.12 }, TERN: Wing = { y: 0.02, z: 0.03, wrist: 0.17, long: 0.47, wristX: 0.05 }, FLYER: Wing = { y: 0.02, z: 0.025, wrist: 0.2, long: 0.21, wristX: 0.05 };

/** A brown pelican, 2.3 m from tip to tip: the head drawn back on the shoulders, the bill lying on the breast. */
export function pelican(fine = 1): BufferGeometry {
  const c = new Clay(fine);
  c.trunk([[1.02, -0.015, 0.006, 0.006, 0.008], [0.98, -0.01, 0.014, 0.009, 0.022], [0.84, 0.02, 0.02, 0.013, 0.05], [0.68, 0.06, 0.026, 0.02, 0.066], [0.6, 0.088, 0.032, 0.036, 0.058], [0.55, 0.108, 0.052, 0.058, 0.055], [0.48, 0.118, 0.064, 0.07, 0.07], [0.41, 0.105, 0.066, 0.075, 0.095], [0.33, 0.06, 0.092, 0.095, 0.115], [0.22, 0.02, 0.138, 0.125, 0.14], [0.04, 0, 0.168, 0.135, 0.158], [-0.16, 0, 0.152, 0.12, 0.13], [-0.34, 0.01, 0.105, 0.085, 0.08], [-0.48, 0.02, 0.055, 0.045, 0.036], [-0.56, 0.022, 0.03, 0.014, 0.014]], 10);
  c.wings([[0, 0.17, -0.2], [0.1, 0.19, -0.205], [0.22, 0.222, -0.19], [0.34, 0.25, -0.16], [0.45, 0.258, -0.125], [0.56, 0.24, -0.105], [0.67, 0.205, -0.092], [0.77, 0.165, -0.07], [0.83, 0.14, -0.05]], PELICAN.y, PELICAN.z, 0.09);
  c.fingers([{ root: [0.8, 0.152, 0.112], tip: [1.06, 0.045] }, { root: [0.8, 0.115, 0.07], tip: [1.045, -0.02] }, { root: [0.79, 0.075, 0.028], tip: [1.0, -0.08] }, { root: [0.78, 0.034, -0.014], tip: [0.94, -0.128] }, { root: [0.77, -0.008, -0.058], tip: [0.87, -0.155] }], PELICAN.y, PELICAN.z);
  return c.fan([[[-0.42, -0.07], [-0.44, -0.035], [-0.45, 0], [-0.44, 0.035], [-0.42, 0.07]], [[-0.58, -0.13], [-0.62, -0.068], [-0.635, 0], [-0.62, 0.068], [-0.58, 0.13]], [[-0.68, -0.15], [-0.745, -0.08], [-0.765, 0], [-0.745, 0.08], [-0.68, 0.15]]], 0.035, -0.004).done();
}

/** A tern, almost a metre from tip to tip: a cap, a dagger, sickle wings and a forked tail. */
export function tern(fine = 1): BufferGeometry {
  const c = new Clay(fine);
  c.trunk([[0.235, -0.006, 0.002, 0.002, 0.002], [0.2, -0.003, 0.006, 0.006, 0.006], [0.165, 0.003, 0.013, 0.013, 0.012], [0.135, 0.006, 0.024, 0.025, 0.022], [0.095, 0.004, 0.029, 0.029, 0.03], [0.05, 0, 0.036, 0.034, 0.039], [-0.01, 0, 0.037, 0.034, 0.038], [-0.07, 0.002, 0.026, 0.025, 0.025], [-0.12, 0.005, 0.013, 0.012, 0.011]], 8);
  c.wings([[0, 0.05, -0.055], [0.055, 0.062, -0.05], [0.11, 0.08, -0.034], [0.17, 0.09, -0.018], [0.23, 0.074, -0.026], [0.3, 0.036, -0.046], [0.37, -0.018, -0.078], [0.43, -0.075, -0.108], [0.47, -0.122, -0.126]], TERN.y, TERN.z, 0.1, 3);
  return c.fan([[[-0.09, -0.018], [-0.095, -0.006], [-0.095, 0.006], [-0.09, 0.018]], [[-0.17, -0.034], [-0.145, -0.008], [-0.145, 0.008], [-0.17, 0.034]], [[-0.285, -0.062], [-0.165, -0.012], [-0.165, 0.012], [-0.285, 0.062]]], 0.007).done();
}

/** A flying fish, 0.4 m: two pairs of stiff wings and a tail whose lower half is the longer one. */
export function flyingFish(fine = 1): BufferGeometry {
  const c = new Clay(fine);
  c.trunk([[0.2, 0.002, 0.004, 0.006, 0.008], [0.175, 0.002, 0.02, 0.018, 0.022], [0.12, 0, 0.03, 0.028, 0.032], [0.04, 0, 0.031, 0.03, 0.034], [-0.06, 0, 0.024, 0.026, 0.028], [-0.14, 0.002, 0.012, 0.016, 0.016], [-0.185, 0.003, 0.005, 0.01, 0.01]], 8);
  c.wings([[0, 0.105, 0.06], [0.05, 0.1, 0.02], [0.11, 0.075, -0.02], [0.17, 0.03, -0.045], [0.21, -0.02, -0.05]], FLYER.y, FLYER.z, 0.12, 3); c.wings([[0, -0.05, -0.075], [0.045, -0.065, -0.105], [0.09, -0.1, -0.12]], -0.012, 0.018, 0.08, 2);
  return c.fin((t, s) => [lerp(-0.165 - 0.055 * t, -0.2 - 0.04 * t, s), 0.004 + 0.055 * t, 0], [0, 0, 0.004], 3, 2).fin((t, s) => [lerp(-0.165 - 0.085 * t, -0.2 - 0.065 * t, s), 0.002 - 0.09 * t, 0], [0, 0, 0.004], 3, 2).done();
}

/** Half the length of a swimmer, for the shader that bends it. */
export const DOLPHIN = 1.32, WHALE = 6.7;

/** A bottlenose dolphin, 2.6 m. */
export function dolphin(fine = 1): BufferGeometry {
  const c = new Clay(fine);
  c.trunk([[1.32, -0.05, 0.016, 0.012, 0.014], [1.28, -0.05, 0.034, 0.024, 0.027], [1.17, -0.042, 0.046, 0.032, 0.038], [1.07, -0.032, 0.058, 0.04, 0.05], [1.01, -0.014, 0.092, 0.084, 0.07], [0.93, 0, 0.13, 0.142, 0.1], [0.8, 0.002, 0.175, 0.192, 0.15], [0.6, 0, 0.22, 0.234, 0.205], [0.32, 0, 0.25, 0.262, 0.246], [0.02, 0, 0.248, 0.264, 0.25], [-0.28, 0.004, 0.212, 0.238, 0.218], [-0.56, 0.01, 0.15, 0.19, 0.162], [-0.8, 0.014, 0.09, 0.138, 0.112], [-1, 0.012, 0.046, 0.086, 0.07], [-1.13, 0.008, 0.026, 0.042, 0.036], [-1.2, 0.004, 0.018, 0.02, 0.018]], 14);
  c.fin((t, s) => [lerp(curve(0.12, -0.12, -0.42, t), curve(-0.32, -0.24, -0.43, t), s), 0.235 + 0.34 * curve(0, 0.64, 1, t), 0], [0, 0, 0.03], 7, 4);
  for (const m of [1, -1]) {
    c.fin((t, s) => [lerp(curve(0.62, 0.54, 0.18, t), curve(0.36, 0.26, 0.16, t), s), -0.11 - 0.24 * t, m * (0.18 + 0.32 * curve(0, 0.6, 1, t))], [0, 0.022, 0], 5, 3);
    c.fin((t, s) => [lerp(curve(-1.02, -1.08, -1.38, t), curve(-1.2, -1.2, -1.39, t), s), 0.004, m * 0.4 * curve(0, 0.62, 1, t)], [0, 0.022, 0], 6, 3);
  }
  return c.done();
}

/** A humpback, 13 m, its fluke 4 m wide. */
export function whale(fine = 1): BufferGeometry {
  const c = new Clay(fine);
  c.trunk([[6.7, -0.4, 0.14, 0.06, 0.12], [6.5, -0.38, 0.52, 0.2, 0.42], [5.9, -0.3, 0.96, 0.44, 0.86], [5, -0.16, 1.3, 0.74, 1.24], [3.6, 0, 1.56, 1.08, 1.6], [2, 0, 1.64, 1.34, 1.7], [0.3, 0, 1.5, 1.42, 1.52], [-1.3, 0, 1.2, 1.28, 1.2], [-2.7, 0, 0.86, 1.04, 0.9], [-3.9, 0, 0.56, 0.78, 0.62], [-4.9, 0, 0.34, 0.54, 0.42], [-5.6, 0, 0.2, 0.32, 0.26], [-6, 0, 0.12, 0.15, 0.13]], 16);
  c.fin((t, s) => [lerp(curve(-1.1, -1.6, -2.25, t), curve(-2.6, -2.45, -2.4, t), s), 1.1 + 0.62 * curve(0, 0.75, 1, t), 0], [0, 0, 0.16], 5, 4);
  for (const m of [1, -1]) {
    c.fin((t, s) => [lerp(curve(3.7, 3, 0.7, t), curve(2.5, 1.7, 0.5, t), s) + 0.07 * Math.sin(t * 22) * (1 - s), -0.75 - 1.1 * t, m * (1.25 + 3.2 * curve(0, 0.6, 1, t))], [0, 0.13, 0], 9, 3);
    c.fin((t, s) => { const front = curve(-5.2, -5.5, -6.8, t), back = -6.1 - 0.95 * Math.sin(Math.PI * 0.62 * t) ** 0.8 + 0.12 * t; return [lerp(front, back, s), 0.1 * t * t, m * 2.05 * curve(0, 0.58, 1, t)]; }, [0, 0.12, 0], 8, 4);
  }
  return c.done();
}
