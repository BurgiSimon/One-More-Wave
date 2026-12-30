// Water in the air: the feathering lip, the curtain where it lands, the crowns of
// the white water, the fan off her rail, and what everybody else throws up.
// Look: design/art/art-bible.md, section 5. Numbers: data/spray.json.

import { Group, Mesh, Vector2, Vector3, type Camera, type ShaderMaterial, type WebGLRenderer } from 'three';
import type { Moment, Part } from '../game/moment.ts';
import { damp } from '../core/math.ts';
import type { Shared, Uniforms } from './shared.ts';
import { DROP_FRAGMENT, DROP_VERTEX, MIST_FRAGMENT, MIST_VERTEX } from './spray/look.ts';
import { RiderSpray } from './spray/rider.ts';
import { cloudPicture, shapePicture } from './spray/shapes.ts';
import { SPRAY, Thrower } from './spray/thrower.ts';
import { WaveSpray } from './spray/wave.ts';

export class Spray implements Part {
  /** Two see-through layers, mist under drops. Goes into the scene after the sky. */
  readonly group = new Group();
  readonly thrower: Thrower; readonly wave: WaveSpray; readonly rider: RiderSpray;
  private readonly u: Uniforms; private ox = NaN; private oz = NaN; private ex = NaN; private ez = NaN; private readonly much: number; private readonly px = new Vector2();
  /** `size` 1 is for a laptop, 0.5 for a phone: how many drops there may be, and how many are thrown. */
  constructor(shared: Shared, seed = 11, size = 1) {
    this.much = size < 1 ? 0.45 + 0.55 * size : 1; this.thrower = new Thrower(seed, size); this.wave = new WaveSpray(this.thrower); this.rider = new RiderSpray(this.thrower);
    this.u = { uNow: { value: 0 }, uPixel: { value: 1000 }, uWind: { value: new Vector2(SPRAY.wind[0], SPRAY.wind[1]) }, uPan: { value: new Vector3() }, uNearFade: { value: new Vector2(SPRAY.near[0], SPRAY.near[1]) }, uShapes: { value: shapePicture() }, uClouds: { value: cloudPicture() } };
    const add = (geometry: Mesh['geometry'], m: ShaderMaterial, order: number): void => { const mesh = new Mesh(geometry, m); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.onBeforeRender = (r, _s, c) => this.measure(r, c); this.group.add(mesh); }, see = { transparent: true, depthWrite: false };
    add(this.thrower.mist.geometry, shared.material(MIST_VERTEX, MIST_FRAGMENT, this.u, see), 60); add(this.thrower.drops.geometry, shared.material(DROP_VERTEX, DROP_FRAGMENT, this.u, see), 61);
  }
  update(m: Moment): void {
    const t = this.thrower, dt = m.dt, calm = m.settings.now.lens === 'calm', much = this.much * (calm ? SPRAY.calm : 1); if (Number.isNaN(this.ox)) { this.ox = m.ox; this.oz = m.oz; }
    if (m.ox !== this.ox || m.oz !== this.oz) { t.drops.shift(m.ox - this.ox, m.oz - this.oz); t.mist.shift(m.ox - this.ox, m.oz - this.oz); this.ox = m.ox; this.oz = m.oz; } t.ox = m.ox; t.oz = m.oz;
    t.drops.step(dt); t.mist.step(dt); if (dt > 0) { this.rider.update(m, dt, much); this.wave.update(m, dt, much); } this.rider.splashes(m, much); t.drops.send(); t.mist.send();
    // drops are drawn along their way through the picture, and the picture moves with her
    const e = m.lens.eye, pan = this.u.uPan!.value as Vector3; if (dt > 0) { const vx = (e.x - this.ex) / dt, vz = (e.z - this.ez) / dt; if (Math.hypot(vx, vz) < 40) { pan.x = damp(pan.x, vx * 0.75, 5, dt); pan.z = damp(pan.z, vz * 0.75, 5, dt); } this.ex = e.x; this.ez = e.z; }
    this.u.uNow!.value = t.drops.now; (this.u.uNearFade!.value as Vector2).fromArray(calm ? SPRAY.nearCalm : SPRAY.near); this.group.visible = t.drops.alive + t.mist.alive > 0;
  }
  /** How many pixels a metre takes one metre away. */
  private measure(r: WebGLRenderer, c: Camera): void { const h = r.getRenderTarget()?.height ?? r.getDrawingBufferSize(this.px).y; this.u.uPixel!.value = (h / 2) * c.projectionMatrix.elements[5]!; }
}
