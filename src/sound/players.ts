// The players of the band: they take notes and make them sound. Sound bible, section 5.

import data from '../../data/audio.json' with { type: 'json' };
import type { Note, Stand, Voice } from './band.ts';
import type { Desk } from './desk.ts';
import { Dial } from './desk.ts';
import { db } from './dsp.ts';
import { rows } from './kitchen.ts';

const M = data.music;
/** Places a voice leaves free for others: when it gets tight the brushes stay out first, so that the others always find room. */
const GIVES_WAY: Record<Voice, number> = { bass: 0, lead: 0, keys: 0, kick: 0, nylon: 0, tap: 6, swirl: 7 };
/** The cooked sounds by name; undefined until one is done. */
export type Larder = ReadonlyMap<string, AudioBuffer>;
interface Sounding { voice: Voice; at: number; from: AudioBufferSourceNode; gain: GainNode; ends: number }
interface Pad { midi: number; from: AudioBufferSourceNode; gain: GainNode; in: number; busy: number; out: number }

/** A quarter of a wave: two of them, one rising and one falling, always add up to the same power. */
const RISE = Float32Array.from({ length: 33 }, (_, i) => Math.sin((i / 32) * (Math.PI / 2))), FALL = RISE.slice().reverse();
/** Which cooked note is nearest, and how much faster it must run. */
export function nearest(kind: 'nylon' | 'keys' | 'pad' | 'bass', midi: number, small: boolean): { base: number; rate: number } { const r = rows(kind, small), base = Math.max(r.from, Math.min(r.to, r.from + Math.round((midi - r.from) / r.every) * r.every)); return { base, rate: 2 ** ((midi - base) / 12) }; }

export class Players implements Stand {
  /** How many notes of each voice were left out because there was no room. */ readonly missed: Partial<Record<Voice, number>> = {}; /** Until when the bass sounds, seconds: the sea makes room for it. */ bassUntil = 0; /** Everything that was asked for, when somebody listens in. */ log: ((n: Note | { voice: 'pad'; at: number; notes: readonly number[]; over: string }) => void) | null = null;
  private readonly desk: Desk; private readonly larder: Larder; private readonly small: boolean; private readonly bus: Record<Voice, AudioNode>; private readonly low: GainNode; private readonly padIn: AudioNode; private readonly padGain: Dial; private readonly padLp: Dial; private readonly duck: Dial; private readonly sway: GainNode;
  private live: Sounding[] = []; private pads: Pad[] = []; private readonly turn = new Map<string, number>();
  constructor(desk: Desk, larder: Larder, small = false) {
    this.desk = desk; this.larder = larder; this.small = small; const side = (v: number): AudioNode => { const n = desk.pan(v); n.connect(desk.high); return n; }, g = M.gains, p = M.pans;
    this.low = desk.gain(1); this.low.connect(desk.low); this.bus = { nylon: side(p.nylon), keys: side(p.keys), lead: desk.high, tap: desk.high, swirl: desk.high, kick: desk.low, bass: this.low }; this.duck = new Dial(this.low.gain, 1, 0.006);
    const lp = desk.filter('lowpass', 2000), vol = desk.gain(db(g.pad)); this.padIn = lp; lp.connect(vol).connect(desk.high); this.padGain = new Dial(vol.gain, db(g.pad), 0.25); this.padLp = new Dial(lp.frequency, 2000, 0.25);
    const o = desk.ctx.createOscillator(); this.sway = desk.gain(M.vibrato[1]!); o.frequency.value = M.vibrato[0]!; o.connect(this.sway); o.start(); desk.nodes++;
  }
  /** Notes sounding now. */
  get count(): number { return this.live.length; }
  /** How far the bass is turned up at this moment: the kick pushes it down. */
  get bassLevel(): number { return this.low.gain.value; }
  /** The band can start as soon as pad and nylon are cooked. */
  get ready(): boolean { return this.larder.has(`pad.${rows('pad', this.small).to}`) && this.larder.has(`nylon.${rows('nylon', this.small).to}`); }

  play(n: Note): void {
    const { desk } = this, now = desk.ctx.currentTime; if (n.at < now - M.late) return; const at = Math.max(now, n.at); let name: string, rate = 2 ** (n.cents / 1200);
    if (n.voice === 'nylon' || n.voice === 'keys' || n.voice === 'bass' || n.voice === 'lead') { const kind = n.voice === 'lead' ? 'pad' : n.voice, r = nearest(kind, n.midi, this.small); rate *= r.rate; name = `${n.bright && this.larder.has(`nylonBright.${r.base}`) ? 'nylonBright' : kind}.${r.base}`; } else name = this.other(n.voice);
    const b = this.larder.get(name); if (!b) return; if (!desk.fits(GIVES_WAY[n.voice])) { this.missed[n.voice] = (this.missed[n.voice] ?? 0) + 1; return; } this.log?.(n);
    const lead = n.voice === 'lead', loud = db(M.gains[n.voice] + n.gain), gain = desk.gain(lead ? 0 : loud); gain.connect(this.bus[n.voice]); const me: Sounding = { voice: n.voice, at, gain, ends: at + n.long, from: desk.play(b, at, rate, [gain], () => { this.live = this.live.filter((q) => q !== me); desk.voices--; if (lead) this.sway.disconnect(me.from.detune); }, lead ? (n.at * 0.37) % 2 : 0) };
    if (lead) { me.from.loop = true; gain.gain.setTargetAtTime(loud, at, 0.07); this.sway.connect(me.from.detune); } const last = at + n.long, tail = lead ? 0.16 : n.voice === 'bass' ? 0.03 : 0.09; if (lead || last < at + b.duration / rate) { gain.gain.setTargetAtTime(0, last, tail); me.from.stop(last + tail * 7); }
    this.live.push(me); desk.voices++; if (n.voice === 'bass') this.bassUntil = Math.max(this.bassUntil, last); if (n.voice === 'kick') { this.duck.to(db(M.kickDip), at); this.duck.to(1, at + 0.09, 0.07); }
  }
  /** The next of a sound's versions, so that none is heard twice running. */
  private other(kind: string): string { const many = (data.shots as unknown as Record<string, { many: number }>)[kind]!.many, k = ((this.turn.get(kind) ?? -1) + 1) % many; this.turn.set(kind, k); return `${kind}.${k}`; }

  pad(notes: readonly number[], at: number, fade: number, over: string): void {
    this.log?.({ voice: 'pad', at, notes, over }); const { desk } = this, now = desk.ctx.currentTime; at = Math.max(at, now + 0.005); const wanted = [...notes];
    for (const p of this.pads) if (p.out === Infinity) { const i = wanted.indexOf(p.midi); if (i >= 0) { wanted.splice(i, 1); continue; } const t = Math.max(at, p.busy + 0.002); p.out = t; p.gain.gain.setValueCurveAtTime(FALL, t, fade); p.from.stop(t + fade + 0.02); }
    for (const midi of wanted) { const r = nearest('pad', midi, this.small), b = this.larder.get(`pad.${r.base}`); if (!b) continue; const gain = desk.gain(0); gain.connect(this.padIn); gain.gain.setValueCurveAtTime(RISE, at, fade); const p: Pad = { midi, gain, in: at, busy: at + fade, out: Infinity, from: desk.play(b, at, r.rate, [gain], () => { this.pads = this.pads.filter((q) => q !== p); }, (midi * 0.61) % 3) }; p.from.loop = true; this.pads.push(p); }
  }
  recall(from: number, pads: number): void {
    const now = this.desk.ctx.currentTime; for (const n of this.live) if (n.at >= from && n.at > now) { n.gain.gain.cancelScheduledValues(0); n.gain.gain.value = 0; n.from.stop(now); }
    for (const p of this.pads) { if (p.in >= pads && p.in > now) { p.gain.gain.cancelScheduledValues(now); p.gain.gain.value = 0; p.from.stop(now); p.out = now; } else if (p.out !== Infinity && p.out >= pads && p.out > now) { p.gain.gain.cancelScheduledValues(p.out); p.out = Infinity; p.from.stop(now + 1e5); } }
  }
  hush(voices: readonly Voice[], at: number, fade: number): void { for (const n of this.live) if (voices.includes(n.voice) && n.ends > at && n.at < at) { n.gain.gain.cancelScheduledValues(Math.max(at, n.at)); n.gain.gain.setTargetAtTime(0, Math.max(at, this.desk.ctx.currentTime), fade / 4); n.from.stop(at + fade * 2); n.ends = at; if (n.voice === 'bass') this.bassUntil = Math.min(this.bassUntil, at); } }
  mood(gain: number, lp: number, at: number): void { const t = Math.max(at, this.desk.ctx.currentTime); this.padGain.to(db(M.gains.pad + gain), t); this.padLp.to(lp, t); }
}
