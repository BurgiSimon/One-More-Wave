// The lines under the name: one that starts the ride, one small one.

import type { Device } from '../input/input.ts';
import { answer, make } from './kit.ts';
import { rideLine, smallLine } from './phrases.ts';

export class Title {
  readonly el = make('section', 'title'); private readonly ride = make('button', 'ride', make('span', 'words')); private readonly small = make('p', 'small'); private was = '';
  /** `go` starts the ride, `loud` brings the sound back. */
  constructor(go: () => void, loud: () => void) {
    this.el.setAttribute('aria-label', 'One More Wave'); this.ride.type = 'button'; this.ride.dataset.ride = ''; this.ride.addEventListener('click', go); this.el.append(make('h1', 'unseen', 'One More Wave'), this.ride, this.small);
    this.small.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) { loud(); answer.tap(); } });
  }
  /** Shows it, or lets it fade in 0.4 s. */
  show(on: boolean): void { if ('open' in this.el.dataset === on) return; if (on) this.el.dataset.open = ''; else delete this.el.dataset.open; this.el.inert = !on; }
  /** The words of this moment. */
  update(device: Device, silent: boolean, visit: number): void {
    const upright = innerHeight > innerWidth, now = `${device} ${silent} ${upright}`; if (now === this.was) return; this.was = now; this.ride.firstElementChild!.textContent = rideLine(device); const s = smallLine({ silent, device, upright, visit });
    if (s.acts) { const b = make('button', 'quiet', make('span', 'words', s.words)); b.type = 'button'; this.small.replaceChildren(b); } else this.small.textContent = s.words;
  }
}
