// The name of the game, standing on the water where the sky begins: "One More"
// over "Wave", the sun or the moon inside the O when the hour allows it. Drawn
// from the real letters of the font. Design: design/art/art-bible.md, section 8.

import { BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, RedFormat, Vector2, Vector3, Vector4, type ShaderMaterial } from 'three';
import { clamp, damp, lerp, mod, smooth, TAU, wrapAngle } from '../core/math.ts';
import type { Moment, Part } from '../game/moment.ts';
import type { Shared } from '../gfx/shared.ts';
import { CHOP } from '../sea/sea.ts';
import './words.css';

const RAD = Math.PI / 180;
/** Art bible 8, and what the eye asked for on top of it. Lengths in em, unless they say otherwise. */
const LOOK = {
  /** Em, as a share of the picture's height, and from line to line. */ size: 0.2, line: 0.8,
  /** How far the size may give way for the light, smallest and largest, and for her. */ give: [0.8, 1.12], tight: 0.78, /** Between these heights the disc fits into the O; under the next one it fits below it, where "Wave" then makes room. */ inside: [1.1, 1.2], below: 0.56, room: 0.8, /** From here on it stands free over the O. */ over: 1.98, /** Half the disc. */ disc: 0.2,
  /** Free picture beside the name, share of the width, and the least there may be when it follows the light or the picture is upright. */ margin: 0.045, near: 0.024, /** Clear sky between the name and her, share of the width: 53 px of 960. */ clear: 0.055, /** Half of her with her arms out, metres. */ arms: 1.05, /** Free sky over the name, share of the height. */ sky: 0.07,
  /** Metres from the eye to the letters, and how deep their feet stand in the water at rest. */ away: 330, sunk: 0.7,
  /** Seconds. */ come: 0.8, go: 1.6, turn: 0.6, ink: '#0b2430', paper: '#fff6e6', /** More stars than this: paper. */ stars: 0.3, /** The mirror in the water, for ink and for paper: both look like a third. */ mirror: [0.56, 0.13], /** How much the sky helps at dawn and dusk, when it is neither dark nor light. */ help: [0.5, 0.4],
} as const;

/** The letters, drawn for this name alone: a thousandth of an em, y down, feet at 0. Thick strokes 120 to 160, thin ones 30; the O and the o lean like a brush holds them, the bars of the e climb like a swell,
 * and every free arm (r, W, v, a) breaks at its end like a lip. The same outlines stand in index.html for the first second. */
export const LETTERS = {
  O: 'M762-364C762-573 593-742 384-742C175-742 6-573 6-364C6-155 175 14 384 14C593 14 762-155 762-364ZM605-427C656-250 598-78 476-43C354-8 214-123 163-301C112-478 170-650 292-685C414-720 554-605 605-427Z',
  o: 'M494-252C494-398 385-517 250-517C115-517 6-398 6-252C6-106 115 13 250 13C385 13 494-106 494-252ZM375-288C411-163 384-46 315-26C246-6 161-91 125-216C89-341 116-458 185-478C254-498 339-413 375-288Z',
  n: 'M10-443C52-443 72-435 72-375L192-375L192-515C132-497 52-471 10-459L10-443ZM240 0L240-20C211-24 192-36 192-76L192-445L72-445L72-76C72-36 49-24 14-20L14 0ZM178-312C217-380 252-469 330-469C383-469 370-393 370-340C370-247 370-153 370-60L490-60C490-153 490-247 490-340C490-431 421-511 330-511C239-511 204-402 158-324ZM546 0L546-20C512-24 490-36 490-76L490-200L370-200L370-76C370-36 351-24 322-20L322 0Z',
  e: 'M457-305C449-416 373-517 262-517C123-517 20-395 20-256C20-109 138 12 285 12C370 12 435-55 476-130L468-134C434-69 359-40 285-40C183-40 140-154 140-256C140-357 161-483 262-483C343-483 357-379 363-299ZM119-236C178-242 235-253 292-264C347-275 403-280 459-288L455-318C399-310 343-299 288-288C231-277 174-270 117-264Z',
  r: 'M10-443C52-443 72-435 72-375L192-375L192-515C132-497 52-471 10-459L10-443ZM256 0L256-20C218-24 192-36 192-76L192-445L72-445L72-76C72-36 49-24 14-20L14 0ZM178-312C213-373 232-462 302-467C322-468 318-439 320-419C323-390 349-369 377-372C406-375 427-401 424-429C418-487 356-515 298-511C216-505 200-395 158-324Z',
  M: 'M212 0L212-20C162-24 128-36 128-76L128-720L92-720L92-76C92-36 61-24 14-20L14 0ZM8-710C58-706 92-694 92-654L128-654C128-694 137-706 150-710L150-730L8-730ZM402 12L438 12L482-120L236-730L74-730ZM402 12L438 12L750-730L714-730ZM926 0L926-20C882-24 852-36 852-76L852-720L712-720L712-76C712-36 681-24 634-20L634 0ZM714-710C724-706 730-694 730-654L852-654C852-694 882-706 926-710L926-730L714-730Z',
  W: 'M348 12L384 12L426-92L212-730L52-730ZM350 12L386 12L572-474L534-474ZM720 12L754 12L790-92L584-730L424-730ZM752 6C828-193 904-391 981-590C997-633 1017-683 1063-685C1083-686 1075-653 1077-633C1081-605 1107-586 1135-589C1163-593 1182-619 1179-647C1171-701 1116-731 1061-729C1000-727 971-660 949-602C873-403 796-205 720-6ZM-12-710C49-706 90-694 90-654L190-654C190-694 229-706 288-710L288-730L-12-730ZM362-710C422-706 462-694 462-654L560-654C560-694 600-706 660-710L660-730L362-730Z',
  v: 'M248 12L279 12L313-84L160-505L28-505ZM277 5C330-125 383-256 435-387C449-420 459-466 495-467C513-468 502-438 504-420C508-394 531-377 556-380C582-384 599-407 596-432C589-480 542-509 493-507C443-505 428-444 409-397C357-267 304-136 251-5ZM-22-487C25-483 56-474 56-441L140-441C140-474 173-483 222-487L222-505L-22-505Z',
  a: 'M61-401C56-373 75-346 103-341C131-336 158-355 163-383C170-424 189-470 230-470C279-470 292-409 292-360C292-270 292-180 292-90C292-27 361 3 424 3C457 3 473-35 493-62L487-66C471-46 449-31 424-31C400-31 412-66 412-90C412-180 412-270 412-360C412-451 321-506 230-506C155-506 74-475 61-401ZM325-316C280-295 228-293 182-272C111-241 24-207 24-130C24-50 92 11 172 11C240 11 288-47 320-107L300-117C274-68 227-31 172-31C131-31 136-89 136-130C136-174 158-218 198-236C244-256 290-275 335-296Z',
} as const;
type Letter = keyof typeof LETTERS;
/** The words: how wide, where the ink begins, where each letter stands. */
export const WORDS = [{ text: 'One', wide: 1.792, from: .006, at: [0, .764, 1.316] }, { text: 'More', wide: 2.332, from: .008, at: [0, .934, 1.434, 1.856] }, { text: 'Wave', wide: 2.444, from: -.012, at: [0, .918, 1.398, 1.968] }] as const;
/** Between two words, the middle of the O, the height of the capitals. */
const SPACE = 0.205, O = { x: 0.384, y: 0.364, /** Its opening leans: to the left so much for each em up. */ lean: 0.27 }, CAP = 0.742;

/** Where the name stands in the picture. Lengths are in picture units: the picture is `2 * tan(fov / 2)` high, its middle is (0, 0), y up. */
export interface NamePlace { /** Height of one em. */ em: number; /** Left end of the ink. */ x: number; /** Lowest baseline. */ y: number; /** Width of the ink, em. */ wide: number; /** Where each word begins, em from the left end and from the lowest baseline. */ words: readonly (readonly [number, number])[]; /** The light is in reach of the O. */ lit: boolean }
/** The lens, as far as the name cares. */
export interface NameLook { aspect: number; /** Vertical field of view and pitch, radians. */ fov: number; pitch: number; /** Metres from the eye down to the letters' feet. */ down: number }

/** Composes the name: `disc` is where the light stands in the picture (null: nowhere near), `side` which half is free, -1 left, 1 right; `was` says that the light was in reach of the O a moment ago; `edge` is where her clear sky begins, on the other side of the name. */
export function placeName(look: NameLook, disc: { x: number; y: number } | null, side = -1, was = false, edge = side < 0 ? Infinity : -Infinity): NamePlace {
  const high = 2 * Math.tan(look.fov / 2), full = high * look.aspect, y = (-look.down / LOOK.away - Math.sin(look.pitch)) / Math.cos(look.pitch), [one, two, three] = WORDS, more = one.wide + SPACE, wide = more + two.wide - one.from;
  const words: [number, number][] = [[-one.from, LOOK.line], [more - one.from, LOOK.line], [-three.from, 0]], margin = look.aspect < 1.1 ? LOOK.near : LOOK.margin, usual = Math.min(LOOK.size * high, ((1 - 2 * margin) * full) / wide, (high / 2 - y - LOOK.sky * high) / (LOOK.line + CAP));
  // from where to where it may stand: she needs clear sky, but the name never gives way more than a little
  const rim = (0.5 - margin) * full, need = usual * LOOK.tight * wide, a = side < 0 ? -rim : Math.min(Math.max(-rim, edge), rim - need), b = side < 0 ? Math.max(Math.min(rim, edge), need - rim) : rim;
  let em = Math.min(usual, (b - a) / wide); const place = (x: number, lit = false): NamePlace => ({ em, wide, y, words, x, lit }), last = (): number => b - wide * em; if (!disc) return place(side < 0 ? a : last());
  const least = (LOOK.near - 0.5) * full, most = (b - disc.x) / (wide - O.x + one.from), before = disc.x - (LOOK.disc + 0.15 + wide) * em;
  if (most < em * (was ? LOOK.tight - 0.06 : LOOK.tight)) { const h = (disc.y - y) / em; return place(h > 0.6 && h < 2 && before > least ? Math.min(before, last()) : side < 0 ? a : last()); } em = Math.min(em, most); // too far to the right: it closes the line like a full stop
  // too far to the left: the name begins behind it
  if (disc.x - (O.x - one.from) * em < least - (was ? 0.16 : 0.08) * em) return place(Math.min(last(), Math.max(side < 0 ? a : last(), disc.x + (LOOK.disc + 0.16) * em)));
  // the light belongs into the O; when it is too low for that it stands before "Wave", and high in the sky it is on its own
  const h = (disc.y - y) / em, [lo, hi] = LOOK.give, [c, d] = LOOK.inside, wanted = h < c ? h / c : h > d ? h / d : 1;
  if (wanted > lo - 0.05 && wanted < hi + 0.04) em *= clamp(wanted, lo, hi); else if (h > -0.3 && h < c) { words[2]![0] += LOOK.room; em *= clamp(h / LOOK.below, 1, hi); } else if (h > d && h < LOOK.over) em *= Math.max(h / LOOK.over, 0.84);
  em = Math.min(Math.max(em, usual * LOOK.tight), most, (b - least) / wide); const rise = clamp((disc.y - y) / em - LOOK.line - O.y, -0.12, 0.12); return place(clamp(disc.x - (O.x - one.from - O.lean * rise) * em, least, last()), true);
}

/** The same place on the page, for the letters that stand in index.html until the sea is ready: pixels of the point where the lowest baseline begins, of one em, and where each word goes in thousandths of an em, y down. */
export function onPage(p: NamePlace, words: readonly (readonly [number, number])[], fov: number, width: number, height: number): { left: number; feet: number; em: number; words: [number, number][] } {
  const px = height / (2 * Math.tan(fov / 2)); return { left: width / 2 + p.x * px, feet: height / 2 - p.y * px, em: p.em * px, words: words.map(([x, y]) => [Math.round(x * 1000), 0 - Math.round(y * 1000)]) };
}

/** Where a direction (angle in the plane, height angle) falls in the picture, picture units; null behind the eye. */
function seen(at: number, up: number, yaw: number, pitch: number): { x: number; y: number } | null {
  const a = at - yaw, cu = Math.cos(up), su = Math.sin(up), cp = Math.cos(pitch), sp = Math.sin(pitch), f = cu * cp * Math.cos(a) + su * sp; return f < 0.2 ? null : { x: (cu * Math.sin(a)) / f, y: (su * cp - cu * sp * Math.cos(a)) / f };
}

/** Keeps the name's place from picture to picture: numbers only. It stands still on the horizon while the lens sways, and comes along only when it must to stay whole and out of her way. */
export class NameWalk {
  /** Where it stands now; null before the first step. */ place: NamePlace | null = null;
  /** Which side of the picture it has: -1 left, 1 right. */ side = -1;
  /** Where each word begins, em, on its way there. */ readonly words: [number, number][] = [[0, 0], [0, 0], [0, 0]];
  private at = NaN; private big = 0; private edge = 0; private shape = 0;
  /** Forgets the place. */
  still(): void { this.at = NaN; this.place = null; }
  step(m: Pick<Moment, 'dt' | 'lens' | 'light' | 'board'>): NamePlace {
    const { lens: l, light, board: b, dt } = m, look = { aspect: l.aspect, fov: l.fov * RAD, pitch: l.pitch, down: l.eye.y + LOOK.sunk }, dir = light.sunUp > light.moonUp ? light.sunDir : light.moonDir, up = Math.asin(clamp(dir.y, -1, 1)), first = Number.isNaN(this.at), /* a turned phone: whole in the first picture, as on a new page */ fresh = first || l.aspect !== this.shape, halfW = Math.tan(look.fov / 2) * l.aspect;
    const view = seen(Math.atan2(dir.z, dir.x), clamp(up, 0, 14 * RAD), l.yaw, l.pitch), disc = view && Math.abs(view.x) < halfW ? view : null;
    // she: how far she reaches toward the name, and the sky she keeps free
    const dx = b.p.x - l.eye.x, dz = b.p.z - l.eye.z, she = seen(Math.atan2(dz, dx), Math.atan2(b.p.y + 0.9 - l.eye.y, Math.hypot(dx, dz)), l.yaw, l.pitch), reach = LOOK.arms / Math.max(3, Math.hypot(dx, dz)) + LOOK.clear * 2 * halfW, off = she ? she.x : 0; this.shape = l.aspect; if (fresh) this.place = null; if (first || Math.abs(off) > 0.12 * halfW) this.side = off < 0 ? 1 : -1;
    const free = l.aspect < 1.1 && she !== null && she.y + 1.15 / Math.hypot(dx, dz) < (this.place?.y ?? -l.pitch) + (LOOK.line - 0.12) * (this.place?.em ?? 0), wall = free ? -this.side * halfW : off + this.side * reach; // in an upright picture the eye stands high: she rides under the letters, and there is room for her hat beside "Wave"
    this.edge = fresh ? wall : damp(this.edge, wall, 3, dt); const p = placeName(look, disc, this.side, this.place?.lit, this.edge);
    const cp = Math.cos(l.pitch), turn = (x: number): number => l.yaw + Math.atan(x / cp), near = halfW * (1 - 2 * LOOK.near); this.big = fresh ? p.em / look.fov : damp(this.big, p.em / look.fov, 1.5, dt); p.em = this.big * look.fov;
    const from = turn(this.side > 0 ? Math.max(-near, Math.min(this.edge, near - p.wide * p.em)) : -near), to = Math.max(from, turn((this.side < 0 ? Math.min(near, this.edge) : near) - p.wide * p.em)), was = fresh ? turn(p.x) : l.yaw + wrapAngle(this.at - l.yaw); this.at = clamp(damp(was, turn(p.x), 1.5, dt), from, to); p.x = Math.tan(this.at - l.yaw) * cp;
    p.words.forEach(([x, y], i) => { const w = this.words[i]!; w[0] = fresh ? x : damp(w[0], x, 1.5, dt); w[1] = fresh ? y : damp(w[1], y, 1.5, dt); }); return (this.place = p);
  }
}

const EM = 400, ROW = 448, WIDE = 1200, FOOT = 60; // pixels in the picture of the letters: one em, one row, the width, free space under the baseline
/** Draws the three words, one under the other, and keeps only how much of each pixel is covered. */
function letters(): Uint8Array {
  const c = document.createElement('canvas'); c.width = WIDE; c.height = ROW * 3; const g = c.getContext('2d', { willReadFrequently: true })!, k = EM / 1000; g.fillStyle = '#fff';
  WORDS.forEach((w, row) => { for (let i = 0; i < w.text.length; i++) { g.setTransform(k, 0, 0, k, FOOT + w.at[i]! * EM, (row + 1) * ROW - FOOT); g.fill(new Path2D(LETTERS[w.text[i] as Letter])); } });
  const p = g.getImageData(0, 0, WIDE, ROW * 3).data, out = new Uint8Array(WIDE * ROW * 3); for (let i = 0; i < out.length; i++) out[i] = p[i * 4 + 3]!; return out;
}

const INK = /* glsl */ `
uniform sampler2D uLetters; uniform vec2 uWords[3]; uniform vec4 uBox; uniform vec3 uInk; uniform float uThere, uGone, uCalm;
/** How much ink lies at p, em from the left end of the lowest baseline. */
float ink(vec2 p, float lod) {
  float a = 0.; for (int i = 0; i < 3; i++) { vec2 q = (p - uWords[i]) * ${EM}. + ${FOOT}.; if (q.x < 0. || q.x > ${WIDE}. || q.y < 0. || q.y > ${ROW}.) continue; a = max(a, textureLod(uLetters, vec2(q.x, ${ROW}. * float(i + 1) - q.y) / vec2(${WIDE}., ${ROW * 3}.), lod).r); } return a;
}
/** What is left while the name goes: a swell washes through it from its feet. */
float left(vec2 p) {
  float n = noise(vec2(p.x * 1.1 + 3., p.y * 6.)) * .55 + noise(vec2(p.x * 3.7, p.y * 19. + 7.)) * .3 + sat(p.y / 1.7) * .35; return mix(smoothstep(-.02, .22, n - uGone * (.55 + .7 * uGone) + .02), 1. - uGone, uCalm);
}
`;
const STAND = /* glsl */ `uniform vec4 uBox; out vec2 vAt; out vec3 vP; void main() { vAt = mix(uBox.xy, uBox.zw, position.xy); vec4 p = modelMatrix * vec4(vAt, 0., 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const FRONT = INK + /* glsl */ `in vec2 vAt; in vec3 vP; uniform float uAid, uPale; uniform vec3 uHelp;
void main() {
  float going = uGone > 0. ? left(vAt) * uThere : uThere, a = 0.; vec2 b = uBox.zw - 2.5; if (vAt.x > -.12 && vAt.x < b.x + .12 && vAt.y < b.y + .1) a = ink(vAt, max(0., log2(fwidth(vAt.x) * ${EM}.) - .4)) * going;
  // at dawn and dusk the sky is neither dark nor light: it gives way a little behind the words, where it must
  float s = uAid * smoothstep(1., .2, length((vAt - b * vec2(.5, .3)) / (b * .5 + vec2(2.6, 1.9)))) * mix(.45 + .55 * sat(vAt.y / b.y), 1. - .55 * sat(vAt.y / b.y), uPale) * uThere * (1. - uGone), all = a + s * (1. - a); if (all < .004) discard;
  vec3 d = normalize(vP - uEye); float r = acos(clamp(dot(d, uKeyDir), -1., 1.)) / .01745329, day = 1. - uNight;
  vec3 c = uInk + uKey.rgb * uKey.a * day * (.035 * exp(-r / 6.) + .10 * exp(-r / 1.4)); // the light eats a little of the ink around it
  c = mix(c, uHaze, .10 * exp(-max(vAt.y, 0.) / .10) * day); outColor = vec4(mix(uHelp, c, a / all), all);
}`;
const LIE = /* glsl */ `out vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const MIRROR = INK + /* glsl */ `in vec3 vP; uniform vec3 uRight, uUp, uFront; uniform vec3 uPlace; uniform vec3 uChop[3]; uniform float uMirror, uReach;
void main() {
  vec3 d = vP - uEye; float f = dot(d, uFront), dist = length(d.xz); vec2 p = (vec2(dot(d, uRight), dot(d, uUp)) / f - uPlace.xy) / uPlace.z, w = vP.xz + uOrigin; p.y = -p.y; if (p.y < 0.) discard;
  vec2 way = d.xz / dist, slope = vec2(0.); for (int i = 0; i < 3; i++) slope += uChop[i].xy * cos(dot(vP.xz, uChop[i].xy) + uChop[i].z) * .045; // the same small waves the water has
  // the water breaks the letters into dashes; their size doubles with the distance, so they look alike everywhere
  float oct = log2(dist / 16.), o = floor(oct), k = oct - o, s = .55 * exp2(o); vec2 t = vec2(.31, -.23) * uT;
  float n = mix(noise(w / s + t), noise(w / (s * 2.) + t), k), g = mix(noise(w / (s * 1.7) - t + 31.), noise(w / (s * 3.4) - t + 31.), k), near = smoothstep(0., .7, p.y);
  vec2 q = p + vec2((g - .5) * .30 + dot(slope, vec2(-way.y, way.x)) * .8, (n - .5) * .62 + dot(slope, way) * 3.) * mix(.12, 1., near);
  float a = ink(q, max(0., log2(fwidth(p.x) * ${EM}.)) + mix(1., 2.4, near)); a = smoothstep(.30, .62, a) * smoothstep(mix(-.1, .30, near), mix(.1, .52, near), g * .62 + n * .38 + .08);
  a *= uMirror * smoothstep(uReach, uReach * .3, p.y) * uThere; if (uGone > 0.) a *= left(p) * (1. - uGone); if (a < .004) discard; outColor = vec4(mix(uInk, uDeep, .25 * (1. - uNight)), a);
}`;

/** The name on the horizon. Add `group` to the things that stand in the world. The page is told on which side it stands (data-name on the root), so that the button can stand below it. */
export class Name implements Part {
  readonly group = new Group();
  /** Fulfilled when the letters can be drawn: at once, they need no font. */ readonly ready: Promise<void> = Promise.resolve();
  /** 0..1: how much of it is there. */ shown = 0;
  private readonly walk = new NameWalk(); private readonly ink = new Color(LOOK.ink); private readonly paper = new Color(LOOK.paper); private readonly front: Mesh; private readonly mirror: Mesh; private readonly flat = new BufferAttribute(new Float32Array(12), 3);
  private readonly u = { uLetters: { value: null as DataTexture | null }, uWords: { value: [new Vector2(), new Vector2(), new Vector2()] }, uBox: { value: new Vector4() }, uInk: { value: new Color(LOOK.ink) }, uThere: { value: 0 }, uGone: { value: 0 }, uMirror: { value: 0 }, uReach: { value: 1.25 }, uAid: { value: 0 }, uHelp: { value: new Color() }, uPale: { value: 0 }, uCalm: { value: 0 }, uRight: { value: new Vector3() }, uUp: { value: new Vector3() }, uFront: { value: new Vector3() }, uPlace: { value: new Vector3() }, uChop: { value: [new Vector3(), new Vector3(), new Vector3()] } };
  private first: SVGSVGElement | null = null; private begun = false; private pale = -1; private pitch = 0; private readonly move = new Vector3();

  constructor(shared: Shared) {
    const see = { transparent: true, depthWrite: false } as const, sheet = new BufferGeometry(), lying = new BufferGeometry(); sheet.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); sheet.setIndex([0, 1, 2, 0, 2, 3]); lying.setAttribute('position', this.flat); lying.setIndex([0, 1, 2, 0, 2, 3]);
    this.front = new Mesh(sheet, shared.material(STAND, FRONT, this.u, see)); this.mirror = new Mesh(lying, shared.material(LIE, MIRROR, this.u, { ...see, side: 2 }));
    this.front.renderOrder = -19; this.mirror.renderOrder = -20; this.front.matrixAutoUpdate = false; for (const m of [this.front, this.mirror]) { m.frustumCulled = false; this.group.add(m); } this.group.visible = false;
    const t = new DataTexture(letters(), WIDE, ROW * 3, RedFormat); t.unpackAlignment = 1; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.needsUpdate = true; this.u.uLetters.value = t;
  }
  /** Where it stands now, for whoever wants to keep clear of it. */
  get place(): NamePlace | null { return this.walk.place; }

  update(m: Moment): void {
    const title = m.flow.stage === 'title', { u } = this;
    if (!this.begun) { this.begun = true; if (title && m.t < 1) this.shown = 1; this.first = document.querySelector('#first svg'); } // the picture before the sea has it already
    this.shown = clamp(this.shown + (title ? m.dt / LOOK.come : -m.dt / LOOK.go), 0, 1); this.group.visible = this.shown > 0; if (!this.shown) { this.walk.still(); return; }
    if (title) this.compose(m); if (!this.place) { this.shown = 0; this.group.visible = false; return; }
    u.uThere.value = title ? this.shown : 1; u.uGone.value = title ? 0 : 1 - this.shown; u.uCalm.value = m.settings.now.lens === 'calm' ? 1 : 0; this.stand(m);
  }

  /** Chooses where it stands in this picture, and its colour. */
  private compose(m: Moment): void {
    const { lens: l, light } = m, { u, walk } = this, p = walk.step(m), root = document.documentElement.dataset, side = walk.side < 0 ? 'left' : 'right'; if (root.name !== side) root.name = side;
    if (this.first) this.meet(this.first, l.fov * RAD); this.pitch = l.pitch; const cp = Math.cos(l.pitch), cy = Math.cos(l.yaw), sy = Math.sin(l.yaw), sp = Math.sin(l.pitch); u.uFront.value.set(cp * cy, sp, cp * sy); u.uRight.value.set(-sy, 0, cy); u.uUp.value.set(-sp * cy, cp, -sp * sy);
    for (let i = 0; i < 3; i++) u.uWords.value[i]!.set(walk.words[i]![0], walk.words[i]![1]); u.uBox.value.set(-2.5, -0.1, p.wide + 2.5, LOOK.line + CAP + 2.5);
    const goalPale = light.stars > LOOK.stars ? 1 : 0; this.pale = this.pale < 0 ? goalPale : damp(this.pale, goalPale, 1 / LOOK.turn, m.dt); u.uInk.value.copy(this.ink).lerp(this.paper, this.pale); u.uPale.value = this.pale; u.uMirror.value = lerp(LOOK.mirror[0], LOOK.mirror[1], this.pale);
    u.uHelp.value.copy(light.c.near).lerp(light.c.zenith, this.pale); u.uAid.value = lerp(LOOK.help[0] * smooth(-0.03, 0.2, light.stars), LOOK.help[1] * smooth(0.85, 0.4, light.stars), this.pale);
  }

  /** Moves the letters of the first page to where these stand, so that one melts into the other. */
  private meet(svg: SVGSVGElement, fov: number): void {
    if (!svg.isConnected) { this.first = null; return; } const groups = svg.querySelectorAll('g'), at = onPage(this.place!, this.walk.words, fov, innerWidth, innerHeight); if (groups.length !== 3) { this.first = null; return; }
    svg.style.cssText = `width:${4.328 * at.em}px;height:${1.6 * at.em}px;left:${at.left}px;top:${at.feet - 1.56 * at.em}px`; at.words.forEach(([x, y], i) => groups[i]!.setAttribute('transform', `translate(${x} ${y})`));
  }

  /** Puts both sheets into the world: always as far from the eye, the feet always in the water. */
  private stand(m: Moment): void {
    const { u, place: p } = this, e = m.lens.eye, D = LOOK.away, r = u.uRight.value, v = u.uUp.value, f = u.uFront.value, y = ((-LOOK.sunk - e.y) / D - Math.sin(this.pitch)) / Math.cos(this.pitch), x0 = e.x - m.ox, z0 = e.z - m.oz; u.uPlace.value.set(p!.x, y, p!.em);
    const k = D * p!.em, o = this.move.set(x0, e.y, z0).addScaledVector(f, D).addScaledVector(r, D * p!.x).addScaledVector(v, D * y); this.front.matrix.set(r.x * k, v.x * k, -f.x, o.x, r.y * k, v.y * k, -f.y, o.y, r.z * k, v.z * k, -f.z, o.z, 0, 0, 0, 1); this.front.matrixWorldNeedsUpdate = true;
    // the mirror lies just over the open swell, so breaking waves, the board and she stand before it
    const h = Math.min(1.1, e.y - 0.7), a = this.flat; let i = 0; for (const [ex, ey] of [[-0.6, 0], [p!.wide + 0.6, 0], [p!.wide + 0.6, -2.2], [-0.6, -2.2]] as const) { const X = p!.x + ex * p!.em, Y = Math.min(y + ey * p!.em, 0), dx = f.x + r.x * X + v.x * Y, dy = f.y + r.y * X + v.y * Y, dz = f.z + r.z * X + v.z * Y, t = dy < 0 ? Math.min(D, (h - e.y) / dy) : D; a.setXYZ(i++, x0 + dx * t, h, z0 + dz * t); } a.needsUpdate = true; this.mirror.visible = h > 0;
    CHOP.forEach(([, kx, kz, w], j) => u.uChop.value[j]!.set(kx, kz, mod(m.ox * kx + m.oz * kz + m.sea.t * w, TAU)));
  }
  dispose(): void { for (const m of [this.front, this.mirror]) { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); } this.u.uLetters.value?.dispose(); }
}
