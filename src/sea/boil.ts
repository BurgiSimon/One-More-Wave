// Broken water is drawn lumpy, but the sea the board rides on knows nothing of
// the lumps. These are the same lumps in plain numbers, so that she stands on the
// foam and not in it. Keep in step with the vertex shader of gfx/water.ts and the
// noise of gfx/chunks.ts.

const fract = (x: number): number => x - Math.floor(x);
/** Every step rounded as the graphics card rounds it: the hash makes the smallest difference large. */
const F = Math.fround, A = F(0.1031), B = F(0.103), C = F(33.33);
const hash = (x: number, y: number): number => { let a = fract(F(x * A)), b = fract(F(y * B)); const d = F(F(a * F(b + C)) + F(b * F(a + C))); a = F(a + d); b = F(b + d); return fract(F(F(a + b) * a)); };
function noise(x: number, y: number): number { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1), p = a + (b - a) * f; return p + (c + (d - c) * f - p) * g; }
/** Metres the foam stands over the water resting at (x, z), before it is weighed with how white and how tall the wave is. `t` is the time of the sea. */
export function boil(x: number, z: number, t: number): number { const u = t * 1.7; return (noise(x * 0.9, z * 0.9 + u * 0.5) * 0.6 + noise(x * 2.3 - u * 0.7, z * 2.3) * 0.32 + noise(x * 5.1 + u, z * 5.1 + u) * 0.16 - 0.42) * 1.15; }
