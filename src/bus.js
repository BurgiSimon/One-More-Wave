// Tiny event bus. Every "moment" in the game goes through here so that audio,
// particles, camera, HUD and wildlife can all react without knowing each other.
export class Bus {
  constructor() { this.m = new Map(); this.log = null; }
  on(name, fn) { (this.m.get(name) || this.m.set(name, []).get(name)).push(fn); return () => { const a = this.m.get(name); a.splice(a.indexOf(fn), 1); }; }
  emit(name, data = {}) { if (this.log) this.log.push([name, data]); const a = this.m.get(name); if (a) for (const f of a.slice()) f(data); const s = this.m.get('*'); if (s) for (const f of s) f(name, data); }
}
