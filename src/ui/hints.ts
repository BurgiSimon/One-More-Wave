// Hints: a friend in the water who says one thing at a time, when it is of use,
// and never again once she can do it. `Witness` notices what happens, `Hints`
// decides who speaks, `HintView` shows it. Table and reasons:
// design/ux/screens-and-words.md, "Hints". Numbers: data/words.json.

import data from '../../data/words.json' with { type: 'json' };
import { clamp, clamp01, wrapAngle, type Vec3 } from '../core/math.ts';
import { load, save } from '../core/store.ts';
import type { Moment } from '../game/moment.ts';
import type { HandLine } from '../input/input.ts';
import type { Lens } from '../lens/lens.ts';
import { shortest } from '../sea/field.ts';
import { CELERITY } from '../sea/sea.ts';

const W = data.hintWhen, T = data.hintTime, RAD = Math.PI / 180, KEY = 'omw.hints', VERSION = 1;
export type HintId = keyof typeof data.hints;
/** What a hint shows of the hands: the input knows the words, they depend on the device. */
export type HandId = HandLine;
export type Where = 'ahead' | 'behind' | 'left' | 'right';

// --- where things are, seen from the lens ----------------------------------------------------------------------------------

/** In plain words where world place (x, z) is, for somebody looking through the lens. */
export function whereIs(l: Lens, x: number, z: number): Where { const a = wrapAngle(Math.atan2(shortest(z - l.eye.z), shortest(x - l.eye.x)) - l.yaw) / RAD, c = data.caption; return Math.abs(a) < c.ahead ? 'ahead' : Math.abs(a) > c.behind ? 'behind' : a < 0 ? 'left' : 'right'; }
/** Where a world place falls in the picture: shares of the width and height from top left. False behind the eye. */
export function inPicture(l: Lens, x: number, y: number, z: number, out: { x: number; y: number }): boolean {
  const dx = shortest(x - l.eye.x), dy = y - l.eye.y, dz = shortest(z - l.eye.z), cy = Math.cos(l.yaw), sy = Math.sin(l.yaw), cp = Math.cos(l.pitch), sp = Math.sin(l.pitch), ahead = dx * cy + dz * sy, f = ahead * cp + dy * sp; if (f < 0.5) return false;
  const t = 2 * Math.tan((l.fov * RAD) / 2); out.x = 0.5 + (dz * cy - dx * sy) / (f * t * l.aspect); out.y = 0.5 - (dy * cp - ahead * sp) / (f * t); return true;
}
const spot = { x: 0, y: 0 };
/** Is a place on the water in the picture, and nearer than `far`? */
const visible = (m: Moment, x: number, z: number, far: number): boolean => Math.hypot(shortest(x - m.board.p.x), shortest(z - m.board.p.z)) < far && inPicture(m.lens, x, 0, z, spot) && spot.x > 0.06 && spot.x < 0.94 && spot.y > 0 && spot.y < 1;
/** Will the wave she is on throw within `sec` seconds where she is with it? */
export function throwsSoon(m: Moment, sec: number): boolean {
  const { o: { st } } = m.board, b = st.brk, d = st.near; if (!b || st.amp < 0.35 || m.board.mode !== 'ride') return false; const right = st.side > 0, edge = right ? b.reef.right : b.reef.left, zeta = right ? b.zetaR : b.zetaL;
  if (!edge || d < W.tubeFrom || d > W.tubeTo) return false; for (let t = 0; t <= sec; t += 0.5) if (zeta + t * CELERITY < edge.run && edge.hollow(zeta + t * CELERITY) >= W.tubeHollow) return true; return false;
}

// --- what has happened -----------------------------------------------------------------------------------------------------

/** What the hints need to know of this moment. The questions with () are asked only when a hint wants the answer. */
export interface Seen {
  dt: number;
  /** She rests on her board: nobody talks to her. */ sitting: boolean;
  /** Her hands are on the board and time passes. */ playing: boolean; /** Seconds since they first were. */ since: number;
  /** A ride that counts: is one going on, its seconds, how many there were, seconds since the last (or the start). */ riding: boolean; ride: number; rides: number; without: number;
  /** Seconds since a wave last let go of her, however short the ride; -1 for never. */ sinceWave: number; /** On the face of a breaking wave, not too near its curl and not too far. */ standing: boolean;
  mode: 'ride' | 'air' | 'under'; /** Inside a tube. */ covered: boolean;
  /** Seconds in the tube, in the air, and since the first fall and the first flight ended; -1 for never. */ inTube: number; inAir: number; sinceFall: number; sinceFlight: number;
  /** Most she has climbed and dropped on a face, metres. */ climbed: number; dropped: number; /** In the low third of a face. */ low: boolean; /** Stood up out of a heavy turn just now. */ surged: boolean;
  /** Seconds on open water: slow but not sitting down to rest, and fast. */ slow: number; fast: number; /** Metres a rip has carried her. */ carried: number;
  /** Most she has turned in the air, radians, and seconds she held the board there. */ spun: number; held: number;
  /** The sun stays while she rides; it is night; fires show smoke. */ still: boolean; night: boolean; smoke: boolean; menu: boolean; sand: boolean;
  throwing(): boolean; reef(): boolean; rip(): boolean; beach(): boolean; next(): Where | null;
}

/** Metres from a place to the nearest point of a path on the water. */
function fromPath(path: readonly (readonly [number, number])[], p: Vec3): number {
  let best = Infinity; for (let i = 0; i < path.length; i++) { const [ax, az] = path[i]!, [bx, bz] = path[Math.min(i + 1, path.length - 1)]!, ex = shortest(bx - ax), ez = shortest(bz - az), px = shortest(p.x - ax), pz = shortest(p.z - az), t = clamp01((px * ex + pz * ez) / (ex * ex + ez * ez || 1)); best = Math.min(best, Math.hypot(px - ex * t, pz - ez * t)); } return best;
}

/** Watches the game and keeps in mind what the hints ask about. */
export class Witness implements Seen {
  dt = 0; sitting = false; playing = false; since = -1; riding = false; ride = 0; rides = 0; without = 0; sinceWave = -1; standing = false; mode: Seen['mode'] = 'ride'; covered = false; /** The tube she is in, the flight, the push out of the turn were the ghost's: they teach nobody. */ private given = true; private lent = true; inTube = 0; inAir = 0; sinceFall = -1; sinceFlight = -1; climbed = 0; dropped = 0; low = false; surged = false; slow = 0; fast = 0; carried = 0; spun = 0; held = 0; still = false; night = false; smoke = false; menu = false; sand = false;
  private m!: Moment; private bottom = 0; private top = 0; private onFace = false; private heavy = 0; private flew = 0; private readonly pull = { x: 0, z: 0 }; private readonly asked = { throwing: -9, reef: -9, rip: -9, beach: -9, next: -9 }; private readonly said = { throwing: false, reef: false, rip: false, beach: false, next: null as Where | null };
  look(m: Moment): this {
    this.m = m; const { board: b, clock: c, flow } = m, dt = m.dt, st = b.o.st; this.dt = dt; this.playing = flow.stage === 'play' && flow.over === 'none'; this.menu = flow.over === 'menu'; this.sand = flow.stage === 'beach'; this.surged = false; if (flow.stage !== 'play') this.given = this.lent = true; if (!this.playing) return this;
    this.since = this.since < 0 ? 0 : this.since + dt; this.mode = b.mode; this.sitting = b.sitting > 0; this.covered = b.cover > 0.4; this.given = this.given && this.covered; this.lent = this.lent && (b.mode === 'air' || this.since < W.lentFor); this.still = m.settings.now.hold; this.night = m.light.night > 0.5; this.smoke = m.light.sunUp > W.sandDay;
    if (this.riding && !c.carried && this.ride >= W.rideCounts) { this.rides++; this.without = 0; } this.sinceWave = this.riding && !c.carried ? 0 : this.sinceWave < 0 ? -1 : this.sinceWave + dt; this.riding = c.carried; if (c.carried) this.ride = c.ride; else { this.ride = 0; this.without += dt; }
    this.inTube = this.covered && !this.given ? this.inTube + dt : 0; if (this.sinceFall >= 0) this.sinceFall += dt; if (this.sinceFlight >= 0) this.sinceFlight += dt;
    if (b.mode === 'air' && !this.lent) { this.inAir = b.airTime; this.flew = Math.max(this.flew, b.airTime); this.spun = Math.max(this.spun, Math.abs(b.spun)); this.held = b.grab > 0.5 ? this.held + dt : 0; } else { this.inAir = 0; if (this.flew >= W.flyStay && this.sinceFlight < 0) this.sinceFlight = 0; this.flew = 0; }
    this.heavy = Math.max(b.load, this.heavy - dt * 6); for (const { e } of m.events) { if (e === 'fall' && this.sinceFall < 0) this.sinceFall = 0; if (e === 'surge' && !this.lent && this.heavy >= W.lowLoad) this.surged = true; }
    // up and down the face, counted from the last turning point
    const face = b.mode === 'ride' && st.amp > 0.35 && b.r > -14 && b.r < 4 && st.near < 60; if (!face || !this.onFace) this.bottom = this.top = b.p.y; this.onFace = face; this.standing = face && st.near >= W.leanFrom && st.near <= W.leanTo; this.low = face && b.p.y < -0.4 * st.amp + W.lowThird * 5 * st.amp && b.r < -3;
    if (face) { if (b.p.y - this.bottom > this.climbed) this.climbed = b.p.y - this.bottom; if (this.top - b.p.y > this.dropped) this.dropped = this.top - b.p.y; this.bottom = Math.min(this.bottom, b.p.y); this.top = Math.max(this.top, b.p.y); if (b.p.y - this.bottom > W.leanHeight) this.top = b.p.y; if (this.top - b.p.y > W.leanHeight) this.bottom = b.p.y; }
    const open = b.mode === 'ride' && st.amp < 0.3 && !c.carried; this.slow = open && !b.sitting && b.speed < W.glideSlow ? this.slow + dt : 0; this.fast = open && b.speed > W.glideFast ? this.fast + dt : 0; this.pull.x = this.pull.z = 0; if (b.mode === 'ride' && !c.carried && !b.sitting) { m.world.rip(b.p.x, b.p.z, this.pull); this.carried += Math.hypot(this.pull.x, this.pull.z) * dt; } return this;
  }
  /** Answers at most four times a second: some answers cost a walk through the whole sea. */
  private ask<K extends keyof Witness['said']>(k: K, f: () => Witness['said'][K]): Witness['said'][K] { if (this.since - this.asked[k] > 0.25) { this.asked[k] = this.since; this.said[k] = f(); } return this.said[k]; }
  throwing(): boolean { return this.ask('throwing', () => throwsSoon(this.m, W.tubeIn)); }
  reef(): boolean { return this.ask('reef', () => this.m.world.reefs.some((r) => visible(this.m, r.x, r.z - 40, W.paleFar))); }
  rip(): boolean { return this.ask('rip', () => this.m.world.layout.rips.some((r) => fromPath(r.path, this.m.board.p) - r.wide / 2 < W.ripNear)); }
  beach(): boolean { return this.ask('beach', () => this.m.world.layout.beaches.some((b) => visible(this.m, b.x, b.z, W.sandFar))); }
  next(): Where | null { return this.ask('next', () => { const { board: { p }, world, lens } = this.m, w = world.meet(p.x, p.z, 8.5, W.nearIn); return w && Math.hypot(w.x - p.x, w.z - p.z) < W.nearFar ? whereIs(lens, w.x, w.z) : null; }); }
}

// --- who speaks ------------------------------------------------------------------------------------------------------------

/** What has been said and learned so far. */
interface Past { learned(id: HintId): boolean; /** It has begun to speak at least once. */ spoke(id: HintId): boolean }
/** One row of the table: when it wants to speak, and when it is learned. */
interface Row {
  readonly when: (s: Seen, past: Past) => boolean; readonly done: (s: Seen) => boolean; /** Once shown it is done. */ readonly once?: true; /** Never retires. */ readonly ever?: true;
  /** It may cut in, and speak under water. */ readonly now?: true; /** It is of use only in this moment: it does not wait for the quiet, and takes the place of a hint that could be read. */ readonly soon?: true;
  /** Seconds of quiet it waits for the first time, when not the usual. */ readonly quiet?: number; /** It may speak before the word about leaning. */ readonly early?: true;
}
const free = (s: Seen): boolean => !s.riding && s.mode === 'ride';
/** A wave has just let go of her: these seconds belong to the sea, and to a fall. */
export const hushed = (s: Seen): boolean => !s.riding && s.sinceWave >= 0 && s.sinceWave < T.hush;
/** The upper row speaks first. */
const TABLE: readonly (readonly [HintId, Row])[] = [
  ['lean', { when: (s) => s.standing, done: (s) => s.climbed >= W.leanHeight && s.dropped >= W.leanHeight, quiet: T.hush, early: true }],
  ['low', { when: (s, past) => past.learned('lean') && s.low, done: (s) => s.surged }],
  ['tube', { when: (s) => s.throwing(), done: (s) => s.inTube >= W.tubeStay, soon: true, early: true }],
  ['fall', { when: (s) => s.sinceFall >= W.fallAfter && s.sinceFall < W.fallUntil, done: () => false, once: true, now: true, early: true }],
  ['sun', { when: (s) => free(s) && s.rides >= 1 && s.without >= W.sunAfter && !s.still, done: () => false, once: true, quiet: T.hush, early: true }],
  ['pale', { when: (s) => free(s) && s.without >= W.paleAfter && s.reef(), done: (s) => s.rides >= 2, early: true }],
  ['glide', { when: (s) => s.slow >= W.glideAfter, done: (s) => s.fast >= W.glideStay }],
  ['rip', { when: (s, past) => free(s) && s.rides >= 1 && (past.learned('sun') || s.still) && s.rip(), done: (s) => s.carried >= W.ripCarried }],
  ['fly', { when: (s) => s.riding && s.rides >= W.flyRide - 1 && s.ride < W.flyFirst, done: (s) => s.inAir >= W.flyStay }],
  ['spin', { when: (s) => s.sinceFlight >= W.spinAfter && s.mode === 'ride', done: (s) => s.spun >= Math.PI || s.held >= W.spinGrab }],
  ['sand', { when: (s) => free(s) && s.rides >= W.sandRides && s.beach(), done: (s) => s.sand }],
  ['menu', { when: (s) => free(s) && s.rides >= 2 && s.without >= W.menuAfter, done: (s) => s.menu }],
  ['near', { when: (s, past) => free(s) && s.without >= (past.spoke('lean') ? W.nearAfter : W.nearFirst) && s.next() !== null, done: () => false, ever: true, early: true }],
];
/** What is being said: the sentence, and whose hand line stands under it. */
export interface Voice { readonly id: HintId; readonly words: string; readonly hand: HandId | null }
/** `shown`: how often, 0 for a hint that only began. */
interface Kept { done: HintId[]; shown: Partial<Record<HintId, number>>; rides: number }
const IDS = TABLE.map(([id]) => id);
/** Takes what was stored and keeps only what makes sense. */
export function soundHints(v: unknown): Kept | null {
  if (typeof v !== 'object' || v === null) return null; const s = v as Record<string, unknown>, shown: Kept['shown'] = {}, n = (x: unknown): number => (typeof x === 'number' && x >= 0 ? Math.min(99, Math.floor(x)) : 0);
  if (typeof s.shown === 'object' && s.shown) for (const id of IDS) { const c = (s.shown as Record<string, unknown>)[id]; if (typeof c === 'number' && c >= 0) shown[id] = n(c); } return { done: Array.isArray(s.done) ? IDS.filter((id) => (s.done as unknown[]).includes(id)) : [], shown, rides: n(s.rides) };
}
/** Seconds a sentence stays, with the line under it. */
export const readingTime = (words: string): number => clamp(T.base + T.word * words.split(/\s+/).filter(Boolean).length, T.least, T.most);

/** Lets one hint speak at a time. Feed it every moment. */
export class Hints {
  voice: Voice | null = null; private kept: Kept; private left = 0; private long = 0; private learned = false; /** Seconds since the last one went. */ private rest = Infinity; private t = 0; private readonly last = new Map<HintId, number>();
  constructor() { this.kept = load(KEY, VERSION, soundHints) ?? { done: [], shown: {}, rides: 0 }; }
  /** Rides of all visits: the witness goes on counting from here. */ get rides(): number { return this.kept.rides; }
  /** `hand` gives the line under the sentence, `on` is the choice in the menu, `room` is false while something else is being read. */
  step(s: Seen, hand: (id: HandId) => string, on = true, room = true): Voice | null {
    const { kept } = this, done = (id: HintId): boolean => kept.done.includes(id), past: Past = { learned: done, spoke: (id) => done(id) || kept.shown[id] !== undefined }; if (s.rides !== kept.rides) { kept.rides = s.rides; this.keep(); }
    for (const [id, row] of TABLE) if (!done(id) && row.done(s)) { kept.done.push(id); this.keep(); if (this.voice?.id === id && !this.learned) { this.learned = true; this.left = Math.min(this.left, Math.max(T.learned, T.least - this.long)); } }
    if (!s.playing) return this.voice; this.t += s.dt;
    if (this.voice) { this.left -= s.dt; this.long += s.dt; if (this.left <= 0 || !on) this.end(); } else this.rest += s.dt; if (!on || s.sitting || s.since < W.leanAfter) return this.voice;
    const hush = hushed(s), begun = past.spoke('lean');
    for (const [id, row] of TABLE) {
      if (done(id) || (this.voice && (this.voice.id === id || !(row.now || (row.soon && this.long >= T.stand)))) || !(begun || row.early) || this.t - (this.last.get(id) ?? -1e9) < (row.ever ? W.nearAgain : T.again)) continue;
      if (!row.now && (hush || !room || s.mode !== 'ride' || s.covered || (!row.soon && this.rest < ((!past.spoke(id) && row.quiet) || T.quiet)))) continue; if (!row.when(s, past)) continue;
      if (this.voice) this.end(row.soon); const h = data.hints[id] as { words: string; night?: string; day?: string; hand?: HandId }, words = ((s.night && h.night) || (s.smoke && h.day) || h.words).replace('{where}', () => data.nearWhere[s.next() ?? 'ahead']); this.voice = { id, words, hand: h.hand ?? null }; this.left = readingTime(words + ' ' + (h.hand ? hand(h.hand) : '')); this.long = 0; this.learned = false; this.last.set(id, this.t); kept.shown[id] = (kept.shown[id] ?? 0) + 1; this.keep(); break;
    }
    return this.voice;
  }
  /** The voice falls silent. One that was `replaced` does not count as shown. */
  private end(replaced = false): void { const v = this.voice; if (!v) return; this.voice = null; this.rest = 0; if (replaced) { this.kept.shown[v.id] = Math.max(0, (this.kept.shown[v.id] ?? 0) - 1); this.keep(); return; } const row = TABLE.find(([id]) => id === v.id)![1]; if (!row.ever && !this.kept.done.includes(v.id) && (row.once || (this.kept.shown[v.id] ?? 0) >= T.times)) { this.kept.done.push(v.id); this.keep(); } }
  /** "Hear the hints again": everything is new. */
  again(): void { this.kept = { done: [], shown: {}, rides: 0 }; this.last.clear(); this.voice = null; this.rest = Infinity; this.keep(); }
  private keep(): void { save(KEY, VERSION, this.kept); }
}
