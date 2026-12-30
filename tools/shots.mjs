// Photographs a page of the game: node tools/shots.mjs name "?query" [name "?query" ...] [--size=1280x720] [--url=...]
import { mkdirSync } from 'node:fs';
import { chromium, quiet, SOFTWARE_GL } from './browser.mjs';
const args = process.argv.slice(2), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d, list = args.filter((a) => !a.startsWith('--'));
const [w, h] = opt('size', '1280x720').split('x').map(Number), url = opt('url', 'http://localhost:5199/'), dir = opt('dir', 'shots'); mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ args: SOFTWARE_GL }), page = await browser.newPage({ viewport: { width: w, height: h } });
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Automatic fallback/.test(m.text())) console.log(m.type(), m.text().slice(0, 2500)); }); let broken = false; page.on('pageerror', (e) => { broken = true; console.log('ERROR', e.stack); }); page.on('response', (r) => { if (r.status() >= 500) { broken = true; console.log(r.status(), r.url()); } });
for (let i = 0; i < list.length; i += 2) { const t = Date.now(); await quiet(page); await page.goto(url + list[i + 1]); const end = Date.now() + Number(opt('wait', '50')) * 1000; while (!broken && Date.now() < end && !(await page.evaluate('window.ready').catch(() => false))) await new Promise((r) => setTimeout(r, 150)); if (broken) break; await page.screenshot({ path: `${dir}/${list[i]}.png` }); console.log(list[i], Date.now() - t, 'ms'); }
await browser.close();
