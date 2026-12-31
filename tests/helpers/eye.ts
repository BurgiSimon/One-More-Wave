// What the eye gets to see of her, in numbers: for tests/unit/lens and tools/probe/lens.mjs. Nothing drawn.
import { lerp, smooth, type Vec3 } from '../../src/core/math.ts';
import { landed } from '../../src/gfx/spray/wave.ts';
import type { Lens } from '../../src/lens/lens.ts';
import type { Board } from '../../src/ride/board.ts';
import { grown, onTable } from '../../src/sea/profile.ts';
import { HALF, lineShape, lineState, type Sea } from '../../src/sea/sea.ts';

const p: Vec3 = { x: 0, y: 0, z: 0 }, st = lineState(), sh = lineShape(), STEPS = 90;
/** The water at `s` as it is drawn: a thrown sheet falls until it meets the water in front of the wave. The same sums as drawn() in src/gfx/water.ts, without its lumps. */
function drawn(sea: Sea, x: number, s: number, fall: number, o: Vec3): void { sea['lift'](x, s, st, sh, o); if (fall < 0.01) return; const r = onTable(st.amp > 1 ? metresIn(s) : s, Math.max(grown(st.amp, st.phase), 0.35)); o.y = lerp(o.y, st.base * 2.5 - 0.75 * st.amp, fall * smooth(3.2, 7, r) * smooth(lerp(11, 8.7, smooth(4.05, 4.4, st.phase)), 7.2, r)); }
const metresIn = (s: number): number => s + smooth(1, 1.6, st.amp) * (s * (sh.b + sh.a * s) - s);
/** Is this place in the water? Under a lip that throws it is not: the skin of the water is counted from there up. */
export function wet(sea: Sea, x: number, y: number, z: number): boolean {
  const k = sea.lineOf(x, z); sea.shape(x, k, sh); sea.state(x, k, sh.c, st); const s0 = sea.behind(z, sh), tall = st.amp > 1.1; if (y > 5.7 * st.amp + 3.6) return false;
  if (st.amp < 0.05) { sea['lift'](x, s0, st, sh, p); return p.y > y; } const lo = tall ? -HALF : Math.max(-HALF, s0 - 16), hi = tall ? HALF : Math.min(HALF, s0 + 16); const fall = landed(st.phase, st.hollow) * smooth(0.15, 0.5, st.amp); let over = 0, py = 0, pz = 0;
  for (let i = 0; i <= STEPS; i++) { drawn(sea, x, lo + ((hi - lo) * i) / STEPS, fall, p); if (i && (pz - z) * (p.z - z) <= 0 && py + ((p.y - py) * (z - pz)) / (p.z - pz || 1e-6) > y) over++; pz = p.z; py = p.y; } return over % 2 === 1;
}
/** Where on her body: 0 the soles, 1 the hat; lower when she is low. */
export function body(b: Board, at: number, o: Vec3): Vec3 { const h = at * (b.sitting > 0.5 ? 0.95 : b.mode === 'air' ? 1.1 : 1.5 - 0.5 * b.low), l = Math.hypot(b.up.x, b.up.y + 1, b.up.z) || 1; o.x = b.p.x + (b.up.x / l) * h; o.y = b.p.y + ((b.up.y + 1) / l) * h; o.z = b.p.z + (b.up.z / l) * h; return o; }
/** Where a place stands in the picture: -1..1 across and up while it is inside, `deep` metres ahead of the eye. */
export function seen(l: Lens, q: Vec3, o: { x: number; y: number; deep: number }): typeof o {
  const dx = q.x - l.eye.x, dy = q.y - l.eye.y, dz = q.z - l.eye.z, c = Math.cos(l.yaw), s = Math.sin(l.yaw), cp = Math.cos(l.pitch), sp = Math.sin(l.pitch), flat = dx * c + dz * s, half = Math.tan((l.fov * Math.PI) / 360); o.deep = flat * cp + dy * sp; const d = Math.max(0.05, o.deep);
  o.x = (dz * c - dx * s) / (d * half * l.aspect); o.y = (dy * cp - flat * sp) / (d * half); if (o.deep <= 0) o.x = 9; return o;
}
const q: Vec3 = { x: 0, y: 0, z: 0 }, f = { x: 0, y: 0, deep: 0 };
/** How much of her is in the picture: 'whole', 'cut' (feet, hat or one side of her outside) or 'lost' (nothing of her inside). */
export function herInPicture(l: Lens, b: Board): 'whole' | 'cut' | 'lost' {
  let inside = 0, n = 0; const half = Math.tan((l.fov * Math.PI) / 360) * l.aspect; for (const at of [0, 0.35, 0.65, 1]) { seen(l, body(b, at, q), f); const wide = at === 0 || at === 1 ? 0.18 : 0.3, w = wide / (Math.max(0.3, f.deep) * half); for (const to of [-w, w]) { n++; if (Math.abs(f.x + to) < 1 && Math.abs(f.y) < 1) inside++; } } return inside === n ? 'whole' : inside ? 'cut' : 'lost';
}
/** Is one end of her board outside the picture? */
export function boardCut(l: Lens, b: Board): boolean { for (const e of [-1.05, 1.05]) { q.x = b.p.x + b.nose.x * e; q.y = b.p.y + b.nose.y * e; q.z = b.p.z + b.nose.z * e; seen(l, q, f); if (Math.abs(f.x) > 1 || Math.abs(f.y) > 1) return true; } return false; }
/** Metres of water between the eye and her chest. */
export function between(sea: Sea, l: Lens, b: Board): number { const { eye: e } = l; body(b, 0.7, q); const { x, y, z } = q, n = 24, long = Math.hypot(x - e.x, y - e.y, z - e.z); let m = 0; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (wet(sea, e.x + (x - e.x) * t, e.y + (y - e.y) * t, e.z + (z - e.z) * t)) m += long / n; } return m; }
/** Does the water stand between the eye and this part of her (0 the soles, 1 the hat)? Any skin of it does, a thrown lip is a hand's breadth thick. */
export function veiled(sea: Sea, l: Lens, b: Board, at: number): boolean { const { eye: e } = l; body(b, at, q); const { x, y, z } = q, n = Math.ceil(Math.hypot(x - e.x, y - e.y, z - e.z) / 0.3); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (wet(sea, e.x + (x - e.x) * t, e.y + (y - e.y) * t, e.z + (z - e.z) * t)) return true; } return false; }
/** The water has closed over her, chest and hat: no eye can see her, wherever it is. */
export const drowned = (sea: Sea, b: Board): boolean => [0.7, 1].every((at) => { body(b, at, q); return wet(sea, q.x, q.y, q.z); });
/** Is she gone behind the water, chest and hat, though they are out of it? */
export const hidden = (sea: Sea, l: Lens, b: Board): boolean => veiled(sea, l, b, 0.7) && veiled(sea, l, b, 1) && !drowned(sea, b);
