// OCEAN
// ---------------------------------------------------------------------------
// One water shader, one small simulation, and a mesh for every line of swell.
//
//   meshes  one per line: the rider's own is finest, its neighbours half that,
//           and on to a few hundred triangles near the horizon. Columns run
//           along x (dense around the rider), rows along u. The vertex shader
//           evaluates the same B-spline the physics uses, from a float texture
//           refreshed as often as the distance deserves. Only the columns the
//           lens can see are worked out, sent or drawn.
//   memory  a texture that sits still in the *water*: x is ground, the other
//           axis is metres along the section, line after line, minus the flow.
//           It wraps in both directions, so foam is carried over the waves by
//           simply being looked at from a moving window. Nothing is resampled,
//           nothing blurs. It remembers foam, lace and a real ripple height field.
//           Past its edge a wider, coarser one still knows where the foam was, so
//           a long curve in open water can be read, and crossed, long after.
//   chart   a small map of the shallows round here, drawn once in a while.
//   shader  body colour, reflections (sky, wall, tube, surfer), foam, shallows,
//           shadow, glow at night.
import * as THREE from 'three';
import { P, U, GAP, KNOT, SWELL_GLSL, Wave, Break, newState } from './wave.js';
import { ENV, SKY_GLSL } from './env.js';
import { ISLAND_GLSL } from './islands.js';
import { noiseTexture } from './noise.js';
import { clamp, lerp, sat, smooth, rng } from './mathx.js';

const A = 40; // sinh warp: columns are dense around the rider and stretch to the horizon
const TILE = 240; // every noise scale is a whole number of repeats per TILE metres, so coordinates can be rebased without a jump
const WIDE = TILE * 8; // the same for what changes slowly over the sea: wind, depth of colour

const ROWS = P + 3; // texture rows: a line's control points and the first three of the next
const REACH = 700;  // metres of every line to either side of the rider. Beyond this the painted sea of the sky dome takes over, in the same colours

// GLSL: read the surface of one line anywhere (outside the ocean's own shader: the line the rider is on).
// Texture is COLS x ROWS, texel = (z, y, x, meta[row]). meta rows: 0 H, 1 hollow, 2 d, 3 cover, 4 which way the nearer curl runs,
// 5 d of the line that went through here before (the one on the beach side), 6 z of its crest
export const WAVE_GLSL = /* glsl */`
uniform highp sampler2D uWave; uniform float uX0,uStep,uC0,uWT; uniform int uCols;
float waveCol(float x){ return asinh((x-uX0)/${A.toFixed(1)})*${A.toFixed(1)}/uStep+uC0; }
vec4 bs(float f){ float g=1.0-f; float f2=f*f,f3=f2*f; return vec4(g*g*g,3.0*f3-6.0*f2+4.0,-3.0*f3+3.0*f2+3.0*f+1.0,f3)/6.0; }
vec4 dbs(float f){ float g=1.0-f; float f2=f*f; return vec4(-g*g,3.0*f2-4.0*f,-3.0*f2+2.0*f+1.0,f2)*0.5; }
${SWELL_GLSL}
void waveColEval(int c,float u,out vec3 p,out vec3 tu){ u=clamp(u,0.0,${P.toFixed(1)}-0.0001); int i=int(u); float f=u-float(i); vec4 b=bs(f),d=dbs(f); c=clamp(c,0,uCols-1);
  vec4 a0=texelFetch(uWave,ivec2(c,i),0),a1=texelFetch(uWave,ivec2(c,i+1),0),a2=texelFetch(uWave,ivec2(c,i+2),0),a3=texelFetch(uWave,ivec2(c,i+3),0);
  vec2 zy=a0.xy*b.x+a1.xy*b.y+a2.xy*b.z+a3.xy*b.w; vec2 dzy=a0.xy*d.x+a1.xy*d.y+a2.xy*d.z+a3.xy*d.w; p=vec3(a0.z,zy.y,zy.x); tu=vec3(0.0,dzy.y,dzy.x);
  float m=waveOpen(u); if(m>0.0){ vec2 q=waveSwell2(a0.z,zy.x,uWT); p.y+=m*q.x; tu.y+=m*q.y*dzy.x; } }
vec4 waveMeta(int c){ c=clamp(c,0,uCols-1); return vec4(texelFetch(uWave,ivec2(c,0),0).w,texelFetch(uWave,ivec2(c,1),0).w,texelFetch(uWave,ivec2(c,2),0).w,texelFetch(uWave,ivec2(c,3),0).w); }
float waveSide(int c){ return texelFetch(uWave,ivec2(clamp(c,0,uCols-1),4),0).w; }
// position + outward normal at any (x,u)
void waveAt(float x,float u,out vec3 p,out vec3 n){ float c=waveCol(x); int i=int(floor(c)); float f=c-float(i); vec3 p0,p1,t0,t1; waveColEval(i,u,p0,t0); waveColEval(i+1,u,p1,t1); p=mix(p0,p1,f); n=-normalize(cross(p1-p0,mix(t0,t1,f))); }
`;

// ---------------------------------------------------------------------------
// Water detail, baked once: a tileable sum of sines with its exact gradient.
// Half float, because 8 bits of normal show as steps in a glassy reflection.
//   R,G gradient · B height · A an unrelated height, for masks
function detailTexture() {
  const n = 256, R = rng(4711), waves = [], other = [];
  const pick = (list, count, k0, k1, fall) => {
    for (let i = 0; i < count; i++) {
      const k = k0 * Math.pow(k1 / k0, i / (count - 1)), a = R() * Math.PI * 2;
      const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k); if (!kx && !ky) continue;
      list.push([kx, ky, Math.pow(Math.hypot(kx, ky), -fall), R() * 6.283]);
    }
  };
  pick(waves, 26, 1.6, 15, 1.75); pick(other, 14, 1.4, 7, 1.1);
  const out = new Float32Array(n * n * 4), T = Math.PI * 2 / n; let g2 = 0, h2 = 0, o2 = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let gx = 0, gy = 0, h = 0, o = 0;
    for (const [kx, ky, a, p] of waves) { const f = (kx * i + ky * j) * T + p, c = Math.cos(f) * a; h += Math.sin(f) * a; gx += kx * c; gy += ky * c; }
    for (const [kx, ky, a, p] of other) o += Math.sin((kx * i + ky * j) * T + p) * a;
    const k = (j * n + i) * 4; out[k] = gx; out[k + 1] = gy; out[k + 2] = h; out[k + 3] = o; g2 += gx * gx + gy * gy; h2 += h * h; o2 += o * o;
  }
  // normalise: unit rms slope, heights roughly -1..1
  const kg = 1 / Math.sqrt(g2 / (n * n) / 2), kh = 0.5 / Math.sqrt(h2 / (n * n)), ko = 0.5 / Math.sqrt(o2 / (n * n));
  for (let i = 0; i < out.length; i += 4) { out[i] *= kg; out[i + 1] *= kg; out[i + 2] *= kh; out[i + 3] *= ko; }
  const mips = []; let src = out, m = n;
  for (;;) {
    const half = new Uint16Array(m * m * 4); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(src[i]);
    mips.push({ data: half, width: m, height: m }); if (m === 1) break;
    const q = m >> 1, d = new Float32Array(q * q * 4);
    for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) for (let c = 0; c < 4; c++) { const a = (j * 2 * m + i * 2) * 4 + c; d[(j * q + i) * 4 + c] = (src[a] + src[a + 4] + src[a + m * 4] + src[a + m * 4 + 4]) / 4; }
    src = d; m = q;
  }
  const t = new THREE.DataTexture(mips[0].data, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.mipmaps = mips; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  t.needsUpdate = true; return t;
}

// ---------------------------------------------------------------------------
// The water's memory. Channels: R fresh foam, G lace (what foam leaves behind),
// B ripple height (m), A ripple velocity (m/s).
const MAP = { LX: 42, LS: 34 };    // metres covered: along the lines, and across them
const OLD = { LX: 132, LS: 108 };  // the same for the wide map, which only knows foam and lace, and is brought up to date every few frames
const MAX_STAMPS = 160, LATER = 4;
const TRACK = 96;                  // points of the board's track that are kept for a second or so, at least a hand apart
const CHART = 1536, BED = 6, ROCKS = 8;   // metres of sea bed on the chart, metres to a pixel of it, and how many rocks the water shader knows exactly

class WaterMemory {
  constructor(renderer, high) {
    this.r = renderer; this.w = high ? 928 : 464; this.h = high ? 704 : 352;
    const target = () => new THREE.WebGLRenderTarget(this.w, this.h, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
    });
    this.rt = [target(), target()]; this.i = 0; this.dirty = true;
    const L = new THREE.Vector2(MAP.LX, MAP.LS); this.origin = new THREE.Vector2(); // water coordinate of the window's corner, wrapped
    this._buildStep(L); this.ink = this._stamps(L, MAP); this.sInk = new THREE.Scene(); this.sInk.add(this.ink.mesh); this.cam = new THREE.Camera(); this._buildOld(high);
  }

  // The wide map fades where it stands: a sheet that only darkens, then the new stamps. No second copy, no reading back.
  _buildOld(high) {
    this.old = new THREE.WebGLRenderTarget(high ? 704 : 352, high ? 576 : 288, {
      type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
      depthBuffer: false, stencilBuffer: false, generateMipmaps: true, anisotropy: high ? 4 : 2,
    });
    const L = new THREE.Vector2(OLD.LX, OLD.LS); this.oldOrigin = new THREE.Vector2(); this.owed = 0; this.tick = 0;
    this.fade = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      uniforms: { uL: { value: L }, uO: { value: this.oldOrigin }, uDt: { value: 0 }, uNoise: { value: noiseTexture() } }, vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uNoise; uniform vec2 uL,uO; uniform float uDt;
      void main(){ float n=textureLod(uNoise,vUv*vec2(31.0,25.0),1.0).r; vec2 q=mod(vUv*uL-uO,uL),e=smoothstep(vec2(0.5),vec2(7.0),q)*smoothstep(uL-0.5,uL-7.0,q); // the same rim, wiped a little every time
        o=vec4(exp(-uDt*mix(1.0,2.9,n)),exp(-uDt*mix(0.12,0.29,n)),1.0,1.0)*mix(0.25,1.0,e.x*e.y); }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fade); quad.frustumCulled = false; quad.renderOrder = 0;
    this.oldInk = this._stamps(L, OLD); this.oldInk.mesh.renderOrder = 1; this.sOld = new THREE.Scene(); this.sOld.add(quad, this.oldInk.mesh);
  }

  // one time step of the simulation, drawn over the whole map
  _buildStep(L) {
    this.step = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { uMap: { value: null }, uL: { value: L }, uO: { value: this.origin }, uPx: { value: new THREE.Vector2(1 / this.w, 1 / this.h) }, uDt: { value: 0 }, uNoise: { value: noiseTexture() } },
      vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uMap,uNoise; uniform vec2 uL,uO,uPx; uniform float uDt;
      void main(){
        vec4 c=texture(uMap,vUv),l=texture(uMap,vUv-vec2(uPx.x,0.0)),r=texture(uMap,vUv+vec2(uPx.x,0.0)),d=texture(uMap,vUv-vec2(0.0,uPx.y)),u=texture(uMap,vUv+vec2(0.0,uPx.y));
        vec2 dx=uL*uPx, k=1.0/(dx*dx); vec2 lap=(l.ba+r.ba-2.0*c.ba)*k.x+(d.ba+u.ba-2.0*c.ba)*k.y;
        // ripples: wave equation, a pull back to level, and a little viscosity so no grid noise survives
        float v=c.a+uDt*(2.6*lap.x-6.0*c.b-2.2*c.a)+min(0.010*uDt,0.12*dx.x*dx.x)*lap.y; float h=c.b+uDt*v; h=clamp(h,-0.6,0.6)*exp(-uDt*0.6);
        // foam: tears itself apart unevenly, the dense part dies first and leaves lace
        float n=textureLod(uNoise,vUv*vec2(10.0,8.0),1.0).r; float mr=(l.r+r.r+d.r+u.r)*0.25,mg=(l.g+r.g+d.g+u.g)*0.25;
        float f=mix(c.r,mr,min(1.0,uDt*3.0)); f*=exp(-uDt*mix(1.0,2.9,n)); f=max(f-0.03*uDt,0.0);
        float g=mix(c.g,mg,min(1.0,uDt*0.8)); g=max(g*exp(-uDt*mix(0.09,0.26,n))-0.010*uDt,min(f*0.8,0.85));
        // the window's rim is wiped, so water that comes round the other side arrives clean
        vec2 q=mod(vUv*uL-uO,uL);
        float e=smoothstep(0.1,1.4,q.x)*smoothstep(uL.x-0.1,uL.x-1.4,q.x)*smoothstep(uL.y-0.1,uL.y-1.4,q.y)*smoothstep(0.1,1.4,q.y);
        o=vec4(f,g,h,clamp(v,-20.0,20.0))*e; if(any(isnan(o))||any(isinf(o))) o=vec4(0.0); }`, // and if one gets in anyway, it heals
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.step); quad.frustumCulled = false; this.sStep = new THREE.Scene(); this.sStep.add(quad);
  }

  // Stamps are capsules in real metres. MAX for foam (a continuous line has no
  // beads where segments overlap), ADD for the push on the ripples.
  _stamps(L, size) {
    const g = new THREE.InstancedBufferGeometry(); g.instanceCount = 0;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = ['iSeg', 'iForm', 'iInk'].map((name) => {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, b); return b;
    });
    const ink = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uL: { value: L }, uNoise: { value: noiseTexture() } },
      vertexShader: /* glsl */`in vec4 iSeg,iForm,iInk; uniform vec2 uL; out vec2 vL; out vec2 vW; flat out vec4 vF,vI; flat out float vLen;
      void main(){ // iForm: half width, metres per map metre, side, style
        vec2 k=vec2(1.0,iForm.y), d=(iSeg.zw-iSeg.xy)*k; float len=length(d); vec2 e=len>1e-4?d/len:vec2(1.0,0.0); float R=iForm.x*1.15;
        vec2 l=vec2(position.x<0.0?-R:len+R,position.y*R);
        vec2 w=iSeg.xy+(e*l.x+vec2(-e.y,e.x)*l.y)/k; vL=l/iForm.x; vLen=len/iForm.x; vW=w; vF=iForm; vI=iInk; gl_Position=vec4(w/uL*2.0-1.0,0.0,1.0); }`,
      fragmentShader: /* glsl */`precision highp float; in vec2 vL,vW; flat in vec4 vF,vI; flat in float vLen; uniform sampler2D uNoise; out vec4 o;
      void main(){ float along=vL.x-clamp(vL.x,0.0,vLen); float r=length(vec2(along,vL.y)); if(r>1.15) discard; float side=vL.y*vF.z;
        // rag scales with the stamp, so a small one is as torn as a big one
        vec4 t=texture(uNoise,vW*vec2(0.42,0.31)),t2=texture(uNoise,vW*vec2(1.7,1.3)); float tear=(t.r-0.5)*0.55+(t2.b-0.5)*0.5;
        float rag=texture(uNoise,vL*0.085+vW*vec2(0.19,0.23)).r-0.5;
        // styles: 0 trimming, two thin rails · 1 carving, a clean inner edge and a torn outer one · 2 a splash, all torn
        float trim=smoothstep(0.42,0.05,abs(abs(vL.y)-0.62+0.10*(t.r-0.5)))*smoothstep(1.0,0.7,r)*(0.55+0.6*t2.r)+0.35*smoothstep(0.5,0.0,abs(vL.y))*smoothstep(1.0,0.6,r);
        // a bright line where the rail cut, then thrown water thinning outward
        float ends=smoothstep(1.08,0.75,length(vec2(along,vL.y*0.55))),apron=smoothstep(1.0,-0.7,side+tear*0.9)*(0.62+0.75*t2.r*t.r*1.6);
        float carve=smoothstep(-1.0,-0.82,side)*ends*max(apron*0.98,smoothstep(-0.45,-0.75,side));
        float splash=smoothstep(0.95,0.10,r+rag*1.9+tear*0.3)*(0.6+0.8*t2.r); float f=vF.w<1.0?mix(trim,carve,vF.w):mix(carve,splash,vF.w-1.0);
        float p=max(1.0-r*r,0.0); float press=-p*p+0.55*smoothstep(0.35,0.75,r)*p*(1.0+0.8*side*step(0.5,vF.w)*step(vF.w,1.5));
        float lace=vF.w<1.0?mix(f,max(f,0.95*ends*smoothstep(1.05,0.1,side+tear*0.6)*smoothstep(-1.0,-0.8,side)),vF.w):f;
        // In the open the water boils up along the rail: a dense seam with holes in it, frayed on both sides, and a thin web round that.
        // The front end comes to a point, so a wide stamp laid behind a narrow one opens like a wake
        if(vI.w>0.0){
          float w=vI.w*min(vF.w,1.0),m=texture(uNoise,vW*vec2(0.83,0.71)+0.37).r-0.5,fray=0.30*(t.r-0.5)+0.75*m+0.65*(t2.b-0.5),front=smoothstep(1.05,0.35,length(vec2(along,vL.y*0.5)));
          float seam=smoothstep(-0.82,-0.12,side+fray)*smoothstep(0.98,-0.12,side-fray)*mix(0.62,1.0,smoothstep(0.36,0.60,0.60*t2.r+0.40*(m+0.5)))*front;
          float web=smoothstep(-1.10,-0.55,side+0.8*fray)*smoothstep(1.10,0.45,side-0.8*fray)*front; f=mix(f,seam,w); lace=mix(lace,max(seam*0.72,0.46*web),w); }
        o=vec4(f*vI.x,lace*vI.y,-100.0,press*vI.z); }`,
    });
    const mesh = new THREE.Mesh(g, ink); mesh.frustumCulled = false; return { a, g, mesh, n: 0, LX: size.LX, LS: size.LS };
  }

  get texture() { return this.rt[this.i].texture; }

  // Queue a capsule from a to b, in water coordinates (x, arc - scroll).
  //   half   half width in metres · k real metres per map metre along the section
  //   side   which side is the outside of the turn · style see the shader
  //   press  how hard the water is pushed (negative = down)
  //   open   0 a clean line, for a wall .. 1 torn on both sides, for flat water. Only for the board's own mark (style 0 to 1)
  push(ax, as, bx, bs, half, k, side, style, foam, lace, press, open = 0) {
    // one bad number would spread through the wave equation to the whole map
    if (!Number.isFinite(ax + as + bx + bs + half + k + side + style + foam + lace + press + open)) return;
    this._put(this.ink, ax, as, bx, bs, half, k, side, style, foam, lace, press, open);
    if (half > 0.07 && foam + lace > 0.5) this._put(this.oldInk, ax, as, bx, bs, half, k, side, style, foam, lace, 0, open);   // drips are not worth remembering
  }
  _put(T, ax, as, bx, bs, half, k, side, style, foam, lace, press, open) {
    const { LX, LS } = T, ox = Math.floor(Math.min(ax, bx) / LX) * LX, os = Math.floor(Math.min(as, bs) / LS) * LS; ax -= ox; bx -= ox; as -= os; bs -= os;
    // a stamp across the texture's seam is drawn on both sides of it
    const R = half * 1.15, Rs = R / k;
    const x0 = Math.min(ax, bx) - R < 0 ? 1 : 0, x1 = Math.max(ax, bx) + R > LX ? 1 : 0, s0 = Math.min(as, bs) - Rs < 0 ? 1 : 0, s1 = Math.max(as, bs) + Rs > LS ? 1 : 0;
    const [S, F, I] = T.a;
    for (let i = -x1; i <= x0; i++) for (let j = -s1; j <= s0; j++) {
      if (T.n >= MAX_STAMPS) return; const o = T.n++;
      S.setXYZW(o, ax + i * LX, as + j * LS, bx + i * LX, bs + j * LS); F.setXYZW(o, half, k, side, style); I.setXYZW(o, foam, lace, press, open);
    }
  }

  // Advance by dt, then draw the queued stamps. (cornerX, cornerS): water coordinates of the
  // window's low corner, (oldX, oldS) the same for the wide one. Leaves the renderer as it was.
  run(dt, cornerX, cornerS, oldX, oldS) {
    const r = this.r, prev = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; if (this.dirty) this._clear();
    this.origin.set(wrap(cornerX, MAP.LX), wrap(cornerS, MAP.LS));
    // the wave equation is only stable up to ~1/60 s at this texel size, so long frames take several steps
    const n = clamp(Math.ceil(dt * 60 - 0.05), 1, 3), u = this.step.uniforms; u.uDt.value = Math.min(dt / n, 1 / 58);
    for (let i = 0; i < n; i++) { u.uMap.value = this.texture; this.i ^= 1; r.setRenderTarget(this.rt[this.i]); r.render(this.sStep, this.cam); }
    if (this._load(this.ink)) r.render(this.sInk, this.cam);
    this.owed += dt; if (this.oldInk.n > MAX_STAMPS * 0.7 || ++this.tick % LATER === 0) {
      this.oldOrigin.set(wrap(oldX, OLD.LX), wrap(oldS, OLD.LS)); this.fade.uniforms.uDt.value = this.owed; this.owed = 0; this._load(this.oldInk); r.setRenderTarget(this.old); r.render(this.sOld, this.cam);
    }
    r.setRenderTarget(prev); r.autoClear = auto;
  }
  _load(T) { const n = T.g.instanceCount = T.n; T.n = 0; if (n) for (const b of T.a) b.needsUpdate = true; T.mesh.visible = n > 0; return n; }
  _clear() {
    const r = this.r, a = r.getClearAlpha(); r.getClearColor(CLEAR); r.setClearColor(0x000000, 0);
    for (const t of [...this.rt, this.old]) { r.setRenderTarget(t); r.clear(true, false, false); }
    r.setClearColor(CLEAR, a); this.dirty = false;
  }
}
const CLEAR = new THREE.Color(), wrap = (a, m) => a - Math.floor(a / m) * m;

// ---------------------------------------------------------------------------
// The sea bed round here, seen from straight above and fixed to the ground. Drawn again only when the rider has
// moved on a good way or new places come into reach, so a pixel of water can ask for all of it with one look.
//   R how shallow · G metres to the nearest rock, over 64 · B sand (1) or coral (0) · A deep water
class Chart {
  constructor(game) {
    this.game = game; const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, -1e5, 0)); this.rocks = v4(ROCKS); this.at = { x: NaN, z: 0, hash: 0, on: 0, from: null, dx: 0, dz: 0 };
    this.rt = new THREE.WebGLRenderTarget(CHART / BED, CHART / BED, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }); this.texture = this.rt.texture;
    this.u = { uP: { value: v4(8) }, uR: { value: v4(24) }, uG: { value: new THREE.Vector2() }, uNoise: { value: noiseTexture() } };
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: this.u, vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uNoise; uniform vec4 uP[8],uR[24]; uniform vec2 uG;
      void main(){ vec2 p=(vUv-0.5)*${CHART.toFixed(1)},g=(p+uG)/480.0; float n=texture(uNoise,g).r-0.5,m=texture(uNoise,g*4.0+0.3).r-0.5,dr=1e3,sh=0.0,deep=0.0,coral=0.0;
        for(int i=0;i<24;i++) dr=min(dr,length(p-uR[i].xy)-uR[i].z);
        for(int i=0;i<8;i++){ if(uP[i].z<0.0) continue; float d=length(p-uP[i].xy)/uP[i].z,k=uP[i].w; // 1 reef · 2 bank · 4 deep
          if(k<1.5){ float s=smoothstep(1.0,0.62,d+0.75*n+0.30*m); sh=max(sh,s*(0.78+0.22*smoothstep(0.1,-0.1,m))); coral=max(coral,s); }
          else if(k<2.5) sh=max(sh,0.86*smoothstep(1.0,0.55,d+0.5*n+0.12*m)); else deep=max(deep,smoothstep(1.0,0.5,d+0.3*n)); }
        float land=smoothstep(66.0,2.0,dr+44.0*n+22.0*m); sh=max(sh,land); o=vec4(sh,clamp(dr/64.0,0.0,1.0),1.0-0.85*coral*(1.0-0.6*land),deep*(1.0-sh)); }` });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(quad); this.cam = new THREE.Camera(); game.canvas?.addEventListener('webglcontextrestored', () => { this.at.x = NaN; });
  }
  // out: corner x, corner z (both in the travelling frame), 1 / size, 1 when there is anything on it
  update(out) {
    const g = this.game, w = g.world, A = this.at, drift = g.wave.drift; if (!w) return; const X = g.rider.x, Z = g.rider.p.z - drift; let hash = 7, n = 0;
    for (const p of w.near) if (p.dist < p.r + CHART * 0.62) hash = Math.imul(hash, 31) + (p.seed | 0) | 0;
    if (A.from) { A.x = A.from.X - A.dx; A.z = A.from.Z - A.dz; }   // behind the title the places keep pace with the surfer, and so does their chart
    if (hash !== A.hash || !(Math.hypot(X - A.x, Z - A.z) < 125)) { A.hash = hash; A.x = Math.round(X / BED) * BED; A.z = Math.round(Z / BED) * BED; this._draw(w, A); }   // whole pixels, so nothing shifts
    for (const p of w.land) { if (p.dist > 640 || n >= ROCKS) break; for (const q of p.rocks) if (n < ROCKS) this.rocks[n++].set(q.X, q.Z + drift, q.r, 0); } while (n < ROCKS) this.rocks[n++].z = -1e5;
    out.set(A.x - CHART / 2, A.z + drift - CHART / 2, 1 / CHART, A.on);
  }
  _draw(w, A) {
    const P = this.u.uP.value, R = this.u.uR.value, r = this.game.renderer; let n = 0, m = 0; A.from = null;
    for (const p of w.near) {
      if (p.dist > p.r + CHART * 0.62) continue; if (!A.from) { A.from = p; A.dx = p.X - A.x; A.dz = p.Z - A.z; }
      if (!p.land && n < 8) P[n++].set(p.X - A.x, p.Z - A.z, p.r, p.kind === 'reef' ? 1 : p.kind === 'bank' ? 2 : 4); if (p.land) for (const q of p.rocks) if (m < 24) R[m++].set(q.X - A.x, q.Z - A.z, q.r, 0);
    }
    A.on = n + m ? 1 : 0; while (n < 8) P[n++].z = -1e5; while (m < 24) R[m++].z = -1e5; if (!A.on) return;
    this.u.uG.value.set(wrap(A.x, 480), wrap(A.z, 480)); const prev = r.getRenderTarget(); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(prev);
  }
}

// ---------------------------------------------------------------------------
// How each line is drawn, by its distance from the rider's own: column step in metres, how many frames a drawing
// lasts, and the number of rows in each stretch of SEGS. The first two share their rows on the flats, and the rows of
// the second are among those of the first, so nothing on the water moves when the rider goes from one line to the next.
const SEGS = [[0, 3.4], [3.4, 6], [6, 11], [11, 16.5], [16.5, 20], [20, P]];
const LOD = [
  { step: 0.42, every: 1, rows: [18, 20, 40, 44, 20, 26], small: [16, 14, 26, 30, 14, 22] },
  { step: 0.95, every: 2, rows: [18, 10, 20, 22, 10, 26], small: [16, 7, 13, 15, 7, 22] },
  { step: 2.4, every: 2, rows: [9, 6, 11, 13, 6, 13], small: [6, 4, 9, 10, 4, 9] },
  { step: 5, every: 3, rows: [5, 4, 9, 10, 4, 7], small: [4, 3, 7, 8, 3, 5] },
];
const LINES = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5], lodOf = (o) => [0, 1, 2, 2, 3, 3][Math.abs(o)];
const NEXT = 4;                  // the neighbours of a line are asked about at every fourth column only: all they decide is where the flats between two lines lie

export class Ocean {
  constructor(game) {
    this.game = game; const high = this.high = game.quality.high; this._c = new Float64Array(ROWS * 2); this._S = newState(); this._ends = new Float64Array(KNOT * 2); this._range = [0, 0]; this._buildArc(); this._poly = [new Float64Array(16), new Float64Array(16)];
    this.lines = LINES.map((o) => this._line(o)); const own = this.own = this.lines[0]; this.frame = 0; this.lastK = NaN;
    // shared uniforms: any material can include WAVE_GLSL and spread these. They describe the line the rider is on.
    this.u = { uWave: { value: own.tex }, uX0: { value: 0 }, uStep: { value: own.step }, uC0: { value: own.mid }, uCols: { value: own.cols }, uWT: { value: 0 } };
    this.memory = new WaterMemory(game.renderer, high); this.chart = new Chart(game); this.scroll = 0; this.rand = rng(90210); this.lead = { x: 5, s: 2 };
    const val = (v) => ({ value: v }), v3 = () => val(new THREE.Vector3());
    this.v = { // private to the water shader
      uWave: val(own.tex), uStep: val(own.step), uC0: val(own.mid), uCols: val(own.cols), uOcArc: val(new THREE.Vector2(this.arcAt(U.BACK), this.arc)), // these change from line to line
      uOcDet: val(detailTexture()), uOcNoise: val(noiseTexture()), uOcBase: val(new THREE.Vector2()),
      uOcMap: val(null), uOcMapA: val(new THREE.Vector4()), uOcMapPx: val(new THREE.Vector2(1 / this.memory.w, 1 / this.memory.h)), uOcOld: val(this.memory.old.texture), uOcOldA: val(new THREE.Vector4()),
      uOcWide: val(new THREE.Vector3()), uOcFront: val(0), uOcChart: val(this.chart.texture), uOcChartA: val(new THREE.Vector4()), uOcRocks: val(this.chart.rocks),
      uOcRich: val(high ? 1 : 0), uOcTail: v3(), uOcNose: v3(), uOcHead: v3(), uOcBoardN: v3(), uOcRider: val(new THREE.Vector4()),
    };
    this.mat = this._material(false); this.matFar = this._material(true);
    for (const L of this.lines) { L.mesh = new THREE.Mesh(L.geo, Math.abs(L.o) < 2 ? this.mat : this.matFar); L.mesh.frustumCulled = false; L.mesh.onBeforeRender = () => this._dress(L); game.scene.add(L.mesh); }
    // log: x, s, stretch, side, how torn, half width and when, for each point · n: how many so far · i, j: how far each later stamping has got
    this.trail = { on: false, x: 0, s: 0, half: 0.2, open: 0, time: 0, log: new Float64Array(TRACK * 7), n: 0, i: 0, j: 0 }; this.vis = 1; this._listen(game.bus);
  }

  _line(o) {
    const q = LOD[lodOf(o)], step = q.step * (this.high ? 1 : 1.48), mid = Math.ceil(Math.asinh(REACH / A) * A / step), cols = mid * 2 + 1, data = new Float32Array(cols * ROWS * 4);
    const tex = new THREE.DataTexture(data, cols, ROWS, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    return { o, k: o, x0: 0, step, mid, cols, data, tex, every: q.every, a: 0, b: -1, shown: false, ...this._geometry(cols, this.high ? q.rows : q.small) };
  }
  // vertex = (column index, u, metres along the section). The first and last row hang down as a skirt, so no light shows between two lines.
  _geometry(nc, counts) {
    const rows = this._rows(counts), nr = rows.length, pos = new Float32Array(nr * nc * 3), idx = new Uint32Array((nc - 1) * (nr - 1) * 6); let n = 0;
    for (let c = 0; c < nc; c++) for (let r = 0; r < nr; r++) { pos[n++] = c; pos[n++] = rows[r]; pos[n++] = this.arcAt(rows[r]); }
    n = 0;
    for (let c = 0; c < nc - 1; c++) for (let r = 0; r < nr - 1; r++) {
      const a = c * nr + r, b = a + 1, d = a + nr, e = d + 1; idx[n++] = a; idx[n++] = b; idx[n++] = d; idx[n++] = b; idx[n++] = e; idx[n++] = d;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); return { geo, nr, strip: (nr - 1) * 6 };
  }
  _rows(counts) { // u of every row: dense on the face and round the lip, and even in metres on the flats
    const o = [-1]; SEGS.forEach(([a, b], j) => { const n = counts[j], flat = j === 0 || j === 5, s0 = this.arcAt(a), s1 = this.arcAt(b); for (let i = 0; i < n; i++) o.push(flat ? this._uOf(lerp(s0, s1, i / n)) : a + (b - a) * i / n); });
    o.push(P, P + 1); return o;
  }
  _uOf(s) { let a = 0, b = P; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (this.arcAt(m) < s) a = m; else b = m; } return (a + b) / 2; }

  // Metres along a reference section, zero in the trough. Everything that
  // floats uses this. On the face it is the mean of an open wall and a tube, so
  // water slows and bunches toward the lip of a wall and stretches in a barrel.
  _buildArc() {
    const n = this._arcN = Math.round(P / 0.05), T = this._arc = new Float32Array(n + 1), D = this._arcD = new Float32Array(n + 1), w = new Wave();
    let ho = 0.2, x = 20; w.breaks.set(0, [new Break(0, -400, { amp: 1, half: 400, H: 4.7, hollow: () => ho })]);
    const len = (u0, u1) => { let l = 0, a = w.point(x, u0, undefined, 0); for (let j = 1; j <= 4; j++) { const b = w.point(x, lerp(u0, u1, j / 4), undefined, 0); l += Math.hypot(b.y - a.y, b.z - a.z); a = b; } return l; };
    for (let i = 1; i <= n; i++) {
      const u0 = (i - 1) * 0.05, u1 = Math.min(i * 0.05, P - 1e-3); ho = 0.2; x = 20; const wall = len(u0, u1); ho = 1; x = -3; const tube = len(u0, u1);
      T[i] = T[i - 1] + lerp(wall, Math.sqrt(wall * tube), smooth(6, 8, u1) * smooth(20, 17, u1));
    }
    const z = T[Math.round(U.TROUGH / 0.05)]; for (let i = 0; i <= n; i++) T[i] -= z;
    for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1); D[i] = (T[b] - T[a]) / ((b - a) * 0.05); } this.arc = T[n] - T[0];   // from one line to the next
  }
  _lut(T, u) { const f = clamp(u, 0, P) / 0.05, i = Math.min(this._arcN - 1, Math.floor(f)); return T[i] + (T[i + 1] - T[i]) * (f - i); }
  arcAt(u) { return this._lut(this._arc, u); }
  colX(L, i) { return L.x0 + A * Math.sinh((i - L.mid) * L.step / A); }
  colOf(L, x) { return Math.asinh((x - L.x0) / A) * A / L.step + L.mid; }
  // the water's own coordinate at u on line k: it travels with the foam
  _s(u, k = this.game.wave.k) { return this.arcAt(u) + k * this.arc - this.scroll; }

  // real metres per map metre at (x,u) on the rider's line, from the columns already evaluated this tick
  _stretch(x, u) {
    const L = this.own, c = clamp(Math.round(this.colOf(L, x)), L.a, L.b), i = clamp(Math.floor(u), 0, P - 1);
    const D = L.data, w = L.cols * 4, k = (i * L.cols + c) * 4, f = u - i, g = 1 - f;
    const d0 = -g * g / 2, d1 = (3 * f * f - 4 * f) / 2, d2 = (-3 * f * f + 2 * f + 1) / 2, d3 = f * f / 2; // B-spline derivative weights
    const dz = d0 * D[k] + d1 * D[k + w] + d2 * D[k + 2 * w] + d3 * D[k + 3 * w], dy = d0 * D[k + 1] + d1 * D[k + w + 1] + d2 * D[k + 2 * w + 1] + d3 * D[k + 3 * w + 1];
    return clamp(Math.hypot(dy, dz) / Math.max(0.1, this._lut(this._arcD, u)), 0.25, 5);
  }

  // Paint foam on the water. x ground metres, u section coordinate, radius in
  // metres, amount 0..1. Safe to call from anywhere, any number of times.
  stamp(x, u, radius = 0.4, amount = 1) { this._blob(x, u, radius, amount, amount * 0.55, amount * 1.1); }
  _blob(x, u, r, foam, lace, press) { const s = this._s(u); this.memory.push(x, s, x, s, r, this._stretch(x, u), 1, 2, foam, lace, press); }

  // a torn finger of foam: from r0 to r1 metres out from (x,u) at angle a (0 toward +x, + up the face)
  _finger(x, u, a, r0, r1, half, foam, lace, press) {
    const k = this._stretch(x, u), s = this._s(u), c = Math.cos(a), n = Math.sin(a) / k;
    this.memory.push(x + c * r0, s + n * r0, x + c * r1, s + n * r1, half, k, 1, 2, foam, lace, press);
  }

  _listen(bus) {
    const R = this.rand, r = this.game.rider, ring = 6.283, way = (a) => (r.side > 0 ? a : Math.PI - a);   // angles below are along the ride
    // touch down: the water is punched, and jumps outward in fingers
    bus.on('land', (e) => {
      const k = sat(0.25 + e.peak * 0.17), n = 16 + Math.round(14 * k); this._blob(r.x, r.u, 0.6 + 0.6 * k, 0.95, 0.95, -4.5 * k);
      for (let i = 0; i < n; i++) {
        const a = (i + 1.6 * R()) / n * ring, d = (0.45 + 0.45 * R()) * (0.6 + k), out = 0.12 + 0.55 * R() * R() * (0.5 + k);
        this._finger(r.x - 0.2 * r.side, r.u, a, d, d + out, 0.06 + 0.16 * R() * (0.4 + k), 0.55 + 0.55 * R(), 0.8, -0.3);
      }
      this.trail.on = false;
    });
    // off the top: a fan thrown up the face and over the lip
    bus.on('snap', (e) => {
      const k = 0.4 + 0.6 * e.power, n = 8 + Math.round(12 * k);
      for (let i = 0; i < n; i++) { const d = 0.2 + 0.4 * R(); this._finger(r.x - 0.35 * r.side, r.u, way(1.9 - 1.5 * (i + R()) / n), d, d + (0.5 + 1.5 * R()) * k, 0.07 + 0.17 * R() * k, 0.75 + 0.45 * R(), 0.85, -0.3); }
    });
    bus.on('launch', () => {
      for (let i = 0; i < 7; i++) this._finger(r.x - (0.35 + 0.9 * R()) * r.side, r.u - 0.3, way(1.2 + 0.8 * R()), 0, 0.4 + 0.7 * R(), 0.07 + 0.14 * R(), 0.9, 0.7, 0.2);
    });
    bus.on('wipeout', () => {
      const u = clamp(r.u || U.MID, U.TROUGH, U.LIP); this._blob(r.x, u, 1.5, 1.0, 1, -5);
      for (let i = 0; i < 30; i++) { const d = R() * 0.9; this._finger(r.x, u, R() * ring, d, d + 0.6 + 1.5 * R(), 0.12 + 0.3 * R(), 1.1, 0.95, -0.5); }
    });
    bus.on('resurface', () => {
      for (let i = 0; i < 12; i++) this._finger(r.x - 0.3, r.u, R() * ring, 0.1, 0.5 + 0.9 * R(), 0.1 + 0.2 * R(), 0.95, 0.8, -0.5);
    });
  }

  // The line the board leaves: one capsule per tick from the last point to this
  // one, in water coordinates, so it is continuous at any speed.
  _wake(dt) {
    const r = this.game.rider, t = this.trail, R = this.rand, ride = r.mode === 'ride', N = r.s.n;
    // On a wall the rail draws a clean line, and a hard turn there is all about that line. On flat water, seen from behind, the same
    // line is the edge of a sheet of paper: out there, away from the wave and with no slope under the board, the mark is torn instead
    const wave = Math.max(r.pocket, smooth(0.35, 0.8, this.game.dir.with)) * (1 - this.game.cam.sea), wall = Math.max(wave, ride ? smooth(0.2, 0.5, Math.hypot(N.x, N.z) / Math.max(0.1, N.y)) : 0);
    t.open += (1 - wall - t.open) * Math.min(1, dt * 5); if (!(t.open > 0.004)) t.open = 0; t.time += dt; this._spread(t);
    if (!ride) { t.on = false; return; }
    const k = this._stretch(r.x, r.u), hard = smooth(0.12, 0.75, r.spray), torn = t.open * hard, dir = Math.sign(r.carve) || 1, sp = smooth(7, 14, r.speed), n = Math.sin(r.th), c = Math.cos(r.th) * r.side;
    // the tail leaves the mark; a buried rail drags it toward the inside of the turn, but what it throws in the open lands on the outside
    const back = lerp(0.72, 0.35, hard), inside = lerp(0.10, -0.15, t.open) * hard * dir; const x = r.x - c * back - n * inside, s = this._s(r.u, r.k) - (n * back - c * inside) / k;
    if (!Number.isFinite(t.half)) t.half = 0.2; const joined = t.on && Math.hypot(x - t.x, (s - t.s) * k) < 2.5;
    if (joined) {
      t.half += (lerp(0.21 + 0.05 * sp, 0.62 + 0.42 * r.spray, hard) - t.half) * Math.min(1, dt * 7); const foam = lerp(0.62 + 0.25 * sp, 1.2, hard);
      // capsules overlap: pressure is per second of contact, foam is not
      this.memory.push(t.x, t.s, x, s, t.half * (1 - 0.35 * torn), k, -dir, hard, foam, foam * 0.8, lerp(34, 56, hard) * dt * sp * (0.75 + 0.25 * r.load), t.open);
      if (hard > 0.3) for (let i = 0; i < 2; i++) { // gobs flung clear of the track
        if (R() > hard * 60 * dt) continue; const d = t.half * (0.8 + 1.6 * R() * R()), j = R(), gx = lerp(t.x, x, j), gs = lerp(t.s, s, j), ox = n * dir, os = -c * dir / k;
        this.memory.push(gx + ox * d, gs + os * d, gx + ox * (d + 0.12), gs + os * (d + 0.12), 0.04 + 0.08 * R(), k, 1, 2, 0.55, 0.62, -0.25);
      }
    }
    t.on = true; t.x = x; t.s = s;
    const L = t.log, o = (t.n + TRACK - 1) % TRACK * 7; if (joined && Math.hypot(x - L[o], (s - L[o + 1]) * k) < 0.14) return;
    const q = t.n++ % TRACK * 7; L[q] = x; L[q + 1] = s; L[q + 2] = k; L[q + 3] = -dir; L[q + 4] = joined ? torn : 0; L[q + 5] = t.half; L[q + 6] = t.time;
  }
  // A torn mark goes on opening after the board has left: a moment later the same track is stamped again, wider and thinner, and then once more
  _spread(t) { t.i = this._again(t, t.i, 0.12, 1.0, 1.15, 0.92); t.j = this._again(t, t.j, 0.42, 1.65, 0.65, 0.80); }
  _again(t, i, lag, wide, foam, lace) {
    const L = t.log; i = Math.max(i, t.n - TRACK, 0);
    for (; i + 1 < t.n; i++) {
      const a = i % TRACK * 7, b = (i + 1) % TRACK * 7, w = L[b + 4]; if (t.time - L[b + 6] < lag) break;
      if (w > 0.1) this.memory.push(L[a], L[a + 1], L[b], L[b + 1], L[b + 5] * wide, L[b + 2], L[b + 3], 1, foam * w, lace * w, 0, 1);
    }
    return i;
  }

  // foam a wave sheds by itself: drips off the lip, and the churn where it lands
  _shed(dt) {
    const w = this.game.wave, R = this.rand, rate = Math.min(4, dt * 60), L = w.breaks.get(w.k), x0 = this.u.uX0.value; if (!L) return;
    for (const B of L) for (let m = -1; m < 2; m += 2) {
      const px = B.curl(m); if (B.amp < 0.7 || Math.abs(px - x0) > 34) continue; const throws = smooth(0.12, 0.62, w.hollow(px + 3 * m)), way = (a) => (m > 0 ? a : Math.PI - a);
      for (let i = 0; i < 3; i++) {
        if (R() < 0.7 * rate) { // mostly near the curl, running down the face from the lip
          const d = 1 + 17 * R() * R(), near = smooth(19, 3, d); this._finger(px + d * m, 12.5, way(-1.57 + 0.7 * (R() - 0.5)), 0.2 * R(), 0.2 + (0.25 + 0.9 * R()) * near, 0.03 + 0.10 * R() * near, 0.75 * near + 0.1, 0.6 * near, -0.02);
        }
        if (R() < 0.9 * rate) {
          const d = -8 + 9.5 * R(), reach = smooth(3, -7, d);
          if (throws > 0.4) this._blob(px + d * m, 3.6 + 1.7 * R(), 0.35 + 0.6 * R(), 1.2, 1, -1.4);
          else this._blob(px + (d + 1.5) * m, lerp(12, lerp(11, 6.5, reach), R()), 0.25 + 0.5 * R(), 0.9 * reach + 0.25, 0.85, -0.8);
        }
      }
    }
  }

  // what the shader needs to draw the rider's shadow and reflection: two capsules
  _surfer(dt) {
    const r = this.game.rider, v = this.v, f = r.fwd, n = r.up, p = r.p, h = 1.42 - 0.5 * r.compress; this.vis += ((r.mode === 'under' ? 0 : 1) - this.vis) * clamp(dt * 8, 0, 1);
    const nz = n.z * 0.7, ny = lerp(n.y, 1, 0.45), l = h / (Math.hypot(n.x, ny, nz) || 1); // surfers stand more upright than their board
    v.uOcTail.value.set(p.x - f.x * 0.88, p.y - f.y * 0.88, p.z - f.z * 0.88); v.uOcNose.value.set(p.x + f.x * 0.92, p.y + f.y * 0.92, p.z + f.z * 0.92);
    v.uOcHead.value.set(p.x + n.x * l, p.y + ny * l, p.z + nz * l); v.uOcRider.value.set(p.x, p.y, p.z, this.vis); v.uOcBoardN.value.copy(n);
  }

  // Which stretch of x can the lens see between z0 and z1? The view from above is a wedge; clip a long strip with it.
  _seen(z0, z1) {
    const c = this._eye; let P0 = this._poly[0], P1 = this._poly[1], n = 4; if (!c.on) return c.span; P0[0] = c.x - 2200; P0[1] = z0; P0[2] = c.x + 2200; P0[3] = z0; P0[4] = c.x + 2200; P0[5] = z1; P0[6] = c.x - 2200; P0[7] = z1;
    for (let e = 0; e < 2; e++) {
      const nx = e ? c.rx : c.lx, nz = e ? c.rz : c.lz; let m = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = P0[i * 2], az = P0[i * 2 + 1], bx = P0[j * 2], bz = P0[j * 2 + 1], da = (ax - c.x) * nx + (az - c.z) * nz, db = (bx - c.x) * nx + (bz - c.z) * nz;
        if (da >= 0) { P1[m * 2] = ax; P1[m * 2 + 1] = az; m++; } if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); P1[m * 2] = ax + (bx - ax) * t; P1[m * 2 + 1] = az + (bz - az) * t; m++; }
      }
      n = m; if (!n) return null; const t = P0; P0 = P1; P1 = t;
    }
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { lo = Math.min(lo, P0[i * 2]); hi = Math.max(hi, P0[i * 2]); } c.seen[0] = lo; c.seen[1] = hi; return c.seen;
  }
  _look() {
    const cam = this.game.camera, e = cam.matrixWorld.elements, c = this._eye || (this._eye = { on: true, x: 0, z: 0, lx: 0, lz: 0, rx: 0, rz: 0, span: [-1e9, 1e9], seen: [0, 0] });
    let fx = -e[8], fz = -e[10]; const l = Math.hypot(fx, fz) || 1, tv = Math.tan(cam.fov * Math.PI / 360), half = Math.atan(tv * cam.aspect * Math.hypot(1, tv) / Math.max(0.3, l)) + 0.10; fx /= l; fz /= l; c.on = half < 1.45;
    c.x = cam.position.x - fx * 5; c.z = cam.position.z - fz * 5; const s = Math.sin(half), k = Math.cos(half);   // inward normals of the two sides of the view
    c.lx = fx * s - fz * k; c.lz = fz * s + fx * k; c.rx = fx * s + fz * k; c.rz = fz * s - fx * k;
  }
  // refresh the section of every column from a to b from the physics wave. The same numbers as wave.column(), for a third of the questions.
  _columns(L, a, b) {
    const w = this.game.wave, D = L.data, C = this._c, S = this._S, E = this._ends, row = L.cols * 4, k = L.k; L.a = a; L.b = b; L.x0 = this.u.uX0.value; let at = -1;
    for (let c = a; c <= b; c++) {
      const g = Math.floor(c / NEXT), f = c / NEXT - g, x = this.colX(L, c), m = c * 4 + 3;
      if (g !== at) { if (g === at + 1 && at >= 0) E.copyWithin(0, KNOT); else w.knot(this.colX(L, g * NEXT), k, E, 0); w.knot(this.colX(L, (g + 1) * NEXT), k, E, KNOT); at = g; }
      w.drawn(x, k, C, S, E, 0, f);
      for (let i = 0, q = c * 4; i < ROWS; i++, q += row) { D[q] = C[i * 2]; D[q + 1] = C[i * 2 + 1]; D[q + 2] = x; }
      D[m] = S.H; D[m + row] = S.ho; D[m + 2 * row] = S.d; D[m + 3 * row] = S.cov; D[m + 4 * row] = S.side; D[m + 5 * row] = Math.min(300, lerp(Math.min(E[8], 300), Math.min(E[KNOT + 8], 300), f)); D[m + 6 * row] = lerp(E[9], E[KNOT + 9], f);
    }
    this._send(L);
  }
  // only the columns that changed go to the graphics card, in one piece (three.js would send them row by row)
  _send(L) {
    const r = this.game.renderer, s = r.state, gl = r.getContext(), t = r.properties.get(L.tex).__webglTexture; if (!t) { L.tex.needsUpdate = true; return; }
    s.activeTexture(gl.TEXTURE0); s.bindTexture(gl.TEXTURE_2D, t); s.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); s.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); s.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); s.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    s.pixelStorei(gl.UNPACK_ROW_LENGTH, L.cols); s.pixelStorei(gl.UNPACK_SKIP_PIXELS, L.a); s.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    s.texSubImage2D(gl.TEXTURE_2D, 0, L.a, 0, L.b - L.a + 1, ROWS, gl.RGBA, gl.FLOAT, L.data); s.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); s.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  }
  // which columns can be seen, with one to spare on either side for the normals -> _range
  _span(L, see) {
    const R = this._range; L.shown = false; if (!see) return true; const a = clamp(Math.floor(this.colOf(L, see[0])) - 1, 0, L.cols - 2), b = clamp(Math.ceil(this.colOf(L, see[1])) + 1, 1, L.cols - 1); if (b <= a) return true;
    L.shown = true; L.geo.setDrawRange(a * L.strip, (b - a) * L.strip); R[0] = Math.max(0, a - 1); R[1] = Math.min(L.cols - 1, b + 1); return true;
  }
  _lines() {
    const w = this.game.wave, X0 = this.u.uX0.value, moved = w.k !== this.lastK, cz = this.game.camera.position.z; this.lastK = w.k; this.frame++; this._look();
    for (let i = 0; i < this.lines.length; i++) {
      const L = this.lines[i], own = L.o === 0, R = this._range; L.k = w.k + L.o; const zc = L.k * GAP, see = this._seen(zc - GAP * 0.72, zc + GAP * 0.72);
      if (!moved && !own && (this.frame + i) % L.every && this._span(L, see) && (!L.shown || (R[0] >= L.a && R[1] <= L.b))) continue;   // a drawing lasts a few frames, unless the lens turns past its edge
      L.x0 = X0; this._span(L, see); let a = R[0], b = R[1]; if (!L.shown && !own) { L.a = 1; L.b = -1; continue; }
      if (own) { const n = Math.ceil(this.colOf(L, X0 + 64)), m = 2 * L.mid - n; a = L.shown ? Math.min(a, m) : m; b = L.shown ? Math.max(b, n) : n; }   // particles and the wake read the water round the rider even when nobody looks
      else { a = Math.max(0, a - 3); b = Math.min(L.cols - 1, b + 3); }
      this._columns(L, a, b);
    }
    for (const L of this.lines) { L.mesh.visible = L.shown; L.mesh.renderOrder = 0.01 + 1e-4 * Math.abs(L.k * GAP - cz); }   // nearest first, so what it hides is never shaded
  }
  // hand one line to the shader, just before it is drawn
  _dress(L) {
    const v = this.v, { LX, LS } = MAP, X0 = this.u.uX0.value, s = L.k * this.arc; v.uWave.value = L.tex; v.uStep.value = L.step; v.uC0.value = L.mid; v.uCols.value = L.cols;
    const bx = Math.floor(X0 / TILE) * TILE, bs = wrap(this.scroll - s, TILE); v.uOcBase.value.set(bx, bs); v.uOcWide.value.set(wrap(bx, WIDE), wrap(bs - this.scroll + s, WIDE), wrap(this.game.wave.drift, TILE));
    v.uOcMapA.value.set(wrap(X0 / LX, 1), wrap((s - this.scroll) / LS, 1), (X0 - this.cx) / LX, s - this.cs); v.uOcOldA.value.set(wrap(X0 / OLD.LX, 1), wrap((s - this.scroll) / OLD.LS, 1), (X0 - this.ox) / OLD.LX, (s - this.os) / OLD.LS);
    const cam = this.game.camera, off = Math.abs(cam.position.z - L.k * GAP) - GAP * 0.72; v.uOcFront.value = off > 1 ? 1 - cam.near / (0.5 * off) : 0;   // the least depth it can have, with room for the corners of a wide lens
    L.mesh.material.uniformsNeedUpdate = true;
  }

  setLite(on) { if (this.high) this.v.uOcRich.value = on ? 0 : 1; }   // drops the second bubble layer and the rider's mirror image

  update(dt) {
    const w = this.game.wave, r = this.game.rider, { LX, LS } = MAP, f = this.lead;
    this.u.uX0.value = r.x; this.u.uWT.value = w.t; this._lines(); this._surfer(dt);
    // the window the water remembers reaches further back than forward, whichever way that is
    const h = Math.hypot(r.vel.x, r.vel.z) || 1, k = 1 - Math.exp(-1.6 * dt); f.x += (5 * r.vel.x / h - f.x) * k; f.s += (3 * r.vel.z / h - f.s) * k;
    const s = this.arcAt(r.u) + r.k * this.arc; this.cx = r.x - LX / 2 - f.x; this.cs = s - LS / 2 - f.s;
    this.ox = r.x - OLD.LX / 2 - 2.4 * f.x; this.os = s - OLD.LS / 2 - 2.4 * f.s;
    if (dt > 0) { this.scroll += w.flow * dt; this._wake(dt); this._shed(dt); this.memory.run(dt, this.cx, this.cs - this.scroll, this.ox, this.os - this.scroll); }
    this.v.uOcMap.value = this.memory.texture; this.chart.update(this.v.uOcChartA.value);
  }

  _material(far) {
    const high = this.high && !far, LXI = (1 / MAP.LX).toFixed(9), LSI = (1 / MAP.LS).toFixed(9), LXO = (1 / OLD.LX).toFixed(9), LSO = (1 / OLD.LS).toFixed(9), W = (nx, ny) => `(vec2(${nx.toFixed(1)},${ny.toFixed(1)})/${WIDE.toFixed(1)})`, S = (nx, ny) => `(vec2(${nx.toFixed(1)},${ny.toFixed(1)})/${TILE.toFixed(1)})`; // repeats per TILE metres -> uv scale
    return new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.FrontSide, alphaToCoverage: high, defines: { FLOW: this.game.wave.flow.toFixed(2), ...(far ? { OC_FAR: 1 } : {}) }, uniforms: { ...ENV.u, ...this.game.env.islands.u, ...this.u, ...this.v },
      vertexShader: WAVE_GLSL + /* glsl */`
      uniform sampler2D uOcNoise; uniform vec2 uOcBase; uniform float uTime;
      out vec3 vP,vN; out vec4 vQ,vM,vW,vZc; out vec2 vWas;
      float ocLump(vec2 q){ return textureLod(uOcNoise,q*${S(46, 38)}+vec2(0.0,uTime*0.02),3.0).r-0.42+0.5*(textureLod(uOcNoise,q*${S(118, 96)}-vec2(uTime*0.05,0.0),3.5).r-0.5); }
      void main(){
        int c=int(position.x+0.5); float u=clamp(position.y,0.0,24.0),s=position.z,skirt=abs(position.y-u); vec3 p,tu,pa,pb,t; waveColEval(c,u,p,tu); waveColEval(c+1,u,pb,t);
        waveColEval(c-1,u,pa,t); vec3 n=-normalize(cross(pb-pa,tu)); vec4 m=waveMeta(c); float d=m.z;
        float thr=smoothstep(0.12,0.62,m.y); // 1 where this stretch of wave throws, 0 where it crumbles
        float lipAct=smoothstep(mix(20.0,24.0,thr),mix(4.0,6.0,thr),d);
        float front=mix(12.8,5.0,smoothstep(3.0,-9.0,d)); float soft=smoothstep(3.5,-1.0,d)*smoothstep(front-0.5,front+1.2,u)*smoothstep(19.0,17.2,u);
        float hard=smoothstep(-13.0,-19.0,d)*smoothstep(4.2,6.0,u)*smoothstep(19.5,17.5,u); float pile=mix(soft,hard,thr);
        float impact=thr*smoothstep(1.8,-2.0,d)*smoothstep(1.9,3.7,u)*smoothstep(6.0,5.2,u);
        float x=p.x-uOcBase.x; vec2 qp=vec2(x,s+uTime*0.9);
        // lumps only where nobody surfs: d<1 on a crumbling face, behind the tube, and outside the curtain
        float lump=0.5; float amp=mix(soft*smoothstep(1.0,-6.0,d),hard,thr)*1.05+impact*smoothstep(5.2,4.6,u)*1.05;
        if(amp>0.001){
          float h=ocLump(qp),e=0.35; lump=h+0.45; vec3 X=normalize(vec3(1,0,0)-n*n.x),T=cross(X,n); vec2 g=vec2(ocLump(qp+vec2(e,0.0))-h,ocLump(qp+vec2(0.0,e))-h)/e;
          p+=n*amp*(h+0.12); n=normalize(n-amp*(X*g.x+T*g.y));
        }
        // the spline rounds the falling edge off half a metre above the water: carry it through the surface
        float edge=thr*smoothstep(13.4,15.0,u)*smoothstep(16.8,15.0,u); p.y-=edge*thr*0.24*m.x*smoothstep(1.6,-0.6,d)*smoothstep(-16.0,-13.0,d);
        // the lip trembles before it goes
        float tip=smoothstep(12.0,13.4,u)*smoothstep(16.6,14.6,u);
        if(tip*lipAct>0.0){
          float a=textureLod(uOcNoise,vec2(x,uWT*5.0)*${S(70, 40)},3.0).r-0.5,b=textureLod(uOcNoise,vec2(x+31.0,uWT*7.0)*${S(212, 60)},3.0).b-0.5,k=tip*lipAct*smoothstep(-1.0,3.0,d);
          p.y+=k*mix(0.10,0.42,thr*smoothstep(12.0,3.0,d))*(a+0.6*b); p.z+=k*0.22*b;
        }
        p.y-=0.7*skirt;
        // what the last wave through here did to this water: how far inside its white water this spot was, and how many seconds ago
        vec2 last=u<12.0?vec2(texelFetch(uWave,ivec2(c,5),0).w,texelFetch(uWave,ivec2(c,6),0).w):vec2(min(d,300.0),texelFetch(uWave,ivec2(c,16),0).x); last.y=max(p.z-last.y,0.0)/FLOW; vWas=vec2(last.x+4.6*last.y,last.y);
        // crest z, and where the rim of the lip sits in u (it slides as the lip falls)
        vP=p; vN=n; vQ=vec4(x,s-uOcBase.y,s,u); vM=m; vW=vec4(pile,lipAct,thr,impact);
        vZc=vec4(texelFetch(uWave,ivec2(c,16),0).x,14.0+thr*(1.0-0.85*smoothstep(0.0,3.4,d)),lump,waveSide(c));
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(p-cameraPosition),1.0); }`,
      fragmentShader: SKY_GLSL + ISLAND_GLSL + /* glsl */`
      in vec3 vP,vN; in vec4 vQ,vM,vW,vZc; in vec2 vWas; out vec4 o; uniform float uWT,uX0,uOcFront; uniform vec2 uOcArc; uniform vec3 uOcWide;
      uniform sampler2D uOcDet,uOcNoise,uOcMap,uOcOld,uOcChart; uniform vec4 uOcMapA,uOcOldA,uOcChartA,uOcRider,uOcRocks[${ROCKS}]; uniform vec2 uOcMapPx; uniform float uOcRich; uniform vec3 uOcTail,uOcNose,uOcHead,uOcBoardN;
      #define SAT(x) clamp(x,0.0,1.0)

      // light that has travelled through water: t 0 = metres of it, 1 = a thin sheet
      vec3 ocBody(float t,float phase){
        vec3 c=mix(uDeep*0.60,uDeep,smoothstep(0.0,0.20,t)); c=mix(c,uWater,smoothstep(0.12,0.66,t)); c=mix(c,uLit*(0.70+0.70*phase),smoothstep(0.45,1.05,t)*(0.35+0.55*phase));
        return c+uSunCol*uLit*0.16*phase*smoothstep(0.78,1.10,t); }
      // sky in a mirror that rolls off instead of clipping
      vec3 ocSky(vec3 r,float rough){ r.y=abs(r.y)+rough; vec3 c=skyBase(normalize(r)); float m=max(c.r,max(c.g,c.b)); return c/(1.0+0.42*max(m-0.75,0.0)); }
      // nearest approach of a ray to a segment, as a soft 0..1 hit (after iq)
      float ocRayCap(vec3 ro,vec3 rd,vec3 a,vec3 b,float r,float soft){
        vec3 ba=b-a,oa=ro-a; float od=dot(oa,rd),db=dot(rd,ba),bb=dot(ba,ba),ob=dot(oa,ba); vec2 h=vec2(-od*bb+db*ob,ob-od*db)/max(bb-db*db,1e-4);
        float front=smoothstep(-0.35,0.25,h.x); if(front<=0.0) return 0.0; vec3 to=a+ba*SAT(h.y)-ro; float t=max(dot(to,rd),0.02); return front*smoothstep(r+soft*t,r-soft*t*0.6,length(to-rd*t)); }

      // the sea as the sky dome paints it past the end of these meshes (env.js, DOME_FS): out there both have to agree
      vec3 ocBeyond(vec3 d,float l){
        if(d.y>=0.0) return skyBase(d); float k=exp(-max(l-420.0,0.0)*0.0014),g=max(dot(normalize(vec3(d.x,0.0,d.z)),normalize(vec3(uSunDir.x,0.0,uSunDir.z))),0.0);
        vec3 w=mix(mix(uDeep,uWater,0.45)*(0.35+0.65*uAmb),skyBase(vec3(d.x,mix(0.04,0.20,k),d.z)),mix(0.80,0.52,k))+uSunCol*0.10*pow(g,260.0);
        return w*(1.0+(textureLod(uOcNoise,(uCam.xz+d.xz*l)*vec2(0.021,0.034)+vec2(0.0,uTime*0.004),2.0).b-0.5)*1.5*exp(-l*0.0011)); }

      void main(){
        // Far water seen exactly edge-on is slivers with no area: their depth may come out as no number at all, which some rasters
        // let pass in front of everything (short bright dashes on the wall of the tube). Asked this way round, "no number" goes too
        if(!(gl_FragCoord.z>=uOcFront)) discard;
        float u=vQ.w,s=vQ.z,H=max(vM.x,0.5),d=vM.z,cover=vM.w,pile=vW.x,lipAct=vW.y,thr=vW.z,impact=vW.w,zc=vZc.x; vec2 q=vQ.xy; vec3 I=vP-uCam;
        float dist=length(I); I/=dist; vec3 V=-I;
        vec2 qx=dFdx(q),qy=dFdy(q); // explicit gradients, so a texture nobody needs here can be skipped without breaking mipmaps
        #define NOI(uv,k) textureGrad(uOcNoise,(uv)*k,qx*k,qy*k)
        #define DET(uv,k) textureGrad(uOcDet,(uv)*k,qx*k,qy*k)
        // Fetches every pixel makes: plain texture() has the same derivatives here and is far cheaper than explicit gradients
        #define DEX(uv,k) texture(uOcDet,(uv)*k)
        // up here, before anything can branch or discard, the derivatives are always sound.
        // wide: what changes over hundreds of metres. r wind, b how much old foam lies about
        vec4 wide=texture(uOcNoise,(q+uOcWide.xy+uTime*vec2(-0.7,0.25))*${W(5, 7)}),big=texture(uOcNoise,q*${S(9, 13)}); vec2 bend=7.0*(wide.rb-0.5); // bent a little, no pattern shows how often it repeats
        vec4 a=DEX(q+bend+uTime*vec2(0.14,-0.07),${S(22, 30)}),r=DEX(q+vec2(1.4,0.0),${S(62, 7)}),c=DEX(q.yx+bend-uTime*vec2(0.10,0.16),${S(7, 5)});
        #ifdef OC_FAR
        vec4 b=vec4(0.0); // ripples this small have long averaged out
        #else
        vec4 b=DEX(q.yx+uTime*vec2(-0.06,0.05),${S(76, 92)});
        #endif
        // at silhouettes lean the normal back toward the eye instead of flipping it
        vec3 n0=normalize(vN); float nv0=dot(n0,V); if(nv0<0.03) n0=normalize(n0+V*(0.03-nv0));
        vec3 X=normalize(vec3(1,0,0)-n0*n0.x),T=cross(X,n0);
        float face=smoothstep(5.2,7.4,u)*smoothstep(16.0,13.6,u),far=smoothstep(12.0,130.0,dist),hN=SAT(vP.y/H),amb=0.35+0.65*uAmb;

        // ---- the lip. The thrown sheet is torn at its leading edge, both sides by the same rule
        float sheet=thr*smoothstep(9.0,3.5,d)*smoothstep(-15.0,-12.5,d),aM=abs(u-vZc.y)*mix(0.34,2.35,sheet),cut=0.0,al=1.0; vec2 fn=vec2(0.5),st=vec2(0.4);
        float wAM=fwidth(aM);
        if(lipAct>0.001&&u>9.5){
          fn=textureLod(uOcNoise,vec2(q.x,uWT*2.2)*${S(52, 30)},1.0+far*4.0).rb;
          st=textureGrad(uOcNoise,vec2(q.x,aM-uWT*7.0)*${S(66, 9)},vec2(qx.x,dist*0.002)*${S(66, 9)},vec2(qy.x,0.0)*${S(66, 9)}).rb;
          float torn=smoothstep(0.35,0.95,sheet)*smoothstep(-0.5,1.5,d);
          if(torn>0.0){ // the outer skin is torn back further, so no sliver of it hangs in the opening
            cut=torn*(0.08+1.15*SAT(fn.x-0.30)+0.60*(st.x-0.3)); float w=max(wAM*1.2,0.012); al=smoothstep(-w,w,aM*(u>vZc.y?0.5:1.0)-cut); if(al<0.02) discard;
          }
        }

        // ---- wind: glassy lanes, and paws of it that ruffle the open water. The face of a wave keeps its own weather
        float flats=smoothstep(4.6,1.6,u)+smoothstep(18.0,20.6,u),gust=smoothstep(0.34,0.68,wide.r+0.30*(big.b-0.5)),ruff=mix(1.0,mix(0.50,1.34,gust),flats);

        // ---- shape: slow swell, ripples, and the ribs of a stretching face
        float calm=mix(1.0,0.55,face)*ruff,comb=mix(1.0,mix(0.05,0.85,smoothstep(0.36,0.66,big.b)),smoothstep(22.0,70.0,dist))*mix(1.0,0.5,smoothstep(60.0,160.0,dist)); // a whole wall of even ribs is a comb: from afar they stand in groups
        vec2 g=a.xy*vec2(0.036,0.050)*calm+b.yx*vec2(0.020,0.022)*calm*mix(1.0,1.5,far)+c.yx*vec2(0.020,0.030)*calm*far+vec2(r.x,r.y*0.11)*mix(0.018,0.062,face*(1.0-0.75*sheet*smoothstep(12.0,13.5,u)))*comb;

        // ---- the water's memory
        vec4 M=vec4(0.0); vec2 mg=vec2(0.0),fg=vec2(0.0),mp=vec2((vP.x-uX0)*${LXI},s*${LSI}),win=mp+vec2(uOcMapA.z,uOcMapA.w*${LSI});
        #ifndef OC_FAR
        if(win.x>0.0&&win.x<1.0&&win.y>0.0&&win.y<1.0){
          vec2 mu=mp+uOcMapA.xy,e=uOcMapPx,k=vec2(${LXI},${LSI})/(2.0*e); M=textureLod(uOcMap,mu,0.0)*smoothstep(0.0,0.04,win.y)*smoothstep(1.0,0.96,win.y)*smoothstep(0.0,0.04,win.x)*smoothstep(1.0,0.96,win.x); // memory runs out softly
          vec2 gx=textureLod(uOcMap,mu+vec2(e.x,0.0),0.0).rb-textureLod(uOcMap,mu-vec2(e.x,0.0),0.0).rb;
          vec2 gy=textureLod(uOcMap,mu+vec2(0.0,e.y),0.0).rb-textureLod(uOcMap,mu-vec2(0.0,e.y),0.0).rb;
          mg=vec2(gx.y,gy.y)*k; fg=vec2(gx.x,gy.x)*k; mg/=1.0+0.9*length(mg);
        }
        #endif
        #ifndef OC_FAR
        // past the edge of that, the wide map
        vec2 om=vec2((vP.x-uX0)*${LXO},s*${LSO}),ow=om+uOcOldA.zw; vec2 ed=smoothstep(vec2(0.0),vec2(0.08),ow)*smoothstep(vec2(1.0),vec2(0.92),ow),ef=smoothstep(vec2(0.0),vec2(0.04),win)*smoothstep(vec2(1.0),vec2(0.96),win); float past=(1.0-ef.x*ef.y)*ed.x*ed.y;
        if(past>0.0){ vec2 k=vec2(${LXO},${LSO}); M.rg+=textureGrad(uOcOld,om+uOcOldA.xy,qx*k,qy*k).rg*past; }
        #endif
        g+=mg*0.85; vec3 n=normalize(n0-X*g.x-T*g.y); float nv=dot(n,V); if(nv<0.02) n=normalize(n+V*(0.02-nv)); nv=max(dot(n,V),0.02);

        // ---- body
        float fwdL=max(dot(I,uSunDir),0.0),phase=0.30+0.35*fwdL*fwdL+0.55*pow(fwdL,8.0); phase*=1.0-0.45*uNight;
        float thin=mix(smoothstep(0.02,1.02,hN)*smoothstep(5.0,8.0,u),smoothstep(7.0,13.0,u),cover)*smoothstep(19.5,16.0,u)*mix(1.0,0.50,smoothstep(24.0,120.0,d));
        thin=SAT(thin+(0.15*r.z*comb+0.08*a.w)*face*(0.35+thin));
        // open water is not one dark: the tops of the chop let light through, and here and there it runs greener
        thin=max(thin,flats*SAT(0.05+0.13*(1.0-gust)+vP.y*0.40+0.05*c.z+0.045*a.z));
        vec3 body=ocBody(thin,phase)*amb;

        // ---- the sea bed, where it comes up to meet the light
        float shoal=0.0,shore=0.0;
        if(uOcChartA.w>0.0){
          vec2 cu=(vP.xz-uOcChartA.xy)*uOcChartA.z; vec4 C=texture(uOcChart,cu)*step(abs(cu.x-0.5),0.499)*step(abs(cu.y-0.5),0.499); shoal=C.r; body*=1.0-0.30*C.a;
          if(shoal>0.004){
            // The light comes back up out of it, whatever the sky does: green over the edge, turquoise, then pale over sand.
            // Close by, the bottom itself: bars the swell has combed, and dark heads of coral, which run together with distance
            float see=smoothstep(150.0,20.0,dist),dep=mix(5.0,1.2,shoal); vec2 gq=vec2(q.x,vP.z-uOcWide.z)+(I.xz/max(-I.y,0.22)*dep+n.xz*dep*1.6)*see;
            #define BED(k) textureGrad(uOcNoise,gq*k,qx*k,qy*k)
            vec4 bed=BED(${S(5, 6)}),grain=BED(${S(26, 23)}); float bar=0.5+0.5*sin(gq.y*0.21+gq.x*0.045+9.0*(bed.r-0.5));
            float up=shoal*(0.62+0.38*C.b)+0.55*(bed.r-0.5)*shoal+0.30*(bar-0.5)*C.b*shoal-0.13*max(vP.y-0.3,0.0),head=smoothstep(0.50,0.64,0.62*mix(grain.r,bed.r,smoothstep(35.0,110.0,dist))+0.38*bed.b+0.10*(1.0-grain.g))*(1.0-C.b)*smoothstep(0.35,0.75,shoal);
            vec3 glow=mix(mix(uDeep,uWater,0.55),uWater,smoothstep(0.05,0.40,up))*amb*0.92; glow=mix(glow,mix(uWater,uLit,0.62)*amb*(0.62+0.40*phase),smoothstep(0.30,0.80,up)); glow=mix(glow,mix(uLit,uFoam,0.32)*amb*0.80,smoothstep(0.70,1.15,up)*0.62);
            glow=mix(glow,mix(uDeep,uWater,0.42+0.4*grain.g)*amb*0.80,head*0.72); glow*=1.0+0.10*c.z+0.09*a.z;
            if(see>0.0) glow+=uLit*uSunCol*0.075*smoothstep(0.50,0.95,BED(${S(34, 30)}).a*(0.75+0.5*b.w))*see*smoothstep(0.3,0.8,shoal); // a net of light on it
            body=mix(body,glow,smoothstep(0.0,0.45,shoal)*mix(0.92,0.42,max(face,smoothstep(0.4,2.2,vP.y))));
          }
          if(C.g<0.35){ // rocks: exact distances, only for the water round them
            float dr=1e3; for(int i=0;i<${ROCKS};i++) dr=min(dr,length(vP.xz-uOcRocks[i].xy)-uOcRocks[i].z); shore=dr;
          }
        }
        #define ROCKY (shore!=0.0&&shore<14.0)

        // ---- reflection: the sky, unless the wave stands in the way
        float F=0.03+0.97*pow(max(1.0-nv,0.0),4.4); F*=mix(1.0,0.72,far)*(1.0-mix(0.25,0.50,far)*shoal); vec3 R=reflect(I,n); float rough=0.02+far*mix(0.14,mix(0.05,0.24,gust),flats); vec3 refl=ocSky(R,rough); vec4 land=landMirror(vP,vec3(R.x,abs(R.y)+rough*0.5,R.z)); refl=mix(refl,land.rgb,land.a*0.86);
        if(R.y<0.0) refl=mix(refl,uDeep*amb,0.45*smoothstep(0.0,-0.35,R.y));
        // the trough mirrors the wall. Judged with a calmer normal, or the ripples cut the green into islands
        if(u<8.8&&cover<1.0){
          vec3 Rc=normalize(mix(reflect(I,n0),R,0.35)); float t=(zc-0.24*H-vP.z)/max(Rc.z,0.05),y=(vP.y+max(Rc.y,0.0)*t)/H;
          float hit=smoothstep(-0.02,0.30,Rc.z)*smoothstep(1.45,0.45,y)*smoothstep(8.8,6.2,u)*smoothstep(-34.0,-9.0,vP.z-zc);
          refl=mix(refl,ocBody(SAT(y*0.9+0.12*r.z*comb),0.55)*amb*1.10,hit*(1.0-cover));
        }
        float open=1.0; // how much of the outside a tube wall can see along R
        if(cover>0.0&&u<15.0){
          float run=max(3.8-d,0.5)/H; open=smoothstep(0.10+0.10*run,0.62+0.16*run,R.x*vZc.w);
          vec3 inside=mix(ocBody(0.95,phase*0.8),ocBody(0.35,0.2),smoothstep(-0.7,0.5,R.z))*amb*mix(1.0,0.6,SAT(run*0.35)); refl=mix(refl,mix(inside,refl,open),cover);
        }

        // ---- sun on the water: facets up close, one broad path far away
        // a facet can tip ~20 degrees at most; past 30 the lobe is below the cut-off for any roughness, so the result is exactly 0
        vec3 Hh=normalize(V+uSunDir); float sunRefl=0.0;
        if(dot(n,Hh)>0.86){ vec4 fine=DET(q+uTime*vec2(-0.20,0.13),${S(320, 220)}); vec3 ns=normalize(n-X*fine.x*0.070-T*fine.y*0.060);
        float nh=max(dot(ns,Hh),1e-3),s2=mix(0.0016,0.030,smoothstep(3.0,110.0,dist)); float D=exp(-(1.0/(nh*nh)-1.0)/s2)/(s2*nh*nh*nh*nh);
        sunRefl=D*(0.03+0.97*pow(SAT(1.0-dot(V,Hh)),5.0))*0.10*(1.0-0.45*SAT(uSunDir.y));
        sunRefl=max(sunRefl-0.22-1.0*SAT(uSunDir.y*1.3-0.2),0.0)*mix(1.0,1.15,far); // a high sun finds every facet: ask more of each
        // past a few metres the facets average out; ripples big enough to survive keep the path from closing into a slab
        sunRefl*=mix(1.0,0.10+1.05*smoothstep(-0.35,0.65,b.z+0.5*fine.z+0.35*a.z),smoothstep(5.0,22.0,dist)*(1.0-0.75*far));
        float cap=mix(3.6,1.5,far)*(1.0-0.45*uNight); sunRefl=cap*(1.0-exp(-sunRefl/cap))*open*smoothstep(0.6,3.2,dist); }

        // ---- foam. "ink" is how much is there, the bubbles decide where it shows
        float ink=max(M.r*1.05,M.g*mix(0.80,1.35,flats)); // on open water a trail can be read for longer
        // old foam pulled into a net of threads as the water climbs: the lace, stretched six times along the flow
        float fil=0.0;
        if(face>0.0){
          float th=NOI(vec2(q.x+0.16*a.z,q.y),${S(76, 12)}).a,few=smoothstep(0.40,0.76,big.r+0.12*lipAct+0.05*b.w);
          fil=smoothstep(1.02-0.45*few,1.12-0.22*few,th)*few*face*smoothstep(13.2,10.0,u)*mix(0.62,1.0,lipAct);
        }
        float lots=smoothstep(0.42,0.62,wide.b);
        ink=max(ink,smoothstep(0.56,0.86,big.r)*mix(0.58,0.50,flats)*(smoothstep(8.5,4.5,u)+smoothstep(18.0,21.0,u))*mix(0.55,1.0,lots)*mix(1.0,0.55,far));
        // yesterday's white water lies in lines between the waves
        float lanes=smoothstep(-14.0,-40.0,s)+smoothstep(uOcArc.x+4.0,uOcArc.x+30.0,s);
        if(lanes>0.0) ink=max(ink,smoothstep(0.60,0.80,NOI(q,${S(3, 17)}).r)*lanes*smoothstep(0.35,0.65,big.r)*mix(0.30,0.52,lots));
        // and what a wave has just run over stays behind it: first a carpet with holes, then long streaks drawn out the way it went.
        // The curl was further back when it passed here, so the whole trail narrows seaward
        float was=smoothstep(-3.0,-30.0,vWas.x)*(smoothstep(17.0,18.6,u)+smoothstep(8.6,5.0,u));
        if(was>0.01){
          float age=vWas.y,young=min(1.0,1.35*exp(-0.25*age)); vec2 qw=q+5.0*(big.rb-0.5); float holes=NOI(qw,${S(17, 21)}).r;
          ink=max(ink,was*young*(0.35+0.9*smoothstep(0.30,0.72,holes)));
          ink=max(ink,was*exp(-0.055*age)*smoothstep(0.42,0.66,0.60*NOI(qw,${S(44, 5)}).r+0.40*holes)*0.80);
        }
        if(ROCKY){ // the swell breathes on the rocks: a white collar, and thin lines of it drifting off
          float breathe=sin(uTime*0.85+7.0*big.r+0.05*(vP.x+vP.z)),e=0.9+0.8*breathe+2.4*(big.b-0.5)+clamp(vP.y,0.0,3.0)*0.9,ph=fract(uTime*0.10+1.7*big.r),l=shore-1.0-7.0*ph;
          ink=max(ink,max(smoothstep(e+2.2,e-0.4,shore)*1.15,smoothstep(0.9,0.0,abs(l))*(1.0-ph)*smoothstep(0.0,0.15,ph)*0.75));
        }
        // the thrown sheet: strands where it is thick, a rim where it tears, spray where it lands
        float outer=smoothstep(vZc.y+0.1,vZc.y+0.9,u),curtain=sheet*smoothstep(11.2,13.4,u)*smoothstep(vZc.y+3.0,vZc.y+1.0,u),rim=sheet*smoothstep(0.75,0.0,aM-cut);
        float strands=smoothstep(0.44,0.80,st.x+0.55*(st.y-0.5)+0.35*(fn.x-0.5)),landing=curtain*smoothstep(1.5,-0.1,vP.y+0.5*(fn.x-0.5)+0.25*(st.x-0.5));
        // the lip line: glassy far away, feathering near the curl
        ink=max(ink,lipAct*smoothstep(0.08+0.85*lipAct*(fn.x+st.x),0.0,aM-cut)*(0.50+0.65*lipAct)*(1.0-0.5*sheet));
        ink=max(ink,max(pile*1.5,impact*1.25));
        ink=max(ink,max(landing*landing*1.35,max(rim*(0.45+0.8*st.x),curtain*(strands*(0.42+0.35*SAT(1.0-aM/3.0))+outer*(0.25+0.45*smoothstep(4.5,0.5,aM))))));
        ink=max(ink,fil*0.66); float cov=0.0,bub=0.0; vec3 foam=vec3(0.0);
        if(ink>0.02){
          // on the curtain the bubbles fall
          vec2 qf=q+g*0.35,jx=qx,jy=qy; if(curtain>0.02&&u>12.2){ qf=vec2(q.x,aM-uWT*7.0); jx=vec2(qx.x,wAM*0.7); jy=vec2(qy.x,wAM*0.7); }
          vec2 sT=vec2(dot(uSunDir,X),dot(uSunDir,T)); sT/=max(length(sT),0.2); float fresh=SAT(M.r*1.5-M.g*0.55+pile+0.8*impact+0.8*landing+0.9*fil);
          #define FOM(uv,k) textureGrad(uOcNoise,(uv)*k,jx*k,jy*k)
          vec4 w1=FOM(qf,${S(92, 58)}); bub=w1.a; float relief=0.0;
          #ifndef OC_FAR
          if(uOcRich>0.5){
          vec4 w2=FOM(qf,${S(271, 196)}); bub=mix(bub*0.70+w2.a*0.40,0.42+0.45*w2.a+0.75*(w2.r-0.5),fresh*0.65);
          vec4 w3=FOM(qf+sT*0.035,${S(271, 196)}); relief=(w2.a-w3.a)*0.55+(w2.r-w3.r)*2.2;
          }
          #endif
          // air just under the surface joins the bubbles up
          cov=SAT((bub+ink*1.28-1.0)/mix(mix(0.34,0.46,smoothstep(1.5,7.0,dist)),0.80,far))*smoothstep(0.02,0.22,ink); cov*=mix(0.80,1.0,SAT(ink));
          cov=max(cov,0.42*fresh*smoothstep(0.25,1.1,ink));
          cov=max(cov,0.75*landing*landing); // and mist hides the foot of the curtain
          // form: a mound where it is thick, lit from the sun's side, cool in the hollows
          vec3 nf=normalize(n0-0.16*(X*fg.x+T*fg.y)/(1.0+0.12*length(fg)));
          float sunF=SAT(dot(nf,uSunDir)*0.80+0.30+relief)*mix(1.0,0.30,cover*(1.0-open)),hgt=SAT(0.25+0.55*bub+0.35*ink+relief*0.6);
          hgt*=mix(1.0,smoothstep(-0.05,0.85,vZc.z+0.25*(w1.r-0.5)),SAT(pile+impact));
          vec3 cool=(uTop*0.45+uMid*0.22+uWater*0.35+uFoam*0.12)*amb;
          float dim=uNight*SAT(pile)*(1.0-far); // close by, a whole hill of white water is not a lamp: the moon models it, the rest sinks back
          foam=mix(cool,uFoam*amb*0.74,hgt)*(1.0-0.52*dim)+uFoam*uSunCol*(0.19*sunF*sunF*(1.0+1.8*dim)+0.06*pow(fwdL,4.0)*(0.5+bub)); float m=max(foam.r,max(foam.g,foam.b));
          foam/=1.0+0.35*max(m-0.75,0.0);
        }
        // milky water under and around fresh foam
        float milk=SAT(max(M.r*0.55,M.g*mix(0.35,0.75,flats))+0.5*impact+0.35*pile); body=mix(body,mix(uWater,uLit,0.55)*amb*(0.70+0.35*phase),milk*0.55);

        // ---- the surfer on the water
        float shade=0.0,mir=0.0; vec3 rp=vP-uOcRider.xyz; float rr=dot(rp,rp);
        #ifndef OC_FAR
        if(rr<90.0&&uOcRider.w>0.01){
          vec3 f=normalize(uOcNose-uOcTail),side=cross(f,uOcBoardN); float hgt=abs(dot(rp,uOcBoardN)),fl=dot(rp,f),sl=dot(rp,side);
          float contact=exp(-(fl*fl/0.62+sl*sl/0.085))*exp(-hgt*hgt*9.0);
          float shd=ocRayCap(vP+n0*0.03,uSunDir,uOcRider.xyz,uOcHead,0.20,0.10)*0.55; shd=max(shd,ocRayCap(vP+n0*0.03,uSunDir,uOcTail,uOcNose,0.15,0.12)*0.6);
          // straight down, for reading airs: tightens and darkens as the water comes up
          float up=-rp.y,al2=dot(rp.xz,f.xz),off=max(dot(rp.xz,rp.xz)-al2*al2*0.62,0.0);
          float drop=up>0.25?exp(-off/(0.42+0.16*up))*0.95/(1.0+0.05*up)*smoothstep(0.25,0.8,up):0.0;
          shade=SAT(max(max(contact*0.85,shd*smoothstep(0.0,0.10,uSunDir.y+0.08)),drop))*uOcRider.w;
          if(uOcRich>0.5)
          mir=max(ocRayCap(vP,R,uOcRider.xyz,uOcHead,0.19,0.07),ocRayCap(vP,R,uOcTail,uOcNose,0.13,0.06))*uOcRider.w*smoothstep(90.0,40.0,rr);
        }
        #endif
        refl=mix(refl,uDeep*0.55*amb,mir*0.8)*(1.0-0.55*shade); sunRefl*=(1.0-mir)*(1.0-min(1.0,1.3*shade)); body=mix(body,uDeep*0.42*amb,0.70*shade); foam*=1.0-0.48*shade;

        vec3 col=mix(body,refl,F)+uSunCol*sunRefl;
        // ---- the curtain from inside: a pane of falling water with the evening behind it
        if(curtain>0.0){
          vec3 through=ocSky(normalize(I+X*0.25*(st.x-0.5)+vec3(0.0,0.03,0.0)),0.03); float pane=(0.10+0.50*st.x+0.50*st.y)*smoothstep(11.6,vZc.y-0.4,u);
          vec3 glass=mix(ocBody(0.98,phase)*amb,through*mix(uLit,vec3(1.0),0.40),SAT(0.12+0.85*pane));
          col=mix(col,glass*mix(0.78,1.08,strands)+uSunCol*sunRefl*0.4,curtain*0.90*(1.0-0.6*F));
        }
        col=mix(col,foam,cov); if(fil>0.0) col=mix(col,uFoam*(amb*0.60+0.08*uSunCol),0.16*fil*(1.0-cov));

        // ---- night: whatever is disturbed, shines
        if(uBio>0.001){
          float stir=SAT(M.r*0.62+min(abs(M.a),1.2)*0.40+M.g*0.16)+0.45*lipAct*smoothstep(0.9,0.0,aM)+pile*mix(0.16,0.4,far)+0.35*impact+curtain*0.20*strands+0.7*landing;
          vec2 qs=curtain>0.02?vec2(q.x,aM-uWT*7.0):q; float tw=textureLod(uOcNoise,qs*${S(560, 500)}+vec2(floor(uTime*4.0)*0.37,0.0),dist*0.12).b,glint=smoothstep(0.71,0.86,tw)*smoothstep(40.0,5.0,dist);
          col+=uBio*(vec3(0.004,0.10,0.34)*stir*0.8+vec3(0.03,0.62,0.80)*stir*stir*(0.12+0.88*cov*bub)*1.15+vec3(0.25,0.95,1.0)*glint*(min(stir,0.8)*1.7+0.03*face));
        }

        if(dist>420.0) col=mix(col,ocBeyond(I,dist),smoothstep(420.0,690.0,dist)); o=vec4(applyFog(min(max(col,0.0),40.0),vP),al); }`,
    });
  }
}
