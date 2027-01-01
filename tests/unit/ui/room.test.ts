// Words keep inside the picture and clear of each other: reckoned from the numbers in the style sheets, for every size
// of the words. The same with real letters, in a browser: tests/integration/words.spec.ts.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import data from '../../../data/words.json' with { type: 'json' };

const read = (name: string): string => readFileSync(new URL(`../../../src/ui/${name}.css`, import.meta.url), 'utf8'), words = read('words');
const size = (w: number, h: number, large: boolean): number => (large ? 1.3 : 1) * Math.min(28, Math.max(16, 13 + 0.0102 * Math.min(w, h))); // --u
/** The numbers in the first rule that looks like this. */ const numbers = (css: string, rule: RegExp): number[] => { const m = css.match(rule); expect(m, String(rule)).not.toBeNull(); return m!.slice(1).map(Number); };
const WINDOWS = [[1920, 1080], [1280, 720], [1024, 768], [960, 540], [844, 390], [640, 360], [568, 320], [400, 225]] as const;

test('a caption at the top stays in the picture when no hint stands over it', () => {
  const C = data.caption, all = Object.entries(C.words).flatMap(([n, w]) => (n === 'lip' ? [w] : Object.values(C.where).map((a) => `${w} ${a}`))), /** Of its own size, as Figtree sets "A wave breaks to the right": nothing longer may come in unmeasured. */ WIDEST = 11.71; expect(Math.max(...all.map((w) => w.length))).toBeLessThanOrEqual(26);
  const [margin] = numbers(words, /\.oversea\[data-touch\] \.says \{ inset: 0 (\d+)px/) as [number], [wide, less] = numbers(words, /\.pair \{[^}]*min-width: calc\(([\d.]+) \* var\(--u\) - (\d+)px\)/) as [number, number];
  for (const [w, h] of WINDOWS) for (const large of [false, true]) { const u = size(w, h, large), half = Math.max(0.85 * u, 14) * WIDEST / 2, middle = margin + Math.max(0, wide * u - less) / 2; expect(middle - half, `${w} x ${h}${large ? ' large' : ''}: from the edge, px`).toBeGreaterThan(16); expect(middle + half, `${w} x ${h}${large ? ' large' : ''}: it keeps to its side`).toBeLessThan(w * 0.66); }
});
