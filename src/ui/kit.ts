// The few pieces every screen is made of: words, buttons, choice rows, sliders,
// pages. How they look and behave: design/ux/interaction-patterns.md.

/** An element with a class and what is in it. */
export function make<K extends keyof HTMLElementTagNameMap>(tag: K, name = '', ...kids: (Node | string)[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (name) e.className = name; e.append(...kids); return e; }
/** A drawing that only decorates. */
export function drawing(name: string, box: string, inner: string): SVGSVGElement { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', box); s.setAttribute('class', name); s.setAttribute('aria-hidden', 'true'); s.innerHTML = inner; return s; }
/** A swell as a brush draws it: thin, thick, thin. The mark, the lines under words and the shelf are made of it. */
export const SWELL = 'M0 9 C 9 1.5 17 0 25 4.6 S 41 10.5 50 2 C 42 14 33 14.4 24 9 S 9 4.6 0 9 Z';

let count = 0;
/** A name nobody else in the document has. */
export const fresh = (what: string): string => `${what}-${++count}`;

/** What answers a press: a soft tap. Set once by the screens. */
export const answer = { tap: (): void => {} };

/** Words that can be pressed. `filled` is the board: at most one on a screen. */
export function button(words: string, act: (b: HTMLButtonElement) => void, kind: 'filled' | 'quiet' = 'quiet'): HTMLButtonElement {
  const b = make('button', kind, make('span', 'words', words)); b.type = 'button'; b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') === 'true') return; answer.tap(); act(b); }); return b;
}
/** Lets a button answer in its own words: for 3 s, or until the focus leaves it; while it is busy they stay. Whoever listens hears them change. */
export function answers(b: HTMLButtonElement): (words: string, busy?: boolean) => void {
  const usual = b.querySelector('.words')!.textContent ?? ''; let back = 0; const rest = (): void => { clearTimeout(back); say(b, usual); }; b.querySelector('.words')!.setAttribute('aria-live', 'polite');
  b.addEventListener('blur', () => { if (b.getAttribute('aria-disabled') !== 'true') rest(); }); return (words, busy = false) => { clearTimeout(back); say(b, words, busy); if (!busy && words !== usual) back = window.setTimeout(rest, 3000); };
}
/** Changes what a button says; a busy one ignores presses. */
export function say(b: HTMLElement, words: string, busy = false): void { const w = b.querySelector('.words')!; if (w.textContent !== words) w.textContent = words; if (busy) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); }

/** One line of a page. */
export interface Row {
  readonly el: HTMLElement; /** What takes the focus. */ readonly hold: () => HTMLElement;
  /** Left or right was asked for. */ move?(way: -1 | 1): void;
  /** Shows how things stand now. */ sync?(): void;
}
/** The quiet line under a row that says what it is for; the row that `holds` the focus is described by it. */
function about(row: HTMLElement, holds: HTMLElement, words: string): HTMLElement { const e = make('span', 'about', words); e.id = fresh('about'); holds.setAttribute('aria-describedby', e.id); row.append(e); return e; }
/** A row that does something, or leads to a page. `tells` says what for, where the words alone do not. */
export function actionRow(words: string, act: (b: HTMLButtonElement) => void, leads = false, tells = ''): Row & { el: HTMLButtonElement } {
  const el = button(words, act); el.classList.add('row'); if (leads) el.append(drawing('leads', '0 0 10 16', '<path d="M2 1.5 C 4.5 4 6.4 6 8.2 8 C 6.2 10.2 4.4 12.2 2 14.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>')); if (tells) { el.setAttribute('aria-label', words); about(el, el, tells); } return { el, hold: () => el };
}

/** A name and two to four values, all to be seen; the one that holds is underlined. A press beside the values takes the next one. `tells`: a line about the choice, or about the value that holds. */
export function choiceRow<T>(name: string, values: readonly (readonly [T, string])[], get: () => T, set: (v: T) => void, tells?: (v: T) => string): Row {
  const id = fresh('choice'), label = make('span', 'name', name), group = make('div', 'values'), el = make('div', 'row choice', label, group); label.id = id; group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-labelledby', id); const line = tells ? about(el, group, '') : null;
  const marks = values.map(([v, words]) => { const b = make('button', 'value', make('span', 'words', words)); b.type = 'button'; b.setAttribute('role', 'radio'); b.addEventListener('click', (e) => { choose(e.detail === 0 && v === get() ? next(1, true) : v, b); }); group.append(b); return b; });
  const at = (): number => Math.max(0, values.findIndex(([v]) => v === get())), next = (way: number, round = false): T => { const n = values.length, i = at() + way; return values[round ? (i + n) % n : Math.min(n - 1, Math.max(0, i))]![0]; };
  const choose = (v: T, from?: HTMLElement): void => { if (v !== get()) { answer.tap(); set(v); } sync(); if (from || group.contains(document.activeElement)) marks[at()]!.focus(); };
  const sync = (): void => { const i = at(); marks.forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i ? 0 : -1; }); if (line) line.textContent = tells!(values[i]![0]); };
  el.addEventListener('click', (e) => { if (!(e.target as Element).closest('button')) choose(next(1, true)); }); sync(); return { el, hold: () => marks[at()]!, move: (way) => choose(next(way)), sync };
}

/** A name, a line to drag along, and the value in words. Works in whole stops 0..`last`. */
export interface Slide { readonly name: string; readonly last: number; get(): number; set(stop: number): void; words(stop: number): string; /** After each change, at most every 300 ms. */ sample?(): void }
export function sliderRow(o: Slide): Row {
  const id = fresh('slider'), label = make('span', 'name', o.name), thumb = make('div', 'thumb'), track = make('div', 'track', make('div', 'line'), thumb), value = make('span', 'level'), el = make('div', 'row slider', label, track, value); label.id = id;
  thumb.setAttribute('role', 'slider'); thumb.setAttribute('aria-labelledby', id); thumb.tabIndex = 0; thumb.setAttribute('aria-valuemin', '0'); thumb.setAttribute('aria-valuemax', String(o.last)); value.setAttribute('aria-hidden', 'true');
  let sampled = -1e9, later = 0; const sync = (): void => { const v = o.get(), w = o.words(v); el.style.setProperty('--at', String(v / o.last)); value.textContent = w; thumb.setAttribute('aria-valuenow', String(v)); thumb.setAttribute('aria-valuetext', w); };
  const sample = (): void => { if (!o.sample) return; clearTimeout(later); const wait = sampled + 300 - performance.now(); if (wait > 0) { later = window.setTimeout(sample, wait); return; } sampled = performance.now(); o.sample(); };
  const go = (v: number): void => { v = Math.min(o.last, Math.max(0, Math.round(v))); if (v === o.get()) return; o.set(v); sync(); sample(); }, drag = (e: PointerEvent): void => { const r = track.getBoundingClientRect(); go(((e.clientX - r.left) / r.width) * o.last); };
  // a thumb may only want to scroll the page: it counts from its first way sideways, or as it lifts
  el.addEventListener('pointerdown', (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); el.dataset.drag = ''; thumb.focus({ preventScroll: true }); if (e.pointerType === 'mouse' && e.target !== label) drag(e); e.preventDefault(); });
  el.addEventListener('pointermove', (e) => { if ('drag' in el.dataset) drag(e); }); el.addEventListener('pointerup', (e) => { if ('drag' in el.dataset && track.contains(document.elementFromPoint(e.clientX, e.clientY))) drag(e); }); for (const w of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(w, () => { delete el.dataset.drag; });
  thumb.addEventListener('keydown', (e) => { const v = e.code === 'Home' ? 0 : e.code === 'End' ? o.last : e.code === 'PageUp' ? o.get() + 2 : e.code === 'PageDown' ? o.get() - 2 : null; if (v !== null) { e.preventDefault(); go(v); } });
  sync(); return { el, hold: () => thumb, move: (way) => go(o.get() + way), sync };
}

/** One page of the panel: its rows in order. */
export interface Page {
  readonly name: string; readonly el: HTMLElement; /** The row that leads back: the panel keeps it in reach, whatever is scrolled. */ readonly back?: Row; /** What can be reached now, in order. */ rows(): readonly Row[];
  /** Left and right, before a row hears of them; true when the page has used it. */ move?(way: -1 | 1): boolean;
  /** The row that has the focus when the page opens. */ first?(): Row | undefined; enter?(): void; leave?(): void;
}
/** A page of rows, in groups; a page further in has its name on top, and "Back" as its first row. Rows are left out while `without` says so. */
export function rowsPage(name: string, rows: readonly (Row | 'gap')[], without: (r: Row) => boolean = () => false): Page {
  const back = rows[0] !== 'gap' && rows[0]!.el.classList.contains('back') ? rows[0] : undefined, el = make('div', 'page', ...(back ? [make('h2', '', name)] : [])), all = rows.filter((r): r is Row => r !== 'gap'); let near: HTMLElement | null = null; const parts: { el: HTMLElement; rows: Row[] }[] = [];
  for (const r of rows) { if (r === back) continue; if (r === 'gap') { near = null; continue; } if (!near) { near = make('div', 'group'); parts.push({ el: near, rows: [] }); el.append(near); } near.append(r.el); parts.at(-1)!.rows.push(r); }
  const shown = (): Row[] => all.filter((r) => !without(r)); return { name, el, ...(back ? { back } : {}), rows: shown, enter() { const now = shown(); for (const r of all) { r.el.hidden = !now.includes(r); r.sync?.(); } for (const p of parts) p.el.hidden = !p.rows.some((r) => now.includes(r)); } };
}
