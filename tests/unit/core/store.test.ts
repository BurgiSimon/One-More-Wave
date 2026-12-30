import { beforeEach, expect, test } from 'vitest';
import { keepIn, lasting, load, save, type Box } from '../../../src/core/store.ts';
import { Settings } from '../../../src/game/settings.ts';

let kept: Map<string, string>; const box = (full = false): Box => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } });
beforeEach(() => { kept = new Map(); keepIn(box()); });
const number = (v: unknown): number | null => (typeof v === 'number' ? v : null);
test('gives back what it was given', () => { expect(save('a', 1, 5)).toBe(true); expect(load('a', 1, number)).toBe(5); });
test('puts a broken or foreign entry aside', () => { kept.set('a', '{oops'); expect(load('a', 1, number)).toBeNull(); expect(kept.get('a.old')).toBe('{oops'); expect(kept.has('a')).toBe(false); save('b', 2, 5); expect(load('b', 1, number)).toBeNull(); });
test('says when the browser is full', () => { keepIn(box(true)); expect(save('a', 1, 5)).toBe(false); });
test('settings survive a visit, nonsense does not', () => { const s = new Settings(); s.set('lean', 'quick'); s.set('all', 30); expect(new Settings().now.lean).toBe('quick'); kept.set('omw.settings', JSON.stringify({ version: 1, value: { lean: 'wild', all: 40, muted: 'yes' } })); const n = new Settings().now; expect(n.lean).toBe('even'); expect(n.all).toBe(40); expect(n.muted).toBe(false); });
test('a completely full storage can still be read', () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), full = { length: 1, getItem: (k: string) => (k === 'a' ? '{"version":1,"value":5}' : null), setItem: () => { throw new Error('full'); }, removeItem: () => {} };
  Object.defineProperty(globalThis, 'localStorage', { value: full, configurable: true }); keepIn(null); expect(load('a', 1, number)).toBe(5); expect(lasting()).toBe(false); expect(save('a', 1, 6)).toBe(true); expect(load('a', 1, number)).toBe(6);
  if (old) Object.defineProperty(globalThis, 'localStorage', old); else delete (globalThis as { localStorage?: unknown }).localStorage; keepIn(null);
});
