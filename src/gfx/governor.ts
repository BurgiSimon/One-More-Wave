// Keeps the picture smooth: draws fewer pixels on a slow device, and more again
// when there is room. It only sees how long pictures take, so it can be tested
// without one. Budgets: docs/architecture/architecture.md.

import { clamp } from '../core/math.ts';

/** What can be saved, from the full picture down: pixels first (and how sharp the water's pattern stays toward the horizon), then smooth edges, then every second column of the water. */
export const LEVELS = [{ scale: 1, samples: 4, thin: false, sharp: 8 }, { scale: 0.86, samples: 4, thin: false, sharp: 4 }, { scale: 0.74, samples: 4, thin: false, sharp: 2 }, { scale: 0.74, samples: 2, thin: true, sharp: 2 }, { scale: 0.62, samples: 2, thin: true, sharp: 2 }, { scale: 0.52, samples: 2, thin: true, sharp: 2 }, { scale: 0.44, samples: 1, thin: true, sharp: 1 }] as const;
/** Sixty pictures a second are enough on any screen; a slower screen cannot show more than its own. */ const ENOUGH = 1000 / 60;
/** Slow and smooth, as shares of the time a picture may take. */ const SLOW = 1.09, SMOOTH = 1.044;
/** Pictures that are looked at together. */ const WINDOW = 40;
/** A picture that takes this many times what it may is hard; so many of them and it acts at once; from `VERY` times on it goes two levels down. */ const HARD = 1.5, RUN = 12, VERY = 2.05;
/** Seconds: of smooth pictures before it dares a finer one, at first and at most; within which a step up that went wrong is held against it; of smooth pictures that make a level a home. */ const PATIENCE = 6, MOST = 240, REGRET = 30, HOME = 6;
/** Empty pictures it waits for, how many of the last ones tell the beat of the screen, and which share of them has to agree. */ const EMPTY = 8, LAST = 24, AGREE = 0.7; /** Milliseconds it waits for them at most; a picture that was held up counts a tenth of a second. */ const LONG = 700;

export class Governor {
  level = 0; /** Milliseconds between two pictures the screen can show, as far as that is known. */ beat = ENOUGH;
  private readonly empty: number[] = []; private waited = 0; private readonly times: number[] = []; private slow = 0; private calm = 0; private away = 0; private hard = 0; /** All pictures since the first hard one, and how many. */ private sum = 0; private many = 0;
  /** Milliseconds in which nothing is judged: the first second, and just after a step. */ private rest = 1000; private before = 0; /** The level from which the last steps down brought nothing. */ private from = 0;
  /** Length of a picture when nothing helped, not even the last level: something else is slow (a screen that began to save its battery). 0: still trying. */ private given = 0;
  /** Seconds of smooth pictures before it dares a finer one; doubles each time that was too much, halves when it was not. */ private patience = PATIENCE; private tried = 0;
  /** The level that was smooth for a while before the last hard passage: when that is over it goes back there in one step. If it did not hold, the one below counts next time. */ private home = -1; private smooth = 0;
  get now(): (typeof LEVELS)[number] { return LEVELS[this.level]!; }
  /** The level to begin with at the next visit: not that of a hard moment. */ get usual(): number { return this.home >= 0 ? Math.min(this.home, this.level) : this.level; }
  /** Has it seen enough empty pictures, or waited long enough for them? */ get knows(): boolean { return this.empty.length >= EMPTY || this.waited >= LONG; }
  /** Tells how long an empty picture took, in milliseconds: before the first evening is drawn nothing holds the screen up, so this is its own beat. A device that is still busy stumbles, and then nothing is believed. */
  learn(ms: number): void {
    this.waited += clamp(ms, 0, 100); if (ms <= 1 || ms > 100) return; this.empty.push(ms); if (this.empty.length > LAST) this.empty.shift(); if (this.empty.length < EMPTY) return; const all = [...this.empty].sort((a, b) => a - b), mid = all[all.length >> 1]!; this.beat = mid > ENOUGH && all[all.length >> 3]! > mid * 0.9 && all.filter((v) => Math.abs(v - mid) < mid * 0.06).length >= all.length * AGREE ? mid : ENOUGH;
  }
  /** Tells how long the last picture took, in milliseconds. True when the level changed. */
  note(ms: number): boolean {
    if (ms <= 0) return false; if (ms > 250) { if (++this.away < 4) { this.fresh(); return false; } ms = 250; } else this.away = 0; // one long gap: the tab was away; many: the device
    if (this.rest > 0) { this.rest -= ms; return false; } const may = Math.max(ENOUGH, this.beat); this.times.push(ms); if (this.tried > 0 && (this.tried -= ms / 1000) <= 0) this.patience = Math.max(PATIENCE, this.patience / 2);
    // a hard passage, the inside of a tube for one, is over before two windows have passed: a dozen hard pictures nearly in a row are enough
    const hard = ms > may * HARD; if (hard || this.hard) { this.sum += ms; this.many++; this.hard += hard ? 1 : -1; if (this.hard >= RUN) { const mean = this.sum / this.many; return this.down(mean, mean > may * VERY ? 2 : 1); } if (!this.hard) this.sum = this.many = 0; }
    if (this.times.length < WINDOW) return false;
    // a screen shows whole beats, so slow pictures are a mix of short and long ones: their mean tells the truth, the middle one does not. The slowest tenth are hiccups.
    const all = [...this.times].sort((a, b) => a - b), most = all.slice(0, Math.ceil(all.length * 0.9)), mean = most.reduce((a, b) => a + b, 0) / most.length, span = this.times.reduce((a, b) => a + b, 0) / 1000; this.times.length = 0;
    if (this.beat > ENOUGH && all[all.length >> 3]! < this.beat * 0.9) this.beat = ENOUGH; // it can do better than it seemed
    if (mean > may * SLOW) return ++this.slow < 2 ? false : this.down(mean, 1);
    this.slow = this.given = this.before = 0; if (mean > may * SMOOTH) { this.calm = this.smooth = 0; return false; } this.smooth += span; if (this.smooth >= HOME && (this.home < 0 || this.level <= this.home)) this.home = this.level;
    if (!this.level) return false; this.calm += span; if (this.calm < this.patience) return false;
    this.tried = REGRET; return this.to(this.home >= 0 && this.home < this.level ? this.home : this.level - 1, 0);
  }
  private down(mean: number, by: number): boolean {
    this.slow = this.calm = this.smooth = 0; this.fresh();
    if (this.given) { if (mean < this.given * 1.3) return false; this.given = 0; this.before = 0; } // it became slower still: worth another look
    // a step that brought nothing may only have missed the next beat, so it goes on down to the last level before it gives the pixels back
    if (!this.before || mean < this.before * 0.94) this.from = this.level; else if (this.level === LEVELS.length - 1) { this.given = mean; return this.to(this.from, mean); }
    if (this.tried > 0) { this.tried = 0; this.patience = Math.min(MOST, this.patience * 2); if (this.home >= 0 && this.level <= this.home) this.home = Math.min(LEVELS.length - 1, this.level + 1); } return this.to(Math.min(LEVELS.length - 1, this.level + by), mean);
  }
  private to(level: number, mean: number): boolean { if (level === this.level) return false; this.level = level; this.before = mean; this.rest = 100; this.calm = this.smooth = 0; this.fresh(); return true; }
  private fresh(): void { this.times.length = this.hard = this.sum = this.many = 0; }
}
