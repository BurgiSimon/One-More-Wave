// The words over the sea, laid out by the real words.css and Words, without a picture: on dev/screens.html, on the dev
// server that is already running (npm run dev; another address goes in SCREENS_URL). Without one these tests are skipped.
// Accessibility rows 12 and 14 of design/accessibility-requirements.md, as far as hints and captions go.
import { expect, test, type Page } from '@playwright/test';

const base = `${process.env.SCREENS_URL ?? 'http://localhost:5199'}/dev/screens.html`;
test.beforeAll(async () => { const there = await fetch(base).then((r) => r.ok, () => false); test.skip(!there, `no dev server at ${base}`); });
test.beforeEach(async ({ page }) => { await page.routeWebSocket('**', () => {}); }); // a save elsewhere must not reload the page

/** What the page offers: `say` lets these words stand and tells the boxes of the letters, `turned` only the next frame after a change of the window. */
interface Sea { say(hint: string, hand: string, caption: string, touch: boolean): Laid; frame(): Laid; large(on: boolean): void }
/** Left, top, right, bottom of the letters of the hint and of the caption, CSS px. */
interface Laid { hint: number[]; caption: number[]; side: string }
declare global { interface Window { sea: Sea } }

async function open(page: Page): Promise<void> {
  await page.goto(`${base}?sea=0`); await page.waitForFunction(() => 'look' in window); await page.addStyleTag({ content: '.oversea * { transition: none !important; }' });
  await page.evaluate(async () => {
    const at = (path: string): Promise<Record<string, any>> => import(/* @vite-ignore */ path), { Words } = await at('/src/ui/words.ts'), { Game } = await at('/src/game/game.ts'), { SEA } = await at('/src/world/layout.ts'); await document.fonts.load('600 20px Figtree'); await document.fonts.load('400 20px Figtree');
    const game = new Game(SEA, 7), m = game.moment, now = { hint: '', hand: '', caption: '', touch: false }; game.flow.go('play'); game.settings.now.captions = true; const words = new Words(document.body, { settings: game.settings, handLine: () => now.hand, bright: () => ({ dark: 0, light: 0, p95: 0 }), touch: () => now.touch });
    words.hints.step = () => (now.hint ? { id: 'lean', words: now.hint, hand: now.hand ? 'lean' : null } : null); words.captions.step = () => now.caption;
    const box = (kind: string): number[] => { const g = document.createRange(), out = [1e9, 1e9, -1e9, -1e9]; for (const p of document.querySelectorAll(`.oversea .${kind} p`)) { g.selectNodeContents(p); for (const r of g.getClientRects()) { out[0] = Math.min(out[0]!, r.left); out[1] = Math.min(out[1]!, r.top); out[2] = Math.max(out[2]!, r.right); out[3] = Math.max(out[3]!, r.bottom); } } return out; };
    const step = (dt: number): void => { game.lens.aspect = innerWidth / innerHeight; m.dt = dt; words.update(m); };
    window.sea = {
      frame: () => { step(1 / 60); return { hint: box('hint'), caption: box('caption'), side: (document.querySelector('.oversea .says') as HTMLElement).dataset.side ?? '' }; }, large: (on) => game.settings.set('words', on ? 'large' : 'normal'),
      say(hint, hand, caption, touch) { now.hint = now.caption = ''; for (let i = 0; i < 3; i++) step(1); Object.assign(now, { hint, hand, caption, touch }); return this.frame(); },
    };
  });
}
const HINTS = [['Turn toward the wave to climb, away to drop.', 'lean'], ['Here comes a wave. Get low, stand up, and it carries you.', 'low'], ['It is about to throw. Stay low, stay close.', 'tube'], ['Next time you fly, lean to turn. Stay low to hold the board.', 'tube'], ['The dark lane beside the reef runs back out. Turn with it, let go.', ''], ['The night stands still now. It only moves on while a wave carries you.', '']] as const, HAND: Record<string, [keys: string, touch: string]> = { lean: ['Left and right arrows, or A and D', 'Drag a thumb left or right'], low: ['Hold Space, then let go', 'Hold a second thumb, or pull down, then let go'], tube: ['Hold Space', 'Hold a second thumb, or pull down'], '': ['', ''] };
const CAPTIONS = ['A wave breaks behind you', 'A wave breaks to the right', 'The lip is throwing', 'Dolphins behind you'];
/** What is wrong with it in this window. */
const faults = ({ hint: h, caption: c }: Laid, w: number, t: number): string[] => [h[2]! > 0 && (h[0]! < 0 || h[1]! < 0 || h[2]! > w || h[3]! > t) ? `hint cut: ${h.map(Math.round)}` : '', Math.min(c[0]!, c[1]!, w - c[2]!, t - c[3]!) < 16 ? `caption cut: ${c.map(Math.round)}` : '', Math.max(h[0]! - c[2]!, c[0]! - h[2]!, h[1]! - c[3]!, c[1]! - h[3]!) < 4 ? `caption on the hint: ${h.map(Math.round)} and ${c.map(Math.round)}` : ''].filter(Boolean);

test('hint, hand line and caption stand whole and apart, in windows of every shape, normal and large, with keys and touch', async ({ page }) => {
  test.slow(); await open(page); const bad: string[] = [];
  for (const [w, h] of [[320, 640], [320, 568], [390, 844], [400, 225], [480, 270], [568, 320], [640, 360], [740, 360], [844, 390], [1000, 280], [480, 480], [700, 700], [1024, 768], [1920, 1080]] as const) { await page.setViewportSize({ width: w, height: h });
    for (const large of [false, true]) { await page.evaluate((on) => window.sea.large(on), large); for (const touch of [false, true]) { const laid = await page.evaluate(({ list, captions, touch }) => list.flatMap(([words, hand]) => captions.map((c) => window.sea.say(words, hand, c, touch))), { list: HINTS.map(([words, hand]) => [words, HAND[hand]![touch ? 1 : 0]] as const), captions: CAPTIONS, touch }); for (const l of laid) for (const f of faults(l, w, h)) bad.push(`${w} x ${h} ${large ? 'large' : 'normal'} ${touch ? 'touch' : 'keys'} ${f}`); } } }
  expect(bad).toEqual([]);
});

test('a caption alone stands whole, with the margin of the picture, on both sides', async ({ page }) => {
  test.slow(); await open(page); const bad: string[] = [];
  for (const [w, h] of [[320, 640], [390, 844], [400, 225], [568, 320], [640, 360], [844, 390], [700, 700], [1024, 768], [1920, 1080]] as const) { await page.setViewportSize({ width: w, height: h });
    for (const large of [false, true]) { await page.evaluate((on) => window.sea.large(on), large); for (const touch of [false, true]) for (const side of ['left', 'right']) for (const l of await page.evaluate(({ captions, touch, side }) => captions.map((c) => { const says = document.querySelector<HTMLElement>('.oversea .says')!; window.sea.say('', '', '', touch); if (says.dataset.side !== 'middle') says.dataset.side = side; return window.sea.say('', '', c, touch); }), { captions: CAPTIONS, touch, side })) for (const f of faults(l, w, h)) bad.push(`${w} x ${h} ${large ? 'large ' : ''}${touch ? 'touch ' : ''}${side}: ${f}`); } }
  expect(bad).toEqual([]);
});

test('a window that changes its shape has its words laid out anew in the very next frame', async ({ page }) => {
  await open(page); for (const large of [false, true]) { await page.evaluate((on) => window.sea.large(on), large); for (const [from, to] of [[[844, 390], [320, 568]], [[1280, 720], [400, 225]], [[320, 568], [844, 390]], [[390, 844], [640, 360]]] as const) {
    await page.setViewportSize({ width: from[0], height: from[1] }); await page.evaluate(([words, hand, c]) => window.sea.say(words!, hand!, c!, false), [HINTS[0][0], HAND.lean![0], CAPTIONS[0]!]); await page.setViewportSize({ width: to[0], height: to[1] });
    const laid = await page.evaluate(() => new Promise<Laid>((ok) => requestAnimationFrame(() => ok(window.sea.frame())))) /* as the game does it: a frame comes after the news of the window */, way = `${from.join(' x ')} to ${to.join(' x ')}${large ? ' large' : ''}`; expect(faults(laid, to[0], to[1]), way).toEqual([]); expect(laid.side === 'middle', way).toBe(to[0] < to[1]);
  } }
});
