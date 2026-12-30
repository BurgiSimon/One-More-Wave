// Broken water is drawn lumpy, but the sea the board rides on knows nothing of
// the lumps. These are the same lumps in plain numbers, so that she stands on the
// foam and not in it. Keep in step with the vertex shader of gfx/water.ts and the
// noise of gfx/chunks.ts.

const fract = (x: number): number => x - Math.floor(x);
const hash = (x: number, y: number): number => { let a = fract(x * 0.1031), b = fract(y * 0.103); const d = a * (b + 33.33) + b * (a + 33.33); a += d; b += d; return fract((a + b) * a); };
function noise(x: number, y: number): number { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1), p = a + (b - a) * f; return p + (c + (d - c) * f - p) * g; }
/** Metres the foam stands over the water resting at (x, z), before it is weighed with how white and how tall the wave is. `t` is the time of the sea. */
export function boil(x: number, z: number, t: number): number { const u = t * 1.7; return (noise(x * 0.9, z * 0.9 + u * 0.5) * 0.6 + noise(x * 2.3 - u * 0.7, z * 2.3) * 0.32 + noise(x * 5.1 + u, z * 5.1 + u) * 0.16 - 0.42) * 1.15; }
