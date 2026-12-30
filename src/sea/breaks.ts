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

export class Breaks {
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
      const k0 = Math.ceil((r.z - run - FADE - LINGER - hold + CELERITY * sea.t) / GAP), k1 = Math.floor((r.z + LEAD_IN - hold + CELERITY * sea.t) / GAP);
      for (let k = k0; k <= k1; k++) if (!live.some((b) => b.reef === r && b.line === k)) live.push(this.start(r, k));
    }
    for (let i = live.length - 1; i >= 0; i--) { const b = live[i]!; this.move(b, dt); if (Math.max(b.zetaL, b.zetaR) > longest(b.reef) + FADE + LINGER || !reefs.includes(b.reef)) live.splice(i, 1); }
    sea.recount();
  }

  private start(r: Reef, k: number): Break {
    // sets: every wave its own size
    const b: Break = { reef: r, line: k, xl: r.x, xr: r.x, vl: 0, vr: 0, zetaL: 0, zetaR: 0, powerL: 0, powerR: 0, born: false, set: r.size * (0.86 + 0.26 * hash2(k, r.id, 3)), size: 1, sizeL: 1, sizeR: 1, hollowL: 0, hollowR: 0, leadL: 0, leadR: 0, last: 1 };
    for (let i = 0; i < 6; i++) this.move(b, 0); // a wave that is already halfway along its reef finds its curl
    return b;
  }

  private move(b: Break, dt: number): void {
    if (dt > 0 && this.ridden === b) { // the wave being ridden waits a little, or hurries
      const right = this.riddenSide > 0, e = (right ? this.riderX - b.xr : b.xl - this.riderX) - this.comfort;
      const pull = e > 0 ? clamp((e - 6) * 0.02, 0, KIND) : clamp((e + 2) * 0.03, -KIND, 0);
      if (right) b.leadR += pull * b.vr * dt; else b.leadL += pull * b.vl * dt;
    }
    // how far the line has come since it met the tip. The curl follows this and not the crest where it stands: out on the shoulder the line runs ahead, and the curl would race
    const r = b.reef, run = longest(r), zr = this.sea.travel(r, b.line), zl = zr;
    b.last = 1 - smooth(run + FADE, run + FADE + LINGER, zr); b.zetaR = zr; b.zetaL = zl; if (zr > 0) b.born = true;
    b.powerR = power(zr, r.right?.run ?? run); b.powerL = power(zl, r.left?.run ?? run);
    const xr = r.x + (r.right ? r.right.offset(clamp(zr, 0, r.right.run)) + b.leadR : 0), xl = r.x - (r.left ? r.left.offset(clamp(zl, 0, r.left.run)) + b.leadL : 0);
    if (dt > 0) { b.vr = damp(b.vr, Math.max(0, (xr - b.xr) / dt), 6, dt); b.vl = damp(b.vl, Math.max(0, (b.xl - xl) / dt), 6, dt); }
    b.xr = xr; b.xl = xl; b.hollowR = hollowness(r.right, zr); b.hollowL = hollowness(r.left, zl);
    const el = r.left ?? r.right, er = r.right ?? r.left; b.sizeL = b.set * (el ? el.size(clamp(zl, 0, el.run)) : 1); b.sizeR = b.set * (er ? er.size(clamp(zr, 0, er.run)) : 1); b.size = Math.max(b.sizeL, b.sizeR);
  }
}
const longest = (r: Reef): number => Math.max(r.right?.run ?? 0, r.left?.run ?? 0);
const power = (zeta: number, run: number): number => Math.min(smooth(-LEAD_IN, 4, zeta), 1 - smooth(run - 6, run + FADE, zeta));
const hollowness = (e: Edge | null, zeta: number): number => (e ? e.hollow(clamp(zeta, 0, e.run)) * (1 - smooth(e.run - 40, e.run - 6, zeta)) : 0);
