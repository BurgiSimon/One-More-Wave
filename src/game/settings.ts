// What the player chose in the menu. Everyone may read it; the menu writes it.
// Meaning of each row: design/ux/screens-and-words.md.

import { load, save } from '../core/store.ts';
import type { BoardName } from '../ride/board.ts';

export interface Choices {
  /** The sun stays while you ride. */ hold: boolean; board: BoardName;
  /** 0..100 in tens; what is heard is the value squared. */ all: number; surf: number; music: number; muted: boolean; captions: boolean;
  lens: 'lively' | 'calm'; low: 'hold' | 'press'; lean: 'soft' | 'even' | 'quick'; words: 'normal' | 'large'; hints: boolean;
  /** KeyboardEvent.code of changed keys, null for the usual ones. */ keyLeft: string | null; keyRight: string | null; keyLow: string | null;
}
const KEY = 'omw.settings', VERSION = 1;
export const usual = (calm = false): Choices => ({ hold: false, board: 'egg', all: 80, surf: 100, music: 100, muted: false, captions: false, lens: calm ? 'calm' : 'lively', low: 'hold', lean: 'even', words: 'normal', hints: true, keyLeft: null, keyRight: null, keyLow: null });

/** Takes what was stored and keeps only what makes sense. */
export function sound(v: unknown, base: Choices): Choices | null {
  if (typeof v !== 'object' || v === null) return null; const s = v as Record<string, unknown>, out = { ...base }; const pick = <K extends keyof Choices>(k: K, ok: (x: unknown) => boolean): void => { if (ok(s[k])) out[k] = s[k] as Choices[K]; };
  const flag = (x: unknown): boolean => typeof x === 'boolean', ten = (x: unknown): boolean => typeof x === 'number' && x >= 0 && x <= 100, of = (...a: string[]) => (x: unknown): boolean => a.includes(x as string), code = (x: unknown): boolean => x === null || (typeof x === 'string' && x.length < 24);
  pick('hold', flag); pick('muted', flag); pick('captions', flag); pick('hints', flag); pick('all', ten); pick('surf', ten); pick('music', ten); pick('board', of('egg', 'fish', 'log')); pick('lens', of('lively', 'calm')); pick('low', of('hold', 'press')); pick('lean', of('soft', 'even', 'quick')); pick('words', of('normal', 'large')); pick('keyLeft', code); pick('keyRight', code); pick('keyLow', code); return out;
}

export class Settings {
  readonly now: Choices; private readonly ears = new Set<(s: Choices) => void>();
  constructor(calm = false) { const base = usual(calm); this.now = load(KEY, VERSION, (v) => sound(v, base)) ?? base; }
  /** Changes one thing, keeps it, tells everyone. */
  set<K extends keyof Choices>(k: K, v: Choices[K]): void { if (this.now[k] === v) return; this.now[k] = v; save(KEY, VERSION, this.now); for (const f of this.ears) f(this.now); }
  /** Calls `f` at every change, and once now. */
  on(f: (s: Choices) => void): () => void { this.ears.add(f); f(this.now); return () => this.ears.delete(f); }
}
