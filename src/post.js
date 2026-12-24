// POST. The last thing light goes through before it reaches the eye.
//
//   scene (HDR, MSAA) -> half -> quarter: soft-knee highlights -> pyramid down
//   -> tent up (each step a lerp, so the glow never holds more energy than it
//   took) -> one full-screen composite: water on the lens, underwater, glow,
//   filmic curve, grade, vignette, grain, dither, sRGB.
//
// Everything that is only sometimes visible (drops, film, underwater, speed)
// sits behind a uniform branch and its helper passes are skipped, so a calm
// frame costs one scene fetch and one bloom fetch per pixel.
import * as THREE from 'three';
import { ENV } from './env.js';
import { noiseTexture } from './noise.js';
import { clamp, sat, lerp, smooth, damp, TAU } from './mathx.js';
import { U } from './wave.js';

const VS = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;

// --- filmic curve (Lottes form): x^a / (x^(a*d)*b + c), solved so that mid grey
// lands where we want it and `max` maps to exactly 1. Long shoulder = highlights
// that keep separating instead of slabbing.
function curve(a, d, max, midIn, midOut) {
  const p = Math.pow, k = (p(max, a * d) - p(midIn, a * d)) * midOut;
  return { a, ad: a * d, b: (-p(midIn, a) + p(max, a) * midOut) / k, c: (p(max, a * d) * p(midIn, a) - p(max, a) * p(midIn, a * d) * midOut) / k };
}
const TC = curve(1.55, 0.97, 4.6, 0.18, 0.285);
const f1 = (v) => v.toFixed(6);

const HALF_FS = /* glsl */`uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor=vec4(min(texture2D(t,vUv).rgb,vec3(24.0)),1.0); }`;
// 13-tap downsample; the first one also thresholds and weighs each group by its
// own brightness, which stops single hot pixels (glints, spray) from flickering
const DOWN_FS = /* glsl */`uniform sampler2D t; uniform vec2 px; uniform vec3 uThr; varying vec2 vUv;
#ifdef FIRST
vec3 S(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; float l=max(c.r,max(c.g,c.b))*uThr.z; float s=clamp(l-uThr.x+uThr.y,0.0,2.0*uThr.y); s=s*s/(4.0*uThr.y+1e-4); return c*max(s,l-uThr.x)/max(l,1e-4); }
#else
vec3 S(vec2 o){ return texture2D(t,vUv+o*px).rgb; }
#endif
float W(vec3 c){
#ifdef FIRST
 return 1.0/(1.0+max(c.r,max(c.g,c.b)));
#else
 return 1.0;
#endif
}
void main(){
  vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2)),j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1));
  vec3 q0=(j+k+l+m)*0.25,q1=(a+b+d+e)*0.25,q2=(b+c+e+f)*0.25,q3=(d+e+g+h)*0.25,q4=(e+f+h+i)*0.25;
  float w0=0.5*W(q0),w1=0.125*W(q1),w2=0.125*W(q2),w3=0.125*W(q3),w4=0.125*W(q4);
  gl_FragColor=vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1.0); }`;
const UP_FS = /* glsl */`uniform sampler2D t; uniform vec2 px; uniform vec4 k; varying vec2 vUv; void main(){
  vec4 o=vec4(px,-px.x,0.0); vec3 c=texture2D(t,vUv).rgb*4.0; c+=(texture2D(t,vUv+o.xw).rgb+texture2D(t,vUv+o.zw).rgb+texture2D(t,vUv+o.wy).rgb+texture2D(t,vUv-o.wy).rgb)*2.0;
  c+=texture2D(t,vUv+o.xy).rgb+texture2D(t,vUv-o.xy).rgb+texture2D(t,vUv+o.zy).rgb+texture2D(t,vUv-o.zy).rgb; gl_FragColor=vec4(c/16.0*k.rgb,k.a); }`;

// Water on the glass is a height field. Each drop adds its height and the exact
// gradient of that height, so neighbouring drops merge like real water does.
const DROP_VS = /* glsl */`attribute vec4 iA; attribute vec4 iB; uniform float uAsp; varying vec2 q; varying vec4 vB; void main(){
  // iA: centre (x in heights, y), radius, stretch down the trail · iB: height, seed, trail length, 0
  q=position.xy*1.25; float up=step(0.0,position.y); vec2 p=vec2(q.x*iA.z,q.y*iA.z*mix(1.0,1.0+iB.z,up)); vB=vec4(iB.x,iB.y,iB.z,iA.z); q.y*=mix(1.0,1.0+iB.z,up);
  p+=iA.xy; gl_Position=vec4(p.x/uAsp*2.0-1.0,p.y*2.0-1.0,0.0,1.0); }`;
const DROP_FS = /* glsl */`varying vec2 q; varying vec4 vB; void main(){
  // bead: slightly irregular outline. While it runs, a tail narrows above it.
  float s=vB.y,tail=vB.z; vec2 p=q; float ang=atan(p.y,p.x); p/=1.0+(0.08*sin(ang*2.0+s*6.0)+0.06*sin(ang*3.0-s*11.0))*min(dot(p,p),1.0); vec2 g; float h;
  if(p.y<=0.0||tail<0.02){ float r2=dot(p,p); if(r2>=1.0) discard; float a=1.0-r2; h=a*a; g=-4.0*a*p; }
  else { float ty=p.y/(1.0+tail); if(ty>=1.0) discard; float k=min(tail,1.0); float w=mix(sqrt(1.0-ty*ty),(1.0-ty)*(1.0-ty*0.45),k); float x=p.x/w; if(abs(x)>=1.0) discard; float a=1.0-x*x,b=1.0-ty*ty; h=a*a*b*b; g=vec2(-4.0*a*x*b*b,-4.0*b*ty*a*a); }
  gl_FragColor=vec4(g*vB.x*min(vB.w*36.0,1.0),h*vB.x,1.0); }`;

const FINAL_FS = /* glsl */`
uniform sampler2D t,tB,tS,tL,tN; uniform vec2 uPx; uniform vec4 uFx; uniform vec3 uThr,uShad,uHigh,uSunS,uTubeV; uniform vec4 uGrade; uniform vec4 uUnd; uniform vec4 uFilm;
uniform float uExposure,uT,uAsp,uSeed,uNight,uBreath; uniform vec3 uDeep,uLit,uWater,uSunCol,uHor; varying vec2 vUv;
float hash(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float luma(vec3 c){ return dot(c,vec3(0.2126,0.7152,0.0722)); }
#ifdef FXAA
// no MSAA on this device: one-direction edge blur on tone-compressed luma
float L(vec2 o){ vec3 c=texture2D(t,o).rgb; float l=max(c.g,max(c.r,c.b)); return l/(1.0+l); }
vec3 scene(vec2 uv){ vec3 m=texture2D(t,uv).rgb; float M=max(m.g,max(m.r,m.b)); M/=1.0+M; float a=L(uv+vec2(-uPx.x,uPx.y)*0.75),b=L(uv+uPx*0.75),c=L(uv-uPx*0.75),d=L(uv+vec2(uPx.x,-uPx.y)*0.75);
  float hi=max(M,max(max(a,b),max(c,d))),lo=min(M,min(min(a,b),min(c,d))); if(hi-lo<max(0.03,hi*0.1)) return m;
  if(M>max(max(a,b),max(c,d))+0.01) return m; // a lone droplet or glint, not an edge
  vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float q=1.0/(min(abs(g.x),abs(g.y))+max((a+b+c+d)*0.03,0.008)); g=clamp(g*q,-3.5,3.5)*uPx;
  vec3 A=0.5*(texture2D(t,uv+g*-0.1667).rgb+texture2D(t,uv+g*0.1667).rgb); vec3 B=A*0.5+0.25*(texture2D(t,uv+g*-0.5).rgb+texture2D(t,uv+g*0.5).rgb); float lb=max(B.g,max(B.r,B.b)); lb/=1.0+lb; return lb<lo||lb>hi?A:B; }
#else
vec3 scene(vec2 uv){ return texture2D(t,uv).rgb; }
#endif
vec3 bright(vec3 c){ float l=max(c.r,max(c.g,c.b))*uThr.z; float s=clamp(l-uThr.x+uThr.y,0.0,2.0*uThr.y); s=s*s/(4.0*uThr.y+1e-4); return c*max(s,l-uThr.x)/max(l,1e-4); }
vec3 lott(vec3 x){ vec3 a=pow(x,vec3(${f1(TC.a)})); return a/(pow(x,vec3(${f1(TC.ad)}))*${f1(TC.b)}+${f1(TC.c)}); }
// Per-channel curves turn a gold sun into cream; a pure ratio curve turns it into
// neon. Mix the two: highlights walk through their own hue and only then go pale.
vec3 film(vec3 x){ x=max(x,vec3(1e-5)); float w=luma(x); vec3 k=mix(vec3(w),x,0.96); vec3 per=lott(k); float m=max(x.r,max(x.g,x.b)); float tm=lott(vec3(m)).x; vec3 r=x/m; float pale=smoothstep(0.9,5.0,m); r=mix(r,vec3(1.0),pale*0.85); return mix(per,r*tm,0.32); }
void main(){
  vec2 uv=vUv; vec2 c0=uv-0.5; vec2 p=c0*vec2(uAsp,1.0); float r2=dot(c0,c0); float edge=smoothstep(0.10,0.5,r2);
  float under=0.0,line=0.0,depth=0.0; vec2 off=vec2(0.0); float lensMask=0.0,lensRim=0.0,film0=0.0; vec2 lensN=vec2(0.0);
  if(uUnd.x>0.001){ // the surface passes over the lens as one soft swell
    float wy=mix(-0.12,1.16,uUnd.x)+uUnd.y*(0.022*sin(p.x*4.2+uT*2.6)+0.012*sin(p.x*9.0-uT*3.7)+(texture2D(tN,vec2(p.x*0.16+uT*0.05,uT*0.07)).r-0.5)*0.09)+uUnd.z*p.x;
    float s=wy-uv.y; under=smoothstep(-0.0015,0.0015,s); depth=clamp(s*0.9,0.0,1.0); float men=exp(-pow(max(s,0.0)/0.018,2.0))*under+exp(-pow(max(-s,0.0)/0.006,2.0))*(1.0-under); line=men*(1.0-smoothstep(0.93,1.0,uUnd.x));
    vec2 wob=vec2(sin(uv.y*15.0+uT*2.3)+sin(uv.y*31.0-uT*3.1)*0.4,cos(uv.x*13.0+uT*1.9)*0.7)*0.0042; off+=under*(wob*(0.4+0.6*uUnd.y)+vec2(0.0,-0.05*men)); off.y+=(1.0-under)*men*0.012; }
  if(uFx.x>0.001){ // beads and film: height + gradient
    vec3 h=texture2D(tL,uv).xyz;
    if(uFilm.x>0.003){ // thin sheet sliding off the glass, torn into rivulets as it drains
      vec2 a=vec2(p.x*0.17+uFilm.w,p.y*0.055+uFilm.y*0.5); vec4 n0=texture2D(tN,a); float nx=texture2D(tN,a+vec2(0.03,0.0)).r-n0.r,ny=texture2D(tN,a+vec2(0.0,0.03)).r-n0.r; vec2 b=vec2(p.x*0.52-uFilm.w,p.y*0.10+uFilm.y); float mx=texture2D(tN,b+vec2(0.03,0.0)).r-texture2D(tN,b).r;
      float top=smoothstep(uFilm.z-0.30,uFilm.z+0.30,1.0-uv.y+(n0.r-0.5)*0.9)*uFilm.x; vec2 gf=vec2(nx+mx*0.55,ny*0.7); h.xy-=gf*3.2*top; lensRim+=top*0.55*abs(mx+nx*0.5); film0=top; }
    float m=smoothstep(0.02,0.70,h.z); lensN=h.xy*max(m,step(0.001,film0)); off+=lensN*vec2(0.006/uAsp,0.006)*uFx.x; lensMask=max(m,film0*0.5); }
  vec2 su=clamp(uv+off,vec2(0.001),vec2(0.999)); vec3 c=scene(su);
  float soft=max(lensMask*0.9,under*(0.35+0.65*edge));
  if(uFx.y>0.004){ // speed: the very edge of the frame draws out along the radius
    float k=uFx.y*edge; if(k>0.003){ vec2 d=c0*-0.030*uFx.y; vec3 a=texture2D(tS,su+d*0.5).rgb+texture2D(tS,su+d).rgb+texture2D(tS,su+d*1.6).rgb; c=mix(c,a/3.0,min(k*0.85,0.8)); } }
  if(soft>0.004&&uFx.z>0.5){ vec3 s=texture2D(tS,su).rgb; if(lensMask>0.01){ vec2 d=vec2(0.016/uAsp,0.016)*lensMask; s=(s+texture2D(tS,su+d).rgb+texture2D(tS,su-d).rgb+texture2D(tS,su+vec2(d.x,-d.y)).rgb+texture2D(tS,su+vec2(-d.x,d.y)).rgb)*0.2; } c=mix(c,s,soft); } // water on the glass is far out of focus
  vec3 bl=texture2D(tB,su).rgb;
  // glow moves light around instead of adding it, and mostly spares dark shapes:
  // a silhouette in front of the sun has to stay a silhouette
  c=c-bright(c)*uGrade.x+bl*uGrade.x*mix(0.45,1.0,smoothstep(0.0,0.9,luma(c)*uThr.z));
  if(uFx.x>0.001){ c*=1.0-lensRim; float spec=pow(clamp(dot(normalize(vec3(-lensN,1.15)),normalize(uSunS)),0.0,1.0),42.0)*lensMask; c+=(uSunCol*0.35*uFx.w+uHor*0.4)*spec*0.05; c*=1.0+0.10*lensMask; }
  c*=uExposure*0.82*uBreath;
  if(under>0.001){
    vec3 top=mix(uLit,uWater,0.45)*0.85+uHor*0.12,bot=uDeep*0.85+uWater*0.05; vec3 w=mix(top,bot,smoothstep(-0.05,0.95,depth+0.25*(1.0-uv.y)));
    float sx=uSunS.x*0.35; float an=(p.x-sx)/(1.75-uv.y); float s1=texture2D(tN,vec2(an*0.50+uT*0.013,uT*0.021)).r,s2=texture2D(tN,vec2(an*1.25-uT*0.019,0.37-uT*0.017)).r; float s3=texture2D(tN,vec2(an*0.17-uT*0.008,0.71+uT*0.011)).r; float sh=smoothstep(0.50,1.05,s1*0.8+s2*0.5)*smoothstep(0.30,0.72,s3)*pow(clamp(uv.y*1.05,0.0,1.0),1.3)*(0.6+0.4*uUnd.y);
    w+=(uSunCol*0.17+uLit*0.42)*sh*1.25*mix(0.62,1.0,uFx.w)*(1.0-0.45*uNight);
    vec3 seen=mix(c,bl*uThr.z,0.45); seen*=min(1.0,0.75/max(luma(seen),1e-3)); seen*=mix(vec3(0.55,0.95,1.0),normalize(uWater+0.05)*1.4,0.6); w=mix(w,seen,0.26*(1.0-0.6*depth));
    // bubbles: two sparse layers wobbling upward
    float bub=0.0; for(int i=0;i<2;i++){ float z=i==0?7.0:13.0; vec2 g=vec2(p.x*z+sin(uT*1.7+uv.y*9.0+float(i))*0.16,(uv.y-uT*(i==0?0.24:0.17))*z); vec2 id=floor(g); float rnd=hash(id+float(i)*17.0); if(rnd<uUnd.w*0.22){ vec2 q=fract(g)-0.5-(vec2(hash(id+3.1),hash(id+7.7))-0.5)*0.55; float rr=0.025+0.11*rnd/0.22; float d=length(q)/rr; bub+=(smoothstep(1.0,0.86,d)*smoothstep(0.45,0.95,d)*0.8+smoothstep(0.42,0.0,length(q/rr-vec2(-0.32,0.36)))*0.9)*(i==0?1.0:0.6); } }
    w+=(uFog0(uHor,uLit))*bub*0.30; c=mix(c,w,under); }
  c+=(uHor*0.55+uSunCol*0.22)*line*0.55*(1.0-0.5*uNight);
  c=film(c);
  // --- grade: tint the ends of the scale with the hour's own colours
  float l=luma(c); c=mix(vec3(l),c,uGrade.y); float dk=1.0-smoothstep(0.0,0.34,l); c+=uShad*dk*dk; c=mix(c,c*uHigh,smoothstep(0.25,0.95,l));
  // --- lens falloff; inside the tube it gathers around the opening
  c*=1.0-uGrade.z*smoothstep(0.08,0.78,r2*1.55); if(uTubeV.z>0.002){ vec2 q=(uv-uTubeV.xy)*vec2(mix(uAsp,1.0,0.45),1.15); c*=1.0-uTubeV.z*smoothstep(0.10,0.95,dot(q,q)); }
  c=clamp(c,0.0,1.0); c=mix(c*12.92,1.055*pow(c,vec3(1.0/2.4))-0.055,step(0.0031308,c));
  // --- film grain (strongest in the mids) and a triangular dither against banding
  vec2 fp=gl_FragCoord.xy; float g1=hash(fp+uSeed*vec2(61.7,37.3)),g2=hash(fp*1.03+uSeed*vec2(17.1,91.9)+7.0); float ls=luma(c); float gr=(g1+g2-1.0); c+=gr*(uGrade.w*(0.35+2.4*ls*(1.0-ls))+0.0032);
  gl_FragColor=vec4(c,1.0); }`.replace('uFog0(uHor,uLit)', 'uHor*0.5+uLit*0.5');

const MAX_DROPS = 56;

// ---------------------------------------------------------------------------
// Drops on the lens: beads land, tremble, the heavy ones let go in stick-slip
// runs that shed a few small beads, and everything dries within ~3 s.
class LensWater {
  constructor() {
    this.d = Array.from({ length: MAX_DROPS }, () => ({ on: false, x: 0, y: 0, r: 0, h: 0, age: 0, life: 1, vy: 0, vx: 0, run: 0, seed: 0, tail: 0, slip: 0, shed: 0 })); this.i = 0; this.n = 0;
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 0, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DROPS * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DROPS * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ uniforms: { uAsp: { value: 1.7 } }, vertexShader: DROP_VS, fragmentShader: DROP_FS, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    this.film = 0; this.filmT = 0; this.filmY = 0; this.filmX = 0;
  }
  add(x, y, r, life) { const d = this.d[this.i = (this.i + 1) % MAX_DROPS], R = Math.random; d.on = true; d.x = x; d.y = y; d.r = r; d.h = 0; d.age = 0; d.life = life; d.vx = 0; d.vy = 0; d.run = 0; d.seed = R(); d.tail = 0; d.slip = 0.25 + R() * 0.9; d.shed = 0; return d; }
  // n beads scattered over the glass, clear of the rider at (rx, ry)
  splash(n, asp, rx, ry, big = 1) {
    const R = Math.random; const clear = Math.min(0.24, 0.17 + 0.05 * asp);
    for (let i = 0; i < n; i++) { let x = 0, y = 0; for (let k = 0; k < 8; k++) { x = R() * asp; y = 0.06 + R() * 0.9; const dx = x - rx, dy = y - ry, c = Math.hypot((x / asp - 0.5) * 1.5, (y - 0.5) * 1.4); if (Math.hypot(dx, dy) > clear && R() < 0.25 + c) break; }
      const s = R(); this.add(x, y, (0.012 + 0.022 * s) * big * (asp < 0.8 ? 0.8 : 1), 1.0 + 0.9 * R()); } }
  sheet(k) { if (k <= this.film) return; if (this.film < 0.05) { this.filmT = 0; this.filmX = Math.random() * 7; } this.film = Math.min(1, k); this.filmT = Math.min(this.filmT, 0.15); }
  update(dt, speed) {
    const R = Math.random, A = this.a.array, B = this.b.array; let n = 0;
    for (let i = 0; i < MAX_DROPS; i++) { const d = this.d[i]; if (!d.on) continue; d.age += dt; const q = d.age / d.life; if (q >= 1) { d.on = false; continue; }
      const heavy = smooth(0.013, 0.021, d.r); d.slip -= dt; if (d.slip < 0) { d.run = R() < 0.35 + 0.6 * heavy && heavy > 0.05 ? 0.10 + 0.55 * heavy * R() + 0.1 : 0; d.slip = d.run ? 0.25 + R() * 0.7 : 0.15 + R() * 0.5; }
      d.vy = damp(d.vy, -d.run, d.run ? 5 : 9, dt); d.vx = damp(d.vx, d.run ? Math.sin(d.age * 5 + d.seed * 40) * 0.05 : 0, 6, dt); d.y += d.vy * dt; d.x += d.vx * dt;
      if (d.vy < -0.06) { d.shed += -d.vy * dt; d.r *= 1 - 0.32 * dt * (-d.vy / 0.4); if (d.shed > 0.10 + 0.10 * R() && this.n < 12) { d.shed = 0; const s = this.add(d.x + (R() - 0.5) * d.r * 0.5, d.y + d.r * (1.2 + d.tail), d.r * (0.22 + 0.2 * R()), 0.7 + 0.9 * R()); s.h = 0.6; } }
      d.tail = damp(d.tail, clamp(-d.vy * 3, 0, 0.95), 7, dt); if (d.y < -0.1) { d.on = false; continue; }
      // lands with a tiny overshoot, trembles with the board, then evaporates from the rim inward
      const land = d.age < 0.22 ? 1 + 0.35 * Math.sin(d.age * 30) * Math.exp(-d.age * 14) : 1; d.h = damp(d.h, 1, 26, dt); const dry = 1 - smooth(0.35, 1, q); const tr = 1 + 0.018 * Math.sin(d.age * 37 + d.seed * 50) * speed; const k = n * 4;
      A[k] = d.x; A[k + 1] = d.y + 0.0006 * speed * Math.sin(d.age * 43 + d.seed * 90); A[k + 2] = d.r * 1.3 * land * tr * (0.55 + 0.45 * dry); A[k + 3] = 1; B[k] = d.h * dry; B[k + 1] = d.seed; B[k + 2] = d.tail; B[k + 3] = 0; n++; }
    this.n = n; this.g.instanceCount = n; if (n) { this.a.needsUpdate = true; this.b.needsUpdate = true; }
    this.filmT += dt; this.filmY += dt * (0.42 + 0.3 * this.film); this.film = this.film > 0.004 ? this.film * Math.exp(-dt * lerp(0.7, 3.2, smooth(0.15, 0.9, this.filmT))) : 0;
  }
  clear() { for (const d of this.d) d.on = false; this.film = 0; this.n = 0; }
}

export class Post {
  constructor(game) {
    this.game = game; const hi = game.quality.high; const HF = THREE.HalfFloatType, o = { type: HF, depthBuffer: false };
    this.q = new THREE.Mesh(new THREE.BufferGeometry()); // one oversized triangle: no diagonal seam, better tile use
    this.q.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.q.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2)); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera();
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: HF, samples: hi ? 4 : 0, resolveDepthBuffer: false }); this.half = new THREE.WebGLRenderTarget(4, 4, o); this.soft = new THREE.WebGLRenderTarget(4, 4, o); this.lensRT = new THREE.WebGLRenderTarget(4, 4, o);
    this.levels = hi ? 6 : 5; this.b = Array.from({ length: this.levels }, () => new THREE.WebGLRenderTarget(4, 4, o));
    const pass = (fs, uniforms, x = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, ...x });
    this.thr = new THREE.Vector3(1.1, 0.6, 1); // threshold, knee, pre-exposure
    this.mHalf = pass(HALF_FS, { t: { value: null } }); this.mFirst = pass(DOWN_FS, { t: { value: null }, px: { value: new THREE.Vector2() }, uThr: { value: this.thr } }, { defines: { FIRST: 1 } }); this.mDown = pass(DOWN_FS, { t: { value: null }, px: { value: new THREE.Vector2() }, uThr: { value: this.thr } });
    this.mUp = pass(UP_FS, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: new THREE.Vector4(1, 1, 1, 0.6) } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const V2 = THREE.Vector2, V3 = THREE.Vector3, V4 = THREE.Vector4;
    this.u = { ...ENV.u, t: { value: this.main.texture }, tB: { value: this.b[0].texture }, tS: { value: this.soft.texture }, tL: { value: this.lensRT.texture }, tN: { value: noiseTexture() }, uPx: { value: new V2() }, uThr: { value: this.thr },
      uFx: { value: new V4() },                       // lens water, speed, soft buffer is valid, how far we look into the sun
      uGrade: { value: new V4(0.36, 1.12, 0.30, 0.012) }, // bloom amount, saturation, vignette, grain
      uUnd: { value: new V4() },                      // waterline level, choppiness, tilt, bubbles
      uFilm: { value: new V4() }, uShad: { value: new V3() }, uHigh: { value: new V3(1, 1, 1) }, uSunS: { value: new V3(0, 0.6, 0.8) }, uTubeV: { value: new V3(0.5, 0.5, 0) },
      uT: { value: 0 }, uAsp: { value: 1.7 }, uSeed: { value: 0 }, uBreath: { value: 1 } };
    this.finalA = pass(FINAL_FS, this.u); this.finalX = pass(FINAL_FS, this.u, { defines: { FXAA: 1 } }); this.final = hi ? this.finalA : this.finalX;
    this.lens = new LensWater(); this.v = new THREE.Vector3(); this.black = new THREE.Color(0, 0, 0); this.asp = 1.7;
    this.under = 0; this.speed = 0; this.breath = 0; this.tubeV = 0; this.rx = 0.9; this.ry = 0.4; this.curtainT = 9; this.side = 0; this._warm = false;
    this._listen(game.bus);
  }
  _listen(bus) {
    // how much of a splash at p reaches the glass
    const near = (p, reach) => { const c = this.game.camera.position; const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); return smooth(reach, 2.5, d); };
    const calm = () => (this.game.reduced ? 0.35 : 1); const splash = (n, big) => { n = Math.round(n * calm()); if (n > 0) this.lens.splash(n, this.asp, this.rx, this.ry, big); };
    bus.on('land', (e) => { if (e.peak > 2.2) splash(5 * near(e.p, 8.5), 1); });
    bus.on('punch', (e) => { splash(7 * e.power * near(e.p, 10), 1.05); });   // head on into white water
    bus.on('tubeExit', (e) => { if (e.time > 0.6) { splash(6, 1.1); this.breathT = this.game.reduced ? 0 : 1; } });  // the spit
  }
  // MSAA samples can change while playing; resize() follows and rebuilds the target
  setQuality(s) { this.final = s.aa ? this.finalA : this.finalX; if (this.main.samples !== s.aa) { this.main.samples = s.aa; this.main.dispose(); } }
  kit() { const s = new THREE.Scene(); for (const m of [this.mHalf, this.mFirst, this.mDown, this.mUp, this.finalA, this.finalX]) { const q = new THREE.Mesh(this.q.geometry, m); s.add(q); } return s; } // all passes at once, for compiling
  resize(w, h) {
    this.main.setSize(w, h); this.asp = this.u.uAsp.value = this.lens.mat.uniforms.uAsp.value = w / h; this.u.uPx.value.set(1 / w, 1 / h); const s = (v, k) => Math.max(2, Math.round(v / k));
    this.half.setSize(s(w, 2), s(h, 2)); this.lensRT.setSize(s(w, 2), s(h, 2)); this.soft.setSize(s(w, 4), s(h, 4)); for (let i = 0; i < this.levels; i++) this.b[i].setSize(s(w, 4 << i), s(h, 4 << i));
  }
  update(dt) {
    dt = Math.min(Math.max(dt, 0), 0.1);
    const g = this.game, r = g.rider, cam = g.camera, u = this.u, w = g.wave, calm = g.reduced ? 0.4 : 1; u.uT.value = (u.uT.value + dt) % 3600;
    // where the rider is on the glass, so that drops leave them alone
    this.v.set(r.p.x, r.p.y + 0.8, r.p.z).project(cam); this.rx = (this.v.x * 0.5 + 0.5) * this.asp; this.ry = this.v.y * 0.5 + 0.5;
    // underwater: the surface rises past the lens, and falls away just before the pop back up
    const wet = r.mode === 'under' && r.underT < 1.78, was = this.under; this.under = wet ? Math.min(1, this.under + dt / 0.42) : Math.max(0, this.under - dt / 0.5);
    const e = this.under * this.under * (3 - 2 * this.under); u.uUnd.value.set(e, calm, 0.10 * Math.sin(u.uT.value * 0.9) * calm, smooth(1.9, 0.3, r.underT) * (r.mode === 'under' ? 1 : 0.3));
    if (was > 0.5 && this.under <= 0.5) { this.lens.sheet(0.9 * calm); this.lens.splash(Math.round(7 * calm), this.asp, this.rx, this.ry, 1.2); }
    // the camera itself brushing the falling curtain
    this.curtainT += dt; const C = cam.position, at = w.state(C.x), wh = Math.abs(C.z - at.zc) < 12 && r.mode !== 'under' && at.ho > 0.35 && at.d > -18 && at.d < 6; if (wh) { const pr = w.project(C.x, C.y, C.z, U.LIP + 1, U.TOP); const s = pr.side; if ((pr.dist < 0.42 || (this.side && s !== this.side && pr.dist < 1.2)) && this.curtainT > 8) { this.curtainT = 0; this.lens.sheet(0.55 * calm); this.lens.splash(Math.round(3 * calm), this.asp, this.rx, this.ry, 1); } this.side = pr.dist < 1.5 ? s : 0; } else this.side = 0;
    const L = this.lens; L.update(dt, calm * smooth(6, 18, r.speed)); u.uFilm.value.set(L.film, L.filmY, smooth(0.1, 1.15, L.filmT) * 1.1 - 0.35, L.filmX);
    // speed, tube and exposure
    this.speed = damp(this.speed, r.mode === 'under' || g.reduced ? 0 : smooth(14.5, 20.5, r.speed) * (1 - 0.6 * r.tube), 2.2, dt); u.uFx.value.set(L.n || L.film > 0.003 ? 1 : 0, this.speed, 0, u.uFx.value.w);
    this.breathT = damp(this.breathT || 0, 0, 1.5, dt); this.breath = damp(this.breath, this.breathT, 7, dt); u.uBreath.value = 1 + 0.10 * r.tube + 0.17 * this.breath; this.tubeV = damp(this.tubeV, r.tube, 3, dt);
    if (this.tubeV > 0.002) { const m = w.dir, x = m * Math.max(w.peelX * m + 4, cam.position.x * m + 6), H = w.height(x); this.v.set(x, 0.42 * H, w.crestZ(x) - 0.75 * H).project(cam); u.uTubeV.value.set(damp(u.uTubeV.value.x, clamp(this.v.x * 0.5 + 0.5, 0.2, 0.8), 4, dt), damp(u.uTubeV.value.y, clamp(this.v.y * 0.5 + 0.5, 0.25, 0.75), 4, dt), 0.34 * this.tubeV); } else u.uTubeV.value.z = 0;
    // sun direction in view space lights the beads
    const s = ENV.u.uSunDir.value; this.v.copy(s).transformDirection(cam.matrixWorldInverse); u.uSunS.value.set(this.v.x, Math.max(0.25, this.v.y), 0.75);
    u.uFx.value.w = smooth(0.55, -0.35, this.v.z);   // with the sun at our back beads lose their spark and the shafts under water go soft
    u.uSeed.value = g.reduced ? 1 : Math.floor(u.uT.value * 24) % 64; // grain runs at film speed
    this._grade();
  }
  // the grade is derived from the hour's own palette, so it follows any mood blend
  _grade() {
    const u = this.u, d = ENV.u.uDeep.value, s = ENV.u.uSunCol.value, n = ENV.u.uNight.value; this.thr.z = ENV.u.uExposure.value * 0.82;
    const dm = Math.max(d.r, d.g, d.b, 1e-4), sm = Math.max(s.r, s.g, s.b, 1e-4), lift = lerp(0.010, 0.0075, n); u.uShad.value.set(lerp(0.35, d.r / dm, 0.8) * lift, lerp(0.35, d.g / dm, 0.8) * lift, lerp(0.35, d.b / dm, 0.8) * lift);
    const hr = lerp(1, s.r / sm, 0.10), hg = lerp(1, s.g / sm, 0.10), hb = lerp(1, s.b / sm, 0.10), l = 1 / Math.max(hr, hg, hb); u.uHigh.value.set(hr * l, hg * l, hb * l);
    this.tr = lerp(1, s.r / sm, 0.22); this.tg = lerp(1, s.g / sm, 0.22); this.tb = lerp(1, s.b / sm, 0.22); const m = 1 / (this.tr * 0.35 + this.tg * 0.45 + this.tb * 0.2); this.tr *= m; this.tg *= m; this.tb *= m;
  }
  _pass(m, target) { const r = this.game.renderer; this.q.material = m; r.setRenderTarget(target); r.render(this.s, this.c); }
  render(scene, camera) {
    const r = this.game.renderer, u = this.u, b = this.b, n = this.levels, clr = r.autoClear;
    r.setRenderTarget(this.main); r.render(scene, camera);
    // compile the lens program at boot rather than on the first splash
    const lens = u.uFx.value.x > 0 && this.lens.n > 0; if (lens || !this._warm || this._lensDirty) { this._warm = true; this._lensDirty = lens; r.setClearColor(this.black, 0); r.setRenderTarget(this.lensRT); r.render(this.lens.scene, this.c); }
    r.autoClear = false; // every pass below covers its target completely
    this.mHalf.uniforms.t.value = this.main.texture; this._pass(this.mHalf, this.half);
    const need = u.uFx.value.x > 0 || u.uFx.value.y > 0.004 || this.under > 0.001; u.uFx.value.z = need ? 1 : 0;
    if (need) { this.mDown.uniforms.t.value = this.half.texture; this.mDown.uniforms.px.value.set(1 / this.half.width, 1 / this.half.height); this._pass(this.mDown, this.soft); }
    this.mFirst.uniforms.t.value = this.half.texture; this.mFirst.uniforms.px.value.set(1 / this.half.width, 1 / this.half.height); this._pass(this.mFirst, b[0]);
    for (let i = 1; i < n; i++) { this.mDown.uniforms.t.value = b[i - 1].texture; this.mDown.uniforms.px.value.set(1 / b[i - 1].width, 1 / b[i - 1].height); this._pass(this.mDown, b[i]); }
    // wide levels carry a little of the sun's colour: the halation of real film
    for (let i = n - 2; i >= 0; i--) { const m = this.mUp.uniforms, k = i === 0 ? 0.62 : 0.66, h = i < 2 ? 1 : 0; m.t.value = b[i + 1].texture; m.px.value.set(1 / b[i + 1].width, 1 / b[i + 1].height); m.k.value.set(h ? this.tr : 1, h ? this.tg : 1, h ? this.tb : 1, k); this._pass(this.mUp, b[i]); }
    this._pass(this.final, null); r.autoClear = clr;
  }
}
