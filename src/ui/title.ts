// What stands under the name: a board on the water with the words that start the
// ride, and one small line. Design: design/ux/screens-and-words.md, "Title".

import type { Device } from '../input/input.ts';
import { answer, drawing, make } from './kit.ts';
import { rideLine, smallLine } from './phrases.ts';

/** A longboard seen from above, nose to the right: deck, the shaded rail toward us, a pinline, and the stringer where the words leave it free. */
const BOARD = '<path class="deck" d="M3 33C3 22 12 15 32 10.5C72 2 122 .8 172 2C238 3.6 290 11.5 313.5 27.5Q321 33 313.5 38.5C290 53.5 238 60.6 172 62.2C122 63.2 72 62 32 54.5C12 51 3 44 3 33Z"/><path class="rail" d="M3 33C3 44 12 51 32 54.5C72 62 122 63.2 172 62.2C238 60.6 290 53.5 313.5 38.5Q317.4 35.6 317.2 33C288 48.6 234 54.8 172 56.2C122 57.2 74 56.2 36 49.4C17 46 6.4 41 3 33Z"/><path class="pin" d="M10 32.4C10.6 24.6 19 19.4 35 15.8C74 7.6 122 6.4 172 7.6C234 9.2 282 16.4 306.5 32.2C282 46.4 234 52.8 172 54.2C122 55.2 76 54.2 38 47.8C20 44.6 10.8 40 10 32.4Z"/>';
/** Seconds in which it is gone before it comes back on the other side. */
const OVER = 0.4;

export class Title {
  readonly el = make('section', 'title'); private readonly line = make('span', 'words'); private readonly ride = make('button', 'ride', make('span', 'afloat', drawing('board', '0 0 320 64', BOARD), this.line)); private readonly small = make('p', 'small'); private was = ''; private side = 'left'; private moving = false;
  /** `go` starts the ride, `loud` brings the sound back. */
  constructor(go: () => void, loud: () => void) {
    this.el.setAttribute('aria-label', 'One More Wave'); this.el.dataset.side = this.side; this.ride.querySelector('.board')!.setAttribute('preserveAspectRatio', 'none'); this.ride.type = 'button'; this.ride.dataset.ride = ''; this.ride.addEventListener('click', () => { answer.tap(); go(); }); this.el.append(make('h1', 'unseen', 'One More Wave'), this.ride, this.small);
    this.small.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) { loud(); answer.tap(); } });
  }
  /** Shows it, or lets it fade in 0.4 s. */
  show(on: boolean): void { if ('open' in this.el.dataset === on) return; if (on) this.el.dataset.open = ''; else delete this.el.dataset.open; this.el.inert = !on; }
  /** The words of this moment, on the side where the name stands: she rides on the other one. */
  update(device: Device, silent: boolean, visit: number): void {
    this.follow(document.documentElement.dataset.name ?? this.side); const upright = innerHeight > innerWidth, now = `${device} ${silent} ${upright}`; if (now === this.was) return; this.was = now; this.line.textContent = rideLine(device); const s = smallLine({ silent, device, upright, visit });
    if (s.acts) { const b = make('button', 'quiet', make('span', 'words', s.words)); b.type = 'button'; this.small.replaceChildren(b); } else this.small.textContent = s.words;
  }
  /** The name has changed sides (src/ui/name.ts says so on the root of the page): fades out here and in again there. */
  private follow(side: string): void {
    if (side === this.side || this.moving) return; this.moving = true; this.el.dataset.away = '';
    setTimeout(() => { this.moving = false; this.side = this.el.dataset.side = side; delete this.el.dataset.away; }, OVER * 1000);
  }
}
