// The day as one picture. Design: design/gdd/beach-and-print.md, rules 5 to 7.
// The beach records and ends a day; the screens show it and keep it on the shelf.

/** One ride as it was drawn into the day: thinned samples, seven bytes each, base64. */
export interface RideLine { /** Which way it ran: 1 to +x. */ readonly way: number; readonly n: number; readonly data: string }
export interface DayPrint { readonly id: string; /** 2026-12-30 */ readonly date: string; readonly place: string; /** Hours it began and ended, 0..24. */ readonly from: number; readonly to: number; readonly rides: readonly RideLine[] }
/** Size of the picture in its own pixels. */
export const PRINT_W = 1800, PRINT_H = 2400;
// Where the rest is: recorder.ts writes a day down, paint.ts draws it (paint, png, fileName, altText), shelf.ts keeps it (Shelf).
