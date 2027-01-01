// Watches her ride and keeps every ride as a thin line, until the day ends.
// Rules: design/gdd/beach-and-print.md, rule 5.

import data from '../../data/beach.json' with { type: 'json' };
import { damp } from '../core/math.ts';
import { shortest } from '../sea/field.ts';
import type { Moment } from '../game/moment.ts';
import type { Board } from '../ride/board.ts';
import type { Sea } from '../sea/sea.ts';
import type { DayPrint, RideLine } from './print.ts';
import { FALL, flagsOf, pack, thin, unpack, type Sample } from './samples.ts';

const K = data.print, TROUGH = -11, TOPS = [0.4, 2, 3.6];
interface Kept { readonly line: RideLine; readonly long: number; readonly from: number; readonly to: number }

export class Recorder {
  private readonly kept: Kept[] = [];
  private raw: Sample[] = []; private going = false; private swell = 0; private step = 1 / K.perSecond; private since = 0; private solid = 0; private lastX = 0; private run = 0; private rail = 0; private turns = 0; private flips = 0; private wasAir = false; private readonly at = { x: 0, y: 0, z: 0 };
  /** Rides of this day so far. */
  get rides(): number { return this.kept.length; }

  /** Once a picture, after the clock. */
  update(m: Moment): void {
    const { board: b, clock: c } = m, playing = m.flow.stage === 'play'; let fell = b.mode === 'under'; for (const { e } of m.events) { if (e === 'fall') fell = true; if (e === 'flip') this.flips++; }
    if (this.going && (!playing || !c.carried || fell || (c.pulled && b.line !== this.swell))) this.close(fell);
    if (!this.going) { this.flips = 0; if (!playing || !c.carried || !c.pulled || fell) return; this.going = true; this.raw = []; this.swell = b.line; this.step = 1 / K.perSecond; this.since = this.step; this.solid = this.run = this.turns = 0; this.lastX = b.p.x; this.rail = b.rail; this.wasAir = false; }
    this.run += shortest(b.p.x - this.lastX); this.lastX = b.p.x; this.rail = damp(this.rail, b.rail, 1 / K.railSmooth, m.dt); const air = b.mode === 'air';
    if (air && !this.wasAir) this.turns = this.flips = 0; this.wasAir = air; if (air) this.turns = Math.max(this.turns, Math.floor(Math.abs(b.spun) / (Math.PI * 2) + K.nearlyRound));
    this.since += m.dt; if (this.since < this.step) return; this.since = Math.min(this.since - this.step, this.step);
    this.raw.push(this.look(b, m.sea, m.clock.hour, air)); if (c.pulled) this.solid = this.raw.length;
    if (this.raw.length >= K.buffer) { this.raw = this.raw.filter((_, i) => i % 2 === 0); this.solid = Math.ceil(this.solid / 2); this.step *= 2; }
  }
  private look(b: Board, sea: Sea, hour: number, air: boolean): Sample {
    const { sh, x } = b.o, y = (s: number): number => { sea.point(x, sh.c + s * (sh.b + sh.a * s), this.at); return this.at.y; }, low = y(TROUGH); let top = low; for (const s of TOPS) top = Math.max(top, y(s));
    return { a: this.run, h: Math.max(0, b.p.y - low), lip: top - low, rail: air ? 0 : this.rail, hour, flags: flagsOf(!air && b.cover > 0.5, air, air ? this.turns + this.flips : 0) };
  }
  /** The ride is over: keeps it when it was one. */
  private close(fell: boolean): void { this.going = false; const ride = this.ridden(fell); if (ride) { this.kept.push(ride); fit(this.kept); } }
  /** This ride as far as it has come, null while it is too short to count. It only looks: the ride may go on. */
  private ridden(fell: boolean): Kept | null {
    const raw = this.raw.slice(0, fell ? this.raw.length : this.solid), n = raw.length; if (n < 2 || (n - 1) * this.step < K.leastSeconds) return null;
    let lo = Infinity, hi = -Infinity; for (const s of raw) { lo = Math.min(lo, s.a); hi = Math.max(hi, s.a); } if (hi - lo < K.leastMetres) return null;
    const way = raw[n - 1]!.a >= raw[0]!.a ? 1 : -1, least = way > 0 ? lo : -hi, drawn = raw.map((s) => ({ ...s, a: way * s.a - least })); if (fell) drawn[n - 1]!.flags |= FALL;
    const list = thin(drawn, K.tolerance, K.most); return { line: { way, n: list.length, data: pack(list) }, long: hi - lo, from: raw[0]!.hour, to: raw[n - 1]!.hour };
  }
  /** The rides of the day so far, to be kept until the next visit: also the one she is on, for the page may close before it ends. */
  keep(): readonly RideLine[] { const now = this.going ? this.ridden(false) : null; return (now ? fit([...this.kept, now]) : this.kept).map((k) => k.line); }
  /** Goes on with the rides of the last visit. */
  restore(rides: readonly RideLine[]): void { this.kept.splice(0); for (const line of rides) try { const list = unpack(line.data); if (list.length < 2) continue; const a = list.map((s) => s.a); this.kept.push({ line, long: Math.max(...a) - Math.min(...a), from: list[0]!.hour, to: list[list.length - 1]!.hour }); } catch { /* damaged: this ride is left out, the evening goes on */ } }
  /** Ends the day and starts a new one: the print, or null when there was no ride. */
  end(place: string, now: Date): DayPrint | null {
    if (this.going) this.close(false); const list = this.kept.splice(0); if (!list.length) return null; const two = (v: number): string => String(v).padStart(2, '0'), date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
    return { id: `${date}-${now.getTime().toString(36)}`, date, place, from: list[0]!.from, to: list[list.length - 1]!.to, rides: list.map((k) => k.line) };
  }
}
/** A day keeps so many rides: of one more the shortest goes, never the first or the last. */
function fit(rides: Kept[]): Kept[] { if (rides.length > K.ridesKept) { let at = 1; for (let i = 1; i < rides.length - 1; i++) if (rides[i]!.long < rides[at]!.long) at = i; rides.splice(at, 1); } return rides; }
