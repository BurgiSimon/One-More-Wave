// The uniforms every material shares, and a helper to draw a full screen pass.

import { Color, GLSL3, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform, type ShaderMaterialParameters, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import type { Light } from '../light/light.ts';
import { COMMON, QUAD } from './chunks.ts';

export type Uniforms = Record<string, IUniform>;

/** One value for all materials: changing it here changes it everywhere. */
export class Shared {
  readonly u = {
    uT: { value: 0 }, uEye: { value: new Vector3() }, uOrigin: { value: new Vector2() },
    uKeyDir: { value: new Vector3(0, 1, 0) }, uSunDir: { value: new Vector3(0, 1, 0) }, uMoonDir: { value: new Vector3(0, 1, 0) }, uKey: { value: new Vector4(1, 1, 1, 1) },
    uZenith: { value: new Color() }, uMid: { value: new Color() }, uNear: { value: new Color() }, uFar: { value: new Color() }, uDisc: { value: new Color() }, uAmbient: { value: new Color() },
    uDeep: { value: new Color() }, uFace: { value: new Color() }, uLip: { value: new Color() }, uShallowTint: { value: new Color() }, uFoamTint: { value: new Color() }, uFoamShade: { value: new Color() }, uHaze: { value: new Color() },
    uStars: { value: 0 }, uGlow: { value: 0 }, uNight: { value: 0 }, uShown: { value: 1 }, uDrift: { value: 0 }, /** 1 while the eye is under the water that is drawn there, 0.4 for a moment after. */ uBelow: { value: 0 }, /** For an eye in the tube: how the lip is drawn. Written by mouth.ts. */ uInner: { value: new Vector4(0, 0, -1, 0) }, uSky: { value: null as Texture | null },
    /** A fire on a beach: its place in the picture, and its strength. The beach writes it. */ uFire: { value: new Vector4(0, -999, 0, 0) },
  };
  /** Copies the light of the hour into the uniforms. */
  light(l: Light): void {
    const { u } = this, c = l.c;
    u.uKeyDir.value.copy(l.keyDir); u.uSunDir.value.copy(l.sunDir); u.uMoonDir.value.copy(l.moonDir); u.uKey.value.set(c.sun.r, c.sun.g, c.sun.b, l.power);
    u.uZenith.value.copy(c.zenith); u.uMid.value.copy(c.mid); u.uNear.value.copy(c.near); u.uFar.value.copy(c.far); u.uDisc.value.copy(c.disc); u.uAmbient.value.copy(c.ambient);
    u.uDeep.value.copy(c.deep); u.uFace.value.copy(c.face); u.uLip.value.copy(c.lip); u.uShallowTint.value.copy(c.shallow); u.uFoamTint.value.copy(c.foam); u.uFoamShade.value.copy(c.foamShade); u.uHaze.value.copy(c.haze);
    u.uStars.value = l.stars; u.uGlow.value = l.glow; u.uNight.value = l.night; u.uShown.value = l.shown; u.uDrift.value = l.drift;
  }
  /** A material that knows the light and the moment. */
  material(vertexShader: string, fragmentShader: string, uniforms: Uniforms = {}, more: ShaderMaterialParameters = {}): ShaderMaterial {
    return new ShaderMaterial({ glslVersion: GLSL3, vertexShader: COMMON + vertexShader, fragmentShader: COMMON + 'out vec4 outColor;\n' + fragmentShader, uniforms: { ...this.u, ...uniforms }, ...more });
  }
}

const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new Scene(), quad = new Mesh(new PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
/** Draws one full screen pass into a target, or onto the screen. */
export function pass(r: WebGLRenderer, m: ShaderMaterial, target: WebGLRenderTarget | null): void { quad.material = m; r.setRenderTarget(target); r.render(scene, cam); }
export const passMaterial = (s: Shared, fragment: string, uniforms: Uniforms = {}, more: ShaderMaterialParameters = {}): ShaderMaterial =>
  s.material(QUAD, 'in vec2 vUv;\n' + fragment, uniforms, { depthTest: false, depthWrite: false, ...more });
