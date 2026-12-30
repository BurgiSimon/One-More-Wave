// Measures her: moves the real mesh with the bones, as the graphics card does it.
import type { Vec3 } from '../../../src/core/math.ts';
import { makeBody } from '../../../src/surfer/body.ts';
import { BOARDS, deck } from '../../../src/surfer/boards.ts';
import { B, REST } from '../../../src/surfer/bones.ts';
import type { Now, Rider } from '../../../src/surfer/rider.ts';
import { turnVec } from '../../../src/surfer/turn.ts';
import type { Board, BoardName } from '../../../src/ride/board.ts';
import { trial } from '../../helpers/ride.ts';

export const BODY = makeBody();
const minus = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z, size = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
/** Where a point of the mesh is now, seen from the board's place. */
export function skinned(r: Rider, i: number): Vec3 {
  const o = { x: 0, y: 0, z: 0, w: 0 }, at = { x: 0, y: 0, z: 0 }, p = BODY.position; for (let k = 0; k < 4; k++) { const share = BODY.share[i * 4 + k]! / 255; if (!share) continue; const b = BODY.bone[i * 4 + k]!, q = r.bones.q[b]!, h = REST[b]!, j = r.bones.p[b]!; turnVec(at, q, { x: p[i * 3]! - h.x, y: p[i * 3 + 1]! - h.y, z: p[i * 3 + 2]! - h.z }); o.x += (at.x + j.x) * share; o.y += (at.y + j.y) * share; o.z += (at.z + j.z) * share; o.w += share; } return { x: o.x / o.w, y: o.y / o.w, z: o.z / o.w };
}
/** The points of the soles, front foot and back foot. */
const SOLES = [0, 1].map((s) => { const out: number[] = []; for (let i = 0; i < BODY.position.length / 3; i++) if (BODY.position[i * 3 + 1]! < 0.012 && (s ? -1 : 1) * BODY.position[i * 3]! > 0) out.push(i); return out; });
/** How far the lowest point of each sole is over the deck, metres; below nought it is in the board. */
export function soles(r: Rider, kind: BoardName): [number, number] {
  const shape = BOARDS[kind]; return SOLES.map((all) => Math.min(...all.map((i) => { const p = minus(skinned(r, i), r.deck); return dot(p, r.up) - deck(shape, dot(p, r.nose), dot(p, r.right)); }))) as [number, number];
}
/** Where joint `b` is. */
const joint = (r: Rider, b: number): Vec3 => r.bones.p[b]!;
/** How far a joint stands out of the line between its neighbours, toward `way`; metres. */
const out = (a: Vec3, b: Vec3, c: Vec3, way: Vec3): number => { const l = minus(c, a), k = dot(minus(b, a), l) / (dot(l, l) || 1), d = { x: b.x - a.x - l.x * k, y: b.y - a.y - l.y * k, z: b.z - a.z - l.z * k }; return dot(d, way); };
/** Degrees between two parts of a limb: 0 is straight. */
const bent = (a: Vec3, b: Vec3, c: Vec3): number => { const p = minus(b, a), q = minus(c, b); return (Math.acos(Math.min(1, Math.max(-1, dot(p, q) / (size(p) * size(q))))) * 180) / Math.PI; };
export interface Limbs { /** Knees stand out toward the toes, metres. */ knees: number[]; kneeBend: number[]; /** The elbow's hinge: the forearm goes to the inner side of the upper arm, -1..1. */ elbows: number[]; elbowBend: number[]; /** How much longer than bone the limbs are, metres. */ stretch: number }
export function limbs(r: Rider): Limbs {
  const knees: number[] = [], kneeBend: number[] = [], elbows: number[] = [], elbowBend: number[] = []; let stretch = 0;
  for (const s of [0, 1] as const) {
    const [h, k, f] = [B.thigh[s], B.shin[s], B.foot[s]].map((b) => joint(r, b)) as [Vec3, Vec3, Vec3], toes = turnVec({ x: 0, y: 0, z: 0 }, r.bones.q[B.foot[s]]!, { x: 0, y: 0, z: 1 }); knees.push(out(h, k, f, toes)); kneeBend.push(bent(h, k, f));
    const [u, e, w] = [B.upper[s], B.fore[s], B.hand[s]].map((b) => joint(r, b)) as [Vec3, Vec3, Vec3], point = turnVec({ x: 0, y: 0, z: 0 }, r.bones.q[B.upper[s]]!, { x: 0, y: 0, z: -1 }), l = size(minus(w, e)) || 1; elbows.push(-dot(minus(w, e), point) / l); elbowBend.push(bent(u, e, w));
    for (const [a, b] of [[B.thigh[s], B.shin[s]], [B.shin[s], B.foot[s]], [B.upper[s], B.fore[s]], [B.fore[s], B.hand[s]]] as const) stretch = Math.max(stretch, Math.abs(size(minus(joint(r, a), joint(r, b))) - size(minus(REST[a]!, REST[b]!))));
  } return { knees, kneeBend, elbows, elbowBend, stretch };
}
export const finite = (r: Rider): boolean => [...r.bones.p, ...r.bones.q, r.deck, r.up, r.nose, r.hem, r.wind].every((o) => Object.values(o).every(Number.isFinite)) && r.water.every(Number.isFinite);
/** A turn's length is 1: nothing is squeezed. */
export const whole = (r: Rider): boolean => r.bones.q.every((q) => Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) < 1e-3);
/** A picture of the moment for her, on still or moving water. */
export const now = (board: Board, sea: Now['sea'], more: Partial<Now> = {}): Now => ({ dt: 1 / 60, t: 0, board, sea, events: [], seat: null, calm: false, land: () => 0, ...more });
/** Open water without a wave. */
export const open = (): ReturnType<typeof trial> => { const t = trial([]); t.board.place(0, 40, -30, 8); return t; };
