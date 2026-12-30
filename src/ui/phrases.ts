// The words that depend on something: which device, which hour, how loud.
// All sentences come from design/ux/screens-and-words.md. No browser needed.

import type { Device } from '../input/input.ts';

/** The words of the day, each with an hour that stands for it. */
export const HOURS: readonly { readonly word: string; readonly hour: number }[] = [
  { word: 'Dawn', hour: 6 }, { word: 'Morning', hour: 8.5 }, { word: 'Noon', hour: 12 }, { word: 'Afternoon', hour: 15 }, { word: 'Gold', hour: 17.15 }, { word: 'Sunset', hour: 18.3 }, { word: 'Dusk', hour: 19.4 }, { word: 'Night', hour: 22.5 },
];
/** Until when each word holds: beach-and-print.md, rule 6. */
const UNTIL = [7.5, 11, 14, 16.5, 18.2, 19, 20.5];
/** Which stop this hour belongs to. */
export function stopOf(hour: number): number { const h = ((hour % 24) + 24) % 24; if (h < 5) return 7; const i = UNTIL.findIndex((u) => h < u); return i < 0 ? 7 : i; }
/** "From gold into night", or one word when the light stayed. */
export function hoursLine(from: number, to: number): string { const a = HOURS[stopOf(from)]!.word, b = HOURS[stopOf(to)]!.word; return a === b ? a : `From ${a.toLowerCase()} into ${b.toLowerCase()}`; }
/** "30 December 2026" from "2026-12-30". */
export function dateLine(date: string): string { const [y, m, d] = date.split('-').map(Number); if (!y || !m || !d) return date; return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d)); }
/** "Off", "10" to "100". */
export const levelWord = (v: number): string => (v === 0 ? 'Off' : String(v));

export const rideLine = (d: Device): string => (d === 'touch' ? 'Touch to ride' : d === 'pad' ? 'Press any button to ride' : 'Press any key to ride');
export const goOnLine = (d: Device): string => (d === 'touch' ? 'Touch to go on' : d === 'pad' ? 'Any button to go on' : 'Any key to go on');

/** What the small line of the title depends on. */
export interface SmallLine { readonly silent: boolean; readonly device: Device; readonly upright: boolean; /** Visits so far with this one, 1 is the first. */ readonly visit: number }
/** The small line of the title, the first that applies; `acts`: touching it brings the sound back. */
export function smallLine(s: SmallLine): { words: string; acts: boolean } {
  if (s.silent) return s.device === 'touch' ? { words: 'Sound is off. Touch here for sound.', acts: true } : { words: s.device === 'pad' ? 'Sound is off. The menu turns it on.' : 'Sound is off. Press M for sound.', acts: false };
  if (s.upright && s.device === 'touch' && s.visit <= 2) return { words: 'Sideways shows more of the wave.', acts: false };
  return { words: s.visit <= 1 ? 'Best with sound.' : '', acts: false };
}
/** What the shelf says under its prints, or instead of them. */
export function shelfLine(days: number, lasting: boolean): string {
  if (!lasting) return 'This browser does not keep days. Save a print to keep it.';
  return days === 0 ? 'Ride onto the sand and the day will stand here.' : days >= 20 ? 'The shelf holds 24 days. Save a print to keep it for good.' : '';
}
/** When the mark in the corner is seen: on the title, at the start of a ride out, and after three quiet seconds for four. */
export const markSeen = (stage: string, since: number, idle: number): boolean => stage === 'title' || (stage === 'play' && (since < 6 || (idle >= 3 && idle < 7)));
