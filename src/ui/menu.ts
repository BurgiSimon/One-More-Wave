// The menu and its pages. Rows and words: design/ux/screens-and-words.md,
// "Menu words"; the "Light" row: clock-and-light.md, rule 8.

import type { Choices, Settings } from '../game/settings.ts';
import type { Input, Job } from '../input/input.ts';
import type { BoardName } from '../ride/board.ts';
import { Light } from '../light/light.ts';
import { actionRow, answer, choiceRow, make, rowsPage, sliderRow, type Page, type Row } from './kit.ts';
import { backRow, type Panel } from './panel.ts';
import { HOURS, levelWord, stopOf } from './phrases.ts';

const NO_YES = [[false, 'Off'], [true, 'On']] as const, YES_NO = [[true, 'On'], [false, 'Off']] as const;
const BOARDS: readonly (readonly [BoardName, string])[] = [['egg', 'Egg'], ['fish', 'Fish'], ['log', 'Log']];

export interface MenuNeeds {
  readonly settings: Settings; readonly input: Input; readonly panel: Panel; readonly shelf: Page;
  /** The hour it is now. */ hour(): number; pickHour(h: number): void;
  /** Can the ghost take over from here? */ canWatch(): boolean; watch(): void;
  sample(w: 'surf' | 'music'): void; hearHintsAgain(): void;
  /** Can this browser fill the screen? */ readonly canFill: boolean; fill(): void;
}
/** What the "All" slider shows: nothing while the sound is off. */
export const silent = (c: Choices): boolean => c.muted || c.all === 0;
/** M, and touching the small line of the title. */
export function switchSound(s: Settings): void { if (!silent(s.now)) { s.set('muted', true); return; } s.set('muted', false); if (s.now.all === 0) s.set('all', 80); }

/** Builds the first page; the others hang on it. */
export function menuPage(o: MenuNeeds): Page {
  const { settings: s, panel } = o, choose = <K extends keyof Choices>(name: string, k: K, values: readonly (readonly [Choices[K], string])[]): Row => choiceRow(name, values, () => s.now[k], (v) => s.set(k, v));
  const level = (name: string, k: 'all' | 'surf' | 'music'): Row => sliderRow({ name, last: 10, words: (n) => levelWord(n * 10), sample: () => o.sample(k === 'music' ? 'music' : 'surf'), get: () => (k === 'all' && s.now.muted ? 0 : s.now[k] / 10), set: (n) => { if (k === 'all' && s.now.muted) { s.set('muted', false); if (n === 1 && s.now.all > 0) return; } s.set(k, n * 10); } });
  const back = actionRow('Back to the sea', () => panel.close()); back.el.classList.replace('quiet', 'filled'); back.el.classList.remove('row');
  let picked = -1; const light = sliderRow({ name: 'Light', last: HOURS.length - 1, words: (n) => HOURS[n]!.word, get: () => (picked < 0 ? stopOf(o.hour()) : picked), set: (n) => { picked = n; o.pickHour(HOURS[n]!.hour); } }); light.el.classList.add('light'); light.el.style.setProperty('--sky', sky());
  const lightRow: Row = { ...light, sync() { picked = -1; light.sync!(); } }, watch = actionRow('Just watch', () => o.watch()), fill = actionRow('Full screen', () => o.fill());
  const sound = rowsPage('Sound', [backRow(panel), level('All', 'all'), level('Surf', 'surf'), level('Music', 'music'), 'gap', choose('Captions', 'captions', NO_YES)]);
  const keys = keysPage(o), changes = actionRow('Change keys', () => panel.push(keys), true), again = actionRow('Hear the hints again', () => { s.set('hints', true); o.hearHintsAgain(); hints.sync!(); }), hints = choose('Hints', 'hints', YES_NO);
  const comfort = rowsPage('Comfort', [backRow(panel), choose('Lens', 'lens', [['lively', 'Lively'], ['calm', 'Calm']]), choose('Low', 'low', [['hold', 'Hold'], ['press', 'Press']]), choose('Lean', 'lean', [['soft', 'Soft'], ['even', 'Even'], ['quick', 'Quick']]), choose('Words', 'words', [['normal', 'Normal'], ['large', 'Large']]), 'gap', hints, again, changes], (r) => r === changes && !hasKeys(o.input));
  return { ...rowsPage('Menu', [back, watch, 'gap', choose('Hold this light', 'hold', NO_YES), lightRow, choose('Board', 'board', BOARDS), 'gap', actionRow('The shelf', () => panel.push(o.shelf), true), actionRow('Sound', () => panel.push(sound), true), actionRow('Comfort', () => panel.push(comfort), true), fill], (r) => (r === watch && !o.canWatch()) || (r === fill && !o.canFill)), first: () => back };
}
/** A phone has no keys to change; one with a keyboard shows them after its first key. */
const hasKeys = (input: Input): boolean => input.device === 'keys' || matchMedia('(any-pointer: fine)').matches;

/** "Change keys": press a row, then the new key. */
function keysPage(o: MenuNeeds): Page {
  const { input, settings: s } = o; let waiting: { stop(): void } | null = null;
  const row = (name: string, job: Job): Row => {
    const value = make('span', 'key'), r = actionRow(name, () => listen()); r.el.append(value); const show = (words: string, asks = false): void => { value.textContent = words; r.el.toggleAttribute('data-asks', asks); }, sync = (): void => { if (!waiting) show(input.keysFor(job)); };
    const listen = (): void => {
      waiting?.stop(); let back = 0; show('Press a key', true);
      const stop = (): void => { removeEventListener('keydown', heard, true); r.el.removeEventListener('blur', stop); clearTimeout(back); waiting = null; sync(); };
      const heard = (e: KeyboardEvent): void => { e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (e.code === 'Escape') { stop(); return; } if (input.change(job, e.code)) { answer.tap(); stop(); addEventListener('keyup', (u) => u.preventDefault(), { once: true, capture: true }); return; } show('That one is taken.', true); clearTimeout(back); back = window.setTimeout(() => show('Press a key', true), 1600); };
      waiting = { stop }; addEventListener('keydown', heard, true); r.el.addEventListener('blur', stop);
    };
    value.setAttribute('aria-live', 'polite'); return { ...r, sync };
  };
  const rows = [row('Lean left', 'keyLeft'), row('Lean right', 'keyRight'), row('Low', 'keyLow')], reset = actionRow('As they were', () => { for (const k of ['keyLeft', 'keyRight', 'keyLow'] as const) s.set(k, null); for (const r of rows) r.sync!(); });
  return { ...rowsPage('Change keys', [backRow(o.panel), ...rows, 'gap', reset]), leave: () => waiting?.stop() };
}
/** The skies of the eight hours side by side, for the line of the "Light" row. */
function sky(): string {
  const l = new Light(), of = (h: number): string => { l.at(h); const [a, b] = [l.c.mid, l.c.near].map((c) => `#${c.clone().lerp(l.c.near, 0.35).getHexString()}`); return `linear-gradient(${a}, ${b})`; }, n = HOURS.length;
  return HOURS.map(({ hour }, i) => `${of(hour)} ${(i * 100) / (n - 1)}% 0 / ${100 / n + 0.2}% 100% no-repeat`).join(', ');
}
