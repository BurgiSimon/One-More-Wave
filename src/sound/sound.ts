// The sound of the game as one part: it cooks its sounds while the title is up,
// starts inside the first press, and from then on follows the moment.
// Contract: production/epics/sound/story-001; design: design/audio/sound-bible.md.

import data from '../../data/audio.json' with { type: 'json' };
import type { Moment, Part } from '../game/moment.ts';
import type { Over } from '../game/flow.ts';
import type { Settings } from '../game/settings.ts';
import { Band } from './band.ts';
import { Desk } from './desk.ts';
import { db, toDb } from './dsp.ts';
import { BELOW, chord, STEPS } from './harmony.ts';
import { Kitchen } from './kitchen.ts';
import { nearest, Players } from './players.ts';
import type { Sound as Samples } from './recipes.ts';
import { Scene } from './scene.ts';
import { Water } from './water.ts';

const X = data.mix, M = data.music;
export interface SoundOptions { /** Fewer samples and fewer notes at once: phones. */ small?: boolean; seed?: number; /** False: `bake` is called by hand. */ idle?: boolean; /** Sounds that were cooked before. */ cooked?: Map<string, AudioBuffer> }
const phone = (): boolean => { try { return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; } catch { return false; } };

/** What is heard is the slider's value squared: halfway sounds like half. */
const square = (v: number): number => (v / 100) ** 2;

export class Sound implements Part {
  /** Null until the first press. */ desk: Desk | null = null; readonly scene: Scene; band: Band; players: Players | null = null; water: Water | null = null;
  private readonly make: () => BaseAudioContext; private readonly settings: Settings; private readonly small: boolean; private readonly kitchen: Kitchen; private readonly larder: Map<string, AudioBuffer>;
  private wait = 0; private over: Over = 'none'; private listens = false; private asleep = 0; private quiet = false; private lastSample = -9; /** What a slider let be heard last: at 0 it stops too. */ private taste: { of: 'surf' | 'music'; gain: GainNode } | null = null; private taps = 0; /** Until when everything still comes through the filters of the water and the menu. */ private dull = 0; private shut = false; private fresh = true;
  constructor(make: () => BaseAudioContext, settings: Settings, o: SoundOptions = {}) {
    this.make = make; this.settings = settings; this.small = o.small ?? phone(); this.larder = o.cooked ?? new Map(); this.scene = new Scene(o.seed ?? 3); this.kitchen = new Kitchen(this.small, (d, s) => this.shelve(d.name, d.rate, s)); this.band = new Band({ play: (n) => this.players?.play(n), pad: (...a) => this.players?.pad(...a), recall: (...a) => this.players?.recall(...a), hush: (...a) => this.players?.hush(...a), mood: (...a) => this.players?.mood(...a) }, o.seed ?? 5);
    if (o.idle !== false) this.simmer();
  }

  /** Call inside a press: browsers allow sound only then. Calling it again wakes a sound that fell asleep. */
  start(): void {
    if (this.desk) { this.wake(); return; } let ctx: BaseAudioContext; try { ctx = this.make(); } catch { return; } // no sound here: the game goes on
    const which = this.small ? 1 : 0, d = this.desk = new Desk(ctx, [X.nodes[which]!, X.voices[which]!]); this.players = new Players(d, this.larder, this.small); this.water = new Water(d, this.larder); for (const k of ['room', 'cave'] as const) { const b = this.larder.get(k); if (b) d.echoes(k, b); }
    this.settings.on(() => this.levels()); this.wake(); if ('close' in ctx) setInterval(() => this.tick(), M.every);
  }
  update(m: Moment): void {
    if (!this.listens) { this.listens = true; this.over = m.flow.over; m.flow.on((e) => { if (e.e !== 'over') return; this.over = e.to; if (e.to === 'hidden' || e.from === 'hidden') this.hush(e.to === 'hidden'); this.levels(); }); }
    const { scene, desk } = this; scene.notice(m); this.wait -= m.dt; if (this.wait <= 0) { scene.step(1 / data.sea.rate - this.wait, m); this.wait = 1 / data.sea.rate; if (desk && this.running) this.pour(desk); }
    if (desk && this.running) scene.take((s) => (s.kind === 'string' ? this.string(s.gain) : this.water!.strike(s, desk.ctx.currentTime))); else scene.shots.length = 0;
  }
  /** Plans the next notes. The game's own timer calls it, also while time stands still. */
  tick(): void { const { desk, players } = this; if (!desk || !players?.ready || !this.running) return; this.band.tick(desk.ctx.currentTime, this.scene.news); desk.bassDip.to(players.bassUntil > desk.ctx.currentTime ? data.sea.bassDip : 0, desk.ctx.currentTime); }

  /** The tab went out of sight, or came back. */
  hush(on: boolean): void {
    this.quiet = on; const d = this.desk; clearTimeout(this.asleep); if (!d) return; if (!on) { this.wake(); this.levels(); return; }
    d.all.to(0, d.ctx.currentTime, X.hush / 8); const c = d.ctx as AudioContext; if ('suspend' in c && 'close' in c) this.asleep = setTimeout(() => { if (this.quiet) void c.suspend().catch(() => {}); }, X.hush * 1000 + 60) as unknown as number;
  }
  /** The interface was pressed: a soft wooden tap. */
  tap(): void { this.throwIn(`press.${this.taps++ % data.shots.press.many}`, X.press + X.ui, this.desk?.ui); }
  /** A plucked note for ride line `i` of a print, climbing the ladder and coming back. */
  ladder(i: number): void { const n = STEPS.length, k = (i + BELOW) % (2 * n - 2), step = k < n ? k : 2 * n - 2 - k, at = this.desk?.ctx.currentTime ?? 0; this.players?.play({ voice: 'nylon', at, midi: STEPS[step]!, gain: X.ladder, long: 2.2, cents: 0, bright: true, over: '' }); }
  /** What a volume slider is set to: a breath of surf, or one string. Past the menu's filters, so it tells the truth. */
  sample(which: 'surf' | 'music'): void {
    const d = this.desk; if (!d) return; const now = d.ctx.currentTime, loud = square(this.settings.now[which]); if (now - this.lastSample < 0.12 || !loud) return; this.lastSample = now;
    if (which === 'music') { const r = nearest('nylon', 69, this.small); const gain = this.throwIn(`nylon.${r.base}`, M.gains.nylon + X.music + toDb(loud), d.ui, r.rate); this.taste = gain && { of: which, gain }; return; } const b = this.larder.get('roarRoll'); if (!b) return; const g = d.gain(0), long = X.sampleMs / 1000; g.gain.setTargetAtTime(loud * db(X.sample + X.sea), now, 0.02); g.gain.setTargetAtTime(0, now + long * 0.6, 0.04); g.connect(d.ui); this.taste = { of: which, gain: g }; const s = d.play(b, now, 1, [g], () => {}, 2); s.stop(now + long + 0.1);
  }
  /** Cooks for about `ms`; false when everything is done. For tests and tools: `bake(1e9)` cooks it all. */
  bake(ms: number): boolean { return this.kitchen.work(ms); }
  /** Nothing left to cook. */
  get baked(): boolean { return this.kitchen.done; }

  // --- inside ----------------------------------------------------------------------------------------------------------
  private get running(): boolean { const c = this.desk?.ctx; return !!c && !(this.quiet && 'close' in c) && c.state !== 'closed'; }
  private wake(): void { const c = this.desk?.ctx as AudioContext | undefined; if (c && 'close' in c && c.state !== 'running' && !this.quiet) void c.resume().catch(() => {}); }
  /** Cooks in the browser's idle time. A page that is never idle still gives it a bite with every picture, or the band would come too late. */
  private simmer(): void { const [least, most] = X.bite as [number, number], next = (): void => { if (typeof requestIdleCallback === 'function') requestIdleCallback((d) => more(d.timeRemaining()), { timeout: X.biteWait }); else setTimeout(() => more(least), 4); }, more = (left: number): void => { if (this.kitchen.work(Math.max(least, Math.min(most, left - 1)))) next(); }; next(); }
  private shelve(name: string, rate: number, s: Samples): void { const b = new AudioBuffer({ length: s[0]!.length, numberOfChannels: s.length, sampleRate: rate }); s.forEach((d, i) => b.copyToChannel(d as Float32Array<ArrayBuffer>, i)); this.larder.set(name, b); if (name === 'room' || name === 'cave') this.desk?.echoes(name, b); }
  /** Sliders, menu and the hidden tab. */
  private levels(): void {
    const d = this.desk; if (!d) return; const s = this.settings.now, menu = this.over === 'menu'; if (this.taste && s[this.taste.of] === 0) { this.taste.gain.gain.setTargetAtTime(0, d.ctx.currentTime, X.silenceTau); this.taste = null; }
    d.all.to(this.quiet || s.muted ? 0 : square(s.all) * db(X.volume), d.ctx.currentTime, this.quiet ? X.hush / 8 : this.fresh ? X.wake : X.sliderTau); this.fresh = false; this.pour(d, (menu ? X.menu.in : X.menu.out) / 3);
  }
  /** Brings the desk to where the scene, the menu and the sliders want it. */
  private pour(d: Desk, slow = 0): void {
    const now = d.ctx.currentTime, x = this.scene.mix, U = data.sea.under, s = this.settings.now, menu = this.over === 'menu', tau = slow || (x.under ? U.in : U.out) / 3; this.water!.follow(x, now); const shut = menu || x.under; if (shut || this.shut) this.dull = now + 2 * X.menu.out; this.shut = shut;
    d.surf.to(square(s.surf) * db(X.sea + (menu ? X.menu.sea : 0)), now, tau); d.music.to(square(s.music) * db(X.music + (x.under ? U.music : 0) + (menu ? X.menu.music : 0)), now, tau);
    d.seaLane.to(now < this.dull ? 1 : 0, now); d.bandLane.to(now < this.dull && !menu ? 1 : 0, now); for (const q of d.seaLp) q.open(menu ? X.menu.seaLp : x.under ? U.lp[1]! : U.lp[0]!, now, tau); d.bandLp.open(x.under ? U.musicLp : 16000, now, tau);
  }
  /** The string that answers when she stands up: the chord's note nearest to the hum. */
  private string(gain: number): void { const c = this.band.chord, d = this.desk!; if (!this.players!.ready) return; const all = c ? chord(c).notes.slice(1) : STEPS, want = 69 + 12 * Math.log2(this.scene.standF / 440), n = all.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)); this.players!.play({ voice: 'nylon', at: d.ctx.currentTime, midi: n, gain: 20 * Math.log10(gain) - M.gains.nylon, long: 1.6, cents: 0, bright: true, over: c }); }
  private throwIn(name: string, gain: number, to: AudioNode | undefined, rate = 1): GainNode | null { const b = this.larder.get(name), d = this.desk; if (!b || !d || !to) return null; const g = d.gain(db(gain)); g.connect(to); d.play(b, d.ctx.currentTime, rate, [g], () => {}); return g; }
}
