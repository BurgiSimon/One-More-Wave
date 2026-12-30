// Each pose by itself, the fall, the sand, the shapes and what is kept.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ShaderMaterial } from 'three';
import data from '../../../data/surfer.json' with { type: 'json' };
import { keepIn } from '../../../src/core/store.ts';
import { BOARDS, deckAt, halfWidth, makeBoard } from '../../../src/surfer/boards.ts';
import { boil } from '../../../src/sea/boil.ts';
import { B, TALL } from '../../../src/surfer/bones.ts';
import { POSES, type PoseName } from '../../../src/surfer/mind.ts';
import { Rider } from '../../../src/surfer/rider.ts';
import { Surfer } from '../../../src/surfer/surfer.ts';
import { turnVec } from '../../../src/surfer/turn.ts';
import type { BoardName } from '../../../src/ride/board.ts';
import { BODY, finite, limbs, now, open, soles, whole } from './helper.ts';

const names = (Object.keys(POSES) as PoseName[]).filter((n) => n !== 'seat' && n !== 'astride'), boards = Object.keys(BOARDS) as BoardName[];
/** Holds a pose on still water. */
const held = (name: PoseName, kind: BoardName = 'egg'): Rider => { const t = open(), r = new Rider(); t.board.kind = kind; r.hold = name; for (let i = 0; i < 40; i++) r.update(now(t.board, t.sea, { t: i / 60 })); return r; };
/** The top of her head over the deck, as a share of her height. */
const high = (r: Rider): number => { const h = r.bones.p[B.head]!, up = turnVec({ x: 0, y: 0, z: 0 }, r.bones.q[B.head]!, { x: 0, y: 0.2, z: 0 }), d = r.deck, u = r.stand.tall; return ((h.x + up.x - d.x) * u.x + (h.y + up.y - d.y) * u.y + (h.z + up.z - d.z) * u.z) / TALL; };

describe('poses', () => {
  it('has the twelve of the art bible and more', () => { expect(names.length).toBeGreaterThanOrEqual(12); });
  it.each(names)('%s: soles on every board, knees and elbows the right way, as high as written', (name) => {
    for (const kind of boards) { const r = held(name, kind), l = limbs(r); expect(finite(r) && whole(r)).toBe(true); for (const s of soles(r, kind)) expect(Math.abs(s)).toBeLessThan(0.02); expect(Math.min(...l.knees)).toBeGreaterThan(0); expect(Math.min(...l.kneeBend)).toBeGreaterThan(5); expect(Math.max(...l.kneeBend)).toBeLessThan(155); expect(Math.min(...l.elbows)).toBeGreaterThan(-0.01); expect(l.stretch).toBeLessThan(0.002); }
    expect(Math.abs(high(held(name)) - data.poses[name].tall)).toBeLessThan(0.1);
  });
  it('turns the shoulders against the hips in the turns', () => {
    const across = (r: Rider, a: number, b: number): number => { const p = r.bones.p[a]!, q = r.bones.p[b]!; return (Math.atan2(p.z - q.z, p.x - q.x) * 180) / Math.PI; }; for (const n of ['cutToe', 'cutHeel', 'lipToe', 'lipHeel', 'bottomHeel'] as const) { const r = held(n); expect(Math.abs(across(r, B.upper[0], B.upper[1]) - across(r, B.thigh[0], B.thigh[1]))).toBeGreaterThan(9); }
  });
});

describe('a fall', () => {
  it('takes her under, sends the hat up at 1.6 s and her under it at 2.2 s', () => {
    const t = open(), r = new Rider(), b = t.board, fps = 60; for (let i = 0; i < 30; i++) { t.run(1 / fps); r.update(now(b, t.sea, { t: t.t })); } (b as unknown as { fall(): void }).fall(); let hatUp = -1, headUp = -1, gone = -1, deepest = 0, apart = 9, stood = -1;
    for (let i = 0; i < 3.4 * fps; i++) {
      t.run(1 / fps); r.update(now(b, t.sea, { t: t.t })); expect(finite(r)).toBe(true); const u = (i + 1) / fps, water = r.water[(5 * 5 - 1) / 2 * 3 + 1]!, head = r.bones.p[B.head]!, hat = r.bones.p[B.hat]!, top = head.y + 0.2 - water; if (u < 1.5) deepest = Math.min(deepest, top); if (gone < 0 && top < 0) gone = u; if (hatUp < 0 && u > 1 && hat.y > water - 0.02) hatUp = u; if (u < 1.55 && u > 0.7) expect(hat.y).toBeLessThan(water); if (headUp < 0 && u > 1.2 && top > 0.02) { headUp = u; apart = Math.hypot(head.x - hat.x, head.z - hat.z); } if (stood < 0 && u > 2 && high(r) > 0.5 && r.deck.y > water - 0.05) stood = u;
    }
    expect(gone).toBeLessThan(0.7); expect(deepest).toBeLessThan(-0.2); expect(Math.abs(hatUp - 1.6)).toBeLessThan(0.1); expect(headUp).toBeGreaterThan(hatUp); expect(Math.abs(headUp - 2.2)).toBeLessThan(0.25); expect(apart).toBeLessThan(0.2); expect(stood).toBeLessThan(3.1); expect(b.mode).toBe('ride');
  });
});

describe('on the sand', () => {
  it('sits with her knees up, turns her head now and then, and the board stands beside her', () => {
    const t = open(), r = new Rider(), seat = { x: 100, y: 3, z: 50, yaw: Math.PI / 2, board: { x: 97.8, y: 3, z: 50.3, yaw: Math.PI / 2, lean: 0.14 } }; let left = 0, right = 0;
    for (let i = 0; i < 60 * 60; i++) {
      r.update(now(t.board, t.sea, { t: i / 60, seat, land: () => 3 })); const e = turnVec({ x: 0, y: 0, z: 0 }, r.bones.q[B.head]!, { x: 0, y: 0, z: 1 }), a = Math.atan2(e.x, e.z); left = Math.max(left, a); right = Math.min(right, a); if (i % 30) continue;
      const p = r.bones.p, l = limbs(r); expect(finite(r) && whole(r)).toBe(true); for (const s of [0, 1] as const) { expect(p[B.shin[s]]!.y).toBeGreaterThan(p[B.pelvis]!.y + 0.2); expect(Math.abs(p[B.foot[s]]!.y - 0.082)).toBeLessThan(0.03); } expect(p[B.pelvis]!.y).toBeLessThan(0.2); expect(p[B.pelvis]!.y).toBeGreaterThan(0.07); expect(Math.min(...l.knees)).toBeGreaterThan(-0.005); expect(Math.min(...l.elbows)).toBeGreaterThan(-0.01);
    }
    expect(r.place).toEqual({ x: 100, y: 3, z: 50 }); expect(Math.max(left, -right)).toBeGreaterThan(0.35); expect(Math.min(left, -right)).toBeLessThan(1.4); expect(r.nose.y).toBeGreaterThan(0.95); expect(r.deck.y).toBeGreaterThan(0.6); expect(Math.hypot(r.deck.x + 2.2, r.deck.z - 0.3)).toBeLessThan(0.4);
  });
});

describe('shapes', () => {
  it('keeps to 12,000 triangles with every board', () => { for (const k of boards) expect((BODY.index.length + makeBoard(k).index.length) / 3 + 14 * 14 * 2).toBeLessThanOrEqual(12000); });
  it('has no broken numbers, and weights that add up', () => {
    for (const list of [BODY.position, BODY.normal, ...boards.flatMap((k) => { const m = makeBoard(k); return [m.position, m.normal]; })]) expect(list.every(Number.isFinite)).toBe(true); for (let i = 0; i < BODY.share.length; i += 4) expect(Math.abs(BODY.share[i]! + BODY.share[i + 1]! + BODY.share[i + 2]! + BODY.share[i + 3]! - 255)).toBeLessThanOrEqual(2);
  });
  it('gives the boards the sizes of the art bible', () => {
    const sizes: Record<BoardName, [number, number]> = { egg: [2.2, 0.55], fish: [1.72, 0.54], log: [2.85, 0.58] }; for (const k of boards) { const b = BOARDS[k]; expect([b.long, b.wide]).toEqual(sizes[k]); expect(2 * halfWidth(b, (b.belly * b.long) / 2)).toBeCloseTo(b.wide, 2); expect(deckAt(b, b.long / 2)).toBeGreaterThan(0.05); }
  });
});

describe('broken water', () => {
  it('has lumps of half a metre at most down and three quarters up, that move smoothly', () => { let low = 9, top = -9, step = 0; for (let i = 0; i < 4000; i++) { const x = i * 1.37 - 900, z = i * 0.73 + 40, a = boil(x, z, i / 60); low = Math.min(low, a); top = Math.max(top, a); step = Math.max(step, Math.abs(boil(x, z, i / 60 + 1 / 60) - a)); } expect(low).toBeGreaterThan(-0.5); expect(top).toBeLessThan(0.77); expect(top - low).toBeGreaterThan(0.6); expect(step).toBeLessThan(0.06); });
});

describe('where she is', () => {
  it('does not depend on how far out at sea', () => { const near = held('trim'), t = open(), r = new Rider(); r.hold = 'trim'; t.board.place(0, 40, -30, 8); for (let i = 0; i < 40; i++) r.update(now(t.board, t.sea, { t: i / 60 })); for (let i = 0; i < near.bones.p.length; i++) expect(Math.hypot(near.bones.p[i]!.x - r.bones.p[i]!.x, near.bones.p[i]!.y - r.bones.p[i]!.y, near.bones.p[i]!.z - r.bones.p[i]!.z)).toBeLessThan(1e-6); });
  it('survives a jump to another place without flying hair', () => { const t = open(), r = new Rider(); for (let i = 0; i < 30; i++) { t.run(1 / 60); r.update(now(t.board, t.sea, { t: t.t })); } t.board.place(900, 40, -30, 8); r.update(now(t.board, t.sea, { t: t.t })); for (let i = 0; i < 4; i++) expect(Math.hypot(r.bones.p[B.braid + i]!.x, r.bones.p[B.braid + i]!.y, r.bones.p[B.braid + i]!.z)).toBeLessThan(2.5); expect(Math.hypot(r.hem.x, r.hem.y, r.hem.z)).toBeLessThan(0.1); });
});

describe('who she is', () => {
  const kept = new Map<string, string>(); beforeEach(() => { kept.clear(); keepIn({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } }); }); afterEach(() => keepIn(null));
  it('is drawn once and stays the same', () => {
    const shared = { material: () => new ShaderMaterial({ uniforms: { uDeck: { value: null } } }) } as unknown as ConstructorParameters<typeof Surfer>[0]; const first = new Surfer(shared, 11).who, seen = new Set<number>(); expect(kept.has('omw.her')).toBe(true); for (let i = 0; i < 8; i++) expect(new Surfer(shared, i * 977).who).toBe(first); for (let i = 0; i < 24; i++) { kept.clear(); seen.add(new Surfer(shared, i * 977 + 3).who); } expect(seen.size).toBeGreaterThanOrEqual(4); kept.set('omw.her', '{"broken'); expect(new Surfer(shared, 5).who).toBeGreaterThanOrEqual(0);
  });
});
