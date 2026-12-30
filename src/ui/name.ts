// The name of the game, standing on the water where the sky begins: "One More"
// over "Wave", the sun or the moon inside the O when the hour allows it. Drawn
// from the real letters of the font. Design: design/art/art-bible.md, section 8.

import { BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, RedFormat, Vector2, Vector3, Vector4, type ShaderMaterial } from 'three';
import lens from '../../data/lens.json' with { type: 'json' };
import { clamp, damp, lerp, mod, smooth, TAU, wrapAngle } from '../core/math.ts';
import type { Moment, Part } from '../game/moment.ts';
import type { Shared } from '../gfx/shared.ts';
import { CHOP } from '../sea/sea.ts';
import './words.css';

const RAD = Math.PI / 180;
/** Art bible 8, and what the eye asked for on top of it. Lengths in em, unless they say otherwise. */
const LOOK = {
  /** Em, as a share of the picture's height. */ size: 0.218, tracking: -0.015, line: 0.83,
  /** How far the size may give way for the light, smallest and largest. */ give: [0.76, 1.22], /** Between these heights the disc fits into the O; under the next one it fits below it, where "Wave" then makes room. */ inside: [1.1, 1.31], below: 0.6, room: 0.79, /** From here on it stands free over the O. */ over: 1.92, /** Half the disc. */ disc: 0.17,
  /** Free picture beside the name, share of the width, and the least there may be when it follows the light. */ margin: 0.045, near: 0.024, /** Upright: the longest word, share of the width. */ upright: 0.84, /** Free sky over the name, share of the height. */ sky: 0.07,
  /** Metres from the eye to the letters, and how deep their feet stand in the water at rest. */ away: 330, sunk: 0.7,
  /** Seconds. */ come: 0.8, go: 1.6, turn: 0.6, ink: '#0b2430', paper: '#fff6e6', /** More stars than this: paper. */ stars: 0.3, /** The mirror in the water, for ink and for paper: both look like a third. */ mirror: [0.56, 0.13], /** How much the sky helps at dawn and dusk, when it is neither dark nor light. */ help: [0.5, 0.4],
} as const;

/** The words as they lie in the font: how wide, where the ink begins, and the middle of the O. Measured in Young Serif 400. */
const WORDS = [{ text: 'One', wide: 1.95, from: 0.031 }, { text: 'More', wide: 2.545, from: 0.016 }, { text: 'Wave', wide: 2.757, from: 0 }] as const, SPACE = 0.235, O = { x: 0.414, y: 0.375 }, CAP = 0.766;

/** Where the name stands in the picture. Lengths are in picture units: the picture is `2 * tan(fov / 2)` high, its middle is (0, 0), y up. */
export interface NamePlace { /** Height of one em. */ em: number; /** Left end of the ink. */ x: number; /** Lowest baseline. */ y: number; /** Width of the ink, em. */ wide: number; /** Where each word begins, em from the left end and from the lowest baseline. */ words: readonly (readonly [number, number])[]; /** The light is in reach of the O. */ lit: boolean }
/** The lens, as far as the name cares. */
export interface NameLook { aspect: number; /** Vertical field of view and pitch, radians. */ fov: number; pitch: number; /** Metres from the eye down to the letters' feet. */ down: number }

/** Composes the name: `disc` is where the light stands in the picture (null: nowhere near), `side` which half is free, -1 left, 1 right; `was` says that the light was in reach of the O a moment ago. */
export function placeName(look: NameLook, disc: { x: number; y: number } | null, side = -1, was = false): NamePlace {
  const high = 2 * Math.tan(look.fov / 2), full = high * look.aspect, y = (-look.down / LOOK.away - Math.sin(look.pitch)) / Math.cos(look.pitch), tall = look.aspect < 0.9, L = LOOK.line, [one, two, three] = WORDS, more = one.wide + SPACE;
  const words: [number, number][] = tall ? [[-one.from, 2 * L], [-two.from, L], [-three.from, 0]] : [[-one.from, L], [more - one.from, L], [-three.from, 0]], wide = tall ? three.wide : more + two.wide - one.from, free = tall ? (1 - LOOK.upright) / 2 : LOOK.margin;
  let em = Math.min(LOOK.size * high, ((1 - 2 * free) * full) / wide, (high / 2 - y - LOOK.sky * high) / (words[0]![1] + CAP)); const left = (free - 0.5) * full, last = (): number => Math.max(left, (0.5 - free) * full - wide * em), place = (x: number, lit = false): NamePlace => ({ em, wide, y, words, x, lit });
  if (tall) return place((left + last()) / 2); if (!disc) return place(side < 0 ? left : last());
  const h = (disc.y - y) / em, inO = (): number => disc.x - (O.x - one.from) * em;
  if (inO() > last() + (was ? 0.4 : 0) * em) { const before = disc.x - (LOOK.disc + 0.15 + wide) * em; return place(h > 0.6 && h < 2 && before > left ? Math.min(before, last()) : last()); } // too far to the right: it closes the line like a full stop
  // the light belongs into the O; when it is too low for that it stands before "Wave", and high in the sky it is on its own
  const [lo, hi] = LOOK.give, [a, b] = LOOK.inside, wanted = h < a ? h / a : h > b ? h / b : 1;
  if (wanted > lo - 0.05 && wanted < hi + 0.04) em *= clamp(wanted, lo, hi); else if (h > -0.3 && h < a) { words[2]![0] += LOOK.room; em *= clamp(h / LOOK.below, 1, hi); } else if (h > b && h < LOOK.over) em *= Math.max(h / LOOK.over, 0.84);
  em = Math.min(em, ((1 - free - LOOK.near) * full) / wide);
  return place(clamp(inO(), (LOOK.near - 0.5) * full, last()), true);
}

/** Where the name will stand when the title begins, for the picture shown before the sea is ready: shares of the width and height from top left, em as a share of the height. */
export function nameAtStart(aspect: number, bearing = 76 * RAD, up = 8.8 * RAD): { em: number; words: { text: string; x: number; baseline: number }[] } {
  const [, , upFrom, yaw, pitch, fov] = lens.title as [number, number, number, number, number, number], look = { aspect, fov: (fov + 14 * smooth(1.05, 0.72, aspect)) * RAD, pitch: pitch * RAD, down: upFrom + LOOK.sunk }, view = seen(bearing - Math.PI / 2, up, yaw * RAD, look.pitch), p = placeName(look, view), high = 2 * Math.tan(look.fov / 2);
  return { em: p.em / high, words: WORDS.map((w, i) => ({ text: w.text, x: 0.5 + (p.x + p.words[i]![0] * p.em) / (high * aspect), baseline: 0.5 - (p.y + p.words[i]![1] * p.em) / high })) };
}

/** Where a direction (angle in the plane, height angle) falls in the picture, picture units; null behind the eye. */
function seen(at: number, up: number, yaw: number, pitch: number): { x: number; y: number } | null {
  const a = at - yaw, cu = Math.cos(up), su = Math.sin(up), cp = Math.cos(pitch), sp = Math.sin(pitch), f = cu * cp * Math.cos(a) + su * sp; return f < 0.2 ? null : { x: (cu * Math.sin(a)) / f, y: (su * cp - cu * sp * Math.cos(a)) / f };
}

const EM = 400, ROW = 448, WIDE = 1200, FOOT = 60; // pixels in the picture of the letters: one em, one row, the width, free space under the baseline
/** Draws the three words, one under the other, and keeps only how much of each pixel is covered. */
function letters(): Uint8Array {
  const c = document.createElement('canvas'); c.width = WIDE; c.height = ROW * 3; const g = c.getContext('2d', { willReadFrequently: true })!; g.font = `400 ${EM}px "Young Serif", Georgia, serif`; g.fillStyle = '#fff';
  WORDS.forEach((w, row) => { for (let i = 0; i < w.text.length; i++) g.fillText(w.text[i]!, FOOT + g.measureText(w.text.slice(0, i + 1)).width - g.measureText(w.text[i]!).width + i * LOOK.tracking * EM, (row + 1) * ROW - FOOT); }); // letter by letter: kerning from the font, tracking from us
  const p = g.getImageData(0, 0, WIDE, ROW * 3).data, out = new Uint8Array(WIDE * ROW * 3); for (let i = 0; i < out.length; i++) out[i] = p[i * 4 + 3]!; return out;
}

const LETTERS = /* glsl */ `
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
const FRONT = LETTERS + /* glsl */ `in vec2 vAt; in vec3 vP; uniform float uAid, uPale; uniform vec3 uHelp;
void main() {
  float going = uGone > 0. ? left(vAt) * uThere : uThere, a = 0.; vec2 b = uBox.zw - 2.5; if (vAt.x > -.12 && vAt.x < b.x + .12 && vAt.y < b.y + .1) a = ink(vAt, max(0., log2(fwidth(vAt.x) * ${EM}.) - .4)) * going;
  // at dawn and dusk the sky is neither dark nor light: it gives way a little behind the words, where it must
  float s = uAid * smoothstep(1., .2, length((vAt - b * vec2(.5, .3)) / (b * .5 + vec2(2.6, 1.9)))) * mix(.45 + .55 * sat(vAt.y / b.y), 1. - .55 * sat(vAt.y / b.y), uPale) * uThere * (1. - uGone), all = a + s * (1. - a); if (all < .004) discard;
  vec3 d = normalize(vP - uEye); float r = acos(clamp(dot(d, uKeyDir), -1., 1.)) / .01745329, day = 1. - uNight;
  vec3 c = uInk + uKey.rgb * uKey.a * day * (.035 * exp(-r / 6.) + .10 * exp(-r / 1.4)); // the light eats a little of the ink around it
  c = mix(c, uHaze, .10 * exp(-max(vAt.y, 0.) / .10) * day); outColor = vec4(mix(uHelp, c, a / all), all);
}`;
const LIE = /* glsl */ `out vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const MIRROR = LETTERS + /* glsl */ `in vec3 vP; uniform vec3 uRight, uUp, uFront; uniform vec3 uPlace; uniform vec3 uChop[3]; uniform float uMirror, uReach;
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

/** The name on the horizon. Add `group` to the things that stand in the world. */
export class Name implements Part {
  readonly group = new Group();
  /** Fulfilled when the letters can be drawn. */ readonly ready: Promise<void>;
  /** 0..1: how much of it is there. */ shown = 0;
  /** Where it stands now, for whoever wants to keep clear of it. */ place: NamePlace | null = null;
  private readonly ink = new Color(LOOK.ink); private readonly paper = new Color(LOOK.paper); private readonly front: Mesh; private readonly mirror: Mesh; private readonly flat = new BufferAttribute(new Float32Array(12), 3);
  private readonly u = { uLetters: { value: null as DataTexture | null }, uWords: { value: [new Vector2(), new Vector2(), new Vector2()] }, uBox: { value: new Vector4() }, uInk: { value: new Color(LOOK.ink) }, uThere: { value: 0 }, uGone: { value: 0 }, uMirror: { value: 0 }, uReach: { value: 1.25 }, uAid: { value: 0 }, uHelp: { value: new Color() }, uPale: { value: 0 }, uCalm: { value: 0 }, uRight: { value: new Vector3() }, uUp: { value: new Vector3() }, uFront: { value: new Vector3() }, uPlace: { value: new Vector3() }, uChop: { value: [new Vector3(), new Vector3(), new Vector3()] } };
  private drawn = false; private begun = false; private pale = -1; private at = NaN; private big = 0; private pitch = 0; private readonly move = new Vector3();

  constructor(shared: Shared) {
    const see = { transparent: true, depthWrite: false } as const, sheet = new BufferGeometry(), lying = new BufferGeometry(); sheet.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); sheet.setIndex([0, 1, 2, 0, 2, 3]); lying.setAttribute('position', this.flat); lying.setIndex([0, 1, 2, 0, 2, 3]);
    this.front = new Mesh(sheet, shared.material(STAND, FRONT, this.u, see)); this.mirror = new Mesh(lying, shared.material(LIE, MIRROR, this.u, { ...see, side: 2 }));
    this.front.renderOrder = -19; this.mirror.renderOrder = -20; this.front.matrixAutoUpdate = false; for (const m of [this.front, this.mirror]) { m.frustumCulled = false; this.group.add(m); } this.group.visible = false;
    this.ready = document.fonts.load(`400 ${EM}px "Young Serif"`, 'One More Wave').catch(() => []).then(() => {
      const t = new DataTexture(letters(), WIDE, ROW * 3, RedFormat); t.unpackAlignment = 1; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.needsUpdate = true; this.u.uLetters.value = t; this.drawn = true;
    });
  }

  update(m: Moment): void {
    if (!this.drawn) return; const title = m.flow.stage === 'title', { u } = this;
    if (!this.begun) { this.begun = true; if (title && m.t < 1) this.shown = 1; } // the picture before the sea has it already
    this.shown = clamp(this.shown + (title ? m.dt / LOOK.come : -m.dt / LOOK.go), 0, 1); this.group.visible = this.shown > 0; if (!this.shown) { this.at = NaN; this.place = null; return; }
    if (title) this.compose(m); if (!this.place) { this.shown = 0; this.group.visible = false; return; }
    u.uThere.value = title ? this.shown : 1; u.uGone.value = title ? 0 : 1 - this.shown; u.uCalm.value = m.settings.now.lens === 'calm' ? 1 : 0; this.stand(m);
  }

  /** Chooses where it stands in this picture. */
  private compose(m: Moment): void {
    const { lens: l, light, board: b } = m, { u } = this, look = { aspect: l.aspect, fov: l.fov * RAD, pitch: l.pitch, down: l.eye.y + LOOK.sunk }, dir = light.sunUp > light.moonUp ? light.sunDir : light.moonDir, at = Math.atan2(dir.z, dir.x), up = Math.asin(clamp(dir.y, -1, 1));
    const view = seen(at, clamp(up, 0, 14 * RAD), l.yaw, l.pitch), halfW = Math.tan(look.fov / 2) * l.aspect, disc = view && Math.abs(view.x) < halfW ? view : null, off = Math.atan2(b.p.z - l.eye.z, b.p.x - l.eye.x) - l.yaw, p = placeName(look, disc, Math.sin(off) < 0 ? 1 : -1, this.place?.lit);
    // it stands still on the horizon while the lens sways, and comes along only when it must to stay whole
    const cp = Math.cos(l.pitch), turn = (x: number): number => l.yaw + Math.atan(x / cp), fresh = Number.isNaN(this.at); this.big = fresh ? p.em / look.fov : damp(this.big, p.em / look.fov, 1.5, m.dt); p.em = this.big * look.fov;
    const low = turn(-halfW * (1 - 2 * LOOK.near)), high = Math.max(low, turn(halfW * (1 - 2 * LOOK.near) - p.wide * p.em)), was = fresh ? turn(p.x) : l.yaw + wrapAngle(this.at - l.yaw); this.at = clamp(damp(was, turn(p.x), 1.5, m.dt), low, high); p.x = Math.tan(this.at - l.yaw) * cp;
    this.place = p; this.pitch = l.pitch; const cy = Math.cos(l.yaw), sy = Math.sin(l.yaw), sp = Math.sin(l.pitch); u.uFront.value.set(cp * cy, sp, cp * sy); u.uRight.value.set(-sy, 0, cy); u.uUp.value.set(-sp * cy, cp, -sp * sy);
    p.words.forEach(([x, y], i) => { const w = u.uWords.value[i]!; if (fresh) w.set(x, y); else w.set(damp(w.x, x, 1.5, m.dt), damp(w.y, y, 1.5, m.dt)); }); u.uBox.value.set(-2.5, -0.1, p.wide + 2.5, p.words[0]![1] + CAP + 2.5);
    const goalPale = light.stars > LOOK.stars ? 1 : 0; this.pale = this.pale < 0 ? goalPale : damp(this.pale, goalPale, 1 / LOOK.turn, m.dt); u.uInk.value.copy(this.ink).lerp(this.paper, this.pale); u.uPale.value = this.pale; u.uReach.value = l.aspect < 0.9 ? 0.4 : 1.25; u.uMirror.value = lerp(LOOK.mirror[0], LOOK.mirror[1], this.pale);
    u.uHelp.value.copy(light.c.near).lerp(light.c.zenith, this.pale); u.uAid.value = lerp(LOOK.help[0] * smooth(-0.03, 0.2, light.stars), LOOK.help[1] * smooth(0.85, 0.4, light.stars), this.pale);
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
