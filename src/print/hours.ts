// The hours of the day as ink and as words: design/gdd/beach-and-print.md, rule 6.

import { lerp } from '../core/math.ts';

export type Rgb = readonly [number, number, number];
export const rgb = (hex: string): Rgb => { const v = parseInt(hex.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
export const css = ([r, g, b]: Rgb, a = 1): string => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)}${a < 1 ? ` / ${a}` : ''})`;
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** How ink lies on what is under it: `a` of it, multiplied. */
export const over = (paper: Rgb, ink: Rgb, a: number): Rgb => [0, 1, 2].map((i) => paper[i]! * (1 - a + (a * ink[i]!) / 255)) as unknown as Rgb;
const light = (c: Rgb): number => { const f = (v: number): number => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
/** Contrast of two colours, 1..21. */
export const contrast = (a: Rgb, b: Rgb): number => { const p = light(a), q = light(b); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };

export const PAPER = rgb('#F4E9D6'), INK = rgb('#0B2430'), VERMILION = rgb('#E8452A'), DEEP = rgb('#0D5F63');
const INKS: readonly (readonly [number, Rgb])[] = [[5, rgb('#1F3F78')], [6.5, rgb('#B4506E')], [8.5, rgb('#2E7F86')], [12, rgb('#1C6CA3')], [15.5, rgb('#1E7D6E')], [17.2, rgb('#B0660F')], [18.4, rgb('#CF3F22')], [19.4, rgb('#74478A')], [21, rgb('#1F3F78')]];
/** The colour a ride at this hour is printed in. */
export function inkAt(hour: number): Rgb { if (hour <= 5 || hour >= 21) return INKS[0]![1]; let i = 0; while (INKS[i + 1]![0] < hour) i++; const [h0, a] = INKS[i]!, [h1, b] = INKS[i + 1]!; return mix(a, b, (hour - h0) / (h1 - h0)); }

const WORDS: readonly (readonly [number, string])[] = [[5, 'night'], [7.5, 'dawn'], [11, 'morning'], [14, 'noon'], [16.5, 'afternoon'], [18.2, 'gold'], [19, 'sunset'], [20.5, 'dusk'], [24, 'night']];
export const wordAt = (hour: number): string => (WORDS.find(([until]) => hour < until) ?? WORDS[0]!)[1];
/** "from gold into night", or "gold" when it stayed. */
export const span = (from: number, to: number): string => { const a = wordAt(from), b = wordAt(to); return a === b ? a : `from ${a} into ${b}`; };
/** The same as a sentence of its own. */
export const hoursLine = (from: number, to: number): string => { const s = span(from, to); return s[0]!.toUpperCase() + s.slice(1); };
