// A sculptor's table: corners and faces of everything that stands in the sea are
// collected here and leave as one mesh. What the numbers of a corner mean is
// decided by its kind; the shader in paint.ts reads them.

import { BufferAttribute, BufferGeometry } from 'three';

/** What a corner belongs to. */
export const KIND = { ground: 0, plain: 1, leaf: 2, window: 3, bush: 4, lamp: 5, wood: 6, wall: 7, reed: 8, cloth: 9, stone: 10, drift: 11 } as const;
/** Linear red, green, blue and the kind. */
export type Paint = readonly [r: number, g: number, b: number, kind: number];
/** Four free numbers of a corner. Ground: hollow, sand, how far up from the shore, place along the shore (its paint is no colour but where it lies on the beach: metres along the water, metres inland, how much of the beach it is; 2 on a cay, which is one all round). Leaf: how far out, how far across, phase, how much the wind moves it. Window: the sun height at which it is lit. Bush: light of its group, metres across half, its own number (its paint is no colour but how the ground rises there along x and z, and 1 near a beach). Wall: metres along, metres under the roof, how far the roof stands out. Reed: metres along, metres down from the ridge, metres left to the eaves. Cloth: how far down, how far across (over 1.5 a net), phase, how much the wind moves it. Drift: metres along. Stone: its own number; place along the shore when it stands in the water, else 0. */
export type More = readonly [number, number, number, number];
const NONE: More = [0, 0, 0, 0];
export interface P3 { x: number; y: number; z: number }

/** Turns and moves what is added while it is set: a quarter of the way round is yaw PI / 2, from +x to +z. `rise`, `roll`: how the ground climbs under it, metres to a metre along its own x and z. */
export interface Stand { x: number; y: number; z: number; yaw: number; size: number; rise?: number; roll?: number }

export class Shape {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly paint: number[] = []; readonly more: number[] = []; readonly index: number[] = []; /** Faces only seen near by. */ readonly extra: number[] = []; /** New faces are such small things. */ small = false;
  /** Where new corners go. */ stand: Stand | null = null;
  get count(): number { return this.pos.length / 3; }
  /** One corner; gives its number. */
  corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, paint: Paint, more: More = NONE): number {
    const s = this.stand; if (s) { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), k = s.size; y += x * (s.rise ?? 0) + z * (s.roll ?? 0); [x, z] = [(x * c - z * n) * k + s.x, (x * n + z * c) * k + s.z]; y = y * k + s.y; [nx, nz] = [nx * c - nz * n, nx * n + nz * c]; }
    const o = this.count; this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.paint.push(...paint); this.more.push(...more); return o;
  }
  face(a: number, b: number, c: number): void { (this.small ? this.extra : this.index).push(a, b, c); }
  /** A flat four-cornered plate with its own normal; `more` for all four corners or for each. */
  plate(a: P3, b: P3, c: P3, d: P3, paint: Paint, more: More | readonly [More, More, More, More] = NONE): void {
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = d.x - a.x, vy = d.y - a.y, vz = d.z - a.z; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const each = typeof more[0] === 'number' ? null : (more as readonly More[]), o = [a, b, c, d].map((p, k) => this.corner(p.x, p.y, p.z, nx, ny, nz, paint, each ? each[k]! : (more as More))); this.face(o[0]!, o[1]!, o[2]!); this.face(o[0]!, o[2]!, o[3]!);
  }
  /** A box around (x, y, z) with half sizes. */
  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, paint: Paint, more: More = NONE): void {
    const p = (i: number, j: number, k: number): P3 => ({ x: x + i * hx, y: y + j * hy, z: z + k * hz });
    this.plate(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), paint, more); this.plate(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), paint, more); this.plate(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), paint, more);
    this.plate(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), paint, more); this.plate(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), paint, more); this.plate(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), paint, more);
  }
  /** A round body along a line of rings: each ring has a middle, a radius and a paint. `more` may answer for how far along the ring is. */
  tube(rings: readonly { p: P3; r: number; paint: Paint }[], sides: number, more: (share: number) => More = () => NONE, closed = true): void {
    const n = rings.length, from = this.count, up = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < n; i++) {
      const a = rings[Math.max(0, i - 1)]!.p, b = rings[Math.min(n - 1, i + 1)]!.p, { p, r, paint } = rings[i]!; up.x = b.x - a.x; up.y = b.y - a.y; up.z = b.z - a.z; const l = Math.hypot(up.x, up.y, up.z) || 1; up.x /= l; up.y /= l; up.z /= l;
      // two ways across the line, the same for every ring of a mostly upright body
      const s = Math.abs(up.y) > 0.5 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 }, k = s.x * up.x + s.y * up.y; let ex = s.x - k * up.x, ey = s.y - k * up.y, ez = s.z - k * up.z; const e = Math.hypot(ex, ey, ez); ex /= e; ey /= e; ez /= e; const fx = up.y * ez - up.z * ey, fy = up.z * ex - up.x * ez, fz = up.x * ey - up.y * ex, ra = rings[Math.max(0, i - 1)]!.r, rb = rings[Math.min(n - 1, i + 1)]!.r, lean = (ra - rb) / l;
      for (let j = 0; j < sides; j++) { const t = (j / sides) * Math.PI * 2, c = Math.cos(t), q = Math.sin(t), nx = ex * c + fx * q, ny = ey * c + fy * q, nz = ez * c + fz * q, m = 1 / Math.hypot(1, lean); this.corner(p.x + nx * r, p.y + ny * r, p.z + nz * r, (nx + up.x * lean) * m, (ny + up.y * lean) * m, (nz + up.z * lean) * m, paint, more(i / (n - 1))); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = from + i * sides + j, b = from + i * sides + ((j + 1) % sides); this.face(a, b, a + sides); this.face(b, b + sides, a + sides); }
    if (closed && rings[n - 1]!.r > 0.01) { const t = rings[n - 1]!, o = this.corner(t.p.x, t.p.y, t.p.z, up.x, up.y, up.z, t.paint, more(1)); for (let j = 0; j < sides; j++) this.face(from + (n - 1) * sides + j, from + (n - 1) * sides + ((j + 1) % sides), o); }
  }
  /** Smooth normals for the corners from `from` on, out of the faces from `face` on. */
  smooth(from: number, face: number): void {
    const { pos, nor, index } = this; nor.fill(0, from * 3);
    for (let i = face; i < index.length; i += 3) { const a = index[i]! * 3, b = index[i + 1]! * 3, c = index[i + 2]! * 3, ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const o of [a, b, c]) { nor[o] = nor[o]! + nx; nor[o + 1] = nor[o + 1]! + ny; nor[o + 2] = nor[o + 2]! + nz; } }
    for (let o = from * 3; o < nor.length; o += 3) { const l = Math.hypot(nor[o]!, nor[o + 1]!, nor[o + 2]!); if (l < 1e-9) { nor[o + 1] = 1; continue; } /* a summit where rays meet */ nor[o] = nor[o]! / l; nor[o + 1] = nor[o + 1]! / l; nor[o + 2] = nor[o + 2]! / l; }
  }
  /** Places are numbered all the way round a shore (`more[3]`), so a face between the last and the first would hold every one of them: its corners at the start get a twin whose number goes on. `rounds`: where each shore begins and how many places it has. To be called when the normals are done. */
  unwrap(faces: number[], rounds: readonly { from: number; long: number }[]): void {
    const { pos, nor, paint, more } = this, twins = new Map<number, number>(), at = (v: number): number => more[v * 4 + 3]!;
    for (let i = 0; i < faces.length; i += 3) {
      const most = Math.max(at(faces[i]!), at(faces[i + 1]!), at(faces[i + 2]!)), r = rounds.find((q) => most >= q.from && most <= q.from + q.long); if (!r) continue;
      for (let k = i; k < i + 3; k++) {
        const v = faces[k]!; if (at(v) < r.from || most - at(v) < r.long / 2) continue; let t = twins.get(v);
        if (t === undefined) { t = this.count; twins.set(v, t); for (const [list, n] of [[pos, 3], [nor, 3], [paint, 4], [more, 4]] as const) for (let o = 0; o < n; o++) list.push(list[v * n + o]!); more[t * 4 + 3] = Math.min(at(v) + r.long, r.from + r.long); } faces[k] = t;
      }
    }
  }
  /** The finished mesh. */
  geometry(): BufferGeometry {
    const g = new BufferGeometry(), put = (name: string, v: number[], n: number): void => { g.setAttribute(name, new BufferAttribute(new Float32Array(v), n)); }; put('position', this.pos, 3); put('normal', this.nor, 3); put('aPaint', this.paint, 4); put('aMore', this.more, 4);
    g.setIndex(new BufferAttribute(this.count > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index), 1)); g.computeBoundingSphere(); return g;
  }
}
