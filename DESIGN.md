# One More Wave — design & contracts

A browser surfing game that is purely about the *feel* of surfing. No race, no score to lose, no fail screen. You ride one endless peeling wave: drop, pump, carve, hit the lip, launch, spin, grab, land, sit in the tube. The user asked for: "satisfying surf mechanics, control, just fun, chill. Hit cool waves and jumps in a very satisfying style. Sound and look. Go all in."

**The one test for every decision:** does this make someone exhale and do one more turn?

## Look
Painterly, not photoreal, not flat vector. Think a long-lens surf photograph remembered as a silkscreen poster: big calm shapes, clean gradients between neighbouring hues, then *one* layer of exquisite crisp detail (foam lace, spray, glints) right where the action is. The sun sits low down the line so the wave is backlit: lips glow, spray burns gold at the edges, the tube frames the light. Restraint everywhere except in the water. Highlights roll off softly (never big clipped white blobs), shadows stay coloured (never black).
Moods (ENV phase loop ~7 min): golden → dusk → night (moon, bioluminescence) → dawn → noon → golden.

## Space
Wave frame: the frame travels with the wave. `+x` down the line (surfer travels this way), `+y` up, `-z` toward the beach (left of screen, open flat water, sun side), `+z` out to sea (right of screen, wave wall and its back). Metres, seconds. Wave face ~3.5–5.5 m tall, surfer 1.75 m. `u` runs along the cross-section (see `U` in wave.js: TROUGH 5.2, MID 8.2, HIGH 9.8, LIP 11.4, TIP 14, CREST 17). `d = x - wave.peelX` metres ahead of the curl (tube is -14<d<2, open face d 6..30).
In this frame the *water* moves: it streams from the beach side toward the wave and up the face at `wave.flow` ≈ 6.2 m/s. Texture coordinate for anything floating on the water: `(x, arc - flow*t)` where `arc` is metres along the section (vertex attribute in ocean.js). x is ground-fixed, so passing speed is real.

## Files and owners
| file | owner | notes |
|---|---|---|
| mathx.js bus.js wave.js noise.js main.js governor.js tools/ | lead | read-only for everyone else. Need a change? Say so in your final report |
| rider.js director.js autopilot.js flow.js camera.js | feel | |
| ocean.js | water | |
| env.js, horizon.js (new, instantiate from env.js) | sky | |
| surfer.js | surfer | |
| fx.js | spray | |
| audio.js, audio/* (new) | audio | |
| ui.js style.css index.html input.js fonts/ | ui | |
| life.js post.js | life+post | |

## Interfaces everyone can rely on (keep yours stable; only add)
`game`: `{bus, wave, dir, rider, env, ocean, surfer, fx, life, cam, post, flow, input, audio, ui, scene, camera, renderer, canvas, quality:{high,scale}, reduced, mode:'title'|'play', paused, zen(0..1 autopilot blend), controls, wdt, px(drawing buffer height)}`. Each module is `new X(game)` with `update(dt)`. dt for world modules is already slow-mo scaled; camera, post, audio, ui get real dt. Constructors run in the order in main.js. `game.start()`, `game.setPaused(bool)`.

`rider` (every frame): `mode 'ride'|'air'|'under'`, `p` world pos of board centre on the water, `vel`, `fwd` `up` `right` (unit; right points into the wave when trimming; excludes spin/flip/revert), `theta` heading in the face (rad, + up), `omega`, `speed` 7–20, `lean` -1..1 (+ = turning up toward the lip), `carve` signed lateral g (|1.3| gentle, |4| huge), `load` g-force felt (1 rest, 4 deep bottom turn), `compress` 0 tall..1 deep crouch (springy, overshoots), `slip`, `spray` 0..1, `charge`, `holding`, `tube` 0..1, `inTube`, `tubeT`, `foam` 0..1, `d`, `u`, `x`, `airT`, `airEta` (s to landing), `airPeak`, `spin` `flip` (rad), `grab` 0..1, `grabKind` 0 Indy 1 Method 2 Mute 3 Stalefish, `revert` (yaw being slid out), `sinceLand`, `sinceLaunch`, `snapT`, `landQ`, `underT`.

`bus` events: `carve{dir,power,p,low}` `snap{power,p,high}` `cutback{p,power}` `floater` `pump{q,charge,p}` `launch{speed,up,pop,p}` `pop` `grab{kind,name}` `land{air,peak,half,dir,flips,flipDir,grabT,grab,impact,q,p}` `tubeEnter` `tubeExit{time,deep,p}` `wipeout{p}` `resurface{p}` `section{kind}` `moment{name,detail,power}` (named trick, for HUD/audio) `start`. `dir.barrelIn` = seconds until the next barrel section. `flow.level` 0..1.

`wave.point(x,u,out)`, `wave.sample(x,u,s)` (p, n, eU up-face, eX along, lu metres per u, H), `wave.height(x)`, `wave.hollow(x)`, `wave.cover(x)`, `wave.crestZ(x)`, `wave.peelX`, `wave.peelSpeed`, `wave.t`.

Shaders: `ENV.u` uniform objects (share by reference) + `SKY_GLSL` (`skyBase(dir)`, `applyFog(col,pos)`, all the colour uniforms). `WAVE_GLSL` + `game.ocean.u` lets any vertex shader place things on the wave: `waveAt(x,u,p,n)`, `waveColEval`, `waveMeta(col)`=(H,hollow,d,cover). `noiseTexture()` from noise.js (R fbm, G worley, B fine, A foam lace; tileable, mipmapped). Everything outputs linear HDR to a half-float target; post tone-maps and converts to sRGB. Keep normal lit surfaces ≤ ~1.0, sun glints may go to 3–6.
`game.ocean.stamp(x, u, radius, amount)` paints foam onto the water (water owner implements; call it with optional chaining `game.ocean.stamp?.(...)`).

Added in the build round: `rider.steer rail boost drive pull tubeDeep`, event `carveEnd{dir,power,time,p,low}`, `moment.best`; `cam.view / views / setView(i)`, `cam.tube` 0..1 (lens under the lip); `dir.setCalm(bool)`; `flow.session` (zeroed on `start`); `env.glideTo(name, secs)`, `ENV.sunEl moonEl lamps azShift`, uniforms `uSky*`, event `greenFlash`; `surfer.boards / board / setBoard(i) / hand{p,drag,x,u}`; `audio.setVolume / setMusic / setSfx`; `life.trigger(kind)`, events `life{kind,p}` `lifeSplash{kind,size,p}`. Riding left is the same world with the canvas mirrored in CSS and steering kept screen-relative by input.js.

`governor.js` owns resolution: `game.gov.scale`. When resolution alone is not enough it calls `game.setLite(true)` once, which sets `quality.lite` and calls `setLite(true)` on ocean, fx, post, life and env where they have one. `quality.high` is fixed at boot (false on touch).

## Budgets
60 fps on a laptop with integrated graphics and on a 3-year-old phone. Whole frame < 1.5 M vertices-worth of work, < ~120 draw calls, no per-frame allocations in hot paths, no shader with more than ~14 texture fetches or loops over 4 iterations full screen. `quality.high` is false on touch devices: scale counts down. WebGL2 only, float textures via texelFetch only (no float linear filtering), half-float render targets need EXT_color_buffer_float/half_float (present wherever WebGL2 matters). Must also run from a double-clicked local file: everything inlined, no network.

## Harness
`node tools/shot.mjs --out DIR [--mood golden|dusk|night|dawn|noon] [--section barrel|ramp|wall|mellow] [--warm s] [--until tube|air|snap|land|under|"js expr with g,r"] [--frames n --every s] [--w --h --dpr] [--touch] [--title] [--seed n] [--eval "js, g = game"]` → PNGs + `sheet.png`. It prints console errors; there must be none. It renders on a CPU rasteriser: ignore its speed, trust its pixels. `node tools/feel.mjs 240 7` runs the physics headless. Then look at the images with the Read tool, critically, at full size as well as the sheet.

## Taste guard-rails
No emoji, no neon-on-black, no purple gradients, no tracked-out capitals, no score counters, no "+100", no health, no countdowns. Words are few and calm, sentence case, real surf vocabulary. Code: readable modern JS, comments say why.
