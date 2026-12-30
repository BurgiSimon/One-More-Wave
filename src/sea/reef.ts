// A reef: the piece of shallow ground that makes a swell break. Where a line of
// swell crosses the tip it stands up and throws, and the broken part then runs
// along the edges of the reef. The slant of an edge is the speed of the curl.

import { clamp, clamp01, lerp, smooth } from '../core/math.ts';

/** One stretch of an edge as it is written down: how long, how fast the curl runs, how hollow, how big. */
export interface Section { readonly secs: number; readonly speed: number; readonly hollow: number; readonly size?: number }

const STEP = 4; // metres between the stored values of an edge

/** The edge a curl runs along, sampled every `STEP` metres of the way to the beach. */
export class Edge {
  /** Metres toward the beach from the tip to where the edge ends in deep water. */
  readonly run: number;
  private readonly out: Float32Array; private readonly hol: Float32Array; private readonly siz: Float32Array;
  constructor(sections: readonly Section[], celerity: number) {
    const total = sections.reduce((a, s) => a + s.secs, 0); this.run = total * celerity;
    const n = Math.ceil(this.run / STEP) + 2; this.out = new Float32Array(n); this.hol = new Float32Array(n); this.siz = new Float32Array(n);
    const raw = (sec: number): Section => { let t = sec; for (const s of sections) { if (t < s.secs) return s; t -= s.secs; } return sections[sections.length - 1]!; };
    // Sections melt into each other over about two seconds.
    const soft = (sec: number, f: (s: Section) => number): number => { let v = 0; for (let j = -3; j <= 3; j++) v += f(raw(clamp(sec + j * 0.35, 0, total))); return v / 7; };
    let x = 0;
    for (let i = 0; i < n; i++) { const sec = (i * STEP) / celerity; this.out[i] = x; this.hol[i] = soft(sec, (s) => s.hollow); this.siz[i] = soft(sec, (s) => s.size ?? 1); x += (soft(sec, (s) => s.speed) * STEP) / celerity; }
  }
  private read(a: Float32Array, zeta: number): number { const v = clamp(zeta / STEP, 0, a.length - 1.001), i = v | 0; return lerp(a[i]!, a[i + 1]!, v - i); }
  /** How far along the wave the edge has got, `zeta` metres past the tip. */
  offset(zeta: number): number { return this.read(this.out, zeta); }
  /** 0 crumbles, 1 throws. */
  hollow(zeta: number): number { return this.read(this.hol, zeta); }
  size(zeta: number): number { return this.read(this.siz, zeta); }
  /** Metres along the wave per metre toward the beach. */
  slant(zeta: number): number { return (this.offset(zeta + 4) - this.offset(zeta - 4 < 0 ? 0 : zeta - 4)) / (zeta < 4 ? 4 + zeta : 8); }
}

export interface Reef {
  readonly id: number; readonly name?: string;
  /** The tip, where the wave first breaks: fixed on the ground. */
  readonly x: number; readonly z: number;
  /** Size of the wave it makes: 1 is a face of about 5 m. */
  readonly size: number;
  /** The edge a rider going toward +x follows, and the one toward -x. A point has only one. */
  readonly right: Edge | null; readonly left: Edge | null;
  /** An outer reef lies deep: only a line of swell this much taller than the middle one breaks on it. */ readonly deep?: number;
  /** How much the line decides how big the wave is here: 0 always the same (shallow), 1 as tall as the line. */ readonly swing?: number;
}

/** How shallow the reef lies at a spot on the ground: 0 deep .. 1 just under the surface. */
export function shallowness(r: Reef, x: number, z: number): number {
  const zeta = r.z - z, dx = x - r.x, e = dx >= 0 ? r.right : r.left;
  const run = Math.max(r.right?.run ?? 0, r.left?.run ?? 0);
  if (zeta < -40 || zeta > run + 60) return 0;
  const reach = e ? e.offset(clamp(zeta, 0, e.run)) : 0;
  // inside the edges it is shallow; outside it falls away over a slope that is short on a hollow reef
  const fall = lerp(26, 13, e ? e.hollow(clamp(zeta, 0, e.run)) : 0.5), over = Math.abs(dx) - reach + 6;
  const side = 1 - smooth(-fall * 0.4, fall, over), tip = smooth(-34, 12, zeta), end = 1 - smooth((e?.run ?? run * 0.4) - 10, (e?.run ?? run * 0.4) + 50, zeta);
  // far behind the curl the ground rises again: sand and coral
  return clamp01(side * tip * end);
}
