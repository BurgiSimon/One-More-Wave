// THE BANK - asks the kitchen for sounds in the order they are needed and hands
// out AudioBuffers. Cooking happens in a Worker built from the kitchen's own
// source (nothing to download, works from file://); where workers are not
// allowed it falls back to small slices on the main thread.
import { kitchen } from './kitchen.js';

// which pitches of each instrument get cooked; notes between are resampled
const range = (a, b, s) => { const o = []; for (let m = a; m <= b; m += s) o.push(m); return o; };
const ZONES = {
  'inst/gtr': range(40, 82, 3), 'inst/nylon': range(43, 82, 3), 'inst/bass': range(28, 52, 4), 'inst/ep': range(48, 84, 4), 'inst/slide': range(56, 84, 4), 'inst/whistle': range(66, 86, 4),
  'inst/harm': range(52, 92, 4), 'inst/vibes': range(52, 92, 4), 'inst/glass': range(52, 92, 4), 'inst/harp': range(52, 92, 4), 'inst/kalimba': range(52, 92, 4),
  'pad/warm': range(50, 74, 6), 'pad/air': range(50, 86, 6), 'pad/tape': range(50, 74, 6), 'pad/deep': range(36, 48, 6),
};
const zone = (inst) => ZONES[inst].map((m) => `${inst}/${m}`);
const many = (id, n) => range(0, n - 1, 1).map((i) => `${id}/${i}`);
export const VARIANTS = { 'drum/tap': 4, 'drum/swirl': 3, 'drum/shaker': 4, 'drum/conga': 3, 'shot/crack': 4, 'shot/sheet': 3, 'shot/rain': 3, 'shot/splash': 3, 'shot/thud': 2, 'shot/bite': 4, 'shot/whoomp': 2, 'shot/lap': 5, 'shot/gull': 4, 'shot/blow': 3 };
export const SURF = ['loop/roar', 'loop/rail', 'loop/wind', 'loop/sea', 'loop/hull', ...many('shot/lap', 5), 'room/hall', 'loop/foam', 'loop/tear', 'loop/shore', 'room/tube', ...many('shot/bite', 4), ...many('shot/crack', 4), ...many('shot/sheet', 3), ...many('shot/rain', 3), ...many('shot/splash', 3), ...many('shot/thud', 2), ...many('shot/whoomp', 2), 'shot/lift', 'shot/pop', 'shot/tapp', 'shot/close', 'shot/spit', 'shot/plunge', 'shot/gasp', 'loop/under', ...many('shot/blow', 3), 'shot/boom', ...many('shot/gull', 4)];
const KITS = { brushes: ['kick', 'tap', 'swirl', 'shaker', 'ride'], soul: ['kick', 'tap', 'swirl', 'shaker', 'ride', 'stick'], heart: ['heart', 'shaker', 'swirl', 'stick'], light: ['kick', 'tap', 'swirl', 'shaker'], hands: ['kick', 'shaker', 'stick', 'conga'] };
// everything one score needs, most important first
export const band = (s) => [...zone('pad/' + s.pad), ...zone('inst/' + s.arp), ...zone('inst/' + s.rider), 'room/spring', ...zone('inst/bass'), ...KITS[s.kit].flatMap((d) => (VARIANTS['drum/' + d] ? many('drum/' + d, VARIANTS['drum/' + d]) : ['drum/' + d])), ...zone('inst/ep'), ...zone('inst/' + s.lead), 'drum/swell', 'drum/crash', 'drum/kick', 'drum/heart', ...zone('pad/air'), 'drum/buoy', ...zone('pad/deep'), ...(s.pad === 'air' ? zone('pad/warm') : [])];

// what a first ride needs, cheapest wins first: the sea, one take of every blow,
// then enough of the band to begin. The slow cooks (foam 0.7 s, shore, spring) come last.
export const FIRST = ['loop/roar', 'loop/rail', 'shot/bite/0', 'shot/thud/0', 'shot/splash/0', 'shot/crack/0', 'shot/sheet/0', 'shot/lift', 'shot/whoomp/0', 'loop/tear', 'loop/wind', 'loop/sea'];
export const openers = (s) => [...zone('pad/' + s.pad), ...zone('inst/' + s.arp).slice(0, 14)];

export class Bank {
  constructor() { this.raw = new Map(); this.buf = new Map(); this.asked = new Set(); this.queue = []; this.flying = null; this.ctx = null; this.worker = undefined; this.rr = {}; }

  want(names, urgent = false) {
    const add = names.filter((n) => !this.asked.has(n) || (urgent && this.queue.includes(n)));
    if (urgent) this.queue = [...add, ...this.queue.filter((n) => !add.includes(n))]; else this.queue.push(...add);
    for (const n of add) this.asked.add(n);
    this._next();
  }
  has(names) { for (const n of names) if (!this.raw.has(n) && !this.buf.has(n)) return false; return true; }
  get idle() { return !this.flying && !this.queue.length; }

  _next() {
    if (this.flying || !this.queue.length) return; if (this.worker === undefined) this._hire();
    const n = this.flying = this.queue.shift();
    if (this.worker) this.worker.postMessage(n); else setTimeout(() => { if (this.flying === n) this._done(this._cook(n)); }, 12);
  }
  _cook(n) { this.cook = this.cook || kitchen(); try { return this.cook(n); } catch { return { name: n, ch: null }; } }
  _done(r) { this.flying = null; if (r.ch) this.raw.set(r.name, r); this._next(); }
  _hire() {
    this.worker = null;
    try {
      const code = `const cook=(${kitchen.toString()})();onmessage=(e)=>{let r;try{r=cook(e.data)}catch(x){r={name:e.data,ch:null}}postMessage(r,r.ch?r.ch.map((c)=>c.buffer):[])}`;
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), w = new Worker(url);
      w.onmessage = (e) => this._done(e.data);
      w.onerror = (e) => { e.preventDefault?.(); const n = this.flying; this.worker = null; w.terminate(); this.flying = null; if (n) this.queue.unshift(n); this._next(); };
      this.worker = w;
    } catch { this.worker = null; }
  }
  cookNow() { for (const n of this.queue.splice(0)) this._done(this._cook(n)); } // offline tests

  // AudioBuffer by exact name, or null while it is still cooking
  get(name) {
    const b = this.buf.get(name); if (b) return b; const r = this.raw.get(name); if (!r || !this.ctx) return null;
    let { sr, ch } = r; const want = name.startsWith('room/') ? this.ctx.sampleRate : sr; // convolvers insist on the context's own rate
    if (want !== sr) { const k = sr / want, n = Math.floor(ch[0].length / k) - 1; ch = ch.map((x) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * k, j = p | 0; o[i] = (x[j] + (x[j + 1] - x[j]) * (p - j)) * Math.sqrt(k); } return o; }); sr = want; }
    const a = this.ctx.createBuffer(ch.length, ch[0].length, sr); ch.forEach((x, i) => a.getChannelData(i).set(x)); this.buf.set(name, a); this.raw.delete(name); return a;
  }
  // next variant, never the same twice running
  any(id) { const n = VARIANTS[id]; if (!n) return this.get(id); let k = Math.floor(Math.random() * (n - 1)); if (k >= (this.rr[id] ?? n)) k++; this.rr[id] = k; return this.get(`${id}/${k}`) || this.get(`${id}/0`); }
  // nearest cooked pitch plus the rate that corrects it
  note(inst, m) { const z = ZONES[inst]; let best = z[0]; for (const k of z) if (Math.abs(k - m) < Math.abs(best - m)) best = k; const b = this.get(`${inst}/${best}`); if (!b) return null; this._r = this._r || { b: null, rate: 1 }; this._r.b = b; this._r.rate = 2 ** ((m - best) / 12); return this._r; }
}
