// The shelf: the prints of the last days, kept in the browser. Rule 7 of
// design/gdd/beach-and-print.md.

import data from '../../data/beach.json' with { type: 'json' };
import { lasting, load, save } from '../core/store.ts';
import type { DayPrint, RideLine } from './print.ts';
import { BYTES, LONGEST } from './samples.ts';

const KEY = 'omw.shelf', VERSION = 1, MOST = data.print.daysKept;
const object = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null), text = (v: unknown, most: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= most, hour = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 24;
function ride(v: unknown): RideLine | null { const r = object(v); if (!r || (r.way !== 1 && r.way !== -1) || typeof r.data !== 'string' || r.data.length > LONGEST || !/^[A-Za-z0-9+/]+=*$/.test(r.data)) return null; let n = 0; try { n = Math.floor(atob(r.data).length / BYTES); } catch { return null; } return n > 1 ? { way: r.way, n, data: r.data } : null; }
/** A day as it was stored, or null when it is none. */
export function soundDay(v: unknown): DayPrint | null {
  const d = object(v); if (!d || !text(d.id, 60) || !text(d.date, 10) || !/^\d{4}-\d\d-\d\d$/.test(d.date) || !text(d.place, 60) || !hour(d.from) || !hour(d.to) || !Array.isArray(d.rides)) return null;
  const rides = d.rides.slice(0, data.print.ridesKept).map(ride).filter((r) => r !== null); return rides.length ? { id: d.id, date: d.date, place: d.place, from: d.from, to: d.to, rides } : null;
}

/** Newest first. When the browser is full the oldest day goes; when it keeps nothing, days last until the page closes. */
export class Shelf {
  private list: DayPrint[]; private refused = false;
  constructor() { this.list = this.stored() ?? []; }
  days(): readonly DayPrint[] { this.look(); return this.list; }
  /** Puts a day on the shelf; false when it will not outlast the page. A day that is there already stays once. */
  add(day: DayPrint): boolean { this.look(); this.list = [day, ...this.list.filter((d) => d.id !== day.id)].slice(0, MOST); return this.keep(day.id); }
  remove(id: string): void { this.look(); this.list = this.list.filter((d) => d.id !== id); this.keep(); }
  /** Do days stay after the page closes? */
  get lasting(): boolean { return lasting() && !this.refused; }
  private stored(): DayPrint[] | null { return load(KEY, VERSION, (v) => (Array.isArray(v) ? v.map(soundDay).filter((d) => d !== null).slice(0, MOST) : null)); }
  /** Another tab may have put days here, or let some go. */
  private look(): void { if (!this.refused) this.list = this.stored() ?? this.list; }
  private keep(newest?: string): boolean {
    for (let room = this.list; ; room = room.slice(0, -1)) { // the oldest days make room, three at most
      if (save(KEY, VERSION, room)) { this.refused = false; this.list = room; return lasting(); } if (this.list.length - room.length >= 3 || room.length < 2 || (newest && room[0]?.id !== newest)) { this.refused = true; return false; }
    }
  }
}
