// Water in the air: the veil the wind takes off every crest, the curtain where the
// lip lands, the crowns of the white water, the fan off her rail, and what everybody
// else throws up. Look: design/art/art-bible.md, section 5. Numbers: data/spray.json.

import { Group, Mesh, Vector2, Vector3, Vector4, type Camera, type ShaderMaterial, type WebGLRenderer } from 'three';
import type { Moment, Part } from '../game/moment.ts';
import { damp, mod } from '../core/math.ts';
import type { Shared, Uniforms } from './shared.ts';
import { atEdge, metresOf } from './mouth.ts';
import { FAN_FRAGMENT, FAN_VERTEX } from './spray/fan.ts';
import { DROP_FRAGMENT, DROP_VERTEX, MIST_FRAGMENT, MIST_VERTEX } from './spray/look.ts';
import { RiderSpray } from './spray/rider.ts';
import { shapePicture, weavePicture } from './spray/shapes.ts';
import { SPRAY, Thrower } from './spray/thrower.ts';
import { LAP, Veil, VEIL_FRAGMENT, VEIL_VERTEX } from './spray/veil.ts';
import { WaveSpray } from './spray/wave.ts';

export class Spray implements Part {
  /** See-through layers from back to front: the veils (far, near), mist, her fan, drops. Goes into the scene after the sky. */
  readonly group = new Group();
  readonly thrower: Thrower; readonly wave: WaveSpray; readonly rider: RiderSpray; readonly veil = new Veil();
  private readonly u: Uniforms; private ox = NaN; private oz = NaN; private ex = NaN; private ez = NaN; private readonly much: number; /** How the lip is drawn for an eye in the tube (mouth.ts). */ private readonly inner: Vector3; private readonly px = new Vector2(); private readonly sheet: Mesh; private readonly veils: Mesh[];
  /** `size` 1 is for a laptop, 0.5 for a phone: how many drops there may be, and how many are thrown. */
  constructor(shared: Shared, seed = 11, size = 1) {
    this.inner = shared.u.uInner.value; this.much = size < 1 ? 0.45 + 0.55 * size : 1; this.thrower = new Thrower(seed, size); this.wave = new WaveSpray(this.thrower); this.rider = new RiderSpray(this.thrower); const { veil: v, fan: f } = SPRAY;
    this.u = { uNow: { value: 0 }, uPixel: { value: 1000 }, uWind: { value: new Vector2(SPRAY.wind[0], SPRAY.wind[1]) }, uPan: { value: new Vector3() }, uNearFade: { value: new Vector2(SPRAY.near[0], SPRAY.near[1]) }, uShapes: { value: shapePicture() }, uWeave: { value: weavePicture() },
      uBlow: { value: 0 }, uVeil: { value: new Vector4(v.seconds, v.long, v.drift, v.solid) }, uPast: { value: this.rider.fan.texture }, uFanNow: { value: 0 }, uFan: { value: new Vector4(f.life, f.drag, f.solid, 0) }, uHer: { value: [new Vector3(), new Vector3(), new Vector3()] } };
    const add = (geometry: Mesh['geometry'], m: ShaderMaterial, order: number): Mesh => { const mesh = new Mesh(geometry, m); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.onBeforeRender = (r, _s, c) => this.measure(r, c); this.group.add(mesh); return mesh; }, see = { transparent: true, depthWrite: false }, both = { ...see, side: 2 as const, forceSinglePass: true }, blown = shared.material(VEIL_VERTEX, VEIL_FRAGMENT, this.u, both);
    this.veils = [add(this.veil.far.geometry, blown, 58), add(this.veil.near.geometry, blown, 59)]; add(this.thrower.mist.geometry, shared.material(MIST_VERTEX, MIST_FRAGMENT, this.u, see), 60); this.sheet = add(this.rider.fan.geometry, shared.material(FAN_VERTEX, FAN_FRAGMENT, this.u, both), 61); add(this.thrower.drops.geometry, shared.material(DROP_VERTEX, DROP_FRAGMENT, this.u, see), 62);
  }
  update(m: Moment): void {
    const t = this.thrower, { fan } = this.rider, dt = m.dt, calm = m.settings.now.lens === 'calm', much = this.much * (calm ? SPRAY.calm : 1); if (Number.isNaN(this.ox)) { this.ox = m.ox; this.oz = m.oz; }
    if (m.ox !== this.ox || m.oz !== this.oz) { for (const p of [t.drops, t.mist, fan]) p.shift(m.ox - this.ox, m.oz - this.oz); this.ox = m.ox; this.oz = m.oz; } t.ox = m.ox; t.oz = m.oz;
    t.drops.step(dt); t.mist.step(dt); if (dt > 0) { this.rider.update(m, dt, much); const more = atEdge(this.inner); this.wave.mouth.more = more; this.wave.mouth.metres = metresOf(more); this.wave.update(m, dt, much); } this.rider.splashes(m, much); t.drops.send(); t.mist.send(); this.show(m);
    const { p, nose, up } = m.board; (this.u.uHer!.value as Vector3[]).forEach((h, i) => h.set(p.x - m.ox + nose.x * (i - 1) * 1.1 + up.x * (i === 1 ? 0.9 : 0.1), p.y + nose.y * (i - 1) * 1.1 + up.y * (i === 1 ? 0.9 : 0.1), p.z - m.oz + nose.z * (i - 1) * 1.1 + up.z * (i === 1 ? 0.9 : 0.1)));
    // drops are drawn along their way through the picture, and the picture moves with her
    const e = m.lens.eye, pan = this.u.uPan!.value as Vector3; if (dt > 0) { const vx = (e.x - this.ex) / dt, vz = (e.z - this.ez) / dt; if (Math.hypot(vx, vz) < 40) { pan.x = damp(pan.x, vx * 0.75, 5, dt); pan.z = damp(pan.z, vz * 0.75, 5, dt); } this.ex = e.x; this.ez = e.z; }
    this.u.uNow!.value = t.drops.now; this.u.uFanNow!.value = fan.now; this.u.uBlow!.value = mod(m.sea.t, LAP); (this.u.uNearFade!.value as Vector2).fromArray(calm ? SPRAY.nearCalm : SPRAY.near);
    this.sheet.visible = fan.most > 0.003;
  }
  /** Lays the veils as far as the picture reaches: also when only the picture has changed its shape. */
  show(m: Moment): void { const { veil, veils } = this; veil.update(m, m.settings.now.lens === 'calm' ? SPRAY.calm : 1); veils[0]!.visible = veil.far.n > 0; veils[1]!.visible = veil.near.n > 0; }
  /** How many pixels a metre takes one metre away. */
  private measure(r: WebGLRenderer, c: Camera): void { const h = r.getRenderTarget()?.height ?? r.getDrawingBufferSize(this.px).y; this.u.uPixel!.value = (h / 2) * c.projectionMatrix.elements[5]!; }
}
