// The panel at the right edge: a stack of pages, with "Back" beside them. Focus stays inside while it is
// open and returns to where it was. Pattern: interaction-patterns.md, "Panel".

import type { Step } from '../input/input.ts';
import { answer, button, drawing, make, type Page, type Row } from './kit.ts';

export class Panel {
  readonly el = make('div', 'panel'); readonly beside = make('div', 'beside'); private readonly bar = make('div', 'bar'); private readonly body = make('div', 'pages');
  private readonly stack: { page: Page; from: HTMLElement | null }[] = []; private before: HTMLElement | null = null; private readonly cross: HTMLElement; private readonly closed: () => void;
  /** `cross` closes the panel and is part of its round; `closed` is told when it goes. */
  constructor(cross: HTMLElement, closed: () => void) {
    this.cross = cross; this.closed = closed; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-modal', 'true'); this.el.append(this.bar, this.body, drawing('more', '0 0 20 12', '<path d="M2 2.5 C 5 5.2 7.4 7.2 10 9.4 C 12.8 7 15.2 5 18 2.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>')); this.el.inert = true;
    this.beside.addEventListener('click', () => { answer.tap(); this.back(); }); this.el.addEventListener('keydown', (e) => this.round(e)); cross.addEventListener('keydown', (e) => { if (this.open) this.round(e); });
    this.body.addEventListener('scroll', () => this.edges(), { passive: true }); new ResizeObserver(() => this.edges()).observe(this.body);
  }
  /** Tells the style sheet where rows wait out of sight: above, and below. */
  private edges(): void { const b = this.body; b.toggleAttribute('data-scrolled', b.scrollTop > 6); this.el.toggleAttribute('data-more', b.scrollHeight - b.scrollTop - b.clientHeight > 8); }
  get open(): boolean { return this.stack.length > 0; }
  get page(): Page | undefined { return this.stack.at(-1)?.page; }
  /** Opens with this page. */
  show(page: Page): void { if (this.open) return; this.before = document.activeElement as HTMLElement | null; this.el.inert = false; this.el.dataset.open = this.beside.dataset.open = ''; this.stack.push({ page, from: null }); this.put(page, 0); }
  /** Goes one page further. */
  push(page: Page): void { this.page?.leave?.(); this.stack.push({ page, from: document.activeElement as HTMLElement | null }); this.put(page, 1); }
  /** One page back; from the first one the panel closes. */
  back(): void { const left = this.stack.at(-1); if (!left) return; if (this.stack.length === 1) { this.close(); return; } left.page.leave?.(); this.stack.pop(); this.put(this.page!, -1, left.from); }
  close(): void {
    if (!this.open) return; this.page!.leave?.(); this.stack.length = 0; delete this.el.dataset.open; delete this.beside.dataset.open; this.el.inert = true; const b = this.before; this.before = null; if (b?.isConnected && b !== document.body) b.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur(); this.closed();
  }
  /** Shows the page again as things stand now. */
  sync(): void { const held = this.el.contains(document.activeElement); this.page?.enter?.(); this.edges(); if (held && !this.el.contains(document.activeElement)) this.focus(this.page?.first?.()); } // a page may build its buttons anew
  /** Arrows and the pad. */
  step(s: Step): void {
    const p = this.page; if (!p) return; if (s === 'back' || s === 'menu') { answer.tap(); this.back(); return; } const rows = p.rows(), i = rows.findIndex((r) => r.el.contains(document.activeElement)), r = rows[i];
    if (s === 'press') { (document.activeElement as HTMLElement | null)?.click(); return; }
    if (s === 'left' || s === 'right') { const way = s === 'left' ? -1 : 1; if (!p.move?.(way)) r?.move?.(way); return; }
    if (i < 0) { this.focus(document.activeElement === this.cross && s === 'down' ? rows[0] : rows.at(s === 'down' ? 0 : -1)); return; } if (i === 0 && s === 'up') { this.cross.focus(); return; } this.focus(rows[Math.min(rows.length - 1, i + (s === 'up' ? -1 : 1))]);
  }
  private focus(r: Row | undefined): void { const h = r?.hold(); if (!h) return; h.focus({ preventScroll: true }); (r!.el.closest('.row') ?? h).scrollIntoView({ block: 'nearest' }); }
  private put(page: Page, way: number, to: HTMLElement | null = null): void {
    this.el.setAttribute('aria-label', page.name); page.el.dataset.way = String(way); this.bar.replaceChildren(...(page.back ? [page.back.el] : [])); this.body.replaceChildren(page.el); this.body.scrollTop = 0; page.enter?.(); if (to?.isConnected && !to.hidden) { to.focus({ preventScroll: true }); to.closest('.row')?.scrollIntoView({ block: 'nearest' }); } else { const rows = page.rows(); this.focus(page.first?.() ?? rows[1] ?? rows[0]); this.body.scrollTop = 0; } this.edges();
  }
  /** Tab goes round inside: the rows, then the cross. */
  private round(e: KeyboardEvent): void {
    if (e.code !== 'Tab') return; const all = [...this.el.querySelectorAll<HTMLElement>('button, [tabindex]')].filter((x) => x.tabIndex >= 0 && x.offsetParent !== null && !x.closest('[hidden]')).concat(this.cross), i = all.indexOf(document.activeElement as HTMLElement);
    e.preventDefault(); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
  }
}
/** The row every page but the first begins with. */
export function backRow(panel: Panel): Row { const el = button('Back', () => panel.back()); el.classList.add('row', 'back'); return { el, hold: () => el }; }
