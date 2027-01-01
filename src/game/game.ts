// The game: one moment after the other. Everything that can be seen or heard is
// a part that is told the moment; nothing here knows how a part works.

import { Vector3 } from 'three';
import { clamp } from '../core/math.ts';
import { makeRng } from '../core/rng.ts';
import { DayClock } from '../light/clock.ts';
import { Light } from '../light/light.ts';
import { Lens } from '../lens/lens.ts';
import { Board, hands, type Hands, type RideEvent } from '../ride/board.ts';
import { Ghost } from '../ride/ghost.ts';
import { World } from '../world/world.ts';
import type { Layout } from '../world/layout.ts';
import { Flow } from './flow.ts';
import type { Moment, Part } from './moment.ts';
import { Settings } from './settings.ts';

/** How high she trims on the title, metres of a wave of size 1 behind the crest. */ const SHOW = -2.8;

export class Game {
  readonly world: World; readonly board: Board; readonly lens = new Lens(); readonly light = new Light(); readonly clock = new DayClock(); readonly ghost: Ghost; readonly hands: Hands = hands(); readonly flow = new Flow(); readonly settings: Settings;
  readonly parts: Part[] = []; readonly events: { e: RideEvent; v: number }[] = [];
  /** Who rides: the player, or the ghost behind the title. */ ghostly = true;
  t = 0; readonly moment: Moment; private readonly probe = new Vector3();
  constructor(layout: Layout, seed = 7, settings = new Settings()) {
    this.settings = settings;
    this.world = new World(layout, seed); this.ghost = new Ghost(makeRng(seed)); this.board = new Board(this.world); this.lens.land = (x, z) => this.world.land(x, z); this.board.on = (e, v) => this.events.push({ e, v });
    this.moment = { dt: 0, t: 0, ox: 0, oz: 0, board: this.board, sea: this.world.sea, world: this.world, lens: this.lens, light: this.light, clock: this.clock, flow: this.flow, settings, events: this.events, heard: [], splashes: [], seat: null, day: null, mark: () => {} };
  }
  /** Puts her on the water at (x, z) with the sea in full swing. */
  start(x: number, z: number, heading = 0, t = 300): void { const { world: w, board: b } = this; w.sea.t = t; w.settle(x, z); w.step(0, null); const k = w.sea.lineOf(x, z); b.place(x, k, w.sea.behind(z, w.sea.shape(x, k, b.o.sh)), 8, 0, 1); b.nose.x = Math.cos(heading); b.nose.y = 0; b.nose.z = Math.sin(heading); b.u = { x: b.nose.x * 8, y: 0, z: b.nose.z * 8 }; this.lens.jump(); }
  /** The breaking wave nearest to (x, z) at second `t`; one that runs to `side` is worth a detour. Without `giants`: an ordinary one. */
  waveNear(x: number, z: number, t: number, side = 0, giants = true): { line: number; side: number; cx: number; cost: number } | null {
    const { world: w } = this; w.sea.t = t; w.sea.breaks.length = 0; w.settle(x, z); w.step(0, null); let best = null, least = Infinity;
    for (const q of w.sea.breaks) for (const to of [1, -1]) { const e = to > 0 ? q.reef.right : q.reef.left, zeta = to > 0 ? q.zetaR : q.zetaL; if (!e || (q.reef.deep && !giants) || zeta < 12 || zeta > e.run - 120) continue; const cx = to > 0 ? q.xr : q.xl, cost = Math.hypot(cx - x, w.sea.crestZ(q.line, cx) - z) + (side && to !== side ? 400 : 0) + zeta * 0.5; if (cost < least) { least = cost; best = { line: q.line, side: to, cx, cost }; } }
    return best;
  }
  /** Puts her on the face of that wave, already riding; false when none breaks near. */
  startOnWave(x: number, z: number, t = 300, side = 0, giants = true): boolean {
    const f = this.waveNear(x, z, t, side, giants); if (!f) return false; const { world: w, board: b } = this; w.settle(f.cx, w.sea.crestZ(f.line, f.cx)); b.place(f.cx + f.side * 12, f.line, -4, 11, 0.45, f.side); this.lens.jump(); return true;
  }
  /** She is not on the water (she sits on the sand): the sea goes on without her. */ asleep = false;
  /** How fast time runs, 0..1: comes up softly after a pause. */ private pace = 1; private turn: { f: number; sec: number } | null = null;
  /** Another hour, for tests and tools only (clock-and-light.md, rule 8): the old light blends into the new. */
  pickHour(hour: number): void { if (hour === this.clock.hour) return; this.light.keep(); this.turn = { f: 0, sec: this.lens.calm ? 0.5 : 1.2 }; this.clock.hour = hour; }
  /** True while the picture changes although the sea stands still. */ get turning(): boolean { return this.turn !== null; }
  private shine(dt: number): void { const l = this.light, t = this.turn; l.bearing = this.clock.bearing; l.drift = this.clock.drift; if (t) { t.f += dt / t.sec; if (t.f >= 1) this.turn = null; } if (this.turn) l.turn(this.clock.hour, this.turn.f); else l.at(this.clock.hour); }
  /** Moves everything by `dt` seconds. */
  step(dt: number): void {
    dt = dt > 0 ? Math.min(dt, 0.1) : 1e-4; /* a first frame can last no time at all, and nothing can be divided by that */ const { board: b, world: w, moment: m, flow } = this; m.dt = dt; flow.step(dt);
    if (flow.still) { this.pace = 0; if (this.turn) this.shine(dt); for (const p of this.parts) if (p.always) p.update(m); return; }
    this.pace = Math.min(1, this.pace + dt / 0.6); dt *= this.pace * this.pace * (3 - 2 * this.pace); dt = Math.max(dt, 1e-6); m.dt = dt; const n = Math.max(1, Math.ceil(dt * 119)), h = dt / n; w.settle(b.p.x, b.p.z); b.rests = !this.ghostly && flow.playing; b.carried = this.clock.carried; b.lowStays = this.settings.now.low === 'press'; // the ghost never sits down
    if (this.asleep) for (let i = 0; i < n; i++) w.step(h, null); else { if (this.ghostly && !(flow.stage === 'title' && this.show(b))) this.ghost.think(b, w, this.hands, dt); for (let i = 0; i < n; i++) b.step(h, this.hands, () => w.step(h, b)); }
    this.t += dt; for (const { e, v } of this.events) if (e === 'land') this.lens.nod(v);
    this.lens.update(dt, b, w.sea); if (!this.asleep && flow.stage !== 'title') this.clock.update(dt, b, this.discOut()); this.shine(dt);
    m.t = this.t; m.ox = Math.round(b.p.x / 64) * 64; m.oz = Math.round(b.p.z / 64) * 64; for (const p of this.parts) p.update(m); this.events.length = m.heard.length = m.splashes.length = 0;
  }
  /** The title's hands: nothing is tried. She stands and trims half way up the open face, in the light, ahead of the curl. False where no face runs: then the ghost swims on. */
  private show(b: Board): boolean {
    const st = b.o.st, h = this.hands, to = b.side; if (b.mode !== 'ride' || st.amp < 0.4 || st.near < 2 || st.near > 60 || b.r < -15 || b.r > 2 || b.foam > 0.3 || b.nose.x * to < 0.1) return false;
    const c = 0.2 * (SHOW - b.r) - 0.2 * b.climbing; h.follow = 7; h.low = false; h.lean = to * clamp(Math.sign(c) * Math.max(0.085, Math.abs(c)), -0.6, 0.6); return true; // never quite still: hands off, the board sinks to its own height
  }
  /** Degrees between the disc and the picture's nearest edge, 0 while it is inside. */
  private discOut(): number { const d = this.probe.copy(this.light.sunUp > this.light.moonUp ? this.light.sunDir : this.light.moonDir), l = this.lens, a = Math.atan2(d.z, d.x) - l.yaw, side = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 57.3, half = Math.atan(Math.tan((l.fov * Math.PI) / 360) * l.aspect) * 57.3; return Math.max(0, side - half); }
}
