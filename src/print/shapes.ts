// The day as shapes on paper: where every line, wave, tube and leap of a ride
// lies, in print pixels. Rule 6 and formulas 3 and 4 of
// design/gdd/beach-and-print.md. No canvas here, so it can be measured.

import data from '../../data/beach.json' with { type: 'json' };
import { clamp, lerp, smooth } from '../core/math.ts';
import { noise1 } from '../core/rng.ts';
import { inkAt, type Rgb } from './hours.ts';
import type { DayPrint, RideLine } from './print.ts';
import { AIR, FALL, hourBetween, TUBE, turnsOf, unpack, type Sample } from './samples.ts';

const K = data.print;
/** How metres become pixels, the same for every ride of the day. */
export interface Scale { /** Pixels per metre along the wave, and up. */ readonly sx: number; readonly sy: number; /** From one ride's trough to the next, and the first trough. */ readonly row: number; readonly first: number }
/** The printed field inside the margin of bare paper; words stand below it. */
export const FIELD = { x0: 126, x1: 1674, y0: 126, y1: 2070 } as const;
const LEFT = 150, RIGHT = 1650, WIDE = RIGHT - LEFT;
/** Formula 3, with a strip of sky kept free above the first ride: `long` is the longest ride in metres. */
export function scaleFor(rides: number, long: number): Scale { const n = Math.max(1, rides), top = 170 + K.sky, tall = 1900 - K.sky, row = Math.min(620, tall / n), sx = Math.min(12, WIDE / Math.max(long, 1)); return { sx, sy: Math.min((0.95 * row) / 7, K.stretch * sx), row, first: top + (tall - n * row) / 2 + 0.8 * row }; }
/** Formula 4: a hard rail draws a thick line. */
export const lineWidth = (rail: number, sy: number): number => clamp(sy * (0.09 + K.railWidth * rail ** 1.5), K.thinnest, 22);

/** A spot of a brush stroke: where, and how wide. */
export type Dab = readonly [x: number, y: number, w: number];
export type Spot = readonly [x: number, y: number];
export interface RideShapes {
  /** Colours along the ride from x0 to x1. */ readonly x0: number; readonly x1: number; readonly inks: readonly Rgb[]; readonly hours: readonly number[];
  /** The swell this ride belongs to, right across the field: its top line, left to right. */ readonly swell: readonly Spot[];
  /** The wave: closed outlines from the trough up to the lip. */ readonly waves: readonly (readonly Spot[])[];
  /** Tubes: the dark almond, and the light that falls in at the open end. */ readonly tubes: readonly { readonly outer: readonly Spot[]; readonly light: readonly Spot[] }[];
  /** Leaps: the path flown, and a ring for every full turn. */ readonly airs: readonly { readonly path: readonly Spot[]; readonly wide: number; readonly rings: readonly { x: number; y: number; r: number }[] }[];
  /** The board's path in ink, and in bare paper where it ran through a tube. */ readonly strokes: readonly { readonly dabs: readonly Dab[]; readonly bare: boolean }[];
  /** After a fall. */ readonly dots: readonly { x: number; y: number; r: number }[];
}

/** The top line of swell `i` where nobody rides it, right across the field; `y0` is its trough. */
export function calm(i: number, s: Scale, y0 = s.first + s.row * i): Spot[] { const out: Spot[] = [], tall = Math.min(s.sy, 40); for (let x = FIELD.x0; x <= FIELD.x1; x += 6) out.push([x, y0 - tall * (1.25 + 0.5 * noise1(x / 430 + i * 3.7, 3) + 0.2 * noise1(x / 170 + i * 5.1, 4))]); return out; }

/** Smooth in-between samples: the kept ones are the corners of a path that had none. */
function flow(list: readonly Sample[], s: Scale): Sample[] {
  const out: Sample[] = []; const n = list.length; if (n < 2) return [...list];
  for (let i = 0; i < n - 1; i++) {
    const p = list[i]!, q = list[i + 1]!, a = list[Math.max(0, i - 1)]!, b = list[Math.min(n - 1, i + 2)]!, gap = (u: Sample, v: Sample): number => Math.max(1e-3, Math.hypot(u.a - v.a, u.h - v.h) ** 0.5);
    const d1 = gap(p, q), d0 = i ? gap(a, p) : d1, d2 = i < n - 2 ? gap(q, b) : d1; // centripetal: no loops, no overshoot
    const m = (k: 'a' | 'h'): [number, number] => [(p[k] - a[k]) / d0 - (q[k] - a[k]) / (d0 + d1) + (q[k] - p[k]) / d1, (q[k] - p[k]) / d1 - (b[k] - p[k]) / (d1 + d2) + (b[k] - q[k]) / d2], ma = m('a'), mh = m('h');
    const steps = clamp(Math.ceil(Math.hypot((q.a - p.a) * s.sx, (q.h - p.h) * s.sy) / 7), 1, 60);
    for (let j = 0; j < steps; j++) { const t = j / steps, t2 = t * t, t3 = t2 * t, h = (u: number, v: number, w: readonly [number, number]): number => (2 * t3 - 3 * t2 + 1) * u + (t3 - 2 * t2 + t) * w[0] * d1 + (3 * t2 - 2 * t3) * v + (t3 - t2) * w[1] * d1;
      out.push({ a: h(p.a, q.a, ma), h: Math.max(0, h(p.h, q.h, mh)), lip: lerp(p.lip, q.lip, t), rail: lerp(p.rail, q.rail, t), hour: hourBetween(p.hour, q.hour, t), flags: p.flags & ~FALL }); }
  }
  out.push(list[n - 1]!); return out;
}
/** Splits at every change of `of`; neighbours share a spot, so nothing gapes. */
function runs<T>(list: readonly Sample[], of: (s: Sample) => T): { from: number; to: number; is: T }[] { const out: { from: number; to: number; is: T }[] = []; for (let i = 0; i < list.length; i++) { const is = of(list[i]!), last = out.at(-1); if (last && last.is === is) last.to = i; else { if (last) last.to = i; out.push({ from: i, to: i, is }); } } return out.filter((r) => r.to > r.from); }

/** Everything ride `i` of the day puts on the paper; `shown` 0..1 is how much of it is drawn so far. */
export function rideShapes(ride: RideLine, i: number, s: Scale, shown = 1): RideShapes {
  const kept = unpack(ride.data), long = kept.reduce((m, q) => Math.max(m, q.a), 0), y0 = s.first + s.row * i, X = (a: number): number => (ride.way > 0 ? LEFT + s.sx * a : RIGHT - s.sx * a), Y = (h: number): number => y0 - s.sy * h; let list = flow(kept, s);
  const whole = list; if (shown < 1) { let all = 0; const at = list.map((q, k) => (k ? (all += Math.hypot((q.a - list[k - 1]!.a) * s.sx, (q.h - list[k - 1]!.h) * s.sy)) : 0)), end = all * shown; list = list.slice(0, Math.max(2, at.findIndex((v) => v >= end) + 1)); }
  const spots = (from: number, to: number): Spot[] => list.slice(from, to + 1).map((q) => [X(q.a), Y(q.h)]);
  // the wave stands where she has been for the first time
  const crest = whole.filter(((most) => (q: Sample): boolean => q.a > most && ((most = q.a), true))(-1)), grown = list.reduce((m, q) => Math.max(m, q.a), 0), lipAt = (a: number): number => { let k = 1; while (k < crest.length - 1 && crest[k]!.a < a) k++; const p = crest[k - 1]!, q = crest[k] ?? p; return lerp(p.lip, q.lip, clamp((a - p.a) / (q.a - p.a || 1), 0, 1)); };
  // behind her the wave has broken and falls away soon, ahead of her its shoulder runs out long
  const { behind, ahead } = K, A = (x: number): number => (ride.way > 0 ? x - LEFT : RIGHT - x) / s.sx, rise = (a: number): number => smooth(-behind, behind * 0.3, a) * (1 - smooth(-ahead * 0.08, ahead, a - long)) ** 1.6, wave = (a: number): number => lipAt(clamp(a, 0, long)) * (1 - 0.12 * smooth(0, ahead, a - long));
  const swell: Spot[] = calm(i, s).map(([x, y]) => { const a = A(x); return [x, lerp(y, Y(wave(a)), rise(a))]; });
  const face = swell.filter(([x]) => A(x) > -behind && A(x) < grown + ahead * 0.8), foot = (x: number, k: number): Spot => [x, y0 + 0.16 * s.sy * noise1(x / 260 + i * 2.3, 6) * k], waves: Spot[][] = face.length > 1 ? [[...face, ...face.map(([x, y]): Spot => { const k = Math.sqrt(rise(A(x)) * (1 - smooth(grown, grown + ahead * 0.8, A(x)))), f = foot(x, k); return [x, lerp(y, f[1], k)]; }).reverse()]] : [];
  const tubes: RideShapes['tubes'][number][] = [], airs: RideShapes['airs'][number][] = [], strokes: RideShapes['strokes'][number][] = [], tall = Math.max(34, 2.8 * s.sy);
  for (const r of runs(list, (q) => q.flags & (TUBE | AIR))) {
    const path = spots(r.from, r.to), n = path.length;
    if (r.is & AIR) { const turns = list.slice(r.from, r.to + 1).reduce((m, q) => Math.max(m, turnsOf(q.flags)), 0), done = whole.length === list.length || r.to < list.length - 1; airs.push({ path, wide: Math.max(2, 0.09 * s.sy), rings: done ? Array.from({ length: turns }, (_, k) => { const [x, y] = along(path, (k + 1) / (turns + 1)); return { x, y, r: Math.max(8, 0.5 * s.sy) }; }) : [] }); continue; }
    if (r.is & TUBE) tubes.push(almond(path, tall));
    const bare = !!(r.is & TUBE), dabs = path.map(([x, y], k): Dab => [x, y, Math.max(bare ? 4 : 0, lineWidth(list[r.from + k]!.rail, s.sy))]); if (n > 1) strokes.push({ dabs, bare });
  }
  // both ends of the ride run out; a fall ends full
  const fell = !!(kept.at(-1)!.flags & FALL), first = strokes[0], last = strokes.at(-1), taper = 3 * s.sx; if (first && !(list[0]!.flags & AIR)) thinOut(first.dabs as Dab[], taper, false); if (last && !fell && !(list.at(-1)!.flags & AIR)) thinOut(last.dabs as Dab[], taper, true);
  const dots: RideShapes['dots'][number][] = []; if (fell && list.length === whole.length) { const [x, y] = [X(list.at(-1)!.a), Y(list.at(-1)!.h)]; [6, 5, 4].forEach((r, k) => dots.push({ x: x + ride.way * 20 * (k + 1), y: y + 3 * (k + 1), r })); }
  const hours = Array.from({ length: 5 }, (_, k) => kept[Math.round((k / 4) * (kept.length - 1))]!.hour), inks = hours.map(inkAt);
  return { x0: X(0), x1: X(Math.max(long, 1)), hours, inks, swell, waves, tubes, airs, strokes, dots };
}
function along(path: readonly Spot[], f: number): Spot { let all = 0; const at = path.map((p, i) => (i ? (all += Math.hypot(p[0] - path[i - 1]![0], p[1] - path[i - 1]![1])) : 0)), i = Math.max(1, at.findIndex((v) => v >= all * f)), t = (all * f - at[i - 1]!) / (at[i]! - at[i - 1]! || 1); return [lerp(path[i - 1]![0], path[i]![0], t), lerp(path[i - 1]![1], path[i]![1], t)]; }
/** An almond around the way through the tube, pointed at both ends; she looks toward its open end, the last one. */
function almond(path: readonly Spot[], tall: number): RideShapes['tubes'][number] {
  const [ax, ay] = path[0]!, [bx, by] = path.at(-1)!, n = 28; tall = Math.min(tall, Math.abs(bx - ax) * 0.7); const mean = path.reduce((m, p) => m + p[1], 0) / path.length, bow = mean - (ay + by) / 2;
  const eye = (from: number, high: number, drop: number): Spot[] => { const up: Spot[] = [], down: Spot[] = []; for (let i = 0; i <= n; i++) { const t = lerp(from, 1, i / n), w = (high / 2) * Math.sin(Math.PI * (i / n) ** 0.85) ** 1.25, x = lerp(ax, bx, t), y = lerp(ay, by, t) + bow * 1.4 * Math.sin(Math.PI * t) + drop * Math.sin((Math.PI * i) / n); up.push([x, y - w * 1.08]); down.push([x, y + w * 0.92]); } return [...up, ...down.reverse().slice(1, -1)]; };
  return { outer: eye(0, tall, 0), light: eye(0.42, tall * 0.5, tall * 0.1) };
}
function thinOut(dabs: Dab[], over: number, end: boolean): void { const list = end ? [...dabs].reverse() : [...dabs]; let run = 0, was = list[0]!; list.forEach((d, i) => { run += Math.hypot(d[0] - was[0], d[1] - was[1]); was = d; if (run < over) dabs[end ? dabs.length - 1 - i : i] = [d[0], d[1], d[2] * (0.12 + 0.88 * Math.sqrt(run / over))]; }); }

/** All rides of a day with their common scale. */
export function dayScale(day: DayPrint): Scale { return scaleFor(day.rides.length, day.rides.reduce((m, r) => Math.max(m, unpack(r.data).reduce((n, q) => Math.max(n, q.a), 0)), 0)); }
/** A brush stroke as a closed outline: `w` wide around its path, with round ends. */
export function outline(dabs: readonly Dab[]): Spot[] {
  const n = dabs.length, left: Spot[] = [], right: Spot[] = []; if (n < 2) return [];
  for (let i = 0; i < n; i++) { const p = dabs[Math.max(0, i - 1)]!, q = dabs[Math.min(n - 1, i + 1)]!, [x, y, w] = dabs[i]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l; left.push([x + (nx * w) / 2, y + (ny * w) / 2]); right.push([x - (nx * w) / 2, y - (ny * w) / 2]); }
  const cap = (i: number, from: Spot): Spot[] => { const [x, y, w] = dabs[i]!, a = Math.atan2(from[1] - y, from[0] - x); return [1, 2, 3, 4].map((k) => [x + Math.cos(a - (k * Math.PI) / 5) * (w / 2), y + Math.sin(a - (k * Math.PI) / 5) * (w / 2)]); };
  return [...left, ...cap(n - 1, left[n - 1]!), ...right.reverse(), ...cap(0, right[n - 1]!)];
}
