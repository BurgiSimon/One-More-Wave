// What stands between the eye and her. The wave she is on is cut across at a few places on the way from her to the
// eye; from one cut to the next its skin runs nearly straight, so one can ask cheaply how far one sees from her
// before the wave is in the way.

import { clamp, lerp, smooth, type Vec3 } from '../core/math.ts';
import { lineShape, lineState, type Sea } from '../sea/sea.ts';

/** Where each cut is taken, metres behind the crest of a wave of size 1: close together where the lip bends. */
const AT = [-15, -13, -11.4, -9.8, -8.2, -6.6, -5, -3.6, -2.2, -0.8, 0.6, 2, 3.4, 4.6, 5.6, 6.4, 7.1, 7.8, 8.6, 9.6, 11, 13, 15.5, 18.5, 22] as const, N = AT.length, CUTS = 4;
/** How much of the thrown sheet is drawn down on the water, 0..1. The same sums as `landed` in src/gfx/spray/wave.ts; a test holds them together. */
export const landed = (phase: number, hollow: number): number => smooth(2.5, 3.7, phase) * smooth(4.68, 4.46, phase) * smooth(0.35, 0.6, hollow);

export class Sight {
  private readonly z = new Float64Array(N * CUTS); private readonly y = new Float64Array(N * CUTS); private from = 0; private step = 1;
  /** The skin at the place asked for last. */ private readonly az = new Float64Array(N); private readonly ay = new Float64Array(N);
  private readonly st = lineState(); private readonly sh = lineShape(); private readonly p: Vec3 = { x: 0, y: 0, z: 0 };

  /** Cuts line k of the sea from x = a to x = b. */
  look(sea: Sea, k: number, a: number, b: number): void {
    const { st, sh, p, z, y } = this; this.from = a; this.step = (b - a) / (CUTS - 1); if (Math.abs(this.step) < 0.01) this.step = 0.01;
    for (let c = 0; c < CUTS; c++) {
      const x = a + this.step * c; sea.shape(x, k, sh); sea.state(x, k, sh.c, st); const fall = landed(st.phase, st.hollow) * smooth(0.15, 0.5, st.amp), low = st.base * 2.5 - 0.75 * st.amp, tight = lerp(11, 8.7, smooth(4.05, 4.4, st.phase));
      for (let i = 0; i < N; i++) { const r = AT[i]!; sea.lift(x, sea.sOf(r, st, sh), st, sh, p); z[c * N + i] = p.z; y[c * N + i] = fall > 0.01 ? lerp(p.y, low, fall * smooth(3.2, 7, r) * smooth(tight, 7.2, r)) : p.y; }
    }
  }
  /** Brings the skin at x into `az`, `ay`. */
  private skin(x: number): void { const { z, y, az, ay } = this, t = clamp((x - this.from) / this.step, 0, CUTS - 1), c = Math.min(CUTS - 2, t | 0), f = t - c, o = c * N; for (let i = 0; i < N; i++) { az[i] = lerp(z[o + i]!, z[o + N + i]!, f); ay[i] = lerp(y[o + i]!, y[o + N + i]!, f); } }
  /** On the way from (y0, z0) to (y1, z1), for the skin at hand: 1 when it ends in the water, and 2 more when it goes through the skin, however thin the sheet. */
  private meets(y0: number, z0: number, y1: number, z1: number): number {
    const { az, ay } = this, dz = z1 - z0, dy = y1 - y0; let over = z1 <= az[0]! ? y1 < ay[0]! : z1 >= az[N - 1]! && y1 < ay[N - 1]!, through = 0;
    for (let i = 1; i < N; i++) {
      const a = az[i - 1]!, b = ay[i - 1]!, ez = az[i]! - a, ey = ay[i]! - b; if (a <= z1 !== a + ez <= z1 && b + (ey * (z1 - a)) / ez > y1) over = !over;
      if (!through) { const p = dz * (b - y0) - dy * (a - z0), q = p + dz * ey - dy * ez, u = ez * (y0 - b) - ey * (z0 - a), v = u + ez * dy - ey * dz; if (p > 0 !== q > 0 && u > 0 !== v > 0) through = 2; }
    } return through + (over ? 1 : 0);
  }
  /** How much of the way from `a` to `b` is free of water, 0..1. Where `a` itself lies in the water the way begins where that ends, at most `skip` metres on; -1 when it does not end there. */
  free(ax: number, ay: number, az: number, bx: number, by: number, bz: number, skip: number): number {
    const long = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(4, Math.min(20, Math.ceil(long / 0.5))); this.skin(ax); let out = !(this.meets(ay, az, ay, az) & 1), y = ay, z = az;
    for (let i = 1; i <= n; i++) { const t = i / n, y1 = lerp(ay, by, t), z1 = lerp(az, bz, t); this.skin(lerp(ax, bx, t - 0.5 / n)); const f = this.meets(y, z, y1, z1); y = y1; z = z1; if (out) { if (f) return (i - 1) / n; } else if (!(f & 1)) out = true; else if (t * long > skip) return -1; } return 1;
  }
}
