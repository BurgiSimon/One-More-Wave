// Listening to the sound by itself. Open dev/sound.html and press "start": the ghost rides and you hear it.
// tools/listen.mjs drives the same page: `listen.render(scene, ...)` plays a scripted scene through the live
// graph into a file, `listen.draw(...)` paints what was heard.
import { Game } from '../src/game/game.ts';
import type { Heard } from '../src/game/moment.ts';
import { Settings, type Choices } from '../src/game/settings.ts';
import { lerp, smooth } from '../src/core/math.ts';
import { Sound } from '../src/sound/sound.ts';
import { fft, loudness } from '../src/sound/measure.ts';
import { spell } from '../src/sound/harmony.ts';
import { FIRST } from '../src/world/first.ts';
import { edge, type Layout } from '../src/world/layout.ts';
import type { RideEvent } from '../src/ride/board.ts';

const RATE = 48000, FPS = 30, cooked = new Map<string, AudioBuffer>(), cookedSmall = new Map<string, AudioBuffer>();
/** One long reef, so a scene can stay on one wave; the others roll far off. */
const place = (hollow: number): Layout => ({ ...FIRST, reefs: [{ id: 1, x: 300, z: 700, size: 0.9, right: edge([{ secs: 90, speed: 9.5, hollow }]), left: edge([{ secs: 30, speed: 8, hollow: 0.2 }]) }, ...FIRST.reefs.slice(1)] });
/** What the scene does to her at `t` seconds. */
interface Pose { d: number; s: number; v: number; rail: number; load: number; low: number; cover: number; mode: 'ride' | 'air' | 'under'; carried: boolean; stage: 'play' | 'beach'; events: [RideEvent, number][]; heard: Heard[]; far: boolean; over: 'none' | 'menu'; /** The tab is out of sight. */ quiet: boolean; /** What the interface asks for. */ press: ('tap' | 'surf' | 'music' | 'ladder')[]; /** What the player changes in the menu. */ set?: Partial<Choices> }
interface Script { secs: number; hour: number; hollow: number; pose(t: number, p: Pose): void; /** Played by the ghost in the real game instead. */ ghost?: boolean }
const at = (t: number, when: number): boolean => t >= when && t < when + 1 / FPS - 1e-6, pumps = (t: number, p: Pose): void => { // the load rule: low in the trough of each turn, up on the way to the lip
  const k = (t % 5) / 5; p.low = k > 0.25 && k < 0.62 ? 1 : 0; p.load = 1 + 0.95 * smooth(0.25, 0.55, k) * (1 - smooth(0.6, 0.7, k)); p.rail = 0.12 + 0.75 * smooth(0.25, 0.5, k) * (1 - smooth(0.6, 0.72, k)) + 0.45 * smooth(0.8, 0.86, k) * (1 - smooth(0.9, 0.97, k)); p.v = 11 + 1.5 * Math.sin(2 * Math.PI * k); p.s = -4 + 2 * Math.cos(2 * Math.PI * k); p.d = 9 + 2 * Math.sin(2 * Math.PI * k); if (at(t % 5, 3.1)) p.events.push(['surge', 2.6]);
};
const SCENES: Record<string, Script> = {
  open: { secs: 44, hour: 17.5, hollow: 0.2, pose(_t, p) { p.far = true; p.v = 6.5; p.s = 0; } },
  ride: { secs: 62, hour: 17.5, hollow: 0.35, pose(t, p) { pumps(t, p); p.carried = t > 2; } },
  tube: { secs: 34, hour: 17.5, hollow: 1, pose(t, p) { p.carried = true; const c = smooth(8, 9, t) * (1 - smooth(20, 20.6, t)); p.d = lerp(8, -5, c); p.s = lerp(-4, -3.6, c); p.low = c > 0.2 ? 1 : 0; p.cover = c; p.v = 11; p.rail = 0.15; p.load = 1.1; if (at(t, 9)) p.events.push(['tubeIn', 0]); if (at(t, 20)) p.events.push(['tubeOut', 0]); } },
  letgo: { secs: 46, hour: 17.5, hollow: 0.3, pose(t, p) { const go = smooth(24, 26, t); if (t < 24) pumps(t, p); else { p.v = lerp(11, 6, go); p.s = lerp(-4, 14, go); p.d = lerp(9, 60, go); p.rail = 0.1; } p.carried = t < 25.5; p.far = t > 27; } },
  fall: { secs: 24, hour: 17.5, hollow: 0.8, pose(t, p) { if (t < 14) pumps(t, p); p.carried = t < 14; if (at(t, 14)) p.events.push(['fall', 11]); if (at(t, 15.6)) p.events.push(['hat', 0]); if (at(t, 17)) p.events.push(['up', 0]); if (t >= 14 && t < 17) { p.mode = 'under'; p.d = 2; p.v = 0; p.s = 4; p.rail = 0; } if (t >= 17) { p.v = 6.5; p.d = 20; p.s = 20; } } },
  sand: { secs: 60, hour: 17.5, hollow: 0.2, pose(t, p) { p.stage = t > 4 ? 'beach' : 'play'; p.v = t > 4 ? 0 : 7; p.far = true; } },
  night: { secs: 62, hour: 23, hollow: 0.35, pose(t, p) { pumps(t, p); p.carried = t > 6; p.far = t < 5; if (at(t, 2)) p.heard.push({ what: 'whaleSong', x: 340, y: 0, z: 740 }); } },
  noon: { secs: 40, hour: 12.5, hollow: 0.35, pose(t, p) { pumps(t, p); p.carried = t > 2; } },
  air: { secs: 14, hour: 9, hollow: 0.35, pose(t, p) { pumps(t, p); const fly = t % 5 > 3.4 && t % 5 < 4.5; if (fly) { p.mode = 'air'; p.rail = 0; } if (at(t % 5, 3.4)) p.events.push(['launch', 6]); if (at(t % 5, 4.5)) p.events.push(['land', 5]); } },
  desk: { secs: 34, hour: 17.5, hollow: 0.3, pose(t, p) { pumps(t, p); p.carried = t > 0.5; p.over = t >= 8 && t < 14 ? 'menu' : 'none'; p.quiet = t >= 18 && t < 22; if (at(t, 9)) p.press.push('tap'); if (at(t, 10)) p.press.push('surf'); if (at(t, 11.5)) p.press.push('music'); if (t >= 24 && t < 32 && at((t - 24) % 0.35, 0)) p.press.push('ladder'); } },
  hush: { secs: 12, hour: 17.5, hollow: 0.35, pose(t, p) { pumps(t, p); p.carried = t > 0.5; p.over = t >= 2 ? 'menu' : 'none'; if (at(t, 5.8)) p.press.push('surf', 'music'); if (t >= 6 && t < 8) p.set = { surf: 0 }; else if (t >= 8 && t < 9) p.set = { surf: 100 }; else if (t >= 9 && t < 10) p.set = { surf: 0, music: 0 }; else if (t >= 10 && t < 11) p.set = { surf: 100, music: 100 }; else if (t >= 11) p.set = { all: 0 }; } },
  bearings: { secs: 20, hour: 9, hollow: 0.2, pose(t, p) { p.far = true; p.v = 0; const k = Math.floor((t - 2) / 2); if (k >= 0 && k < 8 && at((t - 2) % 2, 0)) { const a = (k * Math.PI) / 4; p.heard.push({ what: 'dolphin', x: 12 * Math.cos(a), y: 0, z: 12 * Math.sin(a), note: k, strength: 4 }); } } },
  day: { secs: 150, hour: 17.8, hollow: 0, ghost: true, pose() {} },
};

type Entry = Parameters<NonNullable<NonNullable<Sound['players']>['log']>>[0];
interface Take { name: string; pcm: Float32Array[]; notes: Entry[]; shots: { t: number; what: string; gain: number; version: string; many: number }[]; nodes: number; voices: number; /** Notes left out for lack of room, by voice. */ missed: Record<string, number>; ms: number; /** What the game itself took of that. */ work: number; marks: { t: number; what: string }[]; track: { t: number; cover: number; d: number; mode: string; chord: string; bass: number; dip: number; hum: number; humF: number }[] }
const takes = new Map<string, Take>();

async function render(name: string, change: Partial<Choices> = {}, small = false, deaf = false, rate = RATE): Promise<Take> {
  const script = SCENES[name]!, settings = new Settings(); Object.assign(settings.now, { all: 80, surf: 100, music: 100, muted: false }, change); const game = new Game(script.ghost ? FIRST : place(script.hollow), 7, settings), ctx = new OfflineAudioContext(2, Math.round(script.secs * rate), rate), store = small ? cookedSmall : cooked;
  const sound = new Sound(() => ctx, settings, { small, idle: false, cooked: store }); if (!store.size) while (sound.bake(50)) await new Promise((r) => setTimeout(r)); sound.start(); if (deaf) sound.desk!.end.disconnect();
  const take: Take = { name, pcm: [], notes: [], shots: [], nodes: 0, voices: 0, missed: {}, ms: 0, work: 0, marks: [], track: [] }, m = game.moment, b = game.board, w = game.world; sound.players!.log = (n) => take.notes.push(n); sound.water!.log = (s, t, version, many) => take.shots.push({ t, what: s.kind, gain: 20 * Math.log10(s.gain), version, many });
  game.flow.go('play'); game.clock.hour = script.hour; game.start(script.ghost ? 300 : 340, script.ghost ? 600 : 560, 0, 301); if (script.ghost) game.parts.push(sound); else game.ghostly = false;
  const wave = [...w.sea.breaks].filter((q) => q.reef.id === 1 && q.born && q.zetaR < 200).sort((p, q) => p.zetaR - q.zetaR)[0]!; let rung = 0, quiet = false, frame = 0, next = 0, was = 'play', mode = 'ride';
  const step = (): void => {
    const t = frame++ / FPS, dt = 1 / FPS;
    if (script.ghost) game.step(dt);
    else {
      const p: Pose = { d: 9, s: -4, v: 11, rail: 0.1, load: 1, low: 0, cover: 0, mode: 'ride', carried: false, stage: 'play', events: [], heard: [], far: false, over: 'none', quiet: false, press: [] }; script.pose(t, p);
      w.settle(b.p.x, b.p.z); w.step(dt, null); if (p.far) { const k = w.sea.lineOf(140, 480); b.place(140, k, w.sea.behind(480, w.sea.shape(140, k, b.o.sh)), p.v, 0, 1); } else b.place(wave.xr + p.d, wave.line, p.s, p.v, 0.2, 1);
      b.rail = p.rail; b.load = p.load; b.low = p.low; b.cover = p.cover; b.mode = p.mode; b.under = p.mode === 'under' ? (mode === 'under' ? b.under + dt : 0) : 0; mode = p.mode; if (p.stage !== was) { was = p.stage; game.flow.go(p.stage); } game.clock.carried = p.carried; game.lens.yaw = 0; const e = game.lens.eye; e.x = b.p.x - 7; e.y = 2.4; e.z = b.p.z - 3;
      m.dt = dt; m.t = t; m.seat = null; if (p.stage === 'beach') { const q = w.layout.beaches[0]!; m.seat = { x: q.x - 8 * Math.cos(q.yaw), y: 0.6, z: q.z - 8 * Math.sin(q.yaw), yaw: q.yaw, board: null }; game.lens.yaw = q.yaw; } m.events.length = m.heard.length = 0; for (const [e2, v] of p.events) m.events.push({ e: e2, v }); for (const h of p.heard) m.heard.push(name === 'bearings' ? { ...h, x: b.p.x + h.x, z: b.p.z + h.z } : h); for (const q of p.events) take.marks.push({ t, what: q[0] }); for (const q of p.press) { take.marks.push({ t, what: q }); if (q === 'tap') sound.tap(); else if (q === 'ladder') sound.ladder(rung++); else sound.sample(q); } if (p.set) for (const [k, v] of Object.entries(p.set) as [keyof Choices, never][]) settings.set(k, v); if (p.over !== game.flow.over) game.flow.cover(p.over); if (p.quiet !== quiet) { quiet = p.quiet; sound.hush(quiet); } if (p.over === 'none' && !quiet) sound.update(m);
    }
    if (t >= next) { next += 0.06; sound.tick(); take.nodes = Math.max(take.nodes, sound.desk!.nodes); take.voices = Math.max(take.voices, sound.players!.count + sound.water!.count); } take.track.push({ t, cover: b.cover, d: b.d, mode: b.mode, chord: sound.band.chord, bass: sound.players!.bassLevel, dip: sound.players!.bassUntil > ctx.currentTime ? 1 : 0, hum: sound.scene.mix.hum, humF: sound.scene.mix.humF });
  };
  const queue = (): void => { const t = frame / FPS; if (t >= script.secs - 0.02) return; void ctx.suspend(t).then(() => { const from = performance.now(); step(); queue(); take.work += performance.now() - from; void ctx.resume(); }); }; step(); queue();
  const began = performance.now(), out = await ctx.startRendering(); take.missed = { ...sound.players!.missed }; take.ms = performance.now() - began; take.pcm = [out.getChannelData(0).slice(), out.getChannelData(1).slice()]; return take;
}
/** The samples as text, so they can leave the page. */
function pack(d: Float32Array): string { const u = new Uint8Array(d.buffer, d.byteOffset, d.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }

/** Paints a take: the spectrum over time, the notes, and the loudness of sea, band and all. */
function draw(title: string, all: Take, sea?: Take, band?: Take, width = 1280, height = 720): string {
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!, secs = all.pcm[0]!.length / RATE, left = 56, W = width - left - 12, h1 = Math.round(height * 0.46), h2 = Math.round(height * 0.27), top1 = 34, top2 = top1 + h1 + 14, top3 = top2 + h2 + 14, h3 = height - top3 - 24; cv.width = width; cv.height = height; g.fillStyle = '#0b2430'; g.fillRect(0, 0, width, height); g.fillStyle = '#fff6e6'; g.font = '600 15px system-ui'; g.fillText(title, left, 22); g.font = '11px system-ui';
  const n = 4096, im = g.createImageData(W, h1), f0 = 30, f1 = 16000, mono = all.pcm[0]!.map((v, i) => (v + all.pcm[1]![i]!) / 2);
  for (let x = 0; x < W; x++) { const re = new Float64Array(n), z = new Float64Array(n), from = Math.round((x / W) * (mono.length - n)); for (let i = 0; i < n; i++) re[i] = mono[from + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); fft(re, z); for (let y = 0; y < h1; y++) { const lo = (f0 * (f1 / f0) ** (1 - (y + 1) / h1) * n) / RATE, hi = (f0 * (f1 / f0) ** (1 - y / h1) * n) / RATE; let e = 0, c = 0; for (let k = Math.floor(lo); k <= Math.max(Math.floor(lo), Math.floor(hi)); k++) { e += re[k]! ** 2 + z[k]! ** 2; c++; } const v = Math.max(0, Math.min(1, (10 * Math.log10(e / c + 1e-12) + 3 * Math.log2(lo / 4) + 26) / 68)), j = (y * W + x) * 4; im.data[j] = 11 + 244 * v ** 1.5; im.data[j + 1] = 36 + 200 * v ** 2.2; im.data[j + 2] = 48 + 150 * Math.sin(v * 2.4) * 0.7; im.data[j + 3] = 255; } }
  g.putImageData(im, left, top1); g.fillStyle = '#fff6e6'; for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const y = top1 + h1 * (1 - Math.log(f / f0) / Math.log(f1 / f0)); g.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, 22, y + 4); g.globalAlpha = 0.12; g.fillRect(left, y, W, 1); g.globalAlpha = 1; }
  const X = (t: number): number => left + (t / secs) * W, lo = 36, hi = 86, Y = (m: number): number => top2 + h2 * (1 - (m - lo) / (hi - lo)); for (let m = lo; m <= hi; m += 12) { g.globalAlpha = 0.15; g.fillRect(left, Y(m), W, 1); g.globalAlpha = 1; g.fillText(spell(m), 22, Y(m) + 4); }
  const COLOUR: Record<string, string> = { nylon: '#ffc83d', keys: '#7fd8d0', bass: '#ff8a4c', lead: '#ffffff', kick: '#ff5a3c', tap: '#c9a5b8', swirl: '#4c74b0' }; const pads = all.notes.filter((q) => q.voice === 'pad') as Extract<Entry, { voice: 'pad' }>[]; pads.forEach((p, i) => { const end = pads[i + 1]?.at ?? secs; g.fillStyle = 'rgba(180,160,230,.28)'; for (const m of p.notes) g.fillRect(X(p.at), Y(m) - 3, X(Math.min(secs, end)) - X(p.at), 6); g.fillStyle = '#b8a8e0'; if (secs < 70 || i % 2 === 0) g.fillText(p.over, X(p.at) + 3, top2 + h2 - 2 - 11 * (i % 2)); });
  for (const q of all.notes) { if (q.voice === 'pad') continue; const e = q as Exclude<Entry, { voice: 'pad' }>; g.fillStyle = COLOUR[e.voice]!; const y = e.voice === 'kick' ? top2 + 4 : e.voice === 'tap' ? top2 + 10 : e.voice === 'swirl' ? top2 + 16 : Y(e.midi); g.globalAlpha = 0.9; g.fillRect(X(e.at), y - 2, e.voice === 'lead' ? X(e.at + e.long) - X(e.at) : e.voice === 'bass' ? (X(e.at + e.long) - X(e.at)) * 0.9 : 5, e.voice === 'lead' ? 5 : 4); g.globalAlpha = 1; }
  const L = (v: number): number => top3 + (h3 * (-10 - v)) / 50; for (const v of [-20, -30, -40, -50]) { g.fillStyle = '#fff6e6'; g.fillText(String(v), 26, L(v) + 4); g.globalAlpha = 0.15; g.fillRect(left, L(v), W, 1); g.globalAlpha = 1; }
  for (const [t, c] of [[sea, '#62d8cc'], [band, '#ffc83d'], [all, '#fff6e6']] as const) { if (!t) continue; const curve = loudness(t.pcm, RATE).curve; g.strokeStyle = c; g.lineWidth = 1.5; g.beginPath(); curve.forEach((v, i) => g.lineTo(X(i / 10 + 0.2), Math.min(top3 + h3, L(Math.max(-60, v))))); g.stroke(); }
  g.fillStyle = '#ff8a4c'; for (const k of all.marks) { g.globalAlpha = 0.6; g.fillRect(X(k.t), top3, 1, h3); g.globalAlpha = 1; if (k.what !== 'surge') g.fillText(k.what, X(k.t) + 3, top3 + 10); } g.fillStyle = '#7fd8d0'; for (const k of all.shots) if (!['lap', 'press', 'stand', 'string'].includes(k.what)) { g.save(); g.translate(X(k.t) + 3, top3 + h3 - 4); g.rotate(-Math.PI / 2); g.globalAlpha = 0.8; g.fillText(k.what, 0, 0); g.restore(); } g.fillStyle = '#fff6e6'; for (let t = 0; t < secs; t += secs > 80 ? 10 : 5) g.fillText(`${t}s`, X(t), height - 8); g.fillText('sea', width - 150, top3 + 12); g.fillStyle = '#62d8cc'; g.fillRect(width - 165, top3 + 6, 10, 3); g.fillStyle = '#fff6e6'; g.fillText('band', width - 100, top3 + 12); g.fillStyle = '#ffc83d'; g.fillRect(width - 115, top3 + 6, 10, 3); return cv.toDataURL('image/png');
}

const api = { scenes: Object.keys(SCENES), takes,
  /** Renders a scene and keeps it as `key`; answers with everything but the samples. `deaf`: nothing reaches the speakers, so the graph rests and only the game around it takes time. */ async render(name: string, change: Partial<Choices>, key: string, small = false, deaf = false, rate = RATE): Promise<Omit<Take, 'pcm'>> { const t = await render(name, change, small, deaf, rate); takes.set(key, t); const { pcm: _, ...rest } = t; return rest; },
  pcm: (key: string): string[] => takes.get(key)!.pcm.map(pack), draw: (title: string, a: string, s?: string, b?: string): string => draw(title, takes.get(a)!, s ? takes.get(s) : undefined, b ? takes.get(b) : undefined), forget: (): void => takes.clear() };
declare global { interface Window { listen: typeof api; ready: boolean } }
window.listen = api; window.ready = true;

// --- by hand -----------------------------------------------------------------------------------------------------------
if (!new URLSearchParams(location.search).has('tool')) {
  const hud = document.querySelector<HTMLElement>('#hud')!, line = document.createElement('div'), settings = new Settings(), game = new Game(FIRST, 7, settings), sound = new Sound(() => new AudioContext({ latencyHint: 'interactive' }), settings); game.parts.push(sound); if (!game.startOnWave(300, 600, 300)) game.start(300, 600);
  (window as unknown as { sound: Sound }).sound = sound;
  const button = (name: string, f: () => void): void => { const b = document.createElement('button'); b.textContent = name; b.onclick = f; hud.append(b); }; let n = 0, quiet = false;
  button('start', () => { sound.start(); game.flow.go('play'); }); button('tap', () => sound.tap()); button('surf sample', () => sound.sample('surf')); button('music sample', () => sound.sample('music')); button('ladder', () => sound.ladder(n++)); button('menu', () => game.flow.cover(game.flow.over === 'menu' ? 'none' : 'menu')); button('hidden', () => { quiet = !quiet; sound.hush(quiet); }); button('sand', () => { if (!game.flow.go('beach')) { game.flow.go('print'); game.flow.go('play'); } }); button('hour + 1', () => { game.clock.hour = (game.clock.hour + 1) % 24; }); hud.append(line);
  let last = performance.now(); const loop = (now: number): void => { if (!game.flow.still) game.step((now - last) / 1000); last = now; const b = game.board; line.textContent = `hour ${game.clock.hour.toFixed(2)}   ${b.mode}   curl ${b.d.toFixed(1)} m   cover ${b.cover.toFixed(2)}   load ${b.load.toFixed(2)}\nband ${sound.band.mode}, ${sound.band.part}, ${sound.band.chord}   baked ${sound.baked}\nnodes ${sound.desk?.nodes ?? 0}   notes ${sound.players?.count ?? 0}   splashes ${sound.water?.count ?? 0}`; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
