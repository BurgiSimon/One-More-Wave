// Starts a wave where a line of swell meets a reef, runs its curls along the
// edges, and lets it die in the deep water behind.

import ride from '../../data/ride.json' with { type: 'json' };
import { clamp, damp, smooth } from '../core/math.ts';
import { hash2 } from '../core/rng.ts';
import type { Edge, Reef } from './reef.ts';
import { CELERITY, GAP, type Break, type Sea } from './sea.ts';

/** Metres of ground: before the tip, after the end of an edge, and until the foam is gone. */
export const LEAD_IN = 62, FADE = 46, LINGER = 150;
/** The most a curl changes its pace for the rider. */
const KIND = ride.kind;

/** A giant announces itself: its hill stands up over a longer way, and it needs longer to lie down. */
export const leadOf = (r: Reef): number => (r.deep ? 150 : LEAD_IN), fadeOf = (r: Reef): number => (r.deep ? 90 : FADE);
export class Breaks {
  /** Does line k break on this reef? Outer reefs wait for a tall line, and what lies in the lane of a giant is swallowed by it. */
  brings(r: Reef, k: number, all: readonly Reef[]): boolean { const tall = this.sea.tallness(k); if (r.deep) return tall >= r.deep; for (const g of all) if (g.deep && tall >= g.deep && this.swallows(g, r)) return false; return true; }
  private readonly pairs = new Map<string, boolean>();
  private swallows(g: Reef, r: Reef): boolean {
    const key = `${g.id}:${r.id}:${Math.round(g.x - r.x)}:${Math.round(g.z - r.z)}`, known = this.pairs.get(key); if (known !== undefined) return known; const { sea } = this, ahead = g.z - sea.delay(g.x, g.z) - (r.z - sea.delay(r.x, r.z)); let hit = false;
    for (let q = 0; q <= longest(r) && !hit; q += 7) { const p = q + ahead; if (p < -40 || p > longest(g) + 40) continue; const a = clamp(p, 0, longest(g)), gl = g.x - (g.left?.offset(a) ?? 0) - 70, gr = g.x + (g.right?.offset(a) ?? 0) + 70; hit = r.x - (r.left?.offset(q) ?? 0) < gr && r.x + (r.right?.offset(q) ?? 0) > gl; }
    this.pairs.set(key, hit); return hit;
  }
  /** The wave somebody is riding, and which of its curls. */
  ridden: Break | null = null; riddenSide = 1; riderX = 0;
  /** Where that wave likes to have them, metres ahead of the curl. */
  comfort = 8;
  private readonly sea: Sea;
  constructor(sea: Sea) { this.sea = sea; }

  step(dt: number, reefs: readonly Reef[]): void {
    const { sea } = this, live = sea.breaks;
    for (const r of reefs) {
      const run = longest(r), hold = sea.delay(r.x, r.z);
      // every line whose crest is between the lead-in and the end of the foam
      const LEAD_IN = leadOf(r), FADE = fadeOf(r), k0 = Math.ceil((r.z - run - FADE - LINGER - hold + CELERITY * sea.t) / GAP), k1 = Math.floor((r.z + LEAD_IN - hold + CELERITY * sea.t) / GAP);
      for (let k = k0; k <= k1; k++) if (!live.some((b) => b.reef === r && b.line === k) && this.brings(r, k, reefs)) live.push(this.start(r, k));
    }
    for (let i = live.length - 1; i >= 0; i--) { const b = live[i]!; this.move(b, dt); if (Math.max(b.zetaL, b.zetaR) > longest(b.reef) + fadeOf(b.reef) + LINGER || !reefs.includes(b.reef)) live.splice(i, 1); }
    sea.recount();
  }

  private start(r: Reef, k: number): Break {
    // sets: every wave its own size
    const b: Break = { reef: r, line: k, xl: r.x, xr: r.x, vl: 0, vr: 0, zetaL: 0, zetaR: 0, powerL: 0, powerR: 0, born: false, set: r.size * (r.deep ? 0.96 + 0.08 * hash2(k, r.id, 3) : (1 + (r.swing ?? 0) * (this.sea.tallness(k) - 1)) * (0.94 + 0.12 * hash2(k, r.id, 3))), size: 1, sizeL: 1, sizeR: 1, hollowL: 0, hollowR: 0, leadL: 0, leadR: 0, last: 1 };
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
    const r = b.reef, run = longest(r), zr = this.sea.travel(r, b.line), zl = zr;
    const FADE = fadeOf(r), lead = leadOf(r); b.last = 1 - smooth(run + FADE, run + FADE + LINGER, zr); b.zetaR = zr; b.zetaL = zl; if (zr > 0) b.born = true;
    b.powerR = power(zr, r.right?.run ?? run, lead, FADE); b.powerL = power(zl, r.left?.run ?? run, lead, FADE);
    const xr = r.x + (r.right ? r.right.offset(clamp(zr, 0, r.right.run)) + b.leadR : 0), xl = r.x - (r.left ? r.left.offset(clamp(zl, 0, r.left.run)) + b.leadL : 0);
    if (dt > 0) { b.vr = damp(b.vr, Math.max(0, (xr - b.xr) / dt), 6, dt); b.vl = damp(b.vl, Math.max(0, (b.xl - xl) / dt), 6, dt); }
    b.xr = xr; b.xl = xl; b.hollowR = hollowness(r.right, zr); b.hollowL = hollowness(r.left, zl);
    const el = r.left ?? r.right, er = r.right ?? r.left; b.sizeL = b.set * (el ? el.size(clamp(zl, 0, el.run)) : 1); b.sizeR = b.set * (er ? er.size(clamp(zr, 0, er.run)) : 1); b.size = Math.max(b.sizeL, b.sizeR);
  }
}
const longest = (r: Reef): number => Math.max(r.right?.run ?? 0, r.left?.run ?? 0);
const power = (zeta: number, run: number, lead: number, fade: number): number => Math.min(smooth(-lead, 4, zeta), 1 - smooth(run - 6, run + fade, zeta));
const hollowness = (e: Edge | null, zeta: number): number => (e ? e.hollow(clamp(zeta, 0, e.run)) * (1 - smooth(e.run - 40, e.run - 6, zeta)) : 0);
