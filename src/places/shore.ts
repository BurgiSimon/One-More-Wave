// Where the sea meets something: foam and surge along every shore as the lines of
// swell come in, a splash up the cliff now and then, and the rips, which foam
// draws as lanes that run out to sea.

import data from '../../data/places.json' with { type: 'json' };
import { clamp01, mod, smooth } from '../core/math.ts';
import { between, makeRng, noise1 } from '../core/rng.ts';
import type { Moment } from '../game/moment.ts';
import { shortest } from '../sea/field.ts';
import { works } from '../sea/runup.ts';
import { CELERITY, GAP, type Sea } from '../sea/sea.ts';
import type { Rip } from '../world/layout.ts';
import type { Island } from '../world/terrain.ts';
import type { Shore } from './land.ts';
import { JETTY, postsAt } from './made.ts';

const S = data.shore, R = data.rips, J = data.jetty, p0 = { x: 0, y: 0, z: 0 };
/** Metres the nearest line of swell still has to come to (x, z); negative: it has just passed. */
export const comes = (sea: Sea, x: number, z: number): number => { const v = mod(z - sea.delay(x, z) + CELERITY * sea.t, GAP); return v > GAP / 2 ? GAP - v : -v; };
export { works };

/** The shore of one island: how high the water stands along it, and what it throws. */
export class Surf {
  /** Height of the water at each place of the shore; the paint of the rock reads it. */ readonly level: Float32Array; private readonly isle: Island; private readonly spots: readonly Shore[]; private readonly rng; private turn = 0; private readonly wet: Float32Array; private pause = 1;
  constructor(isle: Island, spots: readonly Shore[], level: Float32Array, seed: number) { this.isle = isle; this.spots = spots; this.level = level; this.wet = new Float32Array(spots.length); this.rng = makeRng(seed * 53 + isle.id); }
  /** `x`, `z`: the copy of the island that is in the picture. `room` is how many marks may be left; gives back how many were. */
  update(m: Moment, x: number, z: number, room: number): number {
    const { spots, level, wet, rng } = this, e = m.lens.eye, far = Math.hypot(x - e.x, z - e.z) - Math.max(this.isle.rx, this.isle.rz); if (far > S.seen) return 0; const n = spots.length, sea = m.sea, calm = m.settings.now.lens === 'calm'; let left = 0; this.pause -= m.dt;
    // a third of the places each picture; the paint does not mind
    this.turn = (this.turn + 1) % 3; for (let k = this.turn; k < n; k += 3) { const p = spots[k]!; sea.point(x + p.x + p.nx * 1.5, z + p.z + p.nz * 1.5, p0); const goal = p0.y * (0.55 + 0.6 * works(sea, x + p.x, z + p.z, p.nz)); level[k] = level[k]! + (goal - level[k]!) * Math.min(1, m.dt * 21); }
    const b = m.board.p; for (let k = 0; k < n; k++) {
      const p = spots[k]!; if (!p.long) continue; const wx = x + p.x + p.nx * 2, wz = z + p.z + p.nz * 2; if (Math.abs(wx - b.x) > S.foam || Math.abs(wz - b.z) > S.foam) continue; const w = works(sea, wx, wz, p.nz), way = comes(sea, wx, wz), hit = way < 0 && way > -13, tangent = Math.atan2(p.nx, -p.nz);
      // when a line arrives the whole stretch turns white, further out than usual; in between it only seethes
      wet[k] = wet[k]! + m.dt * (hit ? 9 * w : S.between * (0.25 + w)); while (wet[k]! > 1 && left < room) { wet[k] = wet[k]! - 1; const along = between(rng, -0.55, 0.55) * p.long, off = hit ? between(rng, -1, 1.5 + 4.5 * w) : between(rng, -1.5, 1.2), size = hit ? between(rng, 1.4, 3.4) : between(rng, 0.7, 1.7); m.mark(wx - p.nz * along + p.nx * off, wz + p.nx * along + p.nz * off, size * 1.7, size * (p.sand ? 1 : 0.7), tangent + between(rng, -0.25, 0.25), hit ? 0.30 + 0.45 * w : 0.16 + 0.22 * w, 0.35, 0.3 * w); left++; }
      if (hit && this.pause <= 0 && !p.sand && w > 0.45 && way > -6 && rng() < m.dt * 2.6 * w) { const d = Math.hypot(wx - e.x, wz - e.z); if (d < S.splash) { this.pause = between(rng, 0.5, 1.6) * (calm ? 2 : 1); const big = w * between(rng, 0.55, 1); m.splashes.push({ x: wx - p.nx * 1.2, y: Math.max(0.2, level[k]!), z: wz - p.nz * 1.2, size: 1.6 + 3.4 * big, up: 4.5 + 6.5 * big, vx: p.nx * 1.2, vz: p.nz * 1.2, mist: 0.45 }); if (d < 120) m.heard.push({ what: 'splash', x: wx, y: 0, z: wz, strength: 0.25 + 0.35 * big }); } }
    } return left;
  }
}

/** The posts of a jetty from (x, z), `long` metres toward +z when `way` is 1: the sea breaks a little round each of them near by, so they stand in the water and not on it. */
export class Piles {
  private readonly at: { readonly x: number; readonly z: number }[]; private wait = 0;
  constructor(x: number, z: number, long: number, way: number) { this.at = postsAt(long).flatMap((d) => [-1, 1].map((k) => ({ x: x + k * JETTY, z: z + way * d }))); }
  update(m: Moment): void {
    this.wait -= m.dt; if (this.wait > 0) return; this.wait = J.every; const e = m.lens.eye; for (const p of this.at) { const x = e.x + shortest(p.x - e.x), z = e.z + shortest(p.z - e.z); if (Math.abs(x - e.x) > J.lap || Math.abs(z - e.z) > J.lap) continue; m.sea.point(x, z, p0); /* foam is kept where the water is at rest */ m.mark(2 * x - p0.x, 2 * z - p0.z, J.ring, J.ring * 0.8, 0, J.foam, 0.04, 0.05); }
  }
}

interface Fleck { /** Metres down the lane, and to the right of its middle. */ s: number; c: number; /** Metres until it leaves its next mark. */ todo: number; big: number; readonly id: number }
/** The foam of a rip: a broken line along either edge of the dark lane (gfx/water.ts paints that), and a few flecks between them, all drawing out to sea. Nothing pale in the lane itself. */
export class Lane {
  private readonly rip: Rip; private readonly long: number[] = []; private readonly all: number; private readonly flecks: Fleck[] = []; private readonly rng; private readonly o = { x: 0, z: 0, a: 0 };
  constructor(r: Rip, k: number, seed: number) {
    this.rip = r; this.rng = makeRng(seed * 19 + k * 7 + 1); for (let i = 0; i < r.path.length - 1; i++) this.long.push(Math.hypot(r.path[i + 1]![0] - r.path[i]![0], r.path[i + 1]![1] - r.path[i]![1])); this.all = this.long.reduce((a, b) => a + b, 0);
    for (let i = 0; i < R.flecks; i++) { const f = { s: 0, c: 0, todo: 0, big: 1, id: i }; this.fresh(f, this.rng() * this.all); this.flecks.push(f); }
  }
  private fresh(f: Fleck, s: number): void { const { rng } = this, edge = rng() < R.edge; f.s = s; f.c = (edge ? (rng() < 0.5 ? -1 : 1) * between(rng, 0.94, 1.1) : between(rng, -0.7, 0.7)) * (this.rip.wide / 2); f.todo = rng() * R.step; f.big = edge ? between(rng, 0.8, 1.3) : between(rng, 0.35, 0.6); }
  /** The place `s` metres down the lane and `c` to its right, and which way it runs there. */
  place(s: number, c: number, o: { x: number; z: number; a: number }): typeof o { const { path } = this.rip; let k = 0; while (k < this.long.length - 1 && s > this.long[k]!) { s -= this.long[k]!; k++; } const [ax, az] = path[k]!, [bx, bz] = path[k + 1]!, l = this.long[k]!, ux = (bx - ax) / l, uz = (bz - az) / l; o.x = ax + ux * s - uz * c; o.z = az + uz * s + ux * c; o.a = Math.atan2(uz, ux); return o; }
  update(m: Moment): void {
    const { rip: { path, speed }, all, rng, o } = this, b = m.board.p; let near = 1e9, here = 0; for (let i = 0, gone = 0; i < path.length - 1; gone += this.long[i++]!) { const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!, ux = bx - ax, uz = bz - az, px = shortest(b.x - ax), pz = shortest(b.z - az), t = clamp01((px * ux + pz * uz) / (ux * ux + uz * uz)), d = Math.hypot(px - t * ux, pz - t * uz); if (d < near) { near = d; here = gone + t * this.long[i]!; } } if (near > R.seen) return;
    const from = Math.max(0, here - R.reach), to = Math.min(all, here + R.reach); // foam only where somebody can see it
    for (const f of this.flecks) {
      if (f.s < from || f.s > to) this.fresh(f, between(rng, from, to)); const ends = smooth(0, 30, f.s) * smooth(0, 40, all - f.s), d = (speed * (0.3 + 0.7 * ends) + 0.2) * m.dt; f.s += d; f.todo -= d; if (f.todo > 0) continue; f.todo += R.step * between(rng, 0.7, 1.5);
      // it wanders, tears off and begins again: never a drawn line
      const torn = smooth(0.08, 0.5, noise1(f.s * 0.17 + f.id * 3.1, 77)); if (torn < 0.05) continue; this.place(f.s, f.c + 1.1 * Math.sin(f.s * 0.17 + f.id * 2.4) + 0.5 * Math.sin(f.s * 0.43 + f.id), o); const x = b.x + shortest(o.x - b.x), z = b.z + shortest(o.z - b.z); if (Math.abs(x - b.x) > 155 || Math.abs(z - b.z) > 155) continue;
      m.mark(x, z, between(rng, 1.1, 2.4) * f.big, between(rng, 0.4, 0.95) * f.big, o.a + between(rng, -0.4, 0.4), 0.85 * ends * f.big * torn, 0, 0.12 * ends);
    }
  }
}
