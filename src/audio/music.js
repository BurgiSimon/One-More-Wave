// THE BAND - reads the scores, listens to the rider, and plays.
// A lookahead clock plans one bar at a time in audio time; flow decides who is
// playing; the rider's own turns are the solo (see "the rider's voice").
// Out in the open the same tune goes on with fewer players: the beat comes and
// goes, the melody keeps to its quiet passages. A wave brings everybody back.
import { SCORES } from './scores.js';
import { band } from './bank.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + (b - a) * Math.random();
// relative loudness of each instrument, set by measuring stems
const LEVEL = { pad: 0.112, gtr: 0.18, nylon: 0.21, bass: 0.27, ep: 0.14, lead: 0.1, whistle: 0.06, rider: 0.16, shim: 0.07, haven: 0.09, deep: 0.13 };
const DRUM = { kick: 0.46, heart: 0.52, tap: 0.46, swirl: 0.2, shaker: 0.17, ride: 0.27, stick: 0.18, conga0: 0.3, conga1: 0.3 };
const DPAN = { tap: 0.08, swirl: -0.22, shaker: 0.32, ride: -0.34, stick: 0.24, conga0: -0.3, conga1: -0.12 };
// how each player sits against the beat, seconds. Laid back, shaker on top.
const FEEL = { kick: 0, heart: 0, tap: 0.011, swirl: -0.02, shaker: -0.004, ride: 0.002, stick: 0.006, conga0: 0.004, conga1: 0.004 };
const RIDER_LO = 60, RIDER_HI = 88, RING = 0.6, keep = (a, b) => (b.length >= 3 ? b : a);
// [bottom turns, top turns] in steps of the chord's ladder, four linked turns to a phrase
const PHRASES = {
  golden: [[[0, 1, 2, 1], [2, 3, 4, 0]], [[0, 1, 0, -1], [3, 2, 4, 1]], [[1, 0, 2, 0], [3, 2, 5, 2]]],     // open arches
  dusk: [[[1, 0, -1, -2], [3, 2, 1, 0]], [[-2, 0, -1, 0], [1, 3, 2, 1]], [[0, -1, 0, -2], [2, 4, 1, 1]]],   // sighs: every phrase falls
  night: [[[-1, -1, 0, -2], [2, 4, 3, 2]], [[0, -2, 0, -2], [4, 3, 5, 4]], [[-2, -1, -2, -1], [3, 2, 3, 5]]], // wide leaps, much left open
  dawn: [[[-1, 0, 1, 2], [1, 2, 3, 4]], [[0, 2, 1, 3], [1, 3, 2, 4]], [[2, 1, 0, 1], [4, 3, 2, 3]]],         // rising steps
  noon: [[[0, 2, 0, 2], [2, 0, 2, 4]], [[0, 0, 1, 1], [3, 3, 2, 2]], [[2, 0, 1, -1], [3, 1, 2, 0]]],        // rocking and repeated notes
};
const HOME = { golden: 71, dusk: 70, night: 74, dawn: 69, noon: 73 }; // where the voice sits (B4, Bb4, D5, A4, C#5)
// what is played on coming within reach of somewhere: steps of the ladder, and how far apart
const ARRIVE = { island: [[0, 2, 1, 4], 2], stacks: [[4, 2, 3, 0], 2], arch: [[0, 2, 4, 6], 2], reef: [[5, 4, 2, 4], 1], bank: [[0, 1, 2, 4], 1], deep: [[-3, -1, 0], 4] };

export class Music {
  constructor(mix, bank, log = null) {
    this.mix = mix; this.bank = bank; this.log = log; this.on = false; this.score = null; this.next = null; this.level = 0;
    this.plan = []; this.ev = []; this.pads = []; this.strings = [null, null, null, null, null, null]; this.bassV = null; this.leadV = null; this.shim = [];
    this.form = 0; this.bar = 0; this.barT = 0; this.count = 0; this.sec = null; this.tier = { bass: 0, drums: 0, gtr: 0, comp: 0 }; this.sincelead = 0;
    this.air = false; this.inTube = false; this.under = false; this.calm = false; this.title = false; this.gate = 1; this.reopen = 0;
    this.at = 0; this.turns = 0; this.half = 0; this.lastSing = -9; this.lastV = null; this.lastAt = -9; this.lastSlot = -9; this.busy = 0; this.sung = [];
    this.sea = 0; this.bloom = 0; this.hurry = false; this.lay = { haven: [], deep: [] }; this.around = { haven: 0, deep: 0 };
  }

  // ------------------------------------------------------------ housekeeping
  setMood(name) { const s = SCORES[name] || SCORES.golden; if (s === this.want) return; this.want = s; this.bank.want(band(s)); }
  _ready(s) { return this.bank.has(band(s).slice(0, 5 + 14)); } // pads and the arpeggio instrument are enough to begin
  start(t) { if (this.on || !this.want || !this._ready(this.want)) return false; this.on = true; this.score = this.want; this.barT = t; this.form = 0; this.bar = 0; this.sec = null; this.level = 0; this.visits = { [this.want.name]: 0 }; return true; }
  chordAt(t) { const P = this.plan; for (let i = P.length - 1; i >= 0; i--) if (t >= P[i].t0 - 0.001) return P[i]; return P[0] || null; }
  get beat() { return this.score ? 60 / this.score.bpm : 0.7; }

  // Called often. Plans whole bars a little ahead, then hands events to the
  // audio clock when they come within reach. Late events are dropped, not
  // bunched up, so a frozen frame costs a note, never a pile of notes.
  pump(now, look) {
    if (!this.on) return; if (this.barT < now - 1.5) { this.barT = now + 0.1; this.ev.length = 0; } // woke from a long sleep
    while (this.barT < now + Math.max(0.7, look + 0.25)) { const T = this.barT; try { this._planBar(); } finally { if (this.barT <= T) { this.barT = T + 240 / this.score.bpm; this.bar++; } } } // whatever goes wrong in a bar, the next one still comes
    const E = this.ev; let n = 0; while (n < E.length && E[n].t < now + look) { const e = E[n++]; if (e.t > now - (e.k === 'drum' ? 0.025 : 0.07) || e.k === 'pad') this._fire(e); } if (n) E.splice(0, n);
  }

  // ---------------------------------------------------------------- arranging
  _planBar() {
    if (!this.sec || this.bar >= this.sec.bars.length) this._nextSection(); else if (this.bar === 4 && this.want !== this.score && this.sec.name !== 'intro' && this._ready(this.want)) this._nextSection();
    const S = this.score, sec = this.sec, b = this.bar, sp = 60 / S.bpm / 4, T = this.barT, chords = sec.bars[b], t = (st) => T + (st + (st % 2 ? (S.swing - 0.5) * 2 : 0)) * sp;
    // who is playing: flow opens the door, the form decides when to breathe
    if (b % 2 === 0 || this.hurry) { this.hurry = false; this._orchestrate(sec, b); }
    const W = this.tier, last = b === sec.bars.length - 1, half = 16 / chords.length; this.count++;
    chords.forEach((c, i) => { const t0 = T + i * half * sp; this.plan.push({ t0, bar: T, sp, swing: S.swing, c, S, next: chords[i + 1] || sec.bars[b + 1]?.[0] || null }); this._add('pad', t0 - 0.06, { c, hard: b === 0 && i === 0 && this.turning }); });
    this.turning = false; while (this.plan.length > 10) this.plan.shift();
    const chord = (st) => chords[chords.length > 1 && st >= 8 ? 1 : 0], nextC = sec.bars[b + 1]?.[0] || chords[0];
    // guitar: a pattern is kept for two bars, then answered
    const fill = W.gtr >= 1 && sec.fill[b]; const set = S.gtr[['sparse', 'mid', 'rich'][W.gtr]], pat = set[((b >> 1) + Math.max(0, this.form)) % set.length];
    if (sec.name === 'intro') { if (b === 0) this._add('gtr', t(8), { c: chords[0], s: [0, 2, 3, 4], v: 0.4, spread: 0.05 }); } // after the old key has rung out
    else for (const e of pat) { if (fill && e.step >= fill[0].step) break; if (W.gtr === 0 && b % 2 && e.step === 0) continue; this._add('gtr', t(e.step) + 0.004, { c: chord(e.step), s: e.s, v: e.v, spread: 0.014 }); }
    if (fill) for (const e of fill) this._add('gfill', t(e.step) + 0.006, { m: e.m, v: e.v });
    // bass
    if (W.bass && !(sec.name === 'intro' && b === 0)) { const bp = S.bass[W.bass > 1 ? 'full' : 'soft'], p = bp[(b + Math.max(0, this.form)) % bp.length]; for (const e of p) { if (last && this.want !== S && e.t === 'A') continue; const c = chord(e.step); if (chords.length > 1 && e.step > 0 && e.step < 8) continue; this._add('bass', t(e.step) + 0.006, { m: this._bassNote(e.t, c, nextC), d: e.dur * sp, v: e.v }); } if (chords.length > 1) this._add('bass', t(8) + 0.006, { m: chords[1].b, d: 5 * sp, v: 0.8 }); }
    // electric piano
    if (W.comp && !(S.lead === 'ep' && this.leading)) for (const e of S.comp[(b >> 1) % S.comp.length]) this._add('comp', t(e.step) + 0.008, { c: chord(e.step), d: e.dur * sp, v: e.v });
    // drums
    if (W.drums) { const isFill = last && W.drums > 1, D = S.drums[isFill ? 'fill' : W.drums > 2 ? 'b' : 'a']; for (const e of D) { if (W.drums === 1 && !(e.drum === 'shaker' || e.drum === 'swirl' || e.drum === 'heart')) continue; this._add('drum', t(e.step) + FEEL[e.drum], { d: e.drum, v: e.v * (W.drums === 1 ? 0.75 : 1) }); } if (b === 0 && W.drums > 2) this._add('drum', T, { d: 'crash', v: 0.5 }); }
    // the written melody, only on the passes that call for it
    if (this.leading) { const L = sec.lead; for (let i = 0; i < L.length; i++) if (L[i].bar === b) this.sung.push({ t: t(L[i].step), d: L[i].dur * sp, m: L[i].m }), this._add('lead', t(L[i].step) + 0.01, { m: L[i].m, d: L[i].dur * sp, from: L[i].slide ? -2 : i && L[i - 1].bar === b && L[i - 1].step + L[i - 1].dur >= L[i].step ? L[i - 1].m - L[i].m : 0, last: !L[i + 1] || L[i + 1].bar * 16 + L[i + 1].step > b * 16 + L[i].step + L[i].dur }); }
    this._add('pulse', T, { v: 1 }); this._add('pulse', t(2) + 0.03, { v: 0.55 }); this._add('pulse', t(8), { v: 0.9 }); this._add('pulse', t(10) + 0.03, { v: 0.5 });
    // cymbal breathing into the next section, a buoy somewhere out there
    if (last && !this.calm && (this.level > 0.3 || this.want !== S)) this._add('swell', T + 16 * sp - 2.24, { v: this.want !== S ? 0.6 : 0.32 });
    if ((S.name === 'night' || S.name === 'dusk') && this.count % 7 === 3) this._add('buoy', t(6), { m: chords[0].b + 24, v: 0.5 });
    this.ev.sort((a, z) => a.t - z.t); this.barT = T + 16 * sp; this.bar++;
  }
  _nextSection() {
    const S = this.score; this.bar = 0;
    if (this.want !== S && this._ready(this.want)) { this.score = this.want; const v = this.visits, n = this.score.name; v[n] = (v[n] ?? -1) + 1; this.form = v[n] * 3 - 1; /* each time the hour comes round, the tune picks up further along */ this.sec = this.score.sections.intro; this.turning = true; this.leading = false; this.log?.({ k: 'section', t: this.barT, name: this.score.name + ' intro' }); return; }
    this.form = this.sec ? this.form + 1 : 0; const name = S.form[this.form % S.form.length]; this.sec = S.sections[name]; this.passes = (this.passes || 0) + 1;
    // melody on roughly two sections in three once things flow; B always sings
    this.leading = !this.calm && (this.level > 0.30 ? name === 'B' || name === 'C' || this.sincelead > 0 : this.sea > 0.6 && this.level > 0.1 && name === 'C'); this.sincelead = this.leading && name !== 'C' ? 0 : this.sincelead + 1;
    this.log?.({ k: 'section', t: this.barT, name: S.name + ' ' + name, lead: this.leading, level: this.level });
  }
  _orchestrate(sec, b) {
    const L = this.level, W = this.tier, n = sec.name, up = (x, on) => L > (x ? on - 0.07 : on);
    if (this.calm || n === 'intro') { W.bass = n === 'intro' && !this.calm && L > 0.4 ? 1 : 0; W.drums = 0; W.gtr = 0; W.comp = 0; return; }
    const quiet = n === 'C'; // the section where everybody listens
    W.bass = up(W.bass, 0.09) ? (up(W.bass > 1, 0.30) && !quiet ? 2 : 1) : 0;
    W.drums = up(W.drums, 0.13) ? (quiet ? 1 : up(W.drums > 1, 0.22) ? (up(W.drums > 2, 0.48) && (n === 'B' || b >= 4 || this.passes % 3 === 0) ? 3 : 2) : 1) : 0;
    if (n === 'A' && this.passes % 5 === 4 && b < 4 && W.drums > 1) W.drums = 1; // let one verse in five breathe before the beat
    W.gtr = up(W.gtr, 0.15) ? (up(W.gtr > 1, 0.45) && !quiet ? 2 : 1) : 0; W.comp = up(W.comp, 0.32) && !(quiet && b < 4) ? 1 : 0;
    if (this.sea > 0.5) { W.drums = quiet || this.passes % 2 ? 0 : Math.min(W.drums, 1); if (quiet && b < 4) W.bass = 0; } // adrift: the beat comes and goes like the swell
  }
  _bassNote(tok, c, nx) {
    const r = c.b; if (tok === 'R') return r; if (tok === 'O') return r + 12; if (tok === 'F') { const has = (i) => c.l.includes((r + i) % 12) || c.p.some((p) => p % 12 === (r + i) % 12), i = has(7) ? 7 : 5; return r + i > 47 ? r + i - 12 : r + i; }
    // approach: step into the next root from the scale tone beside it
    const n = nx.b, sc = this.score.scale, from = n > r ? -1 : 1; for (let k = 1; k <= 2; k++) if (sc.includes((n + from * k + 120) % 12)) return n === r ? r + (r + 7 > 47 ? -5 : 7) : n + from * k; return n;
  }
  _add(k, t, d) { d.k = k; d.t = t; d.S = this.score; // events remember who wrote them, so a change of tune never swaps instruments mid-bar
    this.ev.push(d); }

  // ------------------------------------------------------------------ playing
  _fire(e) {
    const M = this.mix, S = e.S, B = this.bank; let n;
    switch (e.k) {
      case 'pad': return this._pads(e);
      case 'gtr': { const inst = S.arp; let k = 0; for (const s of e.s) { const m = e.c.g[s], t = e.t + k++ * e.spread + rnd(-0.004, 0.004); n = B.note('inst/' + inst, m); if (!n) return; this.strings[s]?.damp(t, 0.05); this.strings[s] = M.play(n.b, M.gtr, t, LEVEL[inst] * e.v * rnd(0.88, 1.08) * (s === 0 ? 1.1 : 1), n.rate * rnd(0.9992, 1.0008), { pan: (s - 2.5) * 0.09 }); this.log?.({ k: 'gtr', t, m }); } return; }
      case 'gfill': { let k = 0; for (const m of e.m) { n = B.note('inst/' + S.arp, m); if (!n) return; const t = e.t + k * 0.012, i = 3 + k++; this.strings[i]?.damp(t, 0.045); this.strings[i] = M.play(n.b, M.gtr, t, LEVEL[S.arp] * e.v * 1.15, n.rate, { pan: 0.12 * k }); this.log?.({ k: 'gtr', t, m }); } return; }
      case 'bass': { n = B.note('inst/bass', e.m); if (!n) return; this.bassV?.damp(e.t - 0.012, 0.025); const v = this.bassV = M.play(n.b, M.bass, e.t, LEVEL.bass * e.v, n.rate); v?.damp(e.t + e.d, 0.07); if (v) v.end = false; this.log?.({ k: 'bass', t: e.t, m: e.m }); return; }
      case 'comp': { const P = e.c.p; for (let i = Math.max(1, P.length - 4); i < P.length; i++) { n = B.note('inst/ep', P[i]); if (!n) return; const v = M.play(n.b, M.ep, e.t + i * 0.007 + rnd(0, 0.005), LEVEL.ep * e.v * rnd(0.9, 1.05), n.rate, { pan: 0.14 * (i - 3) }); v?.damp(e.t + e.d, 0.12); } return; }
      case 'voice': return this._voice(e);
      case 'lead': return this._lead(e);
      case 'drum': return this._drum(e.d, e.t, e.v);
      case 'pulse': return void (this.inTube && !this.calm && M.play(B.get('drum/heart') || B.get('drum/kick'), M.sfx, e.t, 0.2 * e.v, 0.92)); // your own heart, only audible inside the wave
      case 'swell': return void M.play(B.get('drum/swell'), M.drums, e.t, e.v * 0.3 * (this.gate ? 1 : 0.6), 1, { pan: -0.2 });
      case 'buoy': return void M.play(B.get('drum/buoy'), M.shim, e.t, e.v * 0.05, 2 ** ((e.m - 69) / 12), { pan: rnd(-0.7, 0.7) });
    }
  }
  _drum(d, t, v) { const id = d.startsWith('conga') ? 'conga/' + d[5] : d === 'crash' ? 'crash' : d, b = d === 'crash' || d.startsWith('conga') ? this.bank.get('drum/' + id) : this.bank.any('drum/' + d); if (!b) return; this.mix.play(b, this.mix.drums, t + rnd(-0.004, 0.004), (DRUM[d] || 0.12) * v * rnd(0.86, 1.08), rnd(0.985, 1.015), { pan: DPAN[d] || 0 }); this.log?.({ k: 'drum', d, t }); }
  // pads: voices that are common to both chords simply stay, the others move
  _pads(e) {
    const M = this.mix, S = e.S, id = 'pad/' + S.pad, keep = [], P = e.c.p, hard = e.hard; const t = e.t + (hard ? 60 / S.bpm : 0);
    for (const h of this.pads) { if (!hard && h.id === id && P.includes(h.m)) keep.push(h); else h.v.damp(hard ? e.t : t + 0.1, hard ? 0.26 : 0.5); }
    if (hard) { this.strings.forEach((s) => s?.damp(e.t, 0.16)); this.leadV?.damp(e.t, 0.12); }
    P.forEach((m, i) => { if (keep.some((h) => h.m === m)) return; const n = this.bank.note(id, m); if (!n) return; const v = M.play(n.b, M.pad, t, LEVEL.pad * (i === 0 ? 0.8 : i === P.length - 1 ? 1.05 : 0.9), n.rate, { loop: true, attack: hard || this.count < 2 ? 2.2 : 1.1, offset: rnd(0, 2.5) }); if (v) keep.push({ m, id, v }); this.log?.({ k: 'pad', t, m }); });
    this.pads = keep; this._layers(e.c, S, t, hard ? e.t : 0);
  }
  // Two more players who only come in where there is something to come in for: a
  // choir close to places, bows under deep water. They follow the changes like the pads.
  _layers(c, S, t, cut = 0) {
    const r = c.b < 36 ? c.b + 12 : c.b, top = c.p.slice(-3); this._hold('haven', S.pad === 'air' ? 'pad/warm' : 'pad/air', [top[1], top[2], top[0] + 12], LEVEL.haven, t, cut); this._hold('deep', 'pad/deep', [r, r + (c.l.includes((r + 7) % 12) ? 7 : 12)], LEVEL.deep, t, cut);
  }
  _hold(bus, id, notes, level, t, cut) {
    const stay = [], on = this.around[bus] > 0.03 && !this.calm; for (const h of this.lay[bus]) if (on && !cut && h.id === id && notes.includes(h.m)) stay.push(h); else h.v.damp(cut || t + 0.1, cut ? 0.3 : 0.7);
    if (on) for (const m of notes) { if (stay.some((h) => h.m === m)) continue; const n = this.bank.note(id, m), v = n && this.mix.play(n.b, this.mix[bus], t, level, n.rate, { loop: true, attack: 2.4, offset: rnd(0, 2.5) }); if (v) stay.push({ m, id, v }); }
    this.lay[bus] = stay;
  }
  // singing lead: glides, late vibrato, breath between phrases
  _lead(e) {
    const S = e.S, id = S.lead, n = this.bank.note('inst/' + id, e.m); if (!n) return; const M = this.mix, sings = id === 'slide' || id === 'whistle', dur = e.d + (e.last ? 0.5 : 0.02); let o = { pan: -0.12 };
    if (sings) { const N = 96, c = new Float32Array(N), D = Math.min(dur + 0.6, 3.2), gl = id === 'slide' ? 0.085 : 0.045, from = clamp(e.from, -5, 5); for (let i = 0; i < N; i++) { const x = i / (N - 1) * D, vib = clamp((x - 0.28) / 0.5, 0, 1) * (id === 'slide' ? 0.16 : 0.2) * Math.sin(x * 2 * Math.PI * (id === 'slide' ? 4.7 : 5.1)); c[i] = n.rate * 2 ** ((from * Math.exp(-x / gl) + vib) / 12); } o = { pan: -0.12, bend: c, bendDur: D }; }
    this.leadV?.damp(e.t, 0.05); const g = id === 'whistle' ? LEVEL.whistle : id === 'ep' ? LEVEL.ep * 1.05 : id === 'gtr' ? LEVEL.gtr * 0.62 : LEVEL.lead; this.leadV = M.play(n.b, M.lead, e.t, g * rnd(0.92, 1.05), n.rate, o); this.leadV?.damp(e.t + dur, e.last ? 0.22 : 0.09); if (this.leadV) this.leadV.end = false; this.log?.({ k: 'lead', t: e.t, m: e.m });
  }

  // -------------------------------------------------------- the rider's voice
  // Every turn is a note. It lands on the next 16th if that is close enough to
  // still feel instant, takes its pitch from the chord sounding *then*, and
  // follows a slow arc so a run of linked turns climbs and falls like a tune.
  slot(now) { const p = this.chordAt(now); if (!p) return now; const r = (now - p.bar) / p.sp, k0 = Math.floor(r) - 1; for (let k = k0; k < k0 + 5; k++) { const g = p.bar + (k + (((k % 2) + 2) % 2 ? (p.swing - 0.5) * 2 : 0)) * p.sp; if (g >= now + 0.004) return g - now <= 0.12 ? g : now + 0.004; } return now; }
  // Notes ring on, so within RING of a change only what also fits the next chord
  // is offered, and nothing a semitone from the written melody while it sings.
  ladder(t) {
    const p = this.chordAt(t); if (!p) return []; const P = this.plan, nx = P[P.indexOf(p) + 1], left = nx ? nx.t0 - t : 9, c = left < 0.09 ? nx.c : p.c; let pcs = c.l;
    const rub = (n, m) => { const d = (n - m + 120) % 12; return d === 1 || d === 11; }; this._root = c.b % 12;
    if (left >= 0.09 && left < RING && nx.c !== c) pcs = keep(pcs, pcs.filter((n) => !nx.c.p.some((m) => rub(n, m)) && !nx.c.g.some((m) => rub(n, m))));
    if (this.leading) { const M = this.sung = this.sung.filter((e) => e.t + e.d > t - 0.3); pcs = keep(pcs, pcs.filter((n) => !M.some((e) => e.t < t + RING && rub(n, e.m)))); }
    const o = []; for (let m = RIDER_LO; m <= RIDER_HI; m++) if (pcs.includes(m % 12)) o.push(m); return o;
  }
  _near(L, m) { let b = 0; for (let i = 1; i < L.length; i++) if (Math.abs(L[i] - m) < Math.abs(L[b] - m)) b = i; return b; }
  sing(m, t, v, long = 1) {
    if (!Number.isFinite(m)) return null; const id = 'inst/' + (this.chordAt(t)?.S || this.score).rider, n = this.bank.note(id, m); if (!n || this.calm) return null; this.lastSing = t; const x = this.mix.play(n.b, this.mix.rider, t, LEVEL.rider * v, n.rate, { pan: clamp((m - 74.5) * 0.022, -0.35, 0.35) }); if (long < 1) x?.damp(t + 0.25, 0.2); this.log?.({ k: 'rider', t, m }); return x;
  }
  _base(L) { return this._near(L, HOME[this.score?.name] || 71); } // home
  get _P() { return PHRASES[this.score?.name] || PHRASES.golden; }
  // Linked turns play a phrase: bottom turns take the lower line, turns off the
  // top the upper one, so they interlock into an arch that ends where it began.
  // Same shape over every chord - that is what makes it a tune and not a scale.
  turn(now, up, v) {
    if (!this.on || this.calm) return; if (now - this.lastSing > 5) this.turns = 0; const F = this._P, P = F[(this.turns >> 2) % F.length]; if (up) this.half = this.turns++ % 4; this._put(now, P[up ? 0 : 1][this.half], v);
  }
  // off the lip: takes the place of the turn that led into it, with a harmony when it is a big one
  accent(now, power) { if (!this.on || this.calm) return; if (this.lastV && !this.lastV.end && now - this.lastAt < 0.18 && this.lastSlot > now - 0.02) { if (this.lastSlot > now) this.lastV.kill(); else this.lastV.damp(now, 0.005); this.lastSlot = -9; } const F = this._P, P = F[(Math.max(0, this.turns - 1) >> 2) % F.length]; this._put(now, P[1][this.half] + 1, 0.55 + 0.4 * power, power > 0.7 ? -2 : 0); }
  step(now, d, v) { if (this.on && !this.calm) this._put(now, (this.at || 0) + d, v); } // relative to the last note
  _put(now, k, v, harmony = 0) {
    let t = this.slot(now); if (t < this.busy && v < 0.6) return; // a flourish has the floor
    const L = this.ladder(t); if (!L.length) return; if (t - this.lastSlot < 0.03) t += this.beat / 4; // never two at once: answer on the next 16th
    let i = clamp(this._base(L) + k, 0, L.length - 1); while (i > 2 && L[i] > 85) i -= 2; this.at = i - this._base(L); this.lastSlot = t; this.lastAt = now; this.lastV = this.sing(L[i], t, v); if (harmony && L[i + harmony]) this.sing(L[i + harmony], t + 0.012, v * 0.5);
  }
  // something swims or flies into view: a few notes from far off, in the hall more than in the room
  sighting(now, kind, pan = -0.35) {
    const F = { pelicans: [[2, 3, 4, 3, 5], 2, 0.5], fish: [[5, 6, 5, 6], 1, 0.35], turtle: [[2, 1, 0], 4, 0.5], dolphins: [[1, 3, 2, 5], 1, 0.6], burst: [[-2, 0, 1, 3, 5], 2, 0.6], flyingfish: [[4, 5, 6], 1, 0.35], whale: [[-4, -3], 6, 0.9], shearwaters: [[4, 3, 2, 3], 2, 0.4], flock: [[4, 5, 4, 6], 1, 0.4], sail: [[2, 4], 4, 0.5], fisher: [[2, 1], 4, 0.5],
      'hello whale': [[-4, -2, 0], 4, 0.9], 'hello fluke': [[0, -2, -4], 6, 0.8], 'hello dolphins': [[2, 4, 3, 5], 1, 0.7], 'hello boat': [[2, 4, 4, 2], 2, 0.6] }[kind];   // and when they notice you, an answer
    if (!F || !this.on || this.calm) return; const p = this.chordAt(now); if (!p) return; const [shape, gap, v] = F, t0 = this.slot(now) + 2 * p.sp;
    shape.forEach((d, k) => { const t = t0 + k * gap * p.sp, L = this.ladder(t), m = L[clamp(this._base(L) + d, 0, L.length - 1)], n = this.bank.note('inst/' + this.score.rider, m); if (n) this.mix.play(n.b, this.mix.shim, t, LEVEL.rider * v * 0.8, n.rate, { pan }); this.log?.({ k: 'far', t, m }); });
  }
  // the last sliver of sun turns green: once an evening the choir opens for two seconds
  glow(now) {
    if (!this.on || this.calm) return; const p = this.chordAt(now); if (!p) return; for (const m of p.c.p.slice(-3)) { const n = this.bank.note('pad/air', m + 12); if (!n) continue; const v = this.mix.play(n.b, this.mix.shim, now, LEVEL.shim * 1.5, n.rate, { loop: true, attack: 0.9, offset: rnd(0, 2) }); v?.damp(now + 2.6, 1.1); }
    this.flourish(now, [0, 2, 4, 5, 7], 0.6, 2);
  }
  // somewhere comes within reach: a few notes of its own, and the choir behind them (see _layers)
  arrive(now, kind) { if (!this.on || this.calm) return; const [shape, gap] = ARRIVE[kind] || ARRIVE.island; this.flourish(now, shape, 0.5, gap); const p = this.chordAt(now); if (p) this._layers(p.c, p.S, now); }
  // a wave takes you: a step up on the next eighth, the whole band leans in with the bar, and the pads open
  caught(now) {
    if (!this.on || this.calm) return; const p = this.chordAt(now); if (!p) return; this.bloom = 1; this.hurry = true; this.flourish(now, [-2, 0, 1, 3], 0.46, 1); const e8 = p.sp * 2, T = p.bar + Math.ceil((now + 0.05 - p.bar) / e8) * e8, n = this.bank.note('inst/bass', p.c.b);
    if (n && T < p.bar + 14 * p.sp) { this.bassV?.damp(T - 0.012, 0.025); this.bassV = this.mix.play(n.b, this.mix.bass, T, LEVEL.bass * 0.7, n.rate); } this.mix.play(this.bank.get('drum/crash'), this.mix.rhythm, T, 0.05, 0.98, { pan: -0.2 }); this.log?.({ k: 'caught', t: T });
  }
  // a named move gets a little figure that ends at home
  flourish(now, shape, v, gap = 1) {
    if (!this.on || this.calm) return; const p = this.chordAt(now); if (!p) return; const step = p.sp * gap; let t0 = this.slot(now) + p.sp * 2; if (t0 < this.busy) return;     shape.forEach((d, k) => this._add('voice', t0 + k * step + (k % 2 && gap === 1 ? (p.swing - 0.5) * 2 * p.sp : 0), { d, v, i: k, n: shape.length, top: Math.max(...shape) })); this.ev.sort((a, z) => a.t - z.t); this.busy = t0 + shape.length * step;
  }
  _voice(e) { const { d, v, i: k, n } = e, tk = Math.max(e.t, this.mix.ctx.currentTime), L = this.ladder(tk); if (!L.length) return; let i = clamp(clamp(this._base(L), 0, Math.max(1, L.length - 2 - e.top)) + d, 0, L.length - 1); if (k === n - 1) { for (const o of [0, 1, -1, 2]) { const q = L[i + o]; if (q !== undefined && [0, 7, 4, 3].includes((q - this._root + 120) % 12)) { i += o; break; } } if (v > 0.68 && L[i - 3] !== undefined) this.sing(L[i - 3], tk + 0.012, v * 0.4); } this.sing(L[i], tk + rnd(0, 0.005), v * (0.55 + 0.45 * (k + 1) / n)); }

  // ----------------------------------------------------------- big gestures
  launch(now) { // the floor drops away: no beat, no bass, just air and a held chord
    this.air = true; this.gate = 0; this.reopen = -1; const p = this.chordAt(now); if (!p) return; const c = p.c; for (const h of this.shim) h.damp(now, 0.3); this.shim = [];
    for (const m of c.p.slice(-3)) { const n = this.bank.note('pad/air', m + 12); if (n) { const v = this.mix.play(n.b, this.mix.shim, now, LEVEL.shim, n.rate, { loop: true, attack: 1.3, offset: rnd(0, 2) }); if (v) this.shim.push(v); } }
    this.at = 1; if (now - this.lastSing > 0.45) this.step(now, 1, 0.5);
  }
  land(now, big) { // and comes back exactly on the beat
    this.air = false; for (const h of this.shim) h.damp(now + 0.05, 0.5); this.shim = []; const p = this.chordAt(now); if (!p) return; this._comeBack(now, p, big);
    const L = this.ladder(now); if (L.length && !this.calm) { const t = this.slot(now); let i = 0; while (i < L.length - 1 && ![0, 7].includes((L[i] - this._root + 120) % 12)) i++; this.sing(L[i], t, 0.5 + 0.35 * big); if (L[i + 3]) this.sing(L[i + 3], t + 0.014, 0.4 + 0.2 * big); this.at = 0; this.turns = 0; this.lastSlot = t; }
  }
  _comeBack(now, p, big) {
    const e8 = p.sp * 2, k = Math.ceil((now + 0.03 - p.bar) / e8), T = p.bar + k * e8; this.gate = 1; this.reopen = T;
    if (this.tier.drums > 1 || (this.tier.drums && big > 0.5)) { const kick = this.score.kit === 'heart' ? 'heart' : 'kick', b = this.bank.get('drum/' + kick); this.mix.play(b, this.mix.rhythm, T, DRUM[kick] * (0.7 + 0.3 * big)); this.mix.play(this.bank.get('drum/crash'), this.mix.rhythm, T, 0.05 + 0.09 * big, rnd(0.97, 1.03), { pan: 0.2 }); this.log?.({ k: 'drum', d: 'return', t: T }); }
  }
  dunk() { this.under = true; this.air = false; this.gate = 0; this.reopen = -1; for (const h of this.shim) h.damp(0, 0.2); this.shim = []; }
  surface(now) { this.under = false; const p = this.chordAt(now); if (p) this._comeBack(now, p, 0.4); }

  // slow things that move every frame
  update(now, st) {
    const d = this.mix.d, S = this.score; this.level = st.level; if (!S) return; const L = st.level, q = st.calm;
    if (q && !this.calm) { this.ev = this.ev.filter((e) => e.k === 'pad'); } this.calm = q; if (st.sea > 0.5 !== this.sea > 0.5) this.hurry = true; this.sea = st.sea || 0; this.around.haven = st.haven || 0; this.around.deep = st.deep || 0; this.bloom = Math.max(0, this.bloom - (st.dt || 0.016) / 3.5); const open = (1 + 0.6 * this.bloom) * (1 - 0.3 * (st.omen || 0)); // before a wave the band holds its breath a little
    // the beat gate: closes the instant you leave the water, opens on the grid
    if (this.gate && this.reopen > 0 && !q) { if (now + 0.05 >= this.reopen) { const T = Math.max(now, this.reopen - 0.006); d.rhythm.p.setTargetAtTime(1, T, 0.004); d.rhythm.v = 1; this.reopen = 0; } }
    else if (this.reopen === 0 && this.gate && !q) d.rhythm.to(1 - 0.82 * st.tube, now, 0.2); else if (!this.gate || q) d.rhythm.to(0, now, q ? 0.4 : 0.045);
    const lift = this.air ? 1 : 0, slowLfo = 0.5 + 0.5 * Math.sin(now * 0.38), T = this.mix.top;
    d.hp.to(lift ? 230 + 190 * st.airUp : 24, now, lift ? 0.18 : 0.03); const slo = q ? 0 : (st.slow || 0); d.lp.to(q ? 1700 : (T + (780 - T) * Math.min(1, st.tube * 1.25)) * (2300 / T) ** slo, now, st.tube > 0.1 ? 0.22 : 0.09);
    d.haven.to(q ? 0 : this.around.haven, now); d.deep.to(q ? 0 : this.around.deep, now);
    d.hall.to((0.34 + 0.08 * this.sea + 0.1 * lift + 0.16 * slo + 0.22 * st.tube) * (q ? 1.3 : 1), now); d.hallTone.to(5200 - 3300 * st.tube, now); d.tubeMus.to(0.22 * st.tube, now);
    // in the barrel the whole band breathes once every two beats, like a pulse
    st.pulse = 1; if (st.tube > 0.2) { const ph = (((now - this.barT) / this.beat / 2) % 1 + 1) % 1; st.pulse = 1 - 0.55 * st.tube * (0.5 - 0.5 * Math.cos(ph * 2 * Math.PI)); } d.dry.to((1 - 0.48 * st.tube) * (1 - 0.42 * lift), now, 0.06);
    const sing = Math.max(0, 1 - (now - this.lastSing) / 1.6); // everyone leaves room for the rider
    d.padLP.to((900 + 1100 * L + 500 * slowLfo + (S.pad === 'air' ? 700 : 0)) * (1 + 0.7 * lift) * open, now); d.pad.to((q ? 0.8 : 1.25 - 0.45 * L) * (1 - 0.3 * lift), now, 0.15); d.gtr.to(q ? 0.25 : (1 - 0.12 * sing) * (1 - 0.6 * lift) * (1 - 0.14 * this.sea), now, 0.12); d.ep.to(q ? 0 : (1 - 0.2 * sing) * (1 - 0.7 * lift), now, 0.1); d.lead.to(q || this.under ? 0 : (1 - 0.38 * sing) * (1 - 0.5 * st.tube) * (1 - 0.35 * lift), now); d.rider.to(q ? 0 : st.title ? 0.55 : 1, now);
    d.trem.to(S.trem, now); d.gtrSpring.to(S.spring, now);
  }
}
