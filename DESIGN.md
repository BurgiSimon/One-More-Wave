# One More Wave: design and contracts

A browser surfing game that is purely about the *feel* of surfing. No race, no score to lose, no fail screen. There is a whole sea: line after line of swell travels to the beach, and each one breaks somewhere, peeling away to both sides. Ride a wave left or right, drop, pump, carve, hit the lip, launch, spin, grab, land, sit in the tube. Turn off it, cruise over the flats, cross a swell and fly off its back, catch the next one, find an island.

**The one test for every decision:** does this make someone exhale and do one more turn?

## Look
Painterly, not photoreal, not flat vector. Think a long-lens surf photograph remembered as a silkscreen poster: big calm shapes, clean gradients between neighbouring hues, then *one* layer of exquisite crisp detail (foam lace, spray, glints) right where the action is. The sun sits low over the land, so a wave ridden along its line is backlit: lips glow, spray burns gold at the edges, the tube frames the light. Restraint everywhere except in the water. Highlights roll off softly (never big clipped white blobs), shadows stay coloured (never black).

Moods (`ENV.phase`, about 7 minutes round): golden → dusk → night (moon, bioluminescence) → dawn → noon → golden.

## Space
Metres, seconds. `+x` along the lines of swell, `+y` up, `-z` toward the beach (land and sun), `+z` out to sea.

**The frame travels with the swell in z.** Every line of waves stands still in z, while the water, the islands and everything else that is fixed to the ground stream toward `+z` at `wave.flow` (6.2 m/s). `wave.drift` is how far they have streamed: ground Z = `z - wave.drift`. x is fixed to the ground, so passing speed along a wave is real.

**Lines, u and k.** The whole surface is one function P(x, u). `u` runs along the cross-section of a line, 0..24, and comes with a line number `k`; past either end it carries on into the next line. Lines are `GAP` = 128 m apart, so the crest of line k is near z = 128 k. Landmarks in u (`U` in wave.js): FLAT 2.4, TROUGH 5.2, LOW 6.6, MID 8.2, HIGH 9.8, LIP 11.4 (launch line), TIP 14, TOP 15.6, CREST 17, BACK 19.5. A breaking face is about 3.5 to 5.5 m tall, open swell 1 to 2 m, the surfer 1.75 m.

**Breaks.** `wave.breaks` is a Map from k to a list of `Break`s: white water in the middle and a curl running away from it on both sides. `Break.curl(+1 | -1)` is the x of its two curls, `.va .vb` their speeds, `.amp` 0..1 how far it has stood up. `d` is metres ahead of the nearer curl on either side: tube -14..2, open face 6..30, 999 where nothing breaks. `hollow` 0..1 chooses between a crumbling wave and a throwing barrel.

**Texture coordinate** for anything floating on the water: `(x, arc - flow*t)`, where `arc` is metres along the section (a vertex attribute in ocean.js).

## Files
| file | what it does |
|---|---|
| main.js | boot, the loop, the order things are built and updated in |
| mathx.js bus.js noise.js | small maths, the event bus, one tileable noise texture |
| wave.js | the sea as one surface, for physics, mesh, particles and lens alike |
| world.js | what lies where: islands, stacks, arches, reefs, banks, deep water, dealt from a seed |
| director.js | where each line breaks and what kind of wave is coming |
| rider.js | the board: rail, gravity, flow, airs, landings |
| autopilot.js | a relaxed ghost: behind the title, when you put the controls down, and as test rider |
| flow.js | names what you just did, keeps the session and the soft `flow.level` |
| camera.js | the lens, on a wave and at sea |
| ocean.js | the water |
| env.js horizon.js | light, sky, far coast |
| surfer.js fx.js life.js post.js | the surfer, spray, wildlife, the final picture |
| audio.js audio/ | surf and music, all synthesised |
| input.js | keyboard, mouse, touch, controller → `{steer, hold, pitch}` |
| hints.js | what a friend in the water would say, and when |
| ui.js style.css index.html fonts/ | the poster, names of moves and places, the menu |
| governor.js | trades resolution for frame rate |
| tools/ | build, screenshots, headless physics checks |

## Interfaces everyone can rely on (keep yours stable, only add)
`game`: `{bus, wave, world, dir, rider, auto, env, ocean, surfer, fx, life, cam, post, flow, input, audio, ui, scene, camera, renderer, canvas, quality:{high,lite,scale}, reduced, mode:'title'|'play', paused, zen (0..1 autopilot blend), controls, wdt, px (drawing buffer height)}`. Each module is `new X(game)` with `update(dt)`. World modules get slow-motion time; camera, post, audio and ui get real time. Constructors run in the order in main.js. `game.start()`, `game.setPaused(bool)`.

**wave** Everything takes an optional line number last, default the rider's own `wave.k`. `point(x,u,out)`, `sample(x,u,s)` (p, n, eU up the face, eX along, lu metres per u, H, d, hollow, cover, open), `state height hollow crestZ dAt cover sideAt breakAt`. `under(x,z,out)` → `{y,u,k}`, the top of the water anywhere (about 0.1 ms, not hundreds of times a frame), `lineAt(x,z)`. `peelX`, `peelSpeed`, `dir`: the curl the rider is with, its speed, and which way it runs (+1 or -1).

**rider**, every frame:
- `mode 'ride'|'air'|'under'`, `p` board centre on the water, `vel` (both in the travelling frame), `fwd up right` (unit, without spin, flip and revert; `right` is the rider's own right), `x u k`, `speed` 7..24, `dist` metres ridden in any direction.
- `side` +1 riding toward +x, -1 toward -x. `th` heading along the ride: 0 down the line, + up the face. Use it for everything about a face, it is the same on a left and a right. `theta` is the true heading in the (eX, eU) plane.
- `omega carve lean steer slip`: + = turning to the rider's right, both ways. `carve` is lateral g (1.3 gentle, 4 huge). To get "toward the wave", multiply by `side`.
- `pocket` 0..1 riding a breaking face the way it peels. `d` metres ahead of the curl.
- `load` g-force felt, `compress` 0 tall..1 deep crouch (springy, overshoots), `rail`, `spray` 0..1, `charge`, `holding`, `boost`, `drive`, `pull`, `foam` 0..1, `tube` 0..1, `inTube`, `tubeT`, `tubeDeep`.
- In the air: `airT`, `airEta` (s to landing), `airPeak`, `spin flip` (rad), `grab` 0..1, `grabKind` 0 Indy 1 Method 2 Mute 3 Stalefish, `revert`. Since: `sinceLand sinceLaunch snapT underT`, `landQ`.

**director** `with` 0..1 how much the rider is riding a wave right now (0 = out in the open), `own` the Break being ridden, `cur.kind`, `barrelIn` seconds to the next tube, `stand(x, dir, back, amp, k)` a new break, `setCalm(bool)`, `size`, `frame(aspect)` how wide the picture is, so it knows what somebody can see. Ride along any line for half a second and a wave stands up behind you, whichever way you go: nobody is ever far from one. Out in the open the next wave stands up where they are heading, once that part of the sea has been empty for a few seconds.

**world** `near` (places round the rider, nearest first: `kind name X Z r reach h rocks seed x z dist`), `at(i,j)` the place in one 900 m square, `swell(x,z)` how tall the swell stands (about 0 in the lee of land, up to 1.7 out deep), `shore(x,z)` metres to the nearest rock and the way out, `taste(x,z)` what kind of water this is. The same square always holds the same place.

**camera** `cam.sea` 0 the wave-riding composition .. 1 behind the board in the open, `cam.m` which way the wave being ridden runs, `cam.tube` 0..1 under the lip, `cam.view / views / setView(i)`.

**flow** `level` 0..1, `session` {time, dist, waves, ride, lefts, rights, tube, air, turns, places, ...}, zeroed on `start`. Only what the player did counts, never what the autopilot did.

**ui, input** `ui.mine` true once the player, not the autopilot, has been riding for a moment. `ui.hints.cur`, `ui.card.on`: something is being said. `input.kind` 'keys'|'mouse'|'touch'|'pad', `input.open` nobody is riding a wave just now.

**Others** `env.glideTo(name, secs)`, `ENV.sunEl moonEl lamps azShift`. `surfer.boards / board / setBoard(i) / hand{p,drag,x,u}`. `audio.setVolume / setMusic / setSfx`. `life.trigger(kind)`. `ocean.stamp(x, u, r, amount)` paints foam on the rider's line.

### Events
| event | payload |
|---|---|
| `start` | a player paddles out |
| `carve` `carveEnd` | `{dir, power, p, low}`, and `time` at the end. dir + = to the rider's right |
| `snap` `cutback` `rebound` `floater` | `{power, p, high}`: off the top, back toward the curl, off the foam, along the lip |
| `pump` | `{q, charge, p}` |
| `launch` `pop` `land` | `launch{speed, up, pop, p, open}`, `land{air, peak, half, dir, flips, flipDir, grabT, grab, impact, q, p, open}`. `open: true` = off a swell in open water, nothing pulls you home |
| `grab` | `{kind, name}` |
| `tubeEnter` `tubeExit` | `tubeExit{time, deep, p}` |
| `wipeout` `resurface` | `{p}` |
| `section` `set` | `{kind}` the wave changes · `{in}` a big set is on its way |
| `place` | `{place}` within reach of somewhere |
| `moment` | `{name, detail, power, best}` a named move, for the screen and the music |
| `closeout` | `{x}` two curls meet and the wave shuts down in one go |
| `punch` | `{power, p}` head on into white water |
| `life` `lifeSplash` `lifeGreet` `greenFlash` | wildlife and light. `lifeGreet{kind, p}`: an animal, or the boat, answers you |

### Shaders
`ENV.u` uniform objects (share by reference) and `SKY_GLSL` (`skyBase(dir)`, `applyFog(col,pos)`, all the colour uniforms). `WAVE_GLSL` + `game.ocean.u` lets any vertex shader place things on the line the rider is on: `waveAt(x,u,p,n)`, `waveColEval`, `waveMeta(col)` = (H, hollow, d, cover), `waveSide(col)` = which way the nearer curl runs. `noiseTexture()` (R fbm, G worley, B fine, A foam lace; tileable, mipmapped). Everything outputs linear HDR to a half-float target; post tone-maps and converts to sRGB. Normal lit surfaces stay at or below about 1.0, sun glints may go to 3..6.

## Hands
Steering is always the board's own: right turns right, whichever way it points. On a wave that means "toward the wave climbs, away drops". Hold loads the board, letting go releases it. In the air steering spins, up and down flip, hold grabs. The mouse is measured from where the hand rests, a thumb from where it came down. Out at sea a turn can be held for as long as you like.

## Words
Few, calm, sentence case, real surf vocabulary. One voice at a time.
- **Hints** (hints.js) speak at the moment they help and retire for good once you have done the thing. First the wave (steer, pump, lip, spin, tube), after a good ride the freedom to leave it, at sea how to fly off a swell and how a wave is found, both ways. If somebody has been without a wave for a long time, a voice says where one is breaking. That is all the navigation there is.
- **Names of moves** (flow.js) come after the move, at most one every 1.3 s, never late.
- **Names of places** are printed once in the empty sky, like the wordmark, when nothing else is being said, and then not for seven minutes.
- **The menu** tells the session in two or three sentences.

## Budgets
60 fps on a laptop with integrated graphics and on a 3-year-old phone. Whole frame < 1.5 M vertices-worth of work, < ~120 draw calls, no per-frame allocations in hot paths, no shader with more than ~14 texture fetches or loops over 4 iterations full screen. `quality.high` is fixed at boot (false on touch): scale counts down. `game.gov.scale` is the resolution; when that alone is not enough the governor calls `game.setLite(true)` once, which reaches every module that has a `setLite`. WebGL2 only, float textures via texelFetch only (no float linear filtering), half-float render targets need EXT_color_buffer_float or half_float. Must also run from a double-clicked local file: everything inlined, no network.

## Tools
- `node tools/build.mjs [--out file]` bundles everything into one page.
- `node tools/shot.mjs --out DIR [--mood golden|dusk|night|dawn|noon] [--section barrel|ramp|wall|mellow] [--to degrees] [--warm s] [--until tube|air|snap|land|under|"js expr with g,r"] [--frames n --every s] [--w --h --dpr] [--touch] [--title] [--seed n] [--eval "js, g = game"]` writes PNGs and `sheet.png`. `--to` steers for a heading: 0 = +x, 180 = -x, 90 = out to sea, -90 = the beach. It prints console errors; there must be none. It renders on a CPU: ignore its speed, trust its pixels.
- `node tools/feel.mjs 240 7` lets the autopilot surf without a screen. `node tools/sea.mjs 60 7 [--bot name] [--open] [--trace]` sends different hands across the open sea.

Then look at the images, critically, at full size as well as the sheet.

## Taste guard-rails
No emoji, no neon on black, no purple gradients, no tracked-out capitals, no score counters, no "+100", no health, no countdowns, no minimap. Code: readable modern JS, comments say why.
