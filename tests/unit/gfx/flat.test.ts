// The water out to the horizon is painted with the same text as the waves, without the parts that only a wave has (`#define FLAT`).
import { expect, test } from 'vitest';
import { FRAGMENT } from '../../../src/gfx/water.ts';

/** The text a card gets with FLAT defined or not, without comments. */
const read = (flat: boolean): string => { const on: boolean[] = []; return FRAGMENT.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/\/\/.*$/, '')).filter((l) => { const q = /^\s*#(ifdef|ifndef) FLAT/.exec(l); if (q) { on.push((q[1] === 'ifdef') === flat); return false; } if (/^\s*#else/.test(l)) { on.push(!on.pop()); return false; } if (/^\s*#endif/.test(l)) { on.pop(); return false; } return on.every(Boolean); }).join('\n'); };
/** Every name that is given a value or a type somewhere in the text. */
const named = (text: string): Set<string> => { const all = new Set([...text.matchAll(/\b(?:float|int|bool|sampler2D|vec[234]|ivec2|mat2)\s+(\w+)/g)].map((q) => q[1]!)); for (const [, list] of text.matchAll(/\b(?:float|int|bool|vec[234]|ivec2|mat2)\s+([^;{]*)/g)) { let deep = 0, one = ''; for (const c of `${list!},`) { if (c === '(' || c === '[') deep++; if (c === ')' || c === ']') deep--; if (c === ',' && deep <= 0) { const n = /^\s*(?:(?:in|const|float|int|bool|vec[234])\s+)*([A-Za-z]\w*)/.exec(one); if (n) all.add(n[1]!); one = ''; } else one += c; } } return all; };

test('the flat water asks for nothing that only a wave gives it: one such name, and the sea ends before the horizon', () => {
  const flat = read(true), known = named(flat), wave = [...named(read(false))].filter((n) => !known.has(n)), used = new Set([...flat.matchAll(/(?<![.\w])([A-Za-z]\w*)/g)].map((q) => q[1]!)); expect(wave.length).toBeGreaterThan(5); expect(wave.filter((n) => used.has(n))).toEqual([]);
});
