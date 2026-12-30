// Plays the game from the command line, one stretch at a time, so that somebody
// who only sees pictures can still ride: the page stays open between calls and
// time stands still while nobody plays.
//
//   node tools/play.mjs anna --open "?fresh=1&seed=3" --size=640x360 [--touch] &   opens the page; leave it running in the background
//   node tools/play.mjs anna "press Space; hold KeyD; wait 1.2; let KeyD; film 6 0.5"
//   node tools/play.mjs anna "words; state; quit"
//
// wait S          the game goes on for S seconds
// hold / let K    a key goes down / comes up (KeyboardEvent.code: KeyA, Space, ArrowLeft ...)
// press K         a short press
// look            one picture                      film N S   N pictures, S seconds apart, as one sheet
// touch X Y / move X Y / lift       a finger, in CSS pixels      click "Words"   a button by its words
// words           everything that can be read on the screen now      state      what the game says about itself
// size W H        turns the phone or changes the window              quit       closes the page
import { createServer, request } from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { chromium, quiet, SOFTWARE_GL } from './browser.mjs';

const args = process.argv.slice(2), opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d, name = args[0], dir = `shots/${name}`, door = `${dir}/port`;
if (!name) { console.log('node tools/play.mjs <name> --open "?query" | node tools/play.mjs <name> "commands"'); process.exit(1); }

if (args[1] !== '--open') { // a player: hand the commands to the open page
  if (!existsSync(door)) { console.log(`nothing is open under the name "${name}"`); process.exit(1); }
  const say = request({ host: '127.0.0.1', port: Number(readFileSync(door, 'utf8')), method: 'POST' }, (r) => { r.setEncoding('utf8'); r.on('data', (d) => process.stdout.write(d)); });
  say.on('error', (e) => { console.log(e.message); process.exit(1); }); say.end(args[1] ?? 'state');
} else {
  mkdirSync(dir, { recursive: true }); const query = args[2]?.startsWith('?') ? args[2] : '?fresh=1', [w, h] = opt('size', '640x360').split('x').map(Number), touch = args.includes('--touch');
  const browser = await chromium.launch({ args: SOFTWARE_GL }), context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }), page = await context.newPage(), wrong = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|fallback|KHR_parallel/.test(m.text())) wrong.push(m.text().slice(0, 400)); }); page.on('pageerror', (e) => wrong.push(`ERROR ${e.message}`));
  await quiet(page); await page.goto(`${opt('url', 'http://localhost:5199/')}${query}&manual=1`); await page.waitForFunction('window.game && window.game.step', null, { timeout: 60_000 }); await page.evaluate('window.game.step(3)');
  let n = 0, time = 0, finger = null; const cdp = touch ? await context.newCDPSession(page) : null;
  const wait = async (sec, draw = true) => { const steps = Math.max(1, Math.round(sec * 60)); time += steps / 60; for (let i = 0; i < steps; i += 30) await page.evaluate(([k, d]) => window.game.step(k, d), [Math.min(30, steps - i), draw && i + 30 >= steps]); };
  const picture = async () => { const f = `${dir}/${String(n++).padStart(3, '0')}.png`; await page.screenshot({ path: f, timeout: 100_000 }); return f; };
  const point = async (type) => { const points = finger ? [finger] : []; if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: points }); else if (type === 'move') await page.mouse.move(finger.x, finger.y); else if (type === 'down') { await page.mouse.move(finger.x, finger.y); await page.mouse.down(); } else await page.mouse.up(); };
  const does = {
    wait: ([s]) => wait(Number(s)), hold: ([k]) => page.keyboard.down(k), let: ([k]) => page.keyboard.up(k), press: async ([k]) => { await page.keyboard.down(k); await wait(0.05, false); await page.keyboard.up(k); },
    look: async () => { await wait(1 / 60); return `picture ${await picture()} at ${time.toFixed(1)} s`; },
    film: async ([count = '6', every = '0.5']) => { const files = []; for (let i = 0; i < Number(count); i++) { await wait(Number(every)); files.push(await picture()); } const sheet = `${dir}/sheet-${n}.png`; execFileSync('node', ['tools/sheet.mjs', sheet, w > h ? '3' : '6', ...files]); return `sheet ${sheet}, ${count} pictures ${every} s apart, up to ${time.toFixed(1)} s`; },
    touch: ([x, y]) => { finger = { x: Number(x), y: Number(y) }; return point('down'); }, move: ([x, y]) => { finger = { x: Number(x), y: Number(y) }; return point('move'); }, lift: () => { finger = null; return point('up'); },
    click: async (rest) => { await page.getByRole('button', { name: rest.join(' ').replaceAll('"', '') }).first().click({ timeout: 8000 }); await wait(0.05); },
    words: async () => { await wait(1 / 60); return page.evaluate(() => { const out = []; const seen = (e) => { for (let q = e; q; q = q.parentElement) { const s = getComputedStyle(q); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.15) return false; } const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight; }; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const t = walk.currentNode, s = t.textContent.trim(), e = t.parentElement; if (s && !['SCRIPT', 'STYLE'].includes(e.tagName) && seen(e)) out.push(`${e.closest('button') ? '[button] ' : ''}${s}`); } return out.join('\n') || '(no words)'; }); },
    state: async () => JSON.stringify(await page.evaluate(() => ({ scene: window.game.scene, ...window.game.state })), (_k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)),
    size: ([a, b]) => page.setViewportSize({ width: Number(a), height: Number(b) }),
  };
  const server = createServer(async (q, r) => {
    let text = ''; for await (const d of q) text += d; let end = false;
    for (const line of text.split(';').map((s) => s.trim()).filter(Boolean)) {
      const [verb, ...rest] = line.split(/\s+/); if (verb === 'quit') { end = true; break; } if (!does[verb]) { r.write(`unknown: ${verb}\n`); continue; }
      try { const said = await does[verb](rest); if (typeof said === 'string') r.write(`${said}\n`); } catch (e) { r.write(`${line}: ${e.message.split('\n')[0]}\n`); }
    }
    for (const s of wrong.splice(0)) r.write(`the page says: ${s}\n`); r.end(); if (end) await shut();
  });
  const shut = async () => { if (existsSync(door)) unlinkSync(door); server.close(); await browser.close(); process.exit(0); };
  process.on('SIGTERM', shut); process.on('SIGINT', shut); server.listen(0, '127.0.0.1', () => { writeFileSync(door, String(server.address().port)); console.log(`"${name}" is open, ${w} x ${h}`); });
}
