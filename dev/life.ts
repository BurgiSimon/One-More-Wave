// The animals by themselves.
//   ?show=pelican|tern|flyer|dolphin|whale   one kind from several sides, held still (beat=, stroke=, fold=, lift=, far=, up=)
//   without show: the sea with everybody in it; bring=pelicans,dolphins,whale,flyers asks them to come at once; more options in stage.ts
//   turn=yawDeg turns a held lens after so many seconds (after=5), to follow somebody who swims away
import { num, stage } from './stage.ts';
import { manual, params } from '../src/hook.ts';
import { dolphin, DOLPHIN, FLYER, flyingFish, pelican, PELICAN, tern, TERN, whale, WHALE } from '../src/life/shapes.ts';
import { pose } from '../src/life/pose.ts';
import { flock, pod } from '../src/life/skin.ts';
import { Life } from '../src/life/life.ts';
import type { Moment } from '../src/game/moment.ts';

const s = stage(), { picture, game } = s, show = params.get('show');
if (show) {
  const sh = picture.shared, herd = show === 'pelican' ? flock(sh, pelican(), 24, 'pelican', PELICAN, { arm: 0.16, hand: -0.24, beatArm: 0.55, beatHand: 0.55, bob: 0.07 }) : show === 'tern' ? flock(sh, tern(), 24, 'tern', TERN, { arm: 0.3, hand: -0.42, beatArm: 0.75, beatHand: 0.7, bob: 0.03 })
    : show === 'flyer' ? flock(sh, flyingFish(), 24, 'flyer', FLYER, { arm: 0.12, hand: 0, beatArm: 0.1, beatHand: 0, bob: 0 }) : show === 'dolphin' ? pod(sh, dolphin(), 24, 'dolphin', DOLPHIN, true) : pod(sh, whale(), 24, 'whale', WHALE, false);
  const wide = { pelican: 2.8, tern: 1.2, flyer: 0.6, dolphin: 3.2, whale: 15 }[show] ?? 3, far = num('far', wide * 5.2), y = 60; picture.world.add(herd.mesh); game.lens.held = { x: 0, y: y + num('up', 0) * wide, z: 0, yaw: num('look', 0) * Math.PI / 180, pitch: -Math.atan2(num('up', 0) * wide, far), fov: 36 };
  let t = 0; game.parts.push({ update(m: Moment) { t += m.dt; herd.clear(); const p = pose(), c = Math.cos(game.lens.held!.yaw), q = Math.sin(game.lens.held!.yaw);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { const side = (k - 1.5) * wide, a = far; p.x = c * a - q * side; p.z = q * a + c * side; p.y = y + (1 - r) * wide * 0.78; p.size = 1; p.yaw = [Math.PI, 2.3, 1.57, 0.4][k]! + game.lens.held!.yaw; p.roll = r === 1 ? 0.5 : 0; p.pitch = r === 2 && k < 2 ? -0.4 : 0; p.beat = params.has('beat') ? num('beat', 0) : (r * 4 + k) * Math.PI / 6 + t * num('speed', 0); p.stroke = r === 0 ? num('stroke', 0) : num('stroke', 1); p.fold = r === 2 ? num('fold', 0.6) : 0; p.lift = r === 2 ? num('lift', 0) : 0; herd.add(p, m.ox, m.oz); } herd.send(); } });
} else {
  const life = new Life(picture.shared, num('seed', 7)); picture.world.add(life.group); game.parts.push(life); for (const k of (params.get('bring') ?? '').split(',').filter(Boolean)) life.company.call(k as 'pelicans'); game.moment.mark = (x, z, a, w, r, f, k, g) => picture.foam.mark(x, z, a, w, r, f, k, g);
}
if (params.has('turn')) { let done = false; game.parts.push({ update(m: Moment) { if (!done && m.t > num('after', 5) && game.lens.held) { done = true; game.lens.held.yaw = num('turn', 0) * Math.PI / 180; } } }); }
s.start(); if (!manual) setTimeout(() => { (window as unknown as { ready: boolean }).ready = true; }, 1500);
