# The sea and its places

> Status: Approved (autonomous). Solved by script, then every edge ridden by the ghost in the game.

## Overview
A square of 2496 m, 24 lines of swell, joined to itself both ways (ADR-0003): 30 reefs and, on the tips of five of them, one for a giant each, six landmarks, three fires, eight rips, five bells. An empty stretch is filled by moving a reef, never by making a wave for her.

## Player Fantasy
The wave lets me go, I look up, and there is one more place to go.
After three evenings I steer by the hole in the rock, the bell and the fire.

## Detailed Rules
**1. Density.** From any water and heading, gliding at 8.5 m/s, she meets a face with 8 s left in it: median 12.7 s, 98.5% within 27 s, the last up to 36 s (Formula 2). Pushing (riding, rule 8) at 12 m/s: 9.5 s, 98.5% within 20 s, the last up to 30 s.

**2. Kinds.** Points (2, 5, 6, 7, 12, 13, 16; one edge, 49 to 70 s): roads. Shoals (19 to 26, 29; 21 to 30 s): stepping stones, hollow .4 at most. The rest: walls and tubes. The first tube starts 12 s or more after the tip (10 s on Organ Pipes and Glass House), size .9 or more.

**3. Reefs.** Tip x, z in metres. R runs to +x, L to -x; sections are `seconds/curl speed/hollow/size`. "Then": what lies ahead of the ride's end, by number, with metres; where a reef has two edges, the end of R first.

|#|name|tip|edges|character|then|
|---|---|---|---|---|---|
|1|Doorstep|504, 1680|L 8/8.5/.25/.7 12/9/.35/.75 12/8/.1/.7<br>R 7/7.7/.25/.7 7/8.5/.4/.85 9/9.8/.85/1.1 9/8.1/.2/.7|the first wave|22 (203), Eye (397)<br>13 (220)|
|2|The Shoulder|1776, 498|L 8/9.5/.3/1 8/11/.4/1.6 14/12/.85/2.1 10/11/.35/1.6 10/11/.75/1.5 6/8.5/.1/.8|long wall, two tubes|19 (363)|
|3|Keyhole|1170, 1626|L 6/9/.35/.85 7/10/.4/1.1 9/11/.95/1.25 8/8.5/.2/.7<br>R 7/9/.35/.8 12/9.5/.4/.95 11/8/.1/.7|breaks round The Eye|28 (396)<br>8 (338)|
|4|Organ Pipes|2430, 2100|L 10/10/.4/1.1 8/12/.95/2 6/10.5/.4/1.6 8/12/.9/2.1 8/9/.2/.9|two deep tubes|16 (362)|
|5|Lamplighter|960, 684|L 10/8.5/.3/.75 8/9.2/.4/1 12/10.3/.8/1.3 12/9/.35/.95 8/8/.1/.7|long, late tube|25 (224)|
|6|Milk Run|1860, 1158|L 14/8/.15/.75 16/8/.25/.8 12/8.5/.3/.8 14/8/.1/.65|slow and kind|21 (312)|
|7|Salt Road|564, 1302|L 10/8.5/.2/.7 14/8.7/.35/1 12/10.5/.7/1.6 14/8.8/.25/1 12/9.6/.65/1.15 8/8/.1/.7|the longest|20 (325)|
|8|Old Rope|918, 1080|L 12/8.7/.3/.85 14/10.6/.8/1.35 13/8/.1/.7|steep, then quiet|18 (335)|
|9|Glass House|1284, 1962|L 10/10/.4/1.1 13/12/1/2.2 12/9.5/.3/1<br>R 10/10/.4/1.1 9/12/.95/2.1 7/9.5/.3/1|deepest tubes|16 (348)<br>22 (380)|
|10|Slow Sunday|978, 144|L 10/8/.1/.65 12/8.5/.2/.7 13/8/.1/.6<br>R 12/8/.1/.65 14/8.5/.25/.7 14/8/.1/.6|lazy walls|9 (399)<br>11 (418)|
|11|Barn Door|408, 2088|L 8/10.5/.35/1.4 10/11.7/.4/2.1 11/8.7/.2/.8<br>R 9/10.5/.35/1.4 11/12/.4/2.2 8/11/.3/1.6 9/8.5/.2/.8|the biggest|3 (422)<br>26 (172)|
|12|Low Door|1548, 1992|R 12/9.5/.4/.9 11/11.5/1/1.2 8/9.5/.4/.9 9/9/.3/.75 11/8/.1/.7|one low tube|15 (301)|
|13|Easy Street|36, 1356|L 12/8.5/.2/.7 16/9/.3/.8 14/8.5/.2/.7 15/8/.1/.6|soft cruise|20 (151), Cay (217)|
|14|Drumskin|2154, 156|L 12/9.5/.4/.9 10/10.5/.75/1.2 9/8.5/.2/.7<br>R 13/9/.4/.9 10/11/.85/1.3 13/8/.2/.7|tube each way|4 (305)<br>29 (227)|
|15|Two Moons|2334, 1638|L 12/9.5/.35/1.1 8/11.5/.85/1.9 8/9.5/.2/1.1 8/11.5/.85/1.7 11/8.3/.1/.7|tube, rest, tube|6 (151), Cay (363)|
|16|Blue Stairs|1794, 1524|L 8/8.4/.2/.7 7/10/.4/1 8/8.5/.2/.7 7/10.1/.4/1.1 8/8.5/.2/.7 11/8/.1/.7|fast, slow, fast|28 (174)|
|17|Whistler|366, 354|R 12/10/.4/1 12/12/.9/1.9 8/10/.35/1.1 8/8/.1/.6|one long tube|19 (426)|
|18|Honey|234, 732|L 10/8/.2/.75 14/9/.35/.8 15/8/.1/.65<br>R 10/8/.2/.75 12/9/.35/.8 13/8/.1/.65|soft both ways|Lamp (387)<br>23 (165)|
|19|Kettle|1062, 2256|L 6/9/.4/.7 8/10/.4/.8 12/8.5/.2/.65<br>R 6/9/.4/.7 10/9.5/.4/.75 13/8.5/.2/.65|quick|12 (235)<br>11 (418)|
|20|Penny|2100, 816|L 6/8/.3/.65 8/8.5/.35/.7 11/8/.15/.65<br>R 6/8.5/.3/.65 8/9/.35/.7 12/8/.1/.6|tiny|23 (227)<br>2 (187)|
|21|Thimble|1158, 576|L 6/9/.4/.65 8/10/.4/.75 8/8.5/.2/.6<br>R 6/9/.4/.65 9/9.5/.4/.7 12/8.5/.2/.6|steep, short|Gull (391)<br>10 (279)|
|22|Crumbs|942, 1338|L 8/8/.1/.6 10/8.5/.2/.65 8/8/.1/.6<br>R 8/8/.1/.6 9/8.5/.2/.65 8/8/.1/.6|softest|28 (316)<br>Head (303)|
|23|Teaspoon|2244, 420|L 7/8.5/.3/.65 9/9.5/.4/.7 11/8/.1/.6<br>R 7/8.5/.3/.65 8/9/.35/.7 6/8/.1/.6|small bowl|25 (359)<br>27 (411), Gull (250)|
|24|Button|1512, 690|L 6/9/.35/.65 9/9.5/.4/.7 7/8/.1/.6<br>R 6/9/.35/.65 8/9.5/.4/.75 8/8/.2/.6|bouncy|Gull (303)<br>21 (163), Lamp (407)|
|25|Hopscotch|282, 330|L 5/8.4/.2/.7 6/10/.4/.95 5/8.5/.2/.7 6/10/.4/.9 5/8/.1/.7|stop and go|14 (379)|
|26|Pebble|2484, 1764|R 8/8/.3/.75 9/8.5/.35/.8 13/8/.1/.65|short ramp|7 (416)|
|27|Second Cup|2010, 2316|L 8/9/.3/.75 12/9.5/.4/.95 13/8.5/.2/.7<br>R 8/9/.3/.75 10/9.5/.4/1 13/8.5/.2/.7|friendly|26 (388), Sisters (190)<br>12 (190)|
|28|Paper Wall|1428, 1020|L 14/10/.4/1 10/10.7/.7/1.4 8/9/.3/.8 7/8/.1/.55|fast, thin lip|Lamp (258)|
|29|Spoon|1638, 2490|L 7/9/.35/.7 9/9.5/.4/.8 12/8/.1/.6|short scoop|19 (334)|
|30|Long Table|372, 2478|L 10/8.5/.25/.75 12/9.5/.4/1.05 10/9/.3/.8 11/8/.1/.7<br>R 10/8.5/.25/.75 10/9.5/.4/1.05 13/8/.1/.7|roomy|19 (406)<br>26 (413), Sisters (243)|

**3a. Heights.** The swell comes in sets of six lines, 14.9 s apart: `"set": [1.1, 1.5, 0.75, 0.85, 0.9, 1]` is how tall line `k` is, by `k mod 6`. One is tall, every 89 s. The open swell shows it: 1.1 to 1.4 m, the tall line 1.9 m. A reef follows the set by its `swing`: .3 on small and big ones, .6 on middle ones. Faces from trough to lip, measured in the running sea over a whole set:

|step|reefs|ordinary lines|tall line|
|---|---|---|---|
|small|6, 10, 13, 18 to 24, 26, 29|3.6 to 4.9 m|4.3 to 5.6 m|
|middle|1, 3, 5, 7, 8, 12, 14, 16, 25, 27, 28, 30|4 to 10 m|up to 12.4 m|
|big|2, 4, 9, 11, 15, 17|10.2 to 12.8 m|14.6 to 15.3 m|
|giant|31 to 35|none|21.7 to 23.2 m|

Nothing stands between 15.3 and 21.7 m: a giant is never mistaken for a big one.

**3b. Giants** break only on the tall line (`"deep": 1.4`), on the tips of reefs she already knows, 168 m or more from land:

|#|name|tip|edge|at the place of|
|---|---|---|---|---|
|31|Grandfather|400, 2080|R 6/12.5/.25/2.4 8/14/.4/3.8 10/15.5/.9/4 5/13.5/.35/2.9 4/11/.1/1.4|Barn Door|
|32|The Attic|2016, 2304|L 6/12.5/.25/2.4 8/13.5/.4/3.7 9/14.5/.6/3.9 5/13/.3/2.7 4/11/.1/1.4|Second Cup|
|33|Old Mountain|1750, 1510|L 5/12.5/.25/2.4 7/13.5/.4/3.7 7/14.5/.6/3.9 4/13/.3/2.7 3/11/.1/1.4|Blue Stairs|
|34|Cathedral|352, 352|R as Grandfather|Whistler|
|35|Thunderhead|2392, 1664|L as The Attic|Two Moons|

- The hill rises from 250 m before the tip and stands 112 m before it, long before anything breaks (`HILL` in `src/sea/breaks.ts`): its face passes 8 m 19 s before the tip, at Thunderhead, which has less swell, 11 s. A shorter hill was seen 9 s ahead and came too late for half of those who wanted it. It lies down again over 92 m, and so does the end where it does not run: no white wall is left standing.
- An ordinary reef is silent on every line where a giant would press its wave flat: on the tall line 3, 11, 15, 16, 17, 25, 26 and 27; 11, 16 and 27 also on the line before, so that the hill stands alone; 5 on the line after. No wave is left that looks rideable and is not.
- Nobody is put on a giant: the goal of ghost and hints skips them, no visit begins on one, and the foot of a giant does not turn her onto it. Whoever wants one rides to its hill and drops in; a missed one comes back after 89 s.

**4. Landmarks**, in metres, each with the reef that belongs to it.

|name|middle|radius|height|reef|outline|sand with fire|
|---|---|---|---|---|---|---|
|Gull Island|1761, 238|124|60|2|high, green, one steep side|1761, 108|
|The Eye|1170, 1511|26|24|3|rock with a hole, 14 x 11|none|
|The Sisters|2405, 1950|41|22, 13, 6|4|three stacks leaning together|none|
|Old Lamp|910, 534|29|28|5|lighthouse on bare rock|none|
|Palm Cay|1830, 948|74|13|6|low sand, palms, jetty, boats|1830, 873|
|Long Head|439, 1067|148 x 124|44|7|long headland, steep to the sea|507, 1063|

Every fire island: a point on one flank, a rip on the other, 50 m of sand on the sheltered -z side. Palm Cay's jetty: 44 m long, 2.2 wide, deck 1.1 up, a post every 4 m, `#8A5A34`, two boats at its end; the board meets it as `[1792, 868, 1.5, 0, 22]` in `rocks`, and as wood: like the sand of the cay, which is low and pale all round, it turns her along itself and fells nobody (`riding.md`, rule 11).

**5. Rips.** Paths run out to sea, 24 m wide, 6 m soft edges, fading over the last 20 m; past 2496 they cross the seam. Whoever belongs to a rip (`riding.md`, rule 11) is also drawn toward its middle, 3% of its pull for every metre beside it (`rip.in`): without that she slides out at a bend.

|beside|path|
|---|---|
|Gull Island|1831, 23 > 1941, 218 > 1856, 568|
|Palm Cay|1910, 808 > 1970, 948 > 1950, 1238|
|Long Head|614, 1007 > 644, 1127 > 644, 1367|
|Doorstep|827, 1456 > 564, 1720|
|Long Table|2441, 2197 > 2768, 2518|
|Kettle|1372, 2053 > 1123, 2296|
|Paper Wall|1005, 747 > 1328, 1060|
|Teaspoon|2474, 273 > 2305, 460|

*Carry:* the water runs 3.5 m/s along the path. While her nose is within 60° of it, her floor speed rises from 5.5 to 9.5 at 3.2 m/s², and with hands off the nose follows it: 13 m/s over the ground 2 s after she turns into it at 5.5 m/s, 4 s from sitting. Turning off ends it.
*Look:* `deep * .66`, at night `* .48`; ripples `* .22` inside, `* 1.7` along the edges; hardly a glint; a broken line of foam on both edges and a raft of weed now and then, drifting out. At least a fifth darker than the water beside it, from an eye 2 to 5 m up, out to 80 m, at noon, at gold and in moonlight.

**6. Bells** ring where a rip ends, struck by every line of swell, heard to 520 m: E5 at 246, 42; D5 at 1882, 588; B5 at 1976, 1258; F#5 at 670, 1387; A5 at 590, 1740.

**7. From wave to wave.** Every edge ends with a tip or landmark 150 to 430 m ahead: within 75° of her course, 60 m back to sea at most. Rights hand her on toward the beach and +x, lefts toward -x. The first visit starts at 504, 1620, on 1 going right, on a line of 1.1 with the tall line right behind it; it ends beside a rip, The Eye 397 m ahead, 3 breaking round it.

**8. Reading the sea.** The gliding lens, 4.6 m up, sees over the swell.

| |day|gold (hour 17), low lens|night|
|---|---|---|---|
|reef|pale water from 250 m (fades 120 to 320 m), terns over it|terns until 18:30, and a lip lit from behind, `#48DCB0`; the water over it is a little lighter than the deep|the white water of each break, moonlit, every 15 s; close up a rim of `#2FB4FF` where it was just stirred|
|rip|dark, smooth, foam on both edges, weed|a gap in the glints|a gap in the moon's glitter, a bell|
|landmark|outline and colour to 1000 m|dark outline on `#FFB040`|Old Lamp's beam, 9 s a turn|
|sand|smoke, 78 m tall|smoke, lit from below|fire `#FF9A4A`, windows `#FFB85C`|

Over the bed the water is 1.8 times as bright as beside it at noon, a few steps of lightness under a low sun, nothing at night: it shows a reef to a stranger by day only. Under a sun of 15° the hint speaks of the white water instead. White water stands 2.2 to 2.7 times as bright as the sea beside it at every hour.

## Formulas
1. Curl, t seconds after the tip: `x = tip.x ± sum(seconds * speed)`, `z = tip.z - 7 t`.
2. Wait at p: the smallest t with `|P(t) - p| <= 8.5 t + 6`, P 14 m ahead of any curl, 8 s before its edge ends. It is `World.meet`; on the straight way the ground lies 3 m under the water everywhere, or as deep as where she is (looked at every 20 m). 8.5 is her speed down the swell, the best case; at the 6.4 she makes along a line the median is 15.5 s. *The next wave* (`World.next`), for the board, the hint **near** and whoever looks for one: the same, but only waves whose crest has not passed her yet, never a giant, within 30 s (the hint asks for 12 s, after 30 s without a ride for 45). From the end of a ride there is nearly always one within 17 s, but 113 to 173° off her nose: she has just ridden toward the beach.
3. Room: while two waves break on one line, their curls stay 85 m apart, and as far from the still end of a one-sided reef. Four edges run into the foam at such an end in their last 13 s: Thimble L at Lamplighter, Milk Run at Paper Wall, Glass House R at Low Door, Old Rope at Salt Road. Foam of an earlier wave in her way stands .35 tall at most; it lives until 196 m past the end of its edge, and beside the still end of a one-sided reef it never thins out before that.
4. Quiet water: the swell left by islands (`Ground.tall`) is .35 or more at every curl, from 1 s after its tip to 3 s before its edge ends.
5. Lean: a reef out to sea of a tip bends the line. Where `delay` falls by .2 per metre ahead of her, a wave under .8 needs curl speeds of 8.5 or less (26), or she drops off the back.

6. Size at the curl: an ordinary reef `section * (1 + swing * (tall - 1)) * (.94 to 1.06)`, a giant `section * (.97 to 1.02)`. A face in metres is 5.6 to 5.9 times that size. Example: The Shoulder's third section, 2.1, swing .3, on the tall line 1.5: `2.1 * 1.15 = 2.42`.
7. Beside a giant the swell lies down: `* (1 - S(1.15, 2.1, over))`, `over` = the giant's size less 1 at that x on the line before or after. The end where it does not run: `size = lerp(min(1, size), size, 1 - S(60, 190, metres already broken))`.
8. Silence: an edge of an ordinary reef does not break if anywhere along it a giant's real height is over .7 on the same line or over 2.3 on a line beside it, or if it comes within 70 m of the giant's lane.

## Edge Cases
- Hands off in a giant's lane: sitting, it goes by under her. Gliding, a shoulder can carry her along: 2 of 20 tries, without a fall.
- A set is 6 lines and the sea 24 lines around: no seam.
- An ordinary wave on a giant's shoulder counts for her only if it is at least .6 of the giant.
- The longest waits, 25 to 32 s at 8.5 m/s (1 spot in 130), lie just behind an island or a wide reef. Nothing is conjured there: she pumps the swell toward a bell or a fire.
- Off the square: the nearest copy of every place counts.
- One line breaks on two reefs: she may ride from one onto the next.
- A wave behind an island lies down, on purpose: Old Lamp ends Thimble's left at 22 s.

## Dependencies
`src/sea/` (ADR-0002, 0003), `data/sea.json`; riding (floor speed), beach (sand, the way back), clock (tube rule), art bible 5 and 7, sound bible 6.

## Tuning Knobs
|name|value|safe range|what it does|
|---|---|---|---|
|tip x, z|table|± 10 m|more: run checks 1 to 6 again|
|section seconds|table|± 2|length; adds curls, eats room|
|curl speed|7.7 to 12|7.5 to 12|hollow parts 9.5 or more; the section before a tube 8.3 or more|
|`rip.speed`|3.5 m/s|2.5 to 4.5|pull of the water|
|rip floor|9.5 m/s|8 to 10.5|ground speed 12 to 14|
|`rip.wide`|24 m|20 to 32|how easy to stay in|
|room|85 m|70 to 120|open face where two waves meet|
|ahead|150 to 430 m|120 to 450|the gap between rides|
|`set`|3a|tall 1.4 to 1.6, others .7 to 1.1|how uneven the swell is; exactly one value may reach `deep`|
|`swing`|.3 or .6|0 to .7|how much a reef follows the set|
|giant sizes|3.7 to 4|3.7 to 4.05|under 3.7 the face falls below three times the first release's highest, 7.1 m|

## Acceptance Criteria
1. 1,500 random spots and times: median 13 s or less, 98.5% within 27 s, none over 36 s. The ghost from 180 random spots: median 20 s or less, 65% within 25 s, 90% within 45 s.
2. The ghost, three seeds an edge: median ride 85% of the written seconds or more, on all 45 ordinary ones.
3. Rule 7 and Formulas 3 and 4 hold for all 45 ordinary edges.
4. No curl within 50 m of an island; none reaches sand.
5. Five starts in each rip, steering along the path: 12 m/s over the ground within 2 s from 5.5 m/s, within 5 s from sitting; at 4 s a median of 12 to 14; 95% come out at its top. No white water on a path taller than .4.
6. Put to sea again off each beach the ghost, and somebody who touches nothing, are on a wave within 18 s.
7. From any water a landmark stands within 850 m, a fire within 1250 m.
8. In any set the ordinary faces measure 3.3 to 16 m, at least a tenth of them under 5 and a tenth over 10; each giant breaks once a set and stands over 21.3 m.
9. In a whole set less than 15 s of ordinary breaking is pressed flat by a giant.
10. The ghost rides each giant from tip to end without a fall. Hands off, gliding in a giant's lane for 100 s: carried 8 s or more in at most 3 of 20 tries, never felled.
11. Pictures by day, gold and night: a stranger points at the next wave in 5 s.
