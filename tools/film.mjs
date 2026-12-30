// Films the game step by step: node tools/film.mjs name "?query" --every=1 --count=9 [--skip=0] [--size=960x540] [--hold=Space,...]
import { mkdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import { chromium, quiet, SOFTWARE_GL } from './browser.mjs';
const args = process.argv.slice(2), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d, [name, query] = args.filter((a) => !a.startsWith('--'));
const [w, h] = opt('size', '960x540').split('x').map(Number), every = Number(opt('every', 1)), count = Number(opt('count', 9)), skip = Number(opt('skip', 0)), dir = `shots/${name}`; mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ args: SOFTWARE_GL }), page = await browser.newPage({ viewport: { width: w, height: h } }); let bad = false;
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Automatic fallback/.test(m.text())) console.log(m.type(), m.text().slice(0, 2000)); }); page.on('pageerror', (e) => { bad = true; console.log('ERROR', e.stack); });
await quiet(page); await page.goto(opt('url', 'http://localhost:5199/') + query + (query.includes('?') ? '&' : '?') + 'manual=1'); for (let i = 0; i < 200 && !bad && !(await page.evaluate('!!(window.game && window.game.step)')); i++) await new Promise((r) => setTimeout(r, 100));
const step = async (sec, draw) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i += 30) await page.evaluate(([k, d]) => window.game.step(k, d), [Math.min(30, n - i), draw && i + 30 >= n]); };
const files = []; if (skip) await step(skip, false);
for (let i = 0; i < count && !bad; i++) { await step(i ? every : 1 / 60, true); const f = `${dir}/${String(i).padStart(2, '0')}.png`; await page.screenshot({ path: f, timeout: 100_000 }); files.push(f); const s = await page.evaluate('window.game.state'); console.log(i, Object.entries(s).filter(([, v]) => typeof v !== 'object').map(([k, v]) => `${k}=${typeof v === 'number' ? v.toFixed(1) : v}`).join(' ')); }
await browser.close(); if (files.length) execFileSync('node', ['tools/sheet.mjs', `${dir}/sheet.png`, opt('cols', '3'), ...files], { stdio: 'inherit' });
