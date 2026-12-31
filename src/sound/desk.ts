// The mixing desk: buses, the last stage before the speakers, and small helpers
// around Web Audio. Everything here works on any BaseAudioContext, so a scene can
// be rendered offline. Sound bible, sections 2, 3 (tube, under water) and 7.

import data from '../../data/audio.json' with { type: 'json' };
import { db } from './dsp.ts';
import { fading } from './recipes.ts';

const X = data.mix, S = data.sea, R = data.band.room;

/** Filters and sides may follow in steps of 128 samples: nobody hears it, and it saves work. Browsers that cannot do it stay exact. */
const coarse = (p: AudioParam): void => { try { p.automationRate = 'k-rate'; } catch { /* stays exact */ } };

/** One knob. It only ever glides (setTargetAtTime), so nothing clicks and no two kinds of automation meet. */
export class Dial {
  private last: number; private readonly p: AudioParam; private readonly tau: number; private readonly off: number;
  /** `off`: the slowest it may go down to nothing, whatever pace is asked for. */
  constructor(p: AudioParam, v: number, tau = S.tau, off = Infinity) { this.p = p; this.last = v; this.tau = tau; this.off = off; p.value = v; }
  /** Glides to `v`; changes nobody can hear are left out. */
  to(v: number, at: number, tau = this.tau): void { if (!Number.isFinite(v) || v === this.last || (v !== 0 && Math.abs(v - this.last) <= Math.max(Math.abs(this.last), 0.05) * 0.012)) return; this.last = v; this.p.setTargetAtTime(v, at, Math.max(0.001, v === 0 ? Math.min(tau, this.off) : tau)); }
  /** For filters: opens evenly in pitch, over about three `tau`. In plain Hertz a filter is open to the ear as soon as it starts. */
  open(v: number, at: number, tau = this.tau): void { const from = this.last, steps = 4; if (!Number.isFinite(v) || v === from) return; this.p.cancelScheduledValues(at); if (v < from) { this.to(v, at, tau); return; } this.last = v; for (let i = 0; i < steps; i++) this.p.setTargetAtTime(from * (v / from) ** ((i + 1) / steps), at + (i * 3 * tau) / steps, Math.max(0.001, tau / 2)); }
  get value(): number { return this.last; }
}

/** The far end of a branch. Unplugged while the branch is silent: a browser spends nothing on nodes that lead nowhere. */
export class Plug {
  private readonly desk: Desk; private readonly ends: readonly (readonly [AudioNode, AudioNode])[]; private readonly size: number; private until = 0;
  /** `size`: how many nodes the branch has; they count only while it is plugged in. */
  constructor(desk: Desk, ends: readonly (readonly [AudioNode, AudioNode])[], size: number) { this.desk = desk; this.ends = ends; this.size = size; desk.nodes -= size; }
  /** Tells whether the branch is wanted; it is pulled `rest` seconds after it was wanted last. */
  want(on: boolean, now: number, rest = 1): void { if (on) { if (!this.until) { for (const [a, b] of this.ends) a.connect(b); this.desk.nodes += this.size; } this.until = now + rest; } else if (this.until && now > this.until) { for (const [a, b] of this.ends) a.disconnect(b); this.desk.nodes -= this.size; this.until = 0; } }
}
/** A detour through filters that is open only when it is needed. */
export class Lane {
  private readonly past: Dial; private readonly through: Dial; private readonly plug: Plug;
  constructor(past: Dial, through: Dial, plug: Plug) { this.past = past; this.through = through; this.plug = plug; }
  /** 0: everything goes past the filters; 1: everything goes through them, `level` as loud. */
  to(v: number, at: number, tau = 0.02, level = 1): void { this.plug.want(v > 0, at); this.past.to(1 - v, at, tau); this.through.to(v * level, at, tau); }
}

export class Desk {
  readonly ctx: BaseAudioContext; /** Nodes at work now. */ nodes = 0;
  /** Where sounds go in: what the tube shuts out, what stays close to her, the two curls. */ readonly world: AudioNode; readonly near: AudioNode; readonly curls: AudioNode;
  /** The band without the low voices, the low voices, and everything that passes no filter: the interface. */ readonly high: AudioNode; readonly low: AudioNode; readonly ui: AudioNode; /** What goes in here is heard only as the echo of the room. */ readonly hall: AudioNode;
  readonly worldLp: Dial; readonly ring: Dial[] = []; readonly shelf: Dial; readonly wall: Dial; readonly wallPan: Dial; readonly echo: Dial; readonly bassDip: Dial; readonly seaLp: [Dial, Dial]; /** The detours: tube around the curl, tube around the world, under water for the sea and for the band. */ readonly tubeLane: Lane; readonly worldLane: Lane; readonly seaLane: Lane; readonly bandLane: Lane; readonly bandLp: Dial; /** Loudness of sea, band and everything. */ readonly surf: Dial; readonly music: Dial; readonly all: Dial; /** What the speakers get. */ readonly end: AudioNode;
  private readonly cave: ConvolverNode; private readonly room: ConvolverNode; private readonly round: DelayNode;
  /** Short sounds and notes playing now. */ voices = 0; private readonly most: readonly [number, number];
  /** `most`: nodes at once, notes and short sounds at once. */
  constructor(ctx: BaseAudioContext, most: readonly [number, number] = [180, 40]) {
    this.ctx = ctx; this.most = most; const g = (v = 1): GainNode => this.gain(v), glide = (n: GainNode, tau?: number, off?: number): Dial => new Dial(n.gain, n.gain.value, tau, off);
    // last stage: a safety net, not an effect
    const all = g(0), cut = this.filter('highpass', X.highpass), net = ctx.createDynamicsCompressor(), back = g(db(X.makeup)), soft = ctx.createWaveShaper(); this.nodes += 2; net.threshold.value = X.threshold; net.knee.value = 0; net.ratio.value = X.ratio; net.attack.value = X.attack; net.release.value = X.release;
    const n = 4097, curve = new Float32Array(n), over = X.ceiling - X.straight; for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a <= X.straight ? a : X.straight + over * Math.tanh((a - X.straight) / over)); } soft.curve = curve; all.connect(cut).connect(net).connect(back).connect(soft).connect(ctx.destination); this.end = soft; this.ui = all; this.all = glide(all, X.sliderTau, X.silenceTau);
    // the sea: room for the bass -> under water or menu -> loudness. The first filter is also where everything comes together.
    const dip = this.near = this.filter('peaking', 110, 0.9), a = this.filter('lowpass', S.under.lp[0]!), b = this.filter('lowpass', S.under.lp[0]!), surf = g(0); surf.connect(all); a.connect(b); this.seaLane = this.lane(dip, a, surf, [[b, surf]], 3); this.bassDip = new Dial(dip.gain, 0, 0.15); this.seaLp = [new Dial(a.frequency, S.under.lp[0]!), new Dial(b.frequency, S.under.lp[0]!)]; this.surf = glide(surf, X.sliderTau, X.silenceTau);
    const world = this.world = g(), dull = this.filter('lowpass', S.tube.lp[0]!); this.worldLane = this.lane(world, dull, dip, [[dull, dip]], 2); this.worldLp = new Dial(dull.frequency, S.tube.lp[0]!);
    // her curl: the tube rings on three notes, throws the sound back from the other side, and echoes
    const curls = this.curls = g(), rings = (S.tube.ring as [number, number, number][]).map(([f, q]) => this.filter('peaking', f, q)), shelf = this.filter('highshelf', S.tube.shelf[0]!); [...rings, shelf].reduce((p, q) => { p.connect(q); return q; }); for (const r of rings) this.ring.push(new Dial(r.gain, 0)); this.shelf = new Dial(shelf.gain, 0);
    const wallLp = this.filter('lowpass', S.tube.wallLp), wall = g(0), side = this.pan(0), send = g(0); shelf.connect(wallLp).connect(wall).connect(side); this.wall = glide(wall); this.wallPan = new Dial(side.pan, 0); this.cave = this.echoOf(); shelf.connect(send).connect(this.cave); this.echo = glide(send); this.tubeLane = this.lane(curls, rings[0]!, dip, [[shelf, dip], [side, dip], [this.cave, dip]], 10);
    // the band: all but bass and kick lose their lows and get a room, whose echo goes round until it has faded
    const mix = this.low = g(), thin = this.high = this.filter('highpass', data.music.highpass), wet = this.hall = g(db(data.music.send)), dull2 = this.filter('lowpass', 16000), music = g(0), dim = this.filter('lowpass', R.lp), less = g(fading(R.piece)); this.room = this.echoOf(); this.round = ctx.createDelay(1); this.nodes++;
    thin.connect(mix); thin.connect(wet).connect(this.room).connect(mix); this.room.connect(this.round); this.round.connect(dim).connect(less).connect(mix); less.connect(this.round); music.connect(all); this.bandLane = this.lane(mix, dull2, music, [[dull2, music]], 2); this.bandLp = new Dial(dull2.frequency, 16000); this.music = glide(music, X.sliderTau, X.silenceTau);
  }
  /** Gives the room or the tube its echo once it is baked. An echo must have the rate of the device, 44.1 or 48 kHz; everything else may have its own. */
  echoes(which: 'room' | 'cave', baked: AudioBuffer): void {
    const rate = this.ctx.sampleRate; let b = baked; if (b.sampleRate !== rate) { const k = b.sampleRate / rate, n = Math.floor((b.length - 1) / k); b = new AudioBuffer({ length: n, numberOfChannels: b.numberOfChannels, sampleRate: rate }); for (let c = 0; c < b.numberOfChannels; c++) { const from = baked.getChannelData(c), to = b.getChannelData(c); for (let i = 0; i < n; i++) { const x = i * k, j = Math.floor(x); to[i] = (from[j]! + (from[j + 1]! - from[j]!) * (x - j)) * k; } } }
    this[which].buffer = b; if (which === 'room') this.round.delayTime.value = baked.duration - R.join;
  }
  private echoOf(): ConvolverNode { const c = this.ctx.createConvolver(); c.normalize = false; this.nodes++; return c; }

  private lane(from: AudioNode, first: AudioNode, to: AudioNode, ends: [AudioNode, AudioNode][], size: number): Lane { const past = this.gain(1), through = this.gain(0); from.connect(past).connect(to); from.connect(through).connect(first); return new Lane(new Dial(past.gain, 1), new Dial(through.gain, 0), new Plug(this, ends, size)); }

  /** Is there room for one more sound that leaves `spare` places free? Eight nodes are always kept for the pad, which may never be cut short. */
  fits(spare: number): boolean { return this.nodes + 4 + spare + 8 <= this.most[0] && this.voices + 1 + spare <= this.most[1]; }
  gain(v = 1): GainNode { const n = this.ctx.createGain(); n.gain.value = v; this.nodes++; return n; }
  pan(v = 0): StereoPannerNode { const n = this.ctx.createStereoPanner(); n.pan.value = v; coarse(n.pan); this.nodes++; return n; }
  /** Low and high pass are Butterworth unless told otherwise (their Q counts in dB). */
  filter(type: BiquadFilterType, f: number, q = type === 'lowpass' || type === 'highpass' ? -3.01 : 0.7, gain = 0): BiquadFilterNode { const n = this.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = gain; coarse(n.frequency); coarse(n.gain); this.nodes++; return n; }
  /** Plays a buffer; when it has ended everything in `chain` is let go. */
  play(b: AudioBuffer, at: number, rate: number, chain: readonly AudioNode[], ended: () => void, offset = 0): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.connect(chain[0]!); this.nodes++; s.onended = () => { s.disconnect(); for (const n of chain) n.disconnect(); this.nodes -= 1 + chain.length; ended(); }; s.start(Math.max(0, at), offset); return s;
  }
}
