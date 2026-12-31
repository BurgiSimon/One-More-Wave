// Broken water is drawn lumpy, but the sea the board rides on knows nothing of
// the lumps. These are the same lumps in plain numbers, so that she stands on the
// foam and not in it. The shaders of gfx/water.ts are written from the same list;
// keep the noise in step with gfx/chunks.ts.

const fract = (x: number): number => x - Math.floor(x);
/** Every step rounded as the graphics card rounds it: the hash makes the smallest difference large. */
const F = Math.fround, A = F(0.1031), B = F(0.103), C = F(33.33);
const hash = (x: number, y: number): number => { let a = fract(F(x * A)), b = fract(F(y * B)); const d = F(F(a * F(b + C)) + F(b * F(a + C))); a = F(a + d); b = F(b + d); return fract(F(F(a + b) * a)); };
function noise(x: number, y: number): number { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1), p = a + (b - a) * f; return p + (c + (d - c) * f - p) * g; }
/** The lumps, big and small: how many to a metre, their share, and how far they wander in a second of their own. No finer ones: the drawn sheet has a point every 28 cm at best and every 45 on a phone, and between them a finer lump is a fold in paper. */
export const LUMPS: readonly (readonly [many: number, share: number, x: number, z: number])[] = [[0.9, 0.74, 0, 0.5], [1.7, 0.26, -0.5, 0]];
/** What is taken off, so that broken water stands a little over the smooth sea; metres; how fast their time runs. */
export const SUNK = 0.38, TALL = 1.15, HASTE = 1.7;
/** Metres the foam stands over the water resting at (x, z), before it is weighed with how white and how tall the wave is. `t` is the time of the sea. */
export function boil(x: number, z: number, t: number): number { let y = -SUNK; for (let i = 0; i < LUMPS.length; i++) { const [k, share, vx, vz] = LUMPS[i]!; y += share * noise(x * k + t * HASTE * vx, z * k + t * HASTE * vz); } return y * TALL; }
/** Metres broken water bears a board up, weighed like boil(): over the lumps and not through them. (nx, nz) is the way its nose points. She stands at this height, and round her the drawn lumps lie down to it. */
export function bears(x: number, z: number, nx: number, nz: number, t: number): number { return Math.max(boil(x, z, t), 0.65 * Math.max(boil(x + nx * END, z + nz * END, t), boil(x - nx * END, z - nz * END, t))); }
/** Metres from the middle of a board to where its ends lie on the foam. */
const END = 0.8;
/** The drawn foam lies this far below that height, so that the deck stays dry; and it lies calm this near her and is lumpy again this far away, metres. */
export const UNDER = 0.05, CALM = [1.2, 2.3] as const;
