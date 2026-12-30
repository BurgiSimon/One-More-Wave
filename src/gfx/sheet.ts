// The sheet of water the graphics card bends into shape. Every line of swell is
// one strip; the strip's columns are close together near the rider and wide
// apart far away. What each line does at each column is worked out here with the
// same code the board rides on, and handed over as a small picture of numbers.

import { BufferAttribute, DataTexture, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, NearestFilter, RGBAFormat, type Texture } from 'three';
import { clamp, lerp } from '../core/math.ts';
import { CELERITY, GAP, HALF, lineShape, lineState, type Sea } from '../sea/sea.ts';
import { S_BACK, S_FRONT, restS, uAtRest } from '../sea/profile.ts';

/** Metres either side of the middle a strip reaches. */
export const REACH = 940;
/** The step used for slopes across the wave; the shader uses the same. */
export const EPS = 0.12;

export interface Detail { readonly cols: number; readonly lines: number; readonly rows: number; readonly flatFront: number; readonly flatBack: number; readonly crowd: number }

export class Sheet {
  readonly geometry = new InstancedBufferGeometry();
  /** The same sheet with every second column, for whoever needs less than the eye. */ readonly coarse = new InstancedBufferGeometry();
  readonly state: DataTexture; readonly texture: Texture; readonly d: Detail;
  /** Rest x of every column, relative to the origin. */
  readonly x: Float32Array;
  private readonly whole: BufferAttribute; private readonly half: BufferAttribute;
  private readonly data: Float32Array; private readonly warp: Float32Array;
  private readonly sh = lineShape(); private readonly st = lineState();
  constructor(d: Detail) {
    this.d = d; const { cols, lines } = d;
    // rows: metres behind the crest, and where that is on the wave for the row and its two neighbours
    const s: number[] = [], over = 0.8;
    for (let i = 0; i < d.flatFront; i++) s.push(lerp(-HALF - over, S_FRONT, i / d.flatFront));
    for (let i = 0; i < d.rows; i++) { // more rows where the lip folds
      const t = i / (d.rows - 1), u = lerp(t, 0.5 + (t - 0.5) * (0.45 + 2.2 * (t - 0.5) ** 2), 0.55); s.push(restS(clamp(u + 0.02 * Math.sin(Math.PI * t), 0, 1)));
    }
    for (let i = 1; i <= d.flatBack; i++) s.push(lerp(S_BACK, HALF + over, i / d.flatBack));
    const rows = s.length, pos = new Float32Array(cols * rows * 3), us = new Float32Array(cols * rows * 3);
    for (let r = 0, k = 0; r < rows; r++) for (let c = 0; c < cols; c++, k++) { pos[k * 3] = c; pos[k * 3 + 1] = s[r]!; us[k * 3] = uAtRest(s[r]! - EPS); us[k * 3 + 1] = uAtRest(s[r]!); us[k * 3 + 2] = uAtRest(s[r]! + EPS); }
    const knit = (step: number): BufferAttribute => { const index: number[] = []; for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c += step) { const a = r * cols + c, b = a + cols, on = Math.min(step, cols - 1 - c); index.push(a, b, a + on, a + on, b, b + on); } return new BufferAttribute(new Uint32Array(index), 1); };
    this.whole = knit(1); this.half = knit(2);
    this.geometry.setAttribute('position', new BufferAttribute(pos, 3)); this.geometry.setAttribute('aU', new BufferAttribute(us, 3)); this.geometry.setIndex(this.whole); this.coarse.setIndex(this.half);
    this.geometry.setAttribute('aLine', new InstancedBufferAttribute(Float32Array.from({ length: lines }, (_, i) => i), 1)); this.geometry.instanceCount = lines;
    for (const [name, part] of Object.entries(this.geometry.attributes)) this.coarse.setAttribute(name, part); this.coarse.instanceCount = lines;
    this.x = new Float32Array(cols); this.warp = Float32Array.from({ length: cols }, (_, i) => { const t = (i / (cols - 1)) * 2 - 1; return (REACH * Math.sinh(d.crowd * t)) / Math.sinh(d.crowd); });
    // the column before the first and after the last are never asked for: slopes at the rim use one side
    this.data = new Float32Array(cols * lines * 3 * 4); this.state = new DataTexture(this.data, cols, lines * 3, RGBAFormat, FloatType); this.state.minFilter = this.state.magFilter = NearestFilter; this.texture = this.state;
  }
  /** Uses every column, or on a slow device every second one. */
  set thin(on: boolean) { this.geometry.setIndex(on ? this.half : this.whole); this.step = on ? 2 : 1; }
  private step = 1;
  /** Looks up what the lines in `ks` do now, for columns around `mid` (world x). */
  fill(sea: Sea, ks: readonly number[], mid: number, ox: number, oz: number): void {
    const { cols } = this.d, { data, sh, st, warp, x, step } = this, end = cols - 1;
    for (let c = 0; c < cols; c++) x[c] = mid + warp[c]! - ox;
    for (let l = 0; l < ks.length; l++) {
      const k = ks[l]!, a = l * 3 * cols * 4, b = a + cols * 4, e = b + cols * 4;
      for (let c = 0; c < cols; c = c === end ? cols : Math.min(end, c + step)) {
        const wx = mid + warp[c]!, i = c * 4; sea.shape(wx, k, sh); sea.state(wx, k, sh.c, st);
        data[a + i] = x[c]!; data[a + i + 1] = sh.c - oz; data[a + i + 2] = sh.b; data[a + i + 3] = sh.a;
        data[b + i] = st.amp; data[b + i + 1] = st.phase; data[b + i + 2] = st.hollow; data[b + i + 3] = st.base;
        data[e + i] = sh.sx; data[e + i + 1] = sh.sz; data[e + i + 2] = st.d; data[e + i + 3] = st.side;
      }
      if (step > 1) for (let c = 1; c < end; c += step) for (const row of [a, b, e]) for (let i = 0; i < 4; i++) { const at = row + c * 4 + i; data[at] = row === a && i === 0 ? x[c]! : (data[at - 4]! + data[at + 4]!) / 2; } // only the slopes read these
    }
    this.state.needsUpdate = true; this.geometry.instanceCount = this.coarse.instanceCount = ks.length;
  }
}
/** The lines around z, nearest first. */
export function linesAround(sea: Sea, x: number, z: number, n: number): number[] { const v = (z + CELERITY * sea.t) / GAP, m = sea.lineOf(x, z); return Array.from({ length: n }, (_, i) => m + i).map((_, i) => Math.round(v) + (i % 2 ? (i + 1) / 2 : -i / 2)).sort((p, q) => Math.abs(p - v) - Math.abs(q - v)); }
