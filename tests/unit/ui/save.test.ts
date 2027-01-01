import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const css = readFileSync(new URL('../../../src/ui/style.css', import.meta.url), 'utf8');
/** Brightness of a colour, 0 to 1, as contrast is reckoned. */ const bright = (c: readonly number[]): number => c.reduce((s, v, i) => s + [0.2126, 0.7152, 0.0722][i]! * (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), 0);
const under = (c: readonly number[], ink: readonly number[], share: number): number[] => c.map((v, i) => v + (ink[i]! - v) * share), hex = (name: string): number[] => css.match(new RegExp(`--${name}: #([0-9a-f]{6})`))![1]!.match(/../g)!.map((h) => parseInt(h, 16));
/** The camp's sand at noon, and how much of it the halo covers beside a letter where it covers least. Fitted to pictures of the three beaches: .23 of ink measured 4.23 to 4.40 and reckons 4.2, .32 measured 4.91 to 5.06 and reckons 4.8. */ const SAND = [255, 248, 214], HALO = 0.49;

test('"Save this print" keeps 4.5 to 1 against the palest sand at noon (accessibility, row 3)', () => {
  const shade = +[...css.matchAll(/\.ui \.deeds \.save::before \{[^}]*opacity: ([\d.]+)/g)].at(-1)![1]! /* the last word counts */, ink = hex('ink'), contrast = (bright(hex('paper')) + 0.05) / (bright(under(under(SAND, ink, shade * 0.9), ink, HALO)) + 0.05);
  expect(contrast).toBeGreaterThan(4.6); expect(shade, 'more would stand on the sand like a box').toBeLessThan(0.4);
});
