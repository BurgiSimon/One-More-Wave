// Keeps things between visits. Every entry carries a version; one that cannot be
// read is put aside as `<key>.old` and never breaks the game.

/** Where entries live: the browser's storage, or memory when there is none. */
export interface Box { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const memory = new Map<string, string>();
const inMemory: Box = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => { memory.set(k, v); }, removeItem: (k) => { memory.delete(k); } };
function find(): Box { try { const s = globalThis.localStorage; s.setItem('omw.try', '1'); s.removeItem('omw.try'); return s; } catch { return inMemory; } }
let box: Box | null = null;
/** For tests: another place to keep things. */
export function keepIn(b: Box | null): void { box = b; }
const at = (): Box => (box ??= find());
/** False when the browser keeps nothing: entries last until the page closes. */
export const lasting = (): boolean => at() !== inMemory;

/** Reads an entry; `check` turns what was stored into a sound value or null. */
export function load<T>(key: string, version: number, check: (v: unknown) => T | null): T | null {
  const text = at().getItem(key); if (text === null) return null;
  try { const e = JSON.parse(text) as { version?: unknown; value?: unknown }; const v = e.version === version ? check(e.value) : null; if (v !== null) return v; } catch { /* broken: put aside below */ }
  try { at().setItem(`${key}.old`, text); at().removeItem(key); } catch { /* full: leave it */ } return null;
}
/** Writes an entry; false when the browser refused. */
export function save(key: string, version: number, value: unknown): boolean { try { at().setItem(key, JSON.stringify({ version, value })); return true; } catch { return false; } }
