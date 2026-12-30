// Makes the scene sound: endless loops that follow it, and short sounds that are
// thrown in. A loop that has been silent for a while goes to sleep.
// Sound bible, sections 3, 4 and 6.

import data from '../../data/audio.json' with { type: 'json' };
import { db } from './dsp.ts';
import type { Desk } from './desk.ts';
import { Dial, Plug } from './desk.ts';
import type { Larder } from './players.ts';
import type { Curl, Mix, Shot } from './scene.ts';

const S = data.sea, H = data.board.hum, SILENT = 2e-4;

/** One endless loop behind a gain. While it is silent it holds no nodes at all. */
class Tape {
  private readonly desk: Desk; private readonly larder: Larder; private readonly name: string; private readonly goal: AudioNode; private from: AudioBufferSourceNode | null = null; private out: GainNode | null = null; private gain: Dial | null = null; private speed: Dial | null = null; private idle = 0;
  constructor(desk: Desk, larder: Larder, name: string, to: AudioNode) { this.desk = desk; this.larder = larder; this.name = name; this.goal = to; }
  /** Plays at this loudness and speed. `offset` (0..1) says where in the loop it wakes up. */
  to(v: number, now: number, rate = 1, tau: number = S.tau, offset = 0): void {
    if (v < SILENT) { this.gain?.to(0, now, tau); if (this.from && now > this.idle) { this.from.stop(); this.from.disconnect(); this.out!.disconnect(); this.from = this.out = this.gain = this.speed = null; this.desk.nodes -= 2; } return; }
    this.idle = now + 2; if (!this.from) { const b = this.larder.get(this.name); if (!b) return; const s = this.desk.ctx.createBufferSource(); s.buffer = b; s.loop = true; this.out = this.desk.gain(0); this.gain = new Dial(this.out.gain, 0); this.speed = new Dial(s.playbackRate, rate, 0.1); s.connect(this.out).connect(this.goal); s.start(now, ((now * 0.37 + offset) % 1) * b.duration); this.from = s; this.desk.nodes++; }
    this.gain!.to(v, now, tau); this.speed!.to(rate, now);
  }
}
/** A breaking curl in its place: crumbling and throwing water, two channels that stand apart. */
class CurlVoice {
  private readonly roll: Tape; private readonly toss: Tape; private readonly lp: Dial; private readonly left: Dial; private readonly right: Dial; private readonly offset: number;
  constructor(desk: Desk, larder: Larder, to: AudioNode, offset: number) {
    const lp = desk.filter('lowpass', 8000), two = desk.ctx.createChannelSplitter(2), l = desk.pan(0), r = desk.pan(0); desk.nodes++; lp.connect(two); two.connect(l, 0); two.connect(r, 1); l.connect(to); r.connect(to);
    this.roll = new Tape(desk, larder, 'roarRoll', lp); this.toss = new Tape(desk, larder, 'roarThrow', lp); this.lp = new Dial(lp.frequency, 8000); this.left = new Dial(l.pan, 0); this.right = new Dial(r.pan, 0); this.offset = offset;
  }
  follow(c: Curl, sea: number, now: number): void { const h = (Math.max(0, Math.min(1, c.hollow)) * Math.PI) / 2, g = c.gain * sea; this.roll.to(g * Math.cos(h), now, c.rate, S.tau, this.offset); this.toss.to(g * Math.sin(h), now, c.rate, S.tau, this.offset); this.lp.to(c.lp, now); this.left.to(Math.max(-1, c.pan - c.wide), now); this.right.to(Math.min(1, c.pan + c.wide), now); }
}

export class Water {
  private readonly desk: Desk; private readonly larder: Larder; private readonly most: number; private readonly curls: CurlVoice[]; private readonly tapes: Record<'far' | 'face' | 'fresh' | 'old' | 'wind' | 'breath' | 'bubbles' | 'rail' | 'grain' | 'fire', Tape>; private readonly pans: Record<'face' | 'wind' | 'rail' | 'fire', Dial>; private readonly fireLp: Dial; private readonly fireside: Plug;
  private readonly voices: { plug: Plug; gain: Dial; lp: Dial; notes: [OscillatorNode, Dial][] }; private readonly turn = new Map<string, number>(); private live = 0; /** Every short sound, when somebody listens in. */ log: ((s: Shot, at: number, name: string, many: number) => void) | null = null;
  constructor(desk: Desk, larder: Larder, most: number) {
    this.desk = desk; this.larder = larder; this.most = most; const tape = (name: string, to: AudioNode): Tape => new Tape(desk, larder, name, to), side = (to: AudioNode): StereoPannerNode => { const p = desk.pan(0); p.connect(to); return p; }, face = side(desk.world), wind = side(desk.world), rail = side(desk.near), fire = desk.pan(0), fireLp = desk.filter('lowpass', 8000), soft = desk.filter('lowpass', S.breath.lp); fireLp.connect(fire); this.fireside = new Plug([[fire, desk.world]]); soft.connect(desk.world);
    this.curls = [new CurlVoice(desk, larder, desk.curls, 0), new CurlVoice(desk, larder, desk.curls, 0.43)];
    this.tapes = { far: tape('far', desk.world), face: tape('face', face), fresh: tape('fizzFresh', desk.world), old: tape('fizzOld', desk.world), wind: tape('wind', wind), breath: tape('far', soft), bubbles: tape('bubbles', desk.near), rail: tape('rail', rail), grain: tape('grain', rail), fire: tape('fire', fireLp) };
    this.pans = { face: new Dial(face.pan, 0), wind: new Dial(wind.pan, 0), rail: new Dial(rail.pan, 0), fire: new Dial(fire.pan, 0) }; this.fireLp = new Dial(fireLp.frequency, 8000);
    // the hum: two voices a little apart, so they beat
    const out = desk.gain(0), lp = desk.filter('lowpass', H.lp), wave = desk.ctx.createPeriodicWave(new Float32Array(4), Float32Array.from([0, ...H.partials]), { disableNormalization: true }); lp.connect(out);
    this.voices = { plug: new Plug([[out, desk.near]]), gain: new Dial(out.gain, 0, H.tau), lp: new Dial(lp.frequency, H.lp, H.tau), notes: [0, 1].map(() => { const o = desk.ctx.createOscillator(); o.setPeriodicWave(wave); o.frequency.value = H.f; o.connect(lp); o.start(); desk.nodes++; return [o, new Dial(o.frequency, H.f, 0.03)]; }) };
  }
  /** Notes and splashes sounding now. */
  get count(): number { return this.live; }

  /** Moves everything toward the scene. */
  follow(x: Mix, now: number): void {
    const { tapes: t, pans: p, desk: d } = this, sea = x.sea, c = x.tube; this.curls.forEach((v, i) => v.follow(x.curls[i]!, sea, now));
    t.far.to(x.far * sea, now); t.face.to(x.face * sea, now); t.fresh.to(x.fresh * sea, now); t.old.to(x.old * sea, now); t.wind.to(x.wind * sea, now, x.windRate); t.breath.to(x.breath * sea, now, 1, 0.12, 0.5); t.bubbles.to(x.bubbles, now); t.rail.to(x.rail, now, x.railRate, x.quick); t.grain.to(x.grain, now, x.railRate, x.quick); this.fireside.want(x.fire >= SILENT, now, 3); t.fire.to(x.fire, now);
    p.face.to(x.facePan, now); p.wind.to(x.windPan, now, 0.2); p.rail.to(x.railPan, now); p.fire.to(x.firePan, now); this.fireLp.to(x.fireLp, now);
    this.voices.plug.want(x.hum > SILENT, now); this.voices.gain.to(x.hum, now); this.voices.lp.to(x.humLp, now); this.voices.notes[0]![1].to(x.humF - x.humBeat / 2, now); this.voices.notes[1]![1].to(x.humF + x.humBeat / 2, now);
    const w = Math.min(1, c / 0.05); d.tubeLane.to(w, now); d.worldLane.to(w, now, 0.02, db(S.tube.rest * c)); d.worldLp.to(S.tube.lp[0]! * (S.tube.lp[1]! / S.tube.lp[0]!) ** c, now); d.ring.forEach((r, i) => r.to(S.tube.ring[i]![2]! * c, now)); d.shelf.to(S.tube.shelf[1]! * c, now); d.wall.to(c * db(S.tube.wall), now); d.wallPan.to(x.curls[0].pan > 0 ? -0.6 : 0.6, now, 0.3); d.echo.to(c * db(S.tube.echo), now);
  }
  /** Throws in a short sound. */
  strike(s: Shot, now: number): void {
    let name: string, rate = s.rate; if (s.kind.startsWith('bell:')) { const f = data.bells.notes[Number(s.kind.slice(5)) % data.bells.notes.length]!, base = data.bells.midi.reduce((a, b) => (Math.abs(b - f) < Math.abs(a - f) ? b : a)); name = `bell.${base}`; rate = 2 ** ((f - base) / 12); } else name = this.other(s.kind);
    const b = this.larder.get(name), { desk: d } = this; if (!b || this.live >= this.most || !d.fits(4)) return; const gain = d.gain(s.gain), chain: AudioNode[] = [gain]; let end: AudioNode = gain; if (s.lp < 12000) { const f = d.filter('lowpass', s.lp); end = end.connect(f); chain.push(f); } if (Math.abs(s.pan) > 0.03) { const p = d.pan(s.pan); end = end.connect(p); chain.push(p); }
    end.connect(s.far ? d.world : d.near); if (s.kind.startsWith('bell:')) end.connect(d.hall); this.live++; this.log?.(s, now + s.wait, name, this.many(s.kind)); d.play(b, now + s.wait, rate, chain, () => { this.live--; });
  }
  /** How many versions of a sound there are. */
  private many(kind: string): number { return kind === 'song' ? data.songs.notes.length : ((data.shots as unknown as Record<string, { many: number }>)[kind]?.many ?? 1); }
  /** The next version, so that none is heard twice running. */
  private other(kind: string): string { const k = ((this.turn.get(kind) ?? -1) + 1) % this.many(kind); this.turn.set(kind, k); return `${kind}.${k}`; }
}
