// Everyone who lives in this sea, as plain behaviour: runs without a picture.

import { makeRng } from '../core/rng.ts';
import type { Moment } from '../game/moment.ts';
import { Dolphins } from './dolphins.ts';
import { Flyers, Sparks } from './fish.ts';
import { Pelicans } from './pelicans.ts';
import { Senses, type Kind } from './senses.ts';
import { Terns } from './terns.ts';
import { Whale } from './whale.ts';

export class Company {
  readonly senses = new Senses(); readonly pelicans: Pelicans; readonly terns: Terns; readonly dolphins: Dolphins; readonly whale: Whale; readonly flyers: Flyers; readonly sparks: Sparks; private readonly all: readonly Kind[];
  /** The same seed, the same evening: everyone has their own chance, so one kind does not change another. */
  constructor(seed = 7) {
    this.pelicans = new Pelicans(makeRng(seed * 31 + 1)); this.terns = new Terns(makeRng(seed * 31 + 2)); this.dolphins = new Dolphins(makeRng(seed * 31 + 3)); this.whale = new Whale(makeRng(seed * 31 + 4)); this.flyers = new Flyers(makeRng(seed * 31 + 5)); this.sparks = new Sparks(makeRng(seed * 31 + 6));
    this.all = [this.pelicans, this.terns, this.dolphins, this.whale, this.flyers, this.sparks];
  }
  /** Asks one kind for a visit now: for looking at it, and for tests. */
  call(kind: 'pelicans' | 'terns' | 'dolphins' | 'whale' | 'flyers' | 'sparks'): void { this[kind].call(); }
  update(m: Moment): void { this.senses.update(m); if (this.senses.moved) for (const k of this.all) k.forget(); for (const k of this.all) k.update(m, this.senses); }
}
