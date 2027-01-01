// The surfer: she, her board, and their shadow on the water. Three meshes, moved
// by numbers alone. How she moves: rider.ts; her shape: body.ts; paint: look.ts.

import { BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Group, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, type PerspectiveCamera, Vector2, Vector3, Vector4, type ShaderMaterial } from 'three';
import { smooth } from '../core/math.ts';
import { hash2 } from '../core/rng.ts';
import { load, save } from '../core/store.ts';
import type { Moment, Part } from '../game/moment.ts';
import type { Shared } from '../gfx/shared.ts';
import type { BoardName } from '../ride/board.ts';
import { BOARDS, makeBoard } from './boards.ts';
import { makeBody } from './body.ts';
import { B, BONES, REST } from './bones.ts';
import { BOARD_FRAGMENT, BOARD_VERTEX, HER_FRAGMENT, HER_VERTEX, LUMPS, SHADE_FRAGMENT, SHADE_VERTEX } from './look.ts';
import { GRID, Rider, type Now } from './rider.ts';
import { turnVec } from './turn.ts';

/** Skin and hair: one pair is drawn for good on the first visit. Art bible, section 6. */
const HER: readonly (readonly [string, string])[] = [['#f0c09a', '#b5793c'], ['#d99a6c', '#5a3420'], ['#b0724a', '#2a1b18'], ['#7f4b30', '#1b1413'], ['#54301f', '#15100f']];
/** Deck, rail, underside, what is drawn on it. */
const PAINT: Record<BoardName, readonly [string, string, string, string]> = { egg: ['#f2b233', '#f2b233', '#f7f0e2', '#0b2430'], fish: ['#f4d58a', '#0f5c66', '#f2b233', '#0f5c66'], log: ['#f7ead0', '#f7ead0', '#f7ead0', '#8a5a34'] };
/** Rods between joints that stand for her in the shadow: joint, joint, metres thick. look.ts counts on this order: legs first, then the trunk. */
const SHADOWS: readonly (readonly [number, number, number])[] = [[B.thigh[0], B.shin[0], 0.075], [B.shin[0], B.foot[0], 0.045], [B.thigh[1], B.shin[1], 0.075], [B.shin[1], B.foot[1], 0.045], [B.pelvis, B.neck, 0.15], [B.neck, B.head, 0.09], [B.upper[0], B.fore[0], 0.055], [B.fore[0], B.hand[0], 0.035], [B.upper[1], B.fore[1], 0.055], [B.fore[1], B.hand[1], 0.035]];
/** Up through the crown of the hat, at rest. */
const CROWN = { x: 0, y: 0.98877, z: 0.14944 };
const KIND: Record<BoardName, number> = { egg: 0, fish: 1, log: 2 };

export class Surfer implements Part {
  /** Add this to the picture's world. */ readonly group = new Group();
  /** Her movements, for looking at one pose. */ readonly rider = new Rider();
  /** Which of the five she is, 0..4. */ readonly who: number;
  private readonly body: ShaderMaterial; private readonly paint: ShaderMaterial; private readonly shade: ShaderMaterial; private readonly board: Mesh; private readonly shapes = new Map<BoardName, BufferGeometry>(); private kind: BoardName | null = null; private readonly fine: number;
  private readonly dq = Array.from({ length: BONES * 2 }, () => new Vector4()); private readonly lumpA = Array.from({ length: LUMPS }, () => new Vector4()); private readonly lumpB = Array.from({ length: LUMPS }, () => new Vector4()); private readonly net = Array.from({ length: GRID * GRID }, () => new Vector3());
  private readonly at = { value: new Vector3() }; private readonly sunk = { value: 0 }; private readonly pixel = { value: 0.001 }; private readonly half = { value: new Vector2(1, 0.27) }; private readonly hatAt = { value: new Vector3() }; private readonly hatUp = { value: new Vector3(0, 1, 0) }; private readonly m = new Matrix4(); private readonly t = { x: 0, y: 0, z: 0 }; private world: Moment['world'] | null = null; private readonly now = { calm: false, land: (x: number, z: number): number => this.world!.land(x, z) } as { -readonly [K in keyof Now]: Now[K] };

  constructor(shared: Shared, seed = Math.floor(performance.timeOrigin), fine = 1) {
    this.fine = fine; let who = load('omw.her', 1, (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < HER.length ? v : null)); if (who === null) { who = Math.floor(hash2(seed, 5) * HER.length); save('omw.her', 1, who); } this.who = who;
    const c = (s: string): { value: Color } => ({ value: new Color(s) }), shirt = c('#f7f0e2'), shorts = c('#f2432a'), skin = c(HER[who]![0]), lumps = { uLumpA: { value: this.lumpA }, uLumpB: { value: this.lumpB }, uHatAt: this.hatAt, uHatUp: this.hatUp }, deckColour = c('#f2b233');
    const s = makeBody(fine), g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(s.position, 3)); g.setAttribute('normal', new BufferAttribute(s.normal, 3)); g.setAttribute('aBone', new BufferAttribute(s.bone, 4)); g.setAttribute('aShare', new BufferAttribute(s.share, 4, true)); g.setAttribute('aLook', new BufferAttribute(s.look, 4)); g.setIndex(new BufferAttribute(s.index, 1));
    this.body = shared.material(HER_VERTEX, HER_FRAGMENT, { ...lumps, uBone: { value: this.dq }, uWind: { value: new Vector3() }, uHem: { value: new Vector3() }, uFlap: { value: 1 }, uSkin: skin, uHair: c(HER[who]![1]), uShirt: shirt, uShorts: shorts, uStraw: c('#e8bc62'), uInk: c('#0b2430'), uAt: this.at, uSunk: this.sunk, uPixel: this.pixel }, { side: DoubleSide });
    this.paint = shared.material(BOARD_VERTEX, BOARD_FRAGMENT, { ...lumps, uAt: this.at, uSunk: this.sunk, uPixel: this.pixel, uDeck: deckColour, uRail: c('#f2b233'), uUnderside: c('#f7f0e2'), uMark: c('#0b2430'), uHalf: this.half, uKind: { value: 0 }, uBody: { value: 1 }, uWash: { value: 0 } }, { side: DoubleSide });
    this.shade = shared.material(SHADE_VERTEX, SHADE_FRAGMENT, { ...lumps, uNet: { value: this.net }, uAt: this.at, uDeckAt: { value: new Vector3() }, uNose: { value: new Vector3() }, uUp: { value: new Vector3() }, uRight: { value: new Vector3() }, uHalf: this.half, uTouch: { value: 1 }, uSand: { value: 0 }, uRun: { value: 0 }, uFast: { value: 0 }, uShirt: shirt, uShorts: shorts, uSkin: skin, uDeck: deckColour }, { side: DoubleSide, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    const her = new Mesh(g, this.body), shade = new Mesh(new PlaneGeometry(1, 1, 14, 14), this.shade); this.board = new Mesh(new BufferGeometry(), this.paint); this.board.matrixAutoUpdate = false;
    her.onBeforeRender = this.board.onBeforeRender = (r, _s, eye) => { this.pixel.value = 2 / ((eye as PerspectiveCamera).projectionMatrix.elements[5]! * (r.getRenderTarget()?.height ?? 720)); };
    // after the water (which writes depth) and before the see-through things
    shade.renderOrder = 6; this.board.renderOrder = her.renderOrder = 7; for (const x of [her, shade, this.board]) { x.frustumCulled = false; this.group.add(x); }
  }
  /** Chooses the board she rides. */
  private take(kind: BoardName): void {
    this.kind = kind; let g = this.shapes.get(kind); if (!g) { const s = makeBoard(kind, this.fine); g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(s.position, 3)); g.setAttribute('normal', new BufferAttribute(s.normal, 3)); g.setAttribute('aLook', new BufferAttribute(s.look, 2)); g.setIndex(new BufferAttribute(s.index, 1)); this.shapes.set(kind, g); }
    this.board.geometry = g; const u = this.paint.uniforms, p = PAINT[kind]; (u.uDeck!.value as Color).set(p[0]); (u.uRail!.value as Color).set(p[1]); (u.uUnderside!.value as Color).set(p[2]); (u.uMark!.value as Color).set(p[3]); u.uKind!.value = KIND[kind]; this.half.value.set(BOARDS[kind].long / 2, BOARDS[kind].wide / 2);
  }
  update(m: Moment): void {
    const { rider: r } = this, calm = m.settings.now.lens === 'calm'; if (this.kind !== m.board.kind) this.take(m.board.kind);
    const n = this.now; n.dt = m.dt; n.t = m.t; n.board = m.board; n.sea = m.sea; n.events = m.events; n.seat = m.seat; n.calm = calm; this.world = m.world; r.update(n);
    const at = this.at.value.set(r.place.x - m.ox, r.place.y, r.place.z - m.oz); this.group.position.copy(at); this.sunk.value = m.board.mode === 'under' ? m.lens.under * smooth(0.15, 0.5, m.board.under) : 0;
    // bones as pairs of four: the turn, and half the way times the turn
    const { q, p } = r.bones, t = this.t; for (let i = 0; i < BONES; i++) { const a = q[i]!, o = p[i]!; turnVec(t, a, REST[i]!); const x = o.x - t.x, y = o.y - t.y, z = o.z - t.z; this.dq[i * 2]!.set(a.x, a.y, a.z, a.w); this.dq[i * 2 + 1]!.set(0.5 * (x * a.w + y * a.z - z * a.y), 0.5 * (y * a.w + z * a.x - x * a.z), 0.5 * (z * a.w + x * a.y - y * a.x), -0.5 * (x * a.x + y * a.y + z * a.z)); }
    const u = this.body.uniforms; (u.uWind!.value as Vector3).copy(r.wind); (u.uHem!.value as Vector3).copy(r.hem); u.uFlap!.value = calm ? 0.5 : 1;
    for (let i = 0; i < LUMPS; i++) { const [a, b, thick] = SHADOWS[i]!, s = p[a]!, e = p[b]!; this.lumpA[i]!.set(s.x, s.y, s.z, thick); this.lumpB[i]!.set(e.x, e.y, e.z, thick); }
    turnVec(t, q[B.hat]!, CROWN); this.hatUp.value.set(t.x, t.y, t.z); const h = p[B.hat]!; this.hatAt.value.set(h.x, h.y, h.z);
    const { deck: d, nose: X, up: Y, right: Z } = r; this.m.set(X.x, Y.x, Z.x, d.x, X.y, Y.y, Z.y, d.y, X.z, Y.z, Z.z, d.z, 0, 0, 0, 1); this.board.matrix.copy(this.m); this.board.matrixWorldNeedsUpdate = true; this.board.visible = !m.seat || !!m.seat.board; this.paint.uniforms.uBody!.value = m.seat ? 0 : 1; this.paint.uniforms.uWash!.value = m.seat || m.board.mode !== 'ride' ? 0 : m.board.foam;
    const w = this.shade.uniforms; for (let i = 0; i < this.net.length; i++) this.net[i]!.fromArray(r.water, i * 3); (w.uDeckAt!.value as Vector3).set(d.x, d.y, d.z); (w.uNose!.value as Vector3).set(X.x, X.y, X.z); (w.uUp!.value as Vector3).set(Y.x, Y.y, Y.z); (w.uRight!.value as Vector3).set(Z.x, Z.y, Z.z); w.uTouch!.value = r.touch; w.uSand!.value = m.seat ? 1 : 0; w.uFast!.value = m.board.mode === 'ride' ? smooth(4, 9, m.board.speed) : 0; w.uRun!.value = (w.uRun!.value + m.board.speed * m.dt * 1.6) % 4096;
  }
}
