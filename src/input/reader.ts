// From what fingers do to what the board understands: lean, low, a flip. It is
// told what happened and when, so it runs and is tested without a browser.
// Rules: design/gdd/riding.md rule 12, design/ux/interaction-patterns.md "Input map".

import { clamp, clamp01, damp } from '../core/math.ts';
import type { Choices } from '../game/settings.ts';
import { hands, type Hands } from '../ride/board.ts';
import { flipOf, keysOf, MENU_KEYS, ordinary } from './keys.ts';

/** Riding rule 12 and the input map. Lengths in CSS pixels, times in seconds. */
const N = {
  follow: { keys: 12, mouse: 18, touch: 18, pad: 20 },
  /** A second press of a key this soon after the last is the key's own stutter. */ stutter: 0.04,
  /** Share of the picture's width for full lean; how fast the rest creeps to the hand, and while leaning less than what; seconds without a movement that make a rest; seconds after which a mouse nobody touches means nothing any more. */ mouse: { full: 0.16, creep: 0.6, small: 0.25, settle: 0.15, forgotten: 8, /** At the edge of the picture the way gets shorter, down to this share. */ edge: 0.04 },
  /** A mouse on the desk counts after this much way in this time. */ wake: { way: 40, time: 0.5 },
  /** Dead middle, way to full lean, pull down to get low, let go, how far the origin stays behind a long pull, and above a thumb that wanders up; seconds a turned phone takes to lie still. */ thumb: { dead: 6, full: 64, pull: 36, free: 24, reach: 48, slack: 10, turned: 0.4 },
  /** Dead zone, curve, trigger in and out, stick up or down for a flip and ready again, stick as a press. */ pad: { dead: 0.12, curve: 1.5, on: 0.3, off: 0.2, flip: 0.6, ready: 0.4, press: 0.5 },
  /** A held direction in the menu: wait, then steps a second. */ again: { wait: 0.4, rate: 8 },
} as const;

export type Device = 'keys' | 'mouse' | 'touch' | 'pad';
/** What keys and pads ask of the screens while the hands do not ride. */
export type Step = 'up' | 'down' | 'left' | 'right' | 'press' | 'back' | 'menu';
const STEPS: Record<string, Step> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Escape: 'menu', KeyP: 'menu' };
/** The same for the left hand alone. */ const LETTERS: Record<string, Step> = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
/** A pad as the browser shows it: sticks -1..1, buttons 0..1, standard order. */
export interface PadState { readonly axes: readonly number[]; readonly buttons: readonly number[] }

/** Says a direction at once, and again and again while it is held. */
export class Again<T> {
  private held: T | null = null; private left = 0; private readonly say: (d: T) => void;
  constructor(say: (d: T) => void) { this.say = say; }
  hold(d: T | null): void { if (d === this.held) return; this.held = d; this.left = N.again.wait; if (d !== null) this.say(d); }
  step(dt: number): void { if (this.held === null) return; this.left -= dt; while (this.left <= 0 && this.held !== null) { this.left += 1 / N.again.rate; this.say(this.held); } }
}

export class Reader {
  readonly hands: Hands = hands();
  /** The device used last: words follow it. */ device: Device; /** The one that is always there. */ private readonly first: Device;
  /** While false the hands rest and presses belong to a screen; `enable` changes it. */ enabled = true;
  /** Seconds since anything was touched, and since everything was let go. */ idle = 0; quiet = 9;
  /** Any riding press. True: it closed a screen, so its low does not count. */ onPress: () => boolean = () => false;
  onMenu: () => void = () => {}; onStep: (s: Step) => void = () => {};

  private readonly choices: () => Choices; private airborne = false;
  private stepKey = '';
  /** Everything that is physically down. */ private readonly down = new Set<string>(); private readonly last = new Map<string, number>();
  /** Everything that holds her low now. */ private readonly lows = new Set<string>(); private stays = false;
  /** The device whose lean counts. */ private steer: Device;
  private readonly mouse = { x: 0, y: 0, rest: 0, width: 1280, from: -9, way: 0, start: 0, /** The hand was elsewhere: she goes straight until it has come to rest again. */ away: false, still: 0 };
  private readonly thumb = { id: -1, x: 0, y: 0, ox: 0, oy: 0, pulled: false, /** The phone was turned: seconds until its picture lies still, and whether the thumb has told since where it is now. */ turn: 0, told: true };
  private pad = 0; private plugged = false; private readonly padWas = { low: false, flip: false, lean: false, press: false, back: false, menu: false, other: false }; private readonly again = { keys: new Again<Step>((s) => this.onStep(s)), pad: new Again<Step>((s) => this.onStep(s)) };

  constructor(device: Device, choices: () => Choices) { this.device = this.steer = this.first = device; this.choices = choices; }

  /** A key goes down or up at `t` seconds. True: the key belongs to the game, the browser should leave it alone. */
  key(code: string, down: boolean, t: number, repeat = false): boolean {
    const c = this.choices(), id = `key ${code}`, left = keysOf(c, 'keyLeft').includes(code), right = keysOf(c, 'keyRight').includes(code), low = keysOf(c, 'keyLow').includes(code), flip = flipOf(c, code), ours = left || right || low || flip !== 0;
    if (!down) { this.down.delete(id); this.lows.delete(id); this.last.set(code, t); if (code === this.stepKey) { this.stepKey = ''; this.again.keys.hold(null); } return ours; }
    if (repeat) return this.enabled ? ours : this.stepOf(code) !== undefined; this.used('keys');
    const stutter = t - (this.last.get(code) ?? -9) < N.stutter, was = this.down.has(id); this.last.set(code, t); if (code !== 'CapsLock') this.down.add(id); /* a Mac never says that it was let go */ if (!this.enabled) return this.ask(code);
    if ((MENU_KEYS as readonly string[]).includes(code)) { if (!stutter && !was) this.onMenu(); return true; }
    if (left || right) this.steer = 'keys'; const flips = this.airborne && flip !== 0 && !(low && c.low === 'press' && this.stays); // with "Press" a low key first stands her up; standing, it flips
    if (stutter || was) { if (low) this.lows.add(id); return ours; }
    if (flips) { this.hands.flip = flip; if (low) this.lows.add(id); } else if (low) this.getLow(id);
    if (ours || ordinary(code)) this.press(); return ours;
  }
  /** The mouse is at (x, y) of a picture `width` wide. */
  move(x: number, y: number, width: number, t: number): void {
    const m = this.mouse, way = Math.hypot(x - m.x, y - m.y); if (t - m.from > N.wake.time) { m.from = t; m.way = 0; m.start = x; } else m.way += way; m.x = x; m.y = y; m.width = width; if (way > 1) this.idle = 0; m.still = 0; if (m.away) m.rest = m.start = x;
    if (this.steer === 'mouse' && this.device === 'mouse') return; if (m.way < N.wake.way || this.leanKeys() !== 0 || this.thumb.id >= 0) return; if (this.steer !== 'mouse') { this.steer = 'mouse'; m.rest = m.start; } this.device = 'mouse';
  }
  /** The mouse left the picture: nothing pulls any more. */
  gone(): void { const m = this.mouse; m.rest = m.x; m.away = true; m.still = -Infinity; }
  /** A mouse button goes down or up. */
  click(button: number, down: boolean, x: number, width: number): void {
    const id = `mouse ${button}`; if (!down) { this.down.delete(id); this.lows.delete(id); return; }
    this.used('mouse'); this.down.add(id); if (!this.enabled) return; const m = this.mouse; m.x = x; m.width = width; if (this.steer !== 'mouse' && this.leanKeys() === 0) { this.steer = 'mouse'; m.rest = x; }
    if (button === 0 || button === 2) { this.getLow(id); this.press(); }
  }
  /** A thumb comes down, moves, or leaves. */
  touch(id: number, what: 'down' | 'move' | 'up', x: number, y: number): void {
    const f = this.thumb, name = `touch ${id}`;
    if (what === 'down') {
      this.used('touch'); this.down.add(name); if (!this.enabled) return;
      if (f.id < 0) { f.id = id; f.x = f.ox = x; f.y = f.oy = y; f.pulled = false; f.turn = 0; f.told = true; this.steer = 'touch'; } else this.getLow(name);
      this.press();
    } else if (what === 'move') {
      if (f.id !== id) return; this.idle = 0; f.x = x; f.y = y; if (f.turn > 0 || !f.told) { f.ox = x; f.oy = y; f.told = true; return; } const far = N.thumb.dead + N.thumb.full; f.ox = clamp(f.ox, x - far, x + far); f.oy = clamp(f.oy, y - N.thumb.reach, y + N.thumb.slack); const pull = y - f.oy;
      if (!f.pulled && pull >= N.thumb.pull) { f.pulled = true; this.getLow('pull'); } else if (f.pulled && pull < N.thumb.free) { f.pulled = false; this.lows.delete('pull'); }
    } else { this.down.delete(name); this.lows.delete(name); if (f.id === id) { f.id = -1; f.pulled = false; this.lows.delete('pull'); } }
  }
  /** What the pad looks like now; null when there is none. */
  padNow(p: PadState | null, dt: number): void {
    const w = this.padWas; if (!p) { if (this.plugged) this.unplugged(); return; } this.plugged = true;
    const axis = (i: number): number => p.axes[i] ?? 0, on = (i: number, at = 0.5): boolean => (p.buttons[i] ?? 0) > at, far = (a: number, b: number): number => (Math.abs(a) > Math.abs(b) ? a : b);
    let x = far(axis(0), axis(2)), y = far(axis(1), axis(3)); if (on(14)) x = -1; if (on(15)) x = 1; if (on(12)) y = -1; if (on(13)) y = 1;
    const deep = clamp01((Math.abs(x) - N.pad.dead) / (1 - N.pad.dead)); this.pad = Math.sign(x) * deep ** N.pad.curve;
    let low = false; for (let i = 0; i < 8; i++) low ||= on(i, w.low ? N.pad.off : N.pad.on); const lean = Math.abs(x) > (w.lean ? N.pad.ready : N.pad.press), flip = Math.abs(y) > (w.flip ? N.pad.ready : N.pad.flip), press = on(0) || on(4) || on(5) || on(6) || on(7) /* either half of the pad has one */, back = on(1), menu = on(8) || on(9), other = on(10) || on(11) || flip;
    const fresh = { low: low && !w.low, lean: lean && !w.lean, flip: flip && !w.flip, press: press && !w.press, back: back && !w.back, menu: menu && !w.menu, other: other && !w.other }; if (!low && w.low) this.lows.delete('pad');
    w.low = low; w.lean = lean; w.flip = flip; w.press = press; w.back = back; w.menu = menu; w.other = other;
    if (low || lean || other || menu) this.down.add('pad'); else this.down.delete('pad'); if (low || other || menu || deep > 0.1) this.idle = 0; if (fresh.low || fresh.lean || fresh.other || fresh.menu) this.used('pad');
    if (!this.enabled) { this.again.pad.hold(flip && Math.abs(y) >= Math.abs(x) ? (y < 0 ? 'up' : 'down') : lean ? (x < 0 ? 'left' : 'right') : null); this.again.pad.step(dt); if (fresh.menu) this.onStep('menu'); else if (fresh.back) this.onStep('back'); else if (fresh.press) this.onStep('press'); return; }
    this.again.pad.hold(null); if (fresh.menu) { this.onMenu(); return; } if (this.pad !== 0 && (lean || this.device === 'pad') && this.leanKeys() === 0) this.steer = 'pad';
    if (this.airborne && fresh.flip) this.hands.flip = y < 0 ? 1 : -1; if (fresh.low) this.getLow('pad'); if (fresh.low || fresh.lean || fresh.other) this.press();
  }
  /** The pad has gone: whatever it held is let go. If it was the one that rode, she stands up, and the words speak of what is still there. */
  private unplugged(): void { const w = this.padWas; w.low = w.flip = w.lean = w.press = w.back = w.menu = w.other = this.plugged = false; this.pad = 0; this.lows.delete('pad'); this.down.delete('pad'); this.again.pad.hold(null); if (this.device === 'pad') { this.device = this.first; this.stays = false; } if (this.steer === 'pad') this.steer = this.first; }
  /** Once a picture, before the board moves. `fallen`: she is under water, and stands up from "Press". */
  update(dt: number, airborne: boolean, fallen = false): void {
    this.airborne = airborne; this.idle += dt; this.thumb.turn = Math.max(0, this.thumb.turn - dt); this.quiet = this.down.size ? 0 : this.quiet + dt; this.again.keys.step(dt); if (fallen) this.stays = false; const h = this.hands, m = this.mouse; h.follow = N.follow[this.steer];
    if (!this.enabled) { h.lean = 0; h.low = false; h.flip = 0; h.press = false; return; }
    const lean = this.steer === 'keys' ? this.leanKeys() : this.steer === 'touch' ? this.leanThumb() : this.steer === 'pad' ? this.pad : this.leanMouse(); h.lean = lean;
    if (m.away && (m.still += dt) > N.mouse.settle) m.away = false; if (Math.abs(lean) < N.mouse.small || this.idle > N.mouse.forgotten) m.rest = damp(m.rest, m.x, N.mouse.creep, dt);
    let held = false; for (const id of this.lows) held ||= !(airborne && (id === 'key ArrowDown' || id === 'key KeyS') && this.choices().keyLow === null); h.low = this.choices().low === 'press' ? this.stays : held;
  }
  /** Everything is let go, whatever the fingers do: they count again from their next press. */
  release(): void { this.stepKey = ''; this.again.keys.hold(null); this.lows.clear(); this.down.clear(); this.stays = false; this.thumb.id = -1; this.thumb.pulled = false; this.gone(); this.hands.lean = 0; this.hands.low = false; this.hands.flip = 0; this.hands.press = false; }
  /** The phone was turned in her hands: every place on the glass has another number now. A thumb that stays down steers on from where it lies when the picture has settled; what holds her low goes on holding, but for a pull. */
  turned(): void { const f = this.thumb; f.ox = f.x; f.oy = f.y; f.turn = N.thumb.turned; f.told = false; f.pulled = false; this.lows.delete('pull'); this.gone(); }
  /** Gives the presses to the ride or to a screen. What is held steers on; its low waits for the next press. */
  enable(on: boolean): void { if (this.enabled === on) return; this.enabled = on; this.stepKey = ''; this.again.keys.hold(null); this.again.pad.hold(null); this.stand(); this.gone(); }
  /** She stands up; what is held low counts from its next press. */
  stand(): void { this.lows.clear(); this.stays = false; }

  /** What a key asks of a screen: arrows first, then the player's own keys (low presses, as Space and A do), then the letters. Shift stays with Tab. */
  private stepOf(code: string): Step | undefined { const c = this.choices(); return STEPS[code] ?? (code.startsWith('Shift') ? undefined : code === c.keyLeft ? 'left' : code === c.keyRight ? 'right' : code === c.keyLow ? 'press' : LETTERS[code]); }
  /** A key that a screen listens to. */
  private ask(code: string): boolean { const s = this.stepOf(code); if (!s) return false; if (s === 'menu' || s === 'press') this.onStep(s); else { this.stepKey = code; this.again.keys.hold(null); this.again.keys.hold(s); } return true; }
  private used(d: Device): void { this.device = d; this.idle = 0; this.quiet = 0; }
  private getLow(id: string): void { this.lows.add(id); this.stays = !this.stays; }
  private press(): void { this.hands.press = true; if (!this.onPress()) return; this.stand(); const m = this.mouse; m.rest = m.start = m.x; m.away = false; } // where the hand lies when she begins is the middle
  private leanKeys(): number { const c = this.choices(), is = (job: 'keyLeft' | 'keyRight'): number => (keysOf(c, job).some((k) => this.down.has(`key ${k}`)) ? 1 : 0); return is('keyRight') - is('keyLeft'); }
  private leanMouse(): number { const m = this.mouse, d = m.x - m.rest, room = d > 0 ? m.width - m.rest : m.rest, { full, edge } = N.mouse; return clamp(d / clamp(room, m.width * edge, m.width * full), -1, 1); }
  private leanThumb(): number { const f = this.thumb, d = f.id < 0 ? 0 : f.x - f.ox; return Math.sign(d) * clamp01((Math.abs(d) - N.thumb.dead) / N.thumb.full); }
}
