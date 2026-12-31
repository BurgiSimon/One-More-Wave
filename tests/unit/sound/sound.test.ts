// The part itself, as far as it goes without a browser. What needs one is in tools/listen.mjs.
import { describe, expect, test, vi } from 'vitest';
import audio from '../../../data/audio.json' with { type: 'json' };
import { Game } from '../../../src/game/game.ts';
import { Settings } from '../../../src/game/settings.ts';
import { Dial, Plug, type Desk } from '../../../src/sound/desk.ts';
import { nearest } from '../../../src/sound/players.ts';
import { rows } from '../../../src/sound/kitchen.ts';
import { Sound } from '../../../src/sound/sound.ts';
import { FIRST } from '../../../src/world/first.ts';

const make = (): { game: Game; sound: Sound; asked: ReturnType<typeof vi.fn> } => { const game = new Game(FIRST, 7), asked = vi.fn(() => { throw new Error('no sound here'); }), sound = new Sound(asked, new Settings(), { idle: false, small: false }); game.flow.stage = 'play'; game.startOnWave(300, 600, 300); game.parts.push(sound); return { game, sound, asked }; };
/** An AudioParam that writes down where it was sent. */
const param = (): { p: AudioParam; sent: number[] } => { const sent: number[] = []; return { p: { value: 0, setTargetAtTime: (v: number) => sent.push(v) } as unknown as AudioParam, sent }; };

describe('a knob', () => {
  test('leaves out what nobody can hear, but always reaches silence', () => { const { p, sent } = param(), d = new Dial(p, 1); d.to(1.004, 0); expect(sent).toEqual([]); d.to(0.8, 0); d.to(0.0001, 0); d.to(0, 0); d.to(0, 0); expect(sent).toEqual([0.8, 0.0001, 0]); });
  test('opens a filter evenly in pitch, and shuts it in one go even while it opens', () => { const sent: [number, number][] = [], cancel = vi.fn(), d = new Dial({ value: 0, setTargetAtTime: (v: number, at: number) => sent.push([v, at]), cancelScheduledValues: cancel } as unknown as AudioParam, 600); d.open(9600, 2, 0.2); expect(sent.map(([v]) => Math.round(v))).toEqual([1200, 2400, 4800, 9600]); expect(sent[3]![1]).toBeCloseTo(2.45); d.open(9600, 2.1); expect(sent).toHaveLength(4); d.open(600, 2.2); expect(cancel).toHaveBeenLastCalledWith(2.2); expect(sent.at(-1)).toEqual([600, 2.2]); });
  test('never passes on a broken number', () => { const { p, sent } = param(), d = new Dial(p, 1); d.to(NaN, 0); d.to(Infinity, 0); expect(sent).toEqual([]); expect(d.value).toBe(1); });
});
test('a knob that must fall silent at once does so in a tenth of a second, however slowly it is asked, and only then', () => {
  const sent: [number, number][] = [], d = new Dial({ value: 1, setTargetAtTime: (v: number, _at: number, tau: number) => sent.push([v, tau]) } as unknown as AudioParam, 1, 0.02, audio.mix.silenceTau); d.to(0, 0, 0.1); d.to(0.5, 1, 0.1); expect(sent[1]).toEqual([0.5, 0.1]); expect(sent[0]![0]).toBe(0); expect(20 * Math.log10(Math.exp(-0.1 / sent[0]![1]))).toBeLessThan(-60);
});
test('a slider at 0 also stops what it let be heard a moment ago', () => {
  const settings = new Settings(), gone: number[] = [], node = (): object => new Proxy({ gain: { value: 1, setTargetAtTime: (v: number) => gone.push(v) } } as Record<string, unknown>, { get: (o, k) => (k in o ? o[k as string] : typeof k === 'string' ? () => node() : undefined) }), s = new Sound(() => { throw new Error('none'); }, settings, { idle: false, small: false }), desk = { ctx: { currentTime: 1 }, gain: node, play: node, all: { to() {} }, ui: {} };
  const inside = s as unknown as { desk: unknown; larder: Map<string, unknown>; pour(): void; levels(): void }; inside.desk = desk; inside.pour = () => {}; inside.larder.set('roarRoll', {}); s.sample('surf'); gone.length = 0; settings.set('music', 0); inside.levels(); expect(gone).toEqual([]); settings.set('surf', 0); inside.levels(); expect(gone).toEqual([0]);
});
describe('a branch', () => {
  test('is plugged in at once, pulled a while after it was needed last, and counts only while it works', () => {
    const desk = { nodes: 10 } as Desk, a = { connect: vi.fn(), disconnect: vi.fn() }, b = {}, plug = new Plug(desk, [[a, b]] as unknown as [AudioNode, AudioNode][], 4); expect(desk.nodes).toBe(6);
    plug.want(true, 1); plug.want(true, 2); expect(a.connect).toHaveBeenCalledTimes(1); expect(desk.nodes).toBe(10); plug.want(false, 2.5); expect(a.disconnect).not.toHaveBeenCalled(); plug.want(false, 3.1); plug.want(false, 4); expect(a.disconnect).toHaveBeenCalledTimes(1); expect(desk.nodes).toBe(6);
  });
});
describe('the instruments', () => {
  test.each([false, true])('reach every note from a baked one close by (phone: %s)', (small) => { for (const kind of ['nylon', 'keys', 'pad', 'bass'] as const) { const r = rows(kind, small); for (let m = r.from; m <= r.to; m++) { const q = nearest(kind, m, small); expect((q.base - r.from) % r.every, `${kind} ${m}`).toBe(0); expect(q.base).toBeLessThanOrEqual(r.to); expect(Math.abs(q.base - m)).toBeLessThanOrEqual(2); expect(q.base + 12 * Math.log2(q.rate)).toBeCloseTo(m, 9); } } });
});
describe('before the first press, and without any sound', () => {
  test('asks for no sound until it is started', () => { const { game, asked } = make(); for (let i = 0; i < 60; i++) game.step(1 / 60); expect(asked).not.toHaveBeenCalled(); });
  test('forgets the splashes nobody heard', () => { const { game, sound } = make(); for (let i = 0; i < 300; i++) game.step(1 / 30); expect(sound.scene.shots).toHaveLength(0); });
  test('the game goes on where a browser has no sound', () => { const { game, sound, asked } = make(); expect(() => sound.start()).not.toThrow(); expect(asked).toHaveBeenCalledTimes(1); expect(() => { sound.tap(); sound.ladder(3); sound.sample('surf'); sound.sample('music'); sound.hush(true); sound.hush(false); sound.tick(); for (let i = 0; i < 30; i++) game.step(0.1); game.flow.cover('menu'); game.flow.cover('none'); }).not.toThrow(); expect(sound.desk).toBeNull(); });
});
