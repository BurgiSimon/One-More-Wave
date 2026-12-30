// Starts a wave where a line of swell meets a reef, runs its curls along the
// edges, and lets it die in the deep water behind.

import ride from '../../data/ride.json' with { type: 'json' };
import { clamp, damp, lerp, smooth } from '../core/math.ts';
import { hash2 } from '../core/rng.ts';
import type { Edge, Reef } from './reef.ts';
import { amount, CELERITY, GAP, type Break, type Sea } from './sea.ts';

/** Metres of ground: before the tip, after the end of an edge, and until the foam is gone. */
export const LEAD_IN = 62, HILL = 250, FADE = 46, LINGER = 150;
/** The most a curl changes its pace for the rider. */
const KIND = ride.kind;
/** A giant needs more way to stand up and to lie down: it moves 20 m of water. */
const lead = (r: Reef): number => LEAD_IN * (r.deep ? 2.4 : 1), /** From where its hill is seen: it stands long before it breaks, or nobody could get there. */ rise = (r: Reef): number => (r.deep ? HILL : lead(r)), fade = (r: Reef): number => FADE * (r.deep ? 2 : 1);

export class Breaks {
  /** The wave somebody is riding, and which of its curls. */
  ridden: Break | null = null; riddenSide = 1; riderX = 0;
  /** Where that wave likes to have them, metres ahead of the curl. */
  comfort = 8;
  private readonly sea: Sea;
  constructor(sea: Sea) { this.sea = sea; }

  /** Does line k break on this reef? Outer reefs wait for a tall line. What lies in the lane of a giant is swallowed by it, and on the lines before and after it the water beside a giant is flat: nothing breaks there either. */
  brings(r: Reef, k: number, all: readonly Reef[]): boolean { const tall = (n: number): number => this.sea.tallness(n); if (r.deep) return tall(k) >= r.deep; for (const g of all) if (g.deep) for (let j = -1; j <= 1; j++) if (tall(k - j) >= g.deep && this.swallows(g, r, j)) return false; return true; }
  private readonly pairs = new Map<number, boolean>();
  /** Would the giant of `g`, `j` lines ahead of a wave on `r`, lie in its way? On the same line it swallows what comes onto its shoulder; on the lines beside it the water is flat wherever it stands taller than 2.3. */
  private swallows(g: Reef, r: Reef, j: number): boolean {
    const key = (((g.id * 64 + r.id) * 3 + j + 1) * 8192 + Math.round(g.x - r.x) + 4096) * 8192 + Math.round(g.z - r.z) + 4096 /* a number: asked in every picture, and text would be garbage */, known = this.pairs.get(key); if (known !== undefined) return known; const { sea } = this, ahead = g.z - sea.delay(g.x, g.z) - (r.z - sea.delay(r.x, r.z)) + j * GAP, b = blank(g, 0, 1); let hit = false;
    for (let q = -20; q <= longest(r) - 20 && !hit; q += 7) { const p = q + ahead; if (p < -rise(g) || p > longest(g) + fade(g) + LINGER) continue; pose(b, p, p); const xl = r.x - (r.left?.offset(Math.max(0, q)) ?? 0), xr = r.x + (r.right?.offset(Math.max(0, q)) ?? 0);
      hit = [r.left ? xl - 12 : xr + 12, r.right ? xr + 12 : xl - 12].some((x) => amount(b, x) > (j ? 2.3 : 0.7)) || (j === 0 && p > -40 && p < longest(g) + 40 && xl < b.xr + 70 && xr > b.xl - 70); }
    this.pairs.set(key, hit); return hit;
  }

  step(dt: number, reefs: readonly Reef[]): void {
    const { sea } = this, live = sea.breaks;
    for (const r of reefs) {
      const run = longest(r), hold = sea.delay(r.x, r.z);
      // every line whose crest is between the lead-in and the end of the foam
      const k0 = Math.ceil((r.z - run - fade(r) - LINGER - hold + CELERITY * sea.t) / GAP), k1 = Math.floor((r.z + rise(r) - hold + CELERITY * sea.t) / GAP);
      for (let k = k0; k <= k1; k++) if (!runs(live, r, k) && this.brings(r, k, reefs)) live.push(this.start(r, k));
    }
    for (let i = live.length - 1; i >= 0; i--) { const b = live[i]!; this.move(b, dt); if (Math.max(b.zetaL, b.zetaR) > longest(b.reef) + fade(b.reef) + LINGER || !reefs.includes(b.reef)) live.splice(i, 1); }
    sea.recount();
  }

  private start(r: Reef, k: number): Break {
    // sets: every wave its own size
    const b = blank(r, k, r.size * (r.deep ? 0.97 + 0.05 * hash2(k, r.id, 3) : (1 + (r.swing ?? 0) * (this.sea.tallness(k) - 1)) * (0.94 + 0.12 * hash2(k, r.id, 3))));
    for (let i = 0; i < 6; i++) this.move(b, 0); // a wave that is already halfway along its reef finds its curl
    return b;
  }

  private move(b: Break, dt: number): void {
    if (dt > 0 && this.ridden === b) { // the wave being ridden waits a little, or hurries
      const right = this.riddenSide > 0, e = (right ? this.riderX - b.xr : b.xl - this.riderX) - this.comfort, g = Math.max(1, right ? b.sizeR : b.sizeL); // 6 m before a small wave, 24 before a giant
      const pull = e > 0 ? clamp((e / g - 6) * 0.02, 0, KIND) : clamp((e / g) * 0.05, -KIND, 0);
      if (right) b.leadR += pull * b.vr * dt; else b.leadL += pull * b.vl * dt;
    }
    // how far the line has come since it met the tip. The curl follows this and not the crest where it stands: out on the shoulder the line runs ahead, and the curl would race
    const z = this.sea.travel(b.reef, b.line), l = b.xl, r = b.xr; pose(b, z, z);
    if (dt > 0) { b.vr = damp(b.vr, Math.max(0, (b.xr - r) / dt), 6, dt); b.vl = damp(b.vl, Math.max(0, (l - b.xl) / dt), 6, dt); }
  }
}
const longest = (r: Reef): number => Math.max(r.right?.run ?? 0, r.left?.run ?? 0);
const power = (zeta: number, run: number, r: Reef): number => Math.min(smooth(-lead(r), 4, zeta), 1 - smooth(run - 6, run + fade(r), zeta));
const hollowness = (e: Edge | null, zeta: number): number => (e ? e.hollow(clamp(zeta, 0, e.run)) * (1 - smooth(e.run - 40, e.run - 6, zeta)) : 0);

/** Is this reef's wave on line k in the list already? */
const runs = (live: readonly Break[], r: Reef, k: number): boolean => { for (const b of live) if (b.reef === r && b.line === k) return true; return false; };
const blank = (r: Reef, k: number, set: number): Break => ({ reef: r, line: k, xl: r.x, xr: r.x, vl: 0, vr: 0, zetaL: 0, zetaR: 0, powerL: 0, powerR: 0, hill: 0, born: false, set, size: 1, sizeL: 1, sizeR: 1, hollowL: 0, hollowR: 0, leadL: 0, leadR: 0, last: 1 });
/** Puts a wave where its line has come `zl` and `zr` metres past the tip. */
function pose(b: Break, zl: number, zr: number): void {
  const r = b.reef, run = longest(r);
  b.last = 1 - smooth(run + fade(r), run + fade(r) + LINGER, zr); b.zetaR = zr; b.zetaL = zl; if (zr > 0) b.born = true;
  b.powerR = power(zr, r.right?.run ?? run, r); b.powerL = power(zl, r.left?.run ?? run, r);
  b.hill = r.deep && zr < 4 ? smooth(-HILL, -HILL * 0.45, zr) : 0;
  b.xr = r.x + (r.right ? r.right.offset(clamp(zr, 0, r.right.run)) + b.leadR : 0); b.xl = r.x - (r.left ? r.left.offset(clamp(zl, 0, r.left.run)) + b.leadL : 0); b.hollowR = hollowness(r.right, zr); b.hollowL = hollowness(r.left, zl);
  const el = r.left ?? r.right, er = r.right ?? r.left; b.sizeL = b.set * (el ? el.size(clamp(zl, 0, el.run)) : 1); b.sizeR = b.set * (er ? er.size(clamp(zr, 0, er.run)) : 1);
  if (r.deep) { const lies = 1 - smooth(60, 190, b.xr - b.xl); if (!r.left) b.sizeL = lerp(Math.min(1, b.sizeL), b.sizeL, lies); if (!r.right) b.sizeR = lerp(Math.min(1, b.sizeR), b.sizeR, lies); } // where a giant began it lies down again: only what runs is tall
  b.size = Math.max(b.sizeL, b.sizeR);
}
