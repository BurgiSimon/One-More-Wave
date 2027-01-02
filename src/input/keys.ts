// What the keys are called and what they do. No browser needed.

import type { Choices } from '../game/settings.ts';

/** The three things a key can be changed for. */
export type Job = 'keyLeft' | 'keyRight' | 'keyLow';
/** The usual keys, by KeyboardEvent.code. */
export const USUAL: Record<Job, readonly string[]> = { keyLeft: ['ArrowLeft', 'KeyA'], keyRight: ['ArrowRight', 'KeyD'], keyLow: ['Space', 'KeyS', 'ArrowDown'] };
export const MENU_KEYS = ['Escape', 'KeyP'] as const;
/** Up and Down, and their letters: in the air they flip her, 1 backward, -1 forward. */
const FLIPS: Record<string, 1 | -1> = { ArrowUp: 1, KeyW: 1, ArrowDown: -1, KeyS: -1 };
/** Keys with a job of their own, and keys that belong to the browser or the system. */
const OWN = new Set<string>([...MENU_KEYS, 'KeyM', 'KeyF', 'Enter', 'NumpadEnter', 'Tab', 'CapsLock', 'ContextMenu', 'NumLock', 'ScrollLock', 'PrintScreen', 'Pause', 'Fn', 'FnLock', 'Power', 'Sleep', 'WakeUp', '', 'Unidentified']);
const SYSTEM = /^(Control|Alt|Meta|OS|F\d|Audio|Media|Browser|Launch|Lang|Kana)/;

/** The keys that do this job now. */
export const keysOf = (c: Choices, job: Job): readonly string[] => { const own = c[job]; return own === null ? USUAL[job] : [own]; };
/** Which way this key flips her in the air, 0 for none: a key the player chose for lean or low never does. */
export const flipOf = (c: Choices, code: string): 1 | -1 | 0 => (code === c.keyLeft || code === c.keyRight || code === c.keyLow ? 0 : FLIPS[code] ?? 0);
/** True when this key cannot take the job: it already does something else. */
export function taken(code: string, job: Job, c: Choices): boolean {
  return OWN.has(code) || SYSTEM.test(code) || (Object.keys(USUAL) as Job[]).some((other) => other !== job && keysOf(c, other).includes(code));
}
/** "Press any key" means these: not the ones that belong to the browser, to the menu or to the sound. */
export const ordinary = (code: string): boolean => code === 'Enter' || code === 'NumpadEnter' || !(OWN.has(code) || SYSTEM.test(code) || code.startsWith('Shift'));

const NAMES: Record<string, string> = { ArrowLeft: 'left arrow', ArrowRight: 'right arrow', ArrowUp: 'up arrow', ArrowDown: 'down arrow', Space: 'Space', ShiftLeft: 'left Shift', ShiftRight: 'right Shift', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down', Comma: 'comma', Period: 'full stop', Slash: 'slash', Backslash: 'backslash', Semicolon: 'semicolon', Quote: 'quote', BracketLeft: 'left bracket', BracketRight: 'right bracket', Backquote: 'backquote', Minus: 'minus', Equal: 'equals', IntlBackslash: 'backslash' };
const PAD_SIGNS: Record<string, string> = { Add: 'plus', Subtract: 'minus', Multiply: 'times', Divide: 'divide', Decimal: 'point' };
/** What is printed on the key. `layout` is the player's keyboard, where the browser tells: on a French one KeyA is Q. */
export function keyName(code: string, layout?: ReadonlyMap<string, string> | null): string {
  const name = Object.hasOwn(NAMES, code) ? NAMES[code] : undefined; if (name && !/^(Comma|Period|Slash|Backslash|Semicolon|Quote|Bracket|Backquote|Minus|Equal|Intl)/.test(code)) return name;
  const printed = layout?.get(code); if (printed && printed.trim()) return printed.toUpperCase();
  if (/^Key[A-Z]$/.test(code)) return code.slice(3); if (/^Digit\d$/.test(code)) return code.slice(5);
  if (code.startsWith('Numpad')) { const k = code.slice(6); return `number pad ${PAD_SIGNS[k] ?? k}`; }
  return name ?? code;
}
/** The first letter large, as at the start of a sentence. */
export const sentence = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** All keys of a job in words: "Left arrow or A". */
export function keyNames(c: Choices, job: Job, layout?: ReadonlyMap<string, string> | null): string {
  const n = keysOf(c, job).map((k) => keyName(k, layout)); return sentence(n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} or ${n.at(-1)}`);
}
/** All keys that flip her, in words. With "Press" the forward ones first stand her up: standing, they flip. */
export function flipNames(c: Choices, layout?: ReadonlyMap<string, string> | null): string {
  const all = (way: 1 | -1): string => Object.keys(FLIPS).filter((code) => flipOf(c, code) === way).map((k) => keyName(k, layout)).join(' or '), back = all(1), on = all(-1), waits = on && c.low === 'press' && c.keyLow === null; return sentence([back, waits ? `${on} once she stands` : on].filter(Boolean).join(', '));
}
