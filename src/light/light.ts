// What the light is like at an hour of the day: colours, where the sun and the
// moon stand, stars. A smooth loop through the rows of data/light.json, which is
// the table of the art bible.

import { Color, Vector3 } from 'three';
import data from '../../data/light.json' with { type: 'json' };
import { smooth } from '../core/math.ts';

const COLOURS = ['zenith', 'mid', 'near', 'far', 'disc', 'sun', 'ambient', 'deep', 'face', 'lip', 'shallow', 'foam', 'foamShade', 'haze'] as const;
const NUMBERS = ['power', 'sunUp', 'moonUp', 'stars', 'glow'] as const;
type ColourName = (typeof COLOURS)[number]; type NumberName = (typeof NUMBERS)[number];
type Row = { h: number; name: string } & Record<ColourName, string> & Record<NumberName, number> & { pace: number };
type Lab = [number, number, number];

/** Undoes the tone curve of the last pass for bright colours, so the screen shows what the table says. */
const untone = (x: number): number => (x < 0.8 ? x : 0.8 + 0.2 * Math.atanh((Math.min(x, 0.99) - 0.8) / 0.2));
// OKLab: the space in which half way between two colours looks half way
const toLab = (c: Color): Lab => {
  const l = Math.cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = Math.cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = Math.cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromLab = ([L, a, b]: Lab, o: Color): Color => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return o.setRGB(untone(Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)), untone(Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)), untone(Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)));
};
const mixLab = (a: Lab, b: Lab, t: number): Lab => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const ROWS = (data.hours as Row[]).map((r) => ({ h: r.h, name: r.name, c: COLOURS.map((k) => toLab(new Color(r[k]))), n: NUMBERS.map((k) => r[k]) }));
const DISC = COLOURS.indexOf('disc'), AMBER = toLab(new Color('#ffc83d')), MID = COLOURS.indexOf('mid'), LIP = COLOURS.indexOf('lip'), LILAC = toLab(new Color('#c9b9d4')), VIOLET = toLab(new Color('#b59cc9'));
/** The disc stays pale for a while, then passes through amber on its way to red, and the reverse in the morning. */
function disc(a: Lab, b: Lab, t: number, from: number): Lab {
  const red = from === 17 ? t : from === 5.8 ? 1 - t : -1; if (red < 0) return mixLab(a, b, t);
  const pale = from === 17 ? a : b, dark = from === 17 ? b : a, x = smooth(0.35, 1, red); return x < 0.5 ? mixLab(pale, AMBER, x * 2) : mixLab(AMBER, dark, x * 2 - 1);
}

/** Between two colours that lie opposite each other there is only grey, so the way goes round by a third: art bible, section 4. */
const by = (via: Lab, a: Lab, b: Lab, t: number): Lab => (t < 0.5 ? mixLab(a, via, t * 2) : mixLab(via, b, t * 2 - 1));

/** Minutes of the day per second of a ride, straight between the rows. */
export function paceAt(hour: number): number { const r = data.hours as Row[], n = r.length; let i = n - 1; while (i > 0 && r[i]!.h > hour) i--; const a = r[i]!, b = r[(i + 1) % n]!, span = (b.h - a.h + 24) % 24; return a.pace + ((b.pace - a.pace) * ((hour - a.h + 24) % 24)) / span; }

/** The light of one moment. Colours are linear. */
export class Light {
  hour = 17; /** What this part of the day is called. */ name = '';
  readonly c = Object.fromEntries(COLOURS.map((k) => [k, new Color()])) as Record<ColourName, Color>;
  power = 1; sunUp = 10; moonUp = -20; stars = 0; glow = 0;
  /** Where the sun and the moon stand, radians from straight toward the beach (-z), positive toward +x. */
  bearing = 1.3;
  readonly sunDir = new Vector3(0, 0, -1); readonly moonDir = new Vector3(0, 0, -1);
  /** The one that lights the water now, and how much of the light is the moon's. */
  readonly keyDir = new Vector3(0, 0, -1); night = 0; /** How much of the discs is seen, 0..1. */ shown = 1; /** How far the clouds have moved, degrees. */ drift = 0;
  private readonly was = { c: Object.fromEntries(COLOURS.map((k) => [k, new Color()])) as Record<ColourName, Color>, n: [1, 0, 0, 0], shown: 1, sunUp: 10, moonUp: -20, sun: new Vector3(), moon: new Vector3(), key: new Vector3() };

  /** Sets everything for `hour` (0..24). */
  at(hour: number): this {
    this.shown = 1; this.hour = hour = ((hour % 24) + 24) % 24; const n = ROWS.length;
    let i = n - 1; while (i > 0 && ROWS[i]!.h > hour) i--;
    const row = (k: number): (typeof ROWS)[number] => ROWS[(k + n) % n]!, a = row(i), b = row(i + 1);
    const gap = (p: number, q: number): number => (row(q).h - row(p).h + 24) % 24 || 24, span = gap(i, i + 1), t = ((hour - a.h + 24) % 24) / span; this.name = t < 0.5 ? a.name : b.name;
    COLOURS.forEach((k, c) => fromLab(c === DISC ? disc(a.c[c]!, b.c[c]!, t, a.h) : c === MID && a.h === 15 ? by(LILAC, a.c[c]!, b.c[c]!, t) : c === LIP && a.h === 19.2 ? by(VIOLET, a.c[c]!, b.c[c]!, t) : mixLab(a.c[c]!, b.c[c]!, t), this.c[k]));
    const num = (c: number): number => { // numbers follow a curve that does not swing past the rows
      const v = [row(i - 1), a, b, row(i + 2)].map((r) => r.n[c]!) as [number, number, number, number], d0 = (v[1] - v[0]) / gap(i - 1, i), d1 = (v[2] - v[1]) / span, d2 = (v[3] - v[2]) / gap(i + 1, i + 2);
      const flat = (p: number, q: number): number => (p * q <= 0 ? 0 : (2 * p * q) / (p + q)), m0 = flat(d0, d1) * span, m1 = flat(d1, d2) * span, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * v[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * v[2] + (t3 - t2) * m1;
    };
    this.power = num(0); this.sunUp = num(1); this.moonUp = num(2); this.stars = num(3); this.glow = num(4);
    const dir = (o: Vector3, deg: number): Vector3 => { const up = (deg * Math.PI) / 180, s = this.bearing; return o.set(Math.sin(s) * Math.cos(up), Math.sin(up), -Math.cos(s) * Math.cos(up)); };
    dir(this.sunDir, this.sunUp); dir(this.moonDir, this.moonUp); dir(this.keyDir, Math.max(this.sunUp, this.moonUp, 4)); this.night = smooth(-3, 3, this.moonUp - this.sunUp) * smooth(-2, -6, this.sunUp); return this;
  }
  /** Remembers what is on screen now: the next `turn` begins there, also in the middle of another one. */
  keep(): void { const w = this.was; for (const k of COLOURS) w.c[k].copy(this.c[k]); w.n = [this.power / (0.4 + 0.6 * this.shown), this.stars, this.glow, this.night]; w.shown = this.shown; w.sunUp = this.sunUp; w.moonUp = this.moonUp; w.sun.copy(this.sunDir); w.moon.copy(this.moonDir); w.key.copy(this.keyDir); }
  /** That light turning into the one of `hour`, `f` from 0 to 1: the discs go out and come back, they do not travel. */
  turn(hour: number, f: number): this {
    const w = this.was, e = smooth(0, 1, f); this.at(hour); for (const k of COLOURS) this.c[k].lerpColors(w.c[k], this.c[k], e); this.shown = f < 0.5 ? w.shown * (1 - 2 * f) : 2 * f - 1;
    [this.power, this.stars, this.glow, this.night] = [this.power, this.stars, this.glow, this.night].map((v, i) => w.n[i]! + (v - w.n[i]!) * e) as [number, number, number, number]; this.power *= 0.4 + 0.6 * this.shown; this.keyDir.lerp(w.key, 1 - e).normalize();
    if (f < 0.5) { this.sunUp = w.sunUp; this.moonUp = w.moonUp; this.sunDir.copy(w.sun); this.moonDir.copy(w.moon); } return this;
  }
  /** The brightness of the key light in one colour. */
  key(o: Color): Color { return o.copy(this.c.sun).multiplyScalar(this.power); }
}
