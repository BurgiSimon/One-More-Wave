// The screens over a still sea: dev/screens.html?stage=title|play|watch|beach|print. Not part of the game.
//   days=0..24 prints on the shelf, day=1|6|18|24 which one ends, none=1 a day without a ride, lasting=0 no storage,
//   words=large, lens=calm, muted=1, sea=0 no picture at all (quick), live=1 the sea moves, trouble=missing|lost
import { stage, num } from './stage.ts';
import days from './print.days.json' with { type: 'json' };
import { params } from '../src/hook.ts';
import { Input } from '../src/input/input.ts';
import { altText, fileName, paint } from '../src/print/paint.ts';
import type { DayPrint } from '../src/print/print.ts';
import { noPicture, watchPicture } from '../src/ui/cover.ts';
import { Screens } from '../src/ui/screens.ts';

const { game, picture } = stage(), { flow, settings } = game, canvas = document.querySelector('canvas')!, sample = days as unknown as Record<string, DayPrint>, said: string[] = [];
const places = ['Gull Island', 'Lantern Rock', 'Long Sand', 'Three Sisters', 'Pelican Stack', 'Quiet Bay'], order = ['6', '1', '18', '24', '6', '1'];
let kept: DayPrint[] = Array.from({ length: num('days', 6) }, (_, i) => ({ ...(sample[order[i % 6]!] ?? sample['6']!), id: `day-${i}`, place: places[i % 6]!, date: `2026-12-${String(30 - i).padStart(2, '0')}` }));
const shelf = { days: () => kept, add: (d: DayPrint) => { kept = [d, ...kept].slice(0, 24); said.push(`add ${d.id}`); }, remove: (id: string) => { kept = kept.filter((d) => d.id !== id); said.push(`remove ${id}`); }, lasting: params.get('lasting') !== '0' };
const press = { paint, fileName, altText, async png(day: DayPrint): Promise<Blob> { const c = document.createElement('canvas'); c.width = 1800; c.height = 2400; paint(c.getContext('2d')!, day); return new Promise((ok, no) => c.toBlob((b) => (b && params.get('png') !== 'no' ? ok(b) : no(new Error('refused'))), 'image/png')); } };
if (params.has('words')) settings.set('words', params.get('words') as 'large'); if (params.has('lens')) settings.set('lens', params.get('lens') as 'calm'); if (params.has('muted')) settings.set('muted', params.get('muted') === '1');
const input = new Input(canvas, settings), screens = new Screens(document.body, { flow, settings, input, shelf, press, sound: { tap: () => said.push('tap'), sample: (w) => said.push(`sample ${w}`), ladder: (i) => { said.push(`note ${i}`); } }, pickHour: (h) => { said.push(`hour ${h}`); game.pickHour(h); }, hurry: () => { said.push('hurry'); flow.go('print'); }, hintsAgain: () => said.push('hints') });
const at = params.get('stage') ?? 'title'; if (at !== 'title') { if (at !== 'watch') flow.go('play'); if (at === 'beach' || at === 'print') flow.go('beach'); if (at === 'print') flow.go('print'); } else { flow.go('title'); game.lens.mode = 'title'; game.lens.jump(); }
game.moment.day = params.has('none') ? null : sample[params.get('day') ?? '6'] ?? null; game.parts.push(screens); game.ghostly = at === 'title' || at === 'watch';
if (params.has('trouble')) { if (params.get('trouble') === 'missing') noPicture(document.body); else { watchPicture(canvas, screens.el, (there) => said.push(`picture ${there}`)); canvas.dispatchEvent(new Event('webglcontextlost')); } }
const live = params.get('live') === '1', sea = params.get('sea') !== '0'; if (!live && sea) { game.parts.push(picture); game.step(1 / 60); }
let last = performance.now(); const loop = (now: number): void => { const dt = Math.min(0.1, (now - last) / 1000); last = now; input.update(dt, game.board.mode === 'air', game.board.mode === 'under'); if (live) { if (flow.playing) input.give(game.hands); picture.draws = !flow.still || game.turning; game.step(dt); } else { const m = game.moment; flow.step(dt); m.dt = dt; m.t += dt; screens.update(m); } requestAnimationFrame(loop); };
if (live) game.parts.push(picture); requestAnimationFrame(loop);
Object.assign(window, { look: { said, flow, settings, input, screens, kept: () => kept }, ready: true });
