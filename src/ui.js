// UI. The poster (title), the few quiet words during a ride, hints that retire
// themselves, and the menu.
import * as THREE from 'three';
import { clamp, damp, lerp, sat, smooth } from './mathx.js';
import { U } from './wave.js';
import { ENV, MOODS, MOOD_ORDER } from './env.js';
import { MARK } from './fonts/wordmark.js';

// ------------------------------------------------------------------ helpers
const KEY = 'one-more-wave';
const h = (tag, attrs, ...kids) => {
  const el = document.createElement(tag);
  for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
  return el;
};
const svg = (vb, inner, cls = '') => `<svg class="${cls}" viewBox="${vb}" aria-hidden="true" focusable="false">${inner}</svg>`;
const listOf = (v) => { try { const a = typeof v === 'function' ? v() : v; return Array.isArray(a) ? a : a && typeof a === 'object' ? Object.entries(a).map(([id, o]) => (typeof o === 'object' ? { id, ...o } : { id, name: String(o) })) : []; } catch { return []; } };
const nameOf = (o, i) => { const s = typeof o === 'string' ? o : o?.label || o?.name || o?.title || o?.id || `No. ${i + 1}`; return s.charAt(0).toUpperCase() + s.slice(1); };

const ARROW = { right: 'M4 10h12M11 5l5 5-5 5', left: 'M16 10H4M9 5l-5 5 5 5', up: 'M10 16V4M5 9l5-5 5 5', down: 'M10 4v12M5 11l5 5 5-5' };
const cap = (k) => (ARROW[k] ? `<kbd class="cap"><span class="sr">${k} arrow</span>${svg('0 0 20 20', `<path d="${ARROW[k]}"/>`)}</kbd>` : `<kbd class="cap${k.length > 1 ? ' wide' : ''}">${k}</kbd>`);
const withCaps = (s) => s.replace(/\{(\w+)\}/g, (_, k) => cap(k));

// ------------------------------------------------------------ the wordmark
// It stands on the real horizon, inside the scene: the surfer and the spray pass
// in front of it, the near wave covers its feet, and it is reflected in the sea.
class Poster {
  constructor(game) {
    this.game = game; this.rise = 0; this.want = 1; this.shift = 1; this.over = 0; this.lift = 0; this.cx = new Float32Array(18); this.cy = new Float32Array(18); this.light = 0; this.horizon = 0; this.tilt = null;
    const u = this.u = {
      uMark: { value: null }, uBox: { value: new THREE.Vector4() }, uView: { value: new THREE.Vector2(1, 1) }, uTilt: { value: 0 }, uPad: { value: 0 }, uFlip: { value: 0 }, uAspect: { value: 1 },
      uNear: { value: 0.1 }, uFar: { value: 1000 }, uRise: { value: 0 }, uLift: { value: 0 }, uDist: { value: 10 }, uOver: { value: 0 }, uT: { value: 0 }, uCalm: { value: game.reduced ? 0 : 1 }, uFade: { value: 1 }, uInk: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
    };
    const vs = (refl) => `
      uniform vec4 uBox; uniform vec2 uView; uniform float uTilt,uPad,uNear,uFar,uOver,uLift,uDist; varying vec2 vP;
      void main(){ // uBox: left, horizon y, width, height in pixels. vP: 0..1 across, height above the water in box heights
        vP = vec2(mix(-uPad,1.0+uPad,uv.x), ${refl ? '-uv.y*(0.95+uLift)' : 'uv.y*(1.12+uLift)-uLift-0.012'});
        vec2 q = vec2((vP.x-0.5)*uBox.z, vP.y*uBox.w); float c=cos(uTilt), s=sin(uTilt);
        vec2 px = vec2(uBox.x+0.5*uBox.z, uBox.y${refl ? '' : '+uLift*uBox.w'}) + vec2(c*q.x-s*q.y, s*q.x+c*q.y);
        float D = mix(${refl ? 'uDist' : '30.0'}, 0.6, uOver); // metres from the lens, for occlusion only
        gl_Position = vec4(px/uView*2.0-1.0, (uFar+uNear)/(uFar-uNear)-2.0*uFar*uNear/((uFar-uNear)*D), 1.0); }`;
    const common = `
      uniform sampler2D uMark; uniform float uFade,uRise,uT,uCalm,uFlip,uAspect,uLift; uniform vec3 uInk,uSun; varying vec2 vP;
      float swell(float x){ return 0.020*sin(x*5.2-uT*0.85)+0.009*sin(x*11.0-uT*1.35+1.7); } // the sea lifts them as it passes
      float sink(float x){ float r=clamp(uRise*1.7-0.7*x,0.0,1.0); r=r*r*(3.0-2.0*r); return (1.0-r)*(1.16+uLift); } // they come up one after another, like a wave peeling
      vec2 mark(float x, float y, float blur){ return texture2D(uMark, vec2(mix(x,1.0-x,uFlip), y), blur).rg; }`;
    const make = (refl, frag) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs(refl), fragmentShader: common + frag, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; m.renderOrder = refl ? -4 : -3; game.scene.add(m); return m; };
    this.letters = make(false, `
      void main(){ float y = vP.y + sink(vP.x) - uCalm*swell(vP.x) + 0.014; vec2 m = mark(vP.x, y, -0.4);
        float edge = smoothstep(-0.004,0.004,vP.y+uLift); float a = clamp(m.r+m.g,0.0,1.0)*edge*step(-0.02,y)*step(y,1.08)*uFade; if(a<0.004) discard;
        gl_FragColor = vec4(mix(uInk,uSun,m.g/max(m.r+m.g,1e-3)), a); }`);
    this.mirror = make(true, `
      void main(){ float q=-vP.y, x=vP.x, z=log(q+0.022); // ripples are fine at the horizon and broad near the lens
        float wob = sin(z*21.0+uT*1.9+1.6*sin(x*9.0+uT*0.5))*0.6+sin(z*37.0-uT*2.6+x*15.0)*0.4;
        float X = x + uCalm*wob*(0.0015+0.045*q)/uAspect*2.0; float y = (q-uLift)*1.35 + sink(x) - uCalm*swell(x) + 0.014 + uCalm*wob*0.02*q;
        vec2 m = mark(X, y, q*3.4); float slip = smoothstep(-0.25,0.55,sin(z*13.0+uT*1.1+2.2*sin(x*5.0-uT*0.35)+x*3.0)); // the image breaks into slivers
        float a = clamp(m.r+m.g,0.0,1.0)*step(-0.02,y)*step(y,1.08)*0.70*exp(-q*2.4)*mix(1.0,slip,clamp(q*3.2,0.0,0.9))*smoothstep(0.52,0.30,q)*(1.0-smoothstep(0.04,0.4,uLift))*uFade; if(a<0.004) discard;
        gl_FragColor = vec4(mix(uInk,uSun,m.g/max(m.r+m.g,1e-3)), a); }`);
    this._paint();
  }
  // Letters in red, sun in green, on one mip-mapped texture.
  _paint() {
    const M = MARK, pad = 24, hi = this.game.quality.high, W = hi ? 2048 : 1280, k = W / (M.x1 - M.x0 + 2 * pad), H = Math.ceil((M.bottom - M.top + 2 * pad) * k), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.setTransform(k, 0, 0, k, (pad - M.x0) * k, (pad - M.top) * k); x.globalCompositeOperation = 'lighter'; x.fillStyle = '#f00'; x.fill(new Path2D(M.d)); x.fillStyle = '#0f0'; x.beginPath(); x.arc(M.sun[0], M.sun[1], M.sun[2], 0, 7); x.fill();
    const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace;
    // crop so that v = 0 is the baseline and v = 1 the top of the box
    const total = M.bottom - M.top + 2 * pad, base = M.bottom - M.base + pad, tall = M.base - M.top; this.vScale = tall / total; this.vBase = base / total; this.uScale = (M.x1 - M.x0) / (M.x1 - M.x0 + 2 * pad); this.uOff = pad / (M.x1 - M.x0 + 2 * pad); this.ratio = tall / (M.x1 - M.x0);
    for (const m of [this.letters, this.mirror]) m.material.fragmentShader = m.material.fragmentShader.replace('vec2(mix(x,1.0-x,uFlip), y)', `vec2(${this.uOff.toFixed(5)}+${this.uScale.toFixed(5)}*mix(x,1.0-x,uFlip), ${this.vBase.toFixed(5)}+${this.vScale.toFixed(5)}*y)`);
    this.u.uMark.value = t; this.u.uPad.value = 0.006; this.u.uAspect.value = 1 / this.ratio;
  }
  // Size and place, in CSS pixels. Shared with the DOM so the invitation lines up.
  layout(w, hgt) { const asp = w / hgt, W = Math.min(w * lerp(0.88, 0.62, sat((asp - 0.8) / 0.8)), hgt * 1.16, 1400), left = Math.max(20, w * lerp(0.07, 0.055, sat(asp - 0.8))); return { W, left, H: W * this.ratio }; }
  update(dt, ui) {
    const g = this.game, u = this.u, cam = g.camera, w = innerWidth, hgt = innerHeight, title = g.mode === 'title';
    this.want = title ? 1 : 0; if (!title && this.rise <= 0 && this.shift <= 0.001) { if (this.shift) { this.shift = 0; cam.clearViewOffset(); } this.letters.visible = this.mirror.visible = false; return; }
    this.rise = title ? Math.min(1, this.rise + dt / 2.6) : Math.max(0, this.rise - dt / 1.15);
    // compose the poster: the surfer belongs right of the lettering. The camera has its own title shot; this is for one that has not
    this.shift = title ? 1 : damp(this.shift, 0, 1.7, dt); if (!title && this.shift < 0.004) this.shift = 0;
    const sx = g.cam.setView ? 0 : this.shift * 0.075 * smooth(0.9, 1.5, w / hgt); if (sx > 0) cam.setViewOffset(w, hgt, -sx * w, 0, w, hgt); else if (cam.view?.enabled) cam.clearViewOffset();
    // where is the horizon, and how is it tilted?
    const f = this._f || (this._f = new THREE.Vector3()), a = this._a || (this._a = new THREE.Vector3()), b = this._b || (this._b = new THREE.Vector3());
    cam.getWorldDirection(f); f.y = 0; f.normalize(); const s = 0.25; a.set(f.x + f.z * s, 0, f.z - f.x * s).multiplyScalar(1000).add(cam.position).project(cam); b.set(f.x - f.z * s, 0, f.z + f.x * s).multiplyScalar(1000).add(cam.position).project(cam);
    const L = this.layout(w, hgt), slope = ((b.y - a.y) * hgt) / ((b.x - a.x) * w), midX = L.left + L.W / 2, hy = (a.y * 0.5 + 0.5) * hgt + slope * (midX - (a.x * 0.5 + 0.5) * w);
    const tall = 1 - smooth(0.8, 1.15, w / hgt), wide = smooth(1.15, 1.6, w / hgt), top = hgt - L.H * 1.03 - Math.max(12, hgt * 0.03) - tall * L.W * 0.06; this.horizon = clamp(hy, hgt * 0.34, Math.max(hgt * 0.34, top));
    // Upright phones look straight into the wall of the wave, so there the words leave the horizon and lie along the shoulder of the wave instead.
    const r = g.rider, X = this.cx, Y = this.cy; let n = 0; for (let i = 0; i < 18; i++) {
      g.wave.point(r.p.x - 3 + i * i * 0.16 + i, U.LIP, a); if ((a.x - cam.position.x) * f.x + (a.z - cam.position.z) * f.z < 0.5) continue; a.project(cam); const px = (a.x * 0.5 + 0.5) * w; if (px < L.left - 40 || px > L.left + L.W * 1.02) continue; X[n] = px; Y[n++] = (a.y * 0.5 + 0.5) * hgt; }
    let along = slope; if (n > 1) along = clamp((Y[0] - Y[n - 1]) / Math.max(30, X[0] - X[n - 1]), -0.2, 0.42) * 0.62; const tilt = Math.atan(lerp(slope, along, tall));
    let need = tall * L.H * 0.12; for (let i = 0; i < n; i++) { const k = (X[i] - L.left) / L.W, crest = Y[i] - (this.horizon + Math.tan(this.tilt ?? tilt) * (X[i] - midX)); need = Math.max(need, crest - L.H * lerp(lerp(lerp(0.0, 0.10, wide), -0.12, tall), lerp(lerp(0.42, 0.50, wide), 0.32, tall), smooth(0.66, 0.75, g.input.mirror ? 1 - k : k))); }
    need = Math.min(need, Math.max(0, top - this.horizon)); if (this.first !== false) { this.lift = need; this.tilt = tilt; this.first = false; }
    this.tilt = tall ? damp(this.tilt, tilt, 2, dt) : tilt; this.lift = damp(this.lift, need * (1 - this.over), need > this.lift ? 4 : 0.5, dt);
    // inside the tube the letters come forward and turn to foam so they stay readable
    this.over = damp(this.over, title ? smooth(0.12, 0.5, g.cam?.tube || g.rider.tube || 0) : 0, 3, dt); this.light = damp(this.light, inkLight(), 2.4, dt);
    u.uView.value.set(w, hgt); u.uBox.value.set(L.left, this.horizon, L.W, L.H); u.uTilt.value = this.tilt; u.uFlip.value = g.input.mirror ? 1 : 0; u.uNear.value = cam.near; u.uFar.value = cam.far; const fade = g.reduced; u.uRise.value = fade ? 1 : this.rise; u.uFade.value = fade ? this.rise : 1; // reduced motion: fade in place instead of rising from the sea
     u.uLift.value = this.lift / L.H; u.uDist.value = cam.position.distanceTo(a.set(r.p.x, r.p.y, r.p.z)) + 1.6; u.uOver.value = this.over; u.uT.value += dt;
    const deep = ENV.u.uDeep.value, foam = ENV.u.uFoam.value, k = this.light; u.uInk.value.setRGB(lerp(deep.r * 0.42, foam.r * 0.92, k), lerp(deep.g * 0.36, foam.g * 0.92, k), lerp(deep.b * 0.36, foam.b * 0.92, k)); sunInk(u.uSun.value);
    this.letters.visible = this.mirror.visible = this.rise > 0.001;
  }
}
// Per mood: is the lettering printed light (1) or dark (0), and what colour is the sun that ends the line?
const INK = { golden: [0, '#d8432b'], dusk: [0, '#ffc94f'], night: [1, '#ffe9b0'], dawn: [0, '#e8583c'], noon: [0, '#ffd43a'] };
const INK_LIN = MOOD_ORDER.map((m) => new THREE.Color((INK[m] || INK.golden)[1]));
const moodPos = () => { const n = MOOD_ORDER.length, p = ((ENV.phase % n) + n) % n, i = Math.floor(p); return [i, (i + 1) % n, smooth(0.35, 1, p - i)]; };
const inkLight = () => { const [i, j, t] = moodPos(); return lerp((INK[MOOD_ORDER[i]] || INK.golden)[0], (INK[MOOD_ORDER[j]] || INK.golden)[0], smooth(0.35, 0.65, t)); };
const sunInk = (c) => { const [i, j, t] = moodPos(); return c.copy(INK_LIN[i]).lerp(INK_LIN[j], t); };

// While the poster is up the sea stays open-faced: tubes laid out ahead are set
// aside (a curtain of water would hide the title) and put back when you paddle out.
class CalmSea {
  constructor(game) { this.game = game; }
  update(title) {
    const D = this.game.dir, S = D?.sections, x = this.game.rider.x; if (D?.setCalm || !Array.isArray(S)) return; // the director may already know how to be calm
    const wall = S.find((s) => s.kind === 'wall' || s.kind === 'mellow');
    for (const s of S) {
      if (title && s.kind === 'barrel' && wall && s.x0 > x + 70) { s._tube = { kind: s.kind, hollow: s.hollow, H: s.H, star: s.star }; s.kind = 'wall'; s.hollow = Math.min(0.28, wall.hollow); s.H = Math.min(s.H, 4.8); s.star = 13; }
      else if (!title && s._tube) { if (s.x0 > x + 80) Object.assign(s, s._tube); s._tube = null; }
    }
  }
}

// ------------------------------------------------------ what you just did
// Names arrive from under a thin swell line, chain into one phrase, drift off.
class Moments {
  constructor(game, el) {
    this.game = game; this.line = h('div', { class: 'phrase' }); this.path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.setAttribute('class', 'swell'); this.svg.append(this.path);
    this.el = h('div', { class: 'moments', 'aria-hidden': 'true' }, this.line, this.svg); el.append(this.el); this.n = 0; this.t = 0; this.live = false; this.last = ''; this.age = 0; game.bus.on('tubeEnter', () => this.clear()); this.rise = 0; this.words = [];
    game.bus.on('moment', (m) => { if (game.ui.mine) this.say(m); });
  }
  say({ name, detail = '', power = 0.5 }) {
    if (!name) return; if (!this.live) { this.line.textContent = ''; this.n = 0; this.live = true; this.el.classList.remove('gone'); this.el.classList.add('on'); }
    const before = this.line.offsetWidth, first = this.n === 0; if (!first && this.last === name) { this.t = 0; return; }
    // later names join the sentence in lower case unless they are proper names (Indy, 360 ...)
    const text = !first && !/^(Indy|Method|Mute|Stalefish|\d)/.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
    const w = h('span', { class: 'word' }, h('b', { style: `--p:${sat(power).toFixed(2)}` }, first ? '' : ',\u00a0', text, /tube|green/i.test(name) && detail ? h('small', {}, detail) : null));
    this.line.append(w); this.n++; this.last = name; this.t = 0;
    const room = innerWidth * (innerWidth < 700 ? 0.9 : 0.62); while (this.line.children.length > 4 || (this.line.children.length > 1 && this.line.offsetWidth > room)) { this.line.firstChild.remove(); const b = this.line.firstChild.firstChild; if (b.firstChild.nodeValue === ',\u00a0') { b.firstChild.nodeValue = ''; const t = b.childNodes[1]; t.nodeValue = t.nodeValue[0].toUpperCase() + t.nodeValue.slice(1); } }
    this.w = this.line.offsetWidth; this.odd = false; this.words = [...this.line.children].map((e) => ({ e, x: e.offsetLeft + e.offsetWidth / 2 }));
    // the phrase re-centres softly as it grows
    const after = this.line.offsetWidth; if (!first && this.line.animate && !this.game.reduced) this.line.animate([{ transform: `translateX(${(after - before) / 2}px)` }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }
  // A small set of swells runs under the words and lifts them as it passes. It stands up with flow.
  _h(x, W) { const e = Math.sin(Math.PI * clamp(x / W, 0, 1)), p = Math.sin(x * 0.030 - this.age * 2.1), q = Math.sin(x * 0.0113 - this.age * 1.15 + 1); return e * (0.5 + 0.5 * p) ** 2 * (0.45 + 0.55 * q * q); }
  update(dt) {
    this.t += dt; if (!this.live && this.t > 2) return; this.age += this.game.reduced ? dt * 0.2 : dt; this.rise = damp(this.rise, 3 + 12 * sat(this.game.flow.level), 1.5, dt);
    if (this.live && this.t > 3.6 && this.game.rider.mode !== 'air') this.clear();
    if ((this.odd = !this.odd)) return; const pad = 44, W = (this.w || 100) + pad * 2, n = Math.ceil(W / 7); let d = ''; for (let i = 0; i <= n; i++) { const x = (W * i) / n; d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (17 - this.rise * this._h(x, W)).toFixed(1); }
    this.path.setAttribute('d', d); if (this.sw !== W) { this.sw = W; this.svg.setAttribute('width', W); this.svg.setAttribute('height', 20); }
    for (const o of this.words) o.e.style.transform = `translateY(${(-0.55 * this.rise * this._h(o.x + pad, W)).toFixed(2)}px)`;
  }
  clear() { if (!this.live) return; this.live = false; this.last = ''; this.t = 0; this.el.classList.remove('on'); this.el.classList.add('gone'); }
}

// ------------------------------------------------------------------- hints
// One at a time, at the moment it helps, gone for good once you have done it.
const HINTS = {
  steer: { keys: '{up} climbs the wave, {down} drops', mouse: 'Move <UP> to climb, <DOWN> to drop', touch: 'Drag <UP> to climb, <DOWN> to drop', pad: 'Stick <UP> climbs, <DOWN> drops' },
  pump: { keys: 'Hold {Space} on the way down', mouse: 'Hold the button on the way down', touch: 'Pull down and hold on the drop', pad: 'Hold {A} on the way down' },
  letgo: { any: 'Let go at the bottom' },
  climb: { keys: 'Hold {Space} and head straight up', mouse: 'Hold and head straight up', touch: 'Pull down and head straight up', pad: 'Hold {A} and head straight up' },
  lip: { any: 'Let go at the lip' },
  spin: { keys: '{up} or {down} to spin, {Space} to grab', mouse: 'Move sideways to spin, press to grab', touch: 'Drag sideways to spin, pull down to grab', pad: 'Stick to spin, {A} to grab' },
  grab: { keys: 'Hold {Space} to grab the board', mouse: 'Hold the button to grab the board', touch: 'Pull down to grab the board', pad: 'Hold {A} to grab the board' },
  flip: { keys: '{up} or {down} to flip', mouse: 'Scroll to flip', touch: 'Swipe up to flip', pad: 'Right stick flips' },
  tube: { any: 'Stay still, let it cover you' },
};
const REST = { steer: 3, letgo: 2, lip: 2, flip: 14, tube: 20, grab: 8 }; // seconds before the same hint may speak again
class Hints {
  constructor(game, el, store) {
    this.game = game; this.store = store; this.done = store.data.learned || (store.data.learned = {}); this.seen = {}; this.last = {}; this.clock = 0; this.cur = null; this.t = 0; this.gap = -1.2; this.upT = 0; this.downT = 0; this.busy = false;
    this.el = h('div', { class: 'hint', role: 'status', 'aria-live': 'polite' }); el.append(this.el);
    const b = game.bus, me = () => game.ui.mine; let flew = false; // only what the player did counts, never a trick the autopilot began
    b.on('pump', (e) => { if (me() && e.q > 0.4) this.learn('pump'); }); b.on('launch', () => { flew = me(); if (flew) this.learn('air'); });
    b.on('land', (e) => { if (!me() || !flew) return; if (e.half > 0) this.learn('spin'); if (e.grabT > 0.18) this.learn('grab'); if (e.flips) this.learn('flip'); }); b.on('tubeExit', (e) => { if (me() && e.time > 1.8) this.learn('tube'); });
  }
  learn(k) { if (this.done[k]) return; this.done[k] = 1; this.store.save(); }
  want() {
    const g = this.game, r = g.rider, D = this.done; if (g.mode !== 'play' || g.zen > 0.5 || g.input.watching || r.mode === 'under') return null;
    if (r.mode === 'air') { if (r.airEta < 0.3 || !D.steer) return null; return !D.spin ? (r.airEta + r.airT > 0.9 ? 'spin' : null) : !D.grab ? 'grab' : !D.flip && r.airEta + r.airT > 1.3 ? 'flip' : null; }
    if (r.tube > 0.3) return D.tube ? null : 'tube';
    if (!D.steer) return 'steer';
    const drop = r.theta < -0.25 && r.u > U.LOW - 0.3;
    if (!D.pump) { if (r.holding && r.u < U.LOW + 1 && r.theta < 0.3) return 'letgo'; if (drop && !r.holding && r.u > U.MID - 0.6) return 'pump'; if (drop && r.holding) return this.cur === 'pump' ? 'pump' : null; return null; }
    if (!D.air && r.d > 5 && r.tube < 0.1 && r.theta > 0.45 && r.u > U.LOW) return r.holding ? 'lip' : r.u < U.HIGH ? 'climb' : null;
    return null;
  }
  update(dt) {
    const g = this.game, i = g.input; if (g.paused) return;
    if (!this.done.steer && g.mode === 'play' && g.zen < 0.5 && i.idle < 1 && g.rider.mode === 'ride') { if (i.steer > 0.5) this.upT += dt; if (i.steer < -0.5) this.downT += dt; if (this.upT > 0.35 && this.downT > 0.35) this.learn('steer'); }
    const w = this.want(); this.t += dt; this.gap += dt; this.clock += dt;
    if (this.cur) {
      const urgent = w && w !== this.cur && this.t > 0.35 && (w === 'letgo' || w === 'lip' || g.rider.mode === 'air'); // the second half of a move must not wait its turn
      if (urgent) this.show(w); else if (this.cur === 'tube' ? this.t > 2.6 : w !== this.cur && this.t > (g.rider.mode === 'air' ? 0.8 : 1.5)) this.hide(); // the tube is worth more than the words: say it once and be quiet
    } else if (w && (this.gap > 1.1 || g.rider.mode === 'air' || w === 'letgo' || w === 'lip') && this.gap > 0.25 && (this.seen[w] || 0) < 9 && this.clock - (this.last[w] ?? -99) > (REST[w] || 5)) this.show(w);
    if (this.cur && this.kind !== i.kind) this.show(this.cur);
  }
  show(k) {
    const kind = this.kind = this.game.input.kind, left = this.game.input.mirror, H = HINTS[k]; if (this.cur !== k) this.seen[k] = (this.seen[k] || 0) + 1; this.cur = k; this.t = 0;
    let s = H[kind] || H.any; const up = left ? 'left' : 'right', down = left ? 'right' : 'left'; s = s.replace('<UP>', up).replace('<DOWN>', down); if (k === 'steer' || k === 'spin') s = s.replace('{up}', `{${up}}`).replace('{down}', `{${down}}`);
    this.el.innerHTML = `<span>${withCaps(s)}</span>`; this.el.classList.add('on');
  }
  hide() { if (!this.cur) return; this.last[this.cur] = this.clock; this.cur = null; this.gap = 0; this.el.classList.remove('on'); }
}

// --------------------------------------------------------- touch affordance
// A faint ring under the steering thumb and one under the holding thumb.
class Thumbs {
  constructor(game, el) { this.game = game; this.ring = h('i', { class: 'thumb ring' }); this.nub = h('i', { class: 'thumb nub' }); this.press = h('i', { class: 'thumb press' }); el.append(h('div', { class: 'thumbs', 'aria-hidden': 'true' }, this.ring, this.nub, this.press)); }
  update() {
    const i = this.game.input, T = i.touches, st = T.length && i.steerer?.role !== 'hold' ? i.steerer : null; let ho = null; for (let k = 0; k < T.length; k++) if (T[k].role === 'hold') ho = T[k];
    this._on(this.ring, !!st); this._on(this.nub, !!st); this._on(this.press, !!ho); this.nub.classList.toggle('held', !!(st && st.pull));
    if (st) { this.ring.style.transform = `translate(${st.x0}px,${st.y0}px)`; const s = i.span || 60, dx = clamp(st.x - st.x0, -s, s), dy = clamp(st.y - st.y0, -s, s); this.nub.style.transform = `translate(${st.x0 + dx}px,${st.y0 + dy}px)`; }
    if (ho) this.press.style.transform = `translate(${ho.x}px,${ho.y}px)`;
  }
  _on(el, v) { if (el._v !== v) { el._v = v; el.classList.toggle('on', v); } }
}

// ------------------------------------------------------------------ the UI
class Store {
  constructor() { this.data = {}; try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && typeof d === 'object' && !Array.isArray(d)) this.data = d; } catch { /* private mode: play on without memory */ } }
  set(k, v) { this.data[k] = v; this.save(); }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* fine */ } }
}
const BOARD = 'M4 30C4 22 7 17 16 14.500C52 5.500 104 2 150 3.500C192 5 224 14 239 30C224 46 192 55 150 56.500C104 58 52 54.500 16 45.500C7 43 4 38 4 30Z'; // a longboard seen from above, nose to the right
const boardButton = (label, onclick, attrs = {}) => h('button', { type: 'button', class: 'board', onclick, ...attrs }, h('i', { html: `<svg viewBox="0 0 242 60" preserveAspectRatio="none" aria-hidden="true"><path class="wake" d="M-8 18C-22 20 -34 20 -48 17M-10 30C-28 32 -44 31 -62 29M-8 42C-20 41 -30 42 -40 44" vector-effect="non-scaling-stroke"/><path class="halo" d="${BOARD}" vector-effect="non-scaling-stroke"/><path class="deck" d="${BOARD}"/></svg>` }), h('span', {}, label));

export class UI {
  constructor(game) {
    this.game = game; this.store = new Store(); const el = this.el = document.getElementById('ui'), S = this.store.data;
    this.cam3 = game.camera; this.poster = new Poster(game); this.calm = new CalmSea(game);
    // title
    this.go = boardButton('Paddle out', (e) => { e.stopPropagation(); this.begin(e); }, { id: 'go' });
    this.title = h('div', { class: 'title', onclick: (e) => this.begin(e) }, h('h1', { class: 'sr' }, 'One More Wave'), this.go);
    // ride
    this.low = h('div', { class: 'low' }); this.menuBtn = h('button', { type: 'button', class: 'menu-btn', 'aria-label': 'Menu', title: 'Menu', onclick: (e) => { e.stopPropagation(); game.setPaused(true); }, html: svg('0 0 28 28', '<path d="M4 8.5C7.5 8.5 7.5 5.500 10.7 5.500S14 8.5 17.3 8.5S20.500 5.500 24 5.500M4 15.500C7.500 15.500 7.500 12.500 10.700 12.500S14 15.500 17.300 15.500S20.500 12.500 24 12.500M4 22.500C7.500 22.500 7.500 19.500 10.700 19.500S14 22.500 17.300 22.500S20.500 19.500 24 19.500"/>') });
    this.curtain = h('div', { class: 'curtain' }); this.live = h('p', { class: 'sr', 'aria-live': 'polite' });
    this.thumbs = new Thumbs(game, el); el.append(this.title, this.low, this.menuBtn);
    this.moments = new Moments(game, this.low); this.hints = new Hints(game, this.low, this.store);
    this.menu = new Menu(this); el.append(this.menu.el, this.live, this.curtain);
    this.paletteAt = -1; this.owned = 0; this.t = 0; this.still = 0; this.frames = 0;
    this._restore(); this.onMode('title');
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.still = 0; }, { passive: true });
    // some browsers only let sound start from a click or key, not from a controller: try again on the first one
    const nudge = () => { if (this.padStart && game.mode === 'play') { this.padStart = false; game.audio.unlock?.(); } }; addEventListener('pointerup', nudge); addEventListener('keydown', nudge);
  }
  begin(e) { const g = this.game; if (g.mode === 'play') return; const t = e?.pointerType; g.input.kind = t === 'touch' || t === 'pen' ? 'touch' : e && e.detail === 0 ? 'keys' : t === 'mouse' ? 'mouse' : g.input.kind; g.start(); }

  _restore() {
    const g = this.game, S = this.store.data; g.input.mirror = S.side === 'left'; g.input.haptics = S.haptics !== false; this._mirror();
    if (S.mood && S.mood !== 'drift' && MOOD_ORDER.includes(S.mood)) { ENV.drift = false; g.env.setMood(S.mood); }
    try { if (Number.isInteger(S.board)) this.setBoard(S.board, true); if (Number.isInteger(S.view)) this.setView(S.view, true); if (S.music != null) g.audio.setMusic?.(S.music); if (S.sfx != null) g.audio.setSfx?.(S.sfx); } catch (e) { console.warn('Could not restore a setting', e); }
  }
  _mirror() { const left = this.game.input.mirror; this.game.canvas.style.transform = left ? 'scaleX(-1)' : ''; document.body.classList.toggle('left', left); }
  setSide(side) { this.game.input.mirror = side === 'left'; this.store.set('side', side); this._mirror(); }
  setBoard(i, quiet) { this.game.surfer.setBoard?.(i); if (!quiet) this.store.set('board', i); }
  setView(i, quiet) { this.game.cam.setView?.(i); if (!quiet) this.store.set('view', i); }
  // Picking a time of day runs the light there instead of cutting to it.
  setMood(name) {
    this.store.set('mood', name); if (name === 'drift') { ENV.drift = true; this.travel = null; return; } ENV.drift = false; const n = MOOD_ORDER.length, from = ((ENV.phase % n) + n) % n, to = MOOD_ORDER.indexOf(name); let d = to - from; if (d > n / 2) d -= n; if (d < -n / 2) d += n;
    if (this.game.reduced || !this.game.env.setPhase || Math.abs(d) < 0.01) { this.travel = null; this.game.env.setMood(name); this.game.env.update?.(0); } else this.travel = { from, d, t: 0, len: 0.9 + 0.5 * Math.abs(d), name };
  }
  _travel(dt) { const T = this.travel, e = this.game.env; T.t += dt; const k = smooth(0, 1, T.t / T.len); if (k >= 1) { e.setMood(T.name); this.travel = null; } else e.setPhase(T.from + T.d * k); if (this.game.paused) e.update?.(0); }

  // mode: 'title' | 'play' | 'pause'
  onMode(m) {
    const b = document.body.classList; if (m !== 'pause') this.mode = m; b.toggle('at-title', this.mode === 'title'); b.toggle('at-play', this.mode === 'play'); b.toggle('at-pause', m === 'pause');
    if (m === 'pause') { this.moments.clear(); this.hints.hide(); this.game.input.release(); this.menu.open(); }
    else { this.menu.close(); this.game.input.settle(); if (m === 'play') { if (this.game.input.kind === 'pad') this.padStart = true; this.focusGame(); this.calm.update(false); } }
    this.title.inert = this.mode !== 'title' || m === 'pause'; this.menuBtn.inert = m === 'pause'; this.still = 0;
  }
  focusGame() { try { document.activeElement?.blur?.(); this.game.canvas.focus({ preventScroll: true }); } catch { /* embedded without focus: pointer input still works */ } }
  watch() { this.game.setPaused(false); this.game.input.watch(); this.moments.clear(); this.hints.hide(); document.body.classList.add('watching'); }
  onWake() { document.body.classList.remove('watching'); this.still = 0; this.focusGame(); }
  // true once the player, not the autopilot, has been riding for a moment
  get mine() { return this.owned > 0.7; }
  announce(s) { this.live.textContent = s; }

  // Upright phones: the sheet covers the wave, so the picture slides up until the surfer stands in the strip above it.
  _lift(dt) {
    const g = this.game, cam = g.camera, w = innerWidth, hh = innerHeight; if (g.mode !== 'play') return; let want = 0; const now = this.lift || 0;
    if (g.paused && w / hh < 0.8) { const v = this._lv || (this._lv = new THREE.Vector3()), r = g.rider.p, strip = hh - this.menu.el.offsetHeight; v.set(r.x, r.y + 0.8, r.z).project(cam); want = clamp((0.5 - v.y * 0.5) * hh + now - strip * 0.55, 0, hh * 0.5); }
    this.lift = damp(now, want, 6, dt); if (this.lift > 0.5) cam.setViewOffset(w, hh, 0, this.lift, w, hh); else if (now) { this.lift = 0; cam.clearViewOffset(); }
  }
  _palette() { // the interface is printed in the colours of the hour
    const u = ENV.u, d = u.uDeep.value, f = u.uFoam.value, c = this._c || (this._c = new THREE.Color()), st = document.documentElement.style, hex = (r, g, b) => '#' + c.setRGB(r, g, b).getHexString();
    const lum = 0.2126 * d.r + 0.7152 * d.g + 0.0722 * d.b, k = Math.min(0.78, 0.03 / Math.max(lum, 1e-4)); st.setProperty('--deep', hex(d.r * k, d.g * k, d.b * k)); st.setProperty('--ink', hex(d.r * k * 0.7, d.g * k * 0.7, d.b * k * 0.7)); st.setProperty('--foam', hex(lerp(f.r, 1, 0.35), lerp(f.g, 0.97, 0.35), lerp(f.b, 0.93, 0.35)));
    sunInk(c); st.setProperty('--sun', '#' + c.getHexString());
  }
  update(dt) { if (!(dt > 0)) dt = 0;
   
    const g = this.game; this.t += dt; this.still += dt; if (g.paused && g.mode === 'play') g.cam.update(dt); if (this.travel) this._travel(dt);
    if (Math.abs(ENV.phase - this.paletteAt) > 0.012) { this.paletteAt = ENV.phase; this._palette(); }
    if (++this.frames === 2) this.curtain.classList.add('up'); if (g.manual && !this.off) { this.off = true; this.curtain.classList.add('off'); }               // first real picture is on screen: raise the curtain
    const title = g.mode === 'title'; if (title && this.frames % 30 === 0) this.calm.update(true);
    this.poster.update(g.paused ? 0 : dt, this); this._lift(dt); if (g.paused) { this.menu.update(dt); return; }
    this.owned = g.mode === 'play' && g.zen < 0.5 && !g.input.watching ? this.owned + dt : 0; const quiet = g.zen > 0.5 && !title; if (quiet !== this.quiet) { this.quiet = quiet; document.body.classList.toggle('quiet', quiet); if (quiet) { this.moments.clear(); this.hints.hide(); } }
    this.moments.update(dt); this.hints.update(dt); this.thumbs.update();
    const hide = !title && this.still > (g.input.kind === 'mouse' ? 2.5 : 1.2); if (hide !== this.cursorHidden) { this.cursorHidden = hide; document.body.classList.toggle('no-cursor', hide); }
  }
}

// ---------------------------------------------------------------- the menu
const LABELS = { golden: 'Evening glass', dusk: 'Afterglow', night: 'Phosphor moon', dawn: 'First light', noon: 'Trade winds' };
const TILE = { golden: ['#3d6f9e', '#e79f6b', '#ffd9a0', '#1b7a80', '#0b3a48', 50, 44, 9, '#fff3d6'], dusk: ['#2b2f66', '#b0567f', '#ff9a6b', '#2f4f86', '#10204a', 50, 56, 10, '#ffe1bd'], night: ['#060b1e', '#122447', '#2c4a74', '#0a2a46', '#030d1e', 66, 22, 6, '#eef4ff'], dawn: ['#7fa8c9', '#f2c4b8', '#ffe6cf', '#4a9a9d', '#22505f', 34, 50, 8, '#fffaf0'], noon: ['#1a6fc4', '#6cb8e8', '#cfeaf5', '#0aa0b0', '#045a78', 60, 16, 8, '#fffdf0'] };
const tileArt = (k) => { const [a, b, c, d, e, x, y, r, s] = TILE[k] || TILE.golden; return `background:linear-gradient(${d},${e}) 0 100%/100% 36% no-repeat,radial-gradient(circle at ${x}% ${y}%,${s} ${r}px,transparent ${r + 0.8}px),linear-gradient(${a},${b} 38%,${c} 64%)`; };
const driftArt = () => `background:${MOOD_ORDER.map((k, i) => { const [a, b, c, d, e] = TILE[k] || TILE.golden; return `linear-gradient(${a},${b} 38%,${c} 64%,${d} 64%,${e}) ${i * 25}% 0/20.5% 100% no-repeat`; }).join(',')}`;
const CONTROLS = {
  keys: (u, d) => [['Climb', `{${u}} or move the mouse ${u}`], ['Drop', `{${d}} or move the mouse ${d}`], ['Hold', '{Space} or the mouse button'], ['Flip in the air', '{up} {down} or scroll'], ['Menu', '{Esc}']],
  mouse: (u, d) => [['Climb', `Move ${u}`], ['Drop', `Move ${d}`], ['Hold', 'Press the button'], ['Flip in the air', 'Scroll'], ['Menu', '{Esc}']],
  touch: (u, d) => [['Climb', `Drag ${u}`], ['Drop', `Drag ${d}`], ['Hold', 'Pull down, or a second thumb'], ['Flip in the air', 'Swipe up']],
  pad: (u, d) => [['Climb', `Stick ${u}`], ['Drop', `Stick ${d}`], ['Hold', '{A} or right trigger'], ['Flip in the air', 'Right stick'], ['Menu', 'Start']],
};
const MOVES = [['Pump', 'Hold on the drop, let go at the bottom'], ['Fly', 'Hold, go straight up, let go at the lip'], ['Spin and grab', 'Steer to spin, hold to grab'], ['Tube', 'Stay low, hold to slow, keep still']];

class Menu {
  constructor(ui) {
    this.ui = ui; const g = this.game = ui.game; this.isOpen = false;
    this.resume = boardButton('Resume', () => this.leave(), { class: 'board resume' });
    this.watchBtn = h('button', { type: 'button', class: 'plain', onclick: () => ui.watch() }, 'Just watch');
    this.fullBtn = h('button', { type: 'button', class: 'plain', onclick: () => this.fullscreen() }, 'Full screen');
    this.body = h('div', { class: 'sheet-body' });
    this.scroll = h('div', { class: 'scroll', tabindex: '-1' }, h('header', {}, h('h2', { id: 'menu-h' }), this.log = h('p', { class: 'log' }), this.resume, h('div', { class: 'row' }, this.watchBtn, this.fullBtn)), this.body);
    this.el = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'menu-h', inert: true },
      h('div', { class: 'edge', html: '<svg class="side" viewBox="0 0 60 1000" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M-2400 0H22C46 120 52 210 34 330C16 450 10 520 26 650C40 770 44 880 24 1000H-2400Z"/><path class="line" vector-effect="non-scaling-stroke" d="M34 0C58 120 62 214 44 336C27 452 20 522 37 652C51 772 55 880 36 1000"/></svg><svg class="top" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M0 4000V34C120 10 220 8 350 26C480 44 560 48 690 32C800 18 900 16 1000 30V4000Z"/><path class="line" vector-effect="non-scaling-stroke" d="M0 22C120 -2 220 -3 350 15C480 33 560 37 690 21C800 7 900 5 1000 19"/></svg>' }), this.scroll);
    this.el.addEventListener('keydown', (e) => { if (e.key === 'Tab') this._trap(e); }); this.el.addEventListener('pointermove', () => this.el.classList.remove('pad')); this.el.addEventListener('click', (e) => e.stopPropagation());
  }
  _group(title, ...kids) { return h('section', {}, h('h3', {}, title), ...kids); }
  // native radios: arrow keys, focus and screen readers come for free
  _radios(name, label, items, value, on, cls = 'chips') {
    return h('div', { class: cls, role: 'radiogroup', 'aria-label': label }, items.map((it) => h('label', { class: it.cls || 'chip' }, h('input', { type: 'radio', name, value: it.id, checked: String(it.id) === String(value), onchange: () => { on(it.id); this.ui.announce(`${label}: ${it.label}`); } }), it.art != null && h('i', { class: 'art', style: it.art }), it.deck && h('i', { class: 'art', html: it.deck }), h('span', {}, it.label))));
  }
  _slider(label, value, on, key) {
    const inp = h('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round(value * 100), 'aria-label': label, style: `--v:${value * 100}%` }); inp.addEventListener('input', () => { inp.style.setProperty('--v', inp.value + '%'); on(inp.value / 100); }); inp.addEventListener('change', () => this.ui.store.set(key, inp.value / 100));
    return h('label', { class: 'slider' }, h('span', {}, label), inp);
  }
  build() {
    const g = this.game, ui = this.ui, S = ui.store.data, out = [], title = g.mode === 'title', kind = g.input.kind;
    this.resume.querySelector('span').textContent = title ? 'Paddle out' : 'Resume'; this.watchBtn.hidden = title;
    this.fullBtn.hidden = !(document.fullscreenEnabled && document.documentElement.requestFullscreen) || this.noFull; this.fullBtn.textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
    const mood = ENV.drift ? 'drift' : ui.travel?.name || S.mood || MOOD_ORDER[Math.round(ENV.phase) % MOOD_ORDER.length];
    out.push(this._group('Time of day', this._radios('mood', 'Time of day', [...MOOD_ORDER.map((k) => ({ id: k, label: LABELS[k] || MOODS[k]?.label || k, cls: 'tile', art: tileArt(k) })), { id: 'drift', label: 'Let it drift', cls: 'tile', art: driftArt() }], mood, (id) => ui.setMood(id), 'tiles')));
    const boards = listOf(g.surfer.boards), views = listOf(g.cam.views);
    if (boards.length > 1 && g.surfer.setBoard) { const val = (o, i) => (typeof o === 'object' && o.id != null ? o.id : i), cur = (typeof g.surfer.board === 'number' ? g.surfer.board : S.board) ?? val(boards[0], 0); out.push(this._group('Board', this._radios('board', 'Board', boards.map((o, i) => ({ id: val(o, i), label: nameOf(o, i), deck: this._deck(o), cls: 'tile deck' })), cur, (id) => ui.setBoard(this._pick(boards, val, id)), 'tiles quiver')));  }
    if (views.length > 1 && g.cam.setView) { const val = (o, i) => (typeof o === 'object' && o.id != null ? o.id : i), cur = (typeof g.cam.view === 'object' ? g.cam.view?.id : g.cam.view) ?? S.view ?? val(views[0], 0); out.push(this._group('Camera', this._radios('view', 'Camera', views.map((o, i) => ({ id: val(o, i), label: nameOf(o, i) })), cur, (id) => ui.setView(this._pick(views, val, id))))); }
    out.push(this._group('The wave breaks', this._radios('side', 'The wave breaks', [{ id: 'right', label: 'To the right' }, { id: 'left', label: 'To the left' }], g.input.mirror ? 'left' : 'right', (id) => { ui.setSide(id); this._controls(); })));
    const vol = (v, d) => (typeof v === 'number' ? v : d), snd = []; if (g.audio.setMusic) snd.push(this._slider('Music', vol(S.music, vol(g.audio.music, 1)), (v) => g.audio.setMusic(v), 'music')); if (g.audio.setSfx) snd.push(this._slider('Surf', vol(S.sfx, vol(g.audio.sfx, 1)), (v) => g.audio.setSfx(v), 'sfx'));
    if (g.input.canBuzz) snd.push(h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: g.input.haptics, onchange: (e) => { g.input.haptics = e.target.checked; ui.store.set('haptics', e.target.checked); if (e.target.checked) g.input.buzz(12, 0.3, 0.3, 120); } }), h('span', {}, 'Vibration')));
    if (snd.length) out.push(this._group(snd.length === 1 && g.input.canBuzz ? 'Feel' : 'Sound', ...snd));
    this.ctl = h('dl', { class: 'keys' }); this.kind = kind; out.splice(1, 0, this._group('Controls', this.ctl)); this._controls();
    this.el.querySelector('h2').textContent = title ? 'On the beach' : 'Between sets'; this.log.textContent = this._session(); this.log.hidden = title;
    this.body.replaceChildren(...out);
  }
  _pick(list, val, id) { const i = list.findIndex((o, k) => String(val(o, k)) === String(id)); return val(list[i], i); }
  // A little portrait of each board, from whatever colours the board list carries.
  _deck(o) {
    const css = (c) => (typeof c === 'string' ? c : typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c?.getHexString ? '#' + c.getHexString() : null), found = []; const dig = (v) => { if (Array.isArray(v)) v.forEach(dig); else { const c = css(v); if (c && /^(#|rgb|hsl)/.test(c) && !found.includes(c)) found.push(c); } };
    if (o && typeof o === 'object') { for (const k of ['deck', 'base', 'color', 'colour', 'colors', 'colours', 'main']) dig(o[k]); for (const k in o) if (typeof o[k] !== 'number') dig(o[k]); } const [a = '#f4ead6', b = a, c = b] = found, id = `d${(this.n = (this.n || 0) + 1)}`;
    const [, , , d = c] = found, art = [
      `<path d="M0 0H242V60H0Z" fill="${b}"/><path d="${BOARD}" fill="${a}" transform="translate(12 5.500) scale(.9 .817)" stroke="${c}" stroke-width="2.5"/>`,                                     // tint inside a darker lap, pinline
      `<path d="M0 0H242V60H0Z" fill="${a}"/><path d="M0 34C70 36 120 30 176 -6H196C140 36 80 46 0 46Z" fill="${b}"/><path d="M0 46C84 47 150 38 200 -6H218C164 46 92 58 0 58Z" fill="${c}"/>`,        // stripes sweeping from the tail
      `<linearGradient id="${id}g"><stop offset=".1" stop-color="${b}"/><stop offset=".85" stop-color="${a}"/></linearGradient><path d="M0 0H242V60H0Z" fill="url(#${id}g)"/>`,                         // airbrushed fade
      `<path d="M0 0H242V60H0Z" fill="${a}"/><g fill="none" stroke="${b}" stroke-width="2.500"><path d="M-5 20C50 6 90 40 150 22S220 24 250 14"/><path d="M-5 30C50 16 90 50 150 32S220 34 250 24"/><path d="M-5 40C50 26 90 60 150 42S220 44 250 34"/></g>`, // contour lines
      `<path d="M0 0H242V60H0Z" fill="${a}"/><path d="M0 0H70V60H0Z" fill="${c}"/><path d="M70 0H82V60H70Z" fill="${d}"/><circle cx="150" cy="30" r="15" fill="${b}"/>`,                             // disc over a banded horizon
    ][o?.kind] || `<path d="M0 0H242V60H0Z" fill="${a}"/><path d="M150 0L128 60H156L178 0Z" fill="${b}"/><path d="M186 0L164 60H172L194 0Z" fill="${c}"/>`;
    return `<svg viewBox="0 0 242 60" aria-hidden="true"><clipPath id="${id}"><path d="${BOARD}"/></clipPath><g clip-path="url(#${id})">${art}<path d="M0 30H242" stroke="#0004" stroke-width="1.2"/></g></svg>`;
  }
  _controls() { const m = this.game.input.mirror, rows = CONTROLS[this.kind === 'mouse' ? 'keys' : this.kind](m ? 'left' : 'right', m ? 'right' : 'left'); this.ctl.innerHTML = [...rows, ...MOVES].map(([a, b], i) => `<div${i === rows.length ? ' class="gap"' : ''}><dt>${a}</dt><dd>${withCaps(b)}</dd></div>`).join(''); }
  // The session, told the way you would tell it afterwards. No table, no score.
  _session() {
    const s = this.game.flow.session || {}, n = (v) => v || 0, t = n(s.time), min = Math.round(t / 60), km = n(s.dist) / 1000, few = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], nb = (x) => x.replace(/ /g, '\u00a0');
    const time = t < 50 ? 'Under a minute' : min < 60 ? `${few[min] || min} minute${min > 1 ? 's' : ''}` : `${Math.floor(min / 60)} h ${min % 60} min`, dist = km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : `${km.toFixed(1)} km`, best = [];
    if (n(s.tube) > 0.5) best.push(`longest tube ${nb(s.tube.toFixed(1) + ' s')}`); if (n(s.air) > 0.3) best.push(`biggest air ${nb(s.air.toFixed(1) + ' s')}`); if (n(s.turns) > 0) best.push(nb(`${s.turns} turn${s.turns > 1 ? 's' : ''}`));
    const tail = best.join(', '); return `${time} in the water, ${nb(dist)} down the line.${tail ? ' ' + tail[0].toUpperCase() + tail.slice(1) + '.' : ''}`;
  }
  open() { this.build(); this.isOpen = true; this.el.classList.toggle('pad', this.game.input.kind === 'pad'); this.el.inert = false; this.el.classList.add('on'); this.scroll.scrollTop = 0; this.back = document.activeElement; this.resume.focus({ preventScroll: true }); }
  close() { if (!this.isOpen) return; this.isOpen = false; this.el.classList.remove('on'); this.el.inert = true; }
  leave() { const g = this.game, title = g.mode === 'title'; g.setPaused(false); if (title) this.ui.begin(); }
  async fullscreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { this.noFull = true; this.fullBtn.hidden = true; this.ui.announce('Full screen is not available here'); this.resume.focus(); return; } this.fullBtn.textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; }
  _stops() { return [...this.el.querySelectorAll('button:not([hidden]),input')].filter((e) => e.type !== 'radio' || e.checked); }
  _trap(e) { const s = this._stops(), i = s.indexOf(document.activeElement); if (!e.shiftKey && i === s.length - 1) { e.preventDefault(); s[0].focus(); } else if (e.shiftKey && i <= 0) { e.preventDefault(); s[s.length - 1].focus(); } }
  // controller: up/down walks the stops, left/right changes the value, A presses, B or Start leaves
  update() {
    const P = this.game.input.pollPad(), e = P.edge, on = (...b) => b.some((i) => e & (1 << i)); if (!e) return; this.el.classList.add('pad');
    if (on(9, 1)) { this.game.setPaused(false); return; } const s = this._stops(), a = document.activeElement, i = s.indexOf(a), dy = (on(13, 18) ? 1 : 0) - (on(12, 17) ? 1 : 0), dx = (on(15, 20) ? 1 : 0) - (on(14, 19) ? 1 : 0);
    if (dy) { const t = s[clamp(i + dy, 0, s.length - 1)] || s[0]; t.focus(); t.closest('section,header')?.scrollIntoView({ block: 'nearest' }); }
    else if (dx && a?.type === 'radio') { const r = [...this.el.querySelectorAll(`input[name="${a.name}"]`)], t = r[(r.indexOf(a) + dx + r.length) % r.length]; t.focus(); t.click(); }
    else if (dx && a?.type === 'range') { a.value = +a.value + dx * 10; a.dispatchEvent(new Event('input')); a.dispatchEvent(new Event('change')); }
    else if (on(0) && a && s.includes(a)) a.click();
  }
}
