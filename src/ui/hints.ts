// Hints: a friend in the water who says one thing at a time, when it is of use,
// and never again once she can do it. `Witness` notices what happens, `Hints`
// decides who speaks, `HintView` shows it. Table and reasons:
// design/ux/screens-and-words.md, "Hints". Numbers: data/words.json.

import data from '../../data/words.json' with { type: 'json' };
import { clamp, wrapAngle, type Vec3 } from '../core/math.ts';
import { load, save } from '../core/store.ts';
import type { Moment } from '../game/moment.ts';
import type { HandLine } from '../input/input.ts';
import type { Lens } from '../lens/lens.ts';
import { shortest } from '../sea/field.ts';
import { CELERITY } from '../sea/sea.ts';
import type { Beach } from '../world/layout.ts';

const W = data.hintWhen, T = data.hintTime, RAD = Math.PI / 180, KEY = 'omw.hints', VERSION = 1;
export type HintId = keyof typeof data.hints;
/** What a hint shows of the hands: the input knows the words, they depend on the device. */
export type HandId = HandLine;
export type Where = 'ahead' | 'behind' | 'left' | 'right';
/** A way to turn. */
export type Turn = Exclude<Where, 'ahead'>;

// --- where things are, seen from the lens ----------------------------------------------------------------------------------

/** In plain words where world place (x, z) is, for somebody looking through the lens. */
export function whereIs(l: Lens, x: number, z: number): Where { const a = wrapAngle(Math.atan2(shortest(z - l.eye.z), shortest(x - l.eye.x)) - l.yaw) / RAD, c = data.caption; return Math.abs(a) < c.ahead ? 'ahead' : Math.abs(a) > c.behind ? 'behind' : a < 0 ? 'left' : 'right'; }
/** Where a world place falls in the picture: shares of the width and height from top left. False behind the eye. */
export function inPicture(l: Lens, x: number, y: number, z: number, out: { x: number; y: number }): boolean {
  const dx = shortest(x - l.eye.x), dy = y - l.eye.y, dz = shortest(z - l.eye.z), cy = Math.cos(l.yaw), sy = Math.sin(l.yaw), cp = Math.cos(l.pitch), sp = Math.sin(l.pitch), ahead = dx * cy + dz * sy, f = ahead * cp + dy * sp; if (f < 0.5) return false;
  const t = 2 * Math.tan((l.fov * RAD) / 2); out.x = 0.5 + (dz * cy - dx * sy) / (f * t * l.aspect); out.y = 0.5 - (dy * cp - ahead * sp) / (f * t); return true;
}
const spot = { x: 0, y: 0 };
/** Is the sun, or in its absence the moon, in the picture? Leaves its place in `spot`. */
function discSeen(m: Moment): boolean { const { light: l, lens: { eye } } = m, day = l.sunUp > 0, d = day ? l.sunDir : l.moonDir; return (day || (l.night > 0.5 && l.moonUp > 0)) && inPicture(m.lens, eye.x + d.x * 400, eye.y + d.y * 400, eye.z + d.z * 400, spot) && spot.x > 0.04 && spot.x < 0.96 && spot.y > 0.03 && spot.y < 1; }
/** On which side of the picture there is room for words: she keeps the other one, and so does the sun from words at the `top`. An upright picture has room over her instead. */
export function roomFor(m: Moment, top = false): 'left' | 'right' | 'middle' {
  const { lens: l, board: { p } } = m; if (l.aspect < data.seat.wide) return 'middle'; if (top && m.board.cover < 0.3 && discSeen(m)) return spot.x > 0.5 ? 'left' : 'right'; return inPicture(l, p.x, p.y + 0.8, p.z, spot) && spot.x > data.seat.right ? 'left' : 'right';
}
/** Is a place on the water in the picture, and nearer than `far`? */
const visible = (m: Moment, x: number, z: number, far: number): boolean => Math.hypot(shortest(x - m.board.p.x), shortest(z - m.board.p.z)) < far && inPicture(m.lens, x, 0, z, spot) && spot.x > 0.06 && spot.x < 0.94 && spot.y > 0 && spot.y < 1;
/** Can the bottom of the sea be told apart along this path, near her and in the picture? */
function lane(m: Moment, path: readonly (readonly [number, number])[]): boolean {
  for (let i = 0; i + 1 < path.length; i++) { const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!, dx = shortest(bx - ax), dz = shortest(bz - az), n = Math.ceil(Math.hypot(dx, dz) / 15); for (let k = 0; k <= n; k++) if (visible(m, ax + (dx * k) / n, az + (dz * k) / n, W.ripNear)) return true; } return false;
}
/** Does this beach look at her, so that its fire is no light behind a hill? */
const faces = (b: Beach, p: Vec3): boolean => { const dx = shortest(p.x - b.x), dz = shortest(p.z - b.z); return dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw) > W.sandFaces * Math.hypot(dx, dz); };
/** Will the wave she is on throw within `sec` seconds where she is with it? Never behind its crest: no lip falls there. */
export function throwsSoon(m: Moment, sec: number): boolean {
  const { o: { st } } = m.board, b = st.brk, d = st.near; if (!b || st.amp < 0.35 || m.board.mode !== 'ride') return false; const right = st.side > 0, edge = right ? b.reef.right : b.reef.left, zeta = right ? b.zetaR : b.zetaL;
  if (!edge || d < W.tubeFrom || d > W.tubeTo || m.board.r > W.tubeBack) return false; for (let t = 0; t <= sec; t += 0.5) if (zeta + t * CELERITY < edge.run && edge.hollow(zeta + t * CELERITY) >= W.tubeHollow) return true; return false;
}

// --- what has happened -----------------------------------------------------------------------------------------------------

/** What the hints need to know of this moment. The questions with () are asked only when a hint wants the answer. */
export interface Seen {
  dt: number;
  /** She rests on her board: but for one word nobody talks to her. */ sitting: boolean; /** For how long already, seconds. */ sat: number; /** She sits, or has not pushed since the last wave: the next one may pass under her. */ idle: boolean;
  /** Her hands are on the board and time passes. */ playing: boolean; /** She is on a beach, or somebody else rides: whatever was being said is over. */ away: boolean; /** Seconds since they first were. */ since: number;
  /** A ride that counts: is one going on, its seconds, how many there were, seconds since the last (or the start). */ riding: boolean; ride: number; rides: number; without: number;
  /** Seconds since a wave last let go of her, however short the ride; -1 for never. */ sinceWave: number; /** On the face of a breaking wave; and there not too near its curl and not too far. */ face: boolean; standing: boolean;
  mode: 'ride' | 'air' | 'under'; /** Inside a tube. */ covered: boolean; /** The wave she had has gone on without her: she is behind its crest, on flat water, or under it. */ behind: boolean;
  /** Seconds in the tube, in the air, and since the first fall and since the last flight ended; -1 for never. */ inTube: number; inAir: number; sinceFall: number; sinceFlight: number;
  /** Most she has climbed and dropped on a face, metres. */ climbed: number; dropped: number; /** In the low third of a face; she is low, wherever. */ low: boolean; crouched: boolean; /** Stood up just now, out of a heavy turn or at the bottom of a face. */ surged: boolean;
  /** Seconds on open water: all of them, slow but not sitting down to rest, and fast by her own pushes. */ open: number; slow: number; fast: number; /** Metres a rip has carried her. */ carried: number;
  /** Most she has turned in the air, radians, and seconds she held the board there. */ spun: number; held: number;
  /** The sun stays while she rides; it is night; it has gone down; fires show smoke; light enough to see the lane of a rip; so much that shallow water looks pale. */ still: boolean; night: boolean; dark: boolean; smoke: boolean; clear: boolean; bright: boolean; menu: boolean; sand: boolean;
  throwing(): boolean; /** In the picture: pale water, the lane of a rip, a beach that looks at her, the sun or by night the moon. */ reef(): boolean; rip(): boolean; beach(): boolean; disc(): boolean;
  /** Just off a beach. */ shore(): boolean; /** On her way to one: near enough, on its open side, nose at it. */ homing(): boolean; /** Seconds until a wave could take her, where she sits or in front of her nose; -1 when none comes soon. */ coming(): number; /** Could she who sits be on one within `reachTo` seconds, running toward it by a few pushes? */ reach(): boolean; /** Where the nearest fire is. */ fire(): Where; /** Where to turn for the next wave; null when none comes soon, when she glides toward it already, or while the lens looks elsewhere than her nose, so that left could be right. */ next(): Turn | null; /** She was told to turn that way: does it still lead there? A little past straight behind her it does, both ways round. */ turns(told: Turn): boolean;
}

/** Watches the game and keeps in mind what the hints ask about. */
export class Witness implements Seen {
  dt = 0; sitting = false; sat = 0; idle = true; playing = false; away = true; since = -1; riding = false; ride = 0; rides = 0; without = 0; sinceWave = -1; face = false; standing = false; mode: Seen['mode'] = 'ride'; covered = false; behind = false; /** The tube she is in, the flight, the push out of the turn were the ghost's: they teach nobody. */ private given = true; private lent = true; inTube = 0; inAir = 0; sinceFall = -1; sinceFlight = -1; climbed = 0; dropped = 0; low = false; crouched = false; surged = false; open = 0; slow = 0; fast = 0; carried = 0; spun = 0; held = 0; still = false; night = false; dark = false; smoke = false; clear = false; bright = false; menu = false; sand = false;
  private m!: Moment; private bottom = 0; private top = 0; private heavy = 0; /** Seconds she has been low at the bottom of this face, and pushes on open water since the last wave. */ private dug = 0; private pushes = 0; private flew = 0; private readonly pull = { x: 0, z: 0 }; private readonly asked = { throwing: -9, reef: -9, rip: -9, beach: -9, disc: -9, shore: -9, homing: -9, coming: -9, reach: -9, fire: -9, next: -9, turns: -9 }; private readonly said = { throwing: false, reef: false, rip: false, beach: false, disc: false, shore: false, homing: false, coming: -1, reach: false, fire: 'ahead' as Where, next: null as Turn | null, turns: false };
  look(m: Moment): this {
    this.m = m; const { board: b, clock: c, flow } = m, dt = m.dt, st = b.o.st; this.dt = dt; this.playing = flow.stage === 'play' && flow.over === 'none'; this.menu = flow.over === 'menu'; this.sand = flow.stage === 'beach'; this.surged = false; this.away = flow.stage !== 'play'; if (this.away) { this.given = this.lent = true; if (this.since >= 0) this.without = this.sinceWave = this.open = this.slow = 0; } /* whoever comes back to sea begins a new search */ if (!this.playing) return this;
    this.since = this.since < 0 ? 0 : this.since + dt; this.mode = b.mode; this.sitting = b.sitting > 0; this.sat = this.sitting ? this.sat + dt : 0; this.idle = this.sitting || this.pushes === 0; this.asks -= dt; this.covered = b.cover > 0.4; this.behind = b.mode === 'under' || (b.mode === 'ride' && (b.r > W.tubeBack || st.amp < 0.3)); this.given = this.given && this.covered; this.lent = this.lent && (b.mode === 'air' || this.since < W.lentFor); this.still = m.settings.now.hold; this.night = m.light.night > 0.5; this.dark = m.light.sunUp < W.homeSun && (c.hour > 12 || c.hour < 4); this.smoke = m.light.sunUp > W.sandDay; this.clear = m.light.sunUp > W.clearSun; this.bright = m.light.sunUp > W.paleSun; this.crouched = b.low > 0.5;
    if (this.riding && !c.carried && this.ride >= W.rideCounts) { this.rides++; this.without = 0; } this.sinceWave = this.riding && !c.carried ? 0 : this.sinceWave < 0 ? -1 : this.sinceWave + dt; this.riding = c.carried; if (c.carried) this.ride = c.ride; else { this.ride = 0; this.without += dt; }
    this.inTube = this.covered && !this.given ? this.inTube + dt : 0; if (this.sinceFall >= 0) this.sinceFall += dt; if (this.sinceFlight >= 0) this.sinceFlight += dt;
    if (b.mode === 'air' && !this.lent) { this.inAir = b.airTime; this.flew = Math.max(this.flew, b.airTime); this.spun = Math.max(this.spun, Math.abs(b.spun)); this.held = b.grab > 0.5 ? this.held + dt : 0; } else { this.inAir = 0; if (this.flew >= W.flyStay) this.sinceFlight = 0; this.flew = 0; }
    this.heavy = Math.max(b.load, this.heavy - dt * 6); for (const { e } of m.events) { if (e === 'fall' && this.sinceFall < 0) this.sinceFall = 0; if (e === 'surge' && !this.lent && this.heavy >= W.lowLoad) this.surged = true; if (e === 'surge' && !this.lent) this.pushes++; }
    // up and down the face, counted from the last turning point
    const face = b.mode === 'ride' && st.amp > 0.35 && b.r > -14 && b.r < 4 && st.near < 60; if (!face || !this.face) this.bottom = this.top = b.p.y; this.face = face; this.standing = face && st.near >= W.leanFrom && st.near <= W.leanTo; this.low = face && b.p.y < -0.4 * st.amp + W.lowThird * 5 * st.amp && b.r < -3;
    if (this.crouched) { if (this.low && !this.lent) this.dug += dt; } else { if (this.dug >= W.lowDug && face && b.climb > 0) this.surged = true; this.dug = 0; }
    if (face) { if (b.p.y - this.bottom > this.climbed) this.climbed = b.p.y - this.bottom; if (this.top - b.p.y > this.dropped) this.dropped = this.top - b.p.y; this.bottom = Math.min(this.bottom, b.p.y); this.top = Math.max(this.top, b.p.y); if (b.p.y - this.bottom > W.leanHeight) this.top = b.p.y; if (this.top - b.p.y > W.leanHeight) this.bottom = b.p.y; }
    const open = b.mode === 'ride' && st.amp < 0.3 && !c.carried; if (!open) this.pushes = 0; this.open = open && !b.sitting ? this.open + dt : 0; this.slow = open && !b.sitting && b.speed < W.glideSlow ? this.slow + dt : 0; this.fast = open && b.speed > W.glideFast && this.pushes >= W.glidePushes ? this.fast + dt : 0; this.pull.x = this.pull.z = 0; if (b.mode === 'ride' && !c.carried && !b.sitting) { m.world.rip(b.p.x, b.p.z, this.pull); this.carried += Math.hypot(this.pull.x, this.pull.z) * dt; } return this;
  }
  /** Answers at most four times a second: some answers cost a walk through the whole sea. */
  private ask<K extends keyof Witness['said']>(k: K, f: () => Witness['said'][K]): Witness['said'][K] { if (this.since - this.asked[k] > 0.25) { this.asked[k] = this.since; this.said[k] = f(); } return this.said[k]; }
  throwing(): boolean { return this.ask('throwing', () => throwsSoon(this.m, W.tubeIn)); }
  reef(): boolean { return this.ask('reef', () => this.m.world.reefs.some((r) => visible(this.m, r.x, r.z - 40, W.paleFar))); }
  rip(): boolean { return this.ask('rip', () => this.m.world.layout.rips.some((r) => lane(this.m, r.path))); }
  beach(): boolean { return this.ask('beach', () => this.m.world.layout.beaches.some((b) => visible(this.m, b.x, b.z, W.sandFar) && faces(b, this.m.board.p))); }
  disc(): boolean { return this.ask('disc', () => discSeen(this.m)); }
  shore(): boolean { return this.ask('shore', () => this.m.world.beach(this.m.board.p.x, this.m.board.p.z, W.sandHere) !== null); }
  homing(): boolean { return this.ask('homing', () => { const { p, nose } = this.m.board; return this.m.world.layout.beaches.some((b) => { const dx = shortest(b.x - p.x), dz = shortest(b.z - p.z), d = Math.hypot(dx, dz); return d < W.homeNear && faces(b, p) && dx * nose.x + dz * nose.z > Math.cos(W.homeNose * RAD) * d * Math.hypot(nose.x, nose.z); }); }); }
  coming(): number { return this.ask('coming', () => { const m = this.m.world.meet(this.m.board.p.x, this.m.board.p.z, 8.5, W.wakeTo, null, 0, false, 0); return m && (this.sitting || Math.abs(this.aside(m)) <= W.nearOff) ? m.t : -1; }); }
  reach(): boolean { return this.ask('reach', () => this.m.world.meet(this.m.board.p.x, this.m.board.p.z, 8.5, W.reachTo, null, 0, false, 0) !== null); }
  fire(): Where { return this.ask('fire', () => { const { board: { p }, world: { layout }, lens } = this.m; let best = layout.beaches[0]!, near = Infinity; for (const b of layout.beaches) { const d = Math.hypot(shortest(b.x - p.x), shortest(b.z - p.z)); if (d < near) { near = d; best = b; } } return whereIs(lens, best.x, best.z); }); }
  next(): Turn | null { return this.ask('next', () => { const a = this.bears(); if (a === null) return null; const to: Turn = Math.abs(a) > data.caption.behind ? 'behind' : a < 0 ? 'left' : 'right'; return Math.abs(a) > W.nearOff && whereIs(this.m.lens, this.place.x, this.place.z) === to ? to : null; }); }
  turns(told: Turn): boolean { return this.ask('turns', () => { const a = this.bears(); if (a === null) return false; const { lens } = this.m, on = told === 'left' ? -a : a, there = whereIs(lens, this.place.x, this.place.z); return told === 'behind' ? Math.abs(a) > W.nearRound : (on > W.nearOff || on < -data.caption.behind) && there !== (told === 'left' ? 'right' : 'left'); }); }
  /** Degrees from her nose to where the next wave comes to her; null when none comes soon or one draws her already. */
  private bears(): number | null { const most = this.without < W.nearLost ? W.nearIn : W.nearFar, { board: { p, drawn, onFace }, world } = this.m, w = this.place; if (this.asks <= 0) { this.asks = W.nearLook; this.comes = world.next(p.x, p.z, 0, w, most); } return drawn > 0.3 || onFace > 0.5 || !this.comes ? null : this.aside(w); }
  /** Degrees from her nose to a place, to the right positive. */
  private aside(w: { x: number; z: number }): number { const { p, nose } = this.m.board; return wrapAngle(Math.atan2(w.z - p.z, w.x - p.x) - Math.atan2(nose.z, nose.x)) / RAD; }
  private readonly place = { x: 0, z: 0 }; /** Whether one comes to that place, and seconds until that is asked again: the answer costs a walk through the reefs. */ private comes = false; private asks = 0;
}

// --- who speaks ------------------------------------------------------------------------------------------------------------

/** What has been said and learned so far. */
interface Past { learned(id: HintId): boolean; /** It has begun to speak at least once. */ spoke(id: HintId): boolean }
/** What the words say that are standing: "See ...?", and which way. */
interface Told { readonly see: boolean; readonly where: Where | null }
/** One row of the table: when it wants to speak, and when it is learned. */
interface Row {
  readonly when: (s: Seen, past: Past) => boolean; readonly done: (s: Seen) => boolean;
  /** Its moment lasts: what it speaks of is still so. Without it the sentence is true at any time. */ readonly holds?: (s: Seen, told: Told) => boolean; /** It would be untrue from here on, or it has done its work: it goes at once, as soon as its first sentence could be read. */ readonly gone?: (s: Seen, told: Told) => boolean;
  /** It points at something: that has to be in the picture for a moment before it speaks. */ readonly points?: true;
  /** Once shown it is done. */ readonly once?: true; /** Never retires. */ readonly ever?: true;
  /** It may cut in, and speak under water. */ readonly now?: true; /** It is of use only in this moment: it waits neither for the quiet nor for the name of a place, and takes the place of a hint that could be read. */ readonly soon?: true;
  /** Seconds of quiet it waits for the first time, when not the usual. */ readonly quiet?: number; /** It may speak before the word about leaning. */ readonly early?: true;
}
const free = (s: Seen): boolean => !s.riding && s.mode === 'ride' && !s.covered;
/** A wave has just let go of her: these seconds belong to the sea, and to a fall. */
export const hushed = (s: Seen): boolean => !s.riding && s.sinceWave >= 0 && s.sinceWave < T.hush;
/** The upper row speaks first. */
const TABLE: readonly (readonly [HintId, Row])[] = [
  ['lean', { when: (s) => s.standing, holds: (s) => s.face, done: (s) => s.climbed >= W.leanHeight && s.dropped >= W.leanHeight, quiet: T.hush, early: true }],
  ['low', { when: (s, past) => past.learned('lean') && s.low && !s.crouched, holds: (s) => s.face && !s.covered, done: (s) => s.surged }],
  ['tube', { when: (s) => s.throwing(), holds: (s) => s.covered || s.throwing(), gone: (s) => s.behind && !s.covered, done: (s) => s.inTube >= W.tubeStay, soon: true, early: true }],
  ['fall', { when: (s) => s.sinceFall >= W.fallAfter && s.sinceFall < W.fallUntil, holds: (s) => s.mode === 'under', done: () => false, once: true, now: true, early: true }],
  ['sand', { when: (s) => free(s) && s.rides >= W.sandRides && s.beach(), holds: (s) => free(s) && s.beach(), done: (s) => s.sand, points: true, soon: true, early: true }],
  ['glide', { when: (s, past) => free(s) && (past.spoke('glide') ? s.slow >= W.glideAfter : s.open >= W.glideOpen) && !s.shore(), holds: (s) => free(s) && !s.shore(), done: (s) => s.fast >= W.glideStay, quiet: T.hush, early: true }],
  ['near', { when: (s) => free(s) && s.without >= (s.rides < W.nearKnown ? W.nearAfter : W.nearLater) && !s.homing() && s.next() !== null, gone: (s, { where }) => !free(s) || s.homing() || !s.turns(where as Turn), done: () => false, ever: true, soon: true, early: true }],
  ['wake', { when: (s, past) => (s.sitting || (s.idle && past.spoke('glide') && free(s) && s.rides < W.nearKnown && s.without >= W.nearAfter && !s.homing())) && s.coming() >= W.wakeFrom, holds: (s) => s.coming() >= 0, gone: (s) => !s.idle || s.riding, done: () => false, ever: true, soon: true, early: true }],
  ['reach', { when: (s) => s.reach(), holds: (s) => !s.sitting || s.reach(), gone: (s) => s.riding, done: () => false, ever: true, soon: true, early: true }],
  ['sun', { when: (s, past) => free(s) && s.rides >= 1 && s.without >= W.sunAfter && past.spoke('glide') && !s.still, holds: (s, { see }) => free(s) && (!see || s.disc()), gone: (s) => s.riding, done: () => false, once: true, quiet: T.hush, early: true }],
  ['pale', { when: (s, past) => free(s) && s.clear && s.without >= W.paleAfter && past.spoke('glide') && s.reef(), holds: (s) => free(s) && s.reef(), done: (s) => s.rides >= 2, points: true, early: true }],
  ['rip', { when: (s, past) => free(s) && s.clear && s.rides >= 1 && (past.learned('sun') || s.still) && s.rip(), holds: (s) => free(s) && s.rip(), done: (s) => s.carried >= W.ripCarried, points: true }],
  ['fly', { when: (s) => s.riding && s.rides >= W.flyRide - 1 && s.ride < W.flyFirst, holds: (s) => s.riding, done: (s) => s.inAir >= W.flyStay }],
  ['spin', { when: (s) => s.face && s.riding && s.sinceFlight >= W.spinAfter && s.sinceFlight < W.spinUntil, holds: (s) => s.riding, done: (s) => s.spun >= Math.PI || s.held >= W.spinGrab, soon: true }],
  ['home', { when: (s) => free(s) && s.rides >= W.sandRides && s.dark && !s.still, holds: (s, { where }) => free(s) && s.fire() === where, done: (s) => s.sand, once: true, quiet: T.hush, early: true }],
  ['menu', { when: (s) => free(s) && s.rides >= 2 && s.without >= W.menuAfter, holds: free, done: (s) => s.menu, once: true }],
];
/** What is being said: the sentence, and whose hand line stands under it. */
export interface Voice { readonly id: HintId; readonly words: string; readonly hand: HandId | null }
/** `shown`: how often, 0 for a hint that only began. */
interface Kept { done: HintId[]; shown: Partial<Record<HintId, number>>; rides: number }
const IDS = TABLE.map(([id]) => id), ROW = Object.fromEntries(TABLE) as Record<HintId, Row>;
/** One sentence of data/words.json: by night, by day while smoke shows, and when what it speaks of is in the picture. */
interface Said { readonly words: string; readonly night?: string; readonly day?: string; /** While the sun is too low for the bottom to show. */ readonly dim?: string; readonly see?: string; readonly seeNight?: string; readonly hand?: HandId }
/** Takes what was stored and keeps only what makes sense. */
export function soundHints(v: unknown): Kept | null {
  if (typeof v !== 'object' || v === null) return null; const s = v as Record<string, unknown>, shown: Kept['shown'] = {}, n = (x: unknown): number => (typeof x === 'number' && x >= 0 ? Math.min(99, Math.floor(x)) : 0);
  if (typeof s.shown === 'object' && s.shown) for (const id of IDS) { const c = (s.shown as Record<string, unknown>)[id]; if (typeof c === 'number' && c >= 0) shown[id] = n(c); } return { done: Array.isArray(s.done) ? IDS.filter((id) => (s.done as unknown[]).includes(id)) : [], shown, rides: n(s.rides) };
}
/** Seconds a sentence stays, with the line under it. */
export const readingTime = (words: string): number => clamp(T.base + T.word * words.split(/\s+/).filter(Boolean).length, T.least, T.most);

/** Seconds it takes to read them, 240 words a minute: no sentence goes sooner, whatever happens to its moment. */
export const glance = (words: string): number => T.glance + T.glanceWord * words.split(/\s+/).filter(Boolean).length;

/** Lets one hint speak at a time. Feed it every moment. */
export class Hints {
  voice: Voice | null = null; private kept: Kept; private left = 0; private long = 0; private learned = false; /** Seconds since the last one went. */ private rest = Infinity; private t = 0; private readonly last = new Map<HintId, number>(); /** How often she has been told of a coming wave since she last pushed or rode. */ private told = 0; /** How often it has told her since the last ride. */ private calls = 0;
  /** Seconds the moment of what is being said has been over, and it has been untrue; what it said; its reading time at least, and that of its first sentence. */ private over = 0; private off = 0; private says: Told = { see: false, where: null }; private least = 0; private first = 0; /** Who wants to speak, and for how long already. */ private ready: HintId | null = null; private waited = 0;
  constructor() { this.kept = load(KEY, VERSION, soundHints) ?? { done: [], shown: {}, rides: 0 }; }
  /** Rides of all visits: the witness goes on counting from here. */ get rides(): number { return this.kept.rides; }
  /** `hand` gives the line under the sentence, `on` is the choice in the menu, `room` is false while something else is being read. */
  step(s: Seen, hand: (id: HandId) => string, on = true, room = true): Voice | null {
    const { kept } = this, done = (id: HintId): boolean => kept.done.includes(id), past: Past = { learned: done, spoke: (id) => done(id) || kept.shown[id] !== undefined }; if (s.rides !== kept.rides) { kept.rides = s.rides; this.keep(); }
    for (const [id, row] of TABLE) if (!done(id) && row.done(s)) { kept.done.push(id); this.keep(); if (this.voice?.id === id && !this.learned) { this.learned = true; this.left = Math.min(this.left, Math.max(T.learned, T.least - this.long)); } }
    if (s.away) this.end(); if (!s.playing) return this.voice; this.t += s.dt;
    if (this.voice) { this.left -= s.dt; this.long += s.dt; const { holds, gone } = ROW[this.voice.id]; this.over = !holds || holds(s, this.says) ? 0 : this.over + s.dt; this.off = gone?.(s, this.says) ? this.off + s.dt : 0; if (this.over >= T.over) this.left = Math.min(this.left, this.least - this.long); if (this.off >= T.off) this.left = Math.min(this.left, this.first - this.long); if (this.left <= 0 || !on) this.end(); } else this.rest += s.dt; if (!s.idle || s.riding) this.told = 0; if (s.riding) this.calls = 0; if (!on || (s.sitting && s.sat < W.wakeSat) || s.since < W.leanAfter) return this.voice; // whoever sits hears of waves only, twice at most: one is coming, or one is not far, and what to do
    const hush = hushed(s), begun = past.spoke('lean'), was = this.ready; this.ready = null;
    for (const [id, row] of TABLE) {
      if (done(id) || (id === 'wake' ? this.told >= W.wakeTimes : id === 'reach' ? !this.silent(s) : s.sitting) || (this.voice && (this.voice.id === id || !(row.now || (row.soon && this.long >= Math.max(T.stand, this.least))))) || !(begun || row.early) || this.t - (this.last.get(id) ?? -1e9) < (id === 'near' ? (this.calls < W.nearOften ? W.nearAgain : W.nearRest) : id === 'wake' ? W.wakeAgain : T.again)) continue;
      if (!row.now && (hush || (!room && !row.soon) || s.mode !== 'ride' || s.covered || (!row.soon && this.rest < ((!past.spoke(id) && row.quiet) || T.quiet)))) continue; if (!row.when(s, past)) continue;
      this.ready = id; this.waited = was === id ? this.waited + s.dt : 0; if (row.points && this.waited < T.steady) break;
      if (this.voice) this.end(row.soon); const h = data.hints[id] as Said, night = s.night || s.dark, see = h.see !== undefined && s.disc(), turn = id === 'near' ? s.next() : null, where = id === 'home' ? s.fire() : turn; this.says = { see, where }; const words = ((see ? (s.night && h.seeNight) || h.see : (night && h.night) || (!s.bright && h.dim) || (s.smoke && h.day)) || h.words).replace('{where}', () => data.nearWhere[where ?? 'ahead']).replace('{turn}', () => (turn ? data.nearTurn[turn] : '')), all = words + ' ' + (h.hand ? hand(h.hand) : ''); this.voice = { id, words, hand: h.hand ?? null };
      this.left = readingTime(all); this.least = glance(all); this.first = glance(words.split(/[.?]/)[0]!); this.over = this.off = 0; this.long = Math.min(0, this.rest - T.fade); this.left -= this.long; /* seen only once the last words have faded: the time to read begins there */ this.learned = false; this.last.set(id, this.t); if (id === 'wake' || id === 'reach') this.told++; if (id === 'near') this.calls++; kept.shown[id] = (kept.shown[id] ?? 0) + 1; this.keep(); break;
    }
    return this.voice;
  }
  /** She has sat for long and nobody has said a word to her since: she may not know that a wave is within reach. */
  private silent(s: Seen): boolean { return s.sitting && s.sat >= W.reachSat && this.told < W.wakeTimes && this.t - Math.max(this.last.get('wake') ?? -1e9, this.last.get('reach') ?? -1e9) > s.sat; }
  /** The voice falls silent. One that was `replaced` does not count as shown. */
  private end(replaced = false): void { const v = this.voice; if (!v) return; this.voice = null; this.rest = 0; if (replaced) { this.kept.shown[v.id] = Math.max(0, (this.kept.shown[v.id] ?? 0) - 1); this.keep(); return; } const row = ROW[v.id]; if (!row.ever && !this.kept.done.includes(v.id) && (row.once || (this.kept.shown[v.id] ?? 0) >= T.times)) { this.kept.done.push(v.id); this.keep(); } }
  /** "Hear the hints again": everything is new. */
  again(): void { this.kept = { done: [], shown: {}, rides: 0 }; this.last.clear(); this.voice = null; this.rest = Infinity; this.keep(); }
  private keep(): void { save(KEY, VERSION, this.kept); }
}
