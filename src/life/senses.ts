// What an animal can know: where she is and how she moves, what the lens can see,
// how high the water stands. And the ways it can be noticed: a voice, a splash.
// Everything here is plain numbers and runs without a browser.

import data from '../../data/life.json' with { type: 'json' };
import { clamp01, damp, lerp, smooth, type Vec3 } from '../core/math.ts';
import { between, type Rng } from '../core/rng.ts';
import type { Heard, Moment } from '../game/moment.ts';
import { lineShape, lineState } from '../sea/sea.ts';

/** The numbers of data/life.json. Seconds, metres, m/s, beats a second; a pair is "from, to". */
export const LIFE = data;
export const G = 9.81;
/** A number from a pair of data/life.json. */
export const range = (r: Rng, p: readonly number[]): number => between(r, p[0]!, p[1]!);

/** One kind of animal: its behaviour, told the moment like everybody else. */
export interface Kind { update(m: Moment, s: Senses): void; /** She was put somewhere else: everyone starts anew. */ forget(): void; /** Asks for a visit as soon as there is a place for it, within its hours. */ call(): void }

export class Senses {
  /** Her resting place on the water, her pace over it (smoothed), and which way she goes. */ x = 0; z = 0; vx = 8; vz = 0; way = 0; speed = 8;
  /** Seconds she has been carried by a breaking wave, or has gone fast in the open; 0 when not. */ riding = 0; gliding = 0;
  /** Her wave: its line and which way along it she goes. Kept for a moment after she leaves it. */ line = 0; side = 1;
  /** She was put somewhere else since the last step: everyone starts anew. */ moved = false;
  private px = NaN; private pz = 0; private m!: Moment; private readonly f: Vec3 = { x: 1, y: 0, z: 0 }; private th = 1; private tw = 1;
  /** Scratch: how a line lies and what it does, after `crest`. */ readonly shape = lineShape(); readonly state = lineState(); private row = 0; private readonly p: Vec3 = { x: 0, y: 0, z: 0 };

  update(m: Moment): void {
    this.m = m; const b = m.board, l = m.lens, dt = m.dt, x = b.o.x, z = b.o.z, st = b.o.st; this.moved = Number.isNaN(this.px) || Math.hypot(x - this.px, z - this.pz) > 60;
    if (this.moved) { this.vx = b.nose.x * b.speed; this.vz = b.nose.z * b.speed; this.riding = this.gliding = 0; } else if (dt > 0) { this.vx = damp(this.vx, (x - this.px) / dt, 2.5, dt); this.vz = damp(this.vz, (z - this.pz) / dt, 2.5, dt); }
    this.px = this.x = x; this.pz = this.z = z; this.speed = Math.hypot(this.vx, this.vz); if (this.speed > 2) this.way = Math.atan2(this.vz, this.vx);
    const wave = b.mode !== 'under' && st.amp > 0.35 && st.near < 50 && b.r > -16 && b.r < 7 && b.foam < 0.7; if (wave) { this.line = b.line; this.side = b.side; }
    this.riding = wave || (this.riding > 0 && b.mode === 'air') ? this.riding + dt : 0; this.gliding = !wave && b.mode !== 'under' && !m.seat && this.speed > 4.6 ? this.gliding + dt : 0;
    const c = Math.cos(l.pitch); this.f.x = Math.cos(l.yaw) * c; this.f.y = Math.sin(l.pitch); this.f.z = Math.sin(l.yaw) * c; this.th = Math.tan((l.fov * Math.PI) / 360) * 1.1; this.tw = this.th * l.aspect;
  }
  /** Metres from the lens. */
  far(x: number, y: number, z: number): number { const e = this.m.lens.eye; return Math.hypot(x - e.x, y - e.y, z - e.z); }
  /** Could the lens see something `r` metres in radius there? Things smaller than a pixel cannot be seen. */
  seen(x: number, y: number, z: number, r: number): boolean {
    const l = this.m.lens, dx = x - l.eye.x, dy = y - l.eye.y, dz = z - l.eye.z, f = this.f, deep = dx * f.x + dy * f.y + dz * f.z; if (deep < -r) return false; if (l.size(2 * r, Math.max(1, deep)) < 1 / 1300) return false;
    const c = Math.cos(l.yaw), s = Math.sin(l.yaw), side = -dx * s + dz * c, up = -f.y * (dx * c + dz * s) + Math.cos(l.pitch) * dy, d = Math.max(0, deep); return Math.abs(side) < d * this.tw + r * 1.5 && Math.abs(up) < d * this.th + r * 1.5;
  }
  /** Height of the water that rests at (x, z). */
  water(x: number, z: number): number { this.m.sea.point(x, z, this.p); return this.p.y; }
  /** How much broken water lies on this spot, 0..1: from just before a broken wave until its foam has torn. Nobody can be seen under it, and nobody dives into it. */
  foam(x: number, z: number): number { let v = 0; for (const b of this.m.sea.breaks) { if (!b.born || x < b.xl - 4 || x > b.xr + 4) continue; const past = (z - this.m.sea.crestZ(b.line, x)) / Math.max(1, b.size); if (past > -22 && past < 84) v = Math.max(v, smooth(-22, -14, past) * smooth(84, 56, past)); } return v; }
  /** The crest of line k at x: `state` tells what the wave is doing there. Returns its z. */
  crest(x: number, k: number): number { const z = this.m.sea.crestZ(k, x); this.m.sea.state(x, k, z, this.state); this.row = k; return z; }
  /** Height of the top of a wave whose crest is at `z`, after `crest`: a wall is highest at its edge, a lip that throws behind it, a giant further behind. */
  top(x: number, z: number): number { const st = this.state, r = 5.6 + 6 * smooth(1, 2.2, st.phase); if (st.amp <= 1) return this.water(x, z + r); const sh = this.m.sea.shape(x, this.row, this.shape), s = this.m.sea.sOf(r, st, sh); return this.water(x, z + s * (sh.b + sh.a * s)); }
  /** Keeps a place at least `r` metres from her and `e` metres from the lens, without a jump: `up` is where it gives way, 1 up, -1 down. */
  apart(p: Vec3, r: number, e: number, up: number): void { const { board: b, lens: l } = this.m; giveWay(p, b.p.x, b.p.y + 0.9, b.p.z, r, up); giveWay(p, l.eye.x, l.eye.y, l.eye.z, e, up); }
  /** Keeps a flyer out of the line between the lens and her: it goes over it by `r` metres, and is on its way up before it gets there. What flies far below that line covers nobody and stays. */
  over(p: Vec3, r: number): void { const { board: { p: h }, lens: { eye: e } } = this.m, dx = h.x - e.x, dz = h.z - e.z, t = clamp01(((p.x - e.x) * dx + (p.z - e.z) * dz) / (dx * dx + dz * dz || 1)), up = lerp(e.y, h.y + 1, t) + r - p.y; if (up > 0) p.y += up * smooth(2.8 * r, 1.2 * r, Math.hypot(p.x - e.x - dx * t, p.z - e.z - dz * t)) * smooth(3.4 * r, 2.4 * r, up); }
  /** A sound from the world. Inside the tube only the water speaks. */
  say(what: Heard['what'], x: number, y: number, z: number, strength = 1, note = 0): void { if (this.m.board.cover < 0.4) this.m.heard.push({ what, x, y, z, note, strength }); }
  /** Water thrown up where a body met it. `rx, rz` is where that water rests. */
  splash(x: number, y: number, z: number, rx: number, rz: number, size: number, up: number, vx = 0, vz = 0): void {
    this.m.splashes.push({ x, y, z, size, up, vx, vz }); this.m.mark(rx, rz, size * 0.75, size * 0.6, Math.atan2(vz, vx), Math.min(1, 0.35 + size * 0.4), Math.min(1, 0.3 + size * 0.4), Math.min(1, 0.4 + size * 0.5));
  }
}
/** Pushes a place out of a ball, softly from about twice the radius on. */
function giveWay(p: Vec3, x: number, y: number, z: number, r: number, up: number): void {
  const dx = p.x - x, dy = p.y - y + up * r * 0.15, dz = p.z - z, d = Math.hypot(dx, dy, dz); if (d > r * 3) return; const k = d < 1e-3 ? 0 : ((d ** 4 + r ** 4) ** 0.25) / d; if (!k) { p.y = y + up * r; return; } p.x = x + dx * k; p.y = y + dy * k - up * r * 0.15 * smooth(1.6 * r, 3 * r, d); p.z = z + dz * k;
}
/** The angle of a bank that turns a flight of `v` m/s by `turn` radians a second. */
export const bank = (v: number, turn: number, most: number): number => Math.max(-most, Math.min(most, Math.atan((v * turn) / G)));
