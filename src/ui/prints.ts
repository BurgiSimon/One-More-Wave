// The day as a picture on screen: as it arrives on the beach, in a row on the
// shelf, and alone. Timing: design/gdd/beach-and-print.md, rules 4, 7 and 8.

import { PRINT_H, PRINT_W, type DayPrint } from '../print/print.ts';
import type { Step } from '../input/input.ts';
import { answer, button, drawing, make, say, SWELL, type Page, type Row } from './kit.ts';
import { backRow, type Panel } from './panel.ts';
import { dateLine, hoursLine, shelfLine } from './phrases.ts';

/** Who can draw a day: src/print, given by the game. */
export interface Press {
  /** Draws the day at the print's own size, `shown` rides of it (a broken number: the last one in part). */ paint(ctx: CanvasRenderingContext2D, day: DayPrint, shown?: number): void;
  png(day: DayPrint): Promise<Blob>; fileName(day: DayPrint): string; altText(day: DayPrint): string;
}
export interface ShelfLike { days(): readonly DayPrint[]; add(day: DayPrint): void; remove(id: string): void; readonly lasting: boolean }

/** The letters of the print, or a second of patience: then the system's serif has to do. */
const letters = (): Promise<unknown> => (ready ??= Promise.race([document.fonts.load('400 100px "Young Serif"', 'One More Wave'), new Promise((r) => setTimeout(r, 1000))]).catch(() => {})); let ready: Promise<unknown> | null = null;
/** Draws a day as wide as `wide` CSS pixels into a canvas. */
function drawn(press: Press, day: DayPrint, canvas: HTMLCanvasElement, wide: number, shown?: number): void {
  const w = Math.min(PRINT_W, Math.round(wide * Math.min(devicePixelRatio, 2))), k = w / PRINT_W, g = canvas.getContext('2d')!; if (canvas.width !== w) { canvas.width = w; canvas.height = Math.round(PRINT_H * k); } g.setTransform(k, 0, 0, k, 0, 0); press.paint(g, day, shown);
}
/** The finished picture, one that can be held and kept. The canvas stands in for it until it is ready. */
async function asPicture(press: Press, day: DayPrint, canvas: HTMLCanvasElement): Promise<Blob | null> {
  try { await letters(); const blob = await press.png(day), img = new Image(PRINT_W, PRINT_H); img.src = URL.createObjectURL(blob); img.alt = press.altText(day); img.className = 'paper'; img.draggable = true; await img.decode(); if (canvas.isConnected) canvas.replaceWith(img); else URL.revokeObjectURL(img.src); return blob; } catch { return null; }
}
/** Lets go of the finished picture in here. */
const forget = (el: HTMLElement): void => { for (const i of el.querySelectorAll('img')) URL.revokeObjectURL(i.src); };
/** "Save this print": answers in its own words. */
function saveButton(press: Press, day: DayPrint, ready: () => Promise<Blob | null>): HTMLButtonElement {
  let back = 0; const rest = (): void => { clearTimeout(back); say(b, 'Save this print'); }, b = button('Save this print', () => { void keep(); });
  const keep = async (): Promise<void> => {
    clearTimeout(back); say(b, 'Saving', true); const blob = (await ready()) ?? (await press.png(day).catch(() => null)), done = (words: string): void => { say(b, words); back = window.setTimeout(rest, 3000); }; if (!blob) { done('Press and hold the print'); return; }
    const name = press.fileName(day), file = new File([blob], name, { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); done('Saved'); } catch (e) { if ((e as Error).name === 'AbortError') rest(); else done('Press and hold the print'); } return; }
    const a = make('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); done('Saved');
  };
  b.addEventListener('blur', () => { if (b.getAttribute('aria-disabled') !== 'true') rest(); }); b.classList.add('save'); return b;
}

/** The print as it comes up over the beach. */
export class PrintView {
  readonly el = make('section', 'print'); private readonly go: HTMLButtonElement; private readonly deeds = make('div', 'deeds'); private save: HTMLButtonElement | null = null; private frame = 0; private finish: (() => void) | null = null;
  /** Presses count: every key was up for half a second since it came. */ private ready = false;
  private readonly press: Press; private readonly note: (i: number) => void;
  /** `note(i)` is played as ride `i` begins to draw itself. */
  constructor(press: Press, onward: () => void, note: (i: number) => void = () => {}) { this.press = press; this.note = note; this.el.setAttribute('aria-label', 'Print of the day'); this.go = button('One more wave', () => { if (this.ready) onward(); }, 'filled'); this.el.inert = true; this.el.addEventListener('pointerdown', () => this.finish?.()); }
  get on(): boolean { return 'open' in this.el.dataset; }
  /** Shows the day; without one only the way on. `calm`: complete at once. */
  show(day: DayPrint | null, calm: boolean): void {
    if (this.on) return; forget(this.el); this.ready = false; this.save = null; this.deeds.replaceChildren(this.go); this.el.replaceChildren(this.deeds); this.el.toggleAttribute('data-empty', !day); if (day) this.lay(day, calm); this.el.inert = false; void this.el.offsetWidth; this.el.dataset.open = ''; this.focus();
  }
  private lay(day: DayPrint, calm: boolean): void {
    const canvas = make('canvas', 'paper'), sheet = make('div', 'sheet', canvas); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', this.press.altText(day)); let made: Promise<Blob | null> | null = null; const picture = (): Promise<Blob | null> => (made ??= asPicture(this.press, day, canvas));
    this.save = saveButton(this.press, day, picture); this.deeds.append(this.save); this.el.prepend(sheet); const wide = sheet.clientWidth, n = day.rides.length, each = Math.min(0.35, 3.5 / Math.max(1, n)), from = performance.now() + 550; let heard = 0;
    const last = (): void => { cancelAnimationFrame(this.frame); this.finish = null; drawn(this.press, day, canvas, wide); void picture(); }; if (calm) { void letters().then(last); return; } drawn(this.press, day, canvas, wide, 0); this.finish = last;
    const step = (): void => { const k = (performance.now() - from) / 1000 / each; if (k >= n) { last(); return; } if (k > 0 && heard <= k) this.note(heard++); if (k > 0) drawn(this.press, day, canvas, wide, k); this.frame = requestAnimationFrame(step); }; this.frame = requestAnimationFrame(step);
  }
  /** `quiet`: seconds since every key is up. */
  update(quiet: number): void { if (this.on && !this.ready && quiet >= 0.5) this.ready = true; }
  hide(): void { if (!this.on) return; cancelAnimationFrame(this.frame); this.finish = null; delete this.el.dataset.open; this.el.inert = true; (document.activeElement as HTMLElement | null)?.blur(); }
  focus(): void { if (this.on) this.go.focus({ preventScroll: true }); }
  step(s: Step): void { const on = document.activeElement; if (s === 'press') { if (on === this.go || on === this.save) (on as HTMLElement).click(); return; } if (s === 'up' || s === 'left') this.go.focus(); else if (s === 'down' || s === 'right') this.save?.focus(); this.finish?.(); }
}

/** The shelf: the days in a row, standing on a swell. */
export function shelfPage(press: Press, shelf: ShelfLike, panel: Panel): Page {
  const row = make('div', 'days'), place = make('p', 'place'), hours = make('p', 'hours'), date = make('p', 'date'), under = make('div', 'under', place, hours, date), note = make('p', 'note'), board = drawing('ledge', '0 0 50 14', `<path d="${SWELL}"/>`), back = backRow(panel); board.setAttribute('preserveAspectRatio', 'none');
  const el = make('div', 'page shelf', make('div', 'group', back.el), make('div', 'stand', row, board), under, note); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'The shelf'); under.setAttribute('aria-hidden', 'true'); let days: readonly DayPrint[] = [], prints: HTMLButtonElement[] = [], at = 0, look: IntersectionObserver | null = null;
  const tell = (i: number): void => { const d = days[i]; if (!d) return; at = i; place.textContent = d.place; hours.textContent = hoursLine(d.from, d.to); date.textContent = dateLine(d.date); prints.forEach((b, k) => { b.tabIndex = k === i ? 0 : -1; b.toggleAttribute('data-near', k === i); }); };
  const to = (i: number, focus = true): void => { i = Math.min(days.length - 1, Math.max(0, i)); const b = prints[i]; if (!b) return; tell(i); if (focus) b.focus({ preventScroll: true }); row.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - row.clientWidth / 2, behavior: focus ? 'smooth' : 'instant' }); };
  // a thumb drags the row: the print nearest to the middle is the one spoken of
  let wait = 0; row.addEventListener('scroll', () => { cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { if (row.contains(document.activeElement) && document.documentElement.dataset.ring !== undefined) return; const mid = row.scrollLeft + row.clientWidth / 2; let best = 0, near = 1e9; prints.forEach((b, i) => { const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid); if (d < near) { near = d; best = i; } }); if (best !== at) tell(best); }); }, { passive: true });
  drag(row);
  const shelfRow: Row = { el: row, hold: () => prints[at] ?? row };
  return {
    name: 'The shelf', el, rows: () => (days.length ? [back, shelfRow] : [back]), first: () => (days.length ? shelfRow : back), move: (way) => { if (!days.length) return false; if (!row.contains(document.activeElement)) return false; to(at + way); return true; },
    enter() {
      days = shelf.days(); look?.disconnect(); look = new IntersectionObserver((seen) => { for (const s of seen) if (s.isIntersecting) { const i = prints.indexOf(s.target as HTMLButtonElement), c = s.target.querySelector('canvas')!; if (i >= 0 && !c.dataset.done) { c.dataset.done = '1'; const d = days[i]!; void letters().then(() => drawn(press, d, c, c.clientWidth || 240)); } look!.unobserve(s.target); } }, { root: row, rootMargin: '0px 200px' });
      prints = days.map((d, i) => { const b = make('button', 'day', make('canvas', 'paper')); b.type = 'button'; b.setAttribute('aria-label', `${press.altText(d)} ${dateLine(d.date)}`); b.style.setProperty('--lean', `${[-0.8, 0.6, -0.3, 0.9][i % 4]}deg`); b.addEventListener('focus', () => { if (at !== i) to(i); }); b.addEventListener('click', () => { if ('dragged' in row.dataset) return; answer.tap(); tell(i); panel.push(alone(press, shelf, panel, d)); }); look!.observe(b); return b; });
      row.replaceChildren(...prints); el.toggleAttribute('data-none', !days.length); note.textContent = shelfLine(days.length, shelf.lasting); note.hidden = !note.textContent; if (days.length) { at = Math.min(at, days.length - 1); to(at, false); }
    },
    leave() { look?.disconnect(); },
  };
}
/** A mouse can drag the row as a thumb does. */
function drag(row: HTMLElement): void {
  let from: { x: number; left: number } | null = null; row.addEventListener('mousedown', (e) => { if (e.button === 0) from = { x: e.clientX, left: row.scrollLeft }; }); addEventListener('mousemove', (e) => { if (!from) return; const d = e.clientX - from.x; if (Math.abs(d) > 5) row.dataset.dragged = ''; if ('dragged' in row.dataset) row.scrollLeft = from.left - d; });
  addEventListener('mouseup', () => { if (!from) return; from = null; setTimeout(() => delete row.dataset.dragged); });
}

/** One day from the shelf, large. */
function alone(press: Press, shelf: ShelfLike, panel: Panel, day: DayPrint): Page {
  const canvas = make('canvas', 'paper'), sheet = make('div', 'sheet', canvas), back = backRow(panel); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', press.altText(day)); let made: Promise<Blob | null> | null = null; const picture = (): Promise<Blob | null> => (made ??= asPicture(press, day, canvas));
  const save = saveButton(press, day, picture); let sure = false; const gone = button('Let it go', (b) => { if (!sure) { sure = true; say(b, 'Let it go for good'); return; } shelf.remove(day.id); panel.back(); }); gone.addEventListener('blur', () => { sure = false; say(gone, 'Let it go'); }); 
  const rows: Row[] = [back, { el: save, hold: () => save }, { el: gone, hold: () => gone }]; return { name: press.altText(day), move: (way) => { const on = document.activeElement; if (on === save && way > 0) gone.focus(); else if (on === gone && way < 0) save.focus(); return true; }, el: make('div', 'page alone', make('div', 'group', back.el), sheet, make('div', 'choices', save, gone)), rows: () => rows, enter() { void letters().then(() => { if (!canvas.isConnected) return; drawn(press, day, canvas, sheet.clientWidth); void picture(); }); }, leave() { forget(sheet); } };
}
