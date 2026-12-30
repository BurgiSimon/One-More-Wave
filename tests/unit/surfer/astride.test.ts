// She sits on her board and waits: art bible, section 6, pose 13. On the way down and up nothing snaps and nothing goes through the board.
import { describe, expect, it } from 'vitest';
import data from '../../../data/surfer.json' with { type: 'json' };
import ride from '../../../data/ride.json' with { type: 'json' };
import type { Vec3 } from '../../../src/core/math.ts';
import type { Board, BoardName } from '../../../src/ride/board.ts';
import { BOARDS, deck, halfWidth } from '../../../src/surfer/boards.ts';
import { B } from '../../../src/surfer/bones.ts';
import { Rider } from '../../../src/surfer/rider.ts';
import { turnVec } from '../../../src/surfer/turn.ts';
import { trial, type Trial } from '../../helpers/ride.ts';
import { finite, limbs, now, soles, whole } from './helper.ts';

const FPS = 60, /** Metres a joint may move against the board between two pictures: 6.6 m/s, a quick hand. */ JUMP = 0.11, dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const JOINTS = [B.pelvis, B.chest, B.head, ...B.thigh, ...B.shin, ...B.foot, ...B.toes, ...B.upper, ...B.fore, ...B.hand], LIMBS = [0, 1].flatMap((s) => [[B.thigh[s]!, B.shin[s]!], [B.shin[s]!, B.foot[s]!], [B.foot[s]!, B.toes[s]!], [B.upper[s]!, B.fore[s]!], [B.fore[s]!, B.hand[s]!]] as const);
/** A joint on the board: along, over and across it. */
const on = (r: Rider, b: number): Vec3 => { const p = r.bones.p[b]!, d = { x: p.x - r.deck.x, y: p.y - r.deck.y, z: p.z - r.deck.z }; return { x: dot(d, r.nose), y: dot(d, r.up), z: dot(d, r.right) }; };
/** Height of the water at a place in the world: the sea moves its points sideways too, so the one that ends up here is searched for. */
function water(t: Trial, atX: number, atZ: number): number { const c = { x: 0, y: 0, z: 0 }; let x = atX, z = atZ; for (let i = 0; i < 16; i++) { t.sea.point(x, z, c); x += (atX - c.x) * 0.7; z += (atZ - c.z) * 0.7; } return c.y; }
/** How deep the middle of a limb is in the board, metres; below nought it is outside. */
function inside(r: Rider, kind: BoardName): number {
  const s = BOARDS[kind]; let most = -9; for (const [a, b] of LIMBS) { const p = on(r, a), q = on(r, b); for (let i = 0; i <= 12; i++) { const k = i / 12, x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k, z = p.z + (q.z - p.z) * k; if (Math.abs(x) < s.long / 2) most = Math.max(most, Math.min(halfWidth(s, x) - Math.abs(z), deck(s, x, z) - y, y - deck(s, x, z) + s.thick)); } } return most;
}
interface Film { t: Trial; r: Rider; /** One picture; `see` gets it. */ step(asks?: boolean): void }
/** A board on open water, pointing along `yaw`, whose surfer wants to rest. */
function afloat(kind: BoardName = 'egg', yaw = 0, waves = false): Film {
  const t = waves ? trial() : trial([]), r = new Rider(), b = t.board; b.kind = kind; b.place(waves ? 30 : 0, waves ? 0 : 40, -40, 3); b.nose.x = Math.cos(yaw); b.nose.y = 0; b.nose.z = Math.sin(yaw); b.u = { x: Math.cos(yaw) * 3, y: 0, z: Math.sin(yaw) * 3 }; b.rests = true; b.quiet = ride.sit.after; (b as unknown as { since: number }).since = 99;
  return { t, r, step(asks = false) { t.run(1 / FPS, (_b, h) => { h.lean = 0; h.press = asks; }, FPS); r.update(now(b, t.sea, { t: t.t })); } };
}
const until = (f: Film, done: (b: Board) => boolean, asks = false, see: () => void = () => {}): void => { for (let i = 0; i < 60 * 20 && !done(f.t.board); i++) { f.step(asks); see(); } expect(done(f.t.board)).toBe(true); };
/** Degrees between her trunk and the thigh that is nearer to it: a deep squat has about 45, below 38 the thigh is in her belly. */
const fold = (r: Rider): number => { const p = on(r, B.pelvis), c = on(r, B.chest), t = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z }; return Math.min(...[0, 1].map((i) => { const h = on(r, B.thigh[i]!), k = on(r, B.shin[i]!), l = { x: k.x - h.x, y: k.y - h.y, z: k.z - h.z }; return (Math.acos(dot(l, t) / Math.sqrt(dot(l, l) * dot(t, t))) * 180) / Math.PI; })); };
/** Watches how far joints move between pictures, whether anything is in the board and how far she folds up. */
function watch(f: Film, kind: BoardName = 'egg'): { see: () => void; far: number; deep: number; fold: number; fine: boolean; stretch: number } {
  let was: Vec3[] | null = null; const w = { far: 0, deep: -9, fold: 180, fine: true, stretch: 0, see: (): void => { w.fold = Math.min(w.fold, fold(f.r)); const at = JOINTS.map((j) => on(f.r, j)); if (was) at.forEach((p, i) => { w.far = Math.max(w.far, Math.hypot(p.x - was![i]!.x, p.y - was![i]!.y, p.z - was![i]!.z)); }); was = at; w.deep = Math.max(w.deep, inside(f.r, kind)); w.fine &&= finite(f.r) && whole(f.r); w.stretch = Math.max(w.stretch, limbs(f.r).stretch); } }; return w;
}
/** Hips on the deck of the back half, legs left and right in the water, knees out of it. */
function seated(f: Film, kind: BoardName): void {
  const { r, t } = f, s = BOARDS[kind], hips = on(r, B.pelvis), P = r.place, over = (b: number): number => { const p = r.bones.p[b]!; return p.y + P.y - water(t, p.x + P.x, p.z + P.z); };
  expect(hips.x).toBeLessThan(-0.1 * s.long); expect(hips.x).toBeGreaterThan(-0.3 * s.long); expect(Math.abs(hips.z)).toBeLessThan(0.03); expect(hips.y - deck(s, hips.x, hips.z)).toBeGreaterThan(0.09); expect(hips.y - deck(s, hips.x, hips.z)).toBeLessThan(0.17);
  for (const i of [0, 1] as const) { const side = i ? 1 : -1, foot = on(r, B.foot[i]), knee = on(r, B.shin[i]); expect(side * foot.z).toBeGreaterThan(halfWidth(s, foot.x) + 0.04); expect(foot.y).toBeLessThan(-0.25); expect(side * knee.z).toBeGreaterThan(halfWidth(s, knee.x)); expect(over(B.foot[i])).toBeLessThan(-0.15); expect(over(B.toes[i])).toBeLessThan(over(B.foot[i])); }
}

describe('sitting astride', () => {
  it.each(Object.keys(BOARDS) as BoardName[])('%s: hips on the deck, legs in the water, tail sunk and nose out of it', (kind) => {
    const f = afloat(kind), { r, t } = f; until(f, (b) => b.sitting === 1); for (let i = 0; i < 60 * 3; i++) f.step(); const over: [number[], number[]] = [[], []];
    for (let i = 0; i < 60 * 8; i++) { f.step(); if (i % 10) continue; seated(f, kind); expect(inside(r, kind)).toBeLessThan(0); expect(finite(r) && whole(r)).toBe(true); [-0.44, 0.44].forEach((k, j) => { const x = BOARDS[kind].long * k, y = deck(BOARDS[kind], x, 0), at = (q: 'x' | 'y' | 'z'): number => r.place[q] + r.deck[q] + r.nose[q] * x + r.up[q] * y; over[j]!.push(at('y') - water(t, at('x'), at('z'))); }); const l = limbs(r); expect(l.stretch).toBeLessThan(0.002); expect(Math.min(...l.elbows)).toBeGreaterThan(-0.01); expect(Math.min(...l.elbowBend)).toBeGreaterThan(20); }
    expect(Math.max(...over[0])).toBeLessThan(0.03); expect(over[0].reduce((a, b) => a + b) / over[0].length).toBeLessThan(-0.02); expect(Math.min(...over[1])).toBeGreaterThan(0.12);
  });
  it('rests her hands on her thighs, and her head over her hips', () => {
    const f = afloat(), { r } = f; until(f, (b) => b.sitting === 1); for (let i = 0; i < 60 * 5; i++) f.step(); const p = r.bones.p;
    for (const i of [0, 1] as const) { const a = p[B.thigh[i]]!, l = { x: p[B.shin[i]]!.x - a.x, y: p[B.shin[i]]!.y - a.y, z: p[B.shin[i]]!.z - a.z }, w = p[B.hand[i]]!, palm = turnVec({ x: 0, y: 0, z: 0 }, r.bones.q[B.hand[i]]!, { x: i ? -0.07 : 0.07, y: -0.04, z: 0 }), h = { x: w.x + palm.x - a.x, y: w.y + palm.y - a.y, z: w.z + palm.z - a.z }, k = dot(h, l) / dot(l, l); expect(k).toBeGreaterThan(0.3); expect(k).toBeLessThan(1); const off = Math.hypot(h.x - l.x * k, h.y - l.y * k, h.z - l.z * k); expect(off).toBeGreaterThan(0.04); expect(off).toBeLessThan(0.13); }
    const lean = Math.hypot(p[B.head]!.x - p[B.pelvis]!.x, p[B.head]!.z - p[B.pelvis]!.z); expect(lean).toBeLessThan(0.3); expect(p[B.head]!.y - p[B.pelvis]!.y).toBeGreaterThan(0.45); for (let i = 0; i < 4; i++) expect(p[B.braid + i]!.y).toBeLessThan(p[B.head]!.y + 0.02); expect(p[B.braid]!.y - p[B.braid + 3]!.y).toBeGreaterThan(0.25);
  });
  it.each([0, 60, 120, 180, -120, -60])('looks out to sea and now and then along the horizon, with the nose at %i degrees', (deg) => {
    const f = afloat('egg', (deg * Math.PI) / 180), { r } = f; until(f, (b) => b.sitting === 1); for (let i = 0; i < 60 * 3; i++) f.step(); const sees: number[] = []; let turn = 0, was = NaN;
    for (let i = 0; i < 60 * 40; i++) { f.step(); const e = turnVec({ x: 0, y: 0, z: 0 }, r.bones.q[B.head]!, { x: 0, y: 0, z: 1 }), a = (Math.atan2(e.x, e.z) * 180) / Math.PI; if (i) turn = Math.max(turn, Math.abs(((a - was + 540) % 360) - 180)); was = a; sees.push(a); }
    const away = Math.abs((((deg - 90) % 360) + 540) % 360 - 180), mid = sees.slice().sort((a, b) => Math.abs(a) - Math.abs(b))[sees.length >> 1]!; if (away <= 90) expect(Math.abs(mid)).toBeLessThan(35); else expect(Math.abs(mid)).toBeLessThan(away - 25); expect(Math.max(...sees) - Math.min(...sees)).toBeGreaterThan(30); expect(turn).toBeLessThan(2.5);
  });
});

describe('down and up', () => {
  it.each(Object.keys(BOARDS) as BoardName[])('%s: no limb snaps or goes through the board or her belly, and she ends on her feet', (kind) => {
    const f = afloat(kind); until(f, (b) => b.speed < ride.sit.below + 0.1); const w = watch(f, kind); until(f, (b) => b.sitting === 1, false, w.see); for (let i = 0; i < 60 * 3; i++) { f.step(); w.see(); } expect(w.far).toBeLessThan(JUMP); until(f, (b) => b.sitting === 0, true, w.see); for (let i = 0; i < 20; i++) { f.step(true); w.see(); }
    expect(w.fine).toBe(true); expect(w.far).toBeLessThan(JUMP); expect(w.deep).toBeLessThan(0); expect(w.fold).toBeGreaterThan(38); expect(w.stretch).toBeLessThan(0.002); for (const s of soles(f.r, kind)) expect(Math.abs(s)).toBeLessThan(0.02);
  });
  it('goes through a crouch: hands on the deck before the legs leave it, hips never higher than standing', () => {
    const f = afloat(); until(f, (b) => b.sitting === 1); for (let i = 0; i < 60 * 3; i++) f.step(); let low = 0, touch = 9; until(f, (b) => b.sitting === 0, true, () => { const a = f.t.board.sitting; if (a < 0.6 && a > 0.4) low = Math.max(low, on(f.r, B.pelvis).y); if (a < 0.9 && a > 0.6) touch = Math.min(touch, on(f.r, B.hand[0]).y, on(f.r, B.hand[1]).y); }); expect(low).toBeLessThan(0.6); expect(touch).toBeLessThan(0.16);
  });
  it('can change her mind half way, again and again', () => {
    const f = afloat(), b = f.t.board, w = watch(f); until(f, (q) => q.sitting === 1); for (let i = 0; i < 60; i++) f.step(); w.see(); for (let n = 0; n < 6; n++) { for (let i = 0; i < 9 + n * 4; i++) { f.step(true); w.see(); } b.quiet = ride.sit.after; (b as unknown as { since: number }).since = 99; b.speed = Math.min(b.speed, ride.sit.below); for (let i = 0; i < 11 + n * 3; i++) { f.step(); w.see(); } } expect(w.fine).toBe(true); expect(w.far).toBeLessThan(JUMP); expect(w.deep).toBeLessThan(0); expect(w.fold).toBeGreaterThan(38);
  });
  it('falls from half way without breaking', () => { const f = afloat(), b = f.t.board; until(f, (q) => q.sitting === 1); until(f, (q) => q.sitting < 0.6, true); (b as unknown as { fall(): void }).fall(); for (let i = 0; i < 60 * 4; i++) { f.step(true); expect(finite(f.r) && whole(f.r)).toBe(true); } expect(b.mode).toBe('ride'); });
});

describe('a wave goes by under her', () => {
  it('keeps her on the board; she bends down to it a little and sits up again', () => {
    const f = afloat('egg', -0.6, true), { r, t } = f, w = watch(f); until(f, (b) => b.sitting === 1); for (let i = 0; i < 60 * 2; i++) f.step(); let duck = 0, high = 0, low = 9; const bent: number[] = [];
    for (let i = 0; i < 60 * 45; i++) { f.step(); w.see(); duck = Math.max(duck, r.astride.duck); high = Math.max(high, t.board.p.y); low = Math.min(low, t.board.p.y); const h = on(r, B.pelvis), top = r.bones.p[B.head]!, p = r.bones.p[B.pelvis]!; expect(Math.hypot(h.x - data.astride.hips[0]! * BOARDS.egg.long, h.z)).toBeLessThan(0.05); bent.push((Math.acos((top.y - p.y) / Math.hypot(top.x - p.x, top.y - p.y, top.z - p.z)) * 180) / Math.PI); }
    expect(high - low).toBeGreaterThan(1); expect(duck).toBeGreaterThan(0.2); expect(Math.max(...bent)).toBeLessThan(65); expect(w.fine).toBe(true); expect(w.far).toBeLessThan(0.05); expect(w.deep).toBeLessThan(0); expect(r.astride.duck).toBeLessThan(0.6);
  });
});
