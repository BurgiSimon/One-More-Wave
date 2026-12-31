// What lies and stands about on a beach where people live: canoes pulled up, a
// rack of boards, cloths on a line, nets, a sunshade, trunks the sea has left,
// stones, grass. Each reads from a hundred metres off by its outline alone, and
// all of it is only there near by (`Shape.small`). Sites: data/places.json.

import { clamp01, lerp, TAU } from '../core/math.ts';
import { between, hash2, type Rng } from '../core/rng.ts';
import type { Floor } from './floor.ts';
import { BOARDS, pole, POLE } from './huts.ts';
import { KIND, type More, type P3, type Paint, type Shape } from './shape.ts';

const at = (x: number, y: number, z: number): P3 => ({ x, y, z });
/** Colours of painted and woven things, linear: faded, never white, never vermilion (art bible 1). */
const LOG: Paint = [0.40, 0.235, 0.125, KIND.plain], CHAR: Paint = [0.018, 0.014, 0.014, KIND.plain], CREAM: Paint = [0.66, 0.54, 0.36, KIND.plain], TEAL: Paint = [0.030, 0.15, 0.155, KIND.plain], OCHRE: Paint = [0.60, 0.30, 0.055, KIND.plain], INK: Paint = [0.018, 0.036, 0.055, KIND.plain], SEA: Paint = [0.10, 0.33, 0.31, KIND.plain], BLEACHED: Paint = [0.52, 0.45, 0.37, KIND.plain], STONE: Paint = [0.265, 0.200, 0.160, KIND.stone], DARK: Paint = [0.125, 0.120, 0.135, KIND.stone];
const woven = (p: Paint): Paint => [p[0], p[1], p[2], KIND.cloth];
const CLOTHS: readonly Paint[] = [CREAM, OCHRE, SEA, [0.42, 0.25, 0.16, 0], [0.10, 0.14, 0.27, 0], CREAM].map((p) => woven(p as Paint)), REEDS: Paint = [0.40, 0.27, 0.11, KIND.reed];

/** The hull of an open boat along x, `long` metres, both ends drawn up; it stands on its keel. */
function hull(s: Shape, long: number, half: number, high: number, up: number, body: Paint, strake: Paint): void {
  const n = 8, rib = (i: number): P3[] => { const f = (i / n) * 2 - 1, e = Math.abs(f), x = f * long * 0.5 * (1 + 0.04 * e), w = half * (1 - e ** 2.7) + 0.015, top = high + up * e ** 3, low = (high * 0.55 + up * 0.7) * e ** 4; return [at(x, top, w), at(x, lerp(low, top, 0.72), w * 0.99), at(x * 0.99, lerp(low, top, 0.25), w * 0.68), at(x * 0.97, low, 0), at(x * 0.99, lerp(low, top, 0.25), -w * 0.68), at(x, lerp(low, top, 0.72), -w * 0.99), at(x, top, -w)]; };
  for (let i = 0; i < n; i++) { const a = rib(i), b = rib(i + 1); for (let k = 0; k < 6; k++) s.plate(a[k]!, b[k]!, b[k + 1]!, a[k + 1]!, k === 0 || k === 5 ? strake : body); const d = high * 0.3; s.plate({ ...a[0]!, y: a[0]!.y - d }, { ...b[0]!, y: b[0]!.y - d }, { ...b[6]!, y: b[6]!.y - d }, { ...a[6]!, y: a[6]!.y - d }, POLE); }
}
/** An outrigger canoe on two logs. */
export function canoe(s: Shape, paint = 0): void { hull(s, 6.8, 0.42, 0.62, 0.62, paint ? INK : TEAL, paint ? OCHRE : CREAM); for (const x of [-1.25, 1.35]) { pole(s, at(x, 0.66, 0.5), at(x * 0.9, 0.72, -1.3), 0.045, BLEACHED); pole(s, at(x * 0.9, 0.72, -1.25), at(x * 0.85, 0.18, -2.15), 0.045, BLEACHED); } s.tube([{ p: at(-2.4, 0.34, -2.15), r: 0.04, paint: OCHRE }, { p: at(-1.7, 0.14, -2.15), r: 0.13, paint: OCHRE }, { p: at(1.8, 0.14, -2.15), r: 0.13, paint: OCHRE }, { p: at(2.6, 0.38, -2.15), r: 0.03, paint: OCHRE }], 5, undefined, false); }
/** A small rowing boat, drawn up, leaning on its side; one oar over it. */
export function skiff(s: Shape): void { hull(s, 3.9, 0.72, 0.62, 0.22, CREAM, INK); s.box(0.2, 0.42, 0, 0.14, 0.03, 0.62, BOARDS); s.box(-1, 0.44, 0, 0.14, 0.03, 0.5, BOARDS); pole(s, at(-1.7, 0.62, 0.2), at(1.5, 0.8, -0.75), 0.03, BLEACHED); }

/** A board standing on its tail at (x, 0, z), its deck toward +x, leaning back by `lean`. */
function board(s: Shape, x: number, z: number, tall: number, lean: number, tilt: number, paint: Paint, stripe: Paint): void {
  const n = 7, p = (f: number, k: number, out = 0): P3 => { const w = 0.29 * Math.sin(Math.PI * clamp01(0.06 + f * 0.93) ** 0.86) ** 0.55, y = f * tall; return at(x - y * lean + out, y - 0.08, z + k * w + y * tilt); }; for (let i = 0; i < n; i++) s.plate(p(i / n, 1), p(i / n, -1), p((i + 1) / n, -1), p((i + 1) / n, 1), paint); s.plate(p(0.05, 0.16, 0.02), p(0.05, -0.16, 0.02), p(0.93, -0.28, 0.02), p(0.93, 0.28, 0.02), stripe);
}
/** Boards leaning on a rail: long ones of the beach, `n` of them. */
export function rack(s: Shape, n: number): void { const w = n * 0.42; for (const z of [-w, w]) { pole(s, at(-0.75, -0.4, z), at(-0.42, 1.75, z), 0.07); pole(s, at(-1.35, -0.4, z), at(-0.5, 1.5, z), 0.06); } pole(s, at(-0.45, 1.45, -w - 0.3), at(-0.45, 1.45, w + 0.3), 0.06); const inks: readonly (readonly [Paint, Paint])[] = [[OCHRE, CREAM], [SEA, CREAM], [CREAM, INK], [TEAL, OCHRE], [CREAM, OCHRE]]; for (let k = 0; k < n; k++) { const [a, b] = inks[k % inks.length]!; board(s, 0.02, (k - (n - 1) / 2) * 0.8, [3.0, 2.7, 3.15, 2.5, 2.8][k % 5]!, 0.27, (hash2(k, 3, 5) - 0.5) * 0.1, a, b); } }

/** A line between two posts `long` metres apart along z, `n` cloths on it that move in the wind. */
export function line(s: Shape, rng: Rng, long: number, n: number): void {
  const H = 2.35, half = long / 2, sag = (f: number): number => H - 0.34 * 4 * f * (1 - f); for (const k of [-1, 1]) pole(s, at(0, -0.5, half * k), at(0.08 * k, H + 0.12, half * k * 1.02), 0.065); for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6; s.plate(at(0, sag(a), lerp(-half, half, a)), at(0, sag(b), lerp(-half, half, b)), at(0, sag(b) - 0.045, lerp(-half, half, b)), at(0, sag(a) - 0.045, lerp(-half, half, a)), POLE); }
  let f = 0.07; for (let k = 0; k < n; k++) { const room = (0.88 - f) / (n - k), w = room * between(rng, 0.62, 0.86), drop = between(rng, 0.85, 1.45), ph = rng() * 6, m = (d: number, e: number): More => [d, e, ph, 0.16 * d]; cloth(s, at(0, sag(f) - 0.02, lerp(-half, half, f)), at(0, sag(f + w) - 0.02, lerp(-half, half, f + w)), drop, CLOTHS[(k * 2 + (n % 2)) % CLOTHS.length]!, m); f += room; }
}
/** A cloth hanging from a to b, `drop` metres deep, its foot a little narrower and uneven. */
function cloth(s: Shape, a: P3, b: P3, drop: number, paint: Paint, m: (down: number, across: number) => More): void { const p = (d: number, e: number): P3 => at(lerp(a.x, b.x, e) + 0.12 * Math.sin(e * 7) * d, lerp(a.y, b.y, e) - drop * d * (1 - 0.06 * Math.sin(e * 5)), lerp(a.z, b.z, 0.5 + (e - 0.5) * (1 - 0.08 * d))); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) s.plate(p((j + 1) / 2, i / 2), p((j + 1) / 2, (i + 1) / 2), p(j / 2, (i + 1) / 2), p(j / 2, i / 2), paint, [m((j + 1) / 2, i / 2), m((j + 1) / 2, (i + 1) / 2), m(j / 2, (i + 1) / 2), m(j / 2, i / 2)]); }
/** Nets drying over a frame of three crossed pairs of poles, `long` metres along z. */
export function nets(s: Shape, rng: Rng, long: number): void { const H = 2.1, half = long / 2; for (const z of [-half, 0, half]) { pole(s, at(-0.75, -0.4, z - 0.1), at(0.22, H + 0.35, z + 0.05), 0.06, BLEACHED); pole(s, at(0.75, -0.4, z + 0.1), at(-0.22, H + 0.35, z - 0.05), 0.06, BLEACHED); } pole(s, at(0, H, -half - 0.5), at(0, H, half + 0.5), 0.06, BLEACHED); for (const [a, b, drop, tint] of [[-half + 0.1, -0.25, 1.5, [0.13, 0.17, 0.17]], [0.2, half - 0.15, 1.15, [0.22, 0.14, 0.08]]] as const) { const ph = rng() * 6; cloth(s, at(0.1, H, a), at(0.1, H, b), drop, [tint[0]!, tint[1]!, tint[2]!, KIND.cloth], (d, e) => [d, e + 2, ph, 0.05 * d]); } }

/** A round roof of grass on one post, and a bench under it. */
export function sunshade(s: Shape): void { const H = 2.25, R = 1.9, n = 9; pole(s, at(0, -0.5, 0), at(0, H + 0.8, 0), 0.09); for (let k = 0; k < n; k++) { const p = (j: number, r: number, y: number): P3 => at(Math.cos((j / n) * TAU) * r, y, Math.sin((j / n) * TAU) * r), w = (TAU * R) / n; s.plate(p(k, 0.04, H + 0.95), p(k + 1, 0.04, H + 0.95), p(k + 1, R, H - 0.1), p(k, R, H - 0.1), REEDS, [[k * w, 0, 2.1, 0], [k * w + w, 0, 2.1, 0], [k * w + w, 2.1, 0, 0], [k * w, 2.1, 0, 0]]); } s.box(0.9, 0.42, 0, 0.2, 0.04, 0.9, BOARDS); for (const z of [-0.7, 0.7]) s.plate(at(0.9, -0.2, z - 0.12), at(0.9, -0.2, z + 0.12), at(0.9, 0.4, z + 0.12), at(0.9, 0.4, z - 0.12), POLE); }
/** Old wood, linear: greyer and darker than any sand. */
const DRIFT: Paint = [0.275, 0.245, 0.225, KIND.drift], SPLIT: Paint = [0.40, 0.33, 0.26, KIND.drift];
/** Length and thickness of such a trunk at size 1, metres. */
export const TRUNK = { long: 5.2, thick: 0.42 };
/** A trunk the sea has left, half sunk in the sand, `long` metres along x and `r` thick at the root: knotted, never evenly tapered, all its branches broken off short. `forked`: a crown of two limbs without a root. */
export function driftwood(s: Shape, rng: Rng, long: number, r: number, forked: boolean): void {
  const bow = (rng() < 0.5 ? -1 : 1) * between(rng, 0.10, 0.16), F = [0, 0.09, 0.27, 0.44, 0.62, 0.86, 1], R = forked ? [0.74, 0.9, 0.78, 0.98, 0.70, 0.54, 0.22] : [1.3, 1.02, 0.84, 1.0, 0.76, 0.70, 0.26], p = (f: number): P3 => at((f - 0.5) * long, r * (0.52 + 0.30 * Math.sin(f * 7 + 1)), long * bow * Math.sin(f * 3.4 + 0.3)), my = (at0: number, l: number) => (f: number): More => [at0 + f * l, 0, 0, 0];
  s.tube(F.map((f, i) => ({ p: p(f), r: r * R[i]! * between(rng, 0.92, 1.08), paint: DRIFT })), 7, my(0, long));
  /** A piece of branch or root: `out` metres from `q`, `wide` at its foot, blunt where it broke. */
  const stub = (q: P3, dx: number, dy: number, dz: number, out: number, wide: number, tip = 0.62): void => { const l = Math.hypot(dx, dy, dz), e = (f: number, lift: number): P3 => at(q.x + (dx / l) * out * f, q.y + (dy / l) * out * f + lift, q.z + (dz / l) * out * f); s.tube([{ p: e(0, 0), r: wide, paint: DRIFT }, { p: e(0.6, 0.05 * out), r: wide * (tip + 0.12), paint: DRIFT }, { p: e(1, 0), r: wide * tip, paint: SPLIT }], 5, my(q.x, out)); };
  if (forked) { const q = p(0.42), w = -Math.sign(bow); stub(q, 0.8, 0.22, 0.62 * w, long * 0.40, r * 0.72, 0.5); stub(p(0.7), -0.1, 0.9, 0.5 * -w, r * 1.5, r * 0.36); stub(p(0.05), -0.7, 0.45, 0.5 * w, r * 1.1, r * 0.5); return; }
  for (let k = 0; k < 5; k++) { const a = -0.35 + (k / 4) * (Math.PI + 0.7) + between(rng, -0.2, 0.2), c = Math.cos(a), n = Math.sin(a), q = p(0.02); stub(at(q.x, q.y + n * r * 0.55, q.z + c * r * 0.55), -0.55, n, c, r * between(rng, 1.0, 1.7), r * between(rng, 0.36, 0.52)); }
  stub(p(0.42), 0.45, 0.9, 0.35 * Math.sign(bow), r * between(rng, 1.7, 2.2), r * 0.40); stub(p(0.66), 0.7, 0.75, -0.5 * Math.sign(bow), r * between(rng, 1.3, 1.8), r * 0.34);
}
/** Old mooring posts in a row along x, each leaning its own way, a slack rope between them; `ground` is the height of the sand at x. */
export function posts(s: Shape, rng: Rng, n: number, apart: number, ground: (x: number) => number): void { let was: P3 | null = null; for (let k = 0; k < n; k++) { const x = k * apart, y = ground(x), tall = between(rng, 1.0, 1.7), top = at(x + between(rng, -0.18, 0.18), y + tall, between(rng, -0.2, 0.2)); pole(s, at(x, y - 0.8, 0), top, 0.13, BLEACHED); const tie = at(top.x, top.y - 0.22, top.z); if (was) for (let i = 0; i < 4; i++) { const p = (f: number, d: number): P3 => at(lerp(was!.x, tie.x, f), lerp(was!.y, tie.y, f) - 2.2 * f * (1 - f) + d, lerp(was!.z, tie.z, f)); s.plate(p(i / 4, 0), p((i + 1) / 4, 0), p((i + 1) / 4, -0.06), p(i / 4, -0.06), POLE); } was = tie; } }

/** A stone, `r` metres to its side at the ground, cut by a few planes; `flat` 1 as high as wide. Eighteen triangles, a small one fifteen, a `big` one that lies alone thirty-five. On a `floor` every corner of its foot goes down into the ground there, so nobody sees its underside; `place` is where it stands along the shore when the sea washes round it (Shape), `fit` moves a corner that stands where it must not. */
export function stone(s: Shape, rng: Rng, x: number, y: number, z: number, r: number, flat = 0.7, dark = false, big = false, floor: Floor | null = null, place = 0, fit: ((p: { x: number; z: number }) => void) | null = null): void {
  const n = r < 0.4 ? 5 : big ? 7 : 6, a0 = rng() * TAU, tone = between(rng, 0.8, 1.2), base = dark ? DARK : STONE, paint: Paint = [base[0] * tone, base[1] * tone, base[2] * tone, KIND.stone], more: More = [rng() * 40, 0, 0, place], lean = big ? 0.28 * r : 0, ring = (h: number, w: number, turn: number): P3[] => Array.from({ length: n }, (_, k) => { const a = a0 + ((k + turn) / n) * TAU, q = r * w * between(rng, 0.8, 1.12), o = at(x + Math.cos(a) * q * 1.15 + lean * h, y + h * r * flat * between(rng, 0.8, 1.15), z + Math.sin(a) * q); fit?.(o); if (floor && h < 0) o.y = Math.min(o.y, floor(o.x, o.z, y + r) - 0.08); return o; }), rings = [ring(-0.5, 1.02, 0), ...(big ? [ring(0.35, 0.98, 0.35), ring(0.86, 0.50, 0.8)] : [ring(0.55, 0.86, 0.4)])], top = at(x + between(rng, -0.25, 0.25) * r + lean, y + r * flat, z + between(rng, -0.25, 0.25) * r);
  const tri = (a: P3, b: P3, c: P3): void => { const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (nx * (a.x - x) + ny * (a.y - y + r * 0.2) + nz * (a.z - z) < 0) { nx = -nx; ny = -ny; nz = -nz; } const o = [a, b, c].map((p) => s.corner(p.x, p.y, p.z, nx, ny, nz, paint, more)); s.face(o[0]!, o[1]!, o[2]!); };
  for (let k = 0; k < n; k++) { const q = (k + 1) % n; for (let j = 0; j + 1 < rings.length; j++) { const low = rings[j]!, mid = rings[j + 1]!; tri(low[k]!, mid[k]!, low[q]!); tri(low[q]!, mid[k]!, mid[q]!); } const last = rings[rings.length - 1]!; tri(last[k]!, top, last[q]!); }
}
/** What burns on the beach, as in the camp (src/beach/fire.ts): a ring of ten stones on the `floor`, `r` metres across half, and six logs leaning together over its middle, black where they burn. */
export function hearth(s: Shape, rng: Rng, x: number, z: number, r: number, floor: Floor): void {
  const y = floor(x, z), k = r / 0.43; for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + rng() * 0.2, b = between(rng, 0.085, 0.135) * k, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; stone(s, rng, px, floor(px, pz) + 0.02, pz, b, 0.95, false, false, floor); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.35 + rng() * 0.25, long = between(rng, 0.5, 0.66) * k, lean = between(rng, 0.86, 1.06), p = (d: number): P3 => at(x + Math.cos(a) * Math.sin(lean) * d, y + 0.36 * k - Math.cos(lean) * d, z + Math.sin(a) * Math.sin(lean) * d), mid = p(long * 0.45); pole(s, p(-0.08 * k), mid, 0.042 * k, CHAR); pole(s, mid, p(long), 0.042 * k, LOG); }
}
/** Flat stones laid on one another by hand. */
export function cairn(s: Shape, rng: Rng, n: number): void { let y = -0.1; for (let k = 0; k < n; k++) { const r = 0.62 * 0.76 ** k; stone(s, rng, between(rng, -0.06, 0.06), y + r * 0.2, between(rng, -0.06, 0.06), r, 0.42); y += r * 0.5; } }

/** A ladder down a cliff toward +x: from (0, 0, 0) at its top `drop` metres down. */
export function ladder(s: Shape, drop: number): void { for (const z of [-0.3, 0.3]) pole(s, at(0.1, 1, z), at(0.75, -drop, z), 0.055, BOARDS); const n = Math.round(drop / 0.55); for (let k = 0; k < n; k++) { const y = -0.2 - k * 0.55, x = 0.1 + (0.65 * (1 - y)) / (1 + drop); s.plate(at(x, y - 0.04, -0.3), at(x, y - 0.04, 0.3), at(x, y + 0.04, 0.3), at(x, y + 0.04, -0.3), BOARDS); } }

/** Dry greens and straw, linear. */
const BLADES: readonly Paint[] = [[0.24, 0.30, 0.085, KIND.leaf], [0.37, 0.36, 0.13, KIND.leaf], [0.15, 0.23, 0.065, KIND.leaf]], EAR: Paint = [0.52, 0.38, 0.16, KIND.leaf], STRAW: Paint = [0.40, 0.33, 0.13, KIND.leaf];
/** A tuft of beach grass at (x, y, z), `tall` metres; with `ears` some stems of sea oats stand over it. A blade is one triangle, wide enough to be seen from the water. */
export function tuft(s: Shape, rng: Rng, x: number, y: number, z: number, tall: number, n: number, ears = 0): void {
  const ph = rng() * 6, blade = (a: number, long: number, out: number, wide: number, paint: Paint): P3 => { const c = Math.cos(a), q = Math.sin(a), foot = 0.16 * tall * rng(), fx = x + c * foot, fz = z + q * foot, tip = at(fx + c * out, y + long, fz + q * out), my = (f: number): More => [f, 0, ph, 0.17 * f * f * tall], ny = 0.75, nh = 0.66; const o = [s.corner(fx - q * wide, y - 0.12, fz + c * wide, c * nh, ny, q * nh, paint, my(0.1)), s.corner(fx + q * wide, y - 0.12, fz - c * wide, c * nh, ny, q * nh, paint, my(0.1)), s.corner(tip.x, tip.y, tip.z, c * nh, ny, q * nh, paint, my(1))]; s.face(o[0]!, o[1]!, o[2]!); return tip; };
  for (let k = 0; k < n; k++) { const a = ((k + rng() * 0.7) / n) * TAU, f = rng(); blade(a, tall * between(rng, 0.55, 1), tall * (0.2 + 0.55 * f * f), tall * 0.10, BLADES[k % 3]!); }
  for (let k = 0; k < ears; k++) { const a = rng() * TAU, long = tall * between(rng, 1.45, 1.95), t = blade(a, long, long * between(rng, 0.12, 0.3), 0.022, STRAW), w = 0.055, m: More = [1, 0, ph, 0.19 * tall], c = Math.cos(a), q = Math.sin(a); const o = [s.corner(t.x - q * w, t.y - 0.16, t.z + c * w, c, 0.4, q, EAR, m), s.corner(t.x + c * 0.1, t.y - 0.3, t.z + q * 0.1, c, 0.4, q, EAR, m), s.corner(t.x + q * w, t.y - 0.16, t.z - c * w, c, 0.4, q, EAR, m), s.corner(t.x, t.y + 0.1, t.z, c, 0.4, q, EAR, m)]; s.face(o[0]!, o[1]!, o[2]!); s.face(o[0]!, o[2]!, o[3]!); }
}
