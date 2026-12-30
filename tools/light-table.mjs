// Copies the table of section 4 of the art bible into data/light.json, so there is one place to change it.
import { readFileSync, writeFileSync } from 'node:fs';
const rows = readFileSync('design/art/art-bible.md', 'utf8').split('\n').filter((l) => /^\| [\d.]+ \| [a-z]/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
const KEYS = ['h', 'name', 'zenith', 'mid', 'near', 'far', 'disc', 'sun', 'power', 'ambient', 'deep', 'face', 'lip', 'shallow', 'foam', 'foamShade', 'haze', 'sunUp', 'moonUp', 'stars', 'glow'], TEXT = new Set(['name', 'zenith', 'mid', 'near', 'far', 'disc', 'sun', 'ambient', 'deep', 'face', 'lip', 'shallow', 'foam', 'foamShade', 'haze']);
const hours = rows.map((r) => Object.fromEntries(KEYS.map((k, i) => [k, k === 'name' ? r[i] : TEXT.has(k) ? '#' + r[i].replace('#', '').toLowerCase() : Number(r[i])]))).sort((a, b) => a.h - b.h);
// the pace of the day comes from the clock's own table (design/gdd/clock-and-light.md, rule 4)
const clock = readFileSync('design/gdd/clock-and-light.md', 'utf8').split('\n').map((l) => l.split('|').slice(1, -1).map((c) => c.trim())), at = clock.find((r) => r[0] === 'hour').slice(1).map(Number), pace = clock.find((r) => r[0] === 'pace').slice(1).map(Number);
for (const h of hours) { const i = at.indexOf(h.h); if (i < 0) throw new Error(`no pace for hour ${h.h}`); h.pace = pace[i]; }
if (hours.length < 12 || hours.some((h) => Object.values(h).some((v) => v === undefined || Number.isNaN(v)))) throw new Error('the table does not read well');
writeFileSync('data/light.json', `{\n  "$about": "The light through the day, sRGB as on screen. Copied from design/art/art-bible.md section 4 by tools/light-table.mjs: change it there.",\n  "hours": [\n${hours.map((h) => '    ' + JSON.stringify(h)).join(',\n')}\n  ]\n}\n`); console.log(hours.length, 'hours');
