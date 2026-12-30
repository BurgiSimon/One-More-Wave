// What light can do at each spot of a breaking wave: how much of the sky the
// spot sees past the lip, and how much water lies behind it. Worked out once
// from the same table the wave is made of, for the picture only.

import { restS, readProfile, PHASES } from './profile.ts';

/** Columns across the wave, and rows (moments of breaking) of one family. */
export const OPT_COLS = 97, OPT_ROWS = (PHASES - 1) * 4 + 1, OPT_W = OPT_COLS, OPT_H = OPT_ROWS * 2;
const RAYS = 45;

/**
 * Four numbers per spot: the arc of open sky [from, to] in the plane across the
 * wave (0 = out to sea, PI/2 = straight up, PI = toward the beach), the water
 * behind it in metres for a wave of amplitude 1, and the distance to the water
 * opposite (the width of the tube, 9 in the open).
 */
export function bakeOptics(): Float32Array {
  const out = new Float32Array(OPT_W * OPT_H * 4), z = new Float64Array(OPT_COLS), y = new Float64Array(OPT_COLS), p = new Float64Array(3);
  for (let f = 0; f < 2; f++) for (let r = 0; r < OPT_ROWS; r++) {
    for (let i = 0; i < OPT_COLS; i++) { const u = i / (OPT_COLS - 1); readProfile(u, r / 4, f, p); z[i] = restS(u) + p[0]!; y[i] = p[1]!; }
    for (let i = 0; i < OPT_COLS; i++) {
      const a = Math.max(0, i - 1), b = Math.min(OPT_COLS - 1, i + 1), tz = z[b]! - z[a]!, ty = y[b]! - y[a]!, l = Math.hypot(tz, ty) || 1;
      const nz = -ty / l, ny = tz / l; // out of the water
      const oz = z[i]! + nz * 0.04, oy = y[i]! + ny * 0.04;
      // rays into the open: from the sea (0) over the top to the beach (PI)
      let from = 0, to = 0, runStart = -1, best = 0;
      for (let j = 0; j <= RAYS; j++) {
        const th = (j / RAYS) * Math.PI, open = j < RAYS + 1 && hit(z, y, oz, oy, Math.cos(th), Math.sin(th), i) > 60;
        if (open && runStart < 0) runStart = th;
        if ((!open || j === RAYS) && runStart >= 0) { const end = open ? th : th - Math.PI / RAYS; if (end - runStart >= best) { best = end - runStart; from = runStart; to = end; } runStart = -1; }
      }
      if (best === 0) from = to = Math.atan2(Math.max(0, ny), nz);
      const o = ((r + f * OPT_ROWS) * OPT_COLS + i) * 4;
      out[o] = from; out[o + 1] = to; out[o + 2] = Math.min(4, hit(z, y, z[i]! - nz * 0.03, y[i]! - ny * 0.03, -nz, -ny, i)); out[o + 3] = Math.min(9, hit(z, y, oz, oy, nz, ny, i));
    }
  }
  return soften(out);
}

/** Distance along a ray to the wave's outline, 99 when it never meets it. */
function hit(z: Float64Array, y: Float64Array, oz: number, oy: number, dz: number, dy: number, self: number): number {
  let best = 99;
  for (let k = 0; k < z.length - 1; k++) {
    if (k === self || k === self - 1) continue;
    const az = z[k]! - oz, ay = y[k]! - oy, ez = z[k + 1]! - z[k]!, ey = y[k + 1]! - y[k]!, den = dz * ey - dy * ez; if (Math.abs(den) < 1e-9) continue;
    const t = (az * ey - ay * ez) / den, s = (az * dy - ay * dz) / den; if (t > 0 && s >= 0 && s <= 1 && t < best) best = t;
  }
  return best;
}
/** A small blur across the wave, so the shadow's edge does not follow the points. */
function soften(t: Float32Array): Float32Array {
  const o = new Float32Array(t.length);
  for (let r = 0; r < OPT_H; r++) for (let i = 0; i < OPT_W; i++) for (let c = 0; c < 4; c++) {
    const g = (k: number): number => t[(r * OPT_W + Math.min(OPT_W - 1, Math.max(0, k))) * 4 + c]!;
    o[(r * OPT_W + i) * 4 + c] = (g(i - 1) + 2 * g(i) + g(i + 1)) / 4;
  }
  return o;
}
