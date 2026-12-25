// WATER IN THE AIR. Spray sheets, droplets, mist, spindrift, the curl, bubbles.
// ---------------------------------------------------------------------------
// Everything here is thrown once and then flies on the GPU: the CPU writes a
// birth (place, velocity, time) into a ring buffer and never touches it again.
// The vertex shaders solve the flight in closed form (gravity + drag toward the
// wind), so a thousand drops cost the same as one.
//
//   sheets  ribbon meshes that peel off the rail and tear into fingers   1 draw
//   drops   streaked droplets, twinkling                                 1 draw
//   mist    soft puffs that slide along the wave and hang in the light   1 draw
//   veil    offshore spindrift combed off the lip, fully procedural      1 draw per curl in sight
//   comb    drops torn off the lip nearest to you, fully procedural      1 draw
//   bubbles only while under water                                       1 draw
//
// Two sources: the board, whichever way it points, and the sea. The sea's own
// spray comes from the few curls that matter to the lens (SLOTS), on any line of
// swell and running either way: the full treatment close by, a handful of big
// puffs far off.
//
// Frame reminder: it runs toward the beach with the swell, so still air (and
// anything light enough to follow it) drifts toward +z, out the back. In the open
// the water does the same; a board heading for the beach leaves its spray behind
// far quicker than one heading out to sea.
//
// WAVE_GLSL knows one line of swell, the rider's. fxCling is 1 while they are
// anywhere near its wave and 0 well before they cross over to the next line, and at
// 0 nothing in the air looks at the wave any more: so nothing in the air jumps.
import * as THREE from 'three';
import { ENV, SKY_GLSL } from './env.js';
import { WAVE_GLSL } from './ocean.js';
import { U, GAP, Wave } from './wave.js';
import { noiseTexture } from './noise.js';
import { TAU, clamp, sat, lerp, smooth, damp, v3 } from './mathx.js';

const WIND = { x: 3.4, y: 0.5, z: 8.4 }; // swell speed + offshore breeze; a little carry along the ride (x) keeps spray in shot
const CHANNELS = 4, COLS = 224, ROWS = 14, TEX = 6; // sheet ring: channels x columns, 6 texels per column
const REACH = [0.15, 0.6, 1], RAIL = 0, SKIRT = 1, BURST = 2, CURL = 3;
const LINES = 2, SIGHT = 330; // how far to look for curls: lines either side of the rider's, metres

// ------------------------------------------------------------------ shared GLSL
const FLIGHT = /* glsl */`
uniform float fxT; uniform vec3 fxWind; uniform vec2 fxRes; uniform vec3 fxCamV;
#define CULL { gl_Position=vec4(0.0,0.0,-2.0,1.0); return; }
// linear drag k toward the wind plus gravity g has an exact answer
vec3 fx_fly(vec3 p, vec3 v, float k, float g, float t, out vec3 vel){
  vec3 w=fxWind+vec3(0.0,-g/k,0.0); float e=exp(-k*t); vel=w+(v-w)*e; return p+w*t+(v-w)*(1.0-e)/k; }
float fx_h11(float n){ return fract(sin(n*91.345)*47453.5453); }`;

// Two light terms, evaluated per vertex: vAm is what foam scatters from the whole
// sky, vSu what the sun pushes *through* it. Mixed by optical depth in fx_water().
const LIGHT = /* glsl */`
uniform float fxTube,fxPeel,fxDir; uniform vec3 fxRider;
// never bury the surfer: spray between the lens and the rider thins out around that line
float fx_keyhole(vec3 p){ vec3 a=fxRider-uCam; float L=max(length(a),0.1); a/=L; vec3 q=p-uCam; float t=dot(q,a); return 1.0-0.86*smoothstep(1.35,0.30,length(q-a*t))*smoothstep(L+0.1,L-0.7,t); }
void fx_sprayLight(vec3 p, out vec3 A, out vec3 S){
  vec3 d=p-uCam; float l=length(d); d/=max(l,1e-3); float m=max(dot(d,uSunDir),0.0), m2=m*m, m8=m2*m2*m2*m2;
  A=uFoam*(0.34+0.46*uAmb)+0.12*skyBase(vec3(d.x,0.35,d.z)); vec3 sun=mix(uSunCol,vec3(dot(uSunCol,vec3(0.4,0.45,0.15))),0.25);
  S=sun*(0.16+0.80*m2+0.55*m8+0.9*m8*m8*m8);
  A*=1.0-0.40*fxTube*smoothstep(3.0,-2.0,(p.x-fxPeel)*fxDir);
  vec3 z=applyFog(vec3(0.0),p); A=applyFog(A,p); S=max(applyFog(S,p)-z,0.0); S/=1.0+0.32*max(S.r,max(S.g,S.b)); }`;
// The water nearest to a point: the rider's own wave while they are near it, otherwise the open sea.
const NEAR = /* glsl */`
uniform float fxCling;
void fx_near(vec3 p,out vec3 q,out vec3 n){
  q=vec3(p.x,waveSwell(p.x,p.z,uWT),p.z); n=vec3(0.0,1.0,0.0); int c=int(waveCol(p.x)+0.5); c=clamp(c,0,uCols-2);
  float w=fxCling*smoothstep(-2.0,2.0,p.z-texelFetch(uWave,ivec2(c,4),0).x)*smoothstep(6.0,-3.0,p.z-texelFetch(uWave,ivec2(c,21),0).x); if(w<=0.0) return;
  float b=1e9,bu=8.0; vec3 a,t; for(int i=0;i<8;i++){ float u=4.0+float(i)*2.1; waveColEval(c,u,a,t); vec2 e=a.yz-p.yz; float d=dot(e,e); if(d<b){ b=d; bu=u; } }
  for(int i=0;i<2;i++){ waveColEval(c,bu,a,t); bu+=clamp(dot(p.yz-a.yz,t.yz)/max(dot(t.yz,t.yz),1e-4),-1.1,1.1); }
  waveColEval(c,bu,a,t); vec3 e,te; waveColEval(c+1,bu,e,te); q=mix(q,vec3(p.x,a.yz),w); n=normalize(mix(n,-normalize(cross(e-a,t)),w)); }`;
// premultiplied colour of a bit of airy water of optical depth tau: thin edges
// let the sun through and burn, thick hearts shade themselves
const WATER = /* glsl */`
// occ < 1 hides less than it scatters: airy stuff adds light and never turns to grey smoke
vec4 fx_water(vec3 A, vec3 S, float tau, float occ){ float a=1.0-exp(-tau); return vec4(A*mix(vec3(1.05,1.0,0.94),vec3(0.66,0.74,0.82),smoothstep(0.45,1.0,a))*a+S*tau*exp(-0.55*tau),a*occ); }`;

const DROP_VS = /* glsl */`
uniform float fxShut; out vec2 vC; out vec2 vL; out vec3 vAm,vSu;
// a drop is a capsule from where it was when the shutter opened to where it is now
void fx_streak(vec3 p, vec3 v, float size, float alpha, float seed){
  mat4 VP=projectionMatrix*viewMatrix; vec4 a=VP*vec4(p,1.0), b=VP*vec4(p-(v-fxCamV)*fxShut*(0.35+0.9*seed),1.0); alpha*=mix(1.0,fx_keyhole(p),0.7); if(min(a.w,b.w)<0.5||alpha<0.004) CULL
  vec2 h=fxRes*0.5, sa=a.xy/a.w*h, sb=b.xy/b.w*h, d=sa-sb; float L=length(d); vec2 t=L>1e-3?d/L:vec2(0.0,1.0);
  float px=size*projectionMatrix[1][1]*h.y/a.w, w=clamp(px,0.8,fxRes.y*0.0085), q=position.y;
  vec2 s=mix(sb,sa,q*0.5+0.5)+t*q*w+vec2(-t.y,t.x)*position.x*w; float hl=0.5*L/w;
  vC=vec2(position.x,q*(1.0+hl)); vL=vec2(hl,alpha*min(px/0.8,1.0)*smoothstep(1.2,6.0,a.w)/(1.0+0.75*hl)); gl_Position=vec4(s/h*a.w,a.z,a.w);
  fx_sprayLight(p,vAm,vSu); float tw=pow(0.5+0.5*sin(fxT*(9.0+17.0*seed)+seed*61.0),18.0); vSu*=0.65+3.2*tw; vAm+=uBio*vec3(0.02,0.30,0.34)*alpha; }`;
const DROP_FS = SKY_GLSL + WATER + /* glsl */`
in vec2 vC; in vec2 vL; in vec3 vAm,vSu; out vec4 o;
void main(){ float y=vC.y/(1.0+vL.x)*0.5+0.5, r=length(vec2(vC.x/mix(0.30,1.0,sqrt(y)),max(abs(vC.y)-vL.x,0.0))); float m=1.0-smoothstep(0.05,1.0,r); if(m<=0.0) discard; m*=mix(0.10,1.0,y*y); o=fx_water(vAm,vSu,m*vL.y*2.4,0.75); }`;

// ------------------------------------------------------------------- ring pools
// Two rings share one instanced draw: the rider's own spray can never be evicted
// by the curl's constant churn.
class Ring {
  constructor(start, count) { this.start = start; this.count = count; this.i = 0; this.lo = 1e9; this.hi = -1; this.range = { start: 0, count: 0 }; }
}
class Particles { // 12 floats each: p t0 | v life | size drag gravity seed+density
  constructor(n, split, material, order, scene) {
    this.data = new Float32Array(n * 12); for (let i = 0; i < n; i++) this.data[i * 12 + 3] = -1e4;
    const g = new THREE.InstancedBufferGeometry(); quad(g); g.instanceCount = n;
    const b = this.buf = new THREE.InstancedInterleavedBuffer(this.data, 12); b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('aV', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setAttribute('aK', new THREE.InterleavedBufferAttribute(b, 4, 8));
    const s = Math.floor(n * split); this.own = new Ring(0, s); this.wave = new Ring(s, n - s); this.rings = [this.own, this.wave]; this.mesh = add(scene, g, material, order);
  }
  put(ring, x, y, z, vx, vy, vz, t0, life, size, k, g, w) {
    const i = ring.start + ring.i, d = this.data, j = i * 12; if (++ring.i >= ring.count) ring.i = 0;
    d[j] = x; d[j + 1] = y; d[j + 2] = z; d[j + 3] = t0; d[j + 4] = vx; d[j + 5] = vy; d[j + 6] = vz; d[j + 7] = life; d[j + 8] = size; d[j + 9] = k; d[j + 10] = g; d[j + 11] = w;
    if (i < ring.lo) ring.lo = i; if (i > ring.hi) ring.hi = i;
  }
  flush() { // upload only what was born since the last upload
    const u = this.buf.updateRanges; let any = false; if (!u.length) { this.own.up = this.wave.up = false; }
    for (const r of this.rings) { if (r.hi < 0) continue; any = true; const R = r.range, a = r.lo * 12, b = (r.hi + 1) * 12; if (r.up) { const e = Math.max(b, R.start + R.count); R.start = Math.min(R.start, a); R.count = e - R.start; } else { R.start = a; R.count = b - a; u.push(R); r.up = true; } r.lo = 1e9; r.hi = -1; }
    if (any) this.buf.needsUpdate = true;
  }
}
function quad(g) { g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }
function add(scene, g, m, order) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; }

export class FX {
  constructor(game) {
    this.game = game; const hi = game.quality.high; this.Q = hi ? 1 : 0.5; this.t = 0;
    this.u = { fxT: { value: 0 }, fxWind: { value: new THREE.Vector3(WIND.x, WIND.y, WIND.z) }, fxRes: { value: new THREE.Vector2(960, 540) }, fxCamV: { value: new THREE.Vector3() }, fxShut: { value: 0.011 }, fxNoise: { value: noiseTexture() }, fxPeel: { value: 0 }, fxDir: { value: 1 }, fxCling: { value: 1 }, fxTube: { value: 0 }, fxSheet: { value: null }, fxUnder: { value: 0 }, fxHome: { value: new THREE.Vector3() }, fxRider: { value: new THREE.Vector3() } };
    const mat = (vertexShader, fragmentShader, own, depthTest = true) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...ENV.u, ...game.ocean.u, ...this.u, ...own }, vertexShader, fragmentShader, depthTest });
    const HEAD = SKY_GLSL + WAVE_GLSL + FLIGHT + LIGHT;
    this._slots(hi ? 4 : 3); this._veil(mat, HEAD); this.mist = this._mist(mat, HEAD, hi ? 420 : 210); this._sheets(mat, HEAD); this.drops = this._drops(mat, HEAD, hi ? 5600 : 2800); this.comb = this._comb(mat, HEAD, hi ? 700 : 350); this.bubbles = this._bubbles(mat, HEAD, hi ? 260 : 140);

    // rider state now and one frame ago, so emission can run finer than the frame rate
    this.now = new Float64Array(20); this.old = new Float64Array(20); this.st = new Float64Array(20); this.fresh = true; this.acc = 0; this.side = 1; this.cut = true; this.skirt = false; this.ramp = 0; this.path = 0;
    this.boost = 0; this.boostP = 0; this.bst = 0; this.spit = 0; this.spitP = 0; this.torn = 0; this._o = v3(); this.pt = v3(); this.smp = Wave.newSample(); this.cs = 0;
    this.open = 0; this.tx = 1; this.tz = 0; this.bx = 0; this.bz = 0; this.wet = 0; this.plough = 0; this.wings = false; this.punchT = 9; this.loose = false; // open: 1 away from any wave; t: the way we travel, on the flat
    const b = game.bus; b.on('snap', (e) => this._snap(e)); b.on('cutback', (e) => { this.boost = Math.max(this.boost, 0.75); this.boostP = 0.55 + 0.3 * e.power; }); b.on('launch', (e) => this._launch(e)); b.on('land', (e) => this._land(e)); b.on('pump', (e) => this._pump(e)); b.on('wipeout', (e) => this._splash(e.p, 1.1)); b.on('resurface', (e) => this._splash(e.p, 0.8)); b.on('tubeExit', (e) => { if (e.time > 0.9) { this.spit = 0.75; this.spitP = sat(0.45 + e.time * 0.14); } });
  }

  // ------------------------------------------------------------------- sheets
  _sheets(mat, HEAD) {
    const W = COLS, H = CHANNELS * TEX; this.sd = new Float32Array(W * H * 4); this.tex = new THREE.DataTexture(this.sd, W, H, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.u.fxSheet.value = this.tex;
    this.head = new Int32Array(CHANNELS); this.serial = new Int32Array(CHANNELS).fill(1); this.V = new Float64Array(12); this.F = new Float64Array(12); this.tex.needsUpdate = true;
    const g = new THREE.InstancedBufferGeometry(), p = new Float32Array(ROWS * 2 * 3), idx = []; for (let r = 0; r < ROWS; r++) for (let s = 0; s < 2; s++) { p[(r * 2 + s) * 3] = s; p[(r * 2 + s) * 3 + 1] = r / (ROWS - 1); if (r && s) { const a = r * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(idx); const id = new Float32Array(CHANNELS * W); for (let i = 0; i < id.length; i++) id[i] = i; g.setAttribute('aId', new THREE.InstancedBufferAttribute(id, 1)); g.instanceCount = id.length;
    const m = mat(HEAD + NEAR + /* glsl */`
      in float aId; uniform sampler2D fxSheet,fxNoise; out vec3 vP,vAm,vSu; out vec4 vS,vQ; out float vK;
      vec4 T(int ch,int c,int r){ return texelFetch(fxSheet,ivec2(c,ch*${TEX}+r),0); }
      void main(){
        int id=int(aId+0.5), ch=id/${W}, c=id-ch*${W}, e=c+1==${W}?0:c+1; vec4 a5=T(ch,c,5), b5=T(ch,e,5); if(b5.x<0.5||abs(b5.y-a5.y-1.0)>0.1) CULL
        if(fxT-T(ch,c,0).w>=T(ch,c,1).w||fxT-T(ch,e,0).w>=T(ch,e,1).w) CULL // both ends or neither: a half-culled quad would streak across the screen
        int k=position.x<0.5?c:e; vec4 t0=T(ch,k,0),t1=T(ch,k,1),t2=T(ch,k,2),t3=T(ch,k,3),t4=T(ch,k,4),t5=T(ch,k,5);
        float age=max(fxT-t0.w,0.0), a01=age/t1.w, r=position.y, g=1.0-r;
        // three launch velocities make a curved fan; noise breaks its symmetry so the lip of the sheet is never a ruler line
        vec3 v=t2.xyz*g*g+t3.xyz*2.0*g*r+t4.xyz*r*r; vec2 nz=textureLod(fxNoise,vec2(t3.w*0.21+t5.z,r*0.10+t5.z*1.7),0.0).rb-0.5; v*=1.0+(0.55*nz.x+0.25*nz.y)*r;
        vec3 vel; vec3 p=fx_fly(t0.xyz+t1.xyz*r,v,t4.w,9.8,age,vel);
        // the face moves on under a sheet in flight and would slice it with the depth test: ride up on the water, and melt where it falls back in
        vec3 wq,wn; fx_near(p,wq,wn); float up=dot(p-wq,wn); p+=wn*max(0.0,0.10-up)*step(-1.4,up)*smoothstep(0.02,0.12,age); float sink=mix(1.0,smoothstep(0.02,0.45,up),smoothstep(0.05,0.30,age));
        vP=p; vS=vec4(t3.w,r,sink,t5.z); vQ=vec4(a01,t2.w,age,t5.w); vK=fx_keyhole(p);
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(p-cameraPosition),1.0); fx_sprayLight(p,vAm,vSu); vAm+=uBio*vec3(0.03,0.42,0.46)*exp(-age*3.5); }`,
    SKY_GLSL + WATER + /* glsl */`
      in vec3 vP,vAm,vSu; in vec4 vS,vQ; in float vK; out vec4 o; uniform sampler2D fxNoise; uniform float fxT;
      void main(){
        float lace=max(vQ.w-1.0,0.0); // 1 for a crown on flat water: seen from all round, so threads and beads and hardly any skin
        float a=vQ.x, r=vS.y, s=vS.x, z=vS.w, age=vQ.z, dn=min(vQ.y,1.9); vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); vec3 V=vP-uCam; float l=length(V); V/=l;
        // material coordinates: s along the rail's path in metres, r outward. Low frequency in r = threads that point the way the water flies.
        vec4 h=texture(fxNoise,vec2(s*0.19+z,r*0.16+z*3.1)), q=texture(fxNoise,vec2(s*0.46+z*2.0,r*0.055+z)), w=texture(fxNoise,vec2(s*0.80+z,r*0.95+z*1.3));
        // how far this bit has come apart: 0 a wet film, 1 nothing but beads. Outward and later both mean further.
        float R=r*(1.45-0.90*h.r), apart=smoothstep(0.06,0.86,R+(0.75+0.5*lace)*a+0.12*lace), blur=clamp(fwidth(s)*9.0,0.0,1.0);
        float ray=0.58*q.b+0.42*q.r, soft=0.055+0.16*blur, cut=mix(0.41,0.63,apart), cord=smoothstep(cut-soft,cut+soft*1.6,ray);
        float grit=0.62*w.b+0.38*w.r, bead=mix(1.0,smoothstep(0.42-0.10*blur,0.66,grit)*1.35,smoothstep(0.25,0.85,apart)); // threads neck and pinch off
        float film=(1.0-apart)*(1.0-apart)*smoothstep(0.10+0.5*apart,0.40+0.5*apart,h.g+0.25*(w.r-0.5)); // the skin between them opens in round holes
        float base=exp(-r*(5.0+5.0*a))*(1.0-smoothstep(0.10,0.55,a)); // white water only where it leaves the board
        float thin=1.0/(1.0+2.6*age*(0.35+r)); // the same water over more and more air
        float nv=abs(dot(n,V)), graze=mix(min(1.0/max(nv,0.45),1.8)*smoothstep(0.02,0.22,nv),smoothstep(0.05,0.45,nv),lace), foot=smoothstep(0.0,0.05+0.55*smoothstep(0.02,0.40,a),r+0.10*(ray-0.4)*step(0.02,a));
        // out in the open the foot of a sheet is seen from below, lifting off the water in one long clean line: each thread lets go of it somewhere else
        if(vQ.w<0.95) foot=mix(foot,smoothstep(0.02,0.34,r-0.42*(0.55*h.b+0.45*q.g-0.22)-0.22*(0.62-ray)),vQ.w/0.9*smoothstep(0.0,0.05,age));
        float body=1.15*cord*bead*thin+0.34*film*thin*(1.0-0.8*lace)+1.5*base*(0.35+0.9*grit)+0.10*(1.0-r)*thin*h.r;
        float tau=(0.20+0.80*dn)*body*graze*foot*smoothstep(1.0,0.72,r)*(1.0-smoothstep(0.55,1.0,a))*smoothstep(1.8,6.5,l)*min(dn*5.0,1.0)*vK*vK*vS.z; if(tau<0.004) discard;
        float spark=smoothstep(0.70,0.80,w.b+0.10*sin(fxT*21.0+s*37.0+r*23.0));
        vec3 A=vAm*mix(vec3(0.62,0.70,0.78),vec3(1.10,1.08,1.05),clamp(0.25+0.9*cord*bead+0.6*base,0.0,1.0));
        o=fx_water(A,vSu*(0.75+0.7*cord+3.0*spark),tau,mix(0.60,0.92,clamp(tau,0.0,1.0))); }`);
    this.sheets = add(this.game.scene, g, m, 7);
  }
  // Write one column of a sheet. V[0..8] holds the three launch velocities (root, middle, tip), V[9..11] the span of the root;
  // link joins it to the column before.
  _col(ch, link, px, py, pz, t0, life, dens, s, seed, drag, kind) {
    const c = this.head[ch] = (this.head[ch] + 1) % COLS, d = this.sd, V = this.V, w = COLS * 4; let j = (ch * TEX * COLS + c) * 4; if (!link) this.serial[ch]++;
    d[j] = px; d[j + 1] = py; d[j + 2] = pz; d[j + 3] = t0; j += w; d[j] = V[9]; d[j + 1] = V[10]; d[j + 2] = V[11]; d[j + 3] = life; j += w; d[j] = V[0]; d[j + 1] = V[1]; d[j + 2] = V[2]; d[j + 3] = dens; j += w;
    d[j] = V[3]; d[j + 1] = V[4]; d[j + 2] = V[5]; d[j + 3] = s; j += w; d[j] = V[6]; d[j + 1] = V[7]; d[j + 2] = V[8]; d[j + 3] = drag; j += w; d[j] = link ? 1 : 0; d[j + 1] = ++this.serial[ch]; d[j + 2] = seed; d[j + 3] = kind; this.dirty = true;
  }

  // -------------------------------------------------------------------- drops
  _drops(mat, HEAD, n) {
    return new Particles(n, 0.72, mat(HEAD + DROP_VS + /* glsl */`
      in vec4 aP,aV,aK;
      void main(){ float t=fxT-aP.w; if(t<0.0||t>aV.w) CULL vec3 v; vec3 p=fx_fly(aP.xyz,aV.xyz,aK.y,aK.z,t,v); float a=t/aV.w, sd=fract(aK.w); fx_streak(p,v,aK.x*(1.0-0.35*a),smoothstep(0.0,0.06,t)*(1.0-smoothstep(0.65,1.0,a)),sd); }`, DROP_FS), 8, this.game.scene);
  }
  // --------------------------------------------------------------------- mist
  _mist(mat, HEAD, n) {
    return new Particles(n, 0.55, mat(HEAD + NEAR + /* glsl */`
      in vec4 aP,aV,aK; out vec2 vC; out vec4 vT; out vec3 vAm,vSu,vW; out vec4 vPl; out vec3 vD; out vec3 vRel;
      void main(){ float t=fxT-aP.w; if(t<0.0||t>aV.w) CULL vec3 v; vec3 p=fx_fly(aP.xyz,aV.xyz,aK.y,aK.z,t,v); float a=t/aV.w, sd=fract(aK.w), den=floor(aK.w)/64.0; float R=aK.x*(0.30+0.95*(1.0-exp(-2.6*t))+0.22*t);
        vec3 q,n; fx_near(p,q,n); float h=dot(p-q,n); // slide along the water instead of sinking into it
        p+=n*max(0.0,R*0.42-h)*step(-1.2,h); vec4 m=vec4(mat3(viewMatrix)*(p-cameraPosition),1.0); float near=smoothstep(R*0.6+0.8,R*1.2+3.2,-m.z); /* the lens never sits inside a puff: they cost the most there and show the least */ float body=smoothstep(0.18,0.42,den), fs=smoothstep(0.35,0.98,dot(normalize(p-uCam),uSunDir)); float ke=fx_keyhole(p), al=den*mix(0.26+0.74*fs,1.0,body)*near*ke*ke*smoothstep(0.0,0.22,t)*pow(1.0-a,1.4); if(al<0.004||m.z>-0.4) CULL
        R=min(R,-m.z*0.32); vec2 dv=(viewMatrix*vec4(v-fxCamV,0.0)).xy; float sp=length(dv); vec2 ax=sp>0.05?dv/sp:vec2(0.0,1.0); float st=1.0+min(sp*0.13,1.0); vec2 k=position.xy; vC=k;
        vT=vec4(k.y*0.12+sd*7.3,k.x*0.14+sd*3.7,sd,a); k=ax*k.y*st+vec2(-ax.y,ax.x)*k.x; m.xy+=k*R; gl_Position=projectionMatrix*m; // combed along its own flight
        vW=p+(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*k.x+vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*k.y)*R; vPl=vec4(n,-dot(n,q-p)); vRel=vW-p; vD=vec3(al,R,body); fx_sprayLight(p,vAm,vSu); vAm*=1.12; vSu*=0.6; vec3 ti=uLit/max(uLit.r,max(uLit.g,uLit.b)); float th=(1.0-body)*(1.0-0.75*fs)*smoothstep(1.5,0.4,h); vAm*=mix(vec3(1.0),ti,0.80*th); vSu*=mix(vec3(1.0),ti,0.70*th); /* a thin veil over the wave keeps its colour: white added to deep blue prints as brown */ vAm+=uBio*vec3(0.02,0.20,0.24)*exp(-t*2.5); }`,
    SKY_GLSL + WATER + /* glsl */`
      in vec2 vC; in vec4 vT; in vec3 vAm,vSu,vW; in vec4 vPl; in vec3 vD; in vec3 vRel; out vec4 o; uniform sampler2D fxNoise;
      void main(){ float r2=dot(vC,vC); if(r2>1.0) discard; float b=1.0-r2; vec4 n=texture(fxNoise,vT.xy), f=texture(fxNoise,vT.xy*vec2(2.3,2.0)+0.3); float d=b*b*smoothstep(0.24+0.18*vT.w,mix(0.70,0.82,vD.z),0.55*n.r+0.45*f.r+0.16*(b-0.5))*(0.80+0.40*f.b)*1.4; // two looks at the noise: clouds, and the grain of the second
        d*=smoothstep(0.10*vD.y,0.62*vD.y+0.05,dot(vRel,vPl.xyz)+vPl.w)*smoothstep(-0.10,0.30*vD.y+0.05,vW.y); float tau=d*vD.x*3.0; if(tau<0.003) discard; o=fx_water(vAm,vSu,tau,mix(0.30,0.62,vD.z)); }`), 6, this.game.scene);
  }
  // ------------------------------------------------------------ curls in sight
  // A slot is one curl worth spraying: brk + side say which, f fades it in and out so nothing starts or stops,
  // near is 1 for the full treatment .. 0 for a plume on the horizon.
  _slots(n) { this.slots = Array.from({ length: n }, () => ({ brk: null, side: 1, f: 0, D: 1e9, near: 0, keep: false, X: 0, ahead: 0, line: null, x0: 0, x1: 0, mesh: null })); this.cand = Array.from({ length: 24 }, () => ({ brk: null, side: 1, D: 0, score: 0 })); this.most = n; }
  _look(dt) {
    const w = this.game.wave, cam = this.game.camera, e = cam.matrixWorld.elements, cx = cam.position.x, cz = cam.position.z, C = this.cand, S = this.slots; let n = 0;
    for (let k = w.k - LINES; k <= w.k + LINES; k++) {
      const L = w.breaks.get(k); if (!L) continue; const dz = k * GAP - cz;
      for (let i = 0; i < L.length && n < C.length; i++) for (let side = -1; side < 2; side += 2) {
        const b = L[i], X = b.curl(side); if (b.amp < 0.3) continue;
        // how far to the nearest bit of its lit stretch, and is any of that in front of the lens?
        const dx = X + side * clamp((cx - X) * side, -10, 45) - cx, D = Math.hypot(dx, dz), a0 = -((X - cx) * e[8] + dz * e[10]), a1 = -((X + 50 * side - cx) * e[8] + dz * e[10]); if (D > SIGHT || (Math.max(a0, a1) < -4 && D > 30)) continue;
        const c = C[n++]; c.brk = b; c.side = side; c.D = D; c.score = D;
      }
    }
    for (const s of S) s.keep = false;
    for (let m = 0; m < this.most && n > 0; m++) { // nearest first; whoever has a slot already is preferred a little, so two curls never swap back and forth
      let bi = -1, bs = 1e9; for (let i = 0; i < n; i++) { const c = C[i]; if (c.score < bs) { let held = 0; for (const s of S) if (s.brk === c.brk && s.side === c.side) held = 12; if (c.score - held < bs) { bs = c.score - held; bi = i; } } } if (bi < 0) break;
      const c = C[bi]; c.score = 1e9; let own = null, free = null; for (const s of S) { if (s.brk === c.brk && s.side === c.side) own = s; else if (!s.brk) free = free || s; }
      if (!own && free) { own = free; own.brk = c.brk; own.side = c.side; own.f = 0; own.X = c.brk.curl(c.side); } if (own) { own.keep = true; own.D = c.D; }
    }
    for (const s of S) {
      if (!s.brk) continue; const amp = smooth(0.35, 0.95, s.brk.amp); s.f = damp(s.f, s.keep ? amp : 0, s.keep ? 2.5 : 4, dt); if (!s.keep && s.f < 0.02) { s.brk = null; s.mesh.visible = false; continue; }
      const X = s.brk.curl(s.side); if (s.keep || Math.abs(X - s.X) < 60) s.X = X;   // a curl that has just gone out leaves its last spray where it was
      s.near = smooth(80, 34, s.D); s.ahead = -((s.X + 2 * s.side - cx) * e[8] + (0.5 - cam.position.y) * e[9] + (s.brk.k * GAP - 6 - cz) * e[10]);
    }
  }

  // --------------------------------------------------------------- spindrift
  _veil(mat, HEAD) {
    const grid = (nx, nr, L) => {
      const pos = new Float32Array(nx * nr * L * 3), idx = []; let k = 0;
      for (let l = 0; l < L; l++) for (let i = 0; i < nx; i++) for (let r = 0; r < nr; r++) { pos[k++] = (i / (nx - 1)) ** 1.35; pos[k++] = r / (nr - 1); pos[k++] = l; if (i && r) { const e = (l * nx + i) * nr + r; idx.push(e, e - 1, e - nr, e - nr, e - 1, e - nr - 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); return g;
    };
    const hi = this.game.quality.high, fine = this.veilFine = grid(hi ? 96 : 60, 15, 3), far = this.veilFar = grid(hi ? 40 : 28, 7, 2), O = this.game.ocean.u, val = (value) => ({ value });
    // every curl reads its own line of swell: these change from draw to draw, the way the ocean does it
    const u = this.vu = { uWave: val(O.uWave.value), uX0: val(0), uStep: val(1), uC0: val(0), uCols: val(2), fxPeel: val(0), fxDir: val(1), fxAmt: val(1), fxFar: val(0), fxSpan: { value: new THREE.Vector2(-1e6, 1e6) } };
    const m = this.veilMat = mat(HEAD + /* glsl */`
      uniform sampler2D fxNoise; uniform float fxAmt,fxFar; uniform vec2 fxSpan; out vec4 vS; out vec3 vAm,vSu,vP; out float vDen,vRise;
      vec3 veil(float x,float r,float l,out vec4 m,out vec3 v,out float gust,out float puff,out float t){ float d=(x-fxPeel)*fxDir,s=x*fxDir; vec3 q,n; m=waveMeta(int(waveCol(x)+0.5)); float over=smoothstep(0.25,0.65,m.y)*smoothstep(9.0,1.5,d); waveAt(x,14.6+0.6*l+2.0*over,q,n); // from the back of a throwing lip, never into the tube
        // gusts travel down the line and lean on the lip; between them it barely smokes
        gust=smoothstep(0.38,0.68,textureLod(fxNoise,vec2(s*0.013-fxT*0.035,fxT*0.021),0.0).r); puff=smoothstep(0.34,0.68,textureLod(fxNoise,vec2(s*0.047-fxT*0.05,fxT*0.05+l*0.37),0.0).r);
        t=r*(0.24+0.85*gust+0.35*puff+0.10*l)*(1.0+0.5*fxFar); return fx_fly(q+vec3(0.0,0.01,0.0),vec3(1.2*fxDir,0.9+2.0*gust+1.5*puff+0.5*l,0.5-0.6*l),2.0,1.3,t,v); }
      void main(){ float d=mix(-9.0,58.0,position.x), x0=fxPeel+d*fxDir, x=clamp(x0,fxSpan.x,fxSpan.y-0.6), r=position.y, l=position.z, gust,puff,t,g1,p1,t1; vec4 m,m1; vec3 v,v1; vec3 p1w=veil(x+0.5,r,l,m1,v1,g1,p1,t1), p=veil(x,r,l,m,v,gust,puff,t);
        // seen along its own surface a veil folds over and draws a hard hem: let it go before that
        vRise=smoothstep(0.04,0.42,abs(dot(normalize(cross(p1w-p,v)),normalize(p-cameraPosition))));
        float steep=mix(0.45,1.0,smoothstep(0.1,0.7,m.y)); vDen=fxAmt*(1.0+0.9*fxFar)*(0.10+1.1*gust)*(0.30+0.90*puff)*steep*smoothstep(-8.0,1.0,d)*(1.0-smoothstep(18.0,52.0,d))*smoothstep(1.2,3.5,m.x)*(1.0-smoothstep(0.0,1.5,abs(x-x0)));
        vP=p; vS=vec4(x*fxDir,r,l,t); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(p-cameraPosition),1.0); fx_sprayLight(p,vAm,vSu); vSu*=1.5; vAm+=uBio*vec3(0.0,0.10,0.12)*(1.0-r); }`,
    SKY_GLSL + WATER + /* glsl */`
      in vec4 vS; in vec3 vAm,vSu,vP; in float vDen,vRise; out vec4 o; uniform sampler2D fxNoise; uniform float fxT;
      // the pattern is stamped at the lip and carried off: noise is read at the moment each bit of mist was born
      void main(){ if(vDen<0.002) discard; float x=vS.x+vS.z*7.7, r=vS.y, tb=fxT-vS.w; float a=texture(fxNoise,vec2(x*0.115,tb*0.16+vS.z*0.31)).r, b=texture(fxNoise,vec2(x*0.33,tb*0.34)).b, c=texture(fxNoise,vec2(x*0.65,tb*0.9)).r;
        float s=smoothstep(0.34+0.30*r,0.86,0.55*a+0.27*b+0.18*c); float e=1.0-r; float tau=vDen*vRise*s*e*e*smoothstep(0.0,0.06,r+0.02)*2.2*smoothstep(1.0,4.0,length(vP-uCam)); if(tau<0.003) discard; o=fx_water(vAm,vSu,tau,0.45); }`, u);
    for (const s of this.slots) { s.mesh = add(this.game.scene, far, m, 5); s.mesh.visible = false; s.mesh.onBeforeRender = () => this._dress(s); }
  }
  // hand one curl and its line of swell to the veil shader, just before it is drawn
  _dress(s) { const u = this.vu, L = s.line || this.game.ocean.lines[0]; u.uWave.value = L.tex; u.uX0.value = L.x0 ?? this.game.ocean.u.uX0.value; u.uStep.value = L.step; u.uC0.value = L.mid; u.uCols.value = L.cols; u.fxPeel.value = s.X; u.fxDir.value = s.side; u.fxAmt.value = s.f; u.fxFar.value = 1 - s.near; u.fxSpan.value.set(s.x0, s.x1); this.veilMat.uniformsNeedUpdate = true; }
  _veils() {
    const o = this.game.ocean; for (const s of this.slots) {
      if (!s.brk) continue; s.line = null; for (const L of o.lines) if (L.k === s.brk.k) s.line = L; const L = s.line; s.mesh.visible = false; if (!L || !L.shown || s.D > 240) continue;
      s.x0 = o.colX(L, L.a + 1); s.x1 = o.colX(L, L.b - 1); s.mesh.visible = s.x1 > Math.min(s.X, s.X + 58 * s.side) && s.x0 < Math.max(s.X, s.X + 58 * s.side); s.mesh.geometry = s.near > 0.3 ? this.veilFine : this.veilFar;
    }
  }
  _comb(mat, HEAD, n) {
    const g = new THREE.InstancedBufferGeometry(); quad(g); g.instanceCount = n; const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = i + 0.5; g.setAttribute('aI', new THREE.InstancedBufferAttribute(s, 1));
    this.cu = { fxPeel: { value: 0 }, fxDir: { value: 1 }, fxAmt: { value: 0 } }; this.cb = null;
    return add(this.game.scene, g, mat(HEAD + DROP_VS + /* glsl */`
      in float aI; uniform sampler2D fxNoise; uniform float fxAmt;
      void main(){ float s=fx_h11(aI), life=0.7+0.7*fx_h11(aI+0.3), T=fxT/life+s*17.0, cyc=floor(T), t=(T-cyc)*life, h=fx_h11(aI*1.7+cyc*0.377), P=fxPeel*fxDir;
        // home is a spot on the ground; the window of lit wave slides over it
        float d=mod(h*50.0+aI*3.3-P,50.0)-2.0, x=(P+d)*fxDir; vec3 q,n; waveAt(x,14.2+1.2*fx_h11(aI+cyc)+2.4*smoothstep(0.25,0.65,waveMeta(int(waveCol(x)+0.5)).y)*smoothstep(9.0,1.5,d),q,n);
        float gust=smoothstep(0.30,0.78,textureLod(fxNoise,vec2(x*fxDir*0.013-fxT*0.035,fxT*0.021),0.0).r); vec3 v; vec3 p=fx_fly(q,vec3(1.5*(h-0.3)*fxDir,1.4+3.2*s*(0.4+gust),1.0*(h-0.6)),0.9+0.9*h,6.5,t,v); float a=t/life;
        fx_streak(p,v,0.006+0.010*s*s,fxAmt*smoothstep(0.0,0.08,a)*(1.0-smoothstep(0.55,1.0,a))*(0.15+0.85*gust)*(1.0-smoothstep(18.0,46.0,d)),s); }`, DROP_FS, this.cu), 8);
  }
  // the comb belongs to the nearest curl on the line you are on, and thins out before it changes its mind
  _combs(dt) {
    let b = null; for (const s of this.slots) if (s.keep && s.brk && s.brk.k === this.game.wave.k && s.D < 60 && (!b || s.D < b.D)) b = s; const c = this.cu, a = c.fxAmt, same = b && this.cb === b.brk && c.fxDir.value === b.side;
    a.value = damp(a.value, same ? b.f * this.u.fxCling.value : 0, same ? 4 : 9, dt); if (!same && a.value < 0.02) { this.cb = b ? b.brk : null; if (b) { c.fxDir.value = b.side; c.fxPeel.value = b.X; } } if (this.cb) { const X = this.cb.curl(c.fxDir.value); if (same || Math.abs(X - c.fxPeel.value) < 60) c.fxPeel.value = X; } this.comb.visible = a.value > 0.01;
  }
  // -------------------------------------------------------------- under water
  _bubbles(mat, HEAD, n) {
    const g = new THREE.InstancedBufferGeometry(); quad(g); g.instanceCount = n; const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = i + 0.5; g.setAttribute('aI', new THREE.InstancedBufferAttribute(s, 1));
    const o = add(this.game.scene, g, mat(HEAD + /* glsl */`
      in float aI; uniform vec3 fxHome; uniform float fxUnder; out vec2 vC; out float vA;
      void main(){ float s=fx_h11(aI), h=fx_h11(aI+0.7), life=0.9+1.1*h, T=fxT/life+s*9.0, t=fract(T), c=floor(T); float an=6.283*fx_h11(aI+c*0.31)+fxT*(1.6-1.2*t)*(s-0.3), R=(0.25+2.6*fx_h11(aI*0.7+c))*(0.35+0.75*t);
        vec3 p=fxHome+vec3(cos(an)*R,-1.3+3.4*t*(0.5+s)+0.10*sin(fxT*7.0+aI),sin(an)*R*0.8); vec4 m=vec4(mat3(viewMatrix)*(p-cameraPosition),1.0); if(m.z>-0.6) CULL m.xy+=position.xy*(0.018+0.085*s*s*s)*(0.7+0.5*t); vC=position.xy; vA=fxUnder*sin(3.14159*t); gl_Position=projectionMatrix*m; }`,
    SKY_GLSL + /* glsl */`
      in vec2 vC; in float vA; out vec4 o;
      void main(){ float r=length(vC); if(r>1.0) discard; float ring=smoothstep(0.55,0.92,r)*(1.0-smoothstep(0.92,1.0,r)), hi=smoothstep(0.38,0.0,length(vC-vec2(-0.30,0.42))); vec3 c=(uLit*1.6+uFoam*1.2)*(0.5+0.5*uAmb)+uSunCol*0.5; float a=(0.10+0.65*ring+0.9*hi)*vA; o=vec4(c*3.0*a,a*0.5); }`, null, false), 9); o.visible = false; return o;
  }

  // ================================================================== emission
  _read(a) { // snapshot of the rider: p0-2 fwd3-5 right6-8 up9-11 vel12-14 carve15 spray16 water17-19
    const r = this.game.rider, e = r.s?.eU, f = this.game.wave.flow; a[0] = r.p.x; a[1] = r.p.y; a[2] = r.p.z; a[3] = r.fwd.x; a[4] = r.fwd.y; a[5] = r.fwd.z; a[6] = r.right.x; a[7] = r.right.y; a[8] = r.right.z; a[9] = r.up.x; a[10] = r.up.y; a[11] = r.up.z; a[12] = r.vel.x; a[13] = r.vel.y; a[14] = r.vel.z; a[15] = r.carve; a[16] = r.spray;
    a[17] = 0; a[18] = e ? e.y * f : 0; a[19] = e ? e.z * f : 0;
  }
  drop(x, y, z, vx, vy, vz, t0, life, size, k = 0.7, g = 9.8, ring = this.drops.own) { this.drops.put(ring, x, y, z, vx, vy, vz, t0, life, size, k, g, Math.random()); }
  puff(x, y, z, vx, vy, vz, t0, life, size, dens, k = 2.6, g = 0.6, ring = this.mist.own) { this.mist.put(ring, x, y, z, vx, vy, vz, t0, life, size, k, g, Math.floor(clamp(dens, 0, 1.9) * 64) + Math.random() * 0.98); }

  // one launch velocity, in the frame _rail() stands in: outward, up, back along the board
  _throw(i, out, up, bk) { const V = this.V, F = this.F; V[i] = F[0] + F[3] * out + F[6] * up - F[9] * bk; V[i + 1] = F[1] + F[4] * out + F[7] * up - F[10] * bk; V[i + 2] = F[2] + F[5] * out + F[8] * up - F[11] * bk; }

  // the drift every one-shot starts from: on a wave a share of the ride's speed plus z0, in the open half the board's and half the water's
  _base(k, z0, open = this.open) { const r = this.game.rider; this.bx = r.vel.x * lerp(k, 0.5, open); this.bz = lerp(z0, 0.5 * r.vel.z + 0.4 * this.game.wave.flow, open); }

  // ploughing through white water: a wing of it off either rail, K 0..1 how hard
  _plough(s, t, h, K) {
    const F = this.F, V = this.V, v = Math.hypot(s[12], s[13], s[14]), link = this.wings, y = 0.60 + 0.35 * K, l = 0.85 + 0.2 * Math.sin(this.path * 1.9) + 0.12 * Math.sin(this.path * 4.7); this.path += v * h; this.wings = true; this.cut = true; this.skirt = false;
    F[0] = s[12] * 0.72; F[1] = s[13] * 0.35; F[2] = s[14] * 0.72 + s[19] * 0.22; F[6] = s[9] * 0.4; F[7] = s[10] * 0.4 + 0.6; F[8] = s[11] * 0.4; F[9] = s[3]; F[10] = s[4]; F[11] = s[5]; V[9] = s[3] * -0.3; V[10] = s[4] * -0.3; V[11] = s[5] * -0.3;
    for (let c = 0; c < 2; c++) { const o = c ? 1 : -1, seed = c ? 0.13 : 0.61; F[3] = s[6] * o; F[4] = s[7] * o; F[5] = s[8] * o;
      this._throw(0, 1.0, 1.0 + 0.8 * K, 0); this._throw(3, 2.8 + 1.6 * K, (2.8 + 3.0 * K) * l, 0.5); this._throw(6, 3.2 + 2.4 * K, (4.2 + 5.0 * K) * l, 1.2);
      this._col(c ? SKIRT : RAIL, link, s[0] + s[3] * 0.45 + s[6] * o * 0.2 + s[9] * y, s[1] + s[4] * 0.45 + s[7] * o * 0.2 + s[10] * y, s[2] + s[5] * 0.45 + s[8] * o * 0.2 + s[11] * y, t, 0.45 + 0.45 * K, 0.6 + 1.5 * K, this.path + 40 * c, seed, 0.8, 0); }
  }

  // one slice of rail: a column of each sheet plus the drops and mist that shake loose from it
  _rail(s, t, h) {
    if (this.plough > 0.1) return this._plough(s, t, h, this.plough); this.wings = false;
    const R = Math.random, V = this.V, carve = s[15], v = Math.hypot(s[12], s[13], s[14]), run = smooth(6, 13, v), B = this.bst;
    const sg = -Math.sign(carve); if (sg && sg !== this.side && Math.abs(carve) > 0.3) { this.side = sg; this.cut = true; }
    this.ramp = this.cut ? 0 : Math.min(1, this.ramp + h * 14); const flat = smooth(0.55, 0.95, s[10]), up1 = lerp(1, 0.46, flat), S = Math.max(s[16], B * 0.9) * this.ramp, trim = 0.10 * run, A = Math.max(S, trim), o = this.side, push = o * (0.25 + 0.75 * smooth(0.2, 1.2, Math.abs(carve)));
    // water leaves from under the tail, past the outside rail
    const bx = s[0] - s[3] * 0.62 + s[6] * o * 0.10 + s[9] * 0.02, by = s[1] - s[4] * 0.62 + s[7] * o * 0.10 + s[10] * 0.02, bz = s[2] - s[5] * 0.62 + s[8] * o * 0.10 + s[11] * 0.02;
    // "up" for spray leans from the board's normal toward the real sky
    let nx = s[9] * 0.55, ny = s[10] * 0.55 + 0.75, nz = s[11] * 0.55; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const O = this.open, wx = s[12] * 0.52, wy = s[13] * 0.22 + s[18] * 0.22, wz = lerp(s[14] * 0.22 + s[19] * 0.22, s[14] * 0.50 + s[19] * 0.40, O), e = (1 + 0.75 * B); let ox = s[6] * push, oy = s[7] * push, oz = s[8] * push;
    const bk = Math.min(0, ox * this.tx + oz * this.tz) * 0.45; ox -= this.tx * bk; oz -= this.tz * bk; // backwards throw is softened so the fan stays in shot
    const F = this.F; F[0] = wx; F[1] = wy; F[2] = wz; F[3] = ox * e; F[4] = oy * e; F[5] = oz * e; F[6] = nx * e; F[7] = ny * e; F[8] = nz * e; F[9] = s[3]; F[10] = s[4]; F[11] = s[5];
    this.path += v * h; const link = !this.cut; this.cut = false;
    this._throw(0, 0.3 + 1.4 * S, 0.5 + 0.4 * S, 0); this._throw(3, 0.5 + 4.6 * S, 0.9 + 3.0 * S * up1, 0.3); this._throw(6, 0.6 + 4.8 * S, 1.7 + 6.6 * S * up1, 0.6); V[9] = s[3] * -0.22; V[10] = s[4] * -0.22; V[11] = s[5] * -0.22;
    this._col(RAIL, link, bx, by, bz, t, 0.42 + 1.05 * A, (0.30 + 1.9 * S) * run, this.path, 0.13, 0.85, 0.9 * O);
    // a second, lower and wider skirt gives the fan thickness and parallax
    if (S > 0.1) { this._throw(0, 0.8 + 2.4 * S, 0.3, 0); this._throw(3, 1.0 + 6.6 * S, 0.6 + 1.6 * S * up1, 0.8); this._throw(6, 1.0 + 7.4 * S, 1.2 + 4.0 * S * up1, 1.6); V[9] = s[3] * 0.5; V[10] = s[4] * 0.5; V[11] = s[5] * 0.5; this._col(SKIRT, this.skirt, bx, by, bz, t, 0.35 + 0.8 * S, 1.5 * smooth(0.1, 0.55, S) * run, this.path + 40, 0.61, 1.0, 0.9 * O); this.skirt = true; } else this.skirt = false;
    // loose drops: launched with the sheet, so they ride its fingers and outlive it
    let n = (40 * run + 2700 * S * S) * h * this.Q + R(); for (; n >= 1; n--) { const r = Math.sqrt(R()), g = 1 - r, j = 0.8 + 2.6 * S; this._throw(0, 0.3 + 1.4 * S, 0.4, 0); this._throw(3, 0.5 + 5.2 * S, 0.9 + 3.0 * S * up1, 0.3); this._throw(6, 0.6 + 5.6 * S, 1.9 + 7.2 * S * up1, 0.6);
      const k = 0.82 + 0.4 * R(), f = R() * 0.7 - 0.1; const vx = (V[0] * g * g + V[3] * 2 * g * r + V[6] * r * r) * k + (R() - 0.5) * j, vy = (V[1] * g * g + V[4] * 2 * g * r + V[7] * r * r) * k + (R() - 0.5) * j, vz = (V[2] * g * g + V[5] * 2 * g * r + V[8] * r * r) * k + (R() - 0.5) * j;
      this.drop(bx + s[3] * f, by + s[4] * f, bz + s[5] * f, vx, vy, vz, t - R() * h, 0.45 + 0.9 * R() * (0.4 + A), 0.004 + 0.011 * R() ** 4 * (0.5 + S), 0.5 + 0.8 * R()); }
    // hard over in the open: a thin rooster of drops stands up off the fins and hangs over the wake
    n = 520 * O * smooth(0.40, 0.95, S) * h * this.Q + R(); for (; n >= 1; n--) { const k = Math.sqrt(R()), a = 2.6 + 4.4 * k; this.drop(bx, by, bz, wx + s[6] * o * 0.9 * k + nx * a + (R() - 0.5) * 0.7, wy + ny * a, wz + s[8] * o * 0.9 * k + nz * a + (R() - 0.5) * 0.7, t - R() * h, 0.7 + 0.6 * R(), 0.005 + 0.008 * R() * R(), 0.55); }
    n = 60 * S * h * this.Q + R(); for (; n >= 1 && S > 0.12; n--) { const r = 0.35 + 0.65 * R(), k = 0.75 + 0.4 * R(); const j = 1.2 + 3.0 * S; this.puff(bx, by + 0.1, bz, lerp(V[3], V[6], r) * k + (R() - 0.5) * 2 * j, lerp(V[4], V[7], r) * k + (R() - 0.4) * j, lerp(V[5], V[8], r) * k + (R() - 0.5) * 2 * j, t, 0.5 + 0.7 * R(), 0.40 + 0.7 * S * R(), 0.025 + 0.06 * S, 1.8 + 1.4 * R(), 1.6); }
  }

  _trail(s, i, k, sd, up) { const V = this.V; const l = lerp(0.7, k, 0.5); V[i] = s[12] * l + s[6] * sd; V[i + 1] = s[13] * k + s[7] * sd + up; V[i + 2] = s[14] * lerp(k, l, this.open) + s[8] * sd; }
  // off the board in the air: the lip's water strung out behind the tail, then drips
  _wet(s, t, h, airT) {
    const R = Math.random, V = this.V, O = this.open, S = this.torn * smooth(lerp(0.55, 0.42, O), 0, airT), w = 1 - 0.55 * O, bx = s[0] - s[3] * 0.8, by = s[1] - s[4] * 0.8, bz = s[2] - s[5] * 0.8, o = Math.sin(this.path * 1.1) > 0 ? 1 : -1;
    if (S > 0.03) {
      this.path += Math.hypot(s[12], s[13], s[14]) * h;
      this._trail(s, 0, 0.45, -1.5 * w, 0); this._trail(s, 3, 0.72, 0.2, 0.7 - 0.5 * O); this._trail(s, 6, 0.50, 1.9 * w, 0.1); V[9] = s[6] * 0.42; V[10] = s[7] * 0.42; V[11] = s[8] * 0.42;
      this._col(RAIL, !this.cut, bx - s[6] * 0.21, by - s[7] * 0.21, bz - s[8] * 0.21, t, 0.55 + 0.5 * S * (1 - 0.5 * O), (1.6 - 0.5 * O) * S, this.path, 0.13, 0.9, O > 0.5 ? 2 : 0); this.cut = false;
    } else this.cut = true;
    let n = (110 * Math.exp(-airT * 1.7) + 700 * S) * h * this.Q + R(); for (; n >= 1; n--) { const f = R() * 1.7 - 0.9, q = (R() - 0.5) * 0.4, k = lerp(0.97, 0.6, S * R()); this.drop(s[0] + s[3] * f + s[6] * q, s[1] + s[4] * f + s[7] * q - 0.04, s[2] + s[5] * f + s[8] * q, s[12] * k + (R() - 0.5) * 0.9, s[13] * k - 0.3 * R(), s[14] * k + (R() - 0.5) * 0.9, t, 0.7 + 0.7 * R(), 0.007 + 0.009 * R(), 0.35); }
  }

  // --------------------------------------------------------- one-shot moments
  // A crown: sheet thrown from all round the board in one instant, thinning at nose and tail so it opens as two wings.
  // On open water (kind 2) it is seen from behind and all at once: low, wide and ragged, or it stands there like a glass bowl.
  _crown(p, P, n0, f, rt, seed, kind = 1) { // drifts with bx, bz
    const V = this.V, R = Math.random, t = this.t, n = 44, wide = kind > 1.5 ? 1 : 0; let nx = n0.x * 0.5, ny = n0.y * 0.5 + 0.8, nz = n0.z * 0.5; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const dir = (i, a, out, up) => { const c = Math.cos(a) * 0.8, q = Math.sin(a); V[i] = this.bx + (f.x * c + rt.x * q) * out + nx * up; V[i + 1] = (f.y * c + rt.y * q) * out + ny * up; V[i + 2] = this.bz + (f.z * c + rt.z * q) * out + nz * up; };
    for (let i = 0; i < n; i++) { const a = i / (n - 1) * TAU, lump = 0.75 + 0.25 * Math.sin(a * 3 + seed * 9) + 0.2 * Math.sin(a * 7 + seed * 23) + 0.34 * wide * Math.sin(a * 11 + seed * 41), side = 0.55 + 0.45 * Math.abs(Math.sin(a)), c = Math.cos(a) * 0.75, q = Math.sin(a) * 0.24;
      dir(0, a, 0.8 + 1.0 * P, 0.4); dir(3, a, 1.4 + 3.4 * P * side, (1.0 + 3.2 * P) * side); dir(6, a, (1.6 + 3.4 * P * side) * (1 + 0.5 * wide * lump), (1.8 + 7.4 * P * lump) * side * (1 - 0.42 * wide)); V[9] = V[10] = V[11] = 0;
      this._col(BURST, i > 0, p.x + f.x * c + rt.x * q, p.y + f.y * c + rt.y * q + 0.02, p.z + f.z * c + rt.z * q, t, 0.55 + 0.75 * P, (1.0 + 1.3 * P) * smooth(0.12, 0.65, Math.abs(Math.sin(a))), a * 1.5, seed, 0.75, kind); }
    for (let i = 0; i < 340 * P * this.Q; i++) { const a = R() * TAU, k = 0.35 + 0.9 * Math.sqrt(R()), side = 0.55 + 0.45 * Math.abs(Math.sin(a)); dir(3, a, (1.4 + 3.8 * P) * k * side, (1.2 + 7.6 * P) * k * side); const c = Math.cos(a) * 0.75, q = Math.sin(a) * 0.24; this.drop(p.x + f.x * c + rt.x * q, p.y + f.y * c + rt.y * q + 0.05, p.z + f.z * c + rt.z * q, V[3], V[4], V[5], t + R() * 0.05, 0.5 + 0.9 * R(), 0.006 + 0.016 * R() * R(), 0.6); }
    for (let i = 0; i < 17 * P * this.Q * (1 - 0.35 * wide); i++) { const a = R() * TAU, k = 0.6 + 0.6 * R(); dir(3, a, (1.2 + 3.0 * P) * k * (1 + 0.5 * wide), (0.8 + 4.2 * P) * k * (1 - 0.6 * wide)); this.puff(p.x + f.x * Math.cos(a) * 0.6 + V[3] * 0.04, p.y + 0.15 + V[4] * 0.04, p.z + f.z * Math.cos(a) * 0.6 + rt.z * Math.sin(a) * 0.2 + V[5] * 0.04, V[3], V[4], V[5], t + 0.1 * R(), 0.9 + 1.1 * R(), (0.5 + 0.8 * P * R()) * (1 - 0.3 * wide), (0.08 + 0.10 * P) * (1 - 0.45 * wide), 2.1 + R(), 1.2); }
  }
  // A fan thrown off the top in one crisp stroke: rays spread across the way you travel, from over the rider's head (a = 0) to
  // out the back (a > 0; in the open, to either side). Drifts with bx, bz.
  _fan(p, P, a0, a1, n, life, dens, seed, under = 0, lift = 1) { // under: 1 beneath a throwing lip, where up is water and the way out is the beach
    const V = this.V, t = this.t, R = Math.random, tx = this.tx, tz = this.tz, O = this.open, w = this.game.wave.dir || 1, sx = -tz * O, sz = lerp(1, tx, O); // s: sideways. On a wave always toward it
    for (let i = 0; i < n; i++) { const q = i / (n - 1), a = lerp(a0, a1, q), tp = smooth(0, 0.22, q) * smooth(1, 0.80, q), lump = 0.86 + 0.16 * Math.sin(q * 17 + seed * 31) + 0.10 * Math.sin(q * 41 + seed * 7), arch = (0.62 + 0.38 * Math.sin(Math.PI * clamp(q * 0.9 + 0.12, 0, 1))) * (0.6 + 0.4 * tp), sp = P * lump * arch, c = Math.cos(a), sn = Math.sin(a), lean = -0.22 * lerp(sn, Math.abs(sn), O);
      const d = (j, k, up) => { V[j] = this.bx + tx * lean * sp * k + sx * sn * sp * k; V[j + 1] = c * sp * k + up * lift * (1 - 0.75 * under); V[j + 2] = this.bz + tz * lean * sp * k + sz * sn * sp * k; }; d(0, 0.10, 3.6); d(3, 0.55, 3.2); d(6, 1.0, 2.4); V[9] = V[10] = V[11] = 0; // the face itself carries the root up and over the lip
      const back = -0.35 * (q - 0.3), out = lerp(0.35 * q - 0.1, 0.5 * (q - 0.5), O); this._col(BURST, i > 0, p.x + tx * back + sx * out, p.y + 0.06 + 0.25 * q * (1 - O), p.z + tz * back + sz * out, t, life * (0.85 + 0.15 * lump), dens * tp, q * (a1 - a0) * 2.2, seed, 0.62, 1);
      if (i % 2 === 0) for (let j = 0; j < 5 * this.Q; j++) { const k = 0.7 + 0.42 * R(); d(3, k, 0.5); this.drop(p.x, p.y + 0.1, p.z, V[3] + (R() - 0.5), V[4] + (R() - 0.5), V[5] + (R() - 0.5), t, 0.8 + 0.7 * R(), 0.006 + 0.014 * R() * R(), 0.55); } }
  }
  _snap(e) {
    const r = this.game.rider, P = e.power; this.boost = 0.40; this.boostP = 0.50 + 0.50 * P;
    const o = this._o; o.x = r.p.x - r.fwd.x * 0.7; o.y = r.p.y - r.fwd.y * 0.7; o.z = r.p.z - r.fwd.z * 0.7;
    const un = smooth(0.3, 0.6, this.game.wave.hollow(r.p.x)) * smooth(14.5, 9.5, r.d), a0 = lerp(-0.55, -2.05, un), a1 = lerp(0.95, -0.55, un);
    this._base(0.60, lerp(1.9, -2.6, un)); this._fan(o, (5.0 + 5.4 * P) * (1 - 0.25 * un), a0, a1, 40, 0.95 + 0.55 * P, 1.1 + 0.9 * P, Math.random(), un);
    for (let i = 0; i < (8 + 16 * P) * this.Q; i++) { const R = Math.random, a = lerp(a0, a1, R()), sp = (4 + 5.5 * P) * (0.5 + 0.7 * R()); const j = 0.09 * R(); this.puff(o.x + (R() - 0.5) * 0.7, o.y + 0.2 + Math.cos(a) * sp * j, o.z + Math.sin(a) * sp * j, r.vel.x * 0.5 + (R() - 0.5) * 2, Math.cos(a) * sp + 1.5, Math.sin(a) * sp + 1.5, this.t + 0.16 * R(), 1.2 + 1.2 * R(), 0.6 + 0.8 * P * R(), 0.05 + 0.08 * P, 1.7 + R(), 0.9); }
  }
  _launch(e) {
    const r = this.game.rider, P = sat((e.up - 1.5) / 7), R = Math.random; this.boost = 0; this.loose = !!e.open; if (e.open) return this._flick(e, P, r); this.torn = 0.45 + 0.55 * P; this._base(0.62, 1.9, 0);
    this._fan(e.p, 2.6 + 4.2 * P, -1.1, 1.2, 26, 0.6 + 0.4 * P, 0.7 + 0.7 * P, R());
    for (let i = 0; i < (5 + 9 * P) * this.Q; i++) this.puff(e.p.x - R() * 0.8 * this.tx, e.p.y + 0.1, e.p.z + (R() - 0.5) * 0.5, r.vel.x * 0.6 + (R() - 0.5) * 2, (1 + 4 * P) * R(), (R() - 0.2) * 3, this.t + 0.14 * R(), 1 + R(), 0.5 + 0.5 * R(), 0.07 + 0.07 * P, 2.2, 0.8);
  }
  // off the back of a swell: the crest is flicked up behind you, low and fine, and the wind takes it
  _flick(e, P, r) {
    const R = Math.random, tx = this.tx, tz = this.tz; this.torn = 0.5 + 0.5 * P; this._base(0.62, 1.9, 1); const x = e.p.x - tx * 0.5, z = e.p.z - tz * 0.5, o = this._o; o.x = x; o.y = e.p.y; o.z = z;
    this._fan(o, 1.6 + 3.0 * P, -1.25, 1.25, 24, 0.50 + 0.35 * P, 0.45 + 0.5 * P, R(), 0, 0.35 + 0.5 * P);
    for (let i = 0; i < (60 + 130 * P) * this.Q; i++) { const q = R() - 0.5, k = R(); this.drop(x - tz * q * 0.9, e.p.y + 0.05, z + tx * q * 0.9, this.bx + tx * (R() - 0.3) * 2 - tz * q * 3.2, (0.8 + 1.4 * P) + (1.6 + 4.2 * P) * k * k, this.bz + tz * (R() - 0.3) * 2 + tx * q * 3.2, this.t + 0.16 * R(), 0.6 + 0.8 * R(), 0.004 + 0.010 * R() * R(), 0.7); }
    for (let i = 0; i < (3 + 6 * P) * this.Q; i++) this.puff(x - tz * (R() - 0.5), e.p.y + 0.1, z + tx * (R() - 0.5), this.bx + (R() - 0.5) * 2, (0.8 + 2.6 * P) * R(), this.bz + (R() - 0.5) * 2, this.t + 0.14 * R(), 0.9 + 0.8 * R(), 0.5 + 0.5 * R(), 0.05 + 0.05 * P, 2.0, 0.7);
  }
  _land(e) {
    const r = this.game.rider, P = sat(0.22 + (e.impact || 0) * 0.055 + (e.peak || 0) * 0.085) * lerp(1.12, 0.92, e.q); this._base(0.55, 1.2, e.open ? 1 : 0); this._crown(e.p, P, r.up, r.fwd, r.right, Math.random(), e.open ? 2 : 1);
    this.boost = 0.34; this.boostP = 0.35 + 0.45 * P; this.game.ocean.stamp?.(e.p.x, r.u, 0.9 + 1.3 * P, 0.5 + 0.5 * P);
  }
  _pump(e) {
    if (e.q < 0.2) return; const r = this.game.rider, q = e.q * (0.5 + 0.5 * e.charge), R = Math.random, f = r.fwd, n = r.up; this.boost = Math.max(this.boost, 0.16 + 0.1 * q); this.boostP = Math.max(this.bst, 0.42 * q); this._base(0.45, r.vel.z * 0.3);
    for (let i = 0; i < 70 * q * this.Q; i++) { const k = 0.4 + R(); this.drop(e.p.x - f.x * 0.9, e.p.y - f.y * 0.9, e.p.z - f.z * 0.9, this.bx - f.x * 2.5 * k + (R() - 0.5), n.y * (1.5 + 4.2 * q) * k + (R() - 0.5), this.bz - f.z * 2.5 * k * this.open + n.z * 2 * k + (R() - 0.5) * 1.6, this.t + R() * 0.07, 0.45 + 0.6 * R(), 0.006 + 0.010 * R(), 0.7); }
    for (let i = 0; i < 2 * q * this.Q; i++) this.puff(e.p.x - f.x * (0.6 + R()), e.p.y + 0.1, e.p.z - f.z * (0.6 + R()), r.vel.x * (0.3 + 0.3 * R()), 1.5 + 2.5 * q * R(), lerp((R() - 0.3) * 3, this.bz + R() - 0.5, this.open), this.t + 0.08 * R(), 0.6 + 0.5 * R(), 0.32 + 0.25 * R(), 0.06, 2.4);
  }
  _splash(p, P) { // where the water really is: on a face, never up in the lip
    const r = this.game.rider, w = this.game.wave, O = this.open, uu = O < 0.5 ? clamp(r.u, U.TROUGH, U.HIGH) : r.u, s = w.sample(p.x, uu, this.smp, r.k); this._base(0, 1.2); this.bx = lerp(8 * this.tx, this.bx, O); const k = O > 0.5 ? 2 : 1; P *= 1 - 0.25 * O; this._crown(s.p, P, s.n, s.eX, s.eU, Math.random(), k); this.bx += 0.5 * this.tx; this._crown(s.p, P * 0.6, s.n, s.eX, s.eU, Math.random(), k); this.game.ocean.stamp?.(p.x, uu, 2.2, 1);
  }

  // Head on into white water: it goes up in front of you once, then opens in two wings until you are through.
  _white(dt, t) {
    const r = this.game.rider, w = this.game.wave, R = Math.random, F = r.mode === 'ride' ? r.foam * smooth(6, 12, r.speed) : 0, f = r.fwd, a = r.right, p = r.p, was = this.wet; this.punchT += dt; this.wet = F;
    // how squarely are we meeting it? Riding along in front of the foam only gets your ankles wet
    const across = Math.abs(f.z) * (f.z > 0 ? 1 : 0.6), K = this.plough = F < 0.12 ? 0 : F * smooth(0.12, 0.7, across) * lerp(0.7, 1, smooth(9, 16, r.speed)); if (F < 0.12) return;
    const bx = r.vel.x * 0.80, bz = r.vel.z * 0.80 + 0.16 * w.flow, y = p.y + 0.65;   // the lumps of white water stand that much above the wave they ride on
    if (F > 0.3 && was <= 0.3 && this.punchT > 1.1 && across > 0.35) {
      this.punchT = 0; const P = sat(0.35 + 0.65 * across * smooth(7, 17, r.speed)), o = this._o; this.bx = bx; this.bz = bz; o.x = p.x + f.x * 0.8; o.y = y; o.z = p.z + f.z * 0.8;
      const O = this.open, x = this.tx, z = this.tz, h = Math.hypot(f.x, f.z) || 1; this.open = 1; this.tx = f.x / h; this.tz = f.z / h; // to either side of where we are heading, wave or no wave
      this._fan(o, 4.6 + 3.0 * P, -1.5, 1.5, 40, 0.70 + 0.35 * P, 1.2 + 0.7 * P, R(), 0, 1.1 + 0.5 * P); this.open = O; this.tx = x; this.tz = z; this._crown(o, 0.30 + 0.35 * P, r.up, f, a, R());
      for (let i = 0; i < 26 * P * this.Q; i++) { const q = R() * 2 - 1, k = R(); this.puff(o.x + a.x * q * 0.9, y + 0.3 * R(), o.z + a.z * q * 0.9, bx + a.x * q * (2 + 3 * k), 2.0 + (3.0 + 4.0 * P) * k, bz + a.z * q * (2 + 3 * k), t + 0.12 * R(), 0.7 + 0.6 * R(), 0.30 + 0.45 * R(), 0.26 + 0.26 * R(), 1.2 + 0.8 * R(), 4.0); }
      this.game.bus.emit('punch', { power: P, p: { ...p } });
    }
    let n = (1500 * K + 160 * F) * dt * this.Q + R(); for (; n >= 1; n--) { const o = R() < 0.5 ? -1 : 1, g = R() * 1.3 - 0.2, k = R(), out = (0.9 + 3.6 * k) * o; this.drop(p.x + f.x * g + a.x * o * 0.25, y + 0.4 * K * R(), p.z + f.z * g + a.z * o * 0.25, bx + a.x * out + (R() - 0.5) * 1.4, 1.8 + (3.0 + 4.4 * K) * R() * (0.5 + 0.5 * k), bz + a.z * out + (R() - 0.5) * 1.4, t - R() * dt, 0.5 + 0.6 * R(), 0.006 + 0.014 * R() * R(), 0.6); }
    n = 26 * K * dt * this.Q + R(); for (; n >= 1; n--) { const o = R() < 0.5 ? -1 : 1, g = R() - 0.3, k = R(); this.puff(p.x + f.x * g + a.x * o * 0.4, y + 0.1, p.z + f.z * g + a.z * o * 0.4, bx + a.x * o * (1 + 2.4 * k), 1.6 + 3.0 * R(), bz + a.z * o * (1 + 2.4 * k), t, 0.5 + 0.5 * R(), 0.26 + 0.34 * R(), 0.26 + 0.20 * R(), 1.4, 4.0); }
  }

  // --------------------------------------------------------- where the lip lands
  // One curl. A curl running toward -x is the same thing seen in a mirror: d is always metres ahead of it.
  _curl(S, dt, t) {
    const w = this.game.wave, R = Math.random, m = S.side, b = S.brk, K = b.k, X = S.X, pt = this.pt, dl = this.drops.wave, ml = this.mist.wave, near = S.near, far = 1 - near;
    const H = w.height(X, K), ho = smooth(0.35, 0.7, w.hollow(X, K)), px = w.dir === m && K === w.k && b === w.breakAt(X, K) ? w.peelSpeed * m : (m > 0 ? b.vb : b.va) * m, size = clamp(H / 5, 0.5, 1.2) * smooth(0.3, 1, S.f), half = (b.b - b.a) / 2; let n;
    // the white water behind it smokes, and the breeze trails that out the back
    if (half > 14) { n = lerp(5, 7, near) * this.Q * S.f * dt + R(); for (; n >= 1; n--) { const x = X - m * Math.min(half, 13 + 46 * R() ** 1.3); w.point(x, 9 + 6.5 * R(), pt, K); this.puff(x, pt.y + 0.15 + 0.5 * far, pt.z, m * R(), 1.1 + 1.5 * R(), 0.6 * R(), t, 1.7 + 1.3 * R(), lerp(2.3, 1.0, near) + 0.7 * R(), lerp(0.20, 0.10, near) + 0.05 * R(), 0.9, 0.25, ml); } }
    // from far off a curl is a plume: a few big puffs thrown up where it lands, blown back over the top
    if (far > 0.05) { n = (5 + 7 * ho) * far * smooth(SIGHT, SIGHT * 0.7, S.D) * this.Q * S.f * dt + R(); for (; n >= 1; n--) { const d = 2 - 12 * R() ** 1.8, x = X + d * m; this.puff(x, H * lerp(0.55, 0.95, R()), w.crestZ(x, K) - (0.5 + 0.7 * R()) * H, px * 0.4, (1.6 + 2.8 * R()) * (0.7 + 0.5 * ho), -1 + 2 * R(), t, 1.5 + 1.0 * R(), (1.3 + 1.1 * R()) * size, 0.34 + 0.30 * R(), 1.1 + 0.6 * R(), 0.9, ml); } }
    if (near < 0.05 || S.ahead < -5) return; const Q = this.Q * near * S.f, so = 1 - ho; // the curl is often behind the lens; do not feed what nobody can see
    // the falling lip digs a trench: jets rebound toward the beach, billows roll off them
    n = 1000 * ho * size * Q * dt + R(); for (; n >= 1; n--) { const d = 1.6 - 11 * R() ** 1.6, x = X + d * m, k = R(), z = w.crestZ(x, K) - (1.30 + 0.12 * R()) * H; this.drop(x, 0.1, z, px * 0.55 + (R() - 0.35) * 4 * m, (1.5 + 6.5 * k * k) * size, -2.4 - 2.6 * R() + 2.5 * k, t - R() * dt, 0.6 + 0.8 * R(), 0.007 + 0.018 * R() * R(), 0.6, 9.8, dl); }
    n = 34 * ho * size * Q * dt + R(); for (; n >= 1; n--) { const d = 1.2 - 11 * R() ** 1.3, x = X + d * m, z = w.crestZ(x, K) - (1.32 + 0.16 * R()) * H; this.puff(x, 0.15, z, px * 0.6 + (R() - 0.5) * 2, (1.2 + 3.4 * R()) * size, -3.5 - 2.5 * R(), t, 0.9 + 0.9 * R(), 0.7 + 0.7 * R(), 0.50 + 0.4 * R(), 1.9 + R(), 0.9, ml); }
    if (near > 0.6) this.cs += dt * ho; if (this.cs > 0.10) { // splash-up sheets, one overlapping the next
      this.cs = 0; const V = this.V, sd = R(), c = 9, d0 = 1.4 - 6 * R() * R(), up = (3.2 + 3.6 * R()) * size; for (let i = 0; i < c; i++) { const q = i / (c - 1), a = (q - 0.5) * 2.2, x = X + (d0 + (q - 0.5) * 1.6) * m, z = w.crestZ(x, K) - 1.38 * H, l = 0.7 + 0.3 * Math.cos(a) + 0.2 * Math.sin(q * 19 + sd * 9); for (let j = 0; j < 3; j++) { const k = REACH[j] * up * l; V[j * 3] = px * 0.55 + Math.sin(a) * k * 0.8 * m; V[j * 3 + 1] = Math.cos(a) * k; V[j * 3 + 2] = -1.2 - 0.45 * k; } V[9] = V[10] = V[11] = 0; this._col(CURL, i > 0, x, 0.05, z, t, 0.8 + 0.3 * R(), 1.1, q * 2.4, sd, 0.8, 1); }
    }
    // and some of it kicks back inside, softening the line where curtain meets water
    n = 26 * ho * size * Q * dt + R(); for (; n >= 1; n--) { const x = X + (1 - 9 * R()) * m, z = w.crestZ(x, K) - (1.14 + 0.10 * R()) * H; this.puff(x, 0.12, z, px * 0.7 + (R() - 0.5) * 2, 0.8 + 1.2 * R(), 0.8 * R(), t, 0.7 + 0.6 * R(), 0.45 + 0.35 * R(), 0.45 + 0.3 * R(), 2.2, 0.9, ml); }
    n = 420 * ho * size * Q * dt + R(); for (; n >= 1; n--) { const x = X + (1 - 9 * R()) * m, k = R(); this.drop(x, 0.06, w.crestZ(x, K) - (1.16 + 0.08 * R()) * H, px * 0.6 + (R() - 0.4) * 3 * m, (0.8 + 3.2 * k * k) * size, 0.3 + 1.6 * R(), t - R() * dt, 0.35 + 0.4 * R(), 0.005 + 0.010 * R() * R(), 0.6, 9.8, dl); }
    n = 5 * ho * Q * dt + R(); for (; n >= 1; n--) { const x = X + (1 + 5 * R()) * m, z = w.crestZ(x, K) - (1.3 + 0.5 * R()) * H; this.puff(x, 0.15, z, px * 0.7 + 2 * R() * m, 0.3, -2.5, t, 1.6 + R(), 0.9 + 0.5 * R(), 0.13, 1.4, 0.15, ml); }
    // soft sections crumble instead: foam tumbles down the face from the lip
    n = 520 * so * size * Q * dt + R(); for (; n >= 1; n--) { const x = X + (4 - 12 * R()) * m, uu = lerp(U.TIP, U.MID, R() ** 1.7); w.point(x, uu, pt, K); this.drop(x, pt.y + 0.05, pt.z - 0.1, px * 0.5 + (R() - 0.3) * 2 * m, 0.8 + 2.6 * R(), -0.8 - 2.4 * R(), t - R() * dt, 0.4 + 0.5 * R(), 0.007 + 0.012 * R() * R(), 0.6, 9.8, dl); }
    n = 30 * so * size * Q * dt + R(); for (; n >= 1; n--) { const x = X + (3 - 11 * R()) * m, uu = lerp(U.TIP, U.MID, R() ** 1.5); w.point(x, uu, pt, K); this.puff(x, pt.y + 0.1, pt.z - 0.15, px * 0.6, 0.5 + 0.8 * R(), -3 - 2 * R(), t, 0.8 + 0.7 * R(), 0.5 + 0.5 * R(), 0.4 + 0.3 * R(), 1.8, 1.6, ml); }
  }
  // inside: a drip from the ceiling now and then, breath hanging low along the curtain
  _tube(dt, t) {
    const w = this.game.wave, r = this.game.rider, R = Math.random, T = r.tube, m = w.dir, X = w.peelX, d0 = (r.x - X) * m, Q = this.Q, pt = this.pt;
    let n = 34 * T * Q * dt + R(); for (; n >= 1; n--) { const x = X + Math.min(d0 - 2 + 7 * R(), 1.5) * m; w.point(x, 11.4 + 1.9 * R(), pt); this.drop(x, pt.y - 0.03, pt.z, r.vel.x * 0.75, -0.2, (R() - 0.5) * 0.5, t, 1.1, 0.008 + 0.010 * R(), 0.3, 8, this.drops.wave); }
    n = 4 * T * Q * dt + R(); for (; n >= 1; n--) { const x = X + Math.min(d0 - 1 + 7 * R(), 1) * m, H = w.height(x); this.puff(x, 0.2 + 0.25 * H * R(), w.crestZ(x) - (1.05 - 0.2 * R()) * H, r.vel.x * 0.8, 0.4, 0.3, t, 1.8, 0.7 + 0.5 * R(), 0.12, 0.8, 0, this.mist.wave); }
  }
  // big swell with nothing breaking on it: now and then a gust lifts a low torn line of smoke off a crest near you
  _crests(dt, t) {
    const w = this.game.wave, r = this.game.rider, R = Math.random, pt = this.pt; if (R() > 6 * this.open * dt) return;
    const k = w.k + (R() < 0.5 ? 0 : r.vel.z > 0 ? 1 : -1), x = r.x + (R() - 0.5) * 80 + r.vel.x * 1.5, S = w.state(x, k), A = smooth(1.2, 1.9, S.H); if (S.d < 40 || R() > A) return; // open swell runs from half a metre to two: only the bigger ones smoke
    for (let i = 0; i < 14 * this.Q; i++) { const q = R(); w.point(x + 9 * q, 16 + 0.8 * R(), pt, k); this.puff(pt.x, pt.y + 0.06, pt.z, 1.5 * this.tx, 0.5 + 1.0 * R(), 1.5, t + 0.5 * q, 0.6 + 0.6 * R(), 0.16 + 0.24 * R(), (0.16 + 0.16 * A * R()) * (0.4 + 0.6 * Math.sin(Math.PI * q)), 1.6, 0.6, this.mist.wave); }
  }
  // the tube breathes out: compressed air blasts its mist past you into the light
  _ring(q) { const w = this.game.wave, a = Math.random() * TAU, H = w.height(this._sx); this._sc = Math.cos(a); this._ss = Math.sin(a); this._sy = (0.45 + this._ss * q) * H; this._sz = w.crestZ(this._sx) + (-0.62 + this._sc * q) * H; }
  _spit(dt, t) {
    const w = this.game.wave, r = this.game.rider, R = Math.random, k = this.spitP * smooth(0, 0.35, this.spit), X = w.peelX, px = r.vel.x, m = w.dir;
    let n = 170 * k * this.Q * dt + R(); for (; n >= 1; n--) { this._sx = X + (1.6 - 3 * R()) * m; this._ring(0.10 + 0.26 * Math.sqrt(R())); this.puff(this._sx, this._sy, this._sz, px + (5 + 10 * R()) * m, this._ss * 1.6 + 0.6, this._sc * 1.6 - 3.0, t - R() * dt, 0.7 + 0.8 * R(), 0.9 + 0.9 * R(), 0.07 + 0.09 * k * R(), 1.1 + 0.8 * R(), 0.2); }
    n = 2600 * k * this.Q * dt + R(); for (; n >= 1; n--) { this._sx = X + (1.5 - 4 * R()) * m; this._ring(0.08 + 0.32 * Math.sqrt(R())); this.drop(this._sx, this._sy, this._sz, px + (6 + 13 * R()) * m, this._ss * 2.4 + 0.8, this._sc * 2.4 - 2.6, t - R() * dt, 0.5 + 0.8 * R(), 0.004 + 0.010 * R() * R(), 0.9 + R(), 5); }
  }

  // Which way are we going, and is there a wave under us? Everything the board throws is measured against this.
  _heading(dt) {
    const g = this.game, r = g.rider, w = g.wave, air = r.mode === 'air', riding = r.mode === 'ride' ? r.pocket : air ? (this.loose ? 0 : 1) : r.d < 90 ? 1 : 0; this.open = damp(this.open, 1 - riding, 5, dt); const O = this.open, h = Math.hypot(r.vel.x, r.vel.z) || 1;
    let x = lerp(w.dir, r.vel.x / h, O), z = r.vel.z / h * O; const l = Math.hypot(x, z) || 1; if (l > 0.05) { this.tx = x / l; this.tz = z / l; }
    // the carry turns round slowly: every drop in the air feels it
    const W = this.u.fxWind.value; W.x = damp(W.x, WIND.x * lerp(w.dir, r.vel.x / h, O), 0.8, dt);
    this.u.fxCling.value = r.mode === 'under' ? 1 : smooth(23, 19.5, r.u) * smooth(0.6, 3, r.u);
  }
  setLite(on) { this.Q = (this.game.quality.high ? 1 : 0.5) * (on ? 0.7 : 1); this.most = on ? 2 : this.slots.length; }

  update(dt) {
    const g = this.game, r = g.rider, w = g.wave, u = this.u; this.t += dt; const t = this.t; u.fxT.value = t; u.fxPeel.value = w.peelX; u.fxDir.value = w.dir; u.fxRes.value.set(g.px * (g.camera?.aspect || 1.78), g.px); u.fxTube.value = r.tube; u.fxRider.value.set(r.p.x + r.up.x * 0.65, r.p.y + r.up.y * 0.65 + 0.1, r.p.z + r.up.z * 0.65);
    this._heading(dt); const k = Math.min(1, dt * 8), cv = u.fxCamV.value, cz = lerp(0.4, 1, g.cam?.sea || 0); cv.x += (r.vel.x - cv.x) * k; cv.y += (r.vel.y * 0.4 - cv.y) * k; cv.z += (r.vel.z * cz - cv.z) * k;
    this.boost = Math.max(0, this.boost - dt); this.bst = damp(this.bst, this.boost > 0 ? this.boostP : 0, this.boost > 0 ? 26 : 11, dt); this._read(this.now); const a = this.now, b = this.old, s = this.st;
    if (this.fresh || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 3) { b.set(a); this.cut = true; this.skirt = false; this.fresh = false; }
    const slice = r.mode !== 'under' && dt > 0; if (slice) { const STEP = 0.013; this.acc += dt; let n = Math.min(8, Math.floor(this.acc / STEP)); this.acc = Math.min(this.acc - n * STEP, STEP); for (let i = n - 1; i >= 0; i--) { const back = Math.min(this.acc + i * STEP, dt), f = 1 - back / dt; for (let j = 0; j < 20; j++) s[j] = b[j] + (a[j] - b[j]) * f; if (r.mode === 'ride') this._rail(s, t - back, STEP); else this._wet(s, t - back, STEP, r.airT); } }
    else { this.cut = true; this.skirt = false; }
    if (dt > 0) { this._look(dt); for (const S of this.slots) if (S.brk) this._curl(S, dt, t); if (r.tube > 0.25) this._tube(dt, t); if (this.open > 0.2) this._crests(dt, t); this._white(dt, t); this._combs(dt); if (this.spit > 0) { this.spit -= dt; this._spit(dt, t); } }
    this._veils(); const un = u.fxUnder; un.value = r.mode === 'under' && r.underT < 1.78 ? smooth(0.62, 0.95, g.post?.under || 0) : damp(un.value, 0, 18, dt); this.bubbles.visible = un.value > 0.02; if (r.mode === 'under') u.fxHome.value.set(r.p.x, r.p.y, r.p.z);
    b.set(a); this.drops.flush(); this.mist.flush(); if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; }
  }
}
