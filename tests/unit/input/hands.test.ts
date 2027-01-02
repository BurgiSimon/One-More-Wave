import { describe, expect, test } from 'vitest';
import { usual, type Choices } from '../../../src/game/settings.ts';
import { flipNames, keyName, keyNames, ordinary, taken } from '../../../src/input/keys.ts';
import { Again, Reader, type Device, type PadState } from '../../../src/input/reader.ts';

const DT = 1 / 60, WIDTH = 1000;
const reader = (device: Device = 'keys', change: Partial<Choices> = {}): Reader => { const c = { ...usual(), ...change }; return new Reader(device, () => c); };
const see = (r: Reader, air = false, fallen = false): { lean: number; low: boolean } => { r.update(DT, air, fallen); return { lean: r.hands.lean, low: r.hands.low }; };
const pad = (o: { x?: number; y?: number; on?: number[]; trigger?: number } = {}): PadState => { const buttons = Array<number>(17).fill(0); for (const i of o.on ?? []) buttons[i] = 1; if (o.trigger !== undefined) buttons[7] = o.trigger; return { axes: [o.x ?? 0, o.y ?? 0, 0, 0], buttons }; };

describe('keys', () => {
  test('arrows and letters lean fully, both together cancel', () => {
    const r = reader(); r.key('ArrowLeft', true, 1); expect(see(r).lean).toBe(-1); expect(r.hands.follow).toBe(12); r.key('KeyD', true, 1.1); expect(see(r).lean).toBe(0); r.key('ArrowLeft', false, 1.2); expect(see(r).lean).toBe(1); r.key('KeyD', false, 1.3); expect(see(r).lean).toBe(0);
  });
  test('Space, S and Down get her low as long as one is held', () => { for (const k of ['Space', 'KeyS', 'ArrowDown']) { const r = reader(); r.key(k, true, 1); expect(see(r).low).toBe(true); r.key(k, false, 1.5); expect(see(r).low).toBe(false); } });
  test('ten seconds of key repeat at 30 Hz change low once', () => {
    const r = reader(); let changes = 0, was = false; r.key('Space', true, 0); for (let i = 1; i < 300; i++) { r.key('Space', true, i / 30, true); const { low } = see(r); if (low !== was) changes++; was = low; } expect(changes).toBe(1);
  });
  test('low set to press: a press gets low, the next stands up, also in the air; a stutter counts once', () => {
    const r = reader('keys', { low: 'press' }); const tap = (t: number): void => { r.key('Space', true, t); r.key('Space', false, t + 0.05); };
    tap(1); expect(see(r).low).toBe(true); expect(see(r).low).toBe(true); tap(2); expect(see(r, true).low).toBe(false); tap(3); expect(see(r, true).low).toBe(true);
    r.key('Space', true, 4); r.key('Space', false, 4.01); r.key('Space', true, 4.03); r.key('Space', false, 4.2); expect(see(r).low).toBe(false);
  });
  test('low set to press: in the air every low key stands her up, Down and S too; standing, the next press of theirs flips, and Up flips at any time', () => {
    for (const k of ['Space', 'KeyS', 'ArrowDown']) {
      const r = reader('keys', { low: 'press' }), tap = (code: string, t: number): void => { r.key(code, true, t); r.key(code, false, t + 0.05); }; tap(k, 1); expect(see(r).low, k).toBe(true); see(r, true); tap(k, 2); expect(r.hands.flip, k).toBe(0); expect(see(r, true).low, k).toBe(false);
      tap(k, 3); if (k === 'Space') { expect(r.hands.flip).toBe(0); expect(see(r, true).low).toBe(true); } else { expect(r.hands.flip, k).toBe(-1); expect(see(r, true).low, k).toBe(false); expect(see(r).low, k).toBe(false); }
    }
    const r = reader('keys', { low: 'press' }); r.key('KeyS', true, 1); r.key('KeyS', false, 1.1); see(r, true); r.key('KeyW', true, 2); expect(r.hands.flip).toBe(1); expect(see(r, true).low).toBe(true);
  });
  test('low set to press: a fall and a menu stand her up', () => { const r = reader('keys', { low: 'press' }); r.key('Space', true, 1); r.key('Space', false, 1.1); expect(see(r, false, true).low).toBe(false); expect(see(r).low).toBe(false); r.key('Space', true, 2); expect(see(r).low).toBe(true); r.enable(false); r.enable(true); expect(see(r).low).toBe(false); });
  test('a new press of up or down flips in the air and is not low; down counts again on the water', () => {
    const r = reader(); see(r, true); r.key('ArrowUp', true, 1); expect(r.hands.flip).toBe(1); r.hands.flip = 0; r.key('KeyS', true, 1.2); expect(r.hands.flip).toBe(-1); expect(see(r, true).low).toBe(false); expect(see(r).low).toBe(true); r.key('KeyS', false, 2);
    r.hands.flip = 0; see(r); r.key('ArrowUp', true, 3); expect(r.hands.flip).toBe(0); r.key('Space', true, 3.2); expect(see(r, true).low).toBe(true);
  });
  test('changed keys work and the usual ones rest', () => {
    const r = reader('keys', { keyLeft: 'KeyJ', keyRight: 'KeyL', keyLow: 'KeyK' }); r.key('KeyJ', true, 1); expect(see(r).lean).toBe(-1); r.key('KeyJ', false, 1.1); r.key('ArrowLeft', true, 2); expect(see(r).lean).toBe(0); r.key('KeyL', true, 3); r.key('KeyK', true, 3); expect(see(r)).toEqual({ lean: 1, low: true }); r.key('KeyK', false, 3.5); r.key('Space', true, 4); expect(see(r).low).toBe(false);
  });
  test('a key set for leaning never flips', () => { const r = reader('keys', { keyLeft: 'KeyW' }); see(r, true); r.key('KeyW', true, 1); expect(r.hands.flip).toBe(0); });
  test('a key set for low stays low in the air, even Down', () => { const r = reader('keys', { keyLow: 'ArrowDown' }); see(r, true); r.key('ArrowDown', true, 1); expect(r.hands.flip).toBe(0); expect(see(r, true).low).toBe(true); });
  test('menu keys ask for the menu once and are no riding press', () => { const r = reader(); let menu = 0, press = 0; r.onMenu = () => menu++; r.onPress = () => { press++; return false; }; r.key('Escape', true, 1); r.key('Escape', true, 1.3, true); r.key('Escape', false, 2); r.key('KeyP', true, 3); expect([menu, press]).toEqual([2, 0]); });
  test('any ordinary key is a press, keys of the browser are not', () => { const r = reader(); let press = 0; r.onPress = () => { press++; return false; }; for (const k of ['KeyQ', 'Enter', 'ArrowLeft']) r.key(k, true, 1); expect(press).toBe(3); for (const k of ['Tab', 'ShiftLeft', 'MetaLeft', 'F5', 'KeyM', 'KeyF', 'AudioVolumeUp']) r.key(k, true, 2); expect(press).toBe(3); });
  test('a press that closed a screen steers; its low waits for the next press', () => {
    for (const low of ['hold', 'press'] as const) { const r = reader('keys', { low }); r.onPress = () => true; r.key('Space', true, 1); expect(see(r).low).toBe(false); r.key('ArrowRight', true, 1.1); expect(see(r).lean).toBe(1); r.onPress = () => false; r.key('Space', false, 2); r.key('Space', true, 3); expect(see(r).low).toBe(true); }
  });
  test('let go: nothing is held until its next press', () => { const r = reader(); r.key('ArrowLeft', true, 1); r.key('Space', true, 1); r.release(); expect(see(r)).toEqual({ lean: 0, low: false }); r.key('ArrowLeft', true, 1.5, true); expect(see(r).lean).toBe(0); r.key('ArrowLeft', true, 2); expect(see(r).lean).toBe(-1); });
  test('while a screen has the keys the hands rest', () => { const r = reader(); let press = 0; r.onPress = () => { press++; return false; }; r.enable(false); r.key('ArrowLeft', true, 1); r.click(0, true, 5, WIDTH); r.touch(1, 'down', 5, 5); expect(see(r)).toEqual({ lean: 0, low: false }); expect(press).toBe(0); });
  test('left hand alone and right hand alone do everything', () => { for (const [l, d, low] of [['KeyA', 'KeyD', 'KeyS'], ['ArrowLeft', 'ArrowRight', 'ArrowDown']] as const) { const r = reader(); r.key(l, true, 1); r.key(low, true, 1.1); expect(see(r)).toEqual({ lean: -1, low: true }); r.key(l, false, 2); r.key(d, true, 2.1); expect(see(r).lean).toBe(1); } });
});

describe('mouse', () => {
  test('counts after a click, or 40 px in half a second', () => {
    const r = reader(); let t = 1; for (let i = 0; i < 40; i++) { t += 0.1; r.move(300 + i * 5, 100, WIDTH, t); } expect(r.device).toBe('keys'); for (let i = 0; i < 6; i++) { t += 0.02; r.move(600 + i * 9, 100, WIDTH, t); } expect(r.device).toBe('mouse'); const q = reader(); q.click(0, true, 500, WIDTH); expect(q.device).toBe('mouse'); expect(see(q)).toEqual({ lean: 0, low: true }); expect(q.hands.follow).toBe(18);
  });
  test('leans by the way from where the hand rested, fully at 16% of the picture', () => { const r = reader(); r.click(0, true, 500, WIDTH); r.click(0, false, 500, WIDTH); r.move(580, 0, WIDTH, 1); expect(see(r).lean).toBeCloseTo(0.5, 2); r.move(660, 0, WIDTH, 1.1); expect(see(r).lean).toBeCloseTo(1, 2); r.move(900, 0, WIDTH, 1.2); expect(see(r).lean).toBe(1); r.move(340, 0, WIDTH, 1.3); expect(see(r).lean).toBeCloseTo(-1, 1); });
  test('the resting point creeps to the hand while it leans little, and stays while it leans much', () => { const r = reader(); r.click(0, true, 500, WIDTH); r.move(530, 0, WIDTH, 1); for (let i = 0; i < 300; i++) see(r); expect(r.hands.lean).toBeLessThan(0.02); r.move(630, 0, WIDTH, 2); see(r); const lean = r.hands.lean; for (let i = 0; i < 300; i++) see(r); expect(r.hands.lean).toBe(lean); });
  test('a mouse nobody touches any more means nothing after a while, so she can come to rest', () => { const r = reader(); r.click(0, true, 500, WIDTH); r.click(0, false, 500, WIDTH); r.move(620, 0, WIDTH, 1); expect(see(r).lean).toBeCloseTo(0.75, 2); for (let i = 0; i < 7 * 60; i++) see(r); expect(r.hands.lean).toBeCloseTo(0.75, 2); for (let i = 0; i < 6 * 60; i++) see(r); expect(Math.abs(r.hands.lean)).toBeLessThan(0.08); });
  test('a hand resting near the edge still reaches most of a full lean', () => { const r = reader(); r.click(0, true, 960, WIDTH); r.move(1000, 0, WIDTH, 1); expect(see(r).lean).toBe(1); });
  test('either button is low; keys held keep the lean', () => { const r = reader(); r.click(2, true, 500, WIDTH); expect(see(r).low).toBe(true); r.click(2, false, 500, WIDTH); expect(see(r).low).toBe(false); r.key('ArrowLeft', true, 1); r.click(0, true, 100, WIDTH); expect(see(r)).toEqual({ lean: -1, low: true }); });
  test('where the hand lies when she begins is the middle, whatever it did on the title', () => {
    for (const start of ['click', 'Space'] as const) { const r = reader(); r.onPress = () => true; for (let i = 0; i <= 30; i++) { r.move(100 + i * 18, 300, WIDTH, i / 60); see(r); } for (let i = 0; i < 120; i++) see(r); if (start === 'click') r.click(0, true, 640, WIDTH); else r.key('Space', true, 5); for (let i = 0; i < 300; i++) expect(Math.abs(see(r).lean)).toBeLessThan(0.01); }
  });
  test('back from the menu, a print or another window she goes straight until the hand rests, then from there', () => {
    for (const away of [(r: Reader) => { r.enable(false); r.enable(true); }, (r: Reader) => r.gone(), (r: Reader) => r.release()]) {
      const r = reader(); r.click(0, true, 500, WIDTH); r.click(0, false, 500, WIDTH); r.move(980, 0, WIDTH, 1); see(r); away(r); for (let i = 0; i < 60; i++) see(r);
      for (let i = 0; i <= 30; i++) { r.move(980 - 16 * i, 0, WIDTH, 3 + i / 60); expect(see(r).lean).toBeCloseTo(0, 5); } for (let i = 0; i < 20; i++) see(r); r.move(660, 0, WIDTH, 5); expect(see(r).lean).toBeCloseTo(1, 1);
    }
  });
  test('leaving the picture lets go of the lean', () => { const r = reader(); r.click(0, true, 500, WIDTH); r.move(700, 0, WIDTH, 1); expect(see(r).lean).toBe(1); r.gone(); expect(see(r).lean).toBe(0); });
});

describe('thumbs', () => {
  test('a drag leans, 6 px dead and 64 px to full; past full the origin follows', () => { const r = reader('touch'); r.touch(1, 'down', 200, 300); expect(see(r).lean).toBe(0); r.touch(1, 'move', 206, 300); expect(see(r).lean).toBe(0); r.touch(1, 'move', 238, 300); expect(see(r).lean).toBeCloseTo(0.5, 5); r.touch(1, 'move', 400, 300); expect(see(r).lean).toBe(1); r.touch(1, 'move', 330, 300); expect(see(r).lean).toBe(0); r.touch(1, 'move', 260, 300); expect(see(r).lean).toBe(-1); r.touch(1, 'up', 260, 300); expect(see(r).lean).toBe(0); });
  test('a second thumb is low', () => { const r = reader('touch'); r.touch(1, 'down', 200, 300); r.touch(2, 'down', 700, 300); expect(see(r).low).toBe(true); r.touch(2, 'up', 700, 300); expect(see(r).low).toBe(false); });
  test('one thumb: 36 px down is low, back above 24 px lets go, also after a long pull', () => { const r = reader('touch'); r.touch(1, 'down', 200, 300); r.touch(1, 'move', 200, 335); expect(see(r).low).toBe(false); r.touch(1, 'move', 200, 336); expect(see(r).low).toBe(true); r.touch(1, 'move', 200, 325); expect(see(r).low).toBe(true); r.touch(1, 'move', 200, 323); expect(see(r).low).toBe(false); r.touch(1, 'move', 200, 480); expect(see(r).low).toBe(true); r.touch(1, 'move', 200, 455); expect(see(r).low).toBe(false); });
  test('low set to press: the second thumb taps', () => { const r = reader('touch', { low: 'press' }); r.touch(1, 'down', 200, 300); r.touch(2, 'down', 700, 300); r.touch(2, 'up', 700, 300); expect(see(r).low).toBe(true); r.touch(3, 'down', 700, 300); expect(see(r).low).toBe(false); });
  test('a thumb that stays down while the phone is turned steers on from where it lies then, and never by itself', () => {
    const r = reader('touch'); r.touch(1, 'down', 100, 700); r.touch(1, 'move', 170, 700); expect(see(r).lean).toBe(1); r.turned(); expect(see(r).lean).toBe(0); for (let i = 0; i < 10; i++) { r.touch(1, 'move', 700 - i, 290 + i); expect(see(r).lean).toBe(0); } for (let i = 0; i < 30; i++) see(r); r.touch(1, 'move', 721, 299); expect(see(r).lean).toBeCloseTo(24 / 64, 2); r.touch(1, 'move', 691 + 70, 299); expect(see(r).lean).toBe(1);
    const still = reader('touch'); still.touch(1, 'down', 100, 700); still.touch(2, 'down', 300, 700); still.turned(); for (let i = 0; i < 60; i++) see(still); expect(see(still).low).toBe(true); still.touch(1, 'move', 640, 300); expect(see(still).lean).toBe(0); still.touch(1, 'move', 640 - 70, 300); expect(see(still).lean).toBe(-1); still.touch(2, 'up', 0, 0); expect(see(still).low).toBe(false);
  });
  test('the first thumb that touches the title already steers', () => { const r = reader('touch'); r.onPress = () => true; r.touch(1, 'down', 200, 300); r.touch(1, 'move', 270, 300); expect(see(r).lean).toBe(1); });
});

describe('pad', () => {
  test('either stick or the cross leans, with a dead middle and a soft start', () => { const r = reader('pad'); r.padNow(pad({ x: 0.1 }), DT); expect(see(r).lean).toBe(0); r.padNow(pad({ x: 0.56 }), DT); expect(see(r).lean).toBeCloseTo(0.5 ** 1.5, 5); expect(r.hands.follow).toBe(20); r.padNow({ axes: [0, 0, -1, 0], buttons: [] }, DT); expect(see(r).lean).toBe(-1); r.padNow(pad({ on: [15] }), DT); expect(see(r).lean).toBe(1); });
  test('every button and trigger is low; a trigger gets low at .3 and lets go at .2', () => { for (let i = 0; i < 8; i++) { const r = reader('pad'); r.padNow(pad({ on: [i] }), DT); expect(see(r).low).toBe(true); r.padNow(pad(), DT); expect(see(r).low).toBe(false); } const r = reader('pad'); r.padNow(pad({ trigger: 0.28 }), DT); expect(see(r).low).toBe(false); r.padNow(pad({ trigger: 0.35 }), DT); expect(see(r).low).toBe(true); r.padNow(pad({ trigger: 0.22 }), DT); expect(see(r).low).toBe(true); r.padNow(pad({ trigger: 0.15 }), DT); expect(see(r).low).toBe(false); });
  test('stick up or down flips once in the air', () => { const r = reader('pad'); see(r, true); r.padNow(pad({ y: -0.7 }), DT); expect(r.hands.flip).toBe(1); r.hands.flip = 0; r.padNow(pad({ y: -0.9 }), DT); expect(r.hands.flip).toBe(0); r.padNow(pad(), DT); r.padNow(pad({ y: 0.7 }), DT); expect(r.hands.flip).toBe(-1); });
  test('in a menu it steps, repeats while held, presses and goes back; the A that closed it is not low', () => {
    const r = reader('pad'), said: string[] = []; r.onStep = (s) => said.push(s); r.enable(false); for (let i = 0; i < 60; i++) r.padNow(pad({ y: 1 }), DT); expect(said.filter((s) => s === 'down').length).toBe(6); said.length = 0; r.padNow(pad(), DT); r.padNow(pad({ on: [0] }), DT); r.padNow(pad(), DT); r.padNow(pad({ on: [1] }), DT); r.padNow(pad(), DT); r.padNow(pad({ on: [9] }), DT); expect(said).toEqual(['press', 'back', 'menu']);
    r.padNow(pad(), DT); r.padNow(pad({ on: [0] }), DT); r.enable(true); r.padNow(pad({ on: [0] }), DT); expect(see(r).low).toBe(false); r.padNow(pad(), DT); r.padNow(pad({ on: [0] }), DT); expect(see(r).low).toBe(true);
  });
  test('a pad that goes away in the middle of a ride lets go of everything, and the words speak of the keys again', () => {
    for (const low of ['hold', 'press'] as const) for (const first of ['keys', 'touch'] as const) { const r = reader(first, { low }); r.padNow(pad({ x: 1, on: [0] }), DT); expect(see(r)).toEqual({ lean: 1, low: true }); expect(r.device).toBe('pad'); r.padNow(null, DT); expect(see(r)).toEqual({ lean: 0, low: false }); expect(r.device).toBe(first); for (let i = 0; i < 60; i++) { r.padNow(null, DT); see(r); } expect(r.quiet).toBeGreaterThan(0.9); r.padNow(pad({ on: [0] }), DT); expect(see(r).low).toBe(true); expect(r.device).toBe('pad'); }
    const r = reader('keys'); r.padNow(pad({ on: [5] }), DT); r.key('ArrowLeft', true, 1); r.padNow(null, DT); expect(see(r)).toEqual({ lean: -1, low: false }); expect(r.device).toBe('keys');
  });
  test('any button at all is a press, also the sticks pushed in and the cross up and down; they are not low', () => { for (const i of [0, 3, 7, 10, 11, 12, 13, 14]) { const r = reader('pad'); let n = 0; r.onPress = () => { n++; return false; }; r.padNow(pad({ on: [i] }), DT); r.padNow(pad({ on: [i] }), DT); expect(n, `${i}`).toBe(1); expect(see(r).low, `${i}`).toBe(i < 8); } });
  test('either half of the pad moves, presses and goes back in a menu', () => { for (const [ax, go, back] of [[1, [4, 6], 8], [3, [0, 5, 7], 1]] as const) for (const b of go) { const r = reader('pad'), said: string[] = []; r.onStep = (s) => said.push(s); r.enable(false); const axes = [0, 0, 0, 0]; axes[ax] = 1; r.padNow({ axes, buttons: [] }, DT); r.padNow(pad(), DT); r.padNow(pad({ on: [b] }), DT); r.padNow(pad(), DT); r.padNow(pad({ on: [back] }), DT); expect(said).toEqual(['down', 'press', back === 8 ? 'menu' : 'back']); } });
  test('Start and Select ask for the menu', () => { const r = reader('pad'); let menu = 0; r.onMenu = () => menu++; r.padNow(pad({ on: [9] }), DT); r.padNow(pad(), DT); r.padNow(pad({ on: [8] }), DT); expect(menu).toBe(2); });
});

test('arrows step through a menu while held, Escape and P go back, other keys are left alone', () => { const r = reader(), said: string[] = []; r.onStep = (s) => said.push(s); r.enable(false); expect(r.key('ArrowDown', true, 1)).toBe(true); expect(r.key('ArrowDown', true, 1.4, true)).toBe(true); for (let i = 0; i < 60; i++) see(r); expect(said.length).toBe(6); r.key('ArrowDown', false, 2); for (let i = 0; i < 60; i++) see(r); expect(said.length).toBe(6); said.length = 0; r.key('Escape', true, 3); r.key('KeyP', true, 4); expect(r.key('KeyQ', true, 5)).toBe(false); expect(said).toEqual(['menu', 'menu']); });
test('in a menu W A S D do what the arrows do, held too; keys the player chose do their own job there, and low presses once', () => {
  const ask = (change: Partial<Choices>, codes: string[]): string[] => { const r = reader('keys', change), said: string[] = []; r.onStep = (s) => said.push(s); r.enable(false); codes.forEach((k, i) => { r.key(k, true, i); r.key(k, false, i + 0.5); }); return said; };
  expect(ask({}, ['KeyW', 'KeyA', 'KeyS', 'KeyD'])).toEqual(['up', 'left', 'down', 'right']); expect(ask({ keyLeft: 'KeyJ', keyRight: 'KeyL', keyLow: 'KeyK' }, ['KeyJ', 'KeyK', 'KeyL', 'KeyA', 'ArrowRight'])).toEqual(['left', 'press', 'right', 'left', 'right']); expect(ask({ keyLow: 'KeyK', keyLeft: 'KeyS', keyRight: 'ShiftLeft' }, ['KeyS', 'ArrowDown', 'ShiftLeft'])).toEqual(['left', 'down']);
  const r = reader('keys', { keyLow: 'KeyK' }), said: string[] = []; r.onStep = (s) => said.push(s); r.enable(false); r.key('KeyD', true, 1); for (let i = 0; i < 60; i++) see(r); expect(said.length).toBe(6); r.key('KeyD', false, 2); said.length = 0; r.key('KeyK', true, 3); for (let i = 0; i < 60; i++) { r.key('KeyK', true, 3 + i / 30, true); see(r); } expect(said).toEqual(['press']);
});
test('a held direction waits 400 ms, then steps 8 times a second', () => { let n = 0; const a = new Again<string>(() => n++); a.hold('right'); expect(n).toBe(1); for (let i = 0; i < 23; i++) a.step(DT); expect(n).toBe(1); for (let i = 23; i < 90; i++) a.step(DT); expect(n).toBe(1 + 9); });
test('Caps Lock, which a Mac never lets go of, does not count as held', () => { const r = reader(); r.key('CapsLock', true, 1); for (let i = 0; i < 60; i++) see(r); expect(r.quiet).toBeGreaterThan(0.9); });
test('idle and quiet tell how long nothing was touched', () => { const r = reader(); r.key('ArrowLeft', true, 1); for (let i = 0; i < 60; i++) see(r); expect(r.idle).toBeCloseTo(1, 5); expect(r.quiet).toBe(0); r.key('ArrowLeft', false, 2); for (let i = 0; i < 30; i++) see(r); expect(r.quiet).toBeCloseTo(0.5, 5); });

describe('names of keys', () => {
  test('letters follow the keyboard of the player where it is known', () => { expect(keyName('KeyA')).toBe('A'); expect(keyName('KeyA', new Map([['KeyA', 'q']]))).toBe('Q'); expect(keyName('Semicolon')).toBe('semicolon'); expect(keyName('Semicolon', new Map([['Semicolon', 'ö']]))).toBe('Ö'); expect(keyName('ArrowLeft')).toBe('left arrow'); expect(keyName('Numpad4')).toBe('number pad 4'); });
  test('a name that no key has stays a name, also one that every object knows', () => { expect(keyName('constructor')).toBe(keyName('NoSuchKey').replace('NoSuchKey', 'constructor')); });
  test('a job is named with all its keys', () => { expect(keyNames(usual(), 'keyLeft')).toBe('Left arrow or A'); expect(keyNames(usual(), 'keyLow')).toBe('Space, S or down arrow'); expect(keyNames({ ...usual(), keyLow: 'KeyK' }, 'keyLow')).toBe('K'); });
  test('the keys that flip are named, without those that have another job', () => { expect(flipNames(usual())).toBe('Up arrow or W, down arrow or S'); expect(flipNames({ ...usual(), low: 'press' })).toBe('Up arrow or W, down arrow or S once she stands'); expect(flipNames({ ...usual(), low: 'press', keyLow: 'KeyK' })).toBe('Up arrow or W, down arrow or S'); expect(flipNames({ ...usual(), keyLeft: 'ArrowUp', keyRight: 'KeyW' })).toBe('Down arrow or S'); expect(flipNames({ ...usual(), keyLeft: 'KeyW' })).toBe('Up arrow, down arrow or S'); });
  test('a key with another job is refused, its own and free ones are not', () => { const c = usual(); for (const k of ['Escape', 'KeyP', 'KeyM', 'KeyF', 'Tab', 'ControlLeft', 'F5', 'KeyD', 'Space', 'Enter']) expect(taken(k, 'keyLeft', c)).toBe(true); for (const k of ['KeyA', 'ArrowLeft', 'KeyJ', 'ShiftLeft', 'KeyW', 'Comma']) expect(taken(k, 'keyLeft', c)).toBe(false); expect(taken('KeyD', 'keyLeft', { ...c, keyRight: 'KeyL' })).toBe(false); expect(ordinary('KeyQ')).toBe(true); });
});
test('a picture that took no time at all, or a long one, leaves the hands whole', () => { for (const device of ['keys', 'mouse', 'touch', 'pad'] as Device[]) { const r = reader(device); r.key('ArrowLeft', true, 0); for (const dt of [0, 0, 0.1, 0]) { r.update(dt, false); expect([r.hands.lean, r.hands.follow].every(Number.isFinite), `${device} ${dt}`).toBe(true); } } });

test('any press stands her up once, also a key that asks for nothing else', () => { const r = reader(); r.key('KeyQ', true, 1); expect(r.hands.press).toBe(true); r.hands.press = false; r.key('KeyQ', false, 1.1); expect(r.hands.press).toBe(false); r.key('KeyQ', true, 2); r.release(); expect(r.hands.press).toBe(false); });
