// What there is to hear right now, as numbers: which curls, how loud, on which
// side, how dull; and which short sounds begin. It reads the moment and knows
// nothing of Web Audio. Sound bible, sections 3, 4 and 6; numbers in data/audio.json.

import data from '../../data/audio.json' with { type: 'json' };
import type { Heard, Moment } from '../game/moment.ts';
import { clamp, clamp01, damp, flat, lerp, smooth, wrapAngle } from '../core/math.ts';
import { makeRng, noise1, type Rng } from '../core/rng.ts';
import { shortest } from '../sea/field.ts';
import { CELERITY, GAP, type Break } from '../sea/sea.ts';
import type { News } from './band.ts';
import { db, toDb } from './dsp.ts';

const S = data.sea, B = data.board, W = data.world;

/** Where the ears are, and which way they face (the lens). */
export interface Ear { x: number; y: number; z: number; yaw: number }
/** How something out there sounds from here. */
export interface Place { /** -1 left .. 1 right. */ pan: number; /** Factor for the distance. */ gain: number; /** Low pass, Hz. */ lp: number; d: number }
export const place = (): Place => ({ pan: 0, gain: 1, lp: S.lpNear, d: 0 });
/** Side, loudness and dullness of a thing at (x, y, z); `ref` is where it has lost 6 dB. The sea repeats: the nearest copy is heard. */
export function hear(ear: Ear, x: number, y: number, z: number, ref: number, o: Place): Place {
  const dx = shortest(x - ear.x), dz = shortest(z - ear.z), d = Math.hypot(dx, y - ear.y, dz), flat = Math.hypot(dx, dz) + 1.2, side = (dx * Math.sin(ear.yaw) - dz * Math.cos(ear.yaw)) / flat, ahead = (dx * Math.cos(ear.yaw) + dz * Math.sin(ear.yaw)) / flat;
  o.d = d; o.pan = S.pan * side; o.gain = 1 / (1 + d / ref); o.lp = Math.max(S.lpFar, S.lpNear / (1 + d / S.lpRef)) * lerp(1, S.behind, smooth(0.15, -0.5, ahead)); return o;
}
/** Loudness of a curl right beside her, dB. Above `tall` it grows slowly: a giant is deep and wide, not a wall of noise that leaves no room for the rest. */
export const curlDb = (power: number, size: number): number => { const usual = Math.min(size, S.curl.tall); return S.curl.gain + toDb(power * (usual / S.curl.size) ** S.curl.sizePower * (size / usual) ** S.curl.giantPower); };
/** Two channels that lie `w` apart, near wide and far narrow. */
export const spread = (d: number): number => lerp(S.curl.wide[0]!, S.curl.wide[1]!, smooth(S.curl.wideAt[0]!, S.curl.wideAt[1]!, d));
/** The hum that says when to stand up. L is the load above rest, 0..1: the pitch climbs, the beating slows and locks. */
export const hum = (L: number): { f: number; beat: number; gain: number } => ({ f: B.hum.f * 2 ** ((B.hum.climb * L) / 12), beat: B.hum.beat * (1 - L) ** 2, gain: L < B.hum.from ? 0 : db(B.hum.gain + B.hum.more * L) });
/** Factor of the rail: how hard it bites, how fast she is. */
export const railGain = (r: number, v: number): number => db(B.rail.gain) * Math.max(B.rail.least, r) ** B.rail.power * (Math.max(0, v) / B.rail.speed) ** 1.5;
export const windGain = (v: number): number => db(Math.min(S.wind.most, S.wind.gain + S.wind.perMs * v));

/** One of the two breaking curls that are heard in their place. */
export interface Curl { brk: Break | null; side: number; gain: number; hollow: number; pan: number; wide: number; lp: number; d: number; /** Speed of its loops. */ rate: number; /** 0..1 while it is being swapped. */ level: number }
/** A short sound to start now. Without a place it is on her. */
export interface Shot { kind: string; gain: number; pan: number; lp: number; wait: number; rate: number; /** Whether the tube shuts it out. */ far: boolean }

/** Gains are factors, not decibels. */
export interface Mix {
  curls: [Curl, Curl]; far: number; face: number; facePan: number; fresh: number; old: number; wind: number; windRate: number; windPan: number; breath: number; bubbles: number;
  rail: number; grain: number; railRate: number; railPan: number; quick: number; hum: number; humF: number; humBeat: number; humLp: number;
  tube: number; under: boolean; sea: number; fire: number; firePan: number; fireLp: number; lull: boolean;
}
const curl = (): Curl => ({ brk: null, side: 1, gain: 0, hollow: 0, pan: 0, wide: 0.1, lp: 700, d: 999, rate: 1, level: 0 });
const mix = (): Mix => ({ curls: [curl(), curl()], far: 0, face: 0, facePan: 0, fresh: 0, old: 0, wind: 0, windRate: 1, windPan: 0, breath: 0, bubbles: 0, rail: 0, grain: 0, railRate: 1, railPan: 0, quick: 0.06, hum: 0, humF: 220, humBeat: 7, humLp: 900, tube: 0, under: false, sea: 1, fire: 0, firePan: 0, fireLp: 700, lull: false });

export class Scene {
  readonly mix = mix(); /** Short sounds since the last `take`. */ readonly shots: Shot[] = []; readonly news: News = { riding: false, tube: false, under: false, home: false, hour: 12, crest: null };
  readonly ear: Ear = { x: 0, y: 1.5, z: 0, yaw: 0 };
  private readonly rnd: Rng; private readonly at = place(); private readonly p = { x: 0, y: 0, z: 0 }; private white = 0; private corner = 0; private readonly whites = [0, 0, 0, 0, 0];
  private tube = 0; private inside = 0; private quiet = 0; private still = 0; private nextLap = 1; private nextThump = 0.4; private heave = 0; private heaveOf: Break | null = null; private dip = 1; private air = 0; private surface = 9;
  private load = 1; private falling = 0; private low = 0; private top = 0; private topT = 0; private drops = 0; private shoreLine = NaN; private readonly last = new Map<string, number>(); private wasHome = false; private t = 0;
  constructor(seed = 3) { this.rnd = makeRng(seed); }

  /** Everything that happens on a picture's own beat: events, animals. Call at every picture. */
  notice(m: Moment): void {
    const b = m.board, home = this.home(m); this.listenFrom(m); this.t = m.t;
    if (home && !this.wasHome && m.flow.stage === 'beach') this.shot('hiss', B.sand); this.wasHome = home; if (m.flow.over !== 'none') return;
    if (!home) { this.push(m); for (const { e, v } of m.events) this.board(e, v, m); }
    if (b.cover < 0.5) for (const h of m.heard) this.world(h);
  }
  /** The slower things, thirty times a second. */
  step(dt: number, m: Moment): void {
    const b = m.board, x = this.mix, home = this.home(m), ride = b.mode === 'ride' && !home, under = b.mode === 'under' && b.under < S.under.until && !home, v = home ? 0 : b.speed, e = this.ear; this.listenFrom(m);
    const c = home ? 0 : b.cover; this.tube += (c - this.tube) * (1 - Math.exp(-dt / (c > this.tube ? S.tube.close : S.tube.open))); if (this.tube < 0.002) this.tube = 0; x.tube = this.tube;
    this.inside = b.cover > 0.5 ? this.inside + dt : 0; this.air = damp(this.air, b.mode === 'air' ? 1 : 0, 1 / B.air.tau, dt); x.sea = db(B.air.sea * this.air); x.under = under; this.surface = under ? 0 : this.surface + dt;
    const loud = this.curls(dt, m, home); this.quiet = loud > db(S.lull.below + 23) ? 0 : this.quiet + dt; x.lull = this.quiet > S.lull.after;
    // the bed: far lines, wind, foam, the breath of the swell
    let sum = 0; const [one, two] = x.curls; for (const q of m.sea.breaks) for (let side = 1; side >= -1; side -= 2) { const power = side > 0 ? q.powerR : q.powerL; if (!q.born || power < 0.02 || !(side > 0 ? q.reef.right : q.reef.left)) continue; if ((one.brk === q && one.side === side) || (two.brk === q && two.side === side)) continue; const cx = side > 0 ? q.xr : q.xl, d = flat(shortest(cx - e.x), shortest(m.sea.crestZ(q.line, cx) - e.z)); sum += (power * q.size) / (1 + (d / S.far.ref) ** 2); }
    x.far = db(Math.min(S.far.most, S.far.gain + 10 * Math.log10(1 + 4 * sum)) + S.live.far[0]! * noise1(this.t * S.live.far[1]!, 3) + S.far.nearDip * smooth(S.far.nearCurl, S.far.nearCurl * 0.5, Math.min(x.curls[0].d, x.curls[1].d)));
    const steep = ride || b.mode === 'air' ? smooth(S.face.tilt[0]!, S.face.tilt[1]!, 1 - b.o.n.y) * (1 - 0.7 * this.air) : 0, wall = -Math.cos(e.yaw); x.face = home ? 0 : db(lerp(S.face.gain[0]!, S.face.gain[1]!, steep)); x.facePan = S.face.pan * wall * steep;
    this.foam(m); x.fresh = db(S.fresh) * this.white; x.old = db(m.clock.carried ? S.old[1]! : S.old[0]!);
    x.wind = windGain(v) * db(B.air.wind * this.air); x.windRate = (S.wind.f + S.wind.fPerMs * v) / S.wind.base; const flow = Math.hypot(b.u.x, b.u.z) || 1; x.windPan = home ? 0 : S.wind.pan * clamp(((b.u.x * Math.sin(e.yaw) - b.u.z * Math.cos(e.yaw)) / flow) * 1.5, -1, 1);
    const s = home ? this.swellAt(m) : b.s, amp = clamp(b.o.st.base / 0.34, 0, 1.5), near = home ? 0.5 : Math.exp(-((s / S.breath.reach) ** 2)); x.breath = db(S.breath.gain + (x.lull ? S.lull.breath : 0)) * amp * near;
    this.nextLap -= dt; if (this.nextLap < 0) { this.nextLap = -Math.log(1 - this.rnd() * 0.98) * S.lap.every; const g = 1 - v / S.lap.stops; if (g > 0.05 && b.mode !== 'air' && !under) this.shot('lap', S.lap.gain + toDb(g) + (x.lull ? S.lull.lap : 0) - 4 * this.rnd(), 1.2 * (this.rnd() - 0.5), 0, 0.92 + 0.16 * this.rnd(), true); }
    // the board
    const r = ride ? b.rail : 0; const rail = ride ? railGain(r, v) * (1 - 0.8 * b.foam) : 0, share = B.rail.grain[0]! + B.rail.grain[1]! * r; x.rail = rail * Math.sqrt(1 - share); x.grain = rail * Math.sqrt(share); x.railRate = B.rail.rate[0]! + B.rail.rate[1]! * v; x.railPan = B.rail.pan * b.railSide * Math.cos(Math.atan2(b.nose.z, b.nose.x) - e.yaw); x.quick = ride ? S.tau : B.rail.off / 3;
    x.bubbles = b.mode === 'under' && !home ? db(lerp(S.under.bubbles[0]!, S.under.bubbles[1]!, clamp01(b.under / S.under.bubblesFor))) : 0;
    this.shore(m); this.band(dt, m, home, under, v);
  }
  /** Hands over the short sounds and forgets them. */
  take(f: (s: Shot) => void): void { for (const s of this.shots) f(s); this.shots.length = 0; }

  // --- helpers ---------------------------------------------------------------------------------------------------------
  private home(m: Moment): boolean { return m.flow.stage === 'beach' || m.flow.stage === 'print'; }
  private listenFrom(m: Moment): void { const q = m.seat ?? m.board.p, e = this.ear; e.x = q.x; e.y = q.y + 1.4; e.z = q.z; e.yaw = m.lens.yaw; }
  private shot(kind: string, gain: number, pan = 0, wait = 0, rate = 1, far = false, lp = 16000): void { if (this.shots.length < 40) this.shots.push({ kind, gain: db(gain), pan, lp, wait, rate, far }); }
  /** A short sound out there: quieter, duller and later with the distance. */
  private from(kind: string, gain: number, ref: number, x: number, y: number, z: number, wait = 0, rate = 1, far = true): void { const q = hear(this.ear, x, y, z, ref, this.at); if (q.gain > 0.01) this.shot(kind, gain + toDb(q.gain), q.pan, wait + q.d / S.speed, rate, far, q.lp); }
  private bendOf(): number { return 0.96 + 0.08 * this.rnd(); }

  /** Chooses the two curls that are heard in their place and says how. Returns the louder one's gain. */
  private curls(dt: number, m: Moment, home: boolean): number {
    const { sea } = m, e = this.ear, [a, b] = this.mix.curls; let one: Break | null = null, oneSide = 1, near = 1e9, two: Break | null = null, twoSide = 1, second = 1e9, oneDx = 0;
    const seek = (skip: Break | null, skipSide: number, away: number): void => { for (const q of sea.breaks) for (let side = 1; side >= -1; side -= 2) { if (!q.born || !(side > 0 ? q.reef.right : q.reef.left) || (side > 0 ? q.powerR : q.powerL) < 0.05 || (q === skip && side === skipSide)) continue; const dx = shortest((side > 0 ? q.xr : q.xl) - e.x), dz = shortest(sea.crestZ(q.line, side > 0 ? q.xr : q.xl) - e.z), held = (a.brk === q && a.side === side) || (b.brk === q && b.side === side), d = flat(dx, dz) * (held ? S.curl.stay : 1) + (away && dx * away > 0 ? 160 : 0); if (away ? d < second : d < near) { if (away) { second = d; two = q; twoSide = side; } else { near = d; one = q; oneSide = side; oneDx = dx; } } } };
    seek(null, 1, 0); if (one) seek(one, oneSide, Math.sign(oneDx) || 1);
    // each keeps its own voice when the two change rank
    const first = b.brk === one && b.side === oneSide && one ? b : a, other = first === a ? b : a; this.follow(first, one, oneSide, dt); this.follow(other, two, twoSide, dt); let loud = 0; this.dip = damp(this.dip, this.heave > 0 ? db(S.heave.dip) : 1, 8, dt);
    for (const c of [a, b]) {
      if (!c.brk) { c.gain = 0; c.d = 999; continue; } const q = c.brk, right = c.side > 0, g = Math.max(1, q.size), x = right ? q.xr : q.xl, z = sea.crestZ(q.line, x) - 5 * g, o = hear(e, x, 1.2 * q.size, z, S.curl.ref, this.at), power = right ? q.powerR : q.powerL, hers = q === m.board.o.st.brk && c.side === m.board.side && c.d < 40 * g;
      c.d = o.d; c.pan = o.pan; c.lp = o.lp; c.wide = spread(o.d); c.hollow = right ? q.hollowR : q.hollowL; c.rate = (q.size / S.curl.size) ** -S.live.deep * (1 + S.live.rate[0]! * noise1(this.t * S.live.rate[1]! + 50 * c.side, 4)); c.gain = db(curlDb(power, q.size) + S.live.curl[0]! * noise1(this.t * S.live.curl[1]! + 9 * c.side, c === a ? 1 : 2)) * o.gain * c.level * (hers ? this.dip : db(S.tube.rest * this.tube)); loud = Math.max(loud, c.gain); if (c === first && !home) this.lip(dt, c, z, o.d);
    }
    return loud;
  }
  private follow(c: Curl, q: Break | null, side: number, dt: number): void { const step = (2 * dt) / S.curl.swap; if (c.brk === q && c.side === side) c.level = Math.min(1, c.level + step); else { c.level -= step; if (c.level <= 0 || !c.brk) { c.level = 0; c.brk = q; c.side = side; c.d = 999; } } }
  /** Heavy water: thumps under a hollow lip, and the long breath before one throws. */
  private lip(dt: number, c: Curl, z: number, d: number): void {
    const q = c.brk!, right = c.side > 0, edge = right ? q.reef.right! : q.reef.left!, zeta = right ? q.zetaR : q.zetaL, x = right ? q.xr : q.xl, soon = edge.hollow(zeta + S.heave.ahead * CELERITY), now = c.hollow; this.nextThump -= dt;
    if (this.heave > 0) { this.heave -= dt; if (this.heave <= 0) { this.from('thump', S.thump.gain + 1, S.curl.ref * 2, x, 1, z, 0, 0.96, false); this.nextThump = 0.7; } }
    else if (d < S.heave.within * Math.max(1, q.size) && soon >= S.heave.hollow && now < S.heave.hollow && zeta + S.heave.ahead * CELERITY < edge.run - 40 && this.heaveOf !== q) { this.heave = S.heave.ahead; this.heaveOf = q; this.from('heave', S.heave.gain, S.curl.ref * 2, x, 3, z, 0, 1, false); } if (this.heaveOf === q && now >= S.heave.hollow) this.heaveOf = null;
    if (this.nextThump < 0) { this.nextThump = 0.25 - Math.log(1 - this.rnd() * 0.98) * (S.thump.every - 0.25); if (now > S.thump.hollow && this.heave <= 0) this.from('thump', S.thump.gain + toDb(clamp(q.size, S.thump.sizes[0]!, S.thump.sizes[1]!)) - 5 * this.rnd(), S.curl.ref, x + 6 * (this.rnd() - 0.5), 1, z, 0, this.bendOf() * Math.max(1, q.size) ** -S.live.deep, false); }
  }
  /** How white the water is here and six metres around, one spot after the other. */
  private foam(m: Moment): void { const k = this.corner = (this.corner + 1) % 5, b = m.board, a = (k * Math.PI) / 2, r = k === 4 ? 0 : S.foamAt; this.whites[k] = k === 4 ? b.o.white : m.sea.point(b.o.x + r * Math.cos(a), b.o.z + r * Math.sin(a), this.p); let w = 0; for (const v of this.whites) w += v / 5; this.white = damp(this.white, w, 9, 1 / S.rate); }
  /** Load, and the note that tells it. */
  private push(m: Moment): void {
    const b = m.board, x = this.mix, dt = m.dt || 1e-3, was = this.load; this.load = damp(this.load, b.load, 14, dt); this.falling = damp(this.falling, (this.load - was) / dt, 10, dt); this.low = damp(this.low, b.low > 0.3 && b.mode === 'ride' ? 1 : 0, 1 / B.hum.tau, dt);
    const L = clamp01(this.load - 1); if (L >= this.top || this.topT > 0.22) { this.top = L; this.topT = 0; } else this.topT += dt; const h = hum(L), missed = this.falling < -B.hum.falling && b.low > 0.6; x.hum = h.gain * this.low * (missed ? db(B.hum.missed) : 1); x.humF = h.f; x.humBeat = h.beat; x.humLp = missed ? B.hum.missedLp : B.hum.lp;
    if (b.mode === 'air') { const a = wrapAngle(Math.atan2(b.v.z, b.v.x) - Math.atan2(b.nose.z, b.nose.x)); this.drops = Math.min(Math.abs(a), Math.PI - Math.abs(a)); }
  }
  /** The note that belongs to the load when she stood up, and how much it was; read by the desk when `stand` begins. */
  standF = 220;
  private board(e: string, v: number, m: Moment): void {
    const b = m.board, side = this.mix.railPan;
    if (e === 'surge') { const L = Math.max(this.top, clamp01(v / 4)); if (L >= B.stand.from) { this.standF = hum(L).f; const far = m.clock.carried ? 0 : B.stand.open; this.shot('stand', B.stand.gain + far + B.stand.more * L, side, 0, this.bendOf()); this.shot('string', B.stand.gain + far + B.stand.more * L); } }
    else if (e === 'launch' || e === 'pop') { const g = e === 'pop' ? -5 : 0; this.shot('launch', B.launch.gain + g, side, 0, this.bendOf()); for (let i = 0; i < B.launch.drips; i++) this.shot('lap', B.launch.gain + B.launch.drip + g - 1.5 * i, 1.4 * (this.rnd() - 0.5), 0.12 + 0.09 * i + 0.08 * this.rnd(), 1.8 + 0.5 * this.rnd()); }
    else if (e === 'land') { const i = clamp01(v / B.land.full), q = 1 - smooth(0.17, 1, this.drops), g = B.land.gain + B.land.more * i; this.drops = 0; this.shot('body', g, 0, 0, this.bendOf()); this.shot('slap', g + B.land.slap * (1 - q) - 3, side, 0, this.bendOf()); this.shot('spray', g + B.land.spray * q - 6, -side, 0.02, this.bendOf()); }
    else if (e === 'offLip') { const g = -9 + 5 * smooth(6, 14, v); this.shot('slap', g, side, 0, 1.1 * this.bendOf()); this.shot('spray', g, side, 0.03, 1.1 * this.bendOf()); }
    else if (e === 'floater') this.shot('spray', -10, side, 0, 0.85); else if (e === 'duck') this.shot('slap', -4, 0, 0, 0.8);
    else if (e === 'fall') { this.shot('slap', B.fall, 0, 0, 0.85); this.shot('plunge', B.fall, 0, 0.03, this.bendOf()); }
    else if (e === 'hat') { this.shot('spray', -8, 0, 0, 0.9); for (let i = 0; i < 4; i++) this.shot('lap', -9 - 2 * i, 0.8 * (this.rnd() - 0.5), 0.1 + 0.17 * i, 1.1 + 0.6 * this.rnd()); }
    else if (e === 'tubeOut' && this.inside > S.tube.spitAfter && b.mode !== 'under') { this.shot('spit', S.tube.spit, 0, 0, this.bendOf()); this.inside = 0; }
  }
  /** What animals and bells wrote down. A buoy is told once for each crest and strikes three times. */
  private world(h: Heard): void {
    const s = h.strength ?? 1, k = `${h.what}:${h.note ?? 0}:${h.what === 'bell' ? '' : Math.round(h.x / 40)}`, since = this.t - (this.last.get(k) ?? -99), g = toDb(Math.max(0.1, s)), put = (kind: string, gain: number, ref: number, wait = 0, rate = 1): void => this.from(kind, gain + g, ref, h.x, h.y, h.z, wait, rate);
    if (since < (h.what === 'bell' ? 4.5 : h.what === 'gull' ? 1.6 : h.what === 'whaleSong' ? 6 : 0.15)) return; this.last.set(k, this.t);
    if (h.what === 'bell') W.bell.strikes.forEach((w, i) => put(`bell:${h.note ?? 0}`, W.bell.gain + W.bell.softer * i, W.bell.ref, w ? w + 0.24 * (this.rnd() - 0.5) : 0)); // three swings
    else if (h.what === 'gull') { const n = W.gull.calls[0]! + Math.floor(this.rnd() * (W.gull.calls[1]! - W.gull.calls[0]! + 1)); let w = 0; const rate = 0.94 + 0.12 * this.rnd(); for (let i = 0; i < n; i++) { put('gull', W.gull.gain - 1.6 * Math.abs(i - 1), W.gull.ref, w, rate * (1 - 0.02 * i)); w += lerp(W.gull.gap[0]!, W.gull.gap[1]!, this.rnd()); } }
    else if (h.what === 'dolphin') put('breath', W.dolphin.gain, W.dolphin.ref, 0, this.bendOf()); else if (h.what === 'whale') put('blow', W.whale.gain, W.whale.ref, 0, this.bendOf()); else if (h.what === 'whaleSong') put('song', W.whaleSong.gain, W.whaleSong.ref);
    else { put('spray', W.splash.gain, W.splash.ref, 0, 0.8 * this.bendOf()); put('slap', W.splash.gain, W.splash.ref, 0, 0.6 * this.bendOf()); }
  }
  /** The nearest beach: its fire, and the water that runs up the sand with every line. */
  private shore(m: Moment): void {
    const x = this.mix, e = this.ear; let best = null, near: number = W.fire.within; for (const q of m.world.layout.beaches) { const d = Math.hypot(shortest(q.x - e.x), shortest(q.z - e.z)); if (d < near) { near = d; best = q; } } if (!best) { x.fire = 0; this.shoreLine = NaN; return; }
    const back = W.fire.from, [ahead, right] = W.fire.seat as [number, number], c = Math.cos(e.yaw), n = Math.sin(e.yaw), o = m.seat ? hear(e, e.x + c * ahead - n * right, m.seat.y, e.z + n * ahead + c * right, W.fire.ref, this.at) : hear(e, best.x - Math.cos(best.yaw) * back, 0.6, best.z - Math.sin(best.yaw) * back, W.fire.ref, this.at); x.fire = db(W.fire.gain) * o.gain; x.firePan = o.pan; x.fireLp = o.lp;
    const line = m.sea.lineOf(best.x, best.z + GAP * 0.42); if (line !== this.shoreLine) { if (!Number.isNaN(this.shoreLine) && near < W.shore.within) this.from('shore', W.shore.gain, W.shore.ref, best.x + 8 * (this.rnd() - 0.5), 0, best.z, 0, this.bendOf()); this.shoreLine = line; }
  }
  /** Metres from the nearest crest where she sits. */
  private swellAt(m: Moment): number { const { x, z } = this.ear, k = m.sea.lineOf(x, z); return z - m.sea.crestZ(k, x); }
  private band(dt: number, m: Moment, home: boolean, under: boolean, v: number): void {
    const n = this.news, b = m.board; this.still = v < 2 && !under ? this.still + dt : 0; n.riding = m.clock.carried && !home; n.tube = b.cover > 0.5 && !home; n.under = b.mode === 'under' && !home; n.home = home; n.hour = m.clock.hour;
    if (this.still > data.music.stillAfter) { const s = home ? this.swellAt(m) : b.s; n.crest = ((((-s) % GAP) + GAP) % GAP) / CELERITY; } else n.crest = null;
  }
}
