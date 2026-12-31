// The release's evidence: one picture of every promise, from the running game. node tools/evidence.mjs [names…] [--url=http://localhost:5199/] [--dir=production/qa/evidence/release-1]
// Every scene is staged: a visit, a place set by hand, the ghost or keys, then so many sixtieths of a second. The same build gives the same picture. Needs `npm run dev`.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, quiet, SOFTWARE_GL } from './browser.mjs';
const args = process.argv.slice(2), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d, names = args.filter((a) => a[0] !== '-');
const WIDE = [1280, 720], TALL = [390, 844], wave = (name, ahead, frames, hour, size = WIDE) => ({ hour, size, stage: 'wave', at: [name, ahead], steps: [frames] });
/** Steps: a number runs so many sixtieths of a second, +Key holds, -Key lets go, !Key presses; cover, sits, up run until the lip is over her, she sits, the eye is out of the water, the print is there. `day` gives her the rides of a day from dev/print.days.json. */
const SCENES = {
  title: { hour: 17.15, steps: [216], words: true },
  'giant-far': { hour: 16, stage: 'far', at: ['Cathedral', 450], steps: [20] },
  'giant-face': wave('Cathedral', 26, 150, 16), 'giant-tube': { ...wave('Cathedral', 26, 30, 16), steps: ['cover'] }, 'giant-phone': wave('Cathedral', 26, 150, 16, TALL),
  wave: wave('Glass House', 12, 200, 12), tube: { hour: 17.4, steps: [870, '!Space', '+Space', 312] }, night: wave('Glass House', 12, 200, 22),
  push: { hour: 10, stage: 'flat', steps: ['+Space', 40, '-Space', 40, '+Space', 40, '-Space', 40, '+Space', 40, '-Space', 40, '+Space', 34] },
  sitting: { hour: 17.6, stage: 'flat', steps: ['sits'] }, rip: { hour: 14, stage: 'rip', at: [0], steps: [90] }, fall: { hour: 12, stage: 'fall', at: ['Glass House', 12], steps: [75] }, 'fall-up': { hour: 12, stage: 'fall', at: ['Glass House', 12], steps: ['up'] },
  'beach-day': { hour: 12, query: 'at=Palm%20Cay%20Sand', steps: [72] }, 'beach-gold': { hour: 17.4, query: 'at=Gull%20Sand', steps: [72] }, 'beach-night': { hour: 21.5, query: 'at=Long%20Sand', steps: [72] },
  print: { hour: 18, day: '6', query: 'at=Gull%20Sand', steps: ['print', 240], words: true }, 'print-phone': { hour: 18, day: '6', query: 'at=Gull%20Sand', steps: ['print', 240], words: true, size: TALL },
};
const UNTIL = { print: 'g.flow.stage === "print"', cover: 'g.board.cover > 0.85', sits: 'g.board.sitting >= 1', up: 'g.lens.under < 0.2 && g.board.mode !== "under"' };
/** Puts her where the scene wants her; runs in the page. */
function stage({ stage: how, at }) {
  const g = window.sim, w = g.world, b = g.board, reef = (n) => w.layout.reefs.find((q) => q.name === n);
  if (how === 'flat') { g.flow.go('play'); g.ghostly = false; g.start(w.layout.start[0] ?? 504, (w.layout.start[1] ?? 1620) - 300, -1.57, 260); g.lens.jump(); return 'flat water'; }
  if (how === 'rip') { const [a, c] = w.layout.rips[at[0]].path; g.flow.go('play'); g.ghostly = false; g.start(a[0], a[1], Math.atan2(c[1] - a[1], c[0] - a[0]), 260); g.lens.jump(); return 'in the rip'; }
  const r = reef(at[0]), side = r.right ? 1 : -1; g.flow.go('watch'); w.settle(r.x, r.z);
  for (let t = 240; t < 600; t += 0.25) {
    w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); const q = w.sea.breaks.find((k) => k.reef.name === r.name && (side > 0 ? k.zetaR : k.zetaL) > 14 && (side > 0 ? k.zetaR : k.zetaL) < 20); if (!q) continue;
    const x = side > 0 ? q.xr : q.xl, s = side > 0 ? q.sizeR : q.sizeL; if (r.deep && s < 2.4) continue;
    if (how === 'far') { const z = w.sea.crestZ(q.line, x), hx = x + side * at[1] * 0.6, hz = z - at[1] * 0.8; g.flow.go('play'); g.ghostly = false; g.start(hx, hz, Math.atan2(z - hz, x - hx), t); } else b.place(x + side * at[1] * Math.max(1, s / 2), q.line, -3 * Math.max(1, s), 12, 0.4, side);
    g.lens.jump(); if (how === 'fall') { g.step(1 / 60); g.ghostly = false; g.flow.go('play'); b.fall(); } return `at ${t} s, size ${s.toFixed(2)}`;
  } return 'NO WAVE';
}
const url = opt('url', 'http://localhost:5199/'), dir = opt('dir', 'production/qa/evidence/release-1'); mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ args: SOFTWARE_GL });
for (const [name, s] of Object.entries(SCENES)) {
  if (names.length && !names.includes(name)) continue; const [width, height] = s.size ?? WIDE, tall = height > width, page = await browser.newPage({ viewport: { width, height }, hasTouch: tall, isMobile: tall }); page.on('pageerror', (e) => console.log('ERROR', e.message));
  await page.route('**/src/main.ts*', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace('install({', 'window.sim = game; install({') }); });
  await page.addInitScript(() => localStorage.setItem('omw.her', JSON.stringify({ version: 1, value: 1 }))); if (s.day) await page.addInitScript((d) => localStorage.setItem('omw.day', JSON.stringify({ version: 1, value: { hour: d.hour, bearing: -1.2, x: 0, z: 0, rides: d.rides, from: d.from } })), { ...JSON.parse(readFileSync('dev/print.days.json', 'utf8'))[s.day], hour: s.hour });
  await quiet(page); await page.goto(`${url}?manual=1${s.day ? '' : '&fresh=1'}&level=0&seed=7${s.day ? '' : `&hour=${s.hour}`}${s.query ? '&' + s.query : ''}`); await page.waitForFunction('window.sim && window.game?.step', null, { timeout: 90_000 });
  if (!s.words) await page.addStyleTag({ content: '[role=status], .mark { visibility: hidden !important }' });
  const told = s.stage ? await page.evaluate(stage, s) : '';
  for (const k of s.steps) { if (UNTIL[k]) await page.evaluate(([k, test]) => { const done = new Function('g', 'return ' + test); for (let i = 0; i < 9000 && !done(window.sim); i++) window.game.step(1, false); }, [k, UNTIL[k]]); else if (typeof k === 'number') for (let n = k; n > 0; n -= 120) await page.evaluate((m) => window.game.step(m, false), Math.min(n, 120)); else await page.evaluate(([how, key]) => (how === '!' ? window.game.press(key) : window.game.hold(key, how === '+')), [k[0], k.slice(1)]); }
  await page.evaluate(() => window.game.step(1, true)); await page.waitForTimeout(1200); await page.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 84, timeout: 90_000 });
  console.log(name.padEnd(12), told, await page.evaluate(() => { const g = window.sim, b = g.board; return `${g.flow.stage} ${b.mode} ${b.speed.toFixed(1)} m/s, cover ${b.cover.toFixed(1)}, sits ${b.sitting.toFixed(1)}, ${b.o.st.brk?.reef.name ?? 'no wave'}`; })); await page.close();
}
await browser.close();
