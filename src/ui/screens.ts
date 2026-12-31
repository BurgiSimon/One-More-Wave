// Everything on screen that is not the sea: title, menu, print, shelf, the
// hidden tab. It asks the flow for changes and answers its events; the pieces
// are in kit.ts, the words in phrases.ts. Design: design/ux/screens-and-words.md.

import { load, save } from '../core/store.ts';
import type { Flow, FlowEvent } from '../game/flow.ts';
import type { Moment, Part } from '../game/moment.ts';
import type { Settings } from '../game/settings.ts';
import type { Input } from '../input/input.ts';
import { Breath, dissolveFirst } from './cover.ts';
import { answer, drawing, make } from './kit.ts';
import { menuPage, silent, switchSound } from './menu.ts';
import { Panel } from './panel.ts';
import { goOnLine, markSeen } from './phrases.ts';
import { PrintView, shelfPage, type Press, type ShelfLike } from './prints.ts';
import { Title } from './title.ts';
import type { Page } from './kit.ts';
import './words.css';
import './style.css';

/** What the screens need from the others. */
export interface ScreensNeeds {
  readonly flow: Flow; readonly settings: Settings; readonly input: Input; readonly shelf: ShelfLike; /** src/print: paint, png, fileName, altText. */ readonly press: Press;
  readonly sound: { /** The soft wooden tap. */ tap(): void; /** A moment of it at its new level. */ sample(w: 'surf' | 'music'): void; /** One plucked note for ride `i` of the day. */ ladder(i: number): void };
  /** A press on the beach: bring the print now. */ hurry(): void; /** "Hear the hints again". */ hintsAgain?(): void; /** A hint speaks of the menu right now. */ menuTold?(): boolean;
}

export class Screens implements Part {
  /** Words follow the hands also while the sea stands still. */ readonly always = true;
  readonly el = make('div', 'ui'); private readonly o: ScreensNeeds; private readonly title: Title; private readonly mark: HTMLButtonElement; private readonly panel: Panel; private readonly menu: Page; private readonly print: PrintView; private readonly breath = new Breath();
  private pictures = 0; private readonly visit = visits(); private printed = false; private shelved = '';

  constructor(root: HTMLElement, o: ScreensNeeds) {
    this.o = o; const { flow, settings, input } = o, page = document.documentElement; answer.tap = () => o.sound.tap();
    this.title = new Title(() => this.pressed(), () => switchSound(settings)); this.mark = markButton(() => { answer.tap(); if (flow.over === 'menu') this.panel.close(); else this.openMenu(); }); this.panel = new Panel(this.mark, () => this.menuClosed());
    this.menu = menuPage({ settings, input, panel: this.panel, shelf: shelfPage(o.press, o.shelf, this.panel), canWatch: () => flow.stage === 'title' || flow.stage === 'play', watch: () => { this.panel.close(); flow.go('watch'); }, sample: (w) => o.sound.sample(w), hearHintsAgain: () => o.hintsAgain?.(), canFill: document.fullscreenEnabled === true, fill: fillScreen });
    this.print = new PrintView(o.press, () => { flow.go('play'); }, (i) => o.sound.ladder(i)); this.el.append(this.title.el, this.print.el, this.breath.el, this.panel.beside, this.panel.el, this.mark); root.append(this.el);
    this.el.addEventListener('keydown', (e) => { if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter')) e.preventDefault(); }); // a browser presses the button again with every repeat of a held Enter
    settings.on((s) => { page.dataset.words = s.words; page.dataset.lens = s.lens; }); flow.on((e) => this.changed(e)); this.stage(); this.title.show(flow.stage === 'title');
    input.onPress(() => this.pressed()); input.onMenu(() => this.openMenu()); input.onStep((s) => { page.dataset.ring = ''; if (this.panel.open) this.panel.step(s); else if (s === 'menu') this.openMenu(); else this.print.step(s); });
    addEventListener('keydown', (e) => { page.dataset.ring = ''; if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'KeyM') { switchSound(settings); this.panel.sync(); } else if (e.code === 'KeyF' && document.fullscreenEnabled) fillScreen(); }); addEventListener('pointerdown', () => { delete page.dataset.ring; }, true);
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && flow.over === 'none' && (flow.stage === 'play' || flow.stage === 'watch')) this.openMenu(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (flow.over === 'none') flow.cover('hidden'); } else if (flow.over === 'hidden' && flow.stage !== 'play') flow.cover('none'); });
  }
  /** Told once a picture. */
  update(m: Moment): void {
    const { flow, settings, input } = this.o; if (++this.pictures === 3) dissolveFirst(); // the first pictures are drawn by now
    if (flow.still) { this.breathe(); return; }
    if (flow.stage === 'title') this.title.update(input.device, silent(settings.now), this.visit); toggle(this.mark, 'seen', markSeen(flow.stage, flow.since, input.idle, this.o.menuTold?.()));
    if (flow.stage === 'beach' && m.day && this.shelved !== m.day.id) { this.shelved = m.day.id; this.o.shelf.add(m.day); } // kept from the first moment on the sand: the page may close before the print is there
    if (flow.stage === 'print') { if (!this.print.on && !this.printed) { this.printed = true; if (m.day) this.o.shelf.add(m.day); this.print.show(m.day, settings.now.lens === 'calm'); } this.print.update(input.quiet); }
  }
  /** Opens the menu over whatever is there. */
  openMenu(): void { const { flow } = this.o; if (this.panel.open) return; flow.cover('menu'); this.panel.show(this.menu); this.mark.setAttribute('aria-expanded', 'true'); }

  private menuClosed(): void { this.mark.setAttribute('aria-expanded', 'false'); this.o.flow.cover('none'); if (this.o.flow.stage === 'print') this.print.focus(); else if (this.o.flow.stage !== 'title' || document.documentElement.dataset.ring === undefined) (document.activeElement as HTMLElement | null)?.blur(); } // Space must be the rider's again, not the mark's
  /** A riding press: it closes what it can close and steers from there. */
  private pressed(): boolean { const { flow } = this.o; if (flow.over === 'hidden') { flow.cover('none'); return true; } if (flow.stage === 'title' || flow.stage === 'watch') return flow.go('play'); if (flow.stage === 'beach') { this.o.hurry(); return true; } return false; }
  /** The words over a sea that stopped because the tab was hidden. */
  private breathe(): void { const { flow, input } = this.o; this.breath.show(flow.over === 'hidden' && flow.stage === 'play' ? goOnLine(input.device) : null); }
  private changed(e: FlowEvent): void {
    if (e.e === 'over') this.breathe();
    else { this.title.show(e.to === 'title'); if (e.from === 'print') this.print.hide(); if (e.to !== 'print') this.printed = false; } this.stage();
  }
  /** Tells the style sheet and the hands where we are. */
  private stage(): void { const { flow, input } = this.o, d = document.documentElement.dataset; d.stage = flow.stage; d.over = flow.over; input.enabled = flow.over !== 'menu' && flow.stage !== 'print'; const shut = flow.over === 'menu'; this.title.el.inert = shut || flow.stage !== 'title'; this.print.el.inert = shut || !this.print.on; }
}
const toggle = (e: HTMLElement, name: string, on: boolean): void => { if (name in e.dataset !== on) { if (on) e.dataset[name] = ''; else delete e.dataset[name]; } };
/** Leaves or enters the full screen; a browser that says no is left alone. */
function fillScreen(): void { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {}); }
/** The two lines of swell in the corner; a cross while the menu is open. */
function markButton(act: () => void): HTMLButtonElement {
  const line = (name: string, d: string): string => `<path class="${name}" d="${d}"/>`, b = make('button', 'mark', drawing('swells', '0 0 44 44', line('far', 'M6 18.5 C 11 11.5 16.5 10.8 22 15 S 32.5 19.6 38 12.5 C 34.2 21 27.5 22.4 21 18.4 S 11 13.8 6 18.5 Z') + line('near', 'M6 30.5 C 11 23.5 16.5 22.8 22 27 S 32.5 31.6 38 24.5 C 34.2 33 27.5 34.4 21 30.4 S 11 25.8 6 30.5 Z') + line('cross', 'M10.4 11.2 C 19 16 28 24.6 33.8 33.2 C 25 28.6 16 19.8 10.4 11.2 Z M33.4 10.6 C 28.6 19.2 19.4 28.2 10.2 33.6 C 15.2 24.8 24.6 15.6 33.4 10.6 Z')));
  b.type = 'button'; b.setAttribute('aria-label', 'Menu'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-haspopup', 'dialog'); b.addEventListener('click', act); return b;
}
/** Which visit this is, 1 for the first. */
function visits(): number { const n = (load('omw.visits', 1, (v) => (typeof v === 'number' && v >= 0 && v < 1e6 ? v : null)) ?? 0) + 1; save('omw.visits', 1, Math.min(n, 99)); return n; }
