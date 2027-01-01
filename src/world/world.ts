// The whole place: the sea, the ground that shapes it, and what stands in it.
// The sea is endless because it repeats; everything here answers for any (x, z).

import { clamp, smooth } from '../core/math.ts';
import { Breaks } from '../sea/breaks.ts';
import { shortest, SIZE } from '../sea/field.ts';
import { Ground } from '../sea/ground.ts';
import type { Reef } from '../sea/reef.ts';
import { CELERITY, GAP, Sea } from '../sea/sea.ts';
import type { Around, Board, Float } from '../ride/board.ts';
import type { Beach, Layout } from './layout.ts';
import { away, heightOf, rockOf, SAND_SIDE, softAt } from './terrain.ts';

/** How far from her waves are kept alive, metres. */
const ALIVE = 1150;
/** Nobody is led to a wave further away than this, seconds. */ const NEXT = 30;

export class World implements Around {
  readonly sea: Sea; readonly breaks: Breaks; readonly ground: Ground; readonly layout: Layout;
  /** Copies of the reefs around her: the sea repeats, a wave does not know that. */
  reefs: Reef[] = []; /** What floats in her way: the buoys, and the boats, which write here where they are. */ readonly floats: Float[]; private readonly copies = new Map<string, Reef>(); private cx = NaN; private cz = NaN;
  constructor(layout: Layout, seed = 7) {
    this.layout = layout; this.floats = layout.buoys.map((b) => ({ x: b.x, z: b.z, r: 1, hit: 0, hx: 0, hz: 0 })); this.ground = new Ground(layout.reefs, layout.islands.map((i) => ({ x: i.x, z: i.z, rx: i.rx, rz: i.rz, away: (x, z) => away(i, x, z), high: (x, z) => heightOf(i, x, z), soft: (x, z) => softAt(i, x, z), cove: i.beach && { x: i.beach.x + 12 * Math.cos(i.beach.yaw), z: i.beach.z + 12 * Math.sin(i.beach.yaw) } }))); this.sea = new Sea(seed); this.sea.set = layout.set ?? [1]; this.breaks = new Breaks(this.sea); this.sea.lie(this.ground.held, this.ground.tall);
  }
  /** Chooses the copies near (x, z). */
  settle(x: number, z: number): void {
    if (Math.hypot(x - this.cx, z - this.cz) < 90) return; this.cx = x; this.cz = z; const out: Reef[] = [];
    for (const r of this.layout.reefs) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const rx = x + shortest(r.x - x) + i * SIZE, rz = z + shortest(r.z - z) + j * SIZE; if (Math.abs(rx - x) > ALIVE || rz - z > ALIVE || rz - z < -ALIVE) continue;
      const key = `${r.id}:${Math.round((rx - r.x) / SIZE)}:${Math.round((rz - r.z) / SIZE)}`; let c = this.copies.get(key); if (!c) { c = { ...r, x: r.x + Math.round((rx - r.x) / SIZE) * SIZE, z: r.z + Math.round((rz - r.z) / SIZE) * SIZE }; this.copies.set(key, c); } out.push(c);
    }
    this.reefs = out;
  }
  /** Moves the water by `h` seconds; her wave listens to her. */
  step(h: number, b: Board | null): void {
    if (b) { const w = b.wants; this.breaks.ridden = w.riding ? b.o.st.brk : null; this.breaks.riddenSide = b.side; this.breaks.riderX = b.x; this.breaks.comfort = w.comfort; } this.sea.t += h; this.breaks.step(h, this.reefs);
  }
  /** Height of the ground above the water at rest, metres; negative under water, -20 away from every island. */
  land(x: number, z: number): number { let h = -20; for (const i of this.layout.islands) h = Math.max(h, heightOf(i, x, z)); return h; }
  /** The beach she is on or in front of, within `reach` metres of its edge. */
  beach(x: number, z: number, reach = 12): Beach | null { for (const b of this.layout.beaches) { const dx = shortest(x - b.x), dz = shortest(z - b.z), out = dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw), along = -dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw); if (Math.abs(along) < b.wide / 2 + SAND_SIDE && out < reach && out > -30) return b; } return null; }
  /** The soonest place somebody at (x, z) can meet a breaking wave with no land in the way: where, in how many seconds, and which way it runs. `but`: a reef to leave out. `long`: seconds somebody would wait longer for a wave that still runs 200 m. `least`: no sooner than so many seconds, and only from in front: whoever is behind a crest runs after it for ever. */
  meet(x: number, z: number, speed = 8.5, most = 45, but: readonly Reef[] | null = null, long = 0, giants = false, least = -1): { x: number; z: number; t: number; side: number; reef: Reef } | null {
    let best: { x: number; z: number; t: number; side: number; reef: Reef } | null = null, cheap = Infinity; const { sea } = this, floor = clamp(this.land(x, z), -3, -0.5);
    for (const r of this.reefs) {
      if ((r.deep && !giants) || but?.includes(r)) continue; const held = sea.delay(r.x, r.z), crest = r.z - held + CELERITY * sea.t, k1 = Math.ceil(crest / GAP) + 3, k0 = Math.floor((crest - Math.max(r.right?.run ?? 0, r.left?.run ?? 0)) / GAP);
      for (let k = k0; k <= k1; k++) if (this.breaks.brings(r, k, this.reefs) && (least < 0 || sea.crestZ(k, x) > z + 6)) for (const side of [1, -1]) {
        const e = side > 0 ? r.right : r.left; if (!e) continue; const zeta = crest - k * GAP; // metres past the tip now; negative: still coming
        for (let t = Math.max(0, least, -zeta / CELERITY); t < Math.min(most, cheap); t += 0.5) { const q = zeta + t * CELERITY; if (q > e.run - 56) break; const px = r.x + side * (e.offset(q) + 14), flat = r.z - q - held, pz = flat + sea.delay(px, flat + held) - 5; if (Math.hypot(px - x, pz - z) <= speed * t + 6) { const cost = t + long * (1 - Math.min(1, (e.run - q) / 200)); if (cost >= cheap) break; if (!this.clear(x, z, px, pz, floor)) { t += 1.5; continue; } cheap = cost; best = { x: px, z: pz, t, side, reef: r }; break; } }
      }
    }
    return best;
  }
  /** Where somebody gliding from (x, z) meets the next ordinary wave from in front, between `least` and `most` seconds from now; false when there is none. */
  next(x: number, z: number, least: number, out: { x: number; z: number }, most = NEXT): boolean {
    const m = this.meet(x, z, 8.5, most, null, 0, false, least); if (!m) return false; out.x = m.x; out.z = m.z; return true;
  }
  /** Where she is put to sea again off a beach, seen from (x, z): `near` to `far` metres from the sand, nose at the place where a breaking wave with a long way to go meets her, in `soon` seconds or little more. Without a wave: straight out. */
  afresh(b: Beach, x: number, z: number, near: number, far: number, soon: number): { x: number; z: number; yaw: number } {
    const bx = x + shortest(b.x - x), bz = z + shortest(b.z - z), rock = { d: 99, x: 0, z: 0 }; let best = { x: bx + Math.cos(b.yaw) * near, z: bz + Math.sin(b.yaw) * near, yaw: b.yaw }, cheap = Infinity; this.settle(bx, bz);
    for (let d = near; d <= far; d += 40) for (let a = -5; a <= 5; a++) {
      const w = b.yaw + a * 0.26, px = bx + Math.cos(w) * d, pz = bz + Math.sin(w) * d; if (this.land(px, pz) > -1.5) continue; this.rock(px, pz, rock); if (rock.d < 20) continue;
      const m = this.meet(px, pz, 7.5, Math.min(30, cheap), null, 30, false, soon); if (!m || m.reef.z - m.z < 30) continue; // where a wave only begins to break she is over it before it has her
      const e = (m.side > 0 ? m.reef.right : m.reef.left)!, cost = m.t + 8 * (1 - Math.min(1, (e.run - m.reef.z + m.z) / 200)); if (cost < cheap) { cheap = cost; best = { x: px, z: pz, yaw: Math.atan2(m.z - pz, m.x - px) }; }
    }
    return best;
  }
  /** Open water all the way: no ground higher than `floor`, looked at often enough that no rock of The Eye slips through. */ private clear(x: number, z: number, toX: number, toZ: number, floor: number): boolean { const n = Math.max(6, Math.ceil(Math.hypot(toX - x, toZ - z) / 20)); for (let i = 1; i <= n; i++) if (this.land(x + ((toX - x) * i) / n, z + ((toZ - z) * i) / n) > floor) return false; return true; }
  rock(x: number, z: number, out: { d: number; x: number; z: number; soft?: boolean }): void {
    out.d = 99; out.soft = false; for (const i of this.layout.islands) rockOf(i, x, z, out); for (const r of this.layout.rocks) { let dx = shortest(x - r.x), dz = shortest(z - r.z); if (Math.abs(dx) > 260 || Math.abs(dz) > 260) continue; if (r.ax || r.az) { const l = r.ax * r.ax + r.az * r.az, t = Math.max(-1, Math.min(1, (dx * r.ax + dz * r.az) / l)); dx -= t * r.ax; dz -= t * r.az; } const l = Math.hypot(dx, dz) || 1, d = l - r.r; if (d < out.d) { out.d = d; out.x = dx / l; out.z = dz / l; out.soft = r.ax !== 0 || r.az !== 0; /* a jetty is wood */ } }
  }
  /** Something more that floats, `r` metres round. Whoever moves it writes its place. */
  launch(x: number, z: number, r: number): Float { const f: Float = { x, z, r, hit: 0, hx: 0, hz: 0 }; this.floats.push(f); return f; }
  /** The nearest thing afloat whose rim is within `reach` metres of (x, z), and the way to its middle. */
  float(x: number, z: number, reach: number, to: { x: number; z: number }): Float | null {
    let best: Float | null = null, least = reach; for (const f of this.floats) { const dx = shortest(f.x - x), dz = shortest(f.z - z), d = Math.hypot(dx, dz) - f.r; if (d < least) { least = d; best = f; to.x = dx; to.z = dz; } } return best;
  }
  /** Adds the pull of every rip here. It comes up softly at both ends and at the sides; whom it `holds` it also draws toward its middle. */
  rip(x: number, z: number, out: { x: number; z: number }, holds = false): void {
    for (const r of this.layout.rips) { const n = r.path.length, px = shortest(x - r.path[0]![0]) + r.path[0]![0], pz = shortest(z - r.path[0]![1]) + r.path[0]![1]; let near = r.wide / 2, dx = 0, dz = 0, ix = 0, iz = 0, ends = 0;
      for (let i = 0; i < n - 1; i++) { const [ax, az] = r.path[i]!, [bx, bz] = r.path[i + 1]!, l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, along = (px - ax) * ux + (pz - az) * uz, t = clamp(along, 0, l), d = Math.hypot(px - ax - t * ux, pz - az - t * uz); if (d >= near) continue; near = d; dx = ux; dz = uz; ix = ax + t * ux - px; iz = az + t * uz - pz; ends = (i === 0 ? smooth(-20, 20, along) : 1) * (i === n - 2 ? smooth(l + 20, l - 20, along) : 1); }
      const v = r.speed * ends * smooth(r.wide / 2, r.wide / 2 - 6, near), home = holds ? r.in ?? 0 : 0; out.x += (dx + ix * home) * v; out.z += (dz + iz * home) * v; }
  }
}
