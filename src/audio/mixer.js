// THE DESK - the fixed part of the audio graph: buses, two rooms and a spring
// tank, the master chain. Everything that moves does so through a Dial so that
// no parameter ever steps.
//
//  pad gtr ep lead rider ─ colour ┬─ hall ───────────────┐
//  bass drums ──────────── rhythm ┴ hp ─ lp ─ dry ─ music ┤
//                                                         ├ sea(lp) ─ glue ─ ceiling ─ out
//  loops, one-shots ─────── sfx ─┬ shelf ─ lp ─ sfxOut ───┤
//  (each already in its place, left to right)
//                                └ tube room ─────────────┘
export class Dial { // a parameter that glides; skips changes nobody could hear
  constructor(param, v, tc = 0.06) { this.p = param; this.v = v; this.tc = tc; this.at = -1; param.value = v; }
  to(v, now, tc = this.tc) {
    if (!(v === v)) return; const d = Math.abs(v - this.v); if (d < 1e-5 || (d < 0.015 * Math.abs(this.v) && now - this.at < 0.25) || (now - this.at < 0.024 && d < 0.3 * Math.abs(this.v) + 1e-4)) return;
    this.v = v; this.at = now; this.p.setTargetAtTime(v, now, tc);
  }
}

export class Mixer {
  constructor(ctx, bank) {
    this.ctx = ctx; this.bank = bank; this.voices = 0; bank.ctx = ctx;
    const G = (v = 1, to = null) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const B = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
    const top = ctx.sampleRate * 0.45;

    // master: water-over-the-ears filter, gentle glue, a rounded ceiling
    this.out = G(0, ctx.destination);
    const clip = ctx.createWaveShaper(); { const n = 2049, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.55 ? a : 0.55 + 0.37 * Math.tanh((a - 0.55) / 0.37)); } clip.curve = c; } clip.connect(this.out);
    const pre = G(0.5, clip); // the curve spans -2..2
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -17; glue.knee.value = 14; glue.ratio.value = 2; glue.attack.value = 0.012; glue.release.value = 0.24; glue.connect(pre); this.glue = glue;
    this.sea = B('lowpass', top, 0.5, glue); this.master = G(0.5, this.sea);

    // music
    this.music = G(1, this.master); this.dry = G(1, this.music); this.lp = B('lowpass', top, 0.4, this.dry); this.hp = B('highpass', 24, 0.5, this.lp);
    this.rhythm = G(1, this.hp); this.colour = G(1, this.hp);
    this.hallIn = B('lowpass', 5200, 0.3, null); this.hallRet = G(1, this.music); this.hallSend = G(0.4, this.hallIn); this.colour.connect(this.hallSend);
    this.springIn = G(1); this.springRet = G(1, this.colour);
    this.pad = G(1); this.padLP = B('lowpass', 1400, 0.5, this.colour); this.pad.connect(this.padLP);
    this.gtr = G(1); this.trem = G(1, this.colour); this.gtr.connect(this.trem); this.gtrSpring = G(0.3, this.springIn); this.trem.connect(this.gtrSpring);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2; this.tremDepth = G(0, this.trem.gain); lfo.connect(this.tremDepth); lfo.start(); this.lfo = lfo;
    this.ep = G(1, this.colour); this.lead = G(1, this.colour); this.leadSpring = G(0.35, this.springIn); this.lead.connect(this.leadSpring);
    this.rider = G(1, this.colour); this.riderHall = G(0.4, this.hallIn); this.rider.connect(this.riderHall);
    this.shim = G(1, this.hallIn); this.shimDry = G(0.3, this.colour); this.shim.connect(this.shimDry); // mostly room, hardly any source
    this.haven = G(0, this.colour); this.deep = G(0, this.colour); // the two layers places bring with them
    this.bass = G(1, this.rhythm); this.drums = G(1, this.rhythm); this.drumHall = G(0.06, this.hallIn); this.rhythm.connect(this.drumHall); // after the gate, so an air is truly without drums

    // water
    this.sfxOut = G(1, this.master); this.sfxLP = B('lowpass', top, 0.4, this.sfxOut); this.shelf = B('highshelf', 2500, 0.7, this.sfxLP); this.shelf.gain.value = -7; this.sfx = G(1, this.shelf);
    this.tubeSend = G(0); this.sfx.connect(this.tubeSend); this.tubeMus = G(0); this.colour.connect(this.tubeMus); this.tubeRet = G(1, this.master);

    // dials for everything that is played live
    const D = (p, tc) => new Dial(p, p.value, tc);
    this.d = { haven: D(this.haven.gain, 1.2), deep: D(this.deep.gain, 1.6), out: D(this.out.gain, 0.12), sea: D(this.sea.frequency, 0.09), music: D(this.music.gain, 0.1), dry: D(this.dry.gain, 0.05), lp: D(this.lp.frequency, 0.12), hp: D(this.hp.frequency, 0.1), rhythm: D(this.rhythm.gain, 0.05), bass: D(this.bass.gain, 0.08), hall: D(this.hallSend.gain, 0.2), hallTone: D(this.hallIn.frequency, 0.2), pad: D(this.pad.gain, 0.4), padLP: D(this.padLP.frequency, 0.4), gtr: D(this.gtr.gain, 0.25), ep: D(this.ep.gain, 0.3), lead: D(this.lead.gain, 0.25), rider: D(this.rider.gain, 0.15), trem: D(this.tremDepth.gain, 0.6), gtrSpring: D(this.gtrSpring.gain, 0.5), sfx: D(this.sfxOut.gain, 0.1), sfxLP: D(this.sfxLP.frequency, 0.08), tube: D(this.tubeSend.gain, 0.18), tubeMus: D(this.tubeMus.gain, 0.25), tubeRet: D(this.tubeRet.gain, 0.1) };
    this.top = top;
  }
  // rooms are plugged in when their impulses are cooked
  rooms() {
    const c = this.ctx, plug = (key, name, i, o) => { if (this[key]) return; const b = this.bank.get(name); if (!b) return; const v = c.createConvolver(); v.normalize = false; v.buffer = b; i.forEach((x) => x.connect(v)); v.connect(o); this[key] = v; };
    plug('hall', 'room/hall', [this.hallIn], this.hallRet); plug('spring', 'room/spring', [this.springIn], this.springRet); plug('tubeRoom', 'room/tube', [this.tubeSend, this.tubeMus], this.tubeRet);
  }

  // One voice: buffer (-> low-pass) -> gain (-> pan) -> bus. Frees itself. Returns a handle
  // whose damp(t, tc) lets go of the note.
  play(buf, bus, t, gain, rate = 1, o = NONE) {
    if (!buf) return null; const c = this.ctx, now = c.currentTime; if (t < now) t = now; const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.playbackRate.value = rate; if (o.loop) s.loop = true;
    if (o.attack) { g.gain.value = 0; /* a tape that begins in the middle must not slip a sample through before the first event */ g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(gain, t, o.attack / 3); } else g.gain.setValueAtTime(gain, t); // buffers begin and end at zero, so no click
    let q = null; if (o.lp && o.lp < 9000) { q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = o.lp; q.Q.value = 0.4; s.connect(q); q.connect(g); } else s.connect(g); let p = null; if (o.pan) { p = c.createStereoPanner ? c.createStereoPanner() : null; if (p) { p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); p.connect(bus); } } if (!p) g.connect(bus);
    if (o.bend) s.playbackRate.setValueCurveAtTime(o.bend, t, o.bendDur);
    s.start(t, o.offset || 0); this.voices++;
    const v = { s, g, t, gain, end: false, damp(at, tc) { if (this.end) return; this.end = true; const T = Math.max(at, this.t + 0.003, c.currentTime); g.gain.setTargetAtTime(0, T, tc); try { s.stop(T + tc * 7); } catch { /* already over */ } }, kill() { this.end = true; try { s.stop(0); } catch { /* fine */ } } }; // kill: only for a note that has not sounded yet
    s.onended = () => { this.voices--; s.disconnect(); q?.disconnect(); g.disconnect(); p?.disconnect(); v.end = true; };
    return v;
  }
}
const NONE = {};
