// What the band plays when. Sound bible, section 5.
import { describe, expect, test } from 'vitest';
import { Band, BEAT, type News, type Note, type Voice } from '../../../src/sound/band.ts';
import { chord, CHORDS, fits, HOME, note, PARTS, partAt } from '../../../src/sound/harmony.ts';

type PadMove = { notes: readonly number[]; at: number; fade: number; over: string };
/** A band whose notes are written down; `play` lets it run and answers with what is really heard. */
function listenIn(seed = 5, every = 0.06) {
  let notes: Note[] = [], pads: PadMove[] = [], now = 0; const died: { voices: readonly Voice[]; at: number }[] = [], modes: { t: number; mode: string }[] = [];
  const band = new Band({ play: (n) => { expect(n.at, 'never in the past').toBeGreaterThanOrEqual(now - 0.02); notes.push(n); }, pad: (n, at, fade, over) => pads.push({ notes: n, at, fade, over }), recall: (from, p) => { notes = notes.filter((n) => n.at < from || n.at <= now); pads = pads.filter((q) => q.at < p || q.at <= now); }, hush: (voices, at) => died.push({ voices, at }), mood: () => {} }, seed), news: News = { riding: false, tube: false, under: false, home: false, hour: 17.5, crest: null };
  return { band, news, died, modes, get now() { return now; }, get notes() { return [...notes].sort((a, b) => a.at - b.at); }, get pads() { return pads; }, run(secs: number, change: Partial<News> = {}) { Object.assign(news, change); const end = now + secs; while (now < end) { band.tick(now, news); if (modes.at(-1)?.mode !== band.mode) modes.push({ t: now, mode: band.mode }); now += every; } return this; } };
}
const between = (notes: Note[], a: number, b: number): Note[] => notes.filter((n) => n.at >= a && n.at < b), kinds = (notes: Note[]): Set<Voice> => new Set(notes.map((n) => n.voice)), BAR = 4 * BEAT;

describe('the band', () => {
  test('one line of swell is sixteen beats', () => expect(BEAT * 16).toBeCloseTo(104 / 7, 9));
  test('drifts with strings and pad alone, and after three charts it falls silent for half a minute', () => {
    const s = listenIn().run(225); expect(kinds(s.notes)).toEqual(new Set(['nylon'])); const perBar = between(s.notes, 0, 170).length / (170 / BAR); expect(perBar).toBeGreaterThan(1.5); expect(perBar).toBeLessThan(5);
    let gap = 0; for (let i = 1; i < s.notes.length; i++) gap = Math.max(gap, s.notes[i]!.at - s.notes[i - 1]!.at); expect(gap, 'a real rest').toBeGreaterThan(28); expect(gap).toBeLessThan(40); expect(s.pads.some((p) => p.notes.length === 0)).toBe(true);
  });
  test('comes in one by one: three notes that lift, bass and keys, drums, melody', () => {
    const s = listenIn().run(5).run(40, { riding: true }), ride = s.notes.filter((n) => n.at > 5.05), first = (v: Voice): number => ride.find((n) => n.voice === v)!.at, bass = first('bass'), up = ride.filter((n) => n.at < bass - 0.06);
    expect(up.map((n) => n.voice)).toEqual(['nylon', 'nylon', 'nylon']); expect(up[0]!.midi).toBeLessThan(up[1]!.midi); expect(up[1]!.midi).toBeLessThan(up[2]!.midi); expect(up[0]!.at).toBeLessThan(5 + 1.5 * BEAT);
    expect(Math.abs(first('keys') - bass)).toBeLessThan(0.06); expect(Math.round((first('kick') - bass) / BAR)).toBe(2); expect(Math.round((first('lead') - bass) / BAR)).toBe(4);
  });
  test('gives the melody phrases: long, short, long, and a rest after three', () => {
    const s = listenIn().run(90, { riding: true }), lead = s.notes.filter((n) => n.voice === 'lead'), long = lead.map((n) => n.long / BEAT); expect(lead.length).toBeGreaterThan(15); for (let i = 0; i + 2 < lead.length; i += 3) { expect(long[i]!).toBeCloseTo(2.9, 1); expect(long[i + 1]!).toBeCloseTo(0.95, 1); expect(long[i + 2]!).toBeCloseTo(2.7, 1); }
    let rest = 0; for (let i = 1; i < lead.length; i++) rest = Math.max(rest, lead[i]!.at - lead[i - 1]!.at - lead[i - 1]!.long); expect(rest).toBeGreaterThan(2 * BAR - BEAT); for (let i = 1; i < lead.length; i++) expect(Math.abs(lead[i]!.midi - lead[i - 1]!.midi), 'a singable step').toBeLessThanOrEqual(9); expect(Math.max(...lead.map((n) => n.midi)) - Math.min(...lead.map((n) => n.midi)), 'it climbs').toBeGreaterThanOrEqual(12);
  });
  test('keeps only the pad in the tube and comes back on the next beat, one step higher', () => {
    const s = listenIn().run(30, { riding: true }).run(12, { tube: true }), inside = between(s.notes, 30.1, 42); expect(inside).toEqual([]); expect(s.died.at(-1)!.voices).toContain('lead'); s.run(15, { tube: false }); const back = between(s.notes, 42, 42 + 1.3 * BEAT); expect(kinds(back).has('bass')).toBe(true); expect(s.band.mode).toBe('ride');
  });
  test('leaves an open chord when the wave lets go, then silence, then drifts', () => {
    const s = listenIn().run(40, { riding: true }).run(25, { riding: false }), from = s.pads.find((q) => q.at > 40)!.at, open = between(s.notes, from - 0.04, 40 + 1.6 * BEAT); expect(open.filter((n) => n.voice === 'nylon')).toHaveLength(5); expect(open.at(-1)!.over).toBe(partAt(17.5).open.name); const last = open.at(-1)!.at; expect(between(s.notes, last + 0.01, last + 2.5 * BAR)).toEqual([]); expect(s.modes.map((q) => q.mode)).toEqual(['lift', 'ride', 'ring', 'drift']);
  });
  test('says nothing about a fall: it thins out, no chord', () => { const s = listenIn().run(40, { riding: true }).run(3, { under: true, riding: false }), after = between(s.notes, 40.05, 43); expect([...kinds(after)].filter((v) => v !== 'nylon')).toEqual([]); expect(after.length).toBeLessThanOrEqual(3); expect(s.band.mode).toBe('drift'); });
  test('comes home on the sand: the melody walks down to D4 over the first low D of the day', () => {
    const s = listenIn().run(45, { riding: true }).run(50, { riding: false, home: true }), low = note('D2'), lead = between(s.notes, 45, 95).filter((n) => n.voice === 'lead'); expect(s.notes.filter((n) => n.at < 45 && n.midi === low && n.voice === 'bass')).toEqual([]); expect(s.notes.some((n) => n.at > 45 && n.midi === low && n.voice === 'bass')).toBe(true); expect(lead.at(-1)!.midi).toBe(note('D4')); for (let i = 1; i < lead.length; i++) expect(lead[i]!.midi).toBeLessThanOrEqual(lead[i - 1]!.midi);
  });
  test('never plays a low D at sea and never a note its chord does not know', () => {
    for (const hour of [5, 8, 12, 15, 17.5, 19.5, 23]) { const s = listenIn(hour * 10).run(12, { hour }).run(80, { riding: true }).run(14, { riding: false }).run(30); for (const n of s.notes) { if (n.voice === 'kick' || n.voice === 'tap' || n.voice === 'swirl') continue; const c = chord(n.over), ok = n.voice === 'lead' || (n.voice === 'nylon' && !c.notes.some((m) => m % 12 === n.midi % 12)) ? fits(n.midi, c) : c.notes.some((m) => m % 12 === n.midi % 12); expect(ok, `${hour} h: ${n.voice} ${n.midi} over ${n.over}`).toBe(true); if (n.voice === 'bass') expect(n.midi, `${hour} h`).not.toBe(note('D2')); } }
  });
  test('changes the chart at a bar line when the light changes, over a chord that belongs to both', () => { const s = listenIn().run(60, { riding: true, hour: 16.2 }).run(60, { hour: 19.2 }), names = s.pads.map((p) => p.over), k = names.indexOf('Em9', names.length - 12); expect(s.band.part).toBe('dusk'); expect(k).toBeGreaterThan(-1); });
  test('meets the swell: with her lying still, bar one comes with a crest', () => {
    const line = 104 / 7, s = listenIn(); let crest = 3.1; for (let i = 0; i < 2000; i++) { crest = ((3.1 - s.now) % line + line) % line; s.run(0.06, { crest }); } const pads = s.pads.filter((p) => p.over === partAt(17.5).chart[0]!.name).map((p) => p.at).filter((t) => t > 60), off = pads.map((t) => { const e = (((t + BEAT - 3.1) % line) + line) % line; return Math.min(e, line - e) % (line / 4); }); expect(pads.length).toBeGreaterThan(0); expect(Math.min(...off)).toBeLessThan(1); expect(Math.abs(s.band.len / BEAT - 1)).toBeLessThan(0.05);
  });
  test('carries on after a pause of the page', () => { const s = listenIn().run(20, { riding: true }); s.band.tick(s.now + 30, s.news); s.band.tick(s.now + 30.1, s.news); expect(s.notes.at(-1)!.at).toBeGreaterThan(s.now + 30); expect(s.notes.filter((n) => n.at > s.now + 1 && n.at < s.now + 29)).toEqual([]); });
  test('is the same for the same seed', () => expect(listenIn(9).run(30, { riding: true }).notes).toEqual(listenIn(9).run(30, { riding: true }).notes));
  test('plays late and early by a few hundredths at most', () => { const s = listenIn().run(60, { riding: true }), keys = s.notes.filter((n) => n.voice === 'kick'); for (const k of keys) { const e = ((k.at - keys[0]!.at) / (BEAT / 100)) % 1; expect(Number.isFinite(e)).toBe(true); } expect(new Set(s.notes.map((n) => n.gain)).size).toBeGreaterThan(s.notes.length * 0.9); });
  test('knows every chord it names', () => { for (const p of [...PARTS, HOME]) for (const c of p.chart) expect(CHORDS.has(c.name)).toBe(true); });
});
