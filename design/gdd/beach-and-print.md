# Beach and print

## Overview
Riding onto sand ends the day: a fire, the day's rides as one picture, one button back to sea. Hour and place carry on.

## Player Fantasy
I decided when the day was over, and nobody asked me.
This picture is the evening I just had; only I could have drawn it.

## Detailed Rules
**1. Going in.** An island with a fire has sand 40 m wide or more, slope 1:12 or flatter. Contact: board over sand, water under 0.35 m deep, for 0.3 s. No button. Rock turns the board away.
*On her way home* (`home` in `data/beach.json`). Whoever turns toward a beach with a fire wants to land, long before she is there. It begins 10 to 150 m from the sand, not more than 75° beside straight out, when the hands have turned her there in the last 1.5 s and her nose has stood within 16° of the middle of the sand for 0.3 s; no wave holds her then. That is from the moment the wave lets go, not from the end of the ride 1.5 s later; a lean made while it still held her counts when it is kept until after. From there on a free board keeps that course: no swell, no wave's foot, no rip and nothing of rule 8 of `riding.md` turns her, foam from behind only pushes, and with hands off she comes round to the middle of the sand by 0.35 rad/s at most. It ends when the hands, or a wave that carries her, have taken her nose more than 10° off the whole width of the sand, 175 m from it, or 20 s after the last input. It ends no day: contact does that, as always.
*Short leans add up.* Within 60 m, for 1.5 s after a lean toward the sand, neither the rock beside it (from 12 m on) nor the wash turns her back the other way: three small drags of a thumb bring her home as one long one does.
Within 10 m the wash carries her in at 1.5 m/s, and contact counts, only while her nose is within 60° of straight in, now and at the last input, and that input is under 20 s old and not the one that woke her from sitting (riding, rule 14); from 30 m out she then runs straight, no swell turns her. Otherwise the wash takes her speed toward the sand (none is left 4 m from the water line), turns her nose along the shore at 1.5 rad/s while nobody leans, and pushes her off at 1.5 m/s until she is 4 m out.
*The water line holds* whoever does not land, at every speed, on the water and in the air: from 4 m out it takes her way up the slope, at the line all of it. The board is never lower than the ground (6 cm above it where a trough leaves the sand dry). The sand is the painted width and 1 m more on each side; beside that rock begins, nothing lands, and the wash turns her toward the sand. A slide over the sand bends so that it ends 2 m inside its width.

**2. The moment.**

| s after contact | what happens |
|---|---|
| 0 | steering ends, board slides out (Formula 1), sand hiss, music comes home |
| 0.3 to 1.3 | lens tilts up into the sky until neither she nor the island is in the picture (54 to 74 degrees), holds until 1.7; there the scene is set up |
| 1.7 to 3.1 | lens comes down on her, seated |
| to 7.6 | quiet; any press brings the print at once |

**3. The scene.** She faces the sea, knees up, hat on; breathes every 4 s, turns her head now and then (8 to 14 s). Fire 1.4 m ahead to the right, 0.5 m tall, `#FF9A4A`, wandering 12% at 3 to 7 Hz; by day smoke. Board upright in the sand 2.2 m to her right, leaning 8 degrees; its groove runs to the water.
Lens: 6.5 m behind, 1.15 m up, 32 degrees vertical, she on the left third, horizon .42 from the top, sliding right 0.05 m/s and 0.3 m at most (0.8 m brought her back under the button "One more wave" within 20 s, in every window). It turns along the shore until the sun or the moon stands in the picture, 64 degrees at most (upright 71). A disc it could not bring in, further from straight out than that plus half the picture less 3 degrees (16:9: 88, upright phone: 78), is left out: the lens turns 42 degrees to its side. Upright phone: 9 m behind, 1.5 m up, 42 degrees, she in the lower middle, the board 1.45 m from her.

**4. The print arrives.** Rises in 0.7 s, 84% of the height or the width less 32 px, tilted 1.5 degrees, right half (upright: centre). Rides draw themselves in order, 0.35 s each, 3.5 s at most, each with one plucked note; a press finishes them. The button is there at once; input counts 0.5 s after all keys are up.

**5. Recording.** A ride is the time the clock says `carried` with the player steering, held light or not. Airs and gaps under 1.5 s belong to it; another line of swell is another ride. Kept from 3 s and 25 m. 20 samples a second, 7 bytes:

| value | step |
|---|---|
| `a` metres along the wave, + in the final direction (2 bytes) | 0.05 m |
| `h` board above the trough; `lip` lip above the trough | 0.05 m |
| `rail` pressure 0..1, smoothed 0.15 s | 1/255 |
| `hour` 0..24 | 24/256 |
| `flags` 1 tube, 2 air, 4 fall, bits 4 to 7 full turns | |

Thinned at the end (Formula 2). A day keeps 24 rides; for a 25th the shortest goes, never the first or last. Whenever the evening is written down (`clock-and-light.md`, rule 11) the ride she is on goes with it as far as it has come, if that is long enough to count; on the page it goes on and is still one ride.

**6. The picture.** A silkscreen poster (art bible, section 8), 1800 x 2400 px, paper `#F4E9D6`, 2D canvas. On top the sky of the last hour in three flat bands with the disc on the first swell (its hour's colour, 60% toward vermilion `#F2432A`; a pale disc is bare paper); below it the rides, first ride on top. Rides to her right run left to right, others right to left. Per ride, in this order:
- **Wave:** a paper-cut swell in the water colour of its hour, its top edge the `lip`, only where `a` grows.
- **Tube:** almond over its length, 2.8 m tall (34 px at least), `#0D5F63`.
- **Air:** flight path `0.09 sy` wide, filled to its chord at 28%; each full turn a ring on it, radius `0.5 sy` (8 px at least), evenly spaced.
- **Line:** board's path in hour colour, width by Formula 4, round joins; on an edge of bare paper a little out of register; in a tube paper colour, 4 px at least. Tapers over 3 m at both ends; a fall ends full, then three dots (6, 5, 4 px radius, 20 px apart).

Margin, ink `#0B2430`: bottom left place name, 116 px, baseline 2200; on the same line right "One More Wave", 104 px, ink at 70% (5.3:1), no full stop: the sun above is the only disc; under the name the hours, 104 px, baseline 2322: "From gold into night", or one word. No numbers. 104 px are 20 px on a phone held upright (358 px wide), 16 on the narrowest (288), 14 on a phone on its side with 360 px of height, whose print is 69% of the height wide.

| hour | 21 to 5 | 6.5 | 8.5 | 12 | 15.5 | 17.2 | 18.4 | 19.4 |
|---|---|---|---|---|---|---|---|---|
| colour | `#1F3F78` | `#B4506E` | `#2E7F86` | `#1C6CA3` | `#1E7D6E` | `#B0660F` | `#CF3F22` | `#74478A` |

Straight blend between. Words: dawn 5 to 7.5, morning to 11, noon to 14, afternoon to 16.5, gold to 18.2, sunset to 19, dusk to 20.5, else night.

**7. Keeping.** The print joins the shelf the moment she is on the sand, as samples, place, hours, date; 24 days in `omw.shelf`, the oldest falls off. "Save this print": PNG `one-more-wave-2026-12-30-gull-island.png`, a download, on touch the share sheet. On screen it is an `<img>`.

**8. One more wave.** From the press: print drops 0.4 s, lens to the sky 0 to 0.55, down 0.75 to 1.4, steering from 0.9. She is 60 to 225 m from the sand (`leave.near`, `leave.far`), on clear deep water, at 7 m/s, nose at the place where the next breaking wave with a long way to go meets her, 3 s from now or little more (`leave.soon`, `World.afresh`): who does nothing is on it too. The next ride starts a new day.

## Formulas
1. Slide: `v = v0 exp(-t / 0.5)`, `v0` at most 10 m/s: 5 m.
2. Thinning: Ramer-Douglas-Peucker on `(a, h)`, 0.105 m (with the 0.05 m steps of rule 5 that stays within 0.15 m); keep samples whose rail is 0.1 off the straight line, and flag changes. Over 320 left: tolerance x 1.5, again. Buffer 2400 samples; when full halve the rate.
3. Layout, N rides, `len` the longest `max(a) - min(a)`: `sx = min(12, 1500 / len)`, row `P = min(620, 1600 / N)`, `sy = min(0.95 P / 7, 6 sx)` px per metre. Trough of ride i (from 0): `y = 470 + (1600 - N P) / 2 + P (i + 0.8)`: 300 px stay free for the sky. `x = 150 + sx (a - min a)`, or `1650 -` that. Six rides, 282 m: sx 5.3, P 267, sy 31.9; a 5 m face is 160 px.
4. Width: `clamp(sy (0.09 + 0.5 rail^1.5), 4, 22)` px. At sy 31.9: rail 0.1 gives 4, rail 1 gives 18.8.

## Edge Cases
- No ride today: no print; the button comes at 7.6 s.
- The ghost turns away 30 m before sand and rock (`riding.md`, rule 16), and the wash keeps it off as it does anybody who does not land.
- Tab hidden: the scene waits. Page closed: the print is kept; next visit opens at the same hour.
- PNG refused: "Press and hold the print". Storage full: drop the oldest, three tries, then memory only. Font late by 1 s: system serif.
- Lens "Calm": 0.5 s dissolves for looks to the sky; no slide, no tilt, print complete at once.

## Dependencies
Reads clock (`hour`, `carried`), riding (rail, air, turns, tube, fall), sea (trough, lip), islands (sand, rip start, names), lens, input. Tells sound, clock and hints "day ended" and "back at sea". Words: `../ux/screens-and-words.md`.

## Tuning Knobs
| name | value | safe range | what it does |
|---|---|---|---|
| `sandDepth` | 0.35 m | 0.2 to 0.6 | how early sand takes the board |
| `noseIn`, `idle`, `aimReach` | 60°, 20 s, 30 m | 45 to 75, 10 to 30, 20 to 40 | whom the sand takes |
| `home.from`, `home.cone` | 150 m, 16° | 80 to 180, 10 to 25 | who is on her way home; more than 16° catches people who only pass |
| `home.help` | 0.35 rad/s | 0.2 to 0.6 | how much the board helps her there |
| `contact.edge`, `inner` | 1 m, 2 m | 0 to 2, 1 to 4 | how far beside the sand she still lands, and how far inside it she comes to rest |
| `quiet` | 4.5 s | 3 to 8 | time before the print |
| `tolerance` | 0.105 m | 0.05 to 0.11 | smoothness, size |
| `stretch` | 6 | 3 to 8 | height against length |
| `railWidth` | 0.5 | 0.3 to 0.7 | thick against thin |
| `ridesKept`, `daysKept` | 24, 24 | 12 to 30 | storage, under 2 million characters |

## Acceptance Criteria
1. Bots steer into every beach from 8 directions at 3 and 12 m/s: always seated 3.1 s after contact; never from rock or deeper water. Passing along any beach 3 m off, hands still, never ends the day; nor does drifting straight in 20 s after the last input. Turned toward the sand from 30 to 150 m away and then only pumping or tapping, she lands in 98 of 100 tries (`node tools/probe/home.mjs`), and turned there in the second after a wave has let go of her just the same (its `wave`, 30 to 150 m: 62 of 63); of those who look for the next wave or ride past, none ends there (`tools/probe/shy.mjs`). Riding fast along the sand or at its ends, the board is never under the ground and never in the rock beside it (`tools/probe/sand.mjs`).
2. While the scene changes, neither she nor the board is in the picture.
3. A scripted ride (tube, air with a full turn, fall) draws one almond, one arc with one ring, three dots.
4. The thinned path is within 0.15 m of the raw one; a 40 s ride keeps 200 samples or fewer.
5. Prints with 1, 6, 18, 24 rides keep 60 px from the paper's edge; every word is 14 px or taller on the print of a phone, upright from 288 px of width, on its side from 360 px of height.
6. Every line colour is 3:1 or more on the paper.
7. PNG under 1 MB, ready in 300 ms on the phone.
8. 24 days of 24 rides survive a reload unchanged.
9. Press to steering 0.9 s, whole return 1.4 s; hour unchanged. From all three beaches the ghost, and somebody who touches nothing, are carried within 18 s, whatever the swell does (`sea-and-places.md`, criterion 6).
