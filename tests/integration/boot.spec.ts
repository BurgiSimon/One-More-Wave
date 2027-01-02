// The finished page, built into one file and opened from disk, played through the hook of src/hook.ts.
// npm run smoke runs only the @boot test. Pictures are drawn in software here: most steps run without one.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const page0 = process.env.GAME_URL ?? pathToFileURL(resolve('dist-single/index.html')).href;
interface State { t: number; hour: number; carried: boolean; mode: string; x: number; z: number; speed: number; lean: number; ghostly: boolean; rides: number }
const errors: string[] = [];
test.use({ viewport: { width: 640, height: 360 } }); test.setTimeout(90_000);
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); });
test.afterEach(() => { expect(errors).toEqual([]); });

/** Opens the game with its loop standing still; only `run` moves it. */
async function open(page: Page, query = 'fresh=1&seed=7'): Promise<void> { await page.goto(`${page0}?manual=1&${query}`); await page.waitForFunction(() => typeof window.game?.step === 'function', null, { timeout: 45_000 }); }
const run = (page: Page, seconds: number, draw = false): Promise<void> => page.evaluate(([n, d]) => { window.game!.step(n as number, d as boolean); }, [Math.round(seconds * 60), draw]);
const state = (page: Page): Promise<State> => page.evaluate(() => window.game!.state as State);
const scene = (page: Page): Promise<string> => page.evaluate(() => window.game!.scene);

test('opens on the title: the ghost rides, the light stands still, no errors @boot', async ({ page }) => {
  await open(page); await run(page, 0.05, true); expect(await scene(page)).toBe('title'); const size = await page.locator('#game').boundingBox(); expect(size).toMatchObject({ x: 0, y: 0, width: 640, height: 360 }); await expect(page.getByText('Press any key to ride')).toBeVisible();
  const a = await state(page); await run(page, 3); const b = await state(page); expect(b.ghostly).toBe(true); expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(15); expect(b.hour).toBe(17.15);
});

test('the page runs by itself: the sea moves and the picture is not empty @boot', async ({ page }) => {
  test.setTimeout(300_000); /* every picture is drawn without a graphics card here, and a slow machine at GitHub once needed over 90 s for the first ones: this asks whether the sea moves, not how fast */ await page.setViewportSize({ width: 320, height: 180 }); await page.goto(`${page0}?fresh=1&seed=7`); await page.waitForFunction(() => (window.game?.state as { t: number } | undefined)?.t! > 0.4, null, { timeout: 220_000 });
  const s = (await state(page)) as unknown as Record<string, unknown>; for (const [k, v] of Object.entries(s)) if (typeof v !== 'string' && typeof v !== 'boolean') expect(JSON.stringify(v), k).not.toContain('null'); // JSON writes null for what is not a number
  const shot = await page.screenshot({ timeout: 60_000 }), kinds = await page.evaluate(async (b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, seen = new Set<number>(); for (let k = 0; k < d.length; k += 16) seen.add(((d[k]! >> 4) << 8) | ((d[k + 1]! >> 4) << 4) | (d[k + 2]! >> 4)); return seen.size; }, shot.toString('base64'));
  expect(kinds).toBeGreaterThan(60);
});

test('a shared link has a card, and its picture lies beside the published page @boot', async ({ page }) => {
  await page.goto(page0); const card = (k: string): Promise<string | null> => page.locator(`meta[property="og:${k}"]`).getAttribute('content'), picture = new URL((await card('image'))!), home = new URL((await card('url'))!);
  expect(await card('title')).toBe('One More Wave'); expect(await card('description')).toBe(await page.locator('meta[name=description]').getAttribute('content')); expect(picture.href).toBe(new URL('title.jpg', home).href); expect(await page.evaluate(() => document.images.length)).toBe(0);
  if (!process.env.GAME_URL) return; /* the one file has no folder to lie in */ const r = await page.request.get(new URL('title.jpg', page0).href); expect(r.ok()).toBe(true); expect(r.headers()['content-type']).toBe('image/jpeg'); expect((await r.body()).length).toBeGreaterThan(50_000);
});

test('a key takes the board, she can be steered, and the sun moves while the wave carries her', async ({ page }) => {
  await open(page); await run(page, 0.5); await page.keyboard.press('ArrowRight'); expect(await scene(page)).toBe('play'); await run(page, 4); const s = await state(page); expect(s.ghostly).toBe(false); expect(s.carried).toBe(true); expect(s.hour).toBeGreaterThan(17.15);
  await page.keyboard.down('ArrowLeft'); await run(page, 0.4); expect((await state(page)).lean).toBeLessThan(-0.5); await page.keyboard.up('ArrowLeft'); await run(page, 0.8); expect(Math.abs((await state(page)).lean)).toBeLessThan(0.1);
});

test('the same seed and the same hands give the same ride', async ({ page }) => {
  const ride = async (): Promise<State> => { await open(page); await page.evaluate(() => { const g = window.game!; g.step(30, false); g.press('Space'); g.step(60, false); g.hold('ArrowRight', true); g.step(20, false); g.hold('ArrowRight', false); g.step(120, false); }); const { t, hour, mode, x, z, speed } = await state(page); return { t, hour, mode, x, z, speed } as State; };
  expect(await ride()).toEqual(await ride());
});

test('the menu stops the sea and gives it back', async ({ page }) => {
  await open(page); await page.keyboard.press('Space'); await run(page, 1); await page.keyboard.press('Escape'); expect(await scene(page)).toBe('menu'); const a = await state(page); await run(page, 1); expect((await state(page)).t).toBe(a.t); await expect(page.getByRole('button', { name: 'Back to the sea' })).toBeFocused();
  await page.keyboard.press('Escape'); expect(await scene(page)).toBe('play'); await run(page, 1); expect((await state(page)).t).toBeGreaterThan(a.t + 0.5);
});

test('a hidden tab stops everything until the next press', async ({ page }) => {
  await open(page); await page.keyboard.press('Space'); await run(page, 1); const hide = (on: boolean): Promise<void> => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, on);
  await hide(true); expect(await scene(page)).toBe('hidden'); await hide(false); await run(page, 0.1); await expect(page.getByText('Take a breath.')).toBeVisible(); const a = await state(page); await run(page, 1); expect((await state(page)).t).toBe(a.t); await page.keyboard.press('Space'); expect(await scene(page)).toBe('play');
});

test('the next visit goes on with the same evening', async ({ page }) => {
  await page.addInitScript(() => { window.GAME_KEEPS = true; }); await open(page); await page.keyboard.press('Space'); await run(page, 14); const a = await state(page); expect(a.hour).toBeGreaterThan(17.2); await page.keyboard.press('Escape'); await open(page, 'seed=9'); const b = await state(page); expect(b.hour).toBeCloseTo(a.hour, 6); expect(await scene(page)).toBe('title');
});

test('no link can wipe the evening: only a check says that a page with ?fresh, ?hour or ?at keeps (SEC-012)', async ({ page }) => {
  const mine = JSON.stringify({ version: 1, value: { hour: 18, bearing: -1.2, x: 0, z: 0, rides: [] } }); await page.addInitScript((d) => { if (!localStorage.getItem('omw.day')) localStorage.setItem('omw.day', d); }, mine);
  for (const link of ['fresh=1', 'hour=3', 'at=Gull%20Sand']) { await open(page, link); await page.evaluate(() => { dispatchEvent(new Event('pagehide')); }); expect(await page.evaluate(() => localStorage.getItem('omw.day')), link).toBe(mine); }
});

test('the day is on the shelf as soon as the sand has her, also when the page closes before the print', async ({ page }) => {
  const day = (JSON.parse(readFileSync('dev/print.days.json', 'utf8')) as Record<string, { rides: unknown[]; from: number }>)['6']!;
  await page.addInitScript((d) => { if (!localStorage.getItem('omw.day')) localStorage.setItem('omw.day', JSON.stringify({ version: 1, value: { hour: 18, bearing: -1.2, x: 0, z: 0, rides: d.rides, from: d.from } })); }, day);
  await open(page, 'seed=7&at=Gull%20Sand'); for (let i = 0; i < 30 && (await scene(page)) === 'play'; i++) await run(page, 1); expect(await scene(page)).toBe('beach');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('omw.shelf') ?? 'null') as { value: { rides: unknown[] }[] } | null); expect(kept?.value).toHaveLength(1); expect(kept!.value[0]!.rides).toHaveLength(6);
  for (let i = 0; i < 20 && (await scene(page)) !== 'print'; i++) await run(page, 1); await run(page, 0.5); expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('omw.shelf')!) as { value: unknown[] }).value.length)).toBe(1);
});

test('riding onto the sand ends the day with a print, and one press leads back to sea', async ({ page }) => {
  await open(page, 'fresh=1&seed=7&at=Gull%20Sand'); expect(await scene(page)).toBe('play'); for (let i = 0; i < 30 && (await scene(page)) === 'play'; i++) await run(page, 1); expect(await scene(page)).toBe('beach');
  for (let i = 0; i < 20 && (await scene(page)) !== 'print'; i++) await run(page, 1); expect(await scene(page)).toBe('print'); await run(page, 1.5, true); const more = page.getByRole('button', { name: 'One more wave' }); await expect(more).toBeVisible();
  await more.press('Enter'); expect(await scene(page)).toBe('play'); await run(page, 3); const s = await state(page); expect(s.mode).toBe('ride'); expect(s.speed).toBeGreaterThan(4); await page.keyboard.down('ArrowLeft'); await run(page, 0.4); expect((await state(page)).lean).toBeLessThan(-0.5);
});

test('without WebGL 2 the page says so instead of staying empty', async ({ page }) => {
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind.startsWith('webgl') ? null : get.call(this, kind as '2d', ...(rest as [])); } as typeof get; });
  await page.goto(page0); await expect(page.getByRole('alert')).toContainText('This sea needs WebGL 2'); await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('it says so also when the graphics card keeps the first picture back', async ({ page }) => {
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind.startsWith('webgl') ? null : get.call(this, kind as '2d', ...(rest as [])); } as typeof get; window.requestAnimationFrame = () => 0; });
  await page.goto(page0); await expect(page.getByRole('alert')).toContainText('This sea needs WebGL 2');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  for (const [width, height] of [[390, 844], [1280, 720]] as const) test(`the first page says what is missing, at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height }); await page.goto(page0); const line = page.locator('#first noscript p'), box = (await line.boundingBox())!; await expect(line).toHaveText('This sea needs JavaScript.'); await expect(line).toHaveCSS('opacity', '1', { timeout: 20_000 }); await expect(page.locator('#first p[role]')).toBeHidden(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width); expect(box.y + box.height).toBeLessThan(height - 16); expect(box.height).toBeLessThan(40);
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  test('upright: nothing hangs over the edge, and a thumb starts and steers', async ({ page }) => {
    await open(page); await run(page, 0.05, true); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390); await expect(page.getByText('Touch to ride')).toBeVisible();
    await page.touchscreen.tap(200, 500); expect(await scene(page)).toBe('play'); const box = await page.locator('.mark').boundingBox(); expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44);
  });
});
