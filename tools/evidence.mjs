// The release's evidence: one picture of every promise, from the running game. node tools/evidence.mjs [names…] [--url=http://localhost:5199/] [--dir=production/qa/evidence/release-1]
// Every scene is staged: a visit, a place set by hand, the ghost or keys, then so many sixtieths of a second. The same build gives the same picture. Needs `npm run dev`.
// Each scene runs twice: once without drawing, to know how long it is, and once with its last second drawn, thirty pictures, because light lingers from one picture to the next (src/gfx/linger.ts, brake.ts).
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, quiet, SOFTWARE_GL } from './browser.mjs';
const args = process.argv.slice(2), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d, names = args.filter((a) => a[0] !== '-');
const TALL = [390, 844], UP = Math.PI / 2, days = JSON.parse(readFileSync(new URL('../dev/print.days.json', import.meta.url), 'utf8'));
const wave = (name, ahead, steps, hour, more = {}) => ({ hour, stage: 'wave', at: [name, ahead], steps: [steps].flat(), ...more }), near = (hour, x, z, a, ...steps) => ({ hour, stage: 'near', at: [x, z, a], steps }), sand = (hour, name, ...steps) => ({ hour, query: `at=${encodeURIComponent(name)}`, steps });
const ALONE = '@g.flow.go("play"); g.ghostly = false', COVER = '?g.board.cover > 0.85', PRINT = '?g.flow.stage === "print"', MENU = [200, '!Space', 120, '%300', '!Escape', 30, '%700'], THUMB = [200, '*190 500', 120, '%300', '*354 36', 30, '%700'];
/** Steps: a number runs so many sixtieths of a second; +Key holds, -Key lets go, !Key presses; *x y touches; =Words clicks the button with these words; ?js runs on until it is true, ~words until the words on the sea match; @js does it once; %ms is real time for the page's own movements. `day` gives her the rides of a day from dev/print.days.json, `shelf` all of those days. */
const SCENES = {
  title: { hour: 17.15, steps: [216], words: true }, 'title-phone': { hour: 17.15, steps: [216], words: true, size: TALL },
  wave: wave('Glass House', 12, 200, 12), 'wave-small': wave('Thimble', 10, 120, 9.5, { pick: 'least' }), 'wave-tall': wave('Barn Door', 14, 120, 15, { pick: 'most' }), 'wave-dawn': wave('Keyhole', 12, 150, 6.2), night: wave('Glass House', 12, 200, 22),
  tube: { hour: 17.4, steps: [870, '!Space', '+Space', 312] }, track: wave('The Shoulder', 12, ['?Math.abs(g.board.lean) > 0.8', 14], 17), air: wave('Glass House', 12, ['?g.board.mode === "air"', ALONE, '+Space', 16], 15.5),
  'giant-coming': { hour: 15, stage: 'hill', at: ['Old Mountain', 50, 15], steps: [404] }, 'giant-far': { hour: 16, stage: 'far', at: ['Cathedral', 450], steps: [20] }, 'giant-near': { hour: 16, stage: 'far', at: ['Cathedral', 190], steps: [20] },
  'giant-face': wave('Cathedral', 26, 150, 16), 'giant-phone': wave('Cathedral', 26, 150, 16, { size: TALL }), 'giant-tube': wave('Cathedral', 26, [30, COVER], 16), 'giant-tube-deep': wave('Cathedral', 26, [30, COVER, 75], 16),
  push: { hour: 10, stage: 'flat', steps: [...Array(3).fill(['+Space', 40, '-Space', 40]).flat(), '+Space', 34] }, 'push-fast': near(10, 504, 1000, -UP, ...Array(8).fill(['+Space', 45, '-Space', 45]).flat()),
  rip: { hour: 14, stage: 'rip', at: [0], steps: [90] }, sitting: { hour: 17.6, stage: 'flat', steps: ['?g.board.sitting >= 1'] },
  fall: { hour: 12, stage: 'fall', at: ['Glass House', 12], steps: [75] }, 'fall-up': { hour: 12, stage: 'fall', at: ['Glass House', 12], steps: ['?g.lens.under < 0.2 && g.board.mode !== "under"'] },
  'board-fish': wave('Keyhole', 12, 150, 11, { board: 'fish' }), 'board-log': wave('Keyhole', 12, 150, 11, { board: 'log' }),
  pelicans: wave('Milk Run', 14, [60, '@const c = g.parts.find((p) => p.company).company; c.call("pelicans"); c.call("dolphins")', 540], 16.8),
  arch: { ...near(15, 1170, 1311, UP, '~The Eye', 70), words: true }, stacks: { ...near(17.5, 2405, 1800, UP, 150), words: true }, 'rock-foam': near(11, 2405, 1890, UP, 20), lighthouse: { ...near(21.5, 910, 400, UP, 150), words: true },
  'bell-buoy': near(17, 1882, 560, UP, 100), boat: { hour: 10, stage: 'boat', at: [52], steps: [200] }, jetty: near(11, 1758, 850, 0.25, 60),
  'beach-day': sand(12, 'Palm Cay Sand', 72), 'beach-dusk': sand(18.9, 'Palm Cay Sand', 72), 'beach-gold': sand(17.4, 'Gull Sand', 72), 'beach-edge': sand(13, 'Gull Sand', 215), 'beach-long-sand': sand(16.5, 'Long Sand', 200), 'beach-night': sand(21.5, 'Long Sand', 72),
  camp: sand(17.6, 'Long Sand', '?g.flow.stage === "beach"', 300), print: { ...sand(18, 'Gull Sand', PRINT, 240), day: '6', words: true }, 'print-phone': { ...sand(18, 'Gull Sand', PRINT, 240), day: '6', words: true, size: TALL },
  'hint-wave': { hour: 16.5, stage: 'flat', steps: ['~Here comes a wave|Rested', 50], words: true }, 'hint-next': { ...near(16.5, 504, 1320, UP, '~next one comes', 20), words: true, low: true },
  'hint-beach': { ...wave('Doorstep', 12, [ALONE, 840, '@g.start(1761, -40, Math.PI / 2, g.world.sea.t); g.lens.jump()', 110, '+ArrowLeft', 16, '-ArrowLeft', 6, '+ArrowRight', 16, '-ArrowRight', '~See the (fire|smoke)', 50], 17.2), words: true },
  captions: { ...wave('Glass House', 14, ['@g.settings.set("captions", true)', '~(lip is throwing|wave breaks)', 30], 10), words: true },
  menu: { hour: 17, steps: MENU, words: true }, 'menu-phone': { hour: 17, steps: THUMB, words: true, size: TALL }, comfort: { hour: 17, steps: [...MENU, '=Comfort', 30, '%900'], words: true },
  sound: { hour: 17, steps: [...MENU, '=Sound', 30, '%900'], words: true }, 'change-keys': { hour: 17, steps: [...MENU, '=How to ride', 30, '%900', '=Change keys', 30, '%900'], words: true }, 'no-webgl': { bare: true },
  'tube-phone': { hour: 17.4, steps: [870, '!Space', '+Space', 312], size: TALL }, 'air-phone': wave('Glass House', 12, ['?g.board.mode === "air"', ALONE, '+Space', 16], 15.5, { size: TALL }), 'fall-phone': { hour: 12, stage: 'fall', at: ['Glass House', 12], steps: [75], size: TALL },
  'how-to-ride': { hour: 17, steps: [...MENU, '=How to ride', 30, '%900'], words: true }, 'how-to-ride-phone': { hour: 17, steps: [...THUMB, '=How to ride', 30, '%900'], words: true, size: TALL }, shelf: { hour: 17, shelf: true, steps: [...MENU, '=The shelf', 30, '%1200'], words: true },
};
/** Puts her where the scene wants her; runs in the page. */
function stage({ stage: how, at, pick }) {
  const g = window.sim, w = g.world, b = g.board, put = (x, z, a, t = 260) => { g.flow.go('play'); g.ghostly = false; g.start(x, z, a, t); g.lens.jump(); return `at ${x | 0}, ${z | 0}`; };
  if (how === 'flat') return put(w.layout.start[0] ?? 504, (w.layout.start[1] ?? 1620) - 300, -1.57);
  if (how === 'rip') { const [a, c] = w.layout.rips[at[0]].path; return put(a[0], a[1], Math.atan2(c[1] - a[1], c[0] - a[0])); }
  if (how === 'near') return put(at[0], at[1], at[2]);
  if (how === 'boat') { g.step(1 / 60); const all = g.parts.find((p) => p.boats).boats, q = (all.find((k) => k.course.pace) ?? all[0]).at; return put(q.x - at[0], q.z - at[0] * 0.6, Math.atan2(0.6, 1)); }
  const r = w.layout.reefs.find((q) => q.name === at[0]), side = r.right ? 1 : -1; g.flow.go('watch'); w.settle(r.x, r.z); let best = null;
  for (let t = 240; t < 600; t += 0.25) {
    w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); const q = w.sea.breaks.find((k) => k.reef.name === r.name && (side > 0 ? k.zetaR : k.zetaL) > 14 && (side > 0 ? k.zetaR : k.zetaL) < 20); if (!q) continue;
    const x = side > 0 ? q.xr : q.xl, s = side > 0 ? q.sizeR : q.sizeL; if (r.deep && s < 2.4) continue; const c = { t, x, s, line: q.line, z: w.sea.crestZ(q.line, x) };
    if (!pick) { best = c; break; } if (!best || (pick === 'most' ? s > best.s : s < best.s)) best = c;
  }
  if (!best) return 'NO WAVE'; const { t, x, s, line, z } = best; w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null);
  if (how === 'hill') put(x + side * at[1], z - 260, Math.PI / 2, t - at[2]); else if (how === 'far') { const hx = x + side * at[1] * 0.6, hz = z - at[1] * 0.8; put(hx, hz, Math.atan2(z - hz, x - hx), t); } else { b.place(x + side * at[1] * Math.max(1, s / 2), line, -3 * Math.max(1, s), 12, 0.4, side); g.lens.jump(); }
  if (how === 'fall') { g.step(1 / 60); g.ghostly = false; g.flow.go('play'); b.fall(); } return `at ${t} s, size ${s.toFixed(2)}`;
}
/** Runs up to 90 sixtieths, until the thing waited for is true; `low` pushes the board with a slow beat of the low key meanwhile. Runs in the page. */
function until([kind, test, low]) {
  const g = window.sim, done = kind === '?' ? new Function('g', 'return ' + test) : () => [...document.querySelectorAll('[role=status]')].some((e) => new RegExp(test).test(e.textContent));
  for (let i = 0; i < 90; i++) { if (done(g)) { if (low) window.game.hold('Space', false); return true; } if (low && i % 45 === 0) window.game.hold('Space', i === 0); window.go(1); } return false;
}
const url = opt('url', 'http://localhost:5199/'), dir = opt('dir', 'production/qa/evidence/release-1'), keep = (page, key, value) => page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`omw.${key}`, JSON.stringify({ version: 1, value })]); mkdirSync(dir, { recursive: true });
/** A slow machine draws behind the game's back and never catches up, unless every second of the game waits for the picture's own work. */
const settle = (page) => page.evaluate(() => { const gl = document.querySelector('canvas').getContext('webgl2'); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); });
const browser = await chromium.launch({ args: SOFTWARE_GL }); let bad = 0;
/** Plays a scene up to its end and draws every step from number `from` on. Gives back the page, how many steps it took, and what there is to tell. */
async function play(s, from) {
  const [width, height] = s.size ?? [1280, 720], tall = height > width, page = await browser.newPage({ viewport: { width, height }, hasTouch: tall, isMobile: tall }); page.on('pageerror', (e) => { bad++; console.log('ERROR', e.message); });
  await page.route('**/src/main.ts*', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace('install({', 'window.sim = game; install({') }); });
  await keep(page, 'her', 1); if (s.day) { const d = days[s.day]; await keep(page, 'day', { hour: s.hour, bearing: -1.2, x: 0, z: 0, rides: d.rides, from: d.from }); } if (s.shelf) await keep(page, 'shelf', Object.values(days).map((d, k) => ({ ...d, id: `${d.id}-${k}` })));
  await quiet(page); await page.goto(`${url}?manual=1${s.day ? '' : `&fresh=1&hour=${s.hour}`}&level=0&seed=7${s.query ? '&' + s.query : ''}`); await page.waitForFunction('window.sim && window.game?.step', null, { timeout: 120_000 });
  await page.evaluate((from) => { window.taken = 0; window.go = (m, draw = false) => { for (; m > 0; ) { const on = draw || window.taken >= from, k = Math.min(m, on ? 2 : from - window.taken); window.game.step(k, on); window.taken += k; m -= k; } }; }, from);
  if (!s.words) await page.addStyleTag({ content: '[role=status], .mark { visibility: hidden !important }' }); if (s.board) await page.evaluate((k) => window.sim.settings.set('board', k), s.board); if (s.day) await page.evaluate((h) => { window.sim.clock.hour = h; }, s.hour);
  let told = s.stage ? await page.evaluate(stage, s) : ''; if (told === 'NO WAVE') bad++;
  for (const k of s.steps) {
    if (typeof k === 'number') { for (let n = k; n > 0; n -= 20) { await page.evaluate((m) => window.go(m), Math.min(n, 20)); await settle(page); } continue; }
    const how = k[0], what = k.slice(1);
    if (how === '?' || how === '~') { let n = 0, ok = false; while (n < 12000 && !ok) { ok = await page.evaluate(until, [how, what, s.low]); n += 90; await settle(page); } if (!ok) { bad++; told += ` NEVER ${what}`; } }
    else if (how === '@') await page.evaluate((js) => new Function('g', js)(window.sim), what); else if (how === '*') await page.touchscreen.tap(...what.split(' ').map(Number));
    else if (how === '=') await page.getByRole('button', { name: what }).or(page.getByText(what, { exact: true })).first().evaluate((e) => (e.closest('button') ?? e).click());
    else if (how === '%') { await page.evaluate(() => window.go(1, true)); await page.waitForTimeout(Number(what)); } else await page.evaluate(([h, key]) => (h === '!' ? window.game.press(key) : window.game.hold(key, h === '+')), [how, what]);
  }
  await page.evaluate(() => window.go(1, true)); await settle(page); return { page, told, taken: await page.evaluate(() => window.taken) };
}
for (const [name, s] of Object.entries(SCENES)) {
  if (names.length && !names.includes(name)) continue;
  try {
    if (s.bare) { // a browser without WebGL 2 gets a page of words instead of the game
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); await quiet(page); await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind.startsWith('webgl') ? null : get.call(this, kind, ...rest); }; });
      await page.goto(url); await page.getByRole('alert').waitFor({ timeout: 120_000 }); await page.waitForTimeout(1200); await page.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 84 }); console.log(name.padEnd(18), (await page.getByRole('alert').innerText()).replace(/\s+/g, ' ')); await page.close(); continue;
    }
    const first = await play(s, Infinity); await first.page.close(); const { page, told, taken } = await play(s, first.taken - 60); if (taken !== first.taken) { bad++; console.log(name, 'ERROR', first.taken, 'steps without drawing,', taken, 'with'); }
    await page.waitForTimeout(1200); await page.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 84, timeout: 150_000 });
    console.log(name.padEnd(18), told, await page.evaluate(() => { const g = window.sim, b = g.board; return `${g.flow.stage} ${b.mode} ${b.speed.toFixed(1)} m/s, hour ${g.clock.hour.toFixed(1)}, cover ${b.cover.toFixed(1)}, ${b.o.st.brk?.reef.name ?? 'no wave'}; ${[...document.querySelectorAll('[role=status]')].map((e) => e.textContent.trim()).filter(Boolean).join(' | ')}`; }));
    await page.close();
  } catch (e) { bad++; console.log(name, 'FAILED', e.message.split('\n')[0]); }
}
await browser.close(); process.exit(bad ? 1 : 0);
