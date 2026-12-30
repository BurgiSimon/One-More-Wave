// Keeps the picture smooth: draws fewer pixels on a slow device, and more again
// when there is room. It only sees how long pictures take, so it can be tested
// without one. Budgets: docs/architecture/architecture.md.

/** What can be saved, from the full picture down: pixels first, then smooth edges, then every second column of the water. */
export const LEVELS = [{ scale: 1, samples: 4, thin: false }, { scale: 0.86, samples: 4, thin: false }, { scale: 0.74, samples: 4, thin: false }, { scale: 0.74, samples: 2, thin: true }, { scale: 0.62, samples: 2, thin: true }, { scale: 0.52, samples: 2, thin: true }, { scale: 0.44, samples: 1, thin: true }] as const;
const WINDOW = 40, SLOW = 18.2, SMOOTH = 17.4;

export class Governor {
  level = 0; private readonly times: number[] = []; private slow = 0; private calm = 0; private rest = 0; private before = 0; private away = 0;
  /** The level from which the last steps down brought nothing. */ private from = 0;
  /** Length of a picture when nothing helped, not even the fifth level: something else is slow (a screen that runs at 30). 0: still trying. */ private given = 0;
  /** Seconds of smooth pictures before it dares a finer one; doubles each time that was too much. */ private patience = 8; private tried = 0;
  get now(): (typeof LEVELS)[number] { return LEVELS[this.level]!; }
  /** Tells how long the last picture took, in milliseconds. True when the level changed. */
  note(ms: number): boolean {
    if (ms <= 0) return false; if (ms > 250) { if (++this.away < 4) { this.times.length = 0; return false; } ms = 250; } else this.away = 0; // one long gap: the tab was away; many: the device
    if (this.rest > 0) { this.rest--; return false; } this.times.push(ms); if (this.times.length < (ms > 60 ? 10 : WINDOW)) return false;
    // a screen shows whole beats, so slow pictures are a mix of short and long ones: their mean tells the truth, the middle one does not. The slowest tenth are hiccups.
    const most = [...this.times].sort((a, b) => a - b).slice(0, Math.ceil(this.times.length * 0.9)), mean = most.reduce((a, b) => a + b, 0) / most.length, span = this.times.reduce((a, b) => a + b, 0) / 1000; this.times.length = 0; this.tried = Math.max(0, this.tried - span);
    if (mean > SLOW) {
      this.calm = 0; if (++this.slow < 2 && mean < 60) return false; this.slow = 0;
      if (this.given) { if (mean < this.given * 1.3) return false; this.given = 0; this.before = 0; } // it became slower still: worth another look
      // a step that brought nothing may only have missed the next beat, so it goes on down to the fifth level before it gives the pixels back
      if (!this.before || mean < this.before * 0.94) this.from = this.level; else if (this.level >= 5) { this.given = mean; return this.to(this.from, mean); }
      if (this.tried > 0) this.patience = Math.min(240, this.patience * 2); return this.to(Math.min(LEVELS.length - 1, this.level + 1), mean);
    }
    this.slow = 0; this.given = 0; if (mean > SMOOTH || !this.level) { this.calm = 0; return false; } this.calm += span; if (this.calm < this.patience) return false; this.calm = 0; this.tried = 12; this.before = 0; return this.to(this.level - 1, 0);
  }
  private to(level: number, mean: number): boolean { if (level === this.level) return false; this.level = level; this.before = mean; this.rest = 6; return true; }
}
