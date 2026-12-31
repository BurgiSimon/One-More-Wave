// What a picture costs the processor, and how much garbage it leaves and who leaves it: node tools/probe/heap.mjs [wave|giant] [phone]
// It builds the page as it ships (only the names are kept, so that they can be read), opens it in a browser and lets the ghost ride: the sea, the board,
// the lens, every part, both sheets of water and three.js are in the numbers. The graphics card's own work is not: every drawing is swallowed.
// Limits: docs/architecture/control-manifest.md. The garbage is the least of three stretches of ten seconds, because while the engine translates a
// function once more all its numbers are in boxes. Fails above the limit; the milliseconds depend on the machine and are only told.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { chromium, quiet, SOFTWARE_GL } from '../browser.mjs';

const LIMIT = 200, PICTURES = 600, asked = process.argv.slice(2), phone = asked.includes('phone'), scenes = ['wave', 'giant'].filter((s) => asked.includes(s) || !asked.some((a) => a === 'wave' || a === 'giant')), dir = mkdtempSync(join(tmpdir(), 'omw-heap-'));
const parts = { name: 'hand-out', enforce: 'pre', transform(code, id) { if (!id.endsWith('/src/main.ts')) return; const at = '  install({'; if (code.split(at).length !== 2) throw new Error('src/main.ts: the hook was not found'); return code.replace(at, `  Object.assign(window, { parts: { game, flow, reefs: SEA.reefs } });\n${at}`); } };
await build({ mode: 'single', configLoader: 'native', logLevel: 'warn', plugins: [parts], build: { minify: false, outDir: dir, emptyOutDir: true } });
const browser = await chromium.launch({ args: SOFTWARE_GL });
try {
  for (const scene of scenes) {
    const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 640, height: 360 } }), page = await context.newPage(); await quiet(page); await page.goto(`${pathToFileURL(join(dir, 'index.html'))}?manual=1&fresh=1&seed=7`); await page.waitForFunction(() => window.game?.step && window.parts, null, { timeout: 60_000 });
    await page.evaluate((giant) => {
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear', 'blitFramebuffer', 'generateMipmap']) WebGL2RenderingContext.prototype[k] = () => {};
      const { game: g, flow, reefs } = window.parts, { world: w, board: b } = g, deep = reefs.filter((r) => r.deep); let n = 0;
      const put = () => { const r = deep[n++ % deep.length], side = r.right ? 1 : -1; w.settle(r.x, r.z); for (let t = 240 + ((n * 37) % 400); t < 1500; t += 0.25) { w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); const q = w.sea.breaks.find((k) => k.reef.id === r.id && Math.abs((side > 0 ? k.zetaR : k.zetaL) - 40) < 4), size = q ? (side > 0 ? q.sizeR : q.sizeL) : 0; if (size < 2) continue; b.place((side > 0 ? q.xr : q.xl) + side * 9 * size, q.line, -3 * size, 12, 0.4, side); g.lens.jump(); return; } };
      flow.go(giant ? 'play' : 'watch'); window.go = (many) => { const ms = []; let tall = 0; for (let i = 0; i < many; i++) { g.ghostly = true; if (giant && (b.mode === 'under' || b.o.st.amp < 1.8)) { put(); window.game.step(20); } const t = performance.now(); window.game.step(1); ms.push(performance.now() - t); tall += b.o.st.amp / many; } return { ms: ms.sort((p, q) => p - q)[many >> 1], tall }; };
    }, scene === 'giant');
    const cdp = await context.newCDPSession(page), go = () => page.evaluate((n) => window.go(n), PICTURES), cpu = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'ThreadTime').value; await cdp.send('Performance.enable', { timeDomain: 'threadTicks' }); await cdp.send('HeapProfiler.enable'); await go(); await go();
    const times = []; let tall = 0; for (let i = 0; i < 3; i++) { const from = await cpu(), { ms, tall: a } = await go(); times.push([ms, ((await cpu()) - from) * 1000 / PICTURES]); tall = Math.max(tall, a); } const mid = (k) => times.map((t) => t[k]).sort((a, b) => a - b)[1].toFixed(1);
    let least = null; for (let i = 0; i < 3; i++) {
      await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); await go(); const { profile } = await cdp.send('HeapProfiler.stopSampling'), by = new Map(); let all = 0;
      const walk = (n) => { const c = n.callFrame, k = `${c.functionName || '?'} (line ${c.lineNumber + 1} of the page)`; by.set(k, (by.get(k) ?? 0) + n.selfSize); all += n.selfSize; n.children.forEach(walk); }; walk(profile.head); if (!least || all < least.all) least = { all, by };
    }
    const kb = (v) => v / PICTURES / 1024; console.log(`${scene}${phone ? ' on a phone' : ''} (the water ${tall.toFixed(1)} times a small wave's): ${mid(0)} ms a picture, ${mid(1)} of the processor; ${kb(least.all).toFixed(0)} KB of garbage a picture, limit ${LIMIT}`);
    for (const [k, v] of [...least.by].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(kb(v).toFixed(1).padStart(7), 'KB', k); if (kb(least.all) > LIMIT) process.exitCode = 1; await context.close();
  }
} finally { await browser.close(); rmSync(dir, { recursive: true }); }
