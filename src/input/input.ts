// The browser's side of the hands: listens to keys, mouse, thumbs and pads and
// tells the reader. It also knows how to say which key does what.

import type { Settings } from '../game/settings.ts';
import type { Hands } from '../ride/board.ts';
import { flipNames, keyName, keyNames, keysOf, sentence, taken, type Job } from './keys.ts';
import { Reader, type Device, type PadState, type Step } from './reader.ts';

export type { Job } from './keys.ts';
export type { Device, Step } from './reader.ts';
/** The hand lines of design/ux/screens-and-words.md. */
export type HandLine = 'lean' | 'low' | 'tube' | 'menu';
const LINES: Record<HandLine | 'press' | 'tubePress', Record<Device, string>> = {
  lean: { keys: 'Left and right arrows, or A and D', mouse: 'Move the mouse left or right', touch: 'Drag a thumb left or right', pad: 'Left stick' },
  low: { keys: 'Hold Space, then let go', mouse: 'Hold the button, then let go', touch: 'Hold a second thumb, or pull down, then let go', pad: 'Hold A, then let go' },
  press: { keys: 'Press Space, again to stand', mouse: 'Click, again to stand', touch: 'Tap a second thumb, again to stand', pad: 'Press A, again to stand' },
  tube: { keys: 'Hold Space', mouse: 'Hold the button', touch: 'Hold a second thumb, or pull down', pad: 'Hold A' },
  tubePress: { keys: 'Press Space', mouse: 'Click', touch: 'Tap a second thumb', pad: 'Press A' },
  menu: { keys: 'Escape', mouse: 'The top right corner', touch: 'Touch the top right corner', pad: 'Start' },
};
type Layout = ReadonlyMap<string, string>;
type Ask<T> = Set<T>;

export class Input {
  readonly reader: Reader; private readonly settings: Settings; private layout: Layout | null = null; private pads = 0; /** Which of them is in the hands. */ private padAt = -1; private readonly padState: { axes: number[]; buttons: number[] } = { axes: [], buttons: [] };
  private readonly presses: Ask<() => boolean | void> = new Set(); private readonly menus: Ask<() => void> = new Set(); private readonly steps: Ask<(s: Step) => void> = new Set();

  /** Listens on `target` (the picture) for mouse and thumbs, on the window for keys. */
  constructor(target: HTMLElement, settings: Settings) {
    this.settings = settings; const r = (this.reader = new Reader(matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', () => settings.now)), now = (e: Event): number => e.timeStamp / 1000;
    r.onPress = () => { let used = false; for (const f of [...this.presses]) used = f() === true || used; return used; }; r.onMenu = () => { for (const f of [...this.menus]) f(); }; r.onStep = (s) => { for (const f of [...this.steps]) f(s); };
    addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey || ownsKey(e)) return; if (r.key(e.code, true, now(e), e.repeat)) e.preventDefault(); }); addEventListener('keyup', (e) => { if (e.key === 'Meta') r.release(); else r.key(e.code, false, now(e)); }); // a Mac does not tell of keys let go while Command is held
    addEventListener('pointerdown', (e) => { if (e.target !== target) r.device = e.pointerType === 'mouse' ? 'mouse' : 'touch'; }, true);
    // thumbs come as pointer events; the mouse as mouse events, because only they tell of every button
    target.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; e.preventDefault(); r.touch(e.pointerId, 'down', e.clientX, e.clientY); if (e.isTrusted) target.setPointerCapture(e.pointerId); });
    target.addEventListener('mousedown', (e) => r.click(e.button, true, e.clientX, target.clientWidth)); addEventListener('mouseup', (e) => r.click(e.button, false, e.clientX, target.clientWidth));
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') r.move(e.clientX, e.clientY, target.clientWidth, now(e)); else r.touch(e.pointerId, 'move', e.clientX, e.clientY); });
    const up = (e: PointerEvent): void => { if (e.pointerType !== 'mouse') r.touch(e.pointerId, 'up', e.clientX, e.clientY); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    document.documentElement.addEventListener('mouseleave', () => r.gone()); target.addEventListener('contextmenu', (e) => e.preventDefault()); target.style.touchAction = 'none';
    addEventListener('blur', () => r.release()); document.addEventListener('visibilitychange', () => { if (document.hidden) r.release(); }); matchMedia('(orientation: portrait)').addEventListener('change', () => r.turned());
    addEventListener('gamepadconnected', () => this.pads++); addEventListener('gamepaddisconnected', () => { this.pads = Math.max(0, this.pads - 1); });
    const board = (navigator as { keyboard?: { getLayoutMap?(): Promise<Layout> } }).keyboard; board?.getLayoutMap?.().then((m) => { this.layout = m; }, () => {});
  }
  get hands(): Hands { return this.reader.hands; }
  /** The device used last. */ get device(): Device { return this.reader.device; }
  /** While false the hands rest, and the keys belong to a screen. */
  get enabled(): boolean { return this.reader.enabled; } set enabled(on: boolean) { this.reader.enable(on); }
  /** Seconds since anything was touched. */ get idle(): number { return this.reader.idle; }
  /** Seconds since every key, button and thumb is up. */ get quiet(): number { return this.reader.quiet; }

  /** Once a picture, also while the sea stands still: polls the pads, repeats held steps in the menu, lets the resting point of the mouse creep. `fallen`: she is under water. */
  update(dt: number, airborne: boolean, fallen = false): void { this.reader.padNow(this.pads > 0 ? this.firstPad() : null, dt); this.reader.update(dt, airborne, fallen); }
  /** Copies the hands into what the board reads; a flip is given once. */
  give(to: Hands): void { const h = this.reader.hands; to.lean = h.lean; to.low = h.low; to.follow = h.follow; if (h.flip) { to.flip = h.flip; h.flip = 0; } if (h.press) { to.press = true; h.press = false; } }
  /** Any riding press. It already steers; answer true when it closed a screen, then its low waits for the next press. */
  onPress(f: () => boolean | void): () => void { this.presses.add(f); return () => this.presses.delete(f); }
  /** Escape, P, Start or Select while riding. */
  onMenu(f: () => void): () => void { this.menus.add(f); return () => this.menus.delete(f); }
  /** What arrows, Escape, P and the pad ask of the screens while `enabled` is false. */
  onStep(f: (s: Step) => void): () => void { this.steps.add(f); return () => this.steps.delete(f); }
  /** Everything is let go. */
  release(): void { this.reader.release(); }

  /** Which hand does it, in the words of the device used last. */
  handLine(id: HandLine): string {
    const d = this.device, c = this.settings.now, press = c.low === 'press', line = press && id === 'low' ? 'press' : press && id === 'tube' ? 'tubePress' : id; if (d !== 'keys' || id === 'menu') return LINES[line][d];
    const name = (job: Job): string => keyName(c[job] ?? keysOf(c, job)[0]!, this.layout), printed = (code: string, usual: string): string => { const n = keyName(code, this.layout); return /^\p{L}$/u.test(n) ? n : usual; };
    if (id === 'low' || id === 'tube') return c.keyLow === null ? LINES[line].keys : `${press ? 'Press' : 'Hold'} ${name('keyLow')}${id === 'tube' ? '' : press ? ', again to stand' : ', then let go'}`;
    return c.keyLeft === null && c.keyRight === null ? `Left and right arrows, or ${printed('KeyA', 'A')} and ${printed('KeyD', 'D')}` : sentence(`${name('keyLeft')} and ${name('keyRight')}`);
  }
  /** All keys of a job in words, as this keyboard prints them: "Left arrow or A". */
  keysFor(job: Job): string { return keyNames(this.settings.now, job, this.layout); }
  /** The key that grabs the board in the air for as long as it is held: S and the down arrow flip her there. Empty where one press keeps her low. */
  grabKey(): string { const c = this.settings.now; return c.low === 'press' ? '' : keyName(keysOf(c, 'keyLow')[0]!, this.layout); }
  /** The keys that flip her in the air, in words. */
  flipKeys(): string { return flipNames(this.settings.now, this.layout); }
  /** Gives a key a new job; false when it already does something else. */
  change(job: Job, code: string): boolean { if (taken(code, job, this.settings.now)) return false; this.settings.set(job, code); return true; }

  private firstPad(): PadState | null {
    const s = this.padState; let p: Gamepad | null = null; for (const q of navigator.getGamepads()) if (q?.connected && (!p || rank(q, this.padAt) > rank(p, this.padAt))) p = q; if (!p) return null; this.padAt = p.index;
    s.axes.length = Math.min(p.mapping === 'standard' ? 4 : 2, p.axes.length); /* wheels and pedals have axes that rest at one end */ s.buttons.length = p.buttons.length; for (let i = 0; i < s.axes.length; i++) s.axes[i] = p.axes[i]!; for (let i = 0; i < s.buttons.length; i++) s.buttons[i] = p.buttons[i]!.value; return s;
  }
}
/** Of several pads: one whose buttons are known comes before a wheel or a headset, then one with a button down, then the one that rode last. */
function rank(p: Gamepad, last: number): number { let down = false; if (p.mapping === 'standard') for (const b of p.buttons) down ||= b.value > 0.5; return (p.mapping === 'standard' ? 4 : 0) + (down ? 2 : 0) + (p.index === last ? 1 : 0); }
/** Enter and Space on a button are for that button. */
function ownsKey(e: KeyboardEvent): boolean { return (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && e.target instanceof Element && e.target.closest('button, a, [role=slider], [role=radio]') !== null && !e.target.closest('[data-ride]'); }
