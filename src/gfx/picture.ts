// Everything that is drawn, in the order it has to happen.

import { Group, Vector3 } from 'three';
import type { Moment, Part } from '../game/moment.ts';
import { clamp, clamp01, smooth } from '../core/math.ts';
import { Foam } from './foam.ts';
import { Shared } from './shared.ts';
import { Sky } from './sky.ts';
import { sharpen } from './textures.ts';
import { View } from './view.ts';
import { upOf, Water } from './water.ts';
import type { Rip } from '../world/layout.ts';
import type { Ground } from '../sea/ground.ts';

/** How much the device can afford. */
export interface Quality { readonly near: { cols: number; rows: number; flatFront: number; flatBack: number }; readonly far: { cols: number; rows: number; lines: number }; readonly foam: number; readonly samples: number }
export const FINE: Quality = { near: { cols: 352, rows: 100, flatFront: 24, flatBack: 12 }, far: { cols: 160, rows: 36, lines: 16 }, foam: 1024, samples: 4 };
export const LIGHT: Quality = { near: { cols: 224, rows: 72, flatFront: 14, flatBack: 8 }, far: { cols: 112, rows: 26, lines: 12 }, foam: 512, samples: 2 };

export class Picture implements Part {
  readonly shared = new Shared(); readonly view: View; readonly sky: Sky; readonly water: Water; readonly foam: Foam;
  /** Things that stand in the world: their places are relative to the origin. */ readonly world = new Group(); draws = true;
  /** It also draws while the sea stands still, when the light turns or the window changes. */ readonly always = true; /** Draw once more although nothing moved. */ stale = true;
  private wake = 0; private seen = -1; private owed = 0; private skipped = 0; private readonly was = { x: NaN, z: 0, press: 0, side: 0, air: 0 }; private readonly look = new Vector3();
  constructor(canvas: HTMLCanvasElement, ground: Ground, q: Quality, rips: readonly Rip[] = []) {
    this.view = new View(canvas, this.shared); this.view.samples = q.samples; this.sky = new Sky(this.shared);
    this.water = new Water(this.view.renderer, this.shared, ground, { near: { ...q.near, lines: 3, crowd: 5.3 }, far: { ...q.far, flatFront: 6, flatBack: 4, crowd: 4.6 } }, rips); this.foam = new Foam(this.shared, this.water, q.foam, q.foam < 1024 ? 208 : 320); this.view.scene.add(this.water.group, this.sky.mesh, this.world);
  }
  update(m: Moment): void {
    if (m.flow.still && !this.stale && this.seen === m.light.hour + m.light.shown) return; this.stale = false; this.seen = m.light.hour + m.light.shown;
    const { shared: { u }, view, foam } = this, b = m.board, r = view.renderer, still = m.flow.still; r.info.reset(); this.shared.light(m.light); u.uT.value = m.sea.t; u.uOrigin.value.set(m.ox, m.oz);
    if (!still) this.trail(m); this.owed += still ? 0 : m.dt; if (!this.draws && ++this.skipped % 6) return; const since = this.owed; // while nobody looks the water is painted more seldom
    this.water.bear(m.sea, b.o.x, b.o.z, b.nose.x, b.nose.z, b.mode === 'ride' ? 1 : 0); this.water.update(m.sea, b.p.x, b.p.z, m.ox, m.oz, upOf(b), b.cover); this.water.rush.step(m.lens.eye.x, m.lens.eye.z, b.cover, this.owed); foam.update(r, this.owed, b.p.x, b.p.z, m.ox, m.oz, b.mode === 'ride' ? smooth(2.5, 5, b.speed) * (1 - smooth(0.6, 0.85, b.rail)) * smooth(0.04, 0.12, ((m.lens.eye.x - b.p.x) * b.up.x + (m.lens.eye.y - b.p.y) * b.up.y + (m.lens.eye.z - b.p.z) * b.up.z) / Math.max(1, Math.hypot(m.lens.eye.x - b.p.x, m.lens.eye.y - b.p.y, m.lens.eye.z - b.p.z))) /* only where the eye sees her deck, and not on her rail: there it would bare the fins */ : 0); this.owed = 0; if (!this.draws) return;
    const l = m.lens, a = l.aim(), c = view.camera; c.position.set(l.eye.x - m.ox, l.eye.y, l.eye.z - m.oz); u.uEye.value.copy(c.position); if (c.fov !== l.fov) { c.fov = l.fov; c.updateProjectionMatrix(); } c.lookAt(this.look.set(a.x - m.ox, a.y, a.z - m.oz)); c.updateMatrixWorld(); view.look.under.value = l.under; u.uBelow.value = l.under > 0 ? (l.below(m.sea.heightAt(l.eye.x, l.eye.z)) ? 1 : 0.4) : 0; view.look.fresh.value = still ? 1 : l.comes(since);
    this.water.reflect(l.eye.x, l.eye.z); this.stale = !this.sky.update(r, m.light.hour + m.light.bearing + m.light.shown); view.draw();
  }
  /** What the board leaves on the water: one strip along the way it went, one board wide, two where the rail bites hard. */
  private trail(m: Moment): void {
    const b = m.board, o = b.o; this.was.air = b.mode === 'ride' ? 0 : b.mode === 'air' ? this.was.air + m.dt : 9; const drips = 1 - this.was.air / 0.32; /* what runs off the tail in the air draws the track out to a point */ if (drips <= 0) { this.was.x = NaN; return; } const x = o.x, z = o.z; if (Number.isNaN(this.was.x) || Math.hypot(x - this.was.x, z - this.was.z) > 6) { this.was.x = x; this.was.z = z; return; }
    this.wake += Math.hypot(x - this.was.x, z - this.was.z); if (this.wake < 0.35) return; const dx = x - this.was.x, dz = z - this.was.z, l = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx), ease = 1 - Math.exp(-l / 1.1), press = this.was.press += (clamp01(b.rail * 1.2 + b.surge * 0.5) - this.was.press) * ease /* metres, not moments: a turn begins and ends in a taper */, over = this.was.side += (b.railSide - this.was.side) * ease, going = smooth(1.2, 4.5, b.speed) * (1 - b.sitting) * drips, nx = -dz / l, nz = dx / l;
    const drawn = clamp(Math.hypot(o.es.x, o.es.y, o.es.z) / Math.max(0.2, o.sh.b + 2 * o.sh.a * o.s), 0.45, 2), wide = ((0.2 + 0.22 * press) * going * Math.hypot(dx, dz * drawn)) / (l * drawn) + this.foam.blur; // on the wall a metre of water at rest is drawn out or pressed together: as wide as it shall look there
    const cx = (x + this.was.x) / 2, cz = (z + this.was.z) / 2, side = over * 0.18 * press; this.foam.mark(cx + nx * side, cz + nz * side, l * 0.75 + 0.1, wide, a, (0.95 + 0.3 * press) * going, (0.22 + 0.4 * press) * going, (0.5 + 0.4 * press) * going, true); // who drifts or sits leaves no wake
    this.was.x = x; this.was.z = z; this.wake = 0;
  }
  /** Lets the parts leave foam on the water. */
  listen(m: Moment): void { m.mark = (x, z, along, wide, angle, foam, milk, glow) => this.foam.mark(x, z, along, wide, angle, foam, milk, glow); }
  /** How sharp the pattern of the water stays toward the horizon: 8 at best, 2 on a phone, 1 is a blur. */
  set sharp(n: number) { const { uRipple, uFlutes, uLace } = this.water.u; for (const t of [uRipple, uFlutes, uLace]) sharpen(this.view.renderer, t!.value, n); }
  resize(w: number, h: number): void { this.view.resize(w, h); this.stale = true; }
}
