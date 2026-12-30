// Prints of days the ghost rode (dev/print.days.mjs), side by side: ?days=1,6,18,24 &h=<pixels tall> &shown=<rides> &add=<hours later>
import '@fontsource/young-serif/400.css';
import { paint, png } from '../src/print/paint.ts';
import { PRINT_H, PRINT_W, type DayPrint } from '../src/print/print.ts';
import { pack, unpack } from '../src/print/samples.ts';
import days from './print.days.json' with { type: 'json' };

const q = new URLSearchParams(location.search), tall = Number(q.get('h') ?? 640), shown = Number(q.get('shown') ?? Infinity), all = days as unknown as Record<string, DayPrint>;
await document.fonts.load('100px "Young Serif"');
let i = 0; for (const name of (q.get('days') ?? '1,6,18,24').split(',')) {
  const d = all[name]!, adds = (q.get('add') ?? '0').split(',').map(Number), add = adds[i++ % adds.length]!, day: DayPrint = { ...d, from: (d.from + add) % 24, to: (d.to + add) % 24, rides: d.rides.map((r) => ({ ...r, data: pack(unpack(r.data).map((s) => ({ ...s, hour: (s.hour + add) % 24 }))) })) }, c = document.createElement('canvas'); c.height = tall; c.width = Math.round((tall * PRINT_W) / PRINT_H); c.dataset.day = name; const x = c.getContext('2d')!; x.scale(tall / PRINT_H, tall / PRINT_H); const t = performance.now(); paint(x, day, shown); c.title = `${(performance.now() - t).toFixed(1)} ms`; document.body.append(c);
}
if (q.has('png')) { const out: string[] = []; for (const [k, d] of Object.entries(all)) { const t = performance.now(), b = await png(d); out.push(`${k} rides: ${Math.round(b.size / 1024)} KB, ${Math.round(performance.now() - t)} ms`); } const p = document.createElement('pre'); p.textContent = out.join('\n'); document.body.append(p); console.warn(out.join('\n')); }
(window as unknown as { ready: boolean }).ready = true;
