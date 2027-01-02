// The words that depend on something: which device, which hour, how loud.
// All sentences come from design/ux/screens-and-words.md. No browser needed.

import type { Device, HandLine, Job } from '../input/input.ts';
import type { BoardName } from '../ride/board.ts';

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
/** The quiet lines under a row of the menu whose words alone would not tell a stranger what they are for. */
export const TELLS = {
  hold: 'The sun stays where it is, however long you ride.', shelf: 'Days that ended on a beach, as prints.',
  board: { egg: 'Round and easy. A bit of everything.', fish: 'Short and quick to turn.', log: 'Long and slow to turn, and she runs on.' } satisfies Record<BoardName, string>,
  lens: { lively: 'It leans and looks around with her.', calm: 'It stays level, and turns slowly.' }, low: { hold: 'Low for as long as you hold.', press: 'One press goes low, the next stands up.' },
} as const;
/** "How to ride": what she does, and which hand does it on this device. A computer has keys, whatever was touched last. `flips`: the keys that flip her. `grab`: the key that has to be held in the air for a grab, empty where she stays low by herself. */
export function handsTable(d: Device, hand: (id: HandLine) => string, keys: (job: Job) => string, flips: string, grab = '', canFill = false): [string, string][] {
  const desk = d === 'keys' || d === 'mouse', all: [string, string][] = desk ? [['Lean left', keys('keyLeft')], ['Lean right', keys('keyRight')], ['Get low', keys('keyLow')], ['Or by mouse', 'Move to lean, hold to get low']] : [['Lean', hand('lean')], ['Get low', hand('tube')]];
  all.push(['Gain speed', 'Get low, stand up, and again'], ['Catch a wave', 'Get low, stand up as it comes'], ['In the air', desk && grab ? `Lean to spin, hold ${grab} or a mouse button to grab` : 'Lean to spin, stay low to grab']); if (desk && flips) all.push(['Flip in the air', flips]); if (d === 'pad') all.push(['Flip in the air', 'Stick up or down']);
  all.push(['End the day', 'Ride onto the sand by a fire'], ['Menu', desk ? 'Escape or P' : d === 'touch' ? 'The mark in the top right corner' : hand('menu')]); if (desk) { all.push(['Sound', 'M']); if (canFill) all.push(['Full screen', 'F']); } return all;
}
/** "Off", "10" to "100". */
export const levelWord = (v: number): string => (v === 0 ? 'Off' : String(v));

export const rideLine = (d: Device): string => (d === 'touch' ? 'Touch to ride' : d === 'pad' ? 'Press any button to ride' : 'Press any key to ride');
export const goOnLine = (d: Device): string => (d === 'touch' ? 'Touch to go on' : d === 'pad' ? 'Any button to go on' : 'Any key to go on');

/** What the small line of the title depends on. */
export interface SmallLine { readonly silent: boolean; readonly device: Device; readonly upright: boolean; /** Visits so far with this one, 1 is the first. */ readonly visit: number }
/** The small line of the title, the first that applies; `acts`: touching it brings the sound back. */
export function smallLine(s: SmallLine): { words: string; acts: boolean } {
  if (s.silent) return s.device === 'touch' ? { words: 'Sound is off. Touch here for sound.', acts: true } : { words: s.device === 'pad' ? 'Sound is off. The menu turns it on.' : 'Sound is off. Press M for sound.', acts: false };
  const phone = s.upright && s.device === 'touch';
  if (s.visit <= 1) return { words: `Some waves bring flickering light. ${phone ? 'Best\u00a0held\u00a0sideways.' : 'Best\u00a0with\u00a0sound.'}`, acts: false }; // decision 97: who must know it does not read the README. It breaks between the sentences
  return { words: phone && s.visit <= 2 ? 'Sideways shows more of the wave.' : '', acts: false };
}
/** What the shelf says under its prints, or instead of them. */
export function shelfLine(days: number, lasting: boolean): string {
  if (!lasting) return 'This browser does not keep days. Save a print to keep it.';
  return days === 0 ? 'Ride onto the sand and the day will stand here.' : days >= 20 ? 'The shelf holds 24 days. Save a print to keep it for good.' : '';
}
/** When the mark in the corner is seen: on the title, at the start of a ride out, after three quiet seconds for four, and as long as a hint speaks of it (`told`). */
export const markSeen = (stage: string, since: number, idle: number, told = false): boolean => told || stage === 'title' || (stage === 'play' && (since < 6 || (idle >= 3 && idle < 7)));
