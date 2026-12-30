// Draws the cross-sections of the wave at every moment of breaking. node tools/probe/profile.mjs out.png
import { readProfile, restS } from '../../src/sea/profile.ts';
import { snapSvg } from './svg.mjs';
const out = new Float64Array(3), W = 1500, H = 1040; let s = `<rect width="${W}" height="${H}" fill="#fff"/>`;
[1, 0.5, 0].forEach((h, col) => { for (let j = 0; j < 13; j++) { const ph = [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.4, 4.7, 5, 6][j], ox = 60 + col * 490 + 90, oy = 70 + j * 78, k = 11; let d = '', dots = ''; for (let i = 0; i <= 192; i++) { const u = i / 192; readProfile(u, ph, h, out); const x = ox + (restS(u) + out[0]) * k, y = oy - out[1] * k; d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); if (i % 8 === 0) dots += `<circle cx="${x}" cy="${y}" r="${1 + out[2] * 3}" fill="${out[2] > .3 ? '#e44' : '#08a'}"/>`; } s += `<path d="${d}" fill="none" stroke="#024" stroke-width="1.6"/>${dots}<text x="${ox + 250}" y="${oy - 20}" font-size="13">phase ${ph} hollow ${h}</text>`; } });
await snapSvg(s, W, H, process.argv[2] || 'shots/profile.png');
