// Keeps the picture smooth: draws fewer pixels on a slow device, and more again
// when there is room. It only sees how long pictures take, so it can be tested
// without one. Budgets: docs/architecture/architecture.md.

/** What can be saved, from the full picture down: pixels first, then smooth edges, then every second column of the water. */
export const LEVELS = [{ scale: 1, samples: 4, thin: false }, { scale: 0.86, samples: 4, thin: false }, { scale: 0.74, samples: 4, thin: false }, { scale: 0.74, samples: 2, thin: true }, { scale: 0.62, samples: 2, thin: true }, { scale: 0.52, samples: 2, thin: true }, { scale: 0.44, samples: 1, thin: true }] as const;
const WINDOW = 40, SLOW = 19.4, SMOOTH = 17.6;

export class Governor {
  level = 0; private readonly times: number[] = []; private slow = 0; private calm = 0; private rest = 0; private before = 0; private idle = 0; private away = 0;
  /** Seconds of smooth pictures before it dares a finer one; doubles each time that was too much. */ private patience = 8; private tried = 0;
  get now(): (typeof LEVELS)[number] { return LEVELS[this.level]!; }
  /** Tells how long the last picture took, in milliseconds. True when the level changed. */
  note(ms: number): boolean {
    if (ms <= 0) return false; if (ms > 250) { if (++this.away < 4) { this.times.length = 0; return false; } ms = 250; } else this.away = 0; // one long gap: the tab was away; many: the device
    if (this.rest > 0) { this.rest--; return false; } this.times.push(ms); if (this.times.length < (ms > 60 ? 10 : WINDOW)) return false;
    const middle = [...this.times].sort((a, b) => a - b)[this.times.length >> 1]!, span = this.times.reduce((a, b) => a + b, 0) / 1000; this.times.length = 0; this.tried = Math.max(0, this.tried - span);
    if (middle > SLOW) {
      this.calm = 0; if (++this.slow < 2 && middle < 60) return false; this.slow = 0;
      // fewer pixels that did not help mean something else is slow (a screen that runs at 30): give them back
      if (this.before && middle > this.before * 0.94) { if (++this.idle >= 2) { if (this.idle > 2) return false; return this.to(Math.max(0, this.level - 2), middle); } } else this.idle = 0;
      if (this.tried > 0) this.patience = Math.min(240, this.patience * 2); return this.to(Math.min(LEVELS.length - 1, this.level + 1), middle);
    }
    this.slow = 0; if (middle > SMOOTH || !this.level) { this.calm = 0; return false; } this.calm += span; if (this.calm < this.patience) return false; this.calm = 0; this.tried = 12; this.before = 0; this.idle = 0; return this.to(this.level - 1, 0);
  }
  private to(level: number, middle: number): boolean { if (level === this.level) return false; this.level = level; this.before = middle; this.rest = 6; return true; }
}
