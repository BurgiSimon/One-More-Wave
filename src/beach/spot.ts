// Where everything stands on a beach when the day ends: she, the fire, the
// board, the lens. Rule 3 of design/gdd/beach-and-print.md with the framing of
// the art bible, section 2: the disc is in the picture whenever it can be.

import data from '../../data/beach.json' with { type: 'json' };
import { clamp, lerp, smooth, wrapAngle } from '../core/math.ts';
import { noise1 } from '../core/rng.ts';
import { shortest } from '../sea/field.ts';
import type { Beach } from '../world/layout.ts';
import type { World } from '../world/world.ts';

const RAD = Math.PI / 180, S = data.seat;
export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; fov: number }
export interface Place { readonly x: number; readonly y: number; readonly z: number }
/** One evening's stage. World places; yaw 0 looks along +x, PI / 2 along +z, growing to the right. */
export interface Spot {
  readonly beach: Beach; /** Which way the sea lies. */ readonly out: number; /** Which way the picture looks. */ readonly view: number; /** +1: the light stands to the right of straight out. */ readonly side: 1 | -1;
  readonly seat: Place & { readonly yaw: number }; readonly fire: Place; readonly board: Place & { readonly yaw: number; readonly lean: number };
}

/** Height of the sand: the ground of the world with low dunes on it, flat again toward the water. */
export function sandAt(w: World, x: number, z: number): number { const h = w.land(x, z); if (h < 0.1) return h; const k = smooth(0.15, 0.9, h); return h + k * (0.07 * noise1((x * 0.8 + z * 0.6) / 5.3, 21) + 0.05 * noise1((z * 0.8 - x * 0.6) / 3.1, 22)); }

/** The angle between the middle of the picture and something at `share` of its width. */
const aside = (share: number, fov: number, aspect: number): number => Math.atan((share - 0.5) * 2 * Math.tan((fov * RAD) / 2) * aspect);

const L = data.lens, U = L.upright, tall = (aspect: number): number => smooth(1.05, 0.72, aspect), shot = (k: keyof typeof U, aspect: number): number => lerp(L[k], U[k], tall(aspect));

/** Sets the scene on the copy of `beach` nearest to (x, z). `disc` is the yaw at which sun or moon stands, `up` its height in degrees. */
export function spotFor(w: World, beach: Beach, x: number, z: number, disc: number, up: number, aspect: number): Spot {
  const bx = x + shortest(beach.x - x), bz = z + shortest(beach.z - z), out = beach.yaw, ox = Math.cos(out), oz = Math.sin(out); let far = 2; while (far < 16 && w.land(bx - ox * far, bz - oz * far) < S.height) far += 0.25;
  // the picture turns along the shore until the disc stands in it; light from behind the island, or from high up, leaves a quieter turn
  const to = wrapAngle(disc - out), side = to >= 0 ? 1 : -1, most = shot('mostTurn', aspect) * RAD, seen = Math.abs(to) < most + aside(1, shot('fov', aspect), aspect) - 3 * RAD && up < 26 && up > -5;
  const view = out + (seen ? clamp(to - aside(shot(side > 0 ? 'discRight' : 'discLeft', aspect), shot('fov', aspect), aspect), -most, most) : side * 42 * RAD), at = (px: number, pz: number): Place => ({ x: px, y: sandAt(w, px, pz), z: pz }), step = (p: Place, a: number, ahead: number, right: number): Place => at(p.x + Math.cos(a) * ahead - Math.sin(a) * right, p.z + Math.sin(a) * ahead + Math.cos(a) * right);
  const seat = at(bx - ox * far, bz - oz * far); return { beach, out, view, side, seat: { ...seat, yaw: view + side * S.turnToDisc * RAD }, fire: step(seat, view, S.fireAhead, S.fireRight), board: { ...step(seat, view, S.boardAhead, shot('boardRight', aspect)), yaw: view + 0.5 * side, lean: S.boardLean * RAD } };
}
/** Where the eye rests over a stage, in a picture of this shape. */
export function lensFor(w: World, s: Spot, aspect: number, out: Pose): Pose {
  const fov = shot('fov', aspect), look = s.view + aside(shot('she', aspect), fov, aspect), back = shot('back', aspect); out.x = s.seat.x - Math.cos(look) * back; out.z = s.seat.z - Math.sin(look) * back; out.y = sandAt(w, out.x, out.z) + shot('up', aspect); out.yaw = s.view; out.pitch = -Math.atan((0.5 - shot('horizon', aspect)) * 2 * Math.tan((fov * RAD) / 2)); out.fov = fov; return out;
}

/** Where the island's rip carries her out again, and which way: 60 to 125 m off the sand, where the next wave is soonest. */
export function ripStart(w: World, beach: Beach, x: number, z: number): { x: number; z: number; yaw: number } {
  const bx = x + shortest(beach.x - x), bz = z + shortest(beach.z - z), near = (px: number, pz: number): readonly [number, number] => [bx + shortest(px - bx), bz + shortest(pz - bz)], { rips } = w.layout, rip = rips.find((r) => Math.hypot(shortest(r.path[0]![0] - beach.rx), shortest(r.path[0]![1] - beach.rz)) < 30), path = rip ? rip.path.map(([px, pz]) => near(px, pz)) : [near(beach.rx, beach.rz), near(beach.rx, beach.rz + 80)];
  const { near: least, far: most } = data.leave, rock = { d: 99, x: 0, z: 0 }; let best = { x: path[0]![0], z: path[0]![1], yaw: Math.PI / 2 }, cost = Infinity, out = Infinity; w.settle(best.x, best.z);
  for (let i = 0; i < path.length - 1; i++) { const [ax, az] = path[i]!, dx = path[i + 1]![0] - ax, dz = path[i + 1]![1] - az, l = Math.hypot(dx, dz); for (let on = 0; on < l; on += 14) { const px = ax + (dx / l) * on, pz = az + (dz / l) * on, d = Math.hypot(px - bx, pz - bz); w.rock(px, pz, rock); const off = Math.max(0, least - d, d - most); if (w.land(px, pz) > -1.2 || rock.d < 10 || off > out) continue; // looking for a wave takes long: only where it can count
      const now = w.meet(px, pz)?.t ?? 60; if (off < out || now < cost) { cost = now; out = off; best = { x: px, z: pz, yaw: Math.atan2(dz, dx) }; } } } return best;
}
