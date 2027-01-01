// The screens by themselves: dev/screens.html without a sea (?sea=0), on the dev server that is already running
// (npm run dev; another address goes in SCREENS_URL). Without one these tests are skipped, never started here.
// Accessibility rows 5 to 7, 9 to 11, 14, 15, 18 of design/accessibility-requirements.md, as far as screens go.
import { expect, test, type Page } from '@playwright/test';

const base = `${process.env.SCREENS_URL ?? 'http://localhost:5199'}/dev/screens.html`;
test.beforeAll(async () => { const there = await fetch(base).then((r) => r.ok, () => false); test.skip(!there, `no dev server at ${base}`); });
test.beforeEach(async ({ page }) => { await page.routeWebSocket('**', () => {}); }); // a save elsewhere must not reload the page

interface Look { said: string[]; flow: { stage: string; over: string; cover(o: string): void }; settings: { now: Record<string, unknown> }; input: { hands: { lean: number; low: boolean }; handLine(id: string): string }; kept(): { id: string }[] }
declare global { interface Window { look: Look; pad: { axes: number[]; buttons: number[] } } }
const errors: string[] = [];
async function open(page: Page, query = ''): Promise<void> { errors.length = 0; page.on('pageerror', (e) => errors.push(e.message)); await page.goto(`${base}?sea=0&${query}`); await page.waitForFunction(() => 'look' in window); await page.waitForTimeout(120); }
const flow = (page: Page): Promise<string> => page.evaluate(() => `${window.look.flow.stage} ${window.look.flow.over}`);
const focus = (page: Page): Promise<string> => page.evaluate(() => { const a = document.activeElement as HTMLElement; if (a.closest('.mark')) return 'Menu'; const row = a.closest('.row'); return ((row?.querySelector('.name') ?? a.querySelector('.words') ?? a).textContent || a.getAttribute('aria-label')) ?? ''; });
/** Waits until nothing on the page moves any more but the board that bobs for ever: a box measured while a page of the menu slides in is up to 24 px off, and a drag reckoned from it ends one stop too far. */
const still = (page: Page): Promise<void> => page.evaluate(async () => { await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))); });
const said = (page: Page): Promise<string[]> => page.evaluate(() => window.look.said.splice(0));
test.afterEach(() => { expect(errors).toEqual([]); });

/** Every control is 44 px, 8 px from the next and in the picture; no words are cut. */
async function fits(page: Page, where: string): Promise<void> {
  const bad = await page.evaluate(() => {
    const out: string[] = [], /** Not scrolled out of the list, wholly or in part. */ inside = (e: Element): boolean => { const p = e.closest('.pages')?.getBoundingClientRect(), r = e.getBoundingClientRect(); return !p || (r.top >= p.top - 1 && r.bottom <= p.bottom + 1); }, seen = (e: Element): boolean => { const s = getComputedStyle(e); return e.getClientRects().length > 0 && s.visibility === 'visible' && s.pointerEvents !== 'none' && !e.closest('[inert]') && inside(e); }, all = [...document.querySelectorAll('.ui button, .ui .slider')].filter(seen).filter((e) => !e.matches('.day') || e.hasAttribute('data-near')).map((e) => ({ e, name: (e.querySelector('.name') ?? e).textContent || e.className, r: e.getBoundingClientRect() }));
    for (const a of all) { if (a.r.width < 44 || a.r.height < 44) out.push(`${a.name} is ${a.r.width.toFixed()} x ${a.r.height.toFixed()}`); if (a.r.left < -0.5 || a.r.right > innerWidth + 0.5) out.push(`${a.name} leaves the picture`); }
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => { const x = Math.max(a.r.left, b.r.left) - Math.min(a.r.right, b.r.right), y = Math.max(a.r.top, b.r.top) - Math.min(a.r.bottom, b.r.bottom); if (Math.max(x, y) < 7.5 && !a.e.matches('.mark') && !b.e.matches('.mark')) out.push(`${a.name} and ${b.name} are ${Math.max(x, y).toFixed(1)} apart`); }));
    for (const r of document.querySelectorAll('.ui .row.choice:has(.about)')) { const w = r.querySelector(".value[aria-checked='true'] .words")!, t = r.querySelector('.about')!, s = getComputedStyle(w, '::before'), g = document.createRange(); if (!w.getClientRects().length) continue; g.selectNodeContents(t); const l = g.getClientRects()[0]!, gap = l.top + 0.23 * parseFloat(getComputedStyle(t).fontSize) - (w.getBoundingClientRect().bottom - parseFloat(s.bottom)); if (gap < 1.5) out.push(`the stroke under "${w.textContent}" is ${gap.toFixed(1)} from "${t.textContent}"`); }
    for (const w of document.querySelectorAll('.ui .words, .ui .name, .ui .key, .ui p, .ui h2')) { const r = w.getBoundingClientRect(); if (w.getClientRects().length && getComputedStyle(w).visibility === 'visible' && !w.matches('.unseen') && !w.closest('[inert]') && (r.left < 0 || r.right > innerWidth)) out.push(`"${w.textContent}" is cut`); } return out;
  }); expect(bad, where).toEqual([]);
}
/** Goes through every screen with its fingers. */
async function tour(page: Page, words: string, where: string): Promise<void> {
  await open(page, `words=${words}&muted=1`); await fits(page, `${where} title ${words}`); await page.locator('.mark').tap(); await page.waitForTimeout(300); await fits(page, `${where} menu ${words}`);
  for (const name of ['How to ride', 'The shelf', 'Sound', 'Comfort']) { await page.getByRole('button', { name, exact: true }).tap(); await page.waitForTimeout(500); await fits(page, `${where} ${name} ${words}`); if (name === 'The shelf') { await page.locator('.day[data-near]').tap(); await page.waitForTimeout(400); await fits(page, `${where} one print ${words}`); await page.getByRole('button', { name: 'Back' }).tap(); await page.waitForTimeout(300); } await page.getByRole('button', { name: 'Back' }).tap(); await page.waitForTimeout(300); }
  await open(page, `words=${words}&stage=print`); await page.waitForTimeout(900); await fits(page, `${where} print ${words}`);
}
test('the press that starts the ride already steers, and its low waits', async ({ page }) => {
  await open(page); expect(await flow(page)).toBe('title none'); await expect(page.getByText('Press any key to ride')).toBeVisible(); await page.keyboard.down('ArrowRight'); expect(await flow(page)).toBe('play none'); await page.waitForTimeout(60); expect(await page.evaluate(() => window.look.input.hands.lean)).toBe(1);
  await open(page); await page.keyboard.down('Space'); await page.waitForTimeout(60); expect(await flow(page)).toBe('play none'); expect(await page.evaluate(() => window.look.input.hands.low)).toBe(false); await page.keyboard.up('Space'); await page.keyboard.down('Space'); await page.waitForTimeout(60); expect(await page.evaluate(() => window.look.input.hands.low)).toBe(true);
  await open(page); await page.mouse.click(600, 300); expect(await flow(page)).toBe('play none');
});

test('title: the small line never lies on the board, and the board stays whole, in low narrow windows and on both sides', async ({ page }) => {
  await open(page, 'words=large&muted=1'); await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[640, 360], [568, 320], [844, 390]] as const) { await page.setViewportSize({ width, height }); await page.waitForTimeout(60);
    for (const side of ['left', 'right']) for (const line of ['Press any key to ride', 'Press any button to ride']) { const at = await page.evaluate(({ side, line }) => { const t = document.querySelector<HTMLElement>('.ui .title')!, ride = t.querySelector('.ride')!, w = ride.querySelector('.words')!, g = document.createRange(), box = (e: Element) => { g.selectNodeContents(e); return g.getBoundingClientRect(); }; t.dataset.side = side; w.textContent = line; const b = ride.getBoundingClientRect(), l = box(w), s = box(t.querySelector('.small')!); return { apart: Math.max(s.left - b.right, b.left - s.right, s.top - b.bottom, b.top - s.bottom), inside: Math.min(l.left - b.left, b.right - l.right), edge: Math.min(b.left, s.left, innerWidth - b.right, innerWidth - s.right, innerHeight - s.bottom) }; }, { side, line });
      const where = `${width} x ${height}, ${side}, "${line}"`; expect(at.apart, `${where}: small line and board`).toBeGreaterThan(-3); expect(at.inside, `${where}: words on the board`).toBeGreaterThan(8); expect(at.edge, `${where}: from the edge`).toBeGreaterThan(4); } }
});
test('title: Tab goes ride, menu; Enter opens it and the focus comes back', async ({ page }) => {
  await open(page); await page.keyboard.press('Tab'); expect(await focus(page)).toBe('Press any key to ride'); await page.keyboard.press('Tab'); expect(await focus(page)).toBe('Menu'); await page.keyboard.press('Enter'); expect(await flow(page)).toBe('title menu'); expect(await focus(page)).toBe('Back to the sea'); await page.keyboard.press('Escape'); expect(await flow(page)).toBe('title none'); expect(await focus(page)).toBe('Menu');
});

test('the whole menu by keyboard, in the listed order, with nothing outside reachable', async ({ page }) => {
  await open(page); await page.keyboard.press('Escape'); const all = ['Back to the sea', 'Just watch', 'Hold this light', 'Board', 'How to ride', 'The shelf', 'Sound', 'Comfort', 'Full screen', 'Menu'], seen: string[] = [];
  for (let i = 0; i < all.length + 1; i++) { seen.push(await focus(page)); await page.keyboard.press('Tab'); } expect(seen).toEqual([...all, 'Back to the sea']);
  await page.keyboard.press('Escape'); await page.waitForTimeout(60); await page.keyboard.press('Escape'); for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowDown'); expect(await focus(page)).toBe('Hold this light'); await page.keyboard.press('ArrowRight'); expect(await page.evaluate(() => window.look.settings.now.hold)).toBe(true); await page.keyboard.press('ArrowRight'); expect(await page.evaluate(() => window.look.settings.now.hold)).toBe(true); await page.keyboard.press('Space'); expect(await page.evaluate(() => window.look.settings.now.hold)).toBe(false);
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown'); expect(await focus(page)).toBe('Sound'); await page.keyboard.press('Enter'); expect(await focus(page)).toBe('All'); await page.keyboard.press('End'); await expect(page.getByRole('slider', { name: 'All' })).toHaveAttribute('aria-valuetext', '100'); await page.keyboard.press('Home'); expect(await page.evaluate(() => window.look.settings.now.all)).toBe(0); await expect(page.getByRole('slider', { name: 'All' })).toHaveAttribute('aria-valuetext', 'Off');
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight'); const all2 = await page.evaluate(() => window.look.settings.now.all); expect(all2).toBeGreaterThanOrEqual(30); expect(all2).toBeLessThanOrEqual(70);
  await page.keyboard.press('Escape'); expect(await flow(page)).toBe('title menu'); expect(await focus(page)).toBe('Sound'); await page.keyboard.press('Escape'); expect(await flow(page)).toBe('title none');
});

test('screen readers meet a dialog with names, roles and values', async ({ page }) => {
  await open(page); await expect(page.getByRole('img', { name: 'A surfer on an open sea' })).toBeAttached(); await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Menu' })).toMatchAriaSnapshot(`
    - dialog "Menu":
      - button "Back to the sea"
      - button "Just watch"
      - text: Hold this light
      - radiogroup "Hold this light":
        - radio "Off" [checked]
        - radio "On"
      - text: The sun stays where it is, however long you ride. Board
      - radiogroup "Board":
        - radio "Egg" [checked]
        - radio "Fish"
        - radio "Log"
      - text: Round and easy. A bit of everything.
      - button "How to ride"
      - button "The shelf"
      - button "Sound"
      - button "Comfort"
      - button "Full screen"
  `);
  await page.getByRole('button', { name: 'The shelf' }).click(); await expect(page.getByRole('button', { name: /^Print of the day: Gull Island, .*30 December 2026$/ })).toBeVisible();
});

test('a pad reaches everything', async ({ page }) => {
  await page.addInitScript(() => { window.pad = { axes: [0, 0, 0, 0], buttons: Array(17).fill(0) as number[] }; navigator.getGamepads = () => [{ connected: true, axes: window.pad.axes, buttons: window.pad.buttons.map((value) => ({ value, pressed: value > 0.5, touched: false })) }] as unknown as Gamepad[]; });
  await open(page); await page.evaluate(() => dispatchEvent(new Event('gamepadconnected'))); const press = async (i: number): Promise<void> => { await page.evaluate((n) => { window.pad.buttons[n] = 1; }, i); await page.waitForTimeout(70); await page.evaluate((n) => { window.pad.buttons[n] = 0; }, i); await page.waitForTimeout(70); };
  await press(9); expect(await flow(page)).toBe('title menu'); for (let i = 0; i < 7; i++) await press(13); expect(await focus(page)).toBe('Comfort'); await press(0); expect(await focus(page)).toBe('Lens'); await press(15); expect(await page.evaluate(() => window.look.settings.now.lens)).toBe('calm'); await press(1); expect(await focus(page)).toBe('Comfort'); await press(1); expect(await flow(page)).toBe('title none'); await expect(page.getByText('Press any button to ride')).toBeVisible();
  await press(9); await press(0); expect(await flow(page)).toBe('title none'); await page.evaluate(() => { window.pad.buttons[0] = 1; }); await page.waitForTimeout(70); expect(await flow(page)).toBe('play none'); expect(await page.evaluate(() => window.look.input.hands.low)).toBe(false); await page.evaluate(() => { window.pad.buttons[0] = 0; window.pad.axes[0] = -1; }); await page.waitForTimeout(70); expect(await page.evaluate(() => window.look.input.hands.lean)).toBe(-1);
});

test('changing keys: taken ones are refused, new ones are named in the hints and kept', async ({ page }) => {
  await open(page); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'How to ride' }).click(); await page.getByRole('button', { name: 'Change keys' }).click(); const row = page.getByRole('button', { name: /^Lean left/ });
  await row.click(); await expect(row).toContainText('Press a key'); await page.keyboard.press('KeyD'); await expect(row).toContainText('That one is taken.'); await page.keyboard.press('KeyJ'); await expect(row).toContainText('J'); await page.getByRole('button', { name: /^Lean right/ }).click(); await page.keyboard.press('KeyL'); const low = page.getByRole('button', { name: /^Low/ }); await low.focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Space'); await expect(low).toContainText('Space'); await expect(low).not.toContainText('Press'); await low.click(); await page.keyboard.press('KeyK');
  await open(page); expect(await page.evaluate(() => ['lean', 'low', 'tube'].map((id) => window.look.input.handLine(id)))).toEqual(['J and L', 'Hold K, then let go', 'Hold K']); await page.keyboard.down('KeyJ'); await page.waitForTimeout(60); expect(await page.evaluate(() => window.look.input.hands.lean)).toBe(-1); await page.keyboard.up('KeyJ');
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'How to ride' }).click(); await page.getByRole('button', { name: 'Change keys' }).click(); await low.click(); await page.keyboard.press('Escape'); await expect(low).toContainText('K'); await page.getByRole('button', { name: 'As they were' }).click(); await expect(low).toContainText('Space, S or down arrow');
});

test('sound: M, the small line, and the slider that turns it on again', async ({ page }) => {
  await open(page, 'muted=1'); await expect(page.getByText('Sound is off. Press M for sound.')).toBeVisible(); await page.keyboard.press('KeyM'); await expect(page.getByText('Sound is off')).toBeHidden(); expect(await flow(page)).toBe('title none'); await page.keyboard.press('KeyM');
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Sound', exact: true }).click(); const all = page.getByRole('slider', { name: 'All' }); await expect(all).toHaveAttribute('aria-valuetext', 'Off'); await all.focus(); await page.keyboard.press('ArrowRight'); await expect(all).toHaveAttribute('aria-valuetext', '80'); expect(await page.evaluate(() => window.look.settings.now.muted)).toBe(false);
  await still(page); const box = (await page.locator('.slider').nth(1).locator('.track').boundingBox())!; await said(page); await page.mouse.move(box.x + box.width, box.y + 24); await page.mouse.down(); for (let i = 1; i <= 20; i++) { await page.mouse.move(box.x + box.width * (1 - i / 40), box.y + 24); await page.waitForTimeout(20); } await page.mouse.up(); expect(await page.evaluate(() => window.look.settings.now.surf)).toBe(50); const samples = (await said(page)).filter((s) => s === 'sample surf').length; expect(samples).toBeGreaterThan(0); expect(samples).toBeLessThan(6);
});

test('the print: held keys do not press its button, saving answers in its own words, one press goes on', async ({ page }) => {
  await open(page, 'stage=beach'); await page.keyboard.down('Space'); const heard: string[] = []; const hears = async (w: string): Promise<boolean> => { heard.push(...await said(page)); return heard.some((s) => s.startsWith(w)); }; await expect.poll(() => hears('hurry')).toBe(true); await expect.poll(() => flow(page)).toBe('print none'); await expect.poll(() => hears('add ')).toBe(true); await expect.poll(() => focus(page)).toBe('One more wave'); await page.keyboard.up('Space'); await page.waitForTimeout(100); await page.keyboard.press('Enter'); expect(await flow(page)).toBe('print none');
  await page.waitForTimeout(800); await page.keyboard.press('ArrowDown'); expect(await focus(page)).toBe('Save this print'); const file = page.waitForEvent('download'); await page.keyboard.press('Enter'); expect((await file).suggestedFilename()).toBe('one-more-wave-2026-12-30-gull-island.png'); await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible(); await expect(page.getByRole('img', { name: /^Print of the day: Gull Island/ })).toBeVisible();
  await page.keyboard.press('ArrowUp'); await expect(page.getByRole('button', { name: 'Save this print' })).toBeVisible(); await page.keyboard.press('Escape'); expect(await flow(page)).toBe('print menu'); await expect(page.getByRole('button', { name: 'Just watch' })).toBeHidden(); await page.keyboard.press('Escape'); await expect.poll(() => focus(page)).toBe('One more wave'); await page.keyboard.press('Enter'); await expect.poll(() => flow(page)).toBe('play none');
});

test('a browser that refuses the picture says how to keep it', async ({ page }) => { await open(page, 'stage=print&png=no'); await page.waitForTimeout(700); await page.getByRole('button', { name: 'Save this print' }).click(); await expect(page.getByRole('button', { name: 'Press and hold the print' })).toBeVisible(); });

test('letting a day go asks once, in its own words', async ({ page }) => {
  await open(page); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'The shelf' }).click(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); const gone = page.getByRole('button', { name: /^Let it go/ }); await gone.click(); await expect(gone).toHaveText('Let it go for good'); await page.getByRole('button', { name: 'Save this print' }).focus(); await expect(gone).toHaveText('Let it go'); await gone.click(); await gone.click(); expect(await page.evaluate(() => window.look.kept().map((d) => d.id))).toEqual(['day-0', 'day-2', 'day-3', 'day-4', 'day-5']); await expect(page.locator('.day')).toHaveCount(5);
  await open(page, 'days=0'); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'The shelf' }).click(); await expect(page.getByText('Ride onto the sand and the day will stand here.')).toBeVisible();
});

for (const how of ['keys', 'thumb']) test(`shelf: the print chosen by ${how} stays the chosen one, in the middle, in a window of another shape`, async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 }); await open(page, 'days=8'); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'The shelf' }).click(); await page.waitForTimeout(500); const third = page.locator('.day').nth(2);
  if (how === 'keys') { await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); } else await page.evaluate(() => { const r = document.querySelector('.days')!, d = r.children[2] as HTMLElement; r.scrollTo({ left: d.offsetLeft + d.offsetWidth / 2 - r.clientWidth / 2, behavior: 'instant' }); }); await expect(third).toHaveAttribute('data-near', '');
  for (const [width, height] of [[390, 844], [1280, 720], [640, 360]]) { await page.setViewportSize({ width: width!, height: height! }); await page.waitForTimeout(400); await expect(third, `${width} x ${height}`).toHaveAttribute('data-near', ''); expect(await third.evaluate((d) => { const r = d.parentElement!.getBoundingClientRect(), b = d.getBoundingClientRect(); return Math.abs(b.left + b.width / 2 - r.left - r.width / 2); }), `${width} x ${height}`).toBeLessThan(20); }
});

test('a hidden tab stops the sea; any key goes on and steers', async ({ page }) => {
  await open(page, 'stage=play'); const hide = (on: boolean): Promise<void> => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, on); await hide(true); expect(await flow(page)).toBe('play hidden'); await hide(false); await expect(page.getByText('Take a breath.')).toBeVisible(); await expect(page.getByText('Any key to go on')).toBeVisible(); await page.keyboard.down('ArrowLeft'); expect(await flow(page)).toBe('play none'); await page.waitForTimeout(60); expect(await page.evaluate(() => window.look.input.hands.lean)).toBe(-1); await expect(page.getByText('Take a breath.')).toBeHidden();
  await open(page); await hide(true); await hide(false); expect(await flow(page)).toBe('title none');
});

test('after the menu Space belongs to the rider again', async ({ page }) => { await open(page, 'stage=play'); await page.locator('.mark').click(); expect(await flow(page)).toBe('play menu'); await page.locator('.beside').click({ position: { x: 100, y: 100 } }); expect(await flow(page)).toBe('play none'); await page.keyboard.down('Space'); await page.waitForTimeout(60); expect(await flow(page)).toBe('play none'); expect(await page.evaluate(() => window.look.input.hands.low)).toBe(true); });

test('the picture goes away and comes back', async ({ page }) => { await open(page, 'trouble=lost'); await expect(page.getByText('The picture went away. One moment.')).toBeVisible(); await page.evaluate(() => document.querySelector('canvas')!.dispatchEvent(new Event('webglcontextrestored'))); await expect(page.getByText('The picture went away. One moment.')).toBeHidden(); });

test('a browser without WebGL 2 gets a set page, laid over everything', async ({ page }) => { await open(page, 'trouble=missing'); const alert = page.getByRole('alert'); await expect(alert).toContainText('This sea needs WebGL 2'); expect(await alert.evaluate((e) => { const r = e.getBoundingClientRect(); return [getComputedStyle(e).backgroundColor, r.width === innerWidth, r.height === innerHeight]; })).toEqual(['rgb(244, 233, 214)', true, true]); await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible(); });

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test('targets are 44 px and 8 px apart, large words are never cut', async ({ page }) => {
    for (const words of ['normal', 'large']) await tour(page, words, '320 x 640');
  });
  test('nor in a phone on its side, in a small window or in a large one at twice its size', async ({ page }) => {
    test.slow(); for (const [w, h] of [[844, 390], [640, 360], [960, 540]] as const) { await page.setViewportSize({ width: w, height: h }); await tour(page, 'large', `${w} x ${h}`); }
  });
  test('the small line brings the sound back without starting the ride; a thumb on the sea starts it', async ({ page }) => { await open(page, 'muted=1'); await page.getByText('Sound is off. Touch here for sound.').tap(); expect(await flow(page)).toBe('title none'); expect(await page.evaluate(() => window.look.settings.now.muted)).toBe(false); await page.touchscreen.tap(160, 200); expect(await flow(page)).toBe('play none'); });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('a row answers over its whole width; "Back" and the cross lie under the thumb; the page says when more follows', async ({ page }) => {
    await open(page); await page.locator('.mark').tap(); await page.waitForTimeout(300); const at = async (row: string, share: number): Promise<void> => { const b = (await page.locator('.panel .row', { hasText: row }).first().boundingBox())!; expect(b.height).toBeGreaterThanOrEqual(48); await page.touchscreen.tap(b.x + b.width * share, b.y + b.height / 2); await page.waitForTimeout(300); };
    await at('Board', 0.4); expect(await page.evaluate(() => window.look.settings.now.board)).toBe('fish'); await expect(page.getByText('Short and quick to turn.')).toBeVisible(); await at('Comfort', 0.9); await expect(page.getByRole('dialog', { name: 'Comfort' })).toBeVisible();
    for (const [name, side] of [['Back', 0], ['Menu', 1]] as const) { const b = (await page.getByRole('button', { name, exact: true }).boundingBox())!; expect(b.y, name).toBeGreaterThan(844 * 0.8); expect(b.x + b.width / 2 > 195, name).toBe(side === 1); }
    await page.getByRole('button', { name: 'Back', exact: true }).tap(); await page.waitForTimeout(300); expect(await page.locator('.panel[data-more]').count()).toBe(0); await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(300); expect(await page.locator('.panel[data-more]').count()).toBe(1); await page.locator('.pages').evaluate((e) => { e.scrollTop = 9999; }); await page.waitForTimeout(200); expect(await page.locator('.panel[data-more]').count()).toBe(0);
  });
  test('upright the print reaches down to the sand she sits on, its buttons under it and in the picture', async ({ page }) => {
    test.slow(); for (const [w, h] of [[390, 844], [320, 640], [360, 660], [768, 1024]] as const) for (const words of ['normal', 'large']) { await page.setViewportSize({ width: w, height: h }); await open(page, `stage=print&words=${words}`); await page.waitForTimeout(900); const tall = await page.locator('.print .sheet').evaluate((e) => (e as HTMLElement).offsetTop + (e as HTMLElement).offsetHeight), go = (await page.getByRole('button', { name: 'One more wave' }).boundingBox())!, save = (await page.getByRole('button', { name: 'Save this print' }).boundingBox())!, where = `${w}x${h} ${words}`; expect(tall / h, where).toBeGreaterThan(0.73); expect(go.y, where).toBeGreaterThan(tall); expect(save.y + save.height, where).toBeLessThanOrEqual(h); }
  });
});

test('lying, the two buttons of the print keep to the sand left of her, in every window', async ({ page }) => { // she sits at 34% of the width and reaches 14% of the height to the left
  test.slow(); for (const [w, h] of [[568, 320], [640, 360], [844, 390], [1024, 768], [1280, 720], [1920, 1080]] as const) for (const words of ['normal', 'large']) { await page.setViewportSize({ width: w, height: h }); await open(page, `stage=print&words=${words}`); await page.waitForTimeout(900); for (const name of ['One more wave', 'Save this print']) { const b = page.getByRole('button', { name }), r = (await b.boundingBox())!, where = `${name} ${w}x${h} ${words}`; expect(r.x, where).toBeGreaterThanOrEqual(8); expect(r.x + r.width, where).toBeLessThanOrEqual(0.34 * w - 0.14 * h + 1); expect(r.y + r.height, where).toBeLessThanOrEqual(h); expect(r.height, where).toBeGreaterThanOrEqual(44); expect(await b.evaluate((e) => { const w = document.createRange(); w.selectNodeContents(e.querySelector('.words')!); return w.getBoundingClientRect().width - e.getBoundingClientRect().width; }), where).toBeLessThanOrEqual(0); }
    expect(await page.locator('.deeds .filled').evaluate((e) => { const o = e.getBoundingClientRect(), g = document.createRange(), f = parseFloat(getComputedStyle(e).fontSize); g.selectNodeContents(e.querySelector('.words')!); return Math.max(...[...g.getClientRects()].flatMap((l) => [l.left, l.right].flatMap((x) => [-0.3, 0.3].map((d) => ((2 * x - o.left - o.right) / o.width) ** 2 + ((l.top + l.bottom + 2 * (0.03 + d) * f - o.top - o.bottom) / o.height) ** 2)))); }), `the letters keep inside the oval, 1 is its rim, ${w}x${h} ${words}`).toBeLessThan(1); }
});
test('the left hand alone: W A S D and Space go through the menu; a held Enter answers once', async ({ page }) => {
  await open(page); await page.keyboard.press('Escape'); const now = (k: string): Promise<unknown> => page.evaluate((n) => window.look.settings.now[n], k); for (let i = 0; i < 3; i++) await page.keyboard.press('KeyS'); await page.keyboard.press('KeyW'); expect(await focus(page)).toBe('Hold this light');
  for (let i = 0; i < 12; i++) await page.keyboard.down('Enter'); await page.keyboard.up('Enter'); expect(await now('hold')).toBe(true); await page.keyboard.press('KeyA'); expect(await now('hold')).toBe(false); // twelve presses would have left it off
  for (let i = 0; i < 4; i++) await page.keyboard.press('KeyS'); expect(await focus(page)).toBe('Sound'); await page.keyboard.press('Space'); expect(await focus(page)).toBe('All'); await page.keyboard.press('Home'); await page.keyboard.down('KeyD'); await page.waitForTimeout(900); await page.keyboard.up('KeyD'); expect(await now('all')).toBeGreaterThanOrEqual(30); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); expect(await flow(page)).toBe('title none');
});
test('"How to ride" follows the choices; "Hear the hints again" says that it has heard, and takes its words back', async ({ page }) => {
  await open(page); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Comfort' }).click(); await page.getByRole('radio', { name: 'Press', exact: true }).click(); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'How to ride' }).click(); await expect(page.getByText('Up arrow or W, down arrow or S once she stands')).toBeVisible(); const b = page.getByRole('button', { name: 'Hear the hints again' }); await b.click(); const told = page.getByRole('button', { name: 'You will hear them again' }); await expect(told).toBeVisible(); await expect(told.locator('[aria-live=polite]')).toHaveCount(1); await expect(b).toBeVisible({ timeout: 4500 }); await b.click(); await expect(told).toBeVisible(); await page.keyboard.press('Tab'); await expect(b).toBeVisible({ timeout: 500 });
});

test('lens calm: words only fade', async ({ page }) => { await open(page, 'lens=calm'); await page.keyboard.press('Escape'); const moved = await page.evaluate(async () => { const out = new Set<string>(); for (let i = 0; i < 20; i++) { await new Promise((r) => requestAnimationFrame(r)); for (const e of document.querySelectorAll('.panel, .page, .title')) { const t = getComputedStyle(e).transform; if (t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)') out.add(`${e.className} ${t}`); } } return [...out]; }); expect(moved).toEqual([]); });
