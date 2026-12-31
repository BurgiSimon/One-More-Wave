// The ground as it is drawn, for everything that lies on it. Between its corners
// the mesh runs straight, and the chisel and the folds move them, so it stands up
// to half a metre beside the height the board feels (src/world/terrain.ts): what
// lies by that height hangs over the picture's ground or drowns in it.

import type { Shape, Stand } from '../gfx/shape.ts';

/** How high the drawn ground is at (x, z), an island's own metres; of places over one another the highest that is not over `below`. */
export type Floor = (x: number, z: number, below?: number) => number;
const CELL = 5;

/** The faces of `s` before index number `to` as a floor, `deep` where there is none. It reads the shape: to be asked before anything is taken out of it. */
export function floorOf(s: Shape, to: number, deep: number): Floor {
  const { pos, index } = s, cells = new Map<number, number[]>(), key = (a: number, b: number): number => (a + 200) * 1000 + b + 200, cell = (v: number): number => Math.floor(v / CELL);
  for (let f = 0; f < to; f += 3) { const [a, b, c] = [index[f]! * 3, index[f + 1]! * 3, index[f + 2]! * 3] as const, x1 = cell(Math.max(pos[a]!, pos[b]!, pos[c]!)), z0 = cell(Math.min(pos[a + 2]!, pos[b + 2]!, pos[c + 2]!)), z1 = cell(Math.max(pos[a + 2]!, pos[b + 2]!, pos[c + 2]!)); for (let i = cell(Math.min(pos[a]!, pos[b]!, pos[c]!)); i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = key(i, j), list = cells.get(k); if (list) list.push(f); else cells.set(k, [f]); } }
  return (x, z, below = Infinity) => {
    let y = deep; for (const f of cells.get(key(cell(x), cell(z))) ?? []) {
      const a = index[f]! * 3, b = index[f + 1]! * 3, c = index[f + 2]! * 3, ax = pos[a]!, az = pos[a + 2]!, ux = pos[b]! - ax, uz = pos[b + 2]! - az, vx = pos[c]! - ax, vz = pos[c + 2]! - az, d = ux * vz - vx * uz; if (Math.abs(d) < 1e-9) continue; /* it stands upright */
      const p = ((x - ax) * vz - vx * (z - az)) / d, q = (ux * (z - az) - (x - ax) * uz) / d; if (p < -1e-6 || q < -1e-6 || p + q > 1 + 1e-6) continue; const h = pos[a + 1]! + p * (pos[b + 1]! - pos[a + 1]!) + q * (pos[c + 1]! - pos[a + 1]!); if (h > y && h <= below) y = h;
    } return y;
  };
}
/** The lowest and the highest ground under a ring of `r` metres round (x, z), its middle counted in; nothing over `below`. */
export function under(floor: Floor, x: number, z: number, r: number, o: { low: number; high: number }, below = Infinity): typeof o { o.low = o.high = floor(x, z, below); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, y = floor(x + Math.cos(a) * r, z + Math.sin(a) * r, below); o.low = Math.min(o.low, y); o.high = Math.max(o.high, y); } return o; }
/** Something long that lies on the ground at (x, z), turned by `yaw`: how high its middle is and how the ground climbs along it and across, metres to a metre; `l` and `w` are half its length and width in metres. */
export function lying(floor: Floor, x: number, z: number, yaw: number, l: number, w: number, size = 1): Stand { const c = Math.cos(yaw), n = Math.sin(yaw), at = (a: number, b: number): number => floor(x + a * c - b * n, z + a * n + b * c), a = at(l, 0), b = at(-l, 0), p = at(0, w), q = at(0, -w); return { x, z, yaw, size, y: Math.min(floor(x, z), (a + b) / 2, (p + q) / 2), rise: (a - b) / (2 * l), roll: (p - q) / (2 * w) }; }
