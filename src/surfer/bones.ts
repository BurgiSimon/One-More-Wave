// Her bones as she stands at rest: upright, looking along +z, her left hand at +x.
// In the regular stance the left foot is the front foot, so at rest +x is the nose
// of the board and +z the side she faces. Metres, feet on y 0. Art bible, section 6.

import type { Vec3 } from '../core/math.ts';

/** Which bone is which. Pairs are front side (her left) and back side. */
export const B = { pelvis: 0, belly: 1, chest: 2, neck: 3, head: 4, collar: [5, 9], upper: [6, 10], fore: [7, 11], hand: [8, 12], thigh: [13, 16], shin: [14, 17], foot: [15, 18], hat: 19, braid: 20, toes: [24, 25] } as const;
export const BRAIDS = 4, BONES = 26;
export const TALL = 1.72, UPPER = 0.275, FORE = 0.245, HAND = 0.2, THIGH = 0.41, SHIN = 0.403, ANKLE = 0.082, BALL = 0.13;
/** The arms hang away from her at rest, half way between all they have to do. */
const DOWN = (30 * Math.PI) / 180;
export const armWay = (side: number): Vec3 => ({ x: side ? -Math.cos(DOWN) : Math.cos(DOWN), y: -Math.sin(DOWN), z: 0 });

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
/** Where each bone starts at rest. */
export const REST: readonly Vec3[] = ((): Vec3[] => {
  const r: Vec3[] = Array.from({ length: BONES }, () => v(0, 0, 0)); const put = (i: number, x: number, y: number, z: number): void => { r[i] = v(x, y, z); };
  put(B.pelvis, 0, 0.93, 0); put(B.belly, 0, 1.05, -0.012); put(B.chest, 0, 1.19, -0.018); put(B.neck, 0, 1.435, -0.022); put(B.head, 0, 1.52, -0.005); put(B.hat, 0, 1.655, -0.012);
  for (const s of [0, 1] as const) {
    const m = s ? -1 : 1, d = armWay(s); put(B.collar[s], m * 0.03, 1.405, -0.012); put(B.upper[s], m * 0.162, 1.392, -0.018); const u = r[B.upper[s]]!;
    put(B.fore[s], u.x + d.x * UPPER, u.y + d.y * UPPER, u.z); put(B.hand[s], u.x + d.x * (UPPER + FORE), u.y + d.y * (UPPER + FORE), u.z);
    put(B.thigh[s], m * 0.085, 0.895, 0); put(B.shin[s], m * 0.092, 0.895 - 0.40985, 0.008); put(B.foot[s], m * 0.09, ANKLE, -0.012); put(B.toes[s], m * 0.09, 0.022, BALL);
  }
  for (let i = 0; i < BRAIDS; i++) put(B.braid + i, 0, 1.53 - i * 0.1125, -0.094); return r;
})();
