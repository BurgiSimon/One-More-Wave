# Performance: Release 1

- **Date**: 2026-12-31
- **Build**: d89b36768f92, one-file build `qa/index.html` (three.js 0.186.1), and the folder build made from the same sources
- **By**: an AI performance analyst, with Playwright, Chromium and software drawing
- **Machine**: 4 virtual cores, Intel Xeon 2.1 GHz, **no graphics card**, shared with other testers (load 4 to 12 the whole time)

**In short.** Draw calls, page size and memory are well inside their budgets. JavaScript (7 ms instead of 5) and garbage (2.2 MB instead of 200 KB a picture) are over, and the sand is 1 to 8 % over in triangles. Whether a picture takes 16 ms on a laptop, or how a phone runs, **nobody has measured: this machine cannot say it**. That needs one real laptop and one real phone before the word "fast" is used anywhere.

## Budgets

| Budget | Measured | Pass | How |
|---|---|---|---|
| 90 draw calls | 47 at most (Long Sand, 17:15), 28 to 34 at sea | **yes** | every draw call of WebGL counted, twelve scenes and three beaches |
| 60,000 triangles without the water | 47,008 at most at sea (with 31 animals); on the sand **60,669** at Gull Sand, **64,674** at Long Sand, 59,898 at Palm Cay | **no**, on the sand only | the same, by part |
| 16 ms a picture on a middling laptop | not measured | **not assessed** | needs a graphics card |
| JavaScript 5 ms a picture here | ordinary wave: median **7.0**, 99th percentile **11.2**; giant: median **6.5**, 99th percentile **8.9** | **no** | 60 s of the ghost, 3,600 pictures each; everything runs, only the card's drawing is swallowed |
| 200 KB garbage a picture | **2,212 KB** on a wave, **2,075 KB** on a giant | **no** | growth of the heap from picture to picture in the page; V8's sampling says 2,188 and 2,077 |
| page 700 KB compressed | 419 KB (one file, gzip); 417 KB (folder build, all files); on 1 January 2027, fd492ba: 468 and 465 KB | **yes** | `gzip -9`; brotli 356 KB |
| memory (no number set) | 10.9 MB after 1 minute, 11.6 after 5, 12.1 after 10; 13.4 after 8 evenings on the sand | **yes**, no leak seen | heap after three forced collections; page nodes stay at 310 to 314, textures at 26 to 27 |
| start to first picture 1.5 s (`architecture.md`) | JavaScript 0.75 to 0.8 s; with the drawing swallowed the first picture stands after 1.7 to 1.8 s; drawn in software 8.6 to 15.0 s | **not assessed** | the time a real card needs for the 40 shader programs is unknown |

About the JavaScript numbers: the runs above were made at a load of 4 to 5. Later runs at a load of 7 to 8 gave medians of 7.4 and 7.0 and 99th percentiles of 19.1 and 16.5. The processor time of the thread hardly moved (6.8 to 7.1 ms on a wave, 6.6 on a giant), so the median is the game and the late pictures are mostly the busy machine. With the phone's detail: median 4.9, 99th percentile 9.0.

The phone has budgets of its own in `architecture.md`: 70 calls (45 at most, pass) and 40,000 triangles without the water (42,810 at sea, **56,551 on the sand**, no; kept since, see 6 at the end).

## Twelve scenes

Laptop detail, window 640 x 360. Calls and triangles do not depend on the size of the window. "Most" is the dearest picture of the stretch.

| Scene | Pictures | Calls, middle / most | Triangles without water, middle / most | With water, in that picture |
|---|---|---|---|---|
| Title | 600 | 32 / 33 | 37,722 / 40,310 | 699,340 |
| Gold ride | 874 | 31 / 33 | 41,690 / 45,710 | 704,740 |
| Tube | 120 | 32 / 33 | 45,666 / 45,856 | 704,886 |
| Giant from 450 m | 300 | 28 / 29 | 32,128 / 32,932 | 691,962 |
| Giant's face | 600 | 31 / 33 | 37,241 / 41,981 | 701,011 |
| Giant's tube | 90 | 32 / 34 | 45,410 / 45,653 | 704,683 |
| Night with fires (Long Head) | 120 | 30 / 30 | 35,579 / 35,991 | 695,021 |
| Beach (Gull Sand) | 156 | 45 / 46 | 59,431 / 59,881 | 718,911 |
| Print (Gull Sand) | 120 | 45 / 46 | 60,555 / **60,669** | 719,699 |
| Birds (up to 31 animals) | 1,485 | 32 / 33 | 44,522 / 47,008 | 706,038 |
| After a fall on a giant | 180 | 30 / 33 | 38,083 / 42,381 | 701,411 |
| "Just watch" | 1,800 | 32 / 33 | 44,174 / 45,854 | 704,884 |

The water is 659,030 triangles in every picture: 516,470 that are seen and 142,560 of the pass that paints foam. On the sand the beach adds 22,010, the surfer is 11,910, land about 11,000 to 12,500, animals up to 10,494.

## The water's fragment shader

Read from `src/gfx/water.ts`, then checked: the shader was made to count for itself and ten real pictures were read back.

| | Texture reads a pixel | Calls of `noise()` a pixel (four hashes each) |
|---|---|---|
| Always, whatever the pixel shows | 19 (15 on the flat sea far out) | 9 |
| Longest path as written | 27 | 47 |
| Average in real pictures | 19.3 to 21.8 | 11 (ride) to 25 (tube) |
| Most in real pictures | 25 | 38 |

- The 19: optics 2, white of the wave 2, ripples 4, ground 1, flutes 3, foam map 1, sky in the mirror 1, lace 4, haze 1. The branches add 2 each: seabed, roof of the tube, sun glints, her own track.
- The longest path adds noise for the torn edge and splash (18), seabed (6), foam light (5), leaning lip (4), roof (2), haze (2), spread (1).
- Water in front hides water behind quite well (1.01 to 1.08 layers a pixel), except after a fall on a giant (1.44).
- Counted over the whole picture the water asks for 8.5 reads and 5 noise calls a pixel on the title, 13 and 7 in a gold ride, **19 and 22 in the tube**, 23 and 30 after a fall on a giant. So the tube, the moment the game is made for, costs about half again as many reads as the ride before it.

**What a weak phone will suffer from most** (parts taken out one by one and timed in software; a hint about proportions, not a promise about a phone):

1. **The texture reads that always happen.** They are about 70 % of the pixel work in the tube and 77 % in a gold ride. Ripples and flutes are the biggest group (38 and 49 %), lace next (27 and 34 %). Of the pixel work of a gold ride 44 % goes away with anisotropy 1 instead of 8, and phones get the same 8.
2. **The tube**, because water then fills 85 % of the picture instead of 61 %, with more than twice the noise a pixel.
3. **The vertices.** The vertex shader runs about 282,000 times a picture on a phone and 659,000 times on a laptop. A run reads the tables 11 to 123 times (counted in the source).

**Would the governor catch it?** `Governor` itself was run against made-up devices.

| Trouble | Caught? |
|---|---|
| Too many pixels | **Yes.** Pixels go down to 19 %. Each level takes about 2.7 s at 30 pictures a second, the level is kept for the next visit |
| The tube only (14 ms outside, 24 inside, 5 s long) | **Late.** It acts 2.7 s into the tube, then goes up again outside and is late once more |
| Too many vertices | **After about 8 s.** Levels 1 and 2 bring nothing, level 3 halves the columns |
| Too much JavaScript | **Hardly.** Level 3 halves the columns; if that does not reach the next beat, it gives everything back after 17 s |
| Anisotropy, the number of reads, the foam map | **No.** No level changes them |
| A battery saver at 30 pictures a second, or a 50 Hz screen | **False alarm.** It goes down to 27 % of the pixels, finds nothing helps and jumps back after 17 s (10 s at 50 Hz). It does not remember that, so this comes back at every visit |

## The three biggest costs, and a proposal for each

### 1. The card: the pixels of the water
In software the water is about 87 % of drawing the scene on the title (797 of 915 ms, its vertices included, without smoothing and the soft light). On a laptop with a 1920 x 1080 picture that is about 26 million texture reads a picture in a gold ride and 39 million in the tube.

**Proposal.** Anisotropy 2 for the light detail and from governor level 1 on. In a gold ride in software this took 64 of 530 ms off (12 %), anisotropy 1 took 99 ms (19 %). Then leave out the finest ripple and flute reads where `close` is 0, 18 m and more from the eye: they are multiplied by zero there. Both need a look at the pictures, near and at a grazing angle.

### 2. JavaScript and garbage: filling the two sheets
`Sheet.fill` takes 4.3 of 7.3 ms (timed by part): 3.0 for the 16 far lines, 1.3 for the 3 near ones. It asks 3,616 columns, 12 readings of a smooth map each, 43,404 a picture. The same calls leave most of the garbage: numbers handed from function to function are put in boxes, because the engine does not melt these functions together. When it was told to (a switch of Node, only as a test), the garbage of the filling fell from 2,861 to 1,022 KB and the time by 13 %.

The harm is smaller than the number: garbage is collected every 9 pictures, 0.4 ms in the middle, 6.5 at the longest.

**Proposal.** Work out half of the far lines in each picture and move the other half on by 7 m/s. That saves about 1.5 ms here; the crest is then off by 1.3 cm (99th percentile, 4 cm at most) on lines that are far away, and a wave that begins or ends there does so one picture late. For the rest write a whole row at once into a typed array, without a function call that returns a number for every column. The first alone brings about 5.5 ms, not yet 5. `tests/unit/gfx/mesh.test.ts` has to stay green: she stands on the near lines.

`tools/probe/heap.mjs` cannot see any of this. It runs the simulation without the picture and says 172 KB (the control manifest says 135). It should fill the sheets too, or the budget passes for ever while the page is eleven times over.

### 3. The card: the vertices of the water
The index lists run along whole rows of 352 and 160 columns. A card remembers only the last few vertices, so it works out nearly every one twice: 658,890 runs a picture for 261,376 vertices and the foam pass.

**Proposal.** The same triangles in narrow bands of 6 to 12 columns, in `knit()` of `src/gfx/sheet.ts`. Sent through a memory of 32 vertices this needs 360,704 runs, 45 % fewer; of 16 vertices, 41 % fewer on the sheets that are seen. The surface is the same. The gain in milliseconds on a real card is not known.

## Findings

| | Severity | Finding |
|---|---|---|
| 1 | S3 | JavaScript 6.5 to 7.4 ms a picture (median) instead of 5 |
| 2 | S3 | 2.1 to 2.2 MB of garbage a picture instead of 200 KB, and the probe that guards it does not see it |
| 3 | S3 | A phone in battery saver, or a 50 Hz screen, gets a coarse picture for 10 to 17 s at every visit |
| 4 | S3 | The governor is late in every tube, and takes 8 s when vertices are the trouble |
| 5 | S3 | Phones read the water's textures with anisotropy 8, and no governor level changes it |
| 6 | S4 | On the sand 60,669 to 64,674 triangles (budget 60,000), on a phone 56,551 (budget 40,000) |
| 7 | S4 | The one-file page stays empty for 1.1 to 4.1 s: the script runs before the first evening is painted. Started one picture later it stood after 0.26 to 0.46 s. The published folder build is not affected (0.12 to 0.17 s) |
| 8 | S4 | `window.game.state.calls` is one too low in 19 of 300 pictures: the copy for the words is drawn before the counter is set to zero |

None is S1 or S2, because none could be shown to hurt a player on a real device. If the first real phone is slow, 1, 4 and 5 are the places to look and move up.

## What went well

- With the shaders prepared as in real play, fire and print appear without a long stop: 62 ms for the longest picture on the sand, on a busy machine. (Without that, 216 ms.)
- 47 of 90 draw calls, and a giant costs no more than an ordinary wave: not in calls, triangles or JavaScript.
- Nine more minutes add 1.2 MB, and less of it as time goes on. Eight evenings on the sand add one texture, once, and no page nodes. Only the listeners creep up, from 129 after the first evening to 140 after the eighth.

## How to repeat it

The scripts and raw numbers were in `qa/perf/`, a temporary folder that is not in the repository. `patch.mjs` makes a copy of the page that hands out its own parts and changes nothing else; `scenes.mjs`, `beaches.mjs`, `js.mjs`, `heap.mjs`, `mem.mjs`, `reads.mjs`, `blocks.mjs`, `gov.mjs`, `verts.mjs` and `start.mjs` each make one part of this page. The twelve scenes as pictures: `sheet-scenes.png` there; each was taken shortly after its count, not in the dearest picture.

**Limits.** Software drawing says nothing about frames per second. The very first picture stopped the page for 0.6 to 0.8 s here even with the drawing swallowed; whether a real card does that too is not known. The proportions of the shader's parts come from a processor, where a texture read is dearer than on a card. The made-up devices of the governor test are guesses about cost, the governor is the real one. The proposals were tried only as far as written here; none is in the game.

## What came of it

31 December 2026, on the same machine, shared with other work. Before and after were measured in turns with the same script; the times are those of the thread, which other work hardly moves.

| | Before | After |
|---|---|---|
| 1, JavaScript of a picture, median of 600 | 6.8 ms on a wave, 6.2 on a giant | 4.0 and 3.6 |
| 2, garbage of a picture, whole page | 2,126 KB on a wave, 2,053 on a giant | 103 and 87; 89 on a phone |
| 3, a steady 30, 48, 50 or 54 Hz screen | down through five levels and back, 9 to 17 s | no change of level |
| 4, a tube of 24 ms a picture | first step after 2.7 s, full pixels 17 s after its end | 0.4 s, 1.7 s; in the worst case 6 s of calm |
| 5, anisotropy on phones | 8 | 2, and 8, 4, 2, 1 with the governor's levels |
| 7, the one-file page is empty for | 1.3 to 4.5 s | 0.2 to 0.4 s |
| 8, `state.calls` too low | 18 of 300 pictures | none |
| the index order, runs for 261,376 vertices and the foam pass | 658,890 | 388,224, with a memory of 16 vertices as with one of 32 |

- `node tools/probe/heap.mjs [wave|giant] [phone]` runs the real page, swallows only the drawing itself, and fails above 200 KB a picture.
- The heights are the same to the last bit (`tests/unit/sea/rows.test.ts`), and six pictures of the same moments (title, gold, tube, noon, giant, open water) differ in 3 to 180 of 518,400 points, all but three of them by one step of 255. A phone differs by its anisotropy: a little less glitter far out.
- **6, and the sea on a phone, kept since 1 January 2027** (stories-sea-7). Boats, terns, buoys, the veil of a wave and whole islands were handed to the graphics card also when nothing of them was in the picture; now they are left out, and on phones her board, her hat and the animals have fewer corners. Counted without a browser over 25 minutes of ghost rides, all three beaches and the breaking wave of all 35 reefs with the animals called to it: at most 32,955 triangles at sea on an upright phone (50,447 on the rides before), 29,510 on the sand (43,846), 38,690 on a phone that lies on its side (53,287), 48,503 on a laptop. A second count with wild hands, other starts and every animal called at once: 34,609 upright (1,500 pictures), 46,051 on a laptop (770), and on its side 37,953, but for one picture of 1,400 with 40,442, when pelicans, dolphins and terns were together beside Gull Island. That same picture has 41,410 where the browser's bars leave it two and a half times as wide as high. The same 105 pictures of the real page with phone settings: at most 28,589 instead of 45,032. `tests/unit/gfx/load.test.ts` holds it. Twelve staged laptop pictures are the same to the last point; the phone's, before and after: `evidence/phone-fewer-triangles.jpg`.
- **The reads that always happen are still there.** The finest ripples and flutes can be left out where `close` is 0, 18 m and more from the eye: tried, not one of 230,400 points changed, but drawn in software it saved only 0 to 4 %, within the noise. Anisotropy 2 took 23 % off the same pictures.
- No real card and no real phone has seen any of this yet.

## Again on the final state

1 January 2027, commit 2a2e1d0, on the same machine; only the sound was measured while nothing else ran on it.

- **The brake against flashing** (decisions 88 and 89) adds four small passes to every picture. Drawn in software at 390 x 844 with the phone's settings, a picture takes 573.7 ms with it and 566.8 ms without: 1.2 % more. The size of a laptop was not measured.
- **Garbage**: 121 KB a picture on a wave, 99 on a giant, 96 on a wave with a phone's settings (limit 200). **JavaScript**: 4.8, 4.7 and 3.7 ms of the processor a picture (limit 5).
- **Page**: 475,616 bytes as one file after `gzip -9`, 471,975 as a folder, all files together (limit 700 KB).
- **Sound**: a ride renders 17.0 times faster than real time, on a phone's settings 17.8 times (15 are asked).
- The repairs of the last round cost nothing that could be measured: a tube 1,038 and 1,035 ms, the lip of a giant 1,297 and 1,294 ms, before and after.
- Still nobody has measured this on a real graphics card or phone.
