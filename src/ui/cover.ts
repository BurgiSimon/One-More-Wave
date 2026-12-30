// What stands before the sea or instead of it: the page the game begins with,
// "Take a breath.", and the paper pages for a browser that cannot draw.
// The first page itself is in index.html, so that it is there before any script.

import { button, drawing, make, SWELL } from './kit.ts';
import './words.css';
import './style.css';

const NO_PICTURE = 'This sea needs WebGL 2, and this browser has it switched off. Try another browser, or turn on hardware acceleration.', LOST = 'The picture went away. One moment.';

/** Lets the first page melt into the title: 0.8 s. Nothing happens the second time. */
export function dissolveFirst(): void { const f = document.getElementById('first'); if (!f || 'gone' in f.dataset) return; f.dataset.gone = ''; setTimeout(() => f.remove(), 900); }

/** Keeps the picture that was just drawn and lets it melt into what comes next: 0.8 s. Only in the same breath as the drawing: a moment later the canvas is empty. */
export function dissolve(canvas: HTMLCanvasElement): void {
  const was = document.createElement('canvas'), g = was.getContext('2d'); if (!g || !canvas.width) return; was.width = canvas.width; was.height = canvas.height; g.drawImage(canvas, 0, 0);
  was.className = 'was'; was.setAttribute('aria-hidden', 'true'); canvas.after(was); requestAnimationFrame(() => requestAnimationFrame(() => { was.dataset.gone = ''; })); setTimeout(() => was.remove(), 1000);
}

/** Can this browser draw the sea at all? */
export function canDraw(): boolean { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return g !== null; } catch { return false; } }

function paperPage(words: string): HTMLElement { const b = button('Try again', () => location.reload(), 'filled'); return make('section', 'trouble', make('div', '', drawing('sign', '0 0 50 14', `<path d="${SWELL}"/>`), make('p', '', words), b)); }
/** The styles only reach inside `.ui`: a root outside of it gets one. */
function lay(root: HTMLElement, page: HTMLElement): HTMLElement { page.setAttribute('role', 'alert'); const all = root.closest('.ui') ? page : make('div', 'ui', page); root.append(all); return all; }
/** The page for a browser without WebGL 2, instead of the game. */
export function noPicture(root: HTMLElement): void { document.getElementById('first')?.remove(); lay(root, paperPage(NO_PICTURE)); }
/** Watches the picture: says so when the graphics card lets go of it, and closes when it comes back. `on` hears both. */
export function watchPicture(canvas: HTMLCanvasElement, root: HTMLElement, on: (there: boolean) => void = () => {}): void {
  let page: HTMLElement | null = null; canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (page) return; page = lay(root, paperPage(LOST)); on(false); }); canvas.addEventListener('webglcontextrestored', () => { page?.remove(); page = null; on(true); });
}

/** "Take a breath.": over the last picture after the tab was hidden. Presses go through it to the hands. */
export class Breath {
  readonly el = make('section', 'breath'); private readonly how = make('p', 'how');
  constructor() { this.el.setAttribute('role', 'status'); }
  /** Shows it with the words of the device, or takes it away. */
  show(line: string | null): void { if (line === null) { delete this.el.dataset.open; return; } if (this.how.textContent !== line) this.how.textContent = line; if (!('open' in this.el.dataset)) { this.el.replaceChildren(make('p', 'breathe', 'Take a breath.'), this.how); this.el.dataset.open = ''; } }
}
