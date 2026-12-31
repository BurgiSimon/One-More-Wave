// The pictures of README.md, taken from the running game: node tools/portraits.mjs [title tube fire] [--url=http://localhost:5199/] [--size=1600x900] [--dir=docs]
// Every scene is a visit, a seed and keys pressed at fixed moments, so the same build gives the same picture. Needs `npm run dev`.
import { mkdirSync } from 'node:fs';
import { chromium, quiet, SOFTWARE_GL } from './browser.mjs';
const args = process.argv.slice(2), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d, names = args.filter((a) => a[0] !== '-');
/** Steps: a number runs so many sixtieths of a second, +Key holds, -Key lets go, !Key presses. */
const SCENES = {
  title: ['fresh=1&seed=7&hour=17.15', 1, [216]],
  tube: ['fresh=1&seed=7&hour=17.4', 1, [870, '!Space', '+Space', 312]],
  fire: ['fresh=1&seed=7&hour=18.6&at=Gull%20Sand', 1, [Number(opt('fire', 60))]],
};
const [width, height] = opt('size', '1600x900').split('x').map(Number), url = opt('url', 'http://localhost:5199/'), dir = opt('dir', 'docs'); mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ args: SOFTWARE_GL });
for (const [name, [query, her, steps]] of Object.entries(SCENES)) {
  if (names.length && !names.includes(name)) continue; const page = await browser.newPage({ viewport: { width, height } }); page.on('pageerror', (e) => console.log('ERROR', e.message));
  await page.addInitScript((k) => localStorage.setItem('omw.her', JSON.stringify({ version: 1, value: k })), her); await quiet(page); await page.goto(`${url}?manual=1&${query}`); await page.waitForFunction('window.game && window.game.step', null, { timeout: 60_000 });
  if (name !== 'title') await page.addStyleTag({ content: '[role=status], .mark { visibility: hidden !important }' });
  for (const s of steps) { if (typeof s === 'number') for (let k = s; k > 0; k -= 120) await page.evaluate((n) => window.game.step(n, false), Math.min(k, 120)); else await page.evaluate(([how, key]) => (how === '!' ? window.game.press(key) : window.game.hold(key, how === '+')), [s[0], s.slice(1)]); }
  await page.evaluate(() => window.game.step(1, true)); await page.waitForTimeout(1200); await page.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 86 }); console.log(`${dir}/${name}.jpg`); await page.close();
}
await browser.close();
