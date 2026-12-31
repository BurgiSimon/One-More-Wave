// Prints the day like a silkscreen poster: a few flat inks, one over the other,
// never quite in register, on paper with a grain.
// Lines and words: design/gdd/beach-and-print.md, rule 6; sky and disc: art bible, section 8.

import { clamp, lerp } from '../core/math.ts';
import { hash2 } from '../core/rng.ts';
import { Light } from '../light/light.ts';
import { contrast, css, hoursLine, INK, mix, over, PAPER, rgb, span, VERMILION, DEEP, type Rgb } from './hours.ts';
import { PRINT_H, PRINT_W, type DayPrint } from './print.ts';
import { calm, dayScale, FIELD, outline, rideShapes, type RideShapes, type Scale, type Spot } from './shapes.ts';

const EDGE = FIELD.x0, INNER = FIELD.x1 - FIELD.x0, SERIF = '"Young Serif", "Iowan Old Style", Georgia, serif';
/** Everything about a day that does not change while it draws itself in. */
interface Plate { readonly scale: Scale; readonly rides: RideShapes[]; readonly sky: SkyPlate; readonly sea: readonly { readonly top: readonly Spot[]; readonly inks: readonly Rgb[]; readonly x0: number; readonly x1: number }[] }
interface SkyPlate { readonly bands: readonly { y0: number; y1: number; ink: Rgb }[]; readonly disc: { x: number; y: number; r: number; ink: Rgb | null } | null; readonly stars: number }
const plates = new WeakMap<DayPrint, Plate>(), table = new Light(), of = (c: { getHexString(): string }): Rgb => rgb(`#${c.getHexString()}`);
function plateOf(day: DayPrint): Plate {
  let p = plates.get(day); if (p) return p; const scale = dayScale(day), rides = day.rides.map((r, i) => rideShapes(r, i, scale)), n = rides.length;
  // the water of each hour, deeper toward the eye; far out some of the sky lies on it
  const water = (hour: number, y: number): Rgb => { const t = clamp((y - scale.first) / (FIELD.y1 - scale.first), 0, 1), c = table.at(hour).c, sky = of(c.mid); return over(over(PAPER, sky, 0.13 * (1 - t) ** 1.5), of(c.face), lerp(0.27, 0.56, t)); };
  const sea: Plate['sea'][number][] = rides.map((r, i) => ({ top: r.swell, inks: r.hours.map((h) => water(h, scale.first + i * scale.row)), x0: r.x0, x1: r.x1 }));
  for (let y = scale.first + scale.row * (n - 1) + 210, i = n; y < FIELD.y1 - 40; y += 190 + 30 * (i - n), i++) sea.push({ top: calm(i, scale, y), inks: [water(day.to, y), water(day.to, y)], x0: 0, x1: 1 }); // nobody rode these
  p = { scale, rides, sky: skyOf(day, scale, rides[0]?.swell ?? calm(0, scale)), sea }; plates.set(day, p); return p;
}

/** The sky of the last hour in three flat bands; the disc at its height over the first swell, on the side where that is low. */
export function skyOf(day: DayPrint, scale: Scale, swell: readonly Spot[]): SkyPlate {
  const l = table.at(day.to), low = scale.first, sea = low - 1.6 * Math.min(40, scale.sy), tall = sea - FIELD.y0, cuts = [0, 0.42, 0.75, 1];
  const bands = [of(l.c.zenith), of(l.c.mid), of(l.c.near)].map((c, i) => ({ y0: FIELD.y0 + tall * cuts[i]!, y1: i === 2 ? low + 40 : FIELD.y0 + tall * cuts[i + 1]!, ink: over(PAPER, c, 0.92) }));
  const up = l.sunUp > -2 ? l.sunUp : l.moonUp > 0 ? l.moonUp : -9, r = clamp(tall * 0.17, 74, 150), ink = of(l.c.disc), stars = l.stars; if (up < -2) return { bands, disc: null, stars };
  const at = (f: number): { x: number; y: number } => { const x = lerp(FIELD.x0, FIELD.x1, f), top = Math.min(...swell.filter((p) => Math.abs(p[0] - x) < r).map((p) => p[1])); return { x, y: top }; }, [a, b] = [at(0.3), at(0.7)], spot = a.y > b.y ? a : b;
  return { bands, stars, disc: { x: spot.x, y: Math.max(FIELD.y0 + r * 1.4, spot.y - (spot.y - FIELD.y0) * 0.95 * clamp(up / 64, 0, 1) ** 0.6), r, ink: contrast(ink, PAPER) > 1.35 ? mix(ink, VERMILION, 0.6) : null } };
}

type Ctx = CanvasRenderingContext2D;
function shape(c: Ctx, list: readonly Spot[], close = true): void { c.beginPath(); list.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); }
const disc = (c: Ctx, x: number, y: number, r: number): void => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };

/** Draws the print into 1800 x 2400 units; the caller has scaled the canvas. `shown` rides are drawn, the last of them only as far as the fraction says. */
export function paint(ctx: Ctx, day: DayPrint, shown = Infinity): void { ink(ctx, day, shown, true); }
function ink(ctx: Ctx, day: DayPrint, shown: number, rough: boolean): void {
  const { scale, rides, sky, sea } = plateOf(day), n = day.rides.length; ctx.save(); ctx.fillStyle = css(PAPER); ctx.fillRect(0, 0, PRINT_W, PRINT_H); ctx.lineJoin = ctx.lineCap = 'round';
  ctx.save(); ctx.beginPath(); ctx.rect(FIELD.x0, FIELD.y0, INNER, FIELD.y1 - FIELD.y0); ctx.clip(); paintSky(ctx, sky);
  for (const w of sea) { ctx.fillStyle = blend(ctx, w.x0, w.x1, w.inks); shape(ctx, [...w.top, [FIELD.x1, FIELD.y1], [FIELD.x0, FIELD.y1]]); ctx.fill(); ctx.strokeStyle = css(PAPER); ctx.lineWidth = 4; shape(ctx, w.top, false); ctx.stroke(); } ctx.restore();
  for (let i = 0; i < Math.min(n, shown); i++) paintRide(ctx, i + 1 <= shown ? rides[i]! : rideShapes(day.rides[i]!, i, scale, shown - i));
  words(ctx, day); if (rough) grain(ctx, seedOf(day.id)); ctx.restore();
}

function paintSky(c: Ctx, sky: SkyPlate): void {
  c.save(); c.translate(4, -3); sky.bands.forEach((b, i) => { c.fillStyle = css(b.ink); c.fillRect(FIELD.x0, b.y0, INNER, b.y1 - b.y0); if (i) { c.fillStyle = css(over(b.ink, sky.bands[i - 1]!.ink, 0.85)); c.fillRect(FIELD.x0, b.y0 - 2, INNER, 5); } }); // two inks overlap where they meet
  if (sky.stars > 0.1) { c.fillStyle = css(PAPER); for (let i = 0; i < 90 * sky.stars; i++) { const y = hash2(i, 2, 5) ** 1.5; disc(c, FIELD.x0 + INNER * hash2(i, 1, 5), lerp(FIELD.y0 + 14, sky.bands[1]!.y1, y), 1.6 + 2.6 * hash2(i, 3, 5) ** 3); c.fill(); } }
  const d = sky.disc; if (d) { c.fillStyle = css(PAPER); disc(c, d.x, d.y, d.r); c.fill(); if (d.ink) { c.fillStyle = css(d.ink); disc(c, d.x + 5, d.y + 4, d.r); c.fill(); } } c.restore();
}
/** One flat ink; only a ride so long that its hour changed runs from one colour into the next. */
function blend(c: Ctx, x0: number, x1: number, inks: readonly Rgb[], a = 1): CanvasGradient | string {
  const first = inks[0]!; if (inks.every((q) => Math.hypot(q[0] - first[0], q[1] - first[1], q[2] - first[2]) < 22)) return css(inks[inks.length >> 1]!, a); const g = c.createLinearGradient(x0, 0, x1, 0); inks.forEach((q, i) => g.addColorStop(i / (inks.length - 1), css(q, a))); return g;
}
const inkOf = (c: Ctx, s: RideShapes, a = 1): CanvasGradient | string => blend(c, s.x0, s.x1, s.inks, a);

function paintRide(c: Ctx, s: RideShapes): void {
  c.globalCompositeOperation = 'multiply'; for (const w of s.waves) { shape(c, w); c.fillStyle = blend(c, s.x0, s.x1, s.hours.map((h) => of(table.at(h).c.face)), 0.26); c.fill(); c.fillStyle = inkOf(c, s, 0.07); c.fill(); }
  c.globalCompositeOperation = 'source-over'; for (const t of s.tubes) { c.fillStyle = css(DEEP); shape(c, t.outer); c.fill(); c.fillStyle = css(mix(DEEP, PAPER, 0.2)); shape(c, t.light); c.fill(); } c.globalCompositeOperation = 'multiply';
  for (const a of s.airs) { c.fillStyle = inkOf(c, s, 0.28); shape(c, a.path); c.fill(); c.strokeStyle = inkOf(c, s); c.lineWidth = a.wide; shape(c, a.path, false); c.stroke(); for (const r of a.rings) { disc(c, r.x, r.y, r.r); c.lineWidth = Math.max(2.5, a.wide); c.stroke(); } }
  // the board's line lies on paper left bare for it, a little out of register
  c.globalCompositeOperation = 'source-over'; for (const k of s.strokes) { if (!k.bare) { c.fillStyle = css(PAPER); shape(c, outline(k.dabs.map(([x, y, w]) => [x + 1.2, y + 1.8, w + 3]))); c.fill(); } c.fillStyle = k.bare ? css(PAPER) : inkOf(c, s); shape(c, outline(k.dabs)); c.fill(); }
  c.fillStyle = css(s.inks.at(-1)!); for (const d of s.dots) { disc(c, d.x, d.y, d.r); c.fill(); } c.globalCompositeOperation = 'source-over';
}

/** Large enough to be read on the smallest picture of it, a phone on its side: 104 of 1800 are 14 px there. The signature is as large, but quieter. */
function words(c: Ctx, day: DayPrint): void {
  c.fillStyle = css(INK); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.font = `116px ${SERIF}`; c.fillText(day.place, EDGE, 2200, INNER - 900); c.font = `104px ${SERIF}`; c.fillText(hoursLine(day.from, day.to), EDGE, 2322, INNER);
  c.fillStyle = css(mix(INK, PAPER, 0.3)); c.textAlign = 'right'; c.fillText('One More Wave', PRINT_W - EDGE, 2200); // 819 wide, and room before it
}

const TILE = 360; let tile: HTMLCanvasElement | OffscreenCanvas | null = null;
/** The grain of the paper and of the screen: a small tile, so the picture stays a small file. */
function grain(c: Ctx, seed: number): void {
  if (!tile) {
    tile = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: TILE, height: TILE }) : new OffscreenCanvas(TILE, TILE); const t = tile.getContext('2d') as OffscreenCanvasRenderingContext2D | null; if (!t) return;
    for (let i = 0; i < 700; i++) { const light = i % 3 > 0, big = hash2(i, 13) > 0.9 ? 2 : 1; t.fillStyle = light ? css(PAPER, 0.2) : css(INK, 0.08); t.fillRect(Math.floor(hash2(i, 11) * TILE), Math.floor(hash2(i, 12) * TILE), big, big); }
  }
  const p = c.createPattern(tile, 'repeat'); if (p) { c.fillStyle = p; c.fillRect(0, 0, PRINT_W, PRINT_H); }
  c.fillStyle = css(PAPER, 0.8); for (let i = 0; i < 26; i++) { const x = lerp(FIELD.x0, FIELD.x1, hash2(i, 1, seed)), y = lerp(FIELD.y0, FIELD.y1, hash2(i, 2, seed)), r = 1.2 + 2.2 * hash2(i, 3, seed) ** 2; c.beginPath(); c.ellipse(x, y, r * 1.5, r, hash2(i, 4, seed) * 3, 0, Math.PI * 2); c.fill(); } // where a grain of dust kept the ink away
}
const seedOf = (text: string): number => { let h = 7; for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0; return h; };
/** Waits for the lettering, a second at most; without it the print is set in the system's serif. */
const lettering = (): Promise<unknown> => Promise.race([document.fonts?.load(`100px ${SERIF}`) ?? null, new Promise((done) => setTimeout(done, 1000))]).catch(() => null);
const MOST = 1e6;
/** The whole print as a picture file, 1800 x 2400, under a megabyte. Fails when the browser refuses. */
export async function png(day: DayPrint): Promise<Blob> {
  await lettering(); const c = document.createElement('canvas'); c.width = PRINT_W; c.height = PRINT_H; const x = c.getContext('2d', { alpha: false }); if (!x) throw new Error('no canvas');
  const press = (rough: boolean): Promise<Blob | null> => { ink(x, day, Infinity, rough); return new Promise((done) => c.toBlob(done, 'image/png')); }; let blob = await press(true); if (blob && blob.size > MOST) blob = await press(false); // grain is what makes a file heavy
  c.width = c.height = 0; if (!blob) throw new Error('no picture'); return blob;
}
/** What the print says to somebody who cannot see it. */
export const altText = (day: DayPrint): string => `Print of the day: ${day.place}, ${span(day.from, day.to)}.`;
/** one-more-wave-2026-12-30-gull-island.png */
export const fileName = (day: DayPrint): string => `one-more-wave-${day.date}-${day.place.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`;
