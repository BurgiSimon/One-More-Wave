// Who plays what, and when. The band drifts while she drifts, comes in bar by
// bar while a wave carries her, leaves an open question when the wave lets go,
// and finds its home chord only on the sand. It knows beats and notes, not the
// browser: `Stand` is whoever makes the notes sound. Sound bible, section 5.

import data from '../../data/audio.json' with { type: 'json' };
import { clamp } from '../core/math.ts';
import { makeRng, type Rng } from '../core/rng.ts';
import { gauss } from './dsp.ts';
import { BELOW, fits, HOME, HOMEWARD, partAt, PIVOT, RUNGS, sing, voice, type Chord, type Part } from './harmony.ts';

const M = data.music, H = M.human;
/** Seconds between two beats: one line of swell is sixteen. */
export const BEAT = 104 / 7 / M.beats;

export type Voice = 'nylon' | 'keys' | 'bass' | 'lead' | 'kick' | 'tap' | 'swirl';
/** One note to play: when (seconds on the sound's own clock), which, how loud against the voice's own level (dB), how long. */
export interface Note { voice: Voice; at: number; midi: number; gain: number; long: number; cents: number; bright: boolean; /** The chord it belongs to. */ over: string }
/** The players. */
export interface Stand {
  play(n: Note): void;
  /** The pad moves to these notes (none: it fades away) from `at` on, within `fade` seconds. */ pad(notes: readonly number[], at: number, fade: number, over: string): void;
  /** Takes back notes that would begin at `from` or later, and pad changes that begin at `pads` or later. */ recall(from: number, pads: number): void;
  /** Lets these voices die within `fade` seconds. */ hush(voices: readonly Voice[], at: number, fade: number): void;
  /** Loudness (dB) and brightness (Hz) of the pad. */ mood(gain: number, lp: number, at: number): void;
}
/** What the band wants to know about her. */
export interface News { /** A wave carries her. */ riding: boolean; tube: boolean; under: boolean; /** On the sand. */ home: boolean; hour: number; /** Seconds until the next crest passes under her, while she lies still; else null. */ crest: number | null }
type Mode = 'drift' | 'lift' | 'ride' | 'ring' | 'pause' | 'home' | 'away';
interface Pos { mode: Mode; beat: number; /** Bars since the mode began. */ bar: number; /** Bar of the chart. */ place: number; part: Part; chord: Chord | null; pivot: boolean }

const ALL: readonly Voice[] = ['nylon', 'keys', 'bass', 'lead', 'kick', 'tap', 'swirl'], LAST = M.firstRung;

export class Band {
  /** Seconds between two beats now; it bends a little to meet the swell. */ len = BEAT;
  private readonly out: Stand; private readonly rnd: Rng; private on = false; private news: News = { riding: false, tube: false, under: false, home: false, hour: 12, crest: null };
  private pos: Pos; private before: Pos; private t = 0; private lastT = -1; private padded: Chord | null = null; private paddedBefore: Chord | null = null; private paddedAt = -1;
  private rung = LAST; private way = 1; private phrase = 0; /** The step the melody rests on. */ private held = BELOW + LAST - 1; private sang = false; private again = false; private walk = -1; private quiet = 0;
  constructor(out: Stand, seed = 5) { this.out = out; this.rnd = makeRng(seed); this.pos = this.before = this.at('drift', partAt(12)); }

  get mode(): Mode { return this.pos.mode; }
  get chord(): string { return this.pos.chord?.name ?? ''; }
  get part(): string { return this.pos.part.name; }
  /** Beats since the mode began. */
  get beats(): number { return this.pos.bar * 4 + this.pos.beat; }

  /** Plans every note that begins before `now + look`. Call it often. */
  tick(now: number, news: News, look: number = M.look): void {
    if (!this.on) { this.on = true; this.news = { ...news, riding: false, tube: false, under: false, home: news.home }; this.t = now + 0.12; this.pos = news.home ? this.at('home', partAt(news.hour)) : this.at('drift', partAt(news.hour)); this.mood(now); }
    if (this.t < now - 2) this.t = now + 0.1; // the page slept
    this.listen(now, news); this.lean(now, news.crest);
    while (this.t < now + look) { this.before = { ...this.pos }; this.lastT = this.t; this.beat(this.t); this.t += this.len; }
  }

  // --- where the music stands ----------------------------------------------------------------------------------------

  private at(mode: Mode, part: Part): Pos { return { mode, beat: 0, bar: 0, place: 0, part, pivot: false, chord: mode === 'home' || mode === 'away' ? HOMEWARD : mode === 'ring' ? part.open : mode === 'pause' ? null : part.chart[0]! }; }
  /** Where it stands one bar later. */
  private next(p: Pos): Pos {
    const want = partAt(this.news.hour), n: Pos = { ...p, beat: 0, bar: p.bar + 1, place: p.place + 1 };
    if (p.mode === 'lift') return this.at('ride', want);
    if (p.mode === 'ring') { if (n.bar < 3) { n.chord = n.bar < 2 ? p.part.open : null; return n; } return this.at('drift', want); }
    if (p.mode === 'away') return this.at('drift', want);
    if (p.mode === 'pause') return n.bar < M.pauseBars ? n : this.at('drift', want);
    if (p.mode === 'home') { n.chord = HOME.chart[(n.bar - 1) % HOME.chart.length]!; return n; }
    if (p.mode === 'drift' && n.bar >= M.driftCharts * p.part.chart.length) return this.at('pause', want);
    if (p.pivot || (p.mode === 'drift' && want !== p.part)) { n.part = want; n.place = 0; n.pivot = false; } else if (want !== p.part && n.place % 4 === 3) { n.pivot = true; n.chord = PIVOT; return n; }
    n.chord = n.part.chart[n.place % n.part.chart.length]!; return n;
  }
  /** Takes back the beat that was planned last if there is still time for it, and starts something else on it. */
  private seize(now: number, to: Pos | null): void {
    if (this.lastT >= now + M.nearest) { this.t = this.lastT; if (!to) this.pos = { ...this.before }; } while (this.t < now + M.nearest) this.t += this.len; this.out.recall(this.t - 0.04, now + 0.03); this.lastT = -1;
    if (this.paddedAt >= now + 0.03) { this.padded = this.paddedBefore; this.paddedAt = -1; } if (to) this.pos = to;
  }
  private listen(now: number, n: News): void {
    const w = this.news; this.news = { ...n }; const part = this.pos.part;
    if (n.home !== w.home) { this.seize(now, this.at(n.home ? 'home' : 'away', partAt(n.hour))); this.out.hush(['kick', 'tap', 'swirl'], this.t, 0.4); this.walk = -1; if (!n.home) this.out.hush(['lead', 'keys', 'bass'], this.t, 0.6); this.mood(now); return; }
    if (n.home) return;
    if (n.under && !w.under) { // a fall: no chord, the band just thins out
      if (this.pos.mode === 'ride' || this.pos.mode === 'lift') { this.out.recall(now + 0.02, now + 1e3); this.out.hush(['bass', 'kick', 'tap', 'swirl'], now, 0.12); this.out.hush(['keys', 'lead'], now, 0.5); const p = this.pos; this.pos = { ...p, mode: 'drift', bar: 1, pivot: false, chord: p.mode === 'lift' ? part.chart[0]! : p.chord }; if (p.mode === 'lift') this.pos.beat = 0; this.quiet = 2; } this.again = false; this.mood(now); return;
    }
    if (n.riding && this.pos.mode !== 'ride' && this.pos.mode !== 'lift' && !n.under) { this.seize(now, { ...this.at('lift', partAt(n.hour)), chord: this.pos.chord ?? partAt(n.hour).chart[0]! }); this.rung = LAST; this.way = 1; this.phrase = 0; this.sang = this.again = false; this.mood(now); return; }
    if (!n.riding && this.pos.mode === 'lift') { this.seize(now, this.at('drift', partAt(n.hour))); this.mood(now); return; }
    if (!n.riding && this.pos.mode === 'ride') { this.seize(now, this.at('ring', part)); this.out.hush(['kick', 'tap', 'swirl', 'bass', 'lead', 'keys'], this.t, 0.25); this.again = false; this.mood(now); return; }
    if (n.tube !== w.tube && this.pos.mode === 'ride') {
      if (n.tube) { this.out.recall(now + 0.02, now + 1e3); this.out.hush(ALL, now, 0.4); this.again = false; } else { this.seize(now, null); this.again = true; this.sang = false; this.climb(); } this.mood(now);
    }
  }
  private mood(at: number): void { const { mode, part } = this.pos, inside = this.news.tube && mode === 'ride'; this.out.mood(inside ? M.tube : mode === 'drift' || mode === 'away' || mode === 'pause' ? M.drift : mode === 'home' ? M.homeGain : 0, inside ? M.tubeLp : mode === 'home' ? HOME.lp : part.lp, at); }
  /** Lets the beat give way a little, so that bar 1 meets the crest under her. */
  private lean(now: number, crest: number | null): void { if (crest === null) { this.len = BEAT; return; } const p = this.pos, left = (4 - (p.place % 4)) * 4 - p.beat, line = BEAT * M.beats, e = this.t + left * BEAT - now - crest, off = e - line * Math.round(e / line); this.len = BEAT * (1 - clamp(off / (left * BEAT), -M.bend, M.bend)); }

  // --- one beat ------------------------------------------------------------------------------------------------------

  private beat(t: number): void {
    const p = this.pos, c = p.chord, { len } = this, inside = this.news.tube && p.mode === 'ride', last = p.beat === (p.mode === 'lift' ? 1 : 3);
    if (p.beat === 0 && p.mode !== 'lift' && this.padded !== c) this.pad(c, t, len / 2); if (p.beat === 0 && p.bar === 0) this.mood(t);
    if (c && !inside) {
      if (p.mode === 'lift') this.lift(t, p.beat, c, partAt(this.news.hour).chart[0]!);
      else if (p.mode === 'drift' || p.mode === 'away') this.nylon(t, p, c, M.drift, true);
      else if (p.mode === 'ring') { if (p.bar === 0 && p.beat === 0) this.open(t, c); }
      else if (p.mode === 'ride' || p.bar <= HOME.chart.length * 2) this.play(t, p, c);
    }
    let after = p; if (last) { after = this.next(p); if (after.chord !== this.padded) this.pad(after.chord, t + len / 2, len); this.pos = after; if (after.part !== p.part) this.mood(t + len); } else p.beat++;
    if (this.quiet > 0) this.quiet--;
  }
  private pad(c: Chord | null, at: number, fade: number): void { this.paddedBefore = this.padded; this.padded = c; this.paddedAt = at; this.out.pad(c ? c.notes.slice(1) : [], at, fade, c?.name ?? ''); }
  /** Four bars are one breath: they swell a little and sink again. */
  private breath(p: Pos): number { return 1.2 * Math.sin((Math.PI * ((p.place % 4) + p.beat / 4)) / 4) - 0.6; }
  private say(v: Voice, at: number, midi: number, gain: number, long: number, over: Chord, bright = false): void {
    const sigma = v === 'kick' || v === 'tap' || v === 'swirl' ? H.drums : H[v], off = clamp(gauss(this.rnd), -2.2, 2.2) * sigma + (v === 'bass' ? H.bassLate : 0); this.out.play({ voice: v, at: at + off / 1000, midi, gain: gain + clamp(gauss(this.rnd), -2, 2) * H.level, long, cents: clamp(gauss(this.rnd), -2, 2) * H.cents, bright, over: over.name });
  }

  /** The whole band, as far as it has come in. */
  private play(t: number, p: Pos, c: Chord): void {
    const { len } = this, half = t + M.offbeat * len, first = p.beat === 0 || this.again, rest = (4 - p.beat) * len, home = p.mode === 'home', g = this.breath(p) + (home ? M.homeGain : 0), k = this.again ? 0 : g;
    this.nylon(t, p, c, g, false);
    if (first) { this.chordOf('keys', t, c, k, rest); const more = p.beat === 0 && p.bar % 2 === 0; this.say('bass', t, c.notes[0]!, k, more ? (2 + M.offbeat) * len - 0.05 : rest - 0.06, c); }
    if (p.beat === 2) { if (p.bar % 2 === 1) this.chordOf('keys', half, c, g + M.keysAgain, rest - M.offbeat * len); else this.say('bass', half, c.notes[0]!, g + M.bassAgain, rest - M.offbeat * len - 0.06, c); }
    if (!home && p.part.drums && p.bar >= M.drumsFrom) { const d = p.part.drums === 2 ? M.beats2 : M.beats1; for (const v of ['kick', 'tap', 'swirl'] as const) for (const e of d[v]) if (e >> 1 === p.beat) this.say(v, e % 2 ? half : t, 0, (v === 'kick' && e ? -3 : 0) + (v === 'tap' && p.beat === 3 ? 1 : 0), 1, c); }
    if (home) this.goHome(t, p, c); else if (p.bar >= M.leadFrom) this.lead(t, p, c);
    this.again = false;
  }
  private chordOf(v: 'keys', t: number, c: Chord, gain: number, long: number): void { for (let i = 1; i <= 4; i++) this.say(v, t + ((i - 1) * H.roll) / 1000, c.notes[i]!, gain + (i === 4 ? 0.8 : 0), long + 0.05, c); }
  private nylon(t: number, p: Pos, c: Chord, gain: number, thin: boolean): void {
    const pattern = p.mode === 'home' ? HOME.pluck : p.part.pluck, { len } = this, bright = p.mode === 'ride' && p.bar >= M.brightFrom;
    for (let i = 0; i < 2; i++) {
      const e = p.beat * 2 + i, v = Number(pattern[e]); if (!v) continue; const odds = this.rnd();
      if (thin ? odds > (e === 0 ? 0.85 : 0.42) || this.quiet > 0 : (p.place % 4 === 3 && e === 7) || (e > 0 && odds > 0.93)) continue;
      const at = t + i * M.offbeat * len, long = (4 - p.beat - i * M.offbeat) * len + 0.12; this.say('nylon', at, voice(c, v), gain + (e === 0 ? 1 : i ? -1.6 : 0) + (v === 5 ? -0.8 : 0), long, c, bright);
    }
  }
  /** Three rising notes that lift the band onto the wave. */
  private lift(t: number, beat: number, c: Chord, to: Chord): void {
    const { len } = this, tones: number[] = []; for (let n = to.notes[4]! - 1; tones.length < 3; n--) if (fits(n, c) && fits(n, to)) tones.unshift(n);
    if (beat === 0) { this.say('nylon', t, tones[0]!, 0, 1.2 * len, c); this.say('nylon', t + M.offbeat * len, tones[1]!, 0.8, 1.2 * len, c); } else this.say('nylon', t, tones[2]!, 1.8, 1.4 * len, c);
  }
  /** The wave lets go: everyone plays the open chord once and lets it ring. */
  private open(t: number, c: Chord): void {
    const two = 8 * this.len; for (let v = 1; v <= 5; v++) this.say('nylon', t + ((v - 1) * H.openRoll) / 1000, voice(c, v), 1 - 0.3 * v, two, c, true);
    this.chordOf('keys', t, c, -1, two); this.say('bass', t, c.notes[0]!, 0, two, c); if (this.phrase > 0) this.say('lead', t + 0.05, sing(this.held, c), 0, 5.2 * this.len, c);
  }

  // --- the melody ----------------------------------------------------------------------------------------------------

  /** One rung up, or down again after the top. */
  private climb(): void { if (this.rung >= RUNGS) this.way = -1; else if (this.rung <= LAST) this.way = 1; this.rung += this.way; }
  /** Long, short, long over two bars: a question, its answer, the question a step on, and a rest in which the nylon speaks. */
  private lead(t: number, p: Pos, c: Chord): void {
    const { len } = this, turn = this.phrase % 4, up = this.way > 0, step = (d: number): number => sing(BELOW + clamp(this.rung - 1 + d, 0, RUNGS - 1), c);
    if (p.bar % 2 === 0) {
      if (p.beat === 0) { if (turn === 3) { this.phrase++; this.sang = false; return; } this.sang = true; this.say('lead', t, step(turn === 1 ? 1 : up ? -2 : 2), 0, 2.9 * len, c); }
      if (p.beat === 3 && this.sang) { let b = step(turn === 1 ? -1 : up ? -1 : 1); if (b === step(0)) b = sing(BELOW + clamp(this.rung - 1 - 2, 0, RUNGS - 1), c); this.say('lead', t, b, -1.5, 0.95 * len, c); }
    } else if (p.beat === 0 && this.sang) { this.say('lead', t, step(0), 1, 2.7 * len, c); this.sang = false; this.phrase++; this.held = BELOW + this.rung - 1; this.climb(); }
  }
  /** On the sand the melody walks down to D4, a note every two beats. */
  private goHome(t: number, p: Pos, c: Chord): void {
    if (p.beat % 2) return; if (p.bar === 0) { if (p.beat === 0) this.say('lead', t, sing(this.held, c), 0, 3.6 * this.len, c); return; }
    if (this.walk < 0) { if (p.bar > 1 || p.beat) return; this.walk = this.held; } else if (this.walk === 0) return; else this.walk--;
    this.say('lead', t, sing(this.walk, c), this.walk === 0 ? 1 : -0.5, (this.walk === 0 ? 6 : 1.9) * this.len, c);
  }
}
