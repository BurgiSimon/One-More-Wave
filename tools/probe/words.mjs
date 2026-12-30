// Contrast of the words over the sea, measured on the finished picture right next
// to the letters: node tools/probe/words.mjs 960x540 6 9 12 15 17.15 19 23
import { chromium, quiet, SOFTWARE_GL } from '../browser.mjs';
const [size = '960x540', ...hours] = process.argv.slice(2), [width, height] = size.split('x').map(Number), browser = await chromium.launch({ args: SOFTWARE_GL }), page = await browser.newPage({ viewport: { width, height } }); await quiet(page);
const read = async ([dark, clear], boxes) => { // `dark`: the letters in magenta; `clear`: the same picture with see-through letters
  const px = async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height); }, lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), lum = (d, o) => 0.2126 * lin(d[o]) + 0.7152 * lin(d[o + 1]) + 0.0722 * lin(d[o + 2]);
  const a = await px(dark), b = await px(clear), W = a.width, paper = lum([255, 246, 230], 0), is = (x, y) => { const o = (y * W + x) * 4; return a.data[o] > 225 && a.data[o + 1] < 30 && a.data[o + 2] > 225; };
  return boxes.map(([name, l, t, r, bt]) => { const out = []; for (let y = Math.max(2, Math.floor(t)); y < Math.min(a.height - 2, bt); y++) for (let x = Math.max(2, Math.floor(l)); x < Math.min(W - 2, r); x++) { if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => is(x + i, y + j))) continue; const q = lum(b.data, (y * W + x) * 4); out.push((Math.max(q, paper) + 0.05) / (Math.min(q, paper) + 0.05)); } out.sort((p, q) => p - q); return `${name}: median ${out[out.length >> 1]?.toFixed(1)}, worst 5% ${out[Math.floor(out.length * 0.05)]?.toFixed(1)}, worst 1% ${out[Math.floor(out.length * 0.01)]?.toFixed(1)}`; });
};
for (const hour of hours) {
  await page.goto(`http://localhost:5199/?fresh=1&seed=7&manual=1&hour=${hour}`); await page.waitForFunction('window.game && window.game.step', null, { timeout: 60_000 }); await page.evaluate('window.game.step(90)'); await page.waitForTimeout(900);
  const measure = async (what, picks) => {
    const boxes = await page.evaluate((list) => list.flatMap((q) => { const e = document.querySelector(q); if (!e?.textContent.trim()) return []; const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return [[q, b.left, b.top, b.right, b.bottom]]; }), picks), tint = await page.addStyleTag({ content: `${picks.join(',')} { color: #f0f !important; text-shadow: none !important; }` }), dark = (await page.screenshot({ timeout: 60_000 })).toString('base64');
    await tint.evaluate((e, c) => { e.textContent = c; }, `${picks.join(',')} { color: transparent !important; }`); const clear = (await page.screenshot({ path: `shots/words-${hour}-${what}.png`, timeout: 60_000 })).toString('base64'); await tint.evaluate((e) => e.remove()); console.log(hour, (await page.evaluate(`(${read})(${JSON.stringify([dark, clear])}, ${JSON.stringify(boxes)})`)).join(' | '));
  };
  await measure('title', ['.ui .title .ride', '.ui .title .small']); await page.evaluate("window.game.press('Space')"); for (let i = 0; i < 9; i++) { await page.evaluate('window.game.step(20)'); await page.waitForTimeout(60); } await page.waitForTimeout(500); await measure('hint', ['.oversea .hint .line', '.oversea .hint .hand']); await page.screenshot({ path: `shots/words-${hour}.png`, timeout: 60_000 });
}
await browser.close();
