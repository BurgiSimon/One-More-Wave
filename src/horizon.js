// THE HORIZON. Everything too far away to ride to, all the way round.
//
//   the beach side (-z)   mountains, a hazy coast, and capes of the mainland
//   out to sea (+z)       an empty line, a few far islands, haze; the weather
//                         that stands out there is painted by the sky (env.js)
//
// Every silhouette is painted once at boot into one atlas and shown on cards
// wrapped round the camera, so none is ever seen edge on. A cape has a real place
// on the ground (metres along the coast, metres offshore), so its parallax, size
// and waterline are the true perspective ones whichever way you ride; only the
// drawing is flat. Everything is one draw call.
//
// The land is always a couple of miles off, however long you ride toward it: as
// one cape draws near it goes into the haze, and further along the next comes out.
//
// Composition rule: the slice of horizon round the sun stays open. Land melts
// into the glare as it approaches that slice, and emerges from it as we travel.
import * as THREE from 'three';
import { TAU, lerp, sat, smooth, rng, noise1 } from './mathx.js';
import { ENV, SKY_GLSL } from './env.js';
import { noiseTexture } from './noise.js';

const AW = 2048, AH = 1024, CW = 1024, CH = 184, STRIP = 144;
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- the painter
// Atlas channels: R coverage, G how much a surface catches light, B lamps.
// All drawing happens in a y-up space whose origin is the left end of the waterline.
const tone = (g) => `rgb(255,${Math.round(sat(g) * 255)},0)`;
class Brush {
  constructor(c, seed) { this.c = c; this.r = rng(seed); this.lamps = []; }
  // a skyline through hand-placed points, roughened, filled down to the water
  ridge(pts, g, rough = 1.5, scale = 0.06, seed = 0) {
    const c = this.c; c.fillStyle = tone(g); c.beginPath(); c.moveTo(pts[0][0], -4); let i = 0; const end = pts[pts.length - 1][0];
    for (let x = pts[0][0]; x <= end; x += 2) {
      while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const a = pts[Math.max(0, i - 1)], b = pts[i], d = pts[i + 1], e = pts[Math.min(pts.length - 1, i + 2)], w = d[0] - b[0], t = (x - b[0]) / w;
      const m0 = (d[1] - a[1]) / (d[0] - a[0] || 1) * w * 0.7, m1 = (e[1] - b[1]) / (e[0] - b[0] || 1) * w * 0.7, t2 = t * t, t3 = t2 * t; const y = (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * d[1] + (t3 - t2) * m1;
      const n = noise1(x * scale + seed) + 0.5 * noise1(x * scale * 2.7 + seed + 9) + 0.3 * noise1(x * scale * 6.1 + seed + 31); c.lineTo(x, Math.max(0, y + n * rough * sat(y / 8)));
    }
    c.lineTo(end, -4); c.closePath(); c.fill();
  }
  poly(g, ...p) { const c = this.c; c.fillStyle = tone(g); c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); }
  rect(g, x, y, w, h) { this.c.fillStyle = tone(g); this.c.fillRect(x, y, w, h); }
  blob(g, x, y, rx, ry) { const c = this.c; c.fillStyle = tone(g); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }
  lamp(x, y, w = 3, h = 3, v = 1) { const c = this.c; this.lamps.push([x, w, v]); c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgb(0,0,${Math.round(v * 255)})`; c.fillRect(x - w / 2, y - h / 2, w, h); c.globalCompositeOperation = 'source-over'; }
  // light falling across a slope: tapered shards down the fall line. They only
  // touch the light channel, so they can never leak outside the silhouette.
  facets(x0, x1, y0, y1, n, g, lean = 10) { const c = this.c, r = this.r; c.globalCompositeOperation = 'lighten'; for (let i = 0; i < n; i++) { const x = lerp(x0, x1, (i + r()) / n), y = lerp(y0, y1, 0.35 + 0.65 * r()), l = (0.35 + 0.65 * r()) * (y - y0 * 0.4), w = 3 + r() * 9, k = lean * (0.5 + r()); c.fillStyle = `rgb(0,${Math.round(g * (0.35 + 0.65 * r()) * 255)},0)`; c.beginPath(); c.moveTo(x, y); c.lineTo(x + k + w, y - l); c.lineTo(x + k * 0.4 + w * 0.2, y - l * 0.8); c.lineTo(x + k * 0.5, y - l * 0.45); c.closePath(); c.fill(); } c.globalCompositeOperation = 'source-over'; }
  bush(x0, x1, y, h, g) { for (let x = x0; x < x1; x += h * 0.55) this.blob(g, x, y + h * 0.2 * this.r(), h * (0.5 + 0.4 * this.r()), h * (0.45 + 0.5 * this.r())); }
  // umbrella pine
  pine(x, y, h, g = 0) { const c = this.c, r = this.r; c.strokeStyle = tone(g); c.lineWidth = 2.6; c.beginPath(); c.moveTo(x, y - 2); c.quadraticCurveTo(x + 3, y + h * 0.5, x + 1, y + h * 0.82); c.stroke(); c.lineWidth = 1.6; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + 2, y + h * 0.5); c.lineTo(x + s * h * 0.26, y + h * 0.8); c.stroke(); } for (let i = 0; i < 7; i++) this.blob(g, x + (i - 3) * h * 0.125, y + h * (0.86 + 0.07 * r()) - Math.abs(i - 3) * h * 0.02, h * 0.15, h * 0.10); }
  cypress(x, y, h, g = 0) { const c = this.c; c.fillStyle = tone(g); c.beginPath(); c.moveTo(x - h * 0.1, y); c.quadraticCurveTo(x - h * 0.13, y + h * 0.5, x, y + h); c.quadraticCurveTo(x + h * 0.13, y + h * 0.5, x + h * 0.1, y); c.fill(); }
  house(x, y, w, h, g = 0.5, lit = 0.6) { this.rect(g, x, y - 3, w, h + 3); this.poly(g * 0.45, x - 1.5, y + h, x + w * 0.5, y + h + w * 0.34, x + w + 1.5, y + h); const n = Math.max(1, Math.round(w / 7)); for (let i = 0; i < n; i++) if (this.r() < lit) this.lamp(x + (i + 0.5) * w / n, y + h * 0.5, 3, 3.4, 0.55 + 0.45 * this.r()); }
}
// The travelling landforms. Land lies to the left, points reach to the right.
// Returned lx, ly mark a lighthouse lamp.
const LAND = {
  lighthouse(b) {
    b.ridge([[0, 6], [90, 22], [230, 58], [330, 96], [430, 118], [520, 112], [610, 96], [690, 80], [760, 70]], 0.55, 2.5, 0.03, 3); // inland hill
    b.ridge([[60, 0], [150, 16], [300, 34], [420, 62], [520, 82], [600, 88], [700, 90], [770, 88], [800, 80], [815, 52], [826, 34], [862, 26], [886, 10], [900, 0]], 0.05, 2.2, 0.07, 11); // the head
    b.facets(560, 800, 30, 78, 15, 0.55, 9); b.facets(640, 806, 18, 50, 9, 0.35, 7); b.ridge([[806, 0], [830, 14], [862, 11], [900, 3], [915, 0]], 0.0, 2, 0.12, 5);
    b.poly(0.05, 926, -3, 930, 22, 936, 39, 942, 44, 947, 30, 953, 12, 958, -3); b.poly(0.05, 972, -3, 976, 14, 981, 19, 987, 10, 992, -3); // stacks
    b.house(676, 89, 26, 9, 0.75, 1); b.house(706, 89, 14, 7, 0.65, 1); b.pine(610, 86, 26); b.pine(583, 84, 20); b.bush(520, 580, 82, 7, 0);
    b.poly(0.85, 742, 86, 745, 146, 755, 146, 758, 86); b.rect(0.1, 743.4, 106, 13.2, 11); b.rect(0, 741, 146, 18, 3); b.rect(0.3, 746, 149, 8, 9); b.poly(0, 743.5, 158, 750, 167, 756.5, 158); b.rect(0, 749.3, 165, 1.4, 7);
    return { lx: 750, ly: 153.5 };
  },
  cape(b) { // a long bold headland stepping down into the sea, one farm on it
    b.ridge([[0, 60], [120, 96], [230, 128], [330, 140], [430, 122], [540, 104], [640, 70], [760, 34], [860, 0]], 0.6, 3.2, 0.026, 21); b.ridge([[60, 0], [160, 40], [280, 74], [390, 92], [500, 98], [590, 90], [680, 66], [740, 60], [800, 38], [850, 32], [900, 12], [930, 0]], 0.14, 2.6, 0.05, 2);
    b.facets(300, 860, 14, 88, 26, 0.55, 12); b.bush(180, 330, 60, 8, 0.05); for (const [x, y, h] of [[470, 94, 24], [486, 95, 30], [560, 90, 22], [706, 60, 20]]) b.pine(x, y, h); b.house(520, 94, 18, 9, 0.7, 1); b.house(544, 93, 11, 7, 0.6, 1); b.poly(0.05, 944, -3, 949, 16, 955, 24, 962, 12, 968, -3);
    return null;
  },
  pier(b) {
    b.ridge([[0, 14], [70, 34], [170, 46], [260, 30], [330, 12], [380, 0]], 0.5, 2.5, 0.05, 41); b.ridge([[0, 10], [130, 14], [250, 11], [330, 5], [390, 0]], 0.1, 1.5, 0.06, 4);
    for (const [x, w, h] of [[36, 20, 12], [62, 26, 18], [94, 18, 11], [118, 30, 16], [156, 20, 12], [186, 24, 14]]) b.house(x, 14, w, h, 0.45, 0.8);
    const D = 33; b.rect(0.12, 200, D, 706, 5); b.rect(0.55, 200, D + 5, 706, 1.3);
    for (let x = 226; x < 900; x += 22) { b.rect(0, x, -3, 2.8, D + 4); if (((x - 226) / 22) % 3 === 0) { b.c.strokeStyle = tone(0); b.c.lineWidth = 1.5; b.c.beginPath(); b.c.moveTo(x + 1, 6); b.c.lineTo(x + 23, D - 2); b.c.moveTo(x + 23, 6); b.c.lineTo(x + 1, D - 2); b.c.stroke(); } }
    b.c.strokeStyle = tone(0.1); b.c.lineWidth = 1.2; b.c.beginPath(); b.c.moveTo(206, D + 11); b.c.lineTo(806, D + 11); b.c.stroke(); for (let x = 210; x < 806; x += 11) b.rect(0.1, x, D + 4, 1.1, 7);
    for (let x = 250; x < 800; x += 62) { b.rect(0, x, D + 4, 1.8, 24); b.lamp(x + 1, D + 29, 4.2, 4.2, 1); }
    b.rect(0.3, 806, D + 4, 92, 24); b.poly(0, 797, D + 27, 820, D + 46, 884, D + 46, 907, D + 27); b.rect(0.35, 834, D + 45, 36, 11); b.poly(0, 827, D + 55, 852, D + 73, 877, D + 55); b.rect(0, 851, D + 71, 1.8, 17); b.poly(0.4, 853, D + 88, 867, D + 84, 853, D + 80); // the pavilion
    for (let x = 818; x < 892; x += 12) b.lamp(x, D + 16, 5, 9, 0.9); for (let x = 840; x < 868; x += 9) b.lamp(x, D + 50, 4, 5, 0.8);
    return null;
  },
  village(b) {
    b.ridge([[0, 40], [120, 84], [240, 122], [350, 142], [460, 128], [570, 96], [690, 58], [800, 26], [900, 0]], 0.62, 3.5, 0.028, 61); b.ridge([[0, 24], [140, 56], [290, 74], [430, 78], [560, 62], [680, 38], [780, 18], [850, 0]], 0.18, 2.4, 0.045, 14); b.facets(180, 560, 40, 74, 16, 0.4, 14);
    const r = b.r; for (let row = 4; row >= 0; row--) for (let i = 0; i < 15; i++) { const x = 226 + row * 14 + i * (30 - row * 1.5) + r() * 9; if (x > 716 - row * 34 || r() < 0.14) continue; const y = 5 + row * 13.5 + r() * 3 - Math.max(0, x - 560) * 0.02 * row; b.house(x, y, 13 + r() * 11, 9 + r() * 8, 0.55 + r() * 0.4, 0.62); }
    b.rect(0.8, 452, 62, 12, 52); b.rect(0.2, 450.5, 112, 15, 2.5); b.poly(0.15, 450.5, 114, 458, 132, 465.5, 114); b.rect(0, 457.4, 131, 1.3, 9); b.lamp(458, 104, 4, 6, 0.9); b.house(466, 60, 34, 19, 0.8, 0.8); // the church
    for (const [x, y, h] of [[436, 60, 26], [428, 58, 20], [300, 52, 24], [310, 54, 30], [560, 36, 22], [640, 22, 22]]) b.cypress(x, y, h);
    b.ridge([[200, 0], [260, 6], [700, 6], [760, 4], [780, 0]], 0.3, 0.5, 0.05, 3); b.poly(0.1, 770, -3, 776, 8, 930, 7, 940, -3); b.rect(0.7, 922, 6, 5, 17); b.lamp(924.5, 25, 5, 5, 1); for (let x = 250; x < 760; x += 34) b.lamp(x, 9, 3.4, 3.4, 0.9); // quay, mole, harbour light
    return null;
  },
  bay(b) { // low dunes round an anchorage, masts and a row of beach houses
    b.ridge([[0, 30], [130, 56], [270, 66], [400, 50], [540, 30], [660, 18], [780, 0]], 0.6, 3, 0.04, 81); b.ridge([[0, 14], [150, 20], [330, 24], [480, 18], [640, 13], [800, 9], [930, 4], [1000, 0]], 0.3, 1.8, 0.05, 6); b.ridge([[240, 0], [420, 6], [700, 6], [900, 3], [1010, 0]], 0.85, 0.5, 0.05, 7); b.bush(40, 240, 16, 9, 0.05); b.bush(560, 640, 12, 6, 0.05);
    for (let i = 0; i < 9; i++) b.house(290 + i * 27 + b.r() * 6, 12, 14 + b.r() * 5, 8 + b.r() * 4, 0.5 + 0.4 * b.r(), 0.8); for (let i = 0; i < 8; i++) { const x = 690 + i * 26 + b.r() * 10, h = 24 + b.r() * 16; b.poly(0.1, x - 9, 4, x - 7, 0, x + 7, 0, x + 10, 4); b.rect(0.1, x, 3, 1.3, h); if (b.r() < 0.6) b.lamp(x + 0.6, h + 3, 2.6, 2.6, 0.8); }
    return null;
  },
  chapel(b) {
    b.ridge([[0, 20], [140, 50], [300, 64], [470, 52], [600, 34], [700, 14], [760, 0]], 0.65, 3, 0.03, 101); b.ridge([[120, 0], [240, 22], [380, 48], [500, 78], [590, 92], [670, 86], [760, 62], [840, 34], [905, 12], [940, 0]], 0.08, 2.4, 0.05, 33);
    b.facets(420, 860, 20, 74, 24, 0.55, -12); for (let i = 0; i < 5; i++) { b.c.strokeStyle = tone(0.45); b.c.lineWidth = 1.6; b.c.beginPath(); b.c.moveTo(330 + i * 22, 24 + i * 11); b.c.quadraticCurveTo(480, 36 + i * 11, 760 - i * 30, 18 + i * 11); b.c.stroke(); } // terraces
    b.rect(0.95, 584, 90, 24, 15); b.poly(0.4, 581, 105, 596, 117, 611, 105); b.rect(0.95, 607, 90, 7, 25); b.poly(0.4, 605.5, 115, 610.5, 123, 615.5, 115); b.lamp(596, 97, 5, 6, 1); b.lamp(610.5, 111, 3, 4, 0.8);
    for (const [x, y, h] of [[560, 88, 30], [540, 84, 38], [650, 86, 34], [676, 82, 44], [704, 76, 34], [742, 66, 30], [430, 60, 30], [404, 54, 24]]) b.pine(x, y, h); for (const [x, y, h] of [[572, 90, 24], [628, 90, 27]]) b.cypress(x, y, h); b.house(800, 44, 18, 9, 0.6, 1); b.house(300, 34, 20, 10, 0.6, 1);
    return null;
  },
  volcano(b) { // stands far out to sea, only seen from the air
    b.ridge([[120, 0], [230, 20], [340, 62], [430, 116], [478, 148], [500, 154], [520, 146], [548, 152], [600, 118], [690, 66], [800, 24], [910, 0]], 0.55, 2, 0.04, 121); b.facets(400, 640, 30, 130, 14, 0.95, 16); b.ridge([[700, 0], [760, 18], [830, 26], [900, 14], [960, 0]], 0.2, 2, 0.06, 6);
    return null;
  },
  isles(b) { // a loose group of low islands
    b.ridge([[60, 0], [130, 30], [210, 58], [280, 50], [350, 24], [420, 0]], 0.5, 3, 0.05, 141); b.ridge([[380, 0], [470, 26], [560, 38], [640, 30], [700, 0]], 0.25, 3, 0.05, 15); b.ridge([[760, 0], [800, 44], [836, 78], [866, 74], [900, 36], [940, 0]], 0.35, 3, 0.06, 27); b.facets(790, 890, 20, 66, 7, 0.8, 9); b.pine(566, 38, 22); b.pine(590, 37, 16);
    return null;
  },
};
const CELLS = Object.keys(LAND); // two columns of four

function paintAtlas(scale) {
  const cv = document.createElement('canvas'); cv.width = AW * scale; cv.height = AH * scale; const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); const meta = {};
  const cell = (x, bottom, w, h, seed, draw) => { c.save(); c.setTransform(scale, 0, 0, scale, 0, 0); c.beginPath(); c.rect(x, bottom - h, w, h); c.clip(); c.setTransform(scale, 0, 0, -scale, x * scale, bottom * scale); const b = new Brush(c, seed), r = draw(b) || {}; c.restore(); return { ...r, lamps: b.lamps }; };
  // ridge from periodic noise: strips must tile
  const wave = (b, g, base, amp, sharp, seed, k) => { c.fillStyle = tone(g); c.beginPath(); c.moveTo(0, -4); for (let x = 0; x <= AW; x += 2) { const a = x / AW * TAU; let y = 0, s = 1; for (let o = 0; o < 6; o++) { const f = k * 2 ** o, q = Math.sin(a * f + Math.sin(a * (f + 1) + seed * (o + 2)) * 1.3 + seed * 1.7 * (o + 1)); y += (1 - Math.abs(q) * sharp - (1 - sharp) * 0.5) * s; s *= 0.46; } c.lineTo(x, Math.max(1, base + amp * (y - 0.75))); } c.lineTo(AW, -4); c.closePath(); c.fill(); };
  cell(0, STRIP, AW, STRIP, 5, (b) => { wave(b, 0.95, 62, 54, 0.72, 1.3, 3); wave(b, 0.6, 34, 38, 0.62, 4.1, 4); wave(b, 0.3, 14, 24, 0.6, 7.7, 5); });
  cell(0, STRIP * 2, AW, STRIP, 6, (b) => { wave(b, 0.55, 46, 46, 0.6, 2.2, 5); wave(b, 0.15, 20, 26, 0.5, 5.9, 9); for (let i = 0; i < 150; i++) { const x = b.r() * AW; b.blob(0.05, x, 10 + b.r() * 16, 6 + b.r() * 10, 5 + b.r() * 6); } for (let i = 0; i < 60; i++) b.house(b.r() * AW, 8 + b.r() * 18, 8 + b.r() * 6, 7 + b.r() * 4, 0.7, 0.8); wave(b, 0.8, 3, 3, 0.4, 3.3, 7); });
  CELLS.forEach((name, i) => { const x = (i & 1) * CW, bottom = STRIP * 2 + CH * ((i >> 1) + 1); meta[name] = { row: (i + 0.5) / CELLS.length, at: cell(x, bottom, CW, CH, 100 + i * 17, LAND[name]), u0: (x + 3) / AW, u1: (x + CW - 3) / AW, v0: 1 - (bottom - 1.5) / AH, v1: 1 - (bottom - CH + 3) / AH }; });
  // how much lamp light stands above each metre of waterline, for the long reflections
  const W = 512, st = new Uint8Array(W * CELLS.length); CELLS.forEach((name, r) => { for (const [x, w, v] of meta[name].at.lamps) for (let i = -3; i <= 3; i++) { const k = Math.round(x / CW * W) + i; if (k >= 0 && k < W) st[r * W + k] = Math.min(255, st[r * W + k] + 150 * v * (w / 4) * Math.exp(-i * i * 0.45)); } });
  const streak = new THREE.DataTexture(st, W, CELLS.length, THREE.RedFormat, THREE.UnsignedByteType); streak.minFilter = streak.magFilter = THREE.LinearFilter; streak.needsUpdate = true;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return { tex: t, streak, meta };
}

// -------------------------------------------------------------- the capes
// A lattice of places along the coast. Each one cycles through its depth as the
// swell carries us in, and is another landform every time it comes round.
const ROUTE = ['lighthouse', 'cape', 'village', 'pier', 'chapel', 'bay'];
const WIDE = { lighthouse: 1500, cape: 1500, village: 1500, pier: 1150, chapel: 1500, bay: 1300 };   // metres across
const NCARD = 5, PITCH = 3100, NEAR = 1900, DEEP = 1500; // how many are up at once, metres between them, how near one may come, and how deep the belt is
const COAST_OFF = 3600, COAST_LEN = 12000;
// item indices inside the one mesh
const NSEA = 4, I = { MOUNT: 0, COAST: 1, SEA: 2, CARD: 2 + NSEA, REFL: 2 + NSEA + NCARD, MIST: 2 + NSEA + 2 * NCARD, BEAM: 3 + NSEA + 2 * NCARD, GLOW: 4 + NSEA + 2 * NCARD, N: 5 + NSEA + 2 * NCARD };
// far islands that never come closer: [drawing, azimuth, how far it wanders, width in radians, height, haze]. One beyond the sun, the rest out to sea
const FARS = [['isles', 4.2, 1.2, 0.155, 0.027, 0.62], ['volcano', -34, 5, 0.25, 0.044, 0.56], ['isles', -76, 6, -0.17, 0.026, 0.70], ['volcano', -141, 7, -0.33, 0.052, 0.60]];

export class Horizon {
  constructor(game, env) {
    this.game = game; this.mist = 0.3; this.env = env; const { tex, streak, meta } = paintAtlas(game.quality.high ? 1 : 0.5); this.meta = meta; const V4 = () => new THREE.Vector4();
    this.u = { uAtlas: { value: tex }, uStreak: { value: streak }, uNoise: { value: noiseTexture() }, uLand: { value: new THREE.Color() }, uLandLit: { value: new THREE.Color() }, uA: { value: Array.from({ length: I.N }, V4) }, uB: { value: Array.from({ length: I.N }, V4) }, uC: { value: Array.from({ length: I.N }, V4) }, uLamps: { value: 0 }, uShift: { value: 0 }, uMist: { value: 0.4 }, uCoastX: { value: 0 }, uMountU: { value: 0 } };
    this.cards = Array.from({ length: NCARD }, () => ({ name: '', m: null, x: 0, off: 0, dist: 0, w: 0, show: 0 })); this.pin = null; this._geometry(); game.scene.add(this.mesh);
  }
  _geometry() {
    const pos = [], idx = []; const item = (i, kind, cols, rows) => { const o = pos.length / 4; for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) pos.push(c / cols, r / rows, i, kind); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = o + r * (cols + 1) + c, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } };
    // painter's order: far to near, then water, then haze, then light
    item(I.MOUNT, 0, 72, 1); for (let k = 0; k < NSEA; k++) item(I.SEA + k, 2, 8, 1); item(I.COAST, 1, 96, 1); for (let k = 0; k < NCARD; k++) item(I.CARD + k, 2, 12, 1); for (let k = 0; k < NCARD; k++) item(I.REFL + k, 3, 12, 6); item(I.MIST, 4, 96, 1); item(I.BEAM, 5, 1, 1); item(I.GLOW, 6, 1, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('quad', new THREE.Float32BufferAttribute(pos, 4)); g.setIndex(idx); // s, t, item, kind
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, uniforms: { ...ENV.u, ...this.u },
      vertexShader: SKY_GLSL + /* glsl */`
      uniform vec4 uA[${I.N}],uB[${I.N}],uC[${I.N}]; uniform float uShift,uCoastX,uMountU; attribute vec4 quad; varying vec2 vUv,vS; varying vec4 vC; varying float vKind,vHaze; varying vec3 vAir;
      const float D=0.01745329; vec3 dirAt(float az,float el){ return vec3(cos(el)*cos(az),sin(el),-cos(el)*sin(az)); }
      void main(){ vec2 s=quad.xy; int i=int(quad.z+0.5); int k=int(quad.w+0.5); vec4 A=uA[i],B=uB[i]; vC=uC[i]; vKind=quad.w; vS=s; vUv=mix(B.xy,B.zw,s); vHaze=vC.y; float az,el,camY=max(uCam.y,0.5);
        if(k==0){ float a=mix(176.0,8.0,s.x); az=a*D; float env=smoothstep(13.0,25.0,a)*smoothstep(174.0,146.0,a)*(0.80+0.20*sin(a*0.061+1.0)); el=s.y*A.w*env; vUv=vec2(-a/88.0+uMountU,mix(B.y,B.w,s.y)); vC.x*=smoothstep(0.0,0.2,env); }
        else if(k==1){ az=mix(172.0,8.0,s.x)*D; float dist=${COAST_OFF.toFixed(1)}/sin(az); el=-camY/dist+s.y*A.w/dist; vUv=vec2((uCoastX+${COAST_OFF.toFixed(1)}/tan(az))/${COAST_LEN.toFixed(1)},mix(B.y,B.w,s.y)); vHaze=min(0.97,vC.y*mix(0.90,0.62,smoothstep(16.0,46.0,az/D)*smoothstep(168.0,130.0,az/D))); vC.x*=smoothstep(14.0,23.0,az/D)*smoothstep(172.0,160.0,az/D); }
        else if(k==4){ az=(s.x*2.0-1.0)*180.0*D; el=mix(-1.1,1.7,s.y)*D; }
        else { az=A.x+(0.5-s.x)*A.z; el=k==2?A.y+s.y*A.w:k==3?A.y-s.y*s.y*A.w:A.y+(s.y-0.5)*A.w; }
        if(k==2||k==3) vC.x*=i<${I.CARD}?1.0:smoothstep(13.0,19.5,az/D)*smoothstep(176.0,164.0,az/D);
        if(k==3) vUv=vec2(vUv.x,mix(B.y,B.w,s.y*s.y*0.8)); float azs=az+uShift; vec3 d=dirAt(azs,el); vAir=skyBase(dirAt(azs,0.012));
        if(k==3){ // lies on the water: same place on screen, but with the depth of the water there, so the wave covers it
          float g=(camY-0.38)/tan(max(-el,1e-4)); vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*(vec3(uCam.x+d.x/cos(el)*g,0.38,uCam.z+d.z/cos(el)*g)-cameraPosition),1.0); vec4 q=projectionMatrix*mat4(mat3(viewMatrix))*vec4(d,1.0); gl_Position=vec4(q.xy,min(p.z/p.w,0.99999)*q.w,q.w); }
        else gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(d,1.0)).xyww; }`,
      fragmentShader: SKY_GLSL + /* glsl */`
      uniform sampler2D uAtlas,uNoise,uStreak; uniform vec3 uLand,uLandLit; uniform float uLamps,uMist; varying vec2 vUv,vS; varying vec4 vC; varying float vKind,vHaze; varying vec3 vAir;
      const vec3 LAMP=vec3(1.0,0.60,0.24);
      void main(){ int k=int(vKind+0.5); vec4 o=vec4(0.0);
        if(k<=2){ vec4 t=texture2D(uAtlas,vUv,-0.4); float a=clamp((t.r-0.5)*1.7+0.5,0.0,1.0)*vC.x; vec3 c=mix(uLand,uLandLit,t.g*0.85); float foot=exp(-vS.y*(k==0?5.0:9.0)); c=mix(c,vAir,clamp(vHaze+(1.0-vHaze)*foot*0.6,0.0,1.0)); c+=LAMP*t.b*uLamps*vC.z*(1.0-0.5*vHaze)*(0.9+0.1*sin(uTime*2.0+vUv.x*900.0)); o=vec4(c*a,a); }
        else if(k==3){ float y=vS.y*vS.y,w=texture2D(uNoise,vec2(vS.x*5.0,vS.y*2.6-uTime*0.07)).b-0.5; float x=vS.x+w*0.05*vS.y; // broken by ripples, more so nearer to us
          vec4 t=texture2D(uAtlas,vec2(vUv.x+w*0.025*vS.y,vUv.y),1.5); float a=t.r*0.42*(1.0-y)*(0.75+w)*vC.x; o=vec4(mix(uLand,vAir,vHaze)*a,a);
          float l=texture2D(uStreak,vec2(x,vC.w)).r; o.rgb+=LAMP*l*uLamps*vC.x*vC.z*exp(-y*2.6)*(1.0-y)*smoothstep(-0.12,0.18,w)*0.95; }
        else if(k==4){ float n=texture2D(uNoise,vec2(vS.x*6.0+uTime*0.0012,0.63)).r; float g=(vS.y-0.40)*(vS.y>0.40?3.4:6.0); float a=exp(-g*g*2.2)*uMist*smoothstep(0.22,0.66,n); o=vec4(vAir*a,a); }
        else if(k==5){ vec2 q=vS*2.0-1.0; float x=abs(q.x),wd=0.05+0.55*x; float side=q.x>0.0?vC.x:vC.y; o.rgb=vec3(1.0,0.86,0.62)*side*uLamps*exp(-q.y*q.y/(wd*wd))*pow(1.0-x,1.6)*0.09/(0.12+x); }
        else { float r=length(vS*2.0-1.0); float f=max(1.0-r,0.0); o.rgb=vec3(1.0,0.84,0.58)*uLamps*vC.x*(vC.y*(3.0*exp(-r*r*900.0)+0.55*exp(-r*13.0))+vC.z*(4.0*exp(-r*r*260.0)+0.9*exp(-r*6.0)))*f*f; }
        gl_FragColor=o; }` });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -9;
  }
  // photo helper: put one landform at an azimuth (degrees toward the beach)
  place(name, az = 27) { this.pin = { name, az }; }
  _uv(i, m, flip = false) { if (flip) this.u.uB.value[i].set(m.u1, m.v0, m.u0, m.v1); else this.u.uB.value[i].set(m.u0, m.v0, m.u1, m.v1); }
  // which capes are up, and where, from nothing but our own place on the ground. Whoever is not among them is at least 2.2 PITCH away
  _capes(cx, Z) {
    const S = this.cards, n0 = Math.round(cx / PITCH - 0.42) - (NCARD >> 1);
    for (let k = 0; k < NCARD; k++) {
      const c = S[k], n = n0 + k, q = Z / DEEP + mod(n * 0.618 + 0.66, 1), turn = Math.floor(q); c.off = NEAR + (q - turn) * DEEP; c.name = ROUTE[mod(n * 2 + Math.floor(n / 3) - turn, ROUTE.length)]; c.x = (n + 0.42 + 0.3 * Math.sin(n * 2.4)) * PITCH;
      if (this.pin && k === 0) { c.name = this.pin.name; c.off = 2300; c.x = cx + c.off / Math.tan(this.pin.az * DEG); }
      c.m = this.meta[c.name]; c.w = WIDE[c.name] || 1300; c.dist = Math.hypot(c.x - cx, c.off); c.show = this.pin && k === 0 ? 1 : smooth(NEAR, NEAR + 330, c.off) * smooth(NEAR + DEEP, NEAR + DEEP - 330, c.off) * smooth(2.2 * PITCH, 1.8 * PITCH, Math.abs(c.x - cx));
    }
    S.sort(further);
  }
  // 0 where near land stands between us and that part of the horizon: its lights cannot reach the water on this side
  _open(az, half) {
    const g = this.game, cam = g.camera.position, X = cam.x, Z = cam.z - g.wave.drift; let o = 1; if (!g.world) return o;
    for (const p of g.world.land) { if (p.dist > 1100) break; const dx = p.X - X, dz = p.Z - Z, d = Math.hypot(dx, dz) || 1; let a = Math.abs(Math.atan2(-dz, dx) - az); if (a > Math.PI) a = TAU - a; o = Math.min(o, smooth(0, 0.10, a - half - p.r / d)); } return o;
  }
  update() {
    const u = this.u, g = this.game, cam = g.camera.position, cx = cam.x, y = Math.max(cam.y, 0.5), S = this.cards, A = u.uA.value, B = u.uB.value, C = u.uC.value, t = ENV.u.uTime.value;
    u.uShift.value = ENV.azShift * DEG; u.uLamps.value = ENV.lamps; u.uMist.value = this.mist; const air = lerp(0.72, 1.3, this.mist); u.uCoastX.value = mod(cx, COAST_LEN); u.uMountU.value = mod(cx / 40000 / (88 * DEG), 1);
    A[I.MOUNT].set(0, 0, 0, 3.1 * DEG); B[I.MOUNT].set(0, 1 - (STRIP - 1) / AH, 1, 1 - 2 / AH); C[I.MOUNT].set(1, Math.min(0.95, 0.76 * air), 0, 0); A[I.COAST].set(0, 0, 0, 215); B[I.COAST].set(0, 1 - (2 * STRIP - 1) / AH, 1, 1 - (STRIP + 2) / AH); C[I.COAST].set(1, air, 0.8, 0);
    for (let k = 0; k < NSEA; k++) { const [name, az, roam, w, h, haze] = FARS[k], i = I.SEA + k; A[i].set((az + roam * Math.sin(cx / 3900 + k * 1.7)) * DEG - (k ? u.uShift.value : 0), -y / 8000, Math.abs(w), h); this._uv(i, this.meta[name], w < 0); C[i].set(0.95, Math.min(0.92, haze * air), 0, 0); }
    C[I.BEAM].set(0, 0, 0, 0); C[I.GLOW].set(0, 0, 0, 0); this._capes(cx, cam.z - g.wave.drift);
    for (let k = 0; k < NCARD; k++) { // farthest first
      const s = S[k], az = Math.atan2(s.off, s.x - cx), dist = s.dist, W = s.w / dist, H = W * (CH - 4.5) / (CW - 6), haze = Math.min(0.94, lerp(0.30, 0.80, smooth(1900, 5600, dist)) * air + 0.25 * (1 - s.show));
      A[I.CARD + k].set(az, -y / dist, W, H); this._uv(I.CARD + k, s.m); C[I.CARD + k].set(s.show, haze, 2.6, 0); A[I.REFL + k].set(az, -y / dist, W, H * 1.25); this._uv(I.REFL + k, s.m); C[I.REFL + k].set(s.show * this._open(az, 0.36 * W) * lerp(1, 0.4, smooth(2200, 4200, dist)), haze, 1, s.m.row);
      if (s.m.at.lx && s.show > 0.02) {
        const laz = az + (0.5 - (s.m.at.lx - 3) / (CW - 6)) * W, lel = -y / dist + (s.m.at.ly - 1.5) / (CH - 4.5) * H, vis = s.show * smooth(13, 19.5, laz / DEG) * smooth(176, 164, laz / DEG); if (vis <= C[I.GLOW].x) continue; const ph = t * TAU / 13, cs = Math.cos(ph), sn = Math.sin(ph), reach = 1000 / dist, f = Math.max(0, cs), b = Math.max(0, -cs);
        // two opposed beams turn together; the one swinging toward us is brighter and foreshortens into a flash
        A[I.BEAM].set(laz, lel, 2 * reach * Math.max(0.05, Math.abs(sn)), reach * 0.34); C[I.BEAM].set(vis * (sn > 0 ? 0.55 + f : 0.55 + b), vis * (sn > 0 ? 0.55 + b : 0.55 + f), 0, 0); A[I.GLOW].set(laz, lel, 0.14, 0.14); C[I.GLOW].set(vis, 0.5, Math.pow(f, 40) + Math.pow(b, 40), 0);
      }
    }
  }
}
const mod = (a, n) => a - Math.floor(a / n) * n, further = (a, b) => b.dist - a.dist;
