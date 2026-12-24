// LIGHT & MOOD. Owns every shared uniform about colour, sun, moon and time of
// day, the sky dome, and (through horizon.js) the land on the horizon.
// Any shader that wants to sit in the same air uses ENV.u and SKY_GLSL.
//
// One loop of `phase` (0..5) is one stylised day:
//   0 golden -> sun sinks, touches the sea at 1 (dusk), green flash, afterglow
//   -> 1.5 the dim blue moment where light hands over from sun to moon
//   -> 2 night -> 2.7 dim again, moon pales -> 3 dawn -> 4 noon -> golden.
// Sun and moon travel on their own arcs. uSunDir/uSunCol is always "the light
// that matters right now"; the true sun position is uSkySun.
import * as THREE from 'three';
import { lerp, sat, smooth } from './mathx.js';
import { noiseTexture } from './noise.js';
import { Horizon } from './horizon.js';
import { Islands } from './islands.js';

// Five posters. sky: hor -> mid -> top. glowIn/glowOut: the coloured air around
// the sun. disc: the sun itself (HDR via discPow).
export const MOODS = {
  golden: { label: 'Evening glass',
    skyPow: 1.18, sunCol: '#ffb868', sunPow: 2.9, top: '#2f6f9c', mid: '#cda49c', hor: '#ffb07e', glowIn: '#ffb25e', glowOut: '#ff7c4e', disc: '#fff0c4', discPow: 4.2,
    deep: '#0a3a49', water: '#17797f', lit: '#63dcae', foam: '#ffeedb', fog: '#f0b483', fogDen: 0.0030, amb: 0.75, night: 0, bio: 0, exposure: 1.0,
    cloudLit: '#ffd8aa', cloudDark: '#cc8078', cirrus: 0.85, bands: 0.75, cumulus: 0, rays: 0.8, stars: 0, moon: 0, land: '#3a4f5c', landLit: '#a8785a', mist: 0.34, lamps: 0,
    rock: '#43394f', rockLit: '#cf8468', leaf: '#1d4348', leafLit: '#8b9150', sand: '#a87a6c', sandLit: '#ffdaa8', anti: '#eb9fa2', shade: '#9187b8', belt: 0.8, storm: 0.85 },
  dusk: { label: 'Afterglow',
    skyPow: 1.12, sunCol: '#ff7a55', sunPow: 1.9, top: '#2a2f68', mid: '#b5597c', hor: '#ff9d6c', glowIn: '#ff9f4c', glowOut: '#f25a5c', disc: '#ffcc80', discPow: 4.2,
    deep: '#1a2d66', water: '#34508c', lit: '#cf7a9c', foam: '#f7cfd4', fog: '#cf6f86', fogDen: 0.0033, amb: 0.55, night: 0.25, bio: 0.25, exposure: 1.05,
    cloudLit: '#ffac78', cloudDark: '#74407c', cirrus: 1, bands: 0.9, cumulus: 0, rays: 0.55, stars: 0.12, moon: 0, land: '#2b2650', landLit: '#8a4468', mist: 0.26, lamps: 0.75,
    rock: '#2a2250', rockLit: '#b4566a', leaf: '#20284e', leafLit: '#7a5270', sand: '#6d4a78', sandLit: '#f2a48a', anti: '#c9748f', shade: '#3f3c80', belt: 0.95, storm: 0.9 },
  night: { label: 'Phosphor moon',
    skyPow: 1.0, sunCol: '#bcd4ff', sunPow: 0.95, top: '#050b20', mid: '#10264c', hor: '#2f5580', glowIn: '#2f5580', glowOut: '#2f5580', disc: '#000000', discPow: 0,
    deep: '#0a2444', water: '#144368', lit: '#2f93b0', foam: '#a4c8ec', fog: '#1d3a60', fogDen: 0.0030, amb: 0.34, night: 1, bio: 1, exposure: 1.25,
    cloudLit: '#6f93c4', cloudDark: '#132848', cirrus: 0.45, bands: 0.3, cumulus: 0, rays: 0, stars: 1, moon: 1, land: '#081428', landLit: '#1a3152', mist: 0.3, lamps: 1,
    rock: '#0a1530', rockLit: '#263f66', leaf: '#081c30', leafLit: '#1f4a62', sand: '#15294a', sandLit: '#4f6f9c', anti: '#1c4270', shade: '#0b1c3a', belt: 0.6, storm: 0.42 },
  dawn: { label: 'First light',
    skyPow: 1.18, glowPow: 1.3, sunCol: '#ffc49c', sunPow: 2.0, top: '#7fb0d2', mid: '#ecc6cc', hor: '#ffd9bf', glowIn: '#ffd9b0', glowOut: '#ffae98', disc: '#ff8a5c', discPow: 1.9,
    deep: '#2a5866', water: '#4f9a9c', lit: '#aeeacf', foam: '#fff6ee', fog: '#eccfc4', fogDen: 0.0046, amb: 0.85, night: 0, bio: 0, exposure: 1.0,
    cloudLit: '#fff0dc', cloudDark: '#c3a6b0', cirrus: 0.4, bands: 1, cumulus: 0, rays: 0.3, stars: 0, moon: 0.12, land: '#7f8f9c', landLit: '#c9aaa4', mist: 0.9, lamps: 0,
    rock: '#75808f', rockLit: '#e4bca6', leaf: '#5c8986', leafLit: '#bcd29e', sand: '#c9b1ae', sandLit: '#fff1da', anti: '#f4b9c0', shade: '#a6b6d4', belt: 0.9, storm: 0.6 },
  noon: { label: 'Trade winds',
    skyPow: 1.2, sunCol: '#fff3d8', sunPow: 3.1, top: '#0f5cb4', mid: '#4fb0e8', hor: '#a9e2f2', glowPow: 1.15, glowIn: '#f2fbf8', glowOut: '#9ed6ee', disc: '#ffffff', discPow: 4,
    deep: '#045a78', water: '#0aa3b0', lit: '#7df5d8', foam: '#ffffff', fog: '#a6dcec', fogDen: 0.0021, amb: 1.0, night: 0, bio: 0, exposure: 0.95,
    cloudLit: '#ffffff', cloudDark: '#7ea8cf', cirrus: 0.3, bands: 0, cumulus: 1, rays: 0, stars: 0, moon: 0, land: '#2f6c78', landLit: '#7fb58a', mist: 0.08, lamps: 0,
    rock: '#48596a', rockLit: '#cbb797', leaf: '#1c6c5c', leafLit: '#8cc75c', sand: '#c6cdb4', sandLit: '#fff5d4', anti: '#c4ecf4', shade: '#6cbfe4', belt: 0.45, storm: 0 },
};
export const MOOD_ORDER = ['golden', 'dusk', 'night', 'dawn', 'noon'];

// In-between posters, so drifting time never passes through mud. Each one is a
// neighbour with a few things changed. [phase, palette]
const M = MOODS, KEYS = [
  [0, M.golden], [0.32, M.golden],
  [0.72, { ...M.golden, sunCol: '#ff9d56', sunPow: 2.6, top: '#39598a', mid: '#d38a80', hor: '#ffb676', glowIn: '#ffc062', glowOut: '#f97f50', disc: '#ffdf9a', discPow: 3.0, lit: '#8fc79a', water: '#23687f', deep: '#0d3048', fog: '#ea976f', amb: 0.66, cloudLit: '#ffc07e', cloudDark: '#a4627a', land: '#35405c', landLit: '#a0604f', lamps: 0.15, cirrus: 0.95, bands: 0.85 }],
  [1.0, M.dusk], [1.12, M.dusk],
  [1.5, { ...M.dusk, sunCol: '#8f86d8', sunPow: 0.42, top: '#101a44', mid: '#4a3f78', hor: '#c0707c', glowIn: '#d98474', glowOut: '#8e4a78', disc: '#ff7a4a', discPow: 1.2, deep: '#0a1736', water: '#1c3a66', lit: '#5f7fae', foam: '#c4c4e4', fog: '#5a4a7c', amb: 0.40, night: 0.65, bio: 0.65, exposure: 1.18, cloudLit: '#c8707c', cloudDark: '#2a2a58', cirrus: 0.8, bands: 0.6, rays: 0, stars: 0.55, moon: 0.8, land: '#141a3a', landLit: '#3a3560', lamps: 1 }],
  [1.95, M.night], [2.4, M.night],
  [2.74, { ...M.night, sunCol: '#a9b8e8', sunPow: 0.5, top: '#1c3560', mid: '#5a6c98', hor: '#d79a92', glowIn: '#f0b090', glowOut: '#a87a98', disc: '#ffb890', discPow: 1.4, deep: '#102c44', water: '#255a72', lit: '#6fa8b4', foam: '#d4d8ea', fog: '#8a86a4', fogDen: 0.0040, amb: 0.52, night: 0.4, bio: 0.35, exposure: 1.12, cloudLit: '#efa99a', cloudDark: '#4c5684', cirrus: 0.5, bands: 0.8, stars: 0.25, moon: 0.5, land: '#2f3f5e', landLit: '#6f6480', lamps: 0.7 }],
  [3.0, M.dawn], [3.3, M.dawn],
  [3.58, { ...M.noon, skyPow: 1.18, glowPow: 1.12, sunCol: '#ffe8c4', sunPow: 2.4, top: '#3488ca', mid: '#8ccdec', hor: '#fde2c4', glowIn: '#fff0cc', glowOut: '#d3ebf4', disc: '#fff4d4', discPow: 4.2, deep: '#125a70', water: '#2a9fa8', lit: '#92f0d2', fog: '#d9e2dc', fogDen: 0.0032, amb: 0.94, cloudLit: '#fffaf0', cloudDark: '#a4b8d4', cirrus: 0.5, bands: 0.5, cumulus: 0.5, rays: 0.2, land: '#4a7a8a', landLit: '#a5b894', mist: 0.35 }],
  [4.0, M.noon], [4.4, M.noon],
  [4.70, { ...M.golden, skyPow: 1.16, sunCol: '#ffdda0', sunPow: 3.0, top: '#2272b6', mid: '#86c4e2', hor: '#ffe2ae', glowIn: '#ffeebc', glowOut: '#ffe2b6', disc: '#fff6d8', discPow: 3.4, deep: '#07485e', water: '#128c94', lit: '#72eac4', foam: '#fff7ea', fog: '#e4d6b4', fogDen: 0.0026, amb: 0.88, cloudLit: '#fff2d2', cloudDark: '#9aa6c0', cirrus: 0.6, bands: 0.4, cumulus: 0.55, rays: 0.3, land: '#3a6472', landLit: '#9c9a72', mist: 0.18 }],
  [4.87, { ...M.golden, skyPow: 1.24, glowPow: 1.12, sunCol: '#ffdda0', sunPow: 3.0, top: '#2c70ac', mid: '#aebcd6', hor: '#ffcb90', glowIn: '#ffdf98', glowOut: '#ffb270', disc: '#fff6d8', discPow: 3.4, deep: '#07485e', water: '#128c94', lit: '#72eac4', foam: '#fff7ea', fog: '#f2c698', fogDen: 0.0026, amb: 0.88, cloudLit: '#fff2d2', cloudDark: '#9aa6c0', cirrus: 0.6, bands: 0.6, cumulus: 0.2, rays: 0.3, land: '#3a6472', landLit: '#9c9a72', mist: 0.18 }],
  [5, M.golden],
];
const COLS = ['sunCol', 'top', 'mid', 'hor', 'glowIn', 'glowOut', 'disc', 'deep', 'water', 'lit', 'foam', 'fog', 'cloudLit', 'cloudDark', 'land', 'landLit', 'rock', 'rockLit', 'leaf', 'leafLit', 'sand', 'sandLit', 'anti', 'shade'];
const NUMS = ['skyPow', 'glowPow', 'sunPow', 'discPow', 'fogDen', 'amb', 'night', 'bio', 'exposure', 'cirrus', 'bands', 'cumulus', 'rays', 'stars', 'moon', 'lamps', 'mist', 'belt', 'storm'];

// Arcs in degrees: [phase, azimuth from +x toward the beach, elevation].
// Setting and rising both drift to the right. The jumps in azimuth happen while
// the body is well below the horizon or far above the frame.
const SUN = [[0, 12, 9.4], [0.35, 11.6, 8.2], [0.7, 10.8, 4.6], [1.0, 10.2, 0.75], [1.2, 9.8, -1.9], [1.55, 9, -7], [2, 9, -30], [2.05, 17, -30], [2.55, 16, -8], [2.8, 14.4, -1.8], [3.0, 13.4, 3.4], [3.35, 12, 7.2], [3.7, 10, 30], [4.0, 2, 64], [4.4, 2, 64], [4.72, 10, 29], [5, 12, 9.4]];
const MOON = [[0, 19, -30], [1.38, 19, -6], [1.62, 17, 2.4], [2.0, 14, 11.5], [2.4, 12, 15], [2.8, 10, 20], [3.3, 8, 27], [3.6, 7, 34], [5, 19, -30]];
export const SUN_R = 0.031; // angular radius of the painted sun, radians (a long lens sun, ~1.8 deg)
export const MOON_R = 0.024;
const DISC = 1.18, SQUASH = 1.05; // drawn a touch larger than SUN_R, and flattened

// --- colour in OKLab: neighbours blend through colour, not through grey ----
const toLab = (hex) => { const c = new THREE.Color(hex), l = Math.cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = Math.cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = Math.cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const labMix = (a, b, t, out, gain = 1) => { const L = lerp(a[0], b[0], t), A = lerp(a[1], b[1], t), B = lerp(a[2], b[2], t), l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3; return out.setRGB(Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * gain, Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * gain, Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s) * gain); };
const PAL = KEYS.map(([p, k]) => ({ p, c: Object.fromEntries(COLS.map((n) => [n, toLab(k[n])])), n: Object.fromEntries(NUMS.map((n) => [n, k[n] ?? 1])) }));
// the two posters either side of `phase`: mixAt(p), then read numbers with N and colours with C
const MIX = { a: PAL[0], b: PAL[1], t: 0 };
const mixAt = (p) => { let i = 0; while (i < PAL.length - 2 && p >= PAL[i + 1].p) i++; MIX.a = PAL[i]; MIX.b = PAL[i + 1]; MIX.t = smooth(MIX.a.p, MIX.b.p, p); };
const N = (k) => lerp(MIX.a.n[k], MIX.b.n[k], MIX.t), C = (k, o, gain) => labMix(MIX.a.c[k], MIX.b.c[k], MIX.t, o.value, gain);
const track = (T, p, j) => { let i = 0; while (i < T.length - 2 && p > T[i + 1][0]) i++; const a = T[i], b = T[i + 1]; return lerp(a[j], b[j], sat((p - a[0]) / (b[0] - a[0]))); };
const dirOf = (azDeg, elDeg, out) => { const a = azDeg * Math.PI / 180, e = elDeg * Math.PI / 180; return out.set(Math.cos(e) * Math.cos(a), Math.sin(e), -Math.cos(e) * Math.sin(a)); };

const col = () => ({ value: new THREE.Color(1, 1, 1) }), num = (value) => ({ value }), vec = () => ({ value: new THREE.Vector3(1, 0, 0) });
export const ENV = {
  u: { // shared by reference: put these same objects in material.uniforms
    uTime: num(0), uSunDir: vec(), uSunCol: col(), uTop: col(), uMid: col(), uHor: col(), uDeep: col(), uWater: col(), uLit: col(), uFoam: col(), uFog: col(), uFogDen: num(0.003),
    uAmb: num(1), uNight: num(0), uBio: num(0), uExposure: num(1), uFlow: num(0), uCam: { value: new THREE.Vector3() },
    uSkySun: vec(), uSkyGlowIn: col(), uSkyGlowOut: col(), uSkyGlow: num(1), uSkyMoon: vec(), uSkyMoonCol: col(), uSkyAnti: col(), uSkyShade: col(), uSkyAway: { value: new THREE.Vector3(-1, 0, 0) },
    uRock: col(), uRockLit: col(), uLeaf: col(), uLeafLit: col(), uSand: col(), uSandLit: col(), // islands: shade and light of each stuff
  },
  phase: 0, drift: true, cur: null, dayLength: 420, // seconds for a full loop through MOOD_ORDER
  sunEl: 9, moonEl: -30, lamps: 0, // degrees / 0..1, handy for life, audio and post
};
export const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir,uSunCol,uTop,uMid,uHor,uDeep,uWater,uLit,uFoam,uFog,uCam,uSkySun,uSkyGlowIn,uSkyGlowOut,uSkyMoon,uSkyMoonCol,uSkyAnti,uSkyShade,uSkyAway; uniform float uTime,uFogDen,uAmb,uNight,uBio,uExposure,uFlow,uSkyGlow;
// The air without clouds or sun disc. Cheap: also used for reflections and fog.
vec3 skyBase(vec3 d){ float h=max(d.y,0.0);
  vec3 c=mix(uHor,uMid,1.0-exp(-h*h*46.0-h*3.2)); c=mix(c,uTop,smoothstep(0.03,0.62,h));
  // Opposite the sun: a rosy belt of last light, standing on the blue shadow the world itself throws into the air.
  float b=smoothstep(-0.25,0.95,dot(d.xz,uSkyAway.xy))*uSkyAway.z; c=mix(c,uSkyAnti,b*0.72*smoothstep(0.03,0.13,h)*smoothstep(0.40,0.14,h)); c=mix(c,uSkyShade,b*0.80*smoothstep(0.105,0.0,h));
  // Coloured air round the sun: wide ember, then gold. Blended, never added, so
  // it can not clip. Soft steps in the distance print it as faint rings of light.
  vec3 v=(d-uSkySun)*vec3(1.0,1.35,1.0); float a=length(v),q=a*11.0,f=fract(q); a=mix(a,(q-f+f*f*f*(f*(f*6.0-15.0)+10.0))/11.0,0.55);
  c=mix(c,uSkyGlowOut*1.12,uSkyGlow*0.88*exp(-a*a*7.0)); c=mix(c,uSkyGlowIn*1.2,uSkyGlow*0.95*exp(-a*6.2));
  if(uSkyMoonCol.b>0.0){ float m=length(d-uSkyMoon); c+=uSkyMoonCol*(0.13*exp(-m*4.2)+0.20*exp(-m*17.0)); } return c; }
vec3 applyFog(vec3 c, vec3 p){ vec3 v=p-uCam; float l=length(v); float f=1.0-exp(-pow(l*uFogDen,1.35)); vec3 d=v/max(l,1e-3); vec3 fc=mix(uFog,skyBase(vec3(d.x,max(d.y,0.015),d.z)),0.6); return mix(c,fc,f); }
`;

const DOME_VS = `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position=p.xyww; }`;
const DOME_FS = SKY_GLSL + /* glsl */`
varying vec3 vD; uniform sampler2D uNoise; uniform vec3 uDisc,uCloudLit,uCloudDark; uniform vec4 uCloud,uSunA,uMetA,uMetB; uniform vec3 uCR,uCU,uCF; uniform float uStars,uFlash,uSkyT,uMoonVis; uniform vec3 uStorm;
// Where a direction lands on the picture plane. Sun and moon are drawn there, so
// they stay perfectly round however far off-centre a wide lens puts them.
vec2 scr(vec3 d){ return vec2(dot(d,uCR),dot(d,uCU))/max(dot(d,uCF),0.05); }
vec2 onDisc(vec3 d,vec3 c,float r){ vec2 q=(scr(d)-scr(c))/r,up=normalize(vec2(uCR.y,uCU.y)); return vec2(q.x*up.y-q.y*up.x,dot(q,up))+(dot(d,c)<0.7?9.0:0.0); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
// one layer of stars on a stereographic grid; sized in pixels so they stay crisp
float stars(vec2 p,float px,float keep){ vec2 i=floor(p),r=h22(i),f=p-i-0.08-0.84*r; float b=h22(i+71.7).x; if(b>keep) return 0.0; b/=keep; float tw=0.72+0.28*sin(uTime*(1.1+2.6*r.x)+r.y*40.0); return smoothstep(1.5,0.2,length(f)/(px*(0.62+0.50*b)))*(0.18+0.82*b*b*b*b)*tw; }
void main(){ vec3 d=normalize(vD); float pix=length(fwidth(d))*0.75;
  if(d.y<0.0){ // the sea beyond the edge of the ocean mesh, so the horizon is always water; ripples there still tip toward darker sky
    float l=max(uCam.y,0.3)/max(-d.y,1e-4),k=exp(-max(l-420.0,0.0)*0.0014); vec3 r=skyBase(vec3(d.x,mix(0.04,0.20,k),d.z)); vec3 w=mix(mix(uDeep,uWater,0.45)*(0.35+0.65*uAmb),r,mix(0.80,0.52,k)); float g=max(dot(normalize(vec3(d.x,0.0,d.z)),normalize(vec3(uSunDir.x,0.0,uSunDir.z))),0.0); w+=uSunCol*0.10*pow(g,260.0);
    vec2 wp=(uCam.xz+d.xz*l)*vec2(0.021,0.034); float rip=texture2D(uNoise,wp+vec2(0.0,uTime*0.004)).b-0.5; w*=1.0+rip*1.5*exp(-l*0.0011); gl_FragColor=vec4(applyFog(w,uCam+d*l),1.0); return; }
  vec3 c=skyBase(d); float az=atan(-d.z,d.x),el=asin(d.y),da=az-uSunA.x; da-=6.2831853*floor(da/6.2831853+0.5); vec2 s=vec2(da*cos(uSunA.y),el-uSunA.y); float sr=length(s); float near=exp(-sr*2.6)*uSkyGlow;
  // Azimuth jumps by a full turn straight along -x. Everything painted by azimuth repeats a whole number of times round
  // the horizon, and its gradients are taken without the jump, so there is no seam to find.
  vec2 ga=vec2(dFdx(az),dFdy(az)); ga-=6.2831853*floor(ga/6.2831853+0.5); vec2 ge=vec2(dFdx(el),dFdy(el));
  #define AZT(uv,kx,ky) textureGrad(uNoise,uv,vec2(ga.x*(kx),ge.x*(ky)),vec2(ga.y*(kx),ge.y*(ky)))
  float front=0.5+0.5*dot(d.xz,uSkyAway.xy)/max(length(d.xz),1e-3); front*=front*uSkyAway.z; // cloud that faces the sun, and we see its lit side
  vec3 litCloud=mix(uCloudLit,uSkyAnti*1.15,0.75*front*uSkyGlow*(1.0-uCloud.z)); // over there the low light on it is rose, no longer gold
  // --- night: stars, milky way, moon
  if(uStars>0.01){ vec2 p=d.xz/(1.0+d.y); float ps=pix/(1.0+d.y); float v=uStars*smoothstep(0.02,0.30,d.y);
    float band=dot(d,normalize(vec3(0.442,-0.749,-0.493)))-0.02; float mw=exp(-band*band*60.0); vec3 dn=texture2D(uNoise,p*1.5+0.3).rgb; float dust=dn.r*0.62+dn.b*0.38;
    c+=mix(vec3(0.05,0.10,0.26),vec3(0.20,0.25,0.42),dust)*mw*(0.25+smoothstep(0.38,0.72,dust))*0.29*v;
    float st=stars(p*46.0,ps*46.0,0.16+0.62*mw*dust)*0.42+stars(p*17.0+9.0,ps*17.0*1.3,0.40)*1.5; c+=mix(vec3(0.75,0.85,1.0),vec3(1.0,0.86,0.70),step(0.8,h22(floor(p*17.0+9.0)).y))*st*v; }
  // --- cloud: one cover value and one light value from whichever layers the mood uses
  float cov=0.0,lum=0.0;
  if(uCloud.x>0.01){ // cirrus, combed along the wind so the streaks fan out from where the sun sets; on the far side they curl, or one overhead would stand in the sky like a wall
    vec2 P=d.xz/(d.y+0.13); vec2 w=vec2(P.x*0.980-P.y*0.195,P.x*0.195+P.y*0.980); float bend=min(w.x,0.0); w.y+=0.13*bend*bend; vec2 uv=vec2(w.x*0.040-uSkyT*0.0011,w.y*0.115);
    float n=texture2D(uNoise,uv+vec2(0.0,0.31)).r; float m=texture2D(uNoise,uv*vec2(2.1,4.3)+vec2(n*0.42,n*0.8)).r; float k=n*0.64+m*0.36;
    float a=smoothstep(0.50,0.80,k)*smoothstep(0.03,0.17,d.y)*uCloud.x; cov=a*0.86; lum=0.25+0.75*smoothstep(0.42,0.75,m)*(0.36+0.9*near+0.45*front); }
  if(uCloud.y>0.01){ // low bars of cloud close to the horizon; the side that faces the sun burns, so at sunset it is the belly
    const float KB=3.0/6.2831853; vec2 uv=vec2(az*KB-uSkyT*0.0009,el*2.9+0.13); vec4 t=AZT(uv,KB,2.9); float n=t.r+(t.b-0.5)*0.13; vec2 to=mix(normalize(vec2(s.x*0.25,s.y)+1e-4),vec2(0.0,1.0),smoothstep(1.6,2.6,abs(da))); float n2=AZT(uv+to*vec2(0.02,0.085),KB,2.9).r;
    float env=smoothstep(0.012,0.055,el)*smoothstep(0.36,0.10,el); float a=smoothstep(0.50,0.68,n)*env*uCloud.y; float l=clamp(0.46+(n2-t.r)*4.6+(t.b-0.5)*0.9,0.0,1.0)*(0.62+0.75*near+0.42*front); lum=mix(lum,l,a); cov=max(cov,a*0.88); }
  if(uCloud.z>0.01){ // trade cumulus: two rows of flat-based puffs
    float x=az-uSkyT*0.0013,row=0.2*sin(x); // each heading reads another row, or the same cloud would stand over every third of the horizon
    for(int i=0;i<2;i++){ float b=i==0?0.040:0.135,sc=i==0?0.060:0.135,F=i==0?8.5:4.2; float v=(el-b)/sc; if(v<-0.15||v>1.6) continue; float r1=i==0?4.0:3.0,r2=i==0?21.0:8.0,k1=r1/6.2831853,k2=r2/6.2831853,w1=i==0?17.0/21.0:0.75,w2=i==0?61.0/21.0:2.875,off=float(i)*2.37,kv=F*0.62;
      float t=AZT(vec2(x*k1+off*0.62,0.17+0.41*float(i)+row),k1,0.0).r-0.24*(1.0-uCloud.z); float H=smoothstep(0.44,0.78,t); if(H<0.02) continue;
      // cauliflower: big billows carrying small ones, all pushed about by a warp so no cell stays a circle
      vec2 P=vec2(x*k2+off*F*0.40,(el-b)*kv)+0.07*t; P+=(AZT(P*w1+0.23,k2*w1,kv*w1).rb-0.5)*vec2(0.16,0.10); vec4 n=AZT(P,k2,kv),m=AZT(P*w2+0.37,k2*w2,kv*w2); float up=AZT(P+vec2(-0.012,0.040),k2,kv).g;
      float bill=0.58*(1.0-n.g*n.g)+0.27*(1.0-m.g*m.g)+0.22*(m.b-0.5); float fld=H*0.98+(bill-0.56)*0.66*smoothstep(0.0,0.35,H)-max(v,0.0)-0.07+0.10*(n.r-0.5);
      float a=smoothstep(0.0,0.09+0.10*v,fld)*smoothstep(-0.03,0.06,v+(n.b-0.5)*0.16)*smoothstep(0.0,0.2,uCloud.z);
      float bulge=clamp(0.5+2.6*(up-n.g)+0.55*(bill-0.56),0.0,1.0), high=smoothstep(-0.05,0.55,v+0.25*(n.r-0.5)), thinE=1.0-smoothstep(0.02,0.30,fld); float l=clamp(0.10+0.50*high+0.46*bulge*(0.45+0.55*high)+0.16*thinE,0.0,1.0); lum=mix(lum,l,a*(1.0-cov*0.3)); cov=max(cov,a*(i==0?0.86:0.96)); } }
  // --- weather far out to sea: towers standing on the horizon with the light on them, and here and there a veil of rain
  if(uStorm.x>0.01&&d.z>0.0&&el<0.27){ const float K1=5.0/6.2831853,K2=11.0/6.2831853,KY=2.15; float x=az-uSkyT*0.00035,sea=smoothstep(0.08,0.50,d.z/max(length(d.xz),1e-3)); vec4 t=AZT(vec2(x*K1+0.21,0.86),K1,0.0); float H=smoothstep(0.45,0.80,t.r)*sea;
    if(H>0.01){ vec2 P=vec2(x*K2,el*KY+0.4)+0.05*t.r; P+=(AZT(P+0.23,K2,KY).rb-0.5)*vec2(0.10,0.08); vec4 n=AZT(P,K2,KY),m=AZT(P*3.0+0.37,K2*3.0,KY*3.0); float up=AZT(P+vec2(0.016*sign(da),0.034),K2,KY).g,v=el/0.155;
      float bill=0.58*(1.0-n.g*n.g)+0.27*(1.0-m.g*m.g)+0.22*(m.b-0.5),fld=H*1.10+(bill-0.56)*0.80*smoothstep(0.0,0.30,H)-v*(0.8+0.4*v)-0.05,body=smoothstep(0.0,0.07+0.10*v,fld);
      float high=smoothstep(0.0,0.75,v+0.25*(n.r-0.5)),l=clamp(0.10+0.42*high+0.50*clamp(0.5+2.4*(up-n.g)+0.5*(bill-0.56),0.0,1.0)*(0.45+0.55*high)+0.14*(1.0-smoothstep(0.02,0.28,fld)),0.0,1.0)*(0.70+0.42*front+0.35*near);
      float rain=smoothstep(0.62,0.72,t.r)*smoothstep(0.075,0.0,el)*smoothstep(0.40,0.62,AZT(vec2(x*K2*2.0+el*1.6,el*0.7),K2*2.0,0.7).r+0.06);
      vec3 w=mix(uCloudDark,litCloud,clamp(l,0.0,1.0)); w=mix(w,uCloudDark,rain*0.45); w+=vec3(0.55,0.66,0.95)*uStorm.y*exp(-pow((az-uStorm.z)*6.0,2.0))*(0.25+0.75*bill); c=mix(c,mix(w,c,0.22+0.55*exp(-el*24.0)),max(body,rain*0.5)*uStorm.x); } }
  vec3 cc=mix(uCloudDark,litCloud,clamp(lum,0.0,1.0));
  if(uCloud.w>0.01&&sr<1.1){ vec2 e=s/max(sr,1e-3); float r=texture2D(uNoise,e*0.42+vec2(uSkyT*0.0006,0.2)).r; c=mix(c,uSkyGlowIn,uCloud.w*0.20*smoothstep(0.47,0.74,r)*smoothstep(0.03,0.16,sr)*smoothstep(1.1,0.65,sr)*exp(-sr*2.7)); }
  c=mix(c,cc,cov);
  // --- sun: crisp, a little flattened, and redder the deeper it stands in the thick air near the sea
  float aa=length(vec2(dFdx(scr(d).x),dFdy(scr(d).y))); vec2 sd=onDisc(d,uSkySun,uSunA.z)*vec2(1.0,${SQUASH.toFixed(2)}); float rr=length(sd),ea=aa/uSunA.z; float disc=smoothstep(1.0+ea,1.0-ea,rr);
  vec3 dc=uDisc*mix(vec3(0.86,0.34,0.09),vec3(1.0),smoothstep(-0.02,0.066,el)); dc=mix(dc,vec3(0.25,2.4,0.40),uFlash); c=mix(c,dc,disc*(1.0-cov*0.80));
  c+=uDisc*uSkyGlow*(1.0-disc)*(0.075*exp(-max(rr-1.0,0.0)*2.4)+0.028*exp(-max(rr-1.0,0.0)*0.55));
  if(uMoonVis>0.005){ vec2 m=onDisc(d,uSkyMoon,uSunA.w); float r=length(m); if(r<1.1){ float em=aa/uSunA.w,mask=smoothstep(1.0+em,1.0-em,r),z=sqrt(max(0.0,1.0-r*r)); float ph=smoothstep(-0.10,0.75,dot(vec3(m,z),vec3(0.36,0.20,0.91))+0.30); // near enough full to read as a disc, not an egg
    float mare=texture2D(uNoise,m*0.11+vec2(0.36,0.72)).r; vec3 mc=vec3(1.0,0.97,0.90)*(0.62+0.38*z)*(1.0-0.46*smoothstep(0.47,0.66,mare)); c=mix(c,mix(c*1.15+mc*0.22,mc*1.35,ph),mask*uMoonVis*(1.0-cov*0.6)); } }
  if(uFlash>0.002){ vec2 g=vec2(s.x/0.030,el/0.0085); c=mix(c,vec3(0.12,1.5,0.26),uFlash*0.8*exp(-dot(g,g))); g*=0.30; c+=vec3(0.02,0.30,0.08)*uFlash*exp(-dot(g,g)); }
  if(uMetA.w>0.002){ vec3 ab=uMetB.xyz-uMetA.xyz; float t=dot(d-uMetA.xyz,ab)/dot(ab,ab); if(t>0.0&&t<1.02){ float q=dot(d,normalize(cross(uMetA.xyz,uMetB.xyz)))/(pix*(0.25+0.6*t)); c+=vec3(0.85,0.93,1.0)*uMetA.w*t*t*t*exp(-q*q)*2.4*smoothstep(1.02,1.0,t); } }
  c+=(ign(gl_FragCoord.xy)-0.5)*0.006*(0.15+c); gl_FragColor=vec4(max(c,0.0),1.0); }`;

export class Environment {
  constructor(game) {
    this.game = game; this.scene = game.scene; this.lightA = new THREE.Vector3(); this.lightB = new THREE.Vector3(); this.skyT = 0; this.glide = null; this.shift = 0; this.tall = 0;
    this.nextMeteor = 9; this.nextBolt = 14; this.bolt = 9; this.meteor = 0; this.flashed = false; this._build(); this.horizon = new Horizon(game, this); this.setPhase(0); this.islands = new Islands(game);
  }
  setLite(on) { this.islands.setLite(on); }
  setMood(name) { const i = MOOD_ORDER.indexOf(name); if (i < 0) return; this.glide = null; this.setPhase(i); }
  // time-lapse to a mood: the sun really travels there, clouds race
  glideTo(name, secs = 7) { const n = MOOD_ORDER.length, i = MOOD_ORDER.indexOf(name); if (i < 0) return; let d = (i - ENV.phase) % n; if (d < 0.02) d += n; this.glide = { from: ENV.phase, d, t: 0, secs }; }
  setPhase(p) {
    const n = MOOD_ORDER.length, u = ENV.u, own = this.own; p = ((p % n) + n) % n; ENV.phase = p;
    mixAt(p);
    const G = N('skyPow'); C('top', u.uTop, G); C('mid', u.uMid, G); C('hor', u.uHor, G); const W = G * N('glowPow'); C('glowIn', u.uSkyGlowIn, W); C('glowOut', u.uSkyGlowOut, W); C('deep', u.uDeep); C('water', u.uWater); C('lit', u.uLit); C('foam', u.uFoam); C('fog', u.uFog); C('sunCol', u.uSunCol, N('sunPow'));
    C('disc', own.uDisc, N('discPow')); C('cloudLit', own.uCloudLit, 1.2); C('cloudDark', own.uCloudDark); C('rock', u.uRock); C('rockLit', u.uRockLit); C('leaf', u.uLeaf); C('leafLit', u.uLeafLit); C('sand', u.uSand); C('sandLit', u.uSandLit); C('anti', u.uSkyAnti, G); C('shade', u.uSkyShade, G); C('land', this.horizon.u.uLand); C('landLit', this.horizon.u.uLandLit);
    u.uFogDen.value = N('fogDen'); u.uAmb.value = N('amb'); u.uNight.value = N('night'); u.uBio.value = N('bio'); u.uExposure.value = N('exposure'); own.uCloud.value.set(N('cirrus'), N('bands'), N('cumulus'), N('rays')); own.uStars.value = N('stars'); ENV.lamps = N('lamps'); this.horizon.mist = N('mist');
    // bodies
    const sa = track(SUN, p, 1) + this.shift, se = this._sunEl(p), ma = track(MOON, p, 1) + this.shift, me = track(MOON, p, 2), vis = N('moon') * smooth(-1.5, 1.5, me), D = Math.PI / 180; ENV.sunEl = se; ENV.moonEl = me; ENV.azShift = this.shift;
    dirOf(sa, se, u.uSkySun.value); u.uSkyAway.value.set(-Math.cos(sa * D), Math.sin(sa * D), N('belt')); own.uStorm.value.x = N('storm') * sat(1 - 2 * N('cumulus')); // never both kinds of cloud at once
    dirOf(ma, me, u.uSkyMoon.value); own.uSunA.value.set(sa * D, se * D, SUN_R * DISC, MOON_R * DISC); own.uMoonVis.value = vis;
    u.uSkyGlow.value = smooth(-11, -1, se) * (1 - 0.62 * smooth(9, 30, se)); u.uSkyMoonCol.value.setRGB(0.50, 0.68, 1.0).multiplyScalar(vis);
    // the light that matters: sun, then its afterglow, handed to the moon in the dim blue moment and back before dawn
    dirOf(sa, Math.max(se, 1.6), this.lightA); dirOf(ma, Math.max(me, 1.6), this.lightB); const k = smooth(1.42, 1.62, p) * smooth(2.80, 2.66, p); u.uSunDir.value.copy(this.lightA).lerp(this.lightB, k).normalize();
    // green flash: only while the last sliver of sun is on the sea
    // (the disc is round on the picture plane, so its height in the sky depends on where the lens looks)
    const limb = se * D + SUN_R * DISC / SQUASH * u.uSkySun.value.dot(own.uCF.value); own.uFlash.value = p < 2 ? smooth(0, 1, 1 - Math.abs(limb - 0.0022) / 0.0042) : 0;
    this.name = MOOD_ORDER[Math.floor(p)]; ENV.cur = MOODS[this.name];
  }
  // On tall screens the sun goes down behind the wave rather than the sea, so hold
  // it a little higher through dusk, resting on the shoulder.
  _sunEl(p) { const e = track(SUN, p, 2); return e + this.tall * 2.8 * smooth(-5, 0.6, e) * smooth(9, 2.5, e); }
  _build() {
    this.own = { uNoise: { value: noiseTexture() }, uDisc: col(), uCloudLit: col(), uCloudDark: col(), uCloud: { value: new THREE.Vector4() }, uSunA: { value: new THREE.Vector4() }, uCR: vec(), uCU: vec(), uCF: vec(), uMoonVis: num(0), uStars: num(0), uFlash: num(0), uSkyT: num(0), uMetA: { value: new THREE.Vector4() }, uMetB: { value: new THREE.Vector4() }, uStorm: { value: new THREE.Vector3(1, 0, -1.8) } };
    // Drawn after everything opaque, on the far plane, so no pixel behind the wave is ever shaded.
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...ENV.u, ...this.own }, vertexShader: DOME_VS, fragmentShader: DOME_FS }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 90; this.scene.add(this.sky);
  }
  _meteor(dt) {
    const A = this.own.uMetA.value, B = this.own.uMetB.value, u = this.own; if (this.meteor > 0) { this.meteor -= dt / 0.9; const t = 1 - this.meteor, e = t * (2 - t); B.copy(this.metFrom).lerp(this.metTo, e); A.copy(this.metFrom).lerp(this.metTo, Math.max(0, e - 0.42)); A.w = this.meteor > 0 ? smooth(0, 0.12, t) * smooth(1, 0.55, t) * u.uStars.value : 0; return; }
    if (u.uStars.value < 0.7) return; this.nextMeteor -= dt; if (this.nextMeteor > 0) return; this.nextMeteor = 16 + Math.random() * 26; this.meteor = 1; const o = u.uCF.value, az = Math.atan2(-o.z, o.x) * 180 / Math.PI + lerp(34, -8, Math.random()), el = 17 + Math.random() * 9, down = 5 + Math.random() * 5, w = (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 8), v = this.lightA; this.metFrom ??= new THREE.Vector4(); this.metTo ??= new THREE.Vector4(); dirOf(az, el, v); this.metFrom.set(v.x, v.y, v.z, 0); dirOf(az + w, el - down, v); this.metTo.set(v.x, v.y, v.z, 0);
  }
  // sheet lightning a long way out to sea, now and then, without a sound: a cloud lights up from inside and dims again
  _bolt(dt) {
    const S = this.own.uStorm.value; if (ENV.u.uNight.value < 0.6) { S.y = 0; return; } this.nextBolt -= dt; this.bolt += dt;
    if (this.nextBolt < 0) { this.nextBolt = 18 + 26 * Math.random(); this.bolt = 0; S.z = -(0.9 + 1.4 * Math.random()); }
    const t = this.bolt; S.y = t > 1.6 ? 0 : 1.1 * (smooth(0, 0.05, t) * Math.exp(-t * 5) + 0.7 * smooth(0.34, 0.42, t) * Math.exp(-Math.max(0, t - 0.4) * 3.6));
  }
  update(dt) {
    const g = this.game, before = ENV.phase; ENV.u.uTime.value += dt; ENV.u.uCam.value.copy(g.camera.position); const e = g.camera.matrixWorld.elements, o = this.own; o.uCR.value.set(e[0], e[1], e[2]); o.uCU.value.set(e[4], e[5], e[6]); o.uCF.value.set(-e[8], -e[9], -e[10]);
    // tall screens see a narrower slice of horizon: bring sun, moon and land into it
    this.tall = smooth(1.3, 0.55, g.camera.aspect); this.shift = -16 * this.tall;
    let p = before; if (this.glide) { const G = this.glide; G.t = Math.min(1, G.t + dt / G.secs); p = G.from + G.d * smooth(0, 1, G.t); if (G.t >= 1) this.glide = null; } else if (ENV.drift) p += dt / ENV.dayLength * MOOD_ORDER.length; this.setPhase(p);
    this.skyT += dt + Math.min(3, Math.abs(p - before) * 60); this.own.uSkyT.value = this.skyT; this._meteor(dt); this._bolt(dt);
    const fl = this.own.uFlash.value > 0.5; if (fl && !this.flashed && this.tall < 0.5) g.bus.emit('greenFlash', {}); this.flashed = fl; this.horizon.update(dt); this.islands.update(dt);
  }
}
