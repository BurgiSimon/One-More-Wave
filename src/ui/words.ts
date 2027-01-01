// The words over the sea while she rides: one hint or one place name at a time,
// and captions for the sounds that carry news. HTML over the picture; nothing
// here takes a press. Rules: design/ux/interaction-patterns.md, "Hint", "Place
// name", "Caption"; design/accessibility-requirements.md, "Sounds that carry news".

import data from '../../data/words.json' with { type: 'json' };
import { clamp, damp } from '../core/math.ts';
import type { Heard, Moment, Part } from '../game/moment.ts';
import type { Settings } from '../game/settings.ts';
import { shortest } from '../sea/field.ts';
import type { Named } from '../world/layout.ts';
import type { World } from '../world/world.ts';
import { Hints, hushed, inPicture, roomFor, throwsSoon, whereIs, Witness, type HandId, type HintId } from './hints.ts';
import { litFor, shadeFor, toneFor, toneThen, type Behind, type Tone } from './shade.ts';
import './words.css';

const P = data.place, T = data.hintTime, C = data.caption;
type Bright = (x: number, y: number, w: number, h: number) => Behind;
export interface WordsOptions {
  settings: Settings;
  /** The line under a hint in the words of the device used last. */ handLine(id: HandId): string;
  /** What stands behind a box of the picture, shares from top left: `Shade.bright`. */ bright: Bright;
  /** Are fingers on the glass? Hints then keep to the top. Without it the words watch the pointer themselves. */ touch?(): boolean;
}

// --- place names -----------------------------------------------------------------------------------------------------------

/** Metres from (x, z) to a named place: to the shore of an island, to the middle of everything else. */
export function farFrom(w: World, n: Named, x: number, z: number): number {
  const dx = shortest(x - n.x), dz = shortest(z - n.z), d = Math.hypot(dx, dz); if (n.kind !== 'island') return d;
  const i = w.layout.islands.find((a) => a.name === n.name); if (!i || d < 1) return d; return Math.max(0, d - 1 / Math.hypot(dx / d / i.rx, dz / d / i.rz));
}
/** A name on its way: which place, how long it has been there, and where its middle stands in the picture, shares from top left. */
export interface Shown { readonly place: Named; age: number; x: number; y: number }
/** Size of the words, and of the corner top right that belongs to the mark of the menu: shares of the picture. */
export interface Size { w: number; h: number; markW?: number; markH?: number }
/** The age at which a name could be read: a glance at it from when its letters are half there. */ export const canRead = (name: string): number => P.in / 2 + T.glance + T.glanceWord * name.split(' ').length;
/** Decides which place says its name, and carries the name along over it. A high place speaks from further away, while there is still sky over it. Reefs keep theirs for the print. */
export class PlaceNames {
  now: Shown | null = null; private t = 0; private rest = 0; private readonly last = new Map<string, number>(); private readonly at = { x: 0, y: 0 }; /** Who stands in the middle of the picture, for how long, and how long the one that speaks has been out of it. */ private seen: Named | null = null; private held = 0; private lost = 0;
  /** `free`: nothing else speaks and no wave carries her, one may begin. `turned`: the window has another shape, the name is at its place at once. `cut`: a hint wants to speak, or she is off her board: it leaves at once. When only its place has left the picture, or a wave takes her, it stays until it could be read. */
  step(m: Moment, free: boolean, size: Size, turned = false, cut = false): Shown | null {
    const dt = m.dt, { p } = m.board, { at, now } = this; this.t += dt; this.rest -= dt;
    if (now) { now.age += dt; const n = now.place; this.lost = inPicture(m.lens, n.x, n.top, n.z, at) && at.x > 0 && at.x < 1 && at.y > 0 && at.y < 1 ? 0 : this.lost + dt; if ((cut || ((!free || this.lost > P.lost) && now.age >= canRead(n.name))) && now.age < P.in + P.stay) now.age = P.in + P.stay; if (now.age >= P.in + P.stay + P.out) { this.now = null; this.rest = P.between; this.last.set(n.name, this.t); return null; } if (!this.lost && this.over(m, n, size)) { now.x = turned ? at.x : damp(now.x, at.x, 1 / P.lag, dt); now.y = turned ? at.y : damp(now.y, at.y, 1 / P.lag, dt); } return now; }
    if (!free || this.rest > 0) { this.seen = null; return null; } let best: Named | null = null, near = Infinity;
    for (const n of m.world.layout.names) { if (n.kind === 'reef' || this.t - (this.last.get(n.name) ?? -1e9) < P.again) continue; const d = farFrom(m.world, n, p.x, p.z), side = (1 - P.middle) / 2; if (d < near && d < Math.max(P.near, n.top * P.tall) && inPicture(m.lens, n.x, n.top, n.z, at) && at.x > side && at.x < 1 - side && at.y > P.sky + size.h && at.y < 1 - side) { best = n; near = d; } }
    this.held = best && best === this.seen ? this.held + dt : 0; this.seen = best; if (best && this.held >= P.steady) { this.over(m, best, size); this.lost = 0; this.now = { place: best, age: 0, x: at.x, y: at.y }; } return this.now;
  }
  /** Where the middle of the words belongs: in the sky over the place, inside the margins, and clear of the mark. */
  private over(m: Moment, n: Named, size: Size): boolean { const { at } = this, { w, h, markW = 0, markH = 0 } = size; if (!inPicture(m.lens, n.x, n.top, n.z, at)) return false; at.y = clamp(at.y - P.over - h / 2, h / 2 + 0.05, 1 - h / 2 - 0.05); at.x = clamp(at.x, w / 2 + 0.02, Math.max(w / 2 + 0.02, 1 - w / 2 - (at.y - h / 2 < markH ? markW : 0.02))); return true; }
}

// --- captions --------------------------------------------------------------------------------------------------------------

type News = keyof typeof C.words;
const NEWS: readonly News[] = ['lip', 'wave', 'bell', 'whale', 'dolphin', 'gull', 'fire'];
const NAMED: Partial<Record<Heard['what'], News>> = { bell: 'bell', gull: 'gull', dolphin: 'dolphin', whale: 'whale', whaleSong: 'whale' };
/** Says what was heard, and where from. The more urgent news goes first, the others wait a moment. */
export class Captions {
  words = ''; private t = 0; private left = 0; private readonly last = new Map<string, number>(); private readonly waiting = new Map<News, { words: string; until: number }>(); private lip = false; private fire = ''; /** The last eight waves that were told, and where the next one is written. */ private readonly waved: string[] = Array(8).fill(''); private wave = 0; private look = 0; private readonly at = { x: 0, y: 0 };
  step(m: Moment): string {
    this.t += m.dt; if (this.left > 0) { this.left -= m.dt; if (this.left <= 0) this.words = ''; } const { p } = m.board, near = (x: number, z: number, what: keyof typeof C.far): boolean => Math.hypot(shortest(x - p.x), shortest(z - p.z)) < C.far[what];
    for (const h of m.heard) { const what = NAMED[h.what]; if (what && near(h.x, h.z, what as keyof typeof C.far)) this.tell(what, whereIs(m.lens, h.x, h.z)); }
    if ((this.look -= m.dt) <= 0) { this.look = 0.2; const soon = m.board.cover < 0.3 && throwsSoon(m, C.lipIn); if (soon && !this.lip) this.tell('lip'); this.lip = soon; this.fires(m, near); this.waves(m, near); }
    if (this.left <= 0) for (const n of NEWS) { const w = this.waiting.get(n); if (!w) continue; this.waiting.delete(n); if (w.until < this.t) continue; this.words = w.words; this.left = C.stay; this.last.set(n, this.t); break; }
    return this.words;
  }
  private tell(n: News, where?: keyof typeof C.where): void { if (this.t - (this.last.get(n) ?? -1e9) < (n === 'wave' ? C.waveAgain : C.again)) return; this.waiting.set(n, { words: where ? `${C.words[n]} ${C.where[where]}` : C.words[n], until: this.t + C.patience }); }
  /** A fire is said once when she comes near. */
  private fires(m: Moment, near: (x: number, z: number, what: 'fire') => boolean): void { const b = m.world.layout.beaches.find((a) => near(a.x, a.z, 'fire')); if (b && b.name !== this.fire && !m.clock.carried) this.tell('fire', whereIs(m.lens, b.x, b.z)); if (!m.clock.carried) this.fire = b?.name ?? ''; }
  /** A wave that starts to break outside the picture is said once, and only to somebody without one: a ride is there. */
  private waves(m: Moment, near: (x: number, z: number, what: 'wave') => boolean): void {
    if (!m.clock.carried) for (const b of m.sea.breaks) { if (!b.born || b === m.board.o.st.brk) continue; for (const right of [true, false]) { if ((right ? b.powerR : b.powerL) < 0.5) continue; const x = right ? b.xr : b.xl, z = m.sea.crestZ(b.line, x), key = `${b.reef.id}:${b.line}`; if (this.waved.includes(key) || !near(x, z, 'wave') || (inPicture(m.lens, x, 1, z, this.at) && this.at.x > 0 && this.at.x < 1)) continue; this.waved[this.wave++ % this.waved.length] = key; this.tell('wave', whereIs(m.lens, x, z)); } }
  }
}

// --- on the page -----------------------------------------------------------------------------------------------------------

const make = (parent: HTMLElement, kind: string, tag = 'div'): HTMLElement => { const e = document.createElement(tag); e.className = kind; parent.append(e); return e; };
const write = (e: HTMLElement, s: string): void => { if (e.textContent !== s) e.textContent = s; };
/** Seconds in which words leave: words.css has the same. */
const FADE = T.fade;
/** A few words with a soft shade behind them. They stay in the page until they have faded. */
class Voice {
  private readonly range = document.createRange(); readonly el: HTMLElement; readonly words: HTMLElement; readonly hand: HTMLElement; private readonly shade: HTMLElement; private alpha = 0; private gone = 9; private readonly box = { x: 0, y: 0, w: 0, h: 0 }; private stale = 0;
  constructor(root: HTMLElement, kind: string) { this.el = make(root, kind); this.el.setAttribute('role', 'status'); this.shade = make(this.el, 'shade'); this.words = make(this.el, 'line', 'p'); this.hand = make(this.el, 'hand', 'p'); }
  /** Shows the words, or lets them fade when there are none; `stay` keeps their room on the page after that. Other words wait until the last ones have faded; true when new ones begin. */
  say(words: string | null, hand: string, dt: number, stay = false): boolean {
    const old = this.words.textContent; if (words && old && old !== words && this.gone < FADE) words = null; const fresh = words !== null && this.gone > 0;
    if (words) { if (this.words.textContent !== words || this.hand.textContent !== hand) this.stale = 0; write(this.words, words); write(this.hand, hand); if (this.gone > 0) { this.stale = 0; void this.el.offsetWidth; } this.gone = 0; this.el.dataset.open = ''; }
    else { delete this.el.dataset.open; this.gone += dt; if (this.gone > 1.4 && !stay && this.words.textContent) { write(this.words, ''); write(this.hand, ''); } } return fresh;
  }
  get there(): boolean { return this.gone < 1.4; }
  /** Moves the words to a side of the picture. Those that can be seen `stay` on theirs, unless the picture now has a middle row, or has it no longer. */ side(to: string, stay: boolean): void { const { dataset } = this.el.parentElement!.parentElement!; if (!stay || (dataset.side === 'middle') !== (to === 'middle')) dataset.side = to; this.stale = 0; }
  /** Where the words themselves stand, shares of the picture. Measured twice a second, asking the page costs time; `now`: at once. */
  where(dt: number, now: boolean): { x: number; y: number; w: number; h: number } {
    const b = this.box; if (!now && (this.stale -= dt) > 0) return b; this.stale = 0.5; let wide = 0; for (const p of [this.words, this.hand]) { this.range.selectNodeContents(p); wide = Math.max(wide, this.range.getBoundingClientRect().width); }
    const spare = Math.max(0, (this.el.offsetWidth - wide) / 2); this.el.style.setProperty('--spare', `${spare.toFixed(0)}px`); const r = this.el.getBoundingClientRect(); b.x = (r.left + spare) / innerWidth; b.y = r.top / innerHeight; b.w = wide / innerWidth; b.h = r.height / innerHeight; return b;
  }
  /** Makes the ink as strong as the picture behind asks for: a third of it as a wide shade, the rest as a halo around the letters. It comes three times as fast as it goes: light water must not catch the words. */
  under(alpha: number, dt: number, fresh = false): void { this.alpha = fresh ? alpha : damp(this.alpha, alpha, (alpha > this.alpha ? 9 : 3) / data.shade.ease, dt); const s = (this.alpha * data.shade.wide).toFixed(2); if (this.shade.style.opacity === s) return; this.shade.style.opacity = s; this.el.style.setProperty('--halo', Math.min(1, this.alpha / data.shade.most).toFixed(2)); }
}

/** The corner of the mark of the menu, CSS px: its button is 48 px, with room around it. */
const MARK = 76;
/** Is the low row too narrow for a hint and a caption side by side? Then words stand at the top, one under the other, as with touch. `u`: the size of the text; the margins are those of .says in words.css. CSS px. */
export const tight = (w: number, h: number, u: number): boolean => Math.min(w - 48, 1.68 * h) < data.seat.row * u;

export class Words implements Part {
  /** Also hears that the menu was opened. */ readonly always = true;
  readonly hints = new Hints(); private readonly witness = new Witness(); private readonly names = new PlaceNames(); private readonly captions = new Captions(); private readonly o: WordsOptions; private readonly el: HTMLElement; private readonly hint: Voice; private readonly place: Voice; private readonly caption: Voice;
  private touch = matchMedia('(pointer: coarse)').matches; private readonly size: Size = { w: 0.2, h: 0.06 }; private look = 0; /** The window or the size of the words has changed: they are laid out anew at once, not only when the next ones begin. */ private turned = true; private tight = false; private named: Shown | null = null; private readonly hear = (id: HandId): string => this.o.handLine(id);
  constructor(root: HTMLElement, o: WordsOptions) {
    this.o = o; this.el = make(root, 'oversea'); const says = make(make(this.el, 'says'), 'pair'); this.hint = new Voice(says, 'hint'); this.caption = new Voice(says, 'caption'); this.place = new Voice(this.el, 'name'); this.witness.rides = this.hints.rides;
    o.settings.on((s) => { const d = document.documentElement.dataset; d.words = s.words; d.lens = s.lens; this.turned = true; }); addEventListener('resize', this.turn); if (!o.touch) { addEventListener('pointerdown', (e) => { this.touch = e.pointerType === 'touch'; }, { capture: true, passive: true }); addEventListener('keydown', () => { this.touch = false; }, { capture: true, passive: true }); }
  }
  private readonly turn = (): void => { this.turned = true; };
  /** "Hear the hints again" in the menu. */
  hintsAgain(): void { this.hints.again(); this.witness.rides = 0; }

  update(m: Moment): void {
    const s = m.settings.now, w = this.witness.look(m), still = m.flow.over !== 'none', dt = m.dt, { bright } = this.o; this.el.toggleAttribute('data-still', still); const turned = this.turned && !still; if (turned) { this.turned = false; this.tight = tight(innerWidth, innerHeight, parseFloat(getComputedStyle(this.el).fontSize)); } const top = this.tight || (this.o.touch?.() ?? this.touch); this.el.toggleAttribute('data-touch', top);
    const v = this.hints.step(w, this.hear, s.hints, this.named === null); if (still) return;
    const begins = this.hint.say(w.playing && v ? v.words : null, v?.hand ? this.o.handLine(v.hand) : '', dt, this.captions.words !== ''); if (begins || turned) this.hint.side(roomFor(m, top), !begins); if (v || turned) this.shadeFor(this.hint, dt, turned);
    // a place says its name when nobody else speaks, and not before the title is gone
    if (turned && this.named) this.measure(); const n = w.playing || this.named !== null ? this.names.step(m, w.since > P.after && !v && !w.riding && !hushed(w) && !m.clock.pulled && w.mode === 'ride', this.size, turned, v !== null || w.mode !== 'ride') : null, fresh = n !== null && n !== this.named; this.named = n; this.place.say(n && n.age < P.in + P.stay ? n.place.name : null, '', dt);
    if (n) {
      const { size } = this, el = this.place.el; if (fresh) this.measure();
      // the sky behind it moves on: paper that no longer stands out from it gets a shade, ink a little light around it
      if ((this.look -= dt) <= 0) { this.look = P.look; const b = bright(n.x - size.w / 2, n.y - size.h / 2, size.w, size.h); el.dataset.tone = fresh ? toneFor(b) : toneThen(el.dataset.tone as Tone, b); el.style.setProperty('--lit', litFor(b).toFixed(2)); }
      el.style.translate = `calc(${(n.x * 100).toFixed(2)}vw - 50%) calc(${(n.y * 100).toFixed(2)}vh - 50%)`; if (el.dataset.tone === 'shade') this.shadeFor(this.place, dt, fresh); else this.place.under(0, dt, true);
    }
    const c = s.captions && (w.playing || m.flow.stage === 'watch') ? this.captions.step(m) : ''; this.caption.say(c || null, '', dt); if (c) this.shadeFor(this.caption, dt, turned);
  }
  /** How large the name of a place is in this window. */
  private measure(): void { const { size } = this, b = this.place.el.getBoundingClientRect(); size.w = b.width / innerWidth; size.h = b.height / innerHeight; size.markW = MARK / innerWidth; size.markH = MARK / innerHeight; this.look = 0; }
  /** Looks a little further than the words reach: the water behind them moves on while the copy is read. */
  private shadeFor(v: Voice, dt: number, fresh = false): void { const b = v.where(dt, fresh); v.under(shadeFor(this.o.bright(b.x - 0.03, b.y - 0.05, b.w + 0.06, b.h + 0.1).p95), dt, fresh); }
  /** Which hint speaks now, for tests. */ get speaking(): HintId | null { return this.hints.voice?.id ?? null; }
  dispose(): void { removeEventListener('resize', this.turn); this.el.remove(); }
}
