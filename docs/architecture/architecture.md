# Architecture

> Version 1.0 · Status: Approved (autonomous). Decisions: `adr-0001` to `adr-0007` beside this file. Rules in one page: `control-manifest.md`.

## Layers
```
Foundation  src/core  math, seeded noise, storage          src/light  the hour and its colours
Core        src/sea   surface, breaks, ground              src/ride   board, ghost      src/world  the place as a whole
            src/print the rides of a day as lines, paper
            src/gfx   water, foam, sky, picture            src/lens   the eye           src/game   one step after the other, stages, settings
Feature     src/surfer   src/places   src/life   src/gfx/spray.ts   src/beach
Presentation  src/sound   src/input   src/ui
Entry       src/main.ts  joins everything      src/hook.ts  what checks may ask and press
```
A layer uses only its own and those above it in this list (`tests/unit/core/layers.test.ts`). Everything outside `src/gfx`, `src/surfer`, `src/places`, `src/life`, `src/ui`, `src/sound`, `src/input/input.ts`, `src/print/paint.ts` and the two entry files runs in Node without a browser, and is tested there.

## One step
`Game.step(dt)`: hands or ghost -> board and sea at 120 Hz or finer -> lens -> clock -> light -> every part in this order: beach, places, life, surfer, spray, name, sound, screens, words, picture, shade (it copies the picture just drawn). A part implements `update(m: Moment)` (`src/game/moment.ts`), reads whatever it needs from `m`, and writes only to:

| | who writes | who reads |
|---|---|---|
| `m.heard` | places, life | sound, captions |
| `m.splashes` (whoever throws one also leaves its foam with `m.mark`) | places, life | spray |
| `m.mark(...)` | anyone who stirs the water | foam map |
| `m.seat`, `m.lens.held`, `m.day` | beach | surfer, lens, screens |
| `shared.u.uFire` | beach | everything the fire lights |
| `m.flow`, `m.settings` | screens, beach | everyone |

Parts never import each other. What one needs from another goes through the moment.

## World and picture
- 1 unit = 1 m, y up, water at rest y 0. The swell comes from +z and runs to -z at 7 m/s: **the beach side is -z**. Riding along a wave with yaw 0 (toward +x) the wave stands on the right hand, the beach on the left.
- The sea repeats every 2496 m in x and z (`SIZE`, `shortest()` in `src/sea/field.ts`). Things that stand somewhere are drawn at the copy nearest to her: `x = m.board.p.x + shortest(thing.x - m.board.p.x)`.
- Drawn places are relative to the origin: `x - m.ox`, `z - m.oz`. The origin jumps by whole 64 m, so everything is placed anew each picture, and patterns fixed to the world use `uOrigin`.
- A point on the water: `m.sea.at(x, line, s, out)` for a drop at rest, `m.sea.heightAt(x, z)` for what floats at a world place.
- Colours are linear in shaders (`new Color('#..')` converts). Materials come from `shared.material(vertex, fragment, uniforms, options)`; `src/gfx/chunks.ts` (`COMMON`) gives noise, the light uniforms and `sat`. Light on solids, the same everywhere: soft two-step light, `uAmbient`, `uKeyDir`, `uKey` (rgb, a = strength), haze by distance toward the sky at the horizon.
- The order in the picture: water and solids write depth, then the sky dome, then see-through things (spray, smoke, glow) without writing depth.
- Under water: `picture.ts` sets `uBelow` to 1 while the eye is below the surface. `airy()` in `COMMON` then gives the water's absorption instead of haze, and the sky dome shows `within(d)`, the water in that direction. A new solid material gets both by calling `airy()`.
- Where land meets water (`src/places/tide.ts`): each island has up to 128 places along its shore, one every 7.5 m, with the height of the water and of the wash. 14 of them ask the sea in each picture, the nearest first in turn. A face may hold only neighbours: `Shape.unwrap` doubles the corners where the numbers begin again.
- The water before a shore (`src/gfx/coast.ts`): the nearest island is measured once, some rows of cells in each picture (128 x 128: metres to the water's edge, when the swell gets there, sand or rock; height), and drawn upside down into 256 x 24 points for the mirror. The water reads two textures there, the open sea none. `SWASH` in `src/sea/runup.ts` is the one rule for tongues and low surf, read by the ground and by the water.
- Seated, the sand draws 5,632 triangles (2,560 on small devices) and her own island its far mesh. On small devices she, her board and the animals have .7 of the rings and points of their bodies, the spray half its drops (`data/detail.json`), and while the phone lies on its side islands go over to their far mesh at 450 m instead of 560.
- The brake against flashing (`src/gfx/brake.ts`) is the one part that looks at the finished picture: four small passes: three of about 57 x 32 cells (light of each cell from at most 8 x 8 places; what the cell remembers; what the last pass does with it) and one of a single point, how much of the picture flashes at all: below an eighth of it the brake does nothing, and four texture reads more in the last pass, which lays its cells over the picture smoothly. While the beach leads the eye it rests (`look.led`). It is part of every setting of the speed governor.
- Animals, bell buoys, boats, rocks, pieces of a wave's veil and whole islands that the picture cannot show are not handed to the graphics card (`Lens.shows()`, `Lens.showsAny()`). A new swarm asks too; whoever draws while the sea stands still asks again when the window changes its shape (`reshape` in `src/main.ts`).

## Budgets
| | laptop, integrated graphics | three year old phone |
|---|---|---|
| a picture | 16 ms | 16 ms at a lower resolution |
| all JavaScript of a picture, the water sheets included | 4.5 ms | 9 ms |
| of that simulation and parts | 3 ms | 6 ms |
| of that surfer / places / life / spray / sound / screens | .5 / .3 / .3 / .5 / .3 / .1 ms | twice that |
| draw calls | 90 | 70 |
| triangles without water (at most 48,500 counted on a laptop, 34,600 on an upright phone, 38,700 on one that lies on its side, and there once 40,400 with pelicans, dolphins and terns together beside Gull Island; `tests/unit/gfx/load.test.ts` watches the budgets past the big islands) | 60,000 | 40,000 |
| start to first picture | 1.5 s | 3 s |
| the whole page, compressed | 700 KB | |

Hot paths keep scratch objects: a picture may leave 200 KB of garbage at most, everything counted (about 100 today). `node tools/probe/heap.mjs` measures that and the milliseconds in the real page, on an ordinary wave and on a giant, with the drawing itself swallowed; every push runs it.

**Numbers travel in lists.** The engine puts a number that one function hands to another in a box, unless it melts the two together, and in long functions it soon stops doing that. Whoever works out thousands of numbers a picture writes them into a `Float64Array` and hands that over. The water is the place where it counts: `Sea.row()` works out what a line of swell does at hundreds of places at once (`Row`), and a single place is a row of one, so the board and the picture stand on the same sums. `tests/helpers/plain-sea.ts` holds the same sums written plainly, one place at a time; `tests/unit/sea/rows.test.ts` compares the two to the last bit.

**Speed governor** (`src/gfx/governor.ts`). Seven levels, from full pixels with 4 samples down to fewer pixels, a less sharp pattern toward the horizon (anisotropy 8, 4, 2, 1), one sample and every second column of the water. What a picture may take is the beat of the screen, but never less than a sixtieth of a second: 16.7 ms on 60, 90, 120 and 144 Hz, 20 ms on 50, 33.3 ms on 30 (a phone that saves its battery). It learns the beat from at least 8 empty pictures while the first evening stands on the page; if they do not agree it takes 60 Hz, and quicker pictures later put a wrong beat right.
- *Down:* two windows of 40 pictures with a mean over 1.09 times that; or, sooner, a dozen pictures of more than 1.5 times it nearly in a row (0.4 s: the inside of a tube is over after five seconds), and then two levels at once if they take more than twice the time. A step that brings nothing may only have missed the next beat, so it goes on to the last level before it gives the pixels back.
- *Up:* after 6 s of pictures under 1.044 times that, and straight back to the level that was smooth for 6 s before the hard passage. A step up that goes wrong within 30 s doubles the 6 s, up to 240; one that holds halves them again.
- The level is kept between visits (`omw.picture`), not that of a hard passage; `?level=` sets it for a check. Small devices (touch, or fewer than 4 cores) start with a lighter sea, a foam map of 512 and anisotropy 2.

## Looking at one part
`dev/stage.ts` gives a small stage: `dev/<part>.html` and `dev/<part>.ts`, opened at `http://localhost:5199/dev/<part>.html`. `node tools/shots.mjs` and `node tools/film.mjs` take pictures of it (`--url=http://localhost:5199/dev/<part>.html`). Sound is rendered offline with `tools/listen.mjs`.
