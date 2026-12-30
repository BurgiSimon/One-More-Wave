// Lays pictures out on one sheet: node tools/sheet.mjs out.png cols a.png b.png ...
import { chromium } from './browser.mjs'; import { readFileSync } from 'node:fs';
const [out, cols, ...files] = process.argv.slice(2), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 200 } });
await p.setContent(`<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;font:16px sans-serif;color:#fff">${files.map((f) => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/${f.endsWith('g') && f.includes('.jp') ? 'jpeg' : 'png'};base64,${readFileSync(f).toString('base64')}"><b style="position:absolute;left:6px;top:4px;text-shadow:0 0 4px #000">${f.split('/').pop().replace(/\..*/, '')}</b></div>`).join('')}</body>`);
await p.screenshot({ path: out, fullPage: true }); await b.close();
