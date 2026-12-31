// Listens to the game without speakers: node tools/listen.mjs [scene ...] [--url=...] [--wav] [--dir=shots/sound]
// Renders scripted scenes (dev/sound.ts) through the live graph in headless Chromium, measures what section 8 of the
// sound bible asks and prints pass or fail. Without scene names it does everything; with --wav, or without names,
// it writes <scene>.wav, the sea and the band alone, and a picture of what was heard. Needs `npm run dev`.
//   node tools/listen.mjs bake        only what needs no browser scene: loudness, seams, crests, pitch, memory
//   node tools/listen.mjs --factors   measures every baked sound and writes `factors` into data/audio.json
import { readFileSync, writeFileSync } from 'node:fs';
import { factor, menu } from '../src/sound/kitchen.ts';
import { CHORDS, fits, spell } from '../src/sound/harmony.ts';
import { band, crest, loudness, monoLoss, pitch, spectrum, truePeak } from '../src/sound/measure.ts';

const args = process.argv.slice(2), has = (k) => args.includes(`--${k}`);
if (has('factors')) {
  const file = new URL('../data/audio.json', import.meta.url), out = {};
  for (const small of [false, true]) { const f = {}; for (const d of menu(small)) { if (!d.level) continue; const g = d.cook(); let r; do r = g.next(); while (!r.done); const l = loudness(r.value, d.rate, !d.loop); f[d.name] = Number((-23 - (d.loop ? l.whole : l.moment)).toFixed(2)); } out[small ? 'small' : 'large'] = f; }
  for (const [k, v] of Object.entries(out.small)) if (out.large[k] === v) delete out.small[k]; // the same on both: written once
  const text = readFileSync(file, 'utf8'), at = text.lastIndexOf('  "factors": {'), row = (o) => JSON.stringify(o).replaceAll(',', ', ').replaceAll(':', ': ');
  writeFileSync(file, `${text.slice(0, at)}  "factors": {\n    "large": ${row(out.large)},\n    "small": ${row(out.small)}\n  }\n}\n`); console.log('factors written:', Object.keys(out.large).length, 'and', Object.keys(out.small).length); process.exit(0);
}

const { chromium } = await import('./browser.mjs'), { mkdirSync } = await import('node:fs'); const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const RATE = 48000, dir = opt('dir', 'shots/sound'), wanted = args.filter((a) => !a.startsWith('--')); mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), page = await browser.newPage(); page.on('pageerror', (e) => console.log('ERROR', e.stack)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 600)); });
// other people edit files while this runs: the page must not reload in the middle
await page.route('**/@vite/client', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const createHotContext = () => new Proxy({}, { get: () => () => {} }), updateStyle = () => {}, removeStyle = () => {}, injectQuery = (u) => u;' }));
await page.goto(`${opt('url', 'http://localhost:5199/dev/sound.html')}?tool=1`); await page.waitForFunction('window.ready');
const unpack = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
/** Renders one scene; `change` moves sliders. */
async function take(name, change = {}, key = name, small = false, deaf = false, rate = RATE) { const info = await page.evaluate(([n, c, k, s, d, r]) => window.listen.render(n, c, k, s, d, r), [name, change, key, small, deaf, rate]); info.pcm = (await page.evaluate((k) => window.listen.pcm(k), key)).map(unpack); return info; }
const cut = (pcm, from, to) => pcm.map((d) => d.subarray(Math.round(from * RATE), Math.round(to * RATE)));
function wav(file, pcm) { const n = pcm[0].length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40); for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(pcm[c][i] * 32767))), 44 + (i * 2 + c) * 2); writeFileSync(file, b); }
async function picture(name, title, a, s, m) { const url = await page.evaluate(([t, x, y, z]) => window.listen.draw(t, x, y, z), [title, a, s, m]); writeFileSync(`${dir}/${name}.png`, Buffer.from(url.split(',')[1], 'base64')); }
/** Seconds of processor time that the page has used so far. */
const cdp = await browser.newBrowserCDPSession(), used = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo.filter((p) => p.type === 'renderer').reduce((s, p) => s + p.cpuTime, 0);

/** Which seconds of a scene are measured, and what section 2 wants there: sea, music, all. */
const LEVELS = { open: [10, 44, -29, -30, -26.5], ride: [24, 62, -20.5, -25, -19.4], tube: [10, 20, -17, -32, -16.8], sand: [12, 60, -29, -24.5, -23] };
const rows = [], third = 2 ** (1 / 6), mono = (pcm) => pcm[0].map((v, i) => (v + pcm[1][i]) / 2), n1 = (v) => v.toFixed(1);
const check = (scene, what, got, want, ok) => { rows.push({ scene, what, got, want, ok }); console.log(`${ok ? 'pass' : 'FAIL'}  ${scene.padEnd(9)} ${what.padEnd(46)} ${String(got).padStart(9)}   ${want}`); };
const HZ = 440 * 2 ** (-69 / 12), hz = (m) => HZ * 2 ** (m / 12), PITCHED = ['nylon', 'keys', 'bass', 'lead'];
/** Power around `f` over a stretch, dB. */
const around = (d, f, from, secs, wide = third) => band(spectrum(d, 8192, Math.round(from * RATE), Math.round((from + secs) * RATE)), RATE, f / wide, f * wide);
/** Every scene: nothing broken, nothing too loud, nothing that clicks. */
function sane(name, t, small = false) {
  let bad = 0, sum = 0, n = 0; for (const d of t.pcm) for (const v of d) { if (!Number.isFinite(v)) bad++; sum += v; n++; } check(name, 'holes, mean', `${bad}, ${Math.abs(sum / n).toExponential(1)}`, '0, <= 5e-4', !bad && Math.abs(sum / n) <= 5e-4);
  const l = loudness(t.pcm, RATE), top = truePeak(t.pcm), lost = monoLoss(t.pcm); check(name, 'loudest three seconds, LUFS', n1(l.short), '<= -14', l.short <= -14); check(name, 'true peak, dBFS', n1(top), '<= -1.5', top <= -1.5); check(name, 'lost in one speaker, dB', n1(lost), '<= 3', lost <= 3);
  const d = mono(t.pcm), jump = new Float32Array(d.length); for (let i = 1; i < d.length; i++) jump[i] = Math.abs(d[i] - d[i - 1]); const usual = jump.slice().sort()[Math.floor(jump.length * 0.999)], marked = new Uint8Array(Math.ceil(d.length / 480) + 40); for (const q of [...t.notes, ...t.shots.map((s) => ({ at: s.t }))]) for (let k = -2; k < 6; k++) marked[Math.max(0, Math.floor(q.at * 100) + k)] = 1; let worst = 0; for (let i = 0; i < jump.length; i++) if (!marked[Math.floor(i / 480)]) worst = Math.max(worst, jump[i]); check(name, 'largest step outside attacks', `${n1(worst / usual)}x`, '<= 8x', worst <= 8 * usual);
  check(name, 'nodes, notes at once', `${t.nodes}, ${t.voices}`, small ? '<= 130, 24' : '<= 180, 40', small ? t.nodes <= 130 && t.voices <= 24 : t.nodes <= 180 && t.voices <= 40); const out = Object.entries(t.missed), hurt = out.filter(([v]) => !small || !['tap', 'swirl'].includes(v)); check(name, 'notes left out for lack of room', out.map(([v, k]) => `${k} ${v}`).join(' ') || '0', small ? 'brushes only' : '0', !hurt.length);
}
/** The notes themselves: only what the chart holds, no low D away from the sand. */
function notes(name, t, home) {
  const off = [], low = []; for (const q of t.notes) { if (!PITCHED.includes(q.voice) || !q.over) continue; const c = CHORDS.get(q.over); if (!c.notes.some((m) => m % 12 === q.midi % 12) && !fits(q.midi, c)) off.push(`${spell(q.midi)}/${q.over}`); if (q.voice === 'bass' && q.midi === 38 && !home) low.push(q.at); } check(name, 'notes outside the chart, low D at sea', `${off.length}, ${low.length}`, '0, 0', !off.length && !low.length);
  const last = new Map(); let twice = 0; for (const s of t.shots) { if (s.many > 1 && last.get(s.what) === s.version) twice++; last.set(s.what, s.version); } check(name, 'same short sound twice running', twice, '0', !twice);
}
/** Under 200 Hz: the sea makes room for the bass, the kick for neither. */
function deep(name, all, sea, music) {
  const s = mono(sea.pcm), b = mono(music.pcm), bass = all.notes.filter((q) => q.voice === 'bass' && q.at + 0.45 < s.length / RATE), over = bass.map((q) => around(b, hz(q.midi), q.at + 0.02, 0.4) - around(s, hz(q.midi), q.at + 0.02, 0.4)), weak = over.filter((v) => v < 3).length; if (bass.length) check(name, `bass over sea, ${bass.length} notes: least, median dB`, `${n1(Math.min(...over))}, ${n1(over.slice().sort((x, y) => x - y)[over.length >> 1])}`, '>= 3 each', weak === 0);
  const thumps = all.shots.filter((q) => ['thump', 'plunge', 'body', 'slap', 'heave'].includes(q.what)).map((q) => q.t), calm = []; for (let t = 1; t + 0.4 < s.length / RATE; t += 0.4) if (!thumps.some((q) => q < t + 0.4 && q > t - 0.7)) { const p = spectrum(s, 8192, Math.round(t * RATE), Math.round((t + 0.4) * RATE)); calm.push(band(p, RATE, 60, 200) - band(p, RATE, 15, 50)); } const mid = calm.sort((x, y) => x - y)[calm.length >> 1]; check(name, 'sea 60-200 Hz over 15-50 Hz between thumps, dB', n1(mid), '>= 8', mid >= 8);
  const lead = band(spectrum(b), RATE, 2500, 5000); check(name, 'band between 2.5 and 5 kHz, dB', n1(lead), '<= -30', lead <= -30);
}
try {
  const names = wanted.length ? wanted : ['bake', 'silence', 'hush', 'open', 'ride', 'tube', 'letgo', 'fall', 'sand', 'night', 'air', 'desk', 'bearings', 'phone'];
  if (names.some((n) => n !== 'bake')) await take('air', {}, 'warm'); // cooks
  for (const name of names) {
    if (name === 'bake') { bakeChecks(); continue; }
    if (name === 'hush') { for (const [what, c, at] of [['surf', { music: 0 }, 6], ['surf and music', {}, 9], ['all', {}, 11]]) { const d = mono((await take('hush', c)).pcm), db = (from, to) => { let s = 1e-20; for (let i = Math.round(from * RATE); i < to * RATE; i++) s += d[i] ** 2; return 10 * Math.log10(s / ((to - from) * RATE)); }, fell = db(at - 0.1, at) - db(at + 0.1, at + 0.12); check(name, `${what} at 0: dB down after 0.1 s`, n1(fell), '>= 60', fell >= 60); } continue; }
    if (name === 'silence') { for (const [what, c] of [['all at 0', { all: 0 }], ['surf and music at 0', { surf: 0, music: 0 }], ['muted', { muted: true }]]) { const t = await take('air', c), l = loudness(t.pcm.map((d) => d.subarray(RATE * 0.5)), RATE).moment; check(name, what, l < -120 ? 'silent' : n1(l), '<= -80 LUFS', l <= -80); } const a = loudness((await take('air')).pcm, RATE).whole, b = loudness((await take('air', {}, 'other', false, false, 44100)).pcm, 44100).whole; check(name, 'a device with 44.1 kHz sounds the same, LUFS', `${n1(a)}, ${n1(b)}`, 'within 0.5', Math.abs(a - b) <= 0.5); continue; }
    const small = name === 'phone', scene = small ? 'ride' : name; if (small) await take('air', {}, 'warm', true); const before = await used(), all = await take(scene, {}, 'all', small), cost = (await used()) - before, secs = all.pcm[0].length / RATE; console.log(`\n${name}: ${secs} s, ${n1(cost)} s of processor time, ${(all.ms / 1000).toFixed(1)} s on the clock`); sane(name, all, small); notes(name, all, scene === 'sand');
    if (scene === 'ride') { const was = await used(); await take(scene, {}, 'deaf', small, true); const rig = (await used()) - was; check(name, 'the graph is faster than real time', `${n1(secs / (cost - rig))}x`, '>= 25x', secs / (cost - rig) >= 25); }
    if (name === 'bearings') { sides(all); continue; }
    if (name === 'desk') deskChecks(all, await take(scene, { music: 0 }, 'sea'), await take(scene, { surf: 0 }, 'band'));
    const sea = await take(scene, { music: 0 }, 'sea', small), music = await take(scene, { surf: 0 }, 'band', small), [from, to, ...want] = LEVELS[scene] ?? [0, secs], l = [sea, music, all].map((t) => loudness(cut(t.pcm, from, to), RATE).whole);
    if (LEVELS[scene]) ['sea', 'music', 'all'].forEach((k, i) => check(name, `loudness of ${k}, LUFS`, n1(l[i]), `${want[i]} +- 1.5`, Math.abs(l[i] - want[i]) <= 1.5)); else console.log('      ', name, 'sea, music, all:', l.map(n1).join(', '), 'LUFS');
    if (['ride', 'sand', 'night', 'letgo'].includes(scene)) deep(name, all, sea, music);
    if (scene === 'ride') { const steady = all.track.filter((q) => q.t > 15).map((q) => q.bass), dip = 20 * Math.log10(Math.min(...steady) / Math.max(...steady)); check(name, 'kick dips the bass, dB', n1(dip), '-3 +- 0.7', Math.abs(dip + 3) <= 0.7); humChecks(name, all, sea); }
    if (has('wav') || !wanted.length) { writeFileSync(`${dir}/${name}.json`, JSON.stringify(all.notes)); wav(`${dir}/${name}.wav`, all.pcm); wav(`${dir}/${name}-sea.wav`, sea.pcm); wav(`${dir}/${name}-band.wav`, music.pcm); await picture(name, `${name}: what is heard (30 Hz to 16 kHz), what is played, how loud (LUFS)`, 'all', 'sea', 'band'); }
  }
  const failed = rows.filter((r) => !r.ok); console.log(`\n${rows.length - failed.length} of ${rows.length} checks pass`); for (const r of failed) console.log('  FAIL', r.scene, '-', r.what, r.got, 'wanted', r.want); process.exitCode = failed.length ? 1 : 0;
} finally { await browser.close(); }

/** She must hear when to stand up: how far the hum stands out of the sea around it while the load is high. */
function humChecks(name, all, sea) { const d = mono(sea.pcm), out = []; for (let i = 0; i < all.track.length; i += 1) { const q = all.track[i]; if (q.t < 5 || q.hum < 0.8 * Math.max(...all.track.map((r) => r.hum))) continue; const p = spectrum(d, 8192, Math.round(q.t * RATE), Math.round((q.t + 0.17) * RATE)); out.push(band(p, RATE, q.humF * 0.96, q.humF * 1.04) - (band(p, RATE, q.humF * 1.12, q.humF * 1.21) + band(p, RATE, q.humF * 0.82, q.humF * 0.89)) / 2); i += 4; } out.sort((a, b) => a - b); check(name, `hum over the sea beside it at full load, dB (${out.length})`, n1(out[out.length >> 1]), '>= 6', out[out.length >> 1] >= 6); }
/** The menu holds sea and band back, the hidden tab silences everything, and the interface can be heard. */
function deskChecks(all, sea, music) {
  const l = (t, from, to) => loudness(cut(t.pcm, from, to), RATE).whole, peak = (t, from, to) => Math.max(...cut(t.pcm, from, to).map((d) => d.reduce((a, v) => Math.max(a, Math.abs(v)), 0)));
  const a = l(sea, 3, 8) - l(sea, 12.2, 14), b = l(music, 3, 8) - l(music, 12.5, 14); check('desk', 'menu holds the sea back, dB', n1(a), '10 to 18', a >= 10 && a <= 18); check('desk', 'menu holds the band back, dB', n1(b), '4 to 9', b >= 4 && b <= 9); const c = Math.abs(l(sea, 15, 18) - l(sea, 3, 6)); check('desk', 'and lets it come back, dB', n1(c), '<= 3', c <= 3); const bright = (t) => { const p = spectrum(mono(sea.pcm), 4096, Math.round(t * RATE), Math.round((t + 0.1) * RATE)); return band(p, RATE, 2000, 6000) - band(p, RATE, 150, 400); }, opening = bright(15) - bright(14.03); check('desk', 'and opens it slowly: duller just after, dB', n1(opening), '>= 6', opening >= 6);
  const quiet = 20 * Math.log10(peak(all, 18.2, 21.95) + 1e-9), back = l(all, 23, 26); check('desk', 'hidden tab, 200 ms later, dBFS', n1(quiet), '<= -80', quiet <= -80); check('desk', 'seen again, LUFS', n1(back), '>= -22', back >= -22);
  const d = mono(sea.pcm), at = (t, f, w = 1.05) => band(spectrum(d, 4096, Math.round(t * RATE), Math.round((t + 0.085) * RATE)), RATE, f / w, f * w), tap = at(9.0, 420, 1.1) - at(8.85, 420, 1.1); check('desk', 'tap over the sea in the menu, dB', n1(tap), '>= 6', tap >= 6); const breath = loudness(cut(sea.pcm, 10, 10.4), RATE).moment - loudness(cut(sea.pcm, 9.4, 9.8), RATE).moment; check('desk', 'sample of the surf over the menu, dB', n1(breath), '>= 3', breath >= 3);
  const m = mono(music.pcm), tone = (t) => band(spectrum(m, 8192, Math.round(t * RATE), Math.round((t + 0.3) * RATE)), RATE, 435, 445), string = tone(11.5) - tone(11.1); check('desk', 'sample of the music, dB', n1(string), '>= 6', string >= 6);
}
/** Eight dolphins breathe around her, one after the other. */
function sides(t) { let wrong = 0; const got = []; t.shots.filter((q) => q.what === 'breath').forEach((q, k) => { const [l, r] = t.pcm.map((d) => band(spectrum(d, 4096, Math.round((q.t + 0.05) * RATE), Math.round((q.t + 0.3) * RATE)), RATE, 1500, 4000)), right = -Math.sin((k * Math.PI) / 4); got.push(n1(r - l)); if (Math.abs(right) < 0.01 ? Math.abs(r - l) > 1.5 : Math.sign(r - l) !== Math.sign(right) || Math.abs(r - l) < 2) wrong++; }); check('bearings', `right over left, dB: ${got.join(' ')}`, wrong, '0 wrong of 8', got.length === 8 && !wrong); }
/** What is baked, without a browser. */
function bakeChecks() {
  const CREST = { roarRoll: [11, 17], roarThrow: [11, 17], far: [11, 17], wind: [11, 17], face: [10, 14], rail: [10, 14], fizzFresh: [17, 28], fizzOld: [17, 28] };
  for (const small of [false, true]) {
    const label = small ? 'phone' : 'laptop', before = process.threadCpuUsage(), got = menu(small).map((d) => { const g = d.cook(); let r; do r = g.next(); while (!r.done); return { d, s: r.value }; }), cpu = process.threadCpuUsage(before), ms = (cpu.user + cpu.system) / 1000, mb = got.reduce((a, { s }) => a + s.length * s[0].length * 4, 0) / 1e6;
    check(label, 'bake, ms of the main thread', ms.toFixed(0), '<= 1500', ms <= 1500); check(label, 'buffers, MB', n1(mb), small ? '<= 32' : '<= 48', mb <= (small ? 32 : 48)); let seam = 0, seamOf = '', tones = 0, cents = 0, crests = [], level = 0;
    for (const { d, s } of got) {
      if (d.loop) { const tone = d.name.startsWith('pad'), e = s[0], w = Math.round(d.rate * (tone ? 0.03 : 0.4)), rms = (at) => { let q = 0; for (const c of s) for (let i = 0; i < w; i++) q += c[(at + i + e.length) % e.length] ** 2; return 10 * Math.log10(q / w); }, v = Math.abs(rms(-w) - rms(0)); if (tone) tones = Math.max(tones, v); else if (v > seam) { seam = v; seamOf = d.name; } }
      if (CREST[d.name]) { const c = crest(s[0]); if (c < CREST[d.name][0] || c > CREST[d.name][1]) crests.push(`${d.name} ${n1(c)}`); } if (d.level) { const l = loudness(s, d.rate, !d.loop); level = Math.max(level, Math.abs((d.loop ? l.whole : l.moment) + 20 * Math.log10(factor(d.name, small)) + 23)); }
      if (d.name.startsWith('nylon')) { const f = hz(Number(d.name.split('.')[1])); cents = Math.max(cents, Math.abs(1200 * Math.log2(pitch(s[0], d.rate, f) / f))); }
    }
    check(label, `step at the seam of the noise loops, dB (${seamOf})`, seam.toFixed(2), '<= 1', seam <= 1); check(label, 'the same for the pad (30 ms, it beats), dB', tones.toFixed(2), '<= 1', tones <= 1); check(label, `crest outside its range: ${crests.join(', ') || 'none'}`, crests.length, '0', !crests.length); check(label, 'furthest from -23 LUFS, dB', level.toFixed(2), '<= 0.1', level <= 0.1); check(label, 'nylon out of tune, cents', cents.toFixed(2), '<= 3', cents <= 3);
  }
}
