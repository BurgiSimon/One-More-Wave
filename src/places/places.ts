// Everything that stands in the sea and is not alive: islands with what grows and
// lives on them, the lighthouse, bells, boats, fires, rocks, and the white water
// around them. The sea repeats, so everything is drawn at the copy nearest to the
// eye; far ones sink behind the horizon into the haze. Design: art bible 7,
// clock-and-light rule 9. Numbers: data/places.json.

import { Group, Mesh, Vector2, Vector3, Vector4, type BufferGeometry } from 'three';
import data from '../../data/places.json' with { type: 'json' };
import { clamp01, smooth, TAU } from '../core/math.ts';
import { hash2, makeRng, noise1 } from '../core/rng.ts';
import type { Moment, Part } from '../game/moment.ts';
import type { Shared, Uniforms } from '../gfx/shared.ts';
import { shortest } from '../sea/field.ts';
import type { Beach } from '../world/layout.ts';
import type { Island } from '../world/terrain.ts';
import type { World } from '../world/world.ts';
import { Bell, fleet, type Boat } from './afloat.ts';
import { carved } from './carve.ts';
import { Crowd } from './crowd.ts';
import { Glow, GLOW } from './glow.ts';
import { land } from './land.ts';
import { boat, BOAT_LAMP, boulder, buoy } from './made.ts';
import { solid } from './paint.ts';
import { Casts } from './shade.ts';
import { Shape } from '../gfx/shape.ts';
import { Lane, Piles, Surf } from './shore.ts';
import { furnish, pier, type Lights } from './sites.ts';
import { Tide, TIDES } from './tide.ts';

type Tint = readonly [number, number, number]; const drop = { x: 0, y: 0, z: 0 };
/** Colours of lights, linear: fire, `#FFB85C` windows, `#FFD98A` lamps (art bible 7). */
const FIRE: Tint = [1, 0.34, 0.08], WINDOW: Tint = [1, 0.48, 0.107], LAMP: Tint = [1, 0.694, 0.254];
interface Standing { readonly isle: Island; readonly beach: Beach | null; readonly mesh: Mesh; readonly u: Uniforms; readonly near: number; readonly far: readonly [number, number]; readonly lights: Lights; readonly surf: Surf; readonly tide: Tide; /** What `boxes` says of its mesh. */ readonly boxes: Float64Array; /** Where its nearest copy is, and how far it has gone over the horizon. */ x: number; z: number; gone: number }

/** Boxes that hold every triangle of a mesh, one for each square of 40 m: the middle and half the sides, one after the other, with the 3 m that wind can bend a palm. One ball around an island reaches so far that it is in the picture when nothing of the island is. */
export function boxes(g: BufferGeometry): Float64Array {
  const p = g.getAttribute('position').array, index = g.index!.array, by = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3) { const at = index[i]! * 3, k = Math.floor(p[at]! / 40) * 1000 + Math.floor(p[at + 2]! / 40); let b = by.get(k); if (!b) by.set(k, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); for (let j = 0; j < 9; j++) { const a = j % 3, v = p[index[i + ((j / 3) | 0)]! * 3 + a]!; b[a] = Math.min(b[a]!, v); b[a + 3] = Math.max(b[a + 3]!, v); } }
  return Float64Array.from([...by.values()].flatMap(([x, y, z, X, Y, Z]) => [(x! + X!) / 2, (y! + Y!) / 2, (z! + Z!) / 2, (X! - x!) / 2 + 3, (Y! - y!) / 2 + 3, (Z! - z!) / 2 + 3]));
}

export class Places implements Part {
  /** While the menu stops the sea only the lights are kept: the hour can be changed there. */ readonly always = true;
  /** Goes into `picture.world`. */ readonly group = new Group(); readonly bells: readonly Bell[]; readonly boats: readonly Boat[];
  private readonly standing: Standing[] = []; private readonly glow: Glow; private readonly buoys: Crowd; private readonly hulls: Crowd; private readonly rocks: Crowd; private readonly lanes: Lane[]; private readonly piles: Piles[]; private readonly world: World; /** Metres from which an island is drawn from fewer triangles in a picture that lies on its side. */ private readonly lying: number;
  /** The lamps come up slowly when the stars are out, 0..1. */ private lamp = -1; /** Far land keeps to the haze behind the name of the game and comes out of it when the name goes, 0..1. */ private hazy = 0; private readonly common: Uniforms = { uUp: { value: 10 }, uLamp: { value: 0 }, uGale: { value: 1 } };
  constructor(shared: Shared, world: World, seed = 7, lying = data.sight.coarse) {
    this.world = world; this.lying = lying; const { layout } = world, calmly = { ...new Casts().uniforms, uPath: { value: new Vector4(0, 0, 0, -1) }, uInland: { value: new Vector2(1, 0) }, uGone: { value: 0 }, uHigh: { value: 5 }, uBlaze: { value: new Vector4(0, -99, 0, 0) }, uGround: { value: new Vector3(0, 0, 1) } };
    for (const i of layout.islands) {
      const s = new Shape(), g = i.look === 'eye' || i.look === 'sisters' ? carved(i, s) : land(i, s); const casts = new Casts(), lights = furnish(i, s, makeRng(seed * 101 + i.id), layout.rocks, casts, g.shore, g.edge); s.index.splice(g.fine, 0, ...s.extra); const near = s.index.length, bare = g.fine + s.extra.length; for (const k of g.coarse) s.index.push(k); if (g.edge.length > TIDES) throw new Error(`${i.name}: ${g.edge.length} places on its shore, ${TIDES} fit`);
      const tide = new Tide(g.edge), u: Uniforms = { ...this.common, uTide: { value: tide.at }, uAshore: { value: new Vector4() }, uGround: { value: new Vector3(data.ashore.sandDown, data.ashore.greenUp, g.step) }, uBlaze: { value: new Vector4(0, -99, 0, 0) }, uGone: { value: 0 }, uHigh: { value: i.height }, uPath: { value: new Vector4(...(lights.way ?? [0, 0, 0, -1])) }, uInland: { value: new Vector2(-Math.cos(i.beach?.yaw ?? 0), -Math.sin(i.beach?.yaw ?? 0)) }, ...casts.uniforms }, mesh = new Mesh(s.geometry(), solid(shared, u));
      this.group.add(mesh); this.standing.push({ isle: i, beach: i.beach, mesh, boxes: boxes(mesh.geometry), u, near, far: [bare, near - bare + g.coarse.length], lights, surf: new Surf(i, g.shore, new Float32Array(g.shore.length), seed), tide, x: i.x, z: i.z, gone: 0 });
    }
    this.bells = layout.buoys.map((b, k) => new Bell(b, k, seed)); this.boats = fleet(layout, seed); this.lanes = layout.rips.map((r, k) => new Lane(r, k, seed)); this.piles = layout.islands.flatMap((i) => layout.rocks.flatMap((r) => { const p = pier(i, r); return p ? [new Piles(i.x + p.x, i.z + p.z, p.long, p.way)] : []; })); const u = { ...this.common, ...calmly };
    this.buoys = new Crowd(shared, buoy(), this.bells.length, u); this.hulls = new Crowd(shared, boat(), this.boats.length, u); this.rocks = new Crowd(shared, boulder((a, f) => 0.62 * (1 - f) ** 0.5 * (0.75 + 0.5 * noise1(a * 1.3 + 4, 71)) + 0.12 * hash2(Math.round(a * 9), Math.round(f * 20), 8)), layout.rocks.length, u); this.glow = new Glow(shared); this.group.add(this.buoys.mesh, this.hulls.mesh, this.rocks.mesh, this.glow.mesh);
  }

  /** `still`: nothing moves, only the picture may have changed its shape or its hour. */
  update(m: Moment, still = m.flow.still): void {
    this.hazy = m.flow.stage === 'title' ? 1 : clamp01(this.hazy - m.dt / data.sight.clears);
    const { glow, common } = this, { light } = m, L = data.light, calm = m.settings.now.lens === 'calm', lit = light.stars > L.stars ? 1 : 0; this.lamp = this.lamp < 0 ? lit : clamp01(this.lamp + (lit ? 1 : -1) * (m.dt / L.seconds)); common.uUp!.value = light.sunUp; common.uLamp!.value = this.lamp; common.uGale!.value = calm ? 0.6 : 1; glow.day.value = clamp01(smooth(-6, 14, light.sunUp)); glow.clear(m.ox, m.oz);
    let room: number = data.shore.marks; for (const s of this.standing) { this.stand(s, m); if (s.gone >= 1) continue; if (!still) { room -= s.surf.update(m, s.x, s.z, room); if (s.gone < 0.4) s.tide.update(m.sea, s.x, s.z, m.lens.eye.x, m.lens.eye.z, m.dt); } this.shine(s, m, calm); }
    if (!still) { for (const l of this.lanes) l.update(m); for (const p of this.piles) p.update(m); } this.float(m, still); glow.send();
  }

  /** Puts an island at its copy nearest to the eye. */
  private stand(s: Standing, m: Moment): void {
    const e = m.lens.eye, dx = shortest(s.isle.x - e.x), dz = shortest(s.isle.z - e.z), [from, to] = data.sight.fade as [number, number]; s.x = e.x + dx; s.z = e.z + dz; const gone = (s.gone = clamp01((Math.max(Math.abs(dx), Math.abs(dz)) - from) / (to - from))); if (gone >= 1) { s.mesh.visible = false; return; }
    s.mesh.position.set(s.x - m.ox, -gone * gone * data.sight.sink * s.isle.height, s.z - m.oz); s.u.uGone!.value = Math.max(gone * (0.4 + 0.6 * gone), this.hazy * smooth(data.sight.hazy[0]!, data.sight.hazy[1]!, Math.hypot(dx, dz))); // she sits on its beach: the sand there is drawn by the beach itself, and she looks out to sea, so of the land only its ends are seen
    const here = this.seated(s, m), g = s.mesh.geometry, near = !here && Math.hypot(dx, dz) < (m.lens.aspect > 1 ? this.lying : data.sight.coarse); g.setDrawRange(near ? 0 : s.far[0], near ? s.near : s.far[1]);
    const a = s.u.uAshore!.value as Vector4; if (here) a.set(shortest(m.seat!.x - s.x), shortest(m.seat!.z - s.z), 56, 80); else a.w = 0;
    s.mesh.visible = m.lens.showsAny(s.x, s.mesh.position.y, s.z, s.boxes);
  }
  private seated(s: Standing, m: Moment): boolean { return !!m.seat && !!s.beach && this.world.beach(m.seat.x, m.seat.z, 20) === s.beach; }

  /** Fire, windows and the lamp of an island. */
  private shine(s: Standing, m: Moment, calm: boolean): void {
    const { glow } = this, { lights: l, isle, gone } = s, { light } = m, e = m.lens.eye, there = 1 - gone, blaze = s.u.uBlaze!.value as Vector4, F = data.fire, dusk = smooth(12, -2, light.sunUp); blaze.w = 0; if (gone > 0.7) return;
    const faces = (x: number, z: number): number => (s.beach ? smooth(-0.1, 0.3, (Math.cos(s.beach.yaw) * (e.x - x) + Math.sin(s.beach.yaw) * (e.z - z)) / Math.max(1, Math.hypot(e.x - x, e.z - z))) : 0);
    if (l.fire && !this.seated(s, m)) {
      const x = s.x + l.fire.x, z = s.z + l.fire.z, y = l.fire.y, wander = 1 + F.wander * (noise1(m.t * 4.1, isle.id) + 0.4 * noise1(m.t * 6.7, isle.id + 9)), front = faces(x, z); blaze.set(x - m.ox, y + 0.7, z - m.oz, F.glow * wander * (0.12 + 0.88 * dusk)); glow.add(GLOW.flame, x, y, z, 1.05 * (0.9 + 0.1 * wander), there, FIRE, isle.id); glow.add(GLOW.halo, x, y + 0.7, z, 9 * wander, (0.10 + 0.5 * dusk) * there, FIRE, 0, x, y, z, F.hazeUp);
      glow.add(GLOW.smoke, x, y + 0.8, z, F.smokeTall, there * smooth(F.sunFrom, F.sunFull, light.sunUp) * 0.92 + there * 0.10 * dusk, FIRE, isle.id * 3.7, 7, 0, 15, F.smokeWide, true); if (dusk > 0.05) { for (let k = 0; k < F.sparks; k++) glow.add(GLOW.spark, x, y, z, 5, dusk * there, FIRE, k * 7 + isle.id); const w = s.beach!, d = Math.max(1, Math.hypot(e.x - x, e.z - z)), cx = (e.x - x) / d, cz = (e.z - z) / d, ox = Math.cos(w.yaw), oz = Math.sin(w.yaw), sea = Math.max(2, (w.x - isle.x + s.x - x) * ox + (w.z - isle.z + s.z - z) * oz) + 1.5, r = sea / Math.max(0.35, cx * ox + cz * oz); this.road(m, x, y + 0.9, z, 0.62 * dusk * wander * front * there, FIRE, x + cx * r, z + cz * r, 1.6); }
    }
    for (const h of l.huts) { const on = smooth(h.sun + 0.35, h.sun - 0.35, light.sunUp); if (on > 0) glow.add(GLOW.halo, s.x + h.x, h.y, s.z + h.z, 5, 0.34 * on * there * (0.3 + 0.7 * faces(s.x + h.x, s.z + h.z)), WINDOW); }
    if (l.lamp && this.lamp > 0) {
      const x = s.x + l.lamp.x, z = s.z + l.lamp.z, y = l.lamp.y, k = this.lamp * there, a = (m.t / data.light.turn) * TAU, to = Math.atan2(e.z - z, e.x - x), off = Math.abs(Math.atan2(Math.sin(a - to), Math.cos(a - to))), meets = smooth(0.32, 0, off), d = Math.max(1, Math.hypot(e.x - x, e.z - z)), B = data.light.beam; // it brightens as it turns past, but never blinds
      glow.add(GLOW.halo, x, y, z, 7 + 5 * meets, (0.55 + (calm ? 0.3 : 0.75) * meets) * k, LAMP, 1); for (const [turn, part] of [[0, 1], [Math.PI, 0.35]] as const) { const c = Math.cos(a + turn), q = Math.sin(a + turn), blunt = 1 - 0.82 * (turn ? smooth(2.7, 3.14, off) : meets); glow.add(GLOW.beam, x + c * 1.2, y, z + q * 1.2, 1, 0.26 * part * k * blunt * (calm ? 0.7 : 1), LAMP, 0, x + c * B * part ** 0.5, 6, z + q * B * part ** 0.5, data.light.beamWide * part ** 0.5); }
      const r = isle.rx * 1.02; this.road(m, x, y, z, (0.30 + 0.45 * meets) * k, LAMP, x + ((e.x - x) / d) * r, z + ((e.z - z) / d) * r, 1.8);
    }
  }

  /** The path of light a lamp at (x, y, z) lays on the water, beginning at (fx, fz) and coming toward the eye; a hill of water in between hides it. */
  private road(m: Moment, x: number, y: number, z: number, strength: number, tint: Tint, fx: number, fz: number, wide: number): void {
    const e = m.lens.eye; let over = 0; for (const f of [0.12, 0.3, 0.5, 0.7, 0.88]) { m.sea.point(e.x + (fx - e.x) * f, e.z + (fz - e.z) * f, drop); over = Math.max(over, drop.y - (e.y + (0.25 - e.y) * f)); } this.glow.add(GLOW.path, x, y, z, 1, strength * smooth(1.1, 0.1, over), tint, 0, fx, 0, fz, wide);
  }

  /** Bells, boats and rocks. */
  private float(m: Moment, still: boolean): void {
    const { buoys, hulls, rocks, glow } = this, { lens } = m, e = lens.eye, there = (d: number): number => smooth(1220, 1080, d); buoys.clear(); hulls.clear(); rocks.clear();
    for (const [k, b] of this.bells.entries()) { if (!still) b.update(m); const a = b.at; if (a.far < 760 && lens.shows(a.x, a.y, a.z, buoys.reach)) buoys.add(a.x - m.ox, a.y, a.z - m.oz, smooth(760, 700, a.far), a.yaw, a.leanX, a.leanZ, 0, 0, 0, k); }
    for (const [k, b] of this.boats.entries()) { if (!still) b.update(m); const a = b.at, on = there(Math.max(Math.abs(a.x - e.x), Math.abs(a.z - e.z))); if (on <= 0) continue; if (lens.shows(a.x, a.y, a.z, hulls.reach)) hulls.add(a.x - m.ox, a.y - (1 - on) * 6, a.z - m.oz, 1, a.yaw, a.leanX, a.leanZ, 0, 0, 0, k); if (this.lamp > 0) { const c = Math.cos(a.yaw), n = Math.sin(a.yaw), x = a.x + c * BOAT_LAMP.x + a.leanX * BOAT_LAMP.y, y = a.y + BOAT_LAMP.y - (a.leanX * c + a.leanZ * n) * BOAT_LAMP.x, z = a.z + n * BOAT_LAMP.x + a.leanZ * BOAT_LAMP.y; glow.add(GLOW.halo, x, y, z, 3.4, 0.6 * this.lamp * on, LAMP, 0.5); this.road(m, x, y, z, 0.42 * this.lamp * on, LAMP, x, z, 0.8); } }
    for (const [k, r] of this.world.layout.rocks.entries()) { if (r.ax || r.az) continue; /* a jetty: it stands with its island */ const dx = shortest(r.x - e.x), dz = shortest(r.z - e.z); if (Math.hypot(dx, dz) < 700 && lens.shows(e.x + dx, 0, e.z + dz, r.r * rocks.reach)) rocks.add(e.x + dx - m.ox, 0, e.z + dz - m.oz, r.r * smooth(700, 640, Math.hypot(dx, dz)), 0, 0, 0, r.ax, r.az, 0, k); } buoys.send(); hulls.send(); rocks.send();
  }
}
