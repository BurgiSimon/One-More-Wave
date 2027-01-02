# Findings of release 1, and what became of them

> Found on the frozen build d89b367 by five AI testers and a performance analyst, sorted by a QA lead, and each S2 and S3 tried again by a sceptic: all of them held. Reports: `playtests/2026-12-30-*.md`, `performance-release-1.md`.
> 0 S1, 7 S2, 21 S3, 7 S4. S1: cannot play on. S2: a promise of the game is broken or most players stumble. S3: visible, stops nobody. S4: polish.

| Id | Severity | Finding | Outcome |
|---|---|---|---|
| QA-01 | S2 | After a wave lets go, the picture swings round and shows her from the front, up to 151 degrees off her course | **Repaired**, 3aadd66. Hands off she keeps the picture behind her (151° before, 57° at most now). Whoever spins wildly can still see her from the front for a moment |
| QA-02 | S2 | The picture loses her on jumps, pick-ups and steep drops, worst with the phone upright | **Repaired**, 3aadd66. Out of the picture 0.00 s a minute, lying and upright, 30 minutes of the ghost and 24 of clumsy hands |
| QA-03 | S2 | "One is standing up ahead of you" does not lead to a wave: about half of those who follow it meet none within 50 s | **Better**, fe69530. The board turns to the next wave, waves draw her in from behind, the hint says which way to face and is renewed. Search of a rider who does not know the sea: middle 36 to 20 s, 90 of 100 from 134 to 59 s |
| QA-04 | S2 | Nothing tells a new player that landing on a beach ends the day | **Repaired**, 4c954ba. The sand is spoken of 0.6 to 1.2 s after a fire is seen for the first time, and once more after sunset with the direction |
| QA-05 | S2 | The hint names a dark lane and pale water that cannot be seen | **Repaired**, 44f9492, 9004f1b. The rip is a dark smooth lane between two broken lines of foam: 0.53 to 0.63 of the brightness beside it (0.94 to 1.09 before), at night 0.40 to 0.62. Over a reef the water is lighter than the deep under a low sun too |
| QA-06 | S2 | With "Low: Press", a second press on Down or S in the air does not stand her up | **Repaired**, be25b45. The press that ends low stands her up on every key, the next one flips (decision 57) |
| QA-07 | S2 | Palm Cay looks like sand all round, but nearly all of its shore throws her off like rock | **Repaired**, 5fafe2d. One rule says what is sand, for the picture and for the board. 16 directions round Palm Cay: 14 falls before, none now, nobody gets stuck |
| QA-08 | S3 | Left hand alone cannot move a slider in the menu | **Repaired**, be25b45. W, A, S, D and her own keys go through the menu |
| QA-09 | S3 | Foam hills and wave backs stand between the lens and her, with facets like folded paper | **Better**, 3aadd66 and e6f8c54. The eye looks over white water; lumps are round and as large as the mesh can carry. Water before her 0.1 to 0.2 s a minute |
| QA-10 | S3 | Steering up into the thrown lip, she rides upside down on the ceiling for about 3 s instead of the soft fall | **Repaired**, 5efe2d7. She slides off the roof: head down for 1.2 s at most, 5 s before. Whoever goes on steering up falls softly |
| QA-11 | S3 | Heading straight out to sea without pumping, she is held in the white water of big breaks for minutes | **Repaired**, 5efe2d7. 150 m out through white water, hands off, worst of eight starts: Gull 37 s, The Sisters 40 s (never before) |
| QA-12 | S3 | Lip, splash and the falls of giants break into flat sheets, straight cuts and holes | **Better**, 335bb14, 62bc2c2, 64d579e. The lens goes through the lip between threads of water; cones, panes and cut mist are gone. Left: coming back out through the sheet one or two pictures show broad green bands |
| QA-13 | S3 | Hints come late, stay when their moment is over, or speak at the wrong one | **Repaired**, 4c954ba. Hints fade when their moment is over: wrong 26% of the time before, 6% now. "None begins wrong" stood here and was too good: the last round counted 5 of 400, the three that named a wrong direction gone after 1.3 s |
| QA-14 | S3 | Place names stay after the place has left the picture, lie under the menu mark, and can be dark on dark | **Repaired**, 4c954ba |
| QA-15 | S3 | With keys, hints and captions lie over her and the board | **Repaired**, 4c954ba. Words over her 65% of the time before, 1% now |
| QA-16 | S3 | "Touch the top right corner" is shown while the mark in that corner is hidden | **Repaired**, 4c954ba |
| QA-17 | S3 | Holding Enter on a menu row flips the setting about 30 times a second and saves each one | **Repaired**, be25b45. A held Enter answers once |
| QA-18 | S3 | On phones, menu rows react only on their words, Back is far from the thumb, and pages lying down do not show that they go on | **Repaired**, 4c954ba |
| QA-19 | S3 | The lens goes into or behind rock | **Repaired**, 3aadd66. The eye goes round rock; it still touched it for 0.4 s in 12 minutes of running into islands |
| QA-20 | S3 | After a fall beside land, the picture dives and shows the island as a hollow slab with sky below | **Repaired**, bfe054c, 9b76508, 00d6e77. Under water there is water in every direction, land goes down to 24 m, and the picture clears like a wet lens as the eye comes up |
| QA-21 | S3 | She sails through buoys and moored boats | **Repaired**, 5fafe2d. Buoys and boats push her aside, the bell rings, the boat rocks: 15 of 15 passes, no fall |
| QA-22 | S3 | The drawn water cuts through the board and, at take-off, through her body | **Repaired**, a892945 and round 1. The crest stands back from her before she leaves it. Points of her body inside the drawn water: 0 in 6 000 pictures of take-offs (44 before) |
| QA-23 | S3 | Seen from behind, the crest carries a hard dark stripe | **Repaired**, e6f8c54 |
| QA-24 | S3 | Water's edge: a flat white collar round rocks, and a cut-out bowl with foam spikes on beaches | **Repaired**, 9b76508. Foam at rock and sand follows the swell and drains. The light path of a fire is made of small glints; in small windows a few still look like short lines |
| QA-25 | S3 | In small or lying windows the buttons under the print cover her and the fire | **Repaired**, 361e7d2 and round 1. In every lying window the buttons stand on the sand left of her. Left: in an exactly square window the print is partly over her. Upright it covers her and the fire, as designed (beach-and-print.md, rule 4) |
| QA-26 | S3 | JavaScript takes 7.0 ms a picture on a wave; the budget is 5 | **Repaired**, 089860d. 4.0 ms on a wave, 3.6 on a giant, 3.1 on a phone page, with the same numbers to the last bit |
| QA-27 | S3 | 2.1 to 2.2 MB of garbage a picture; the budget is 200 KB, and the project's own probe reports 172 KB | **Repaired**, 089860d. 87 to 103 KB a picture; the probe now measures the whole page and fails above 200 |
| QA-28 | S3 | The speed governor lowers the picture for nothing on 30 and 50 Hz screens and reacts late in tubes | **Repaired**, 3d70304. The governor learns the beat of the screen; at 30, 48, 50 and 120 Hz it no longer moves, in a tube it helps after 0.4 s (2.7 before) |
| QA-29 | S4 | "Surf" and "Music" at 0 take 0.25 to 0.5 s to fall silent; 0.1 s is promised | **Repaired**, 06e475c. 60 dB down and more after 0.1 s, without a click |
| QA-30 | S4 | Lean "Quick" has almost no effect while she is low | **Repaired**, d141630. Soft 0.75, Quick 1.2 of the turn at every speed, standing and low |
| QA-31 | S4 | Turning the phone during a ride gives an orange picture, and steering returns only after lifting the thumb | **Repaired**, 3aadd66 (picture) and 4c954ba (thumb) |
| QA-32 | S4 | Small words and missing answers in the menu, title and print | **Better**, 361e7d2, be25b45 and round 1. "Hear the hints again" answers; words on the print are 14 px and more on a phone. Left: 12 to 13 px when less than 360 px of height can be seen |
| QA-33 | S4 | Small faults on boats, huts, lighthouse, rider and pelican | **Better**, 9b76508, bf45825. Hull, waterline, steps, ladder, beam and the shoal of light. The pelican keeps 8 m. Not looked into: shorts that show through the shirt in one picture |
| QA-34 | S4 | Small faults on far waves and behind giants | **Better**, 64d579e, 5efe2d7 and round 1. Behind a giant she is held 4.3 s at most (7.9 before). Left: on a giant the closing end of the thrown sheet can still be made out |
| QA-35 | S4 | Smaller speed items | **Repaired**, 5dc9818, 3d70304, fa969ec. First picture of the one-file page after 0.2 to 0.4 s; on the sand at most 45 000 triangles, on a phone 29 500 (51 000 and 42 000 before islands and veils outside the picture were left out, 0de457a); phones read the water with less effort. Left: nineteen texture reads for a pixel of water, trying fewer brought nothing |

## What nobody tested

As of round 1. Later rounds tried Fish and Log, the first contact with giants, "Hold this light", long and second visits, the start after "One more wave" and, in numbers only, the governor at 30 to 54 Hz. Still open at release: real devices and a real graphics card, sound by ear, a real pad, Safari and Firefox, a real screen reader, people. All testers were AI agents and scripts in Chromium with software drawing; the only person whose play is written down is the owner (`playtests/2026-12-30-owner-first-play.md`, an early build).

- Real devices: frame rate, heat, battery and time to the first picture on a real phone and an ordinary laptop. Everything so far ran on a software renderer or as node sums.
- Sound by ear: nobody has listened to the surf, the tube, the music, the bells of the rips or the mix at low volume. The QA plan itself says a human must do it.
- A real gamepad: riding, flips, menus and hints with a pad, and unplugging it in the middle of a ride.
- Real touch on iOS Safari and Android Chrome: browser bars, the notch, the edge-swipe back, sound that starts only inside a touch, two fingers. Also Safari and Firefox on a desktop.
- The other two boards, Fish and Log: do they ride, pump and fall as promised, and is the lens right for them?
- "Hold this light": does the evening really stand still, also over a landing, a print and a second visit?
- A second visit and long sessions: hints that must not come again, a full shelf, memory over an hour, many landings in a row.
- A real screen reader and full play by captions only: menu, print page and the words during a ride were only read from the page's structure.
- The start after "One more wave" from each of the three beaches: does the promised wave come within 18 s for a hand that does nothing or steers badly?
- First contact with a giant for an ordinary player: is it announced, can it be avoided, and what do lens, lip and fall look like there? Only a few seconds were seen by chance.
- The proposed lens repair of QA-01 on long cutbacks: in my scratch copy it kept the picture off the wave longer while the ghost rode, so it needs its own test before it goes in.
- The speed governor on a real screen that is not 60 Hz (30, 48, 50, 120 Hz) and with a phone's battery saver; so far only simulated.
- People: nobody but scripts and agents played this build. How it feels, and whether a newcomer finds the beach, is open.

## Second round

> Six AI testers on the frozen build 5ade692: two went through every finding above again, one played it as a newcomer, one rode boards and giants, one the shores, one a long visit. A sceptic then tried to refute what they found. Reports: `playtests/2026-12-31-*.md`.
> Of the findings above none had come back: each was gone or better. New: 0 S1, 1 S2, 12 S3, 20 S4. A = regression A, B = regression B, N = newcomer, G = giants and boards, S = shores, L = long visit. "Wanted" is what a design document asks for; the sceptic read it there.

| Id | Severity | Finding | Outcome |
|---|---|---|---|
| G1, B1 | S2 | The eye loses her behind the wave | **Repaired** but for rare moments, a19ddb8, 0172857 (decision 73). 135 rides on giants the eye was not tuned on: hidden longer than 0.3 s 51 times before, 3 now, lying; 52 and 3 upright; the longest 3.0 and 0.55 s. Calm lens: 53 and 4 lying, 67 and 12 upright, the longest 2.55 and 0.8 s. What is left needs wild hands under a closing roof |
| A2 | S3 | Warm light on a big wave ends at a hard straight line | **Repaired**, 14cc506. The light runs out along the wave over metres; how the wave carries her did not change by a bit |
| A3 | S3 | The fallen lip stands as a white slab with a straight edge | **Left**, with a reason (decision 81): the edge is the outline of the sheet of water itself. The eye stands there less often since a19ddb8 |
| S2, B7 | S3 | The sea ends on sand or clear water in a hard cut line | **Repaired**, bfc63b1 (decision 77). The last 13 cm of water thin out unevenly |
| S3, B2, S8 | S3 | Boulders hang on the rock, she stands among them, no wet line at their foot | **Repaired**, b527b8f. Every stone, trunk and boat lies on the ground as it is drawn; a test looks at all of them on all six islands |
| S1 | S3 | The board runs under the sand, and at Long Sand through the foot of the cliff | **Repaired**, 46c9558. Of 443 fast rides along the beaches 60 went under the ground before, 1 now, for 0.03 s; none goes into the rock (5 before) |
| N2 | S3 | Close to a beach the board turns away from the sand | **Better**, 2586f26 (decision 75). The sceptic could not repeat it as told, but from 80 to 150 m a rider who only pushes was turned away in 22% of the tries, now in 11 to 13%, and lands in the end |
| N3 | S3 | "Turn left / right. The next one comes from there" goes out of date | **Repaired**, 374a99f. "Turn left" was untrue for 91 of 166 s before, for 9 of 42 s now: it stands until it can be read |
| L2, B4 | S3 | An old hint comes back after "One more wave" | **Repaired**, 374a99f. A word that stood at the landing is gone after the beach |
| L1 | S3 | "Just watch" gets stuck between two neighbouring reefs | **Repaired**, 66498e4 (decision 79). The longest row on one or two reefs: 8 rides before, 4 then, 5 in the last round, which is the limit |
| L3 | S3 | The shelf loses the chosen print when the window changes size | **Repaired**, 079c999. The chosen print stays in the middle through every change of size |
| S5 | S3 | The camp shows a trunk the beach does not have | **Repaired**, 2647dd3 (decision 80) |
| B3 | S3 | The eye enters the rock when she steers on into it | Written down, not repaired: the eye touches rock only while she steers on into it, 0.4 s in 12 minutes of doing so on purpose (rest of QA-19) |
| A1 | S4 | The tube hint speaks to somebody who has left the wave | **Repaired**, 374a99f. The hint about the tube begins only beside the curl and goes when she leaves the wave |
| A4 | S4 | With Space held, the tube's roof never gives the soft fall | Wanted: whoever holds low ducks any lip and is safe until she lets go (riding.md rule 10). The moment in which she is hidden belongs to G1 |
| A5 | S4 | The next-wave hint often leads to nothing for who never pumps | Known: the long tail of riding.md criterion 14 and decision 68. Without pushing, 47% had no ride within 50 s, 70% before this release |
| A6 | S4 | With wild hands the lens stays over 90 degrees off her course | Wanted: the picture changes sides only when she really goes the other way. About 1% of the time with wild hands |
| A7, B8 | S4 | Words touch the board or the hat | **Repaired**, 4aa0211. Words over her or her board for 4.6% of their time at 640x360 before, 0 now |
| B5, S15 | S4 | In a fall and on coming up she is seen twice for a moment | Wanted: the wet lens of decision 72, 0.06 to 0.15 s |
| B6 | S4 | Her wake across white water is a dotted line | **Repaired**, b89c14e |
| B9 | S4 | Upright, in a jump, hand and board are cut by the right edge | **Better**, d8fa852. An end of the board is cut in 4% of the time in the air, 16% before |
| B10 | S4 | Blue glow at night as rows of even beads | **Repaired**, 53f3eb9 |
| G2 | S4 | With a giant ahead the hints point elsewhere | Wanted: the hint never sends anybody onto a giant (decision 54). The part where words were stale belongs to N3 |
| G3 | S4 | The spin hint appears on a giant long after the last hop | **Repaired**, 374a99f, 59cf044. The word about turning in the air comes 1 to 4 s after a flight or not at all |
| G4 | S4 | The glow behind the board begins with a straight edge | **Repaired**, 9571795 |
| G5 | S4 | Straight seams in the noon clouds | **Repaired**, 754464a |
| N1 | S4 | A surfer who has stopped is never picked up by a wave | Wanted, but now it is said (decision 74), 374a99f: 68 of 71 who did what the hint says were riding within 25 s |
| N4 | S4 | "A fire waits ahead of you" with no fire in sight | Wanted: the hint names the way to the nearest fire, however far it is |
| N5 | S4 | Without steering every ride is the same short wave | Wanted: hands off the board comes round to the next wave, and that is the same reef (riding.md rule 8) |
| N6 | S4 | "See the sun?" with no sun in the picture | Wanted: a hint begins with its moment and then keeps its reading time |
| N7 | S4 | "Watch for the hat" reads like a task | **Changed**, 374a99f (decision 76): "Nothing lost. The sea brings you back, hat first." |
| N8 | S4 | The moon rises where the sun went down | Wanted: sun and moon share one bearing (clock-and-light.md rule 5) |
| N9, S10 | S4 | White threads and dots where the sea meets dark rock | **Repaired**, d924e64. Torn foam close by, an even pale line from 50 m on |
| N10 | S4 | She stands in the wave face or foam up to the hat | Wanted: a spilling crest may cover her for a third of a second (decision 64) |
| N11 | S4 | The button "One more wave" touches her back | **Repaired**, d77d57c |
| S4 | S4 | The fire's light ends in a straight line across the sand | **Repaired**, 8f9b6ce |
| S6 | S4 | A smooth dark green patch without leaves at Long Sand | **Repaired**, 8f9b6ce |
| S7 | S4 | The nets at Long Sand are solid boards from afar, then jump to a mesh | **Repaired**, 8f9b6ce |
| S9 | S4 | The jetty's posts are cut flat on the water, its land end hangs in the air | **Repaired**, 8f9b6ce, but the posts have no mirror image in the water |
| S11 | S4 | The fire seen from the sea is a bare flame | **Repaired**, 8f9b6ce |
| S12 | S4 | The sand changes colour between beach and camp | **Repaired**, 7355d67. One colour for the beach and the camp |
| S13 | S4 | A palm's shadow on Long Sand's cliff is a hard dark feather | **Repaired**, 8f9b6ce. A palm's shadow fades on a steep wall |
| S14 | S4 | The name "Palm Cay" is dark on dark leaves, then turns white | **Repaired**, 3c3d7f1. 5 of 9 passes changed colour before; now one choice stands as long as the name |
| L4 | S4 | A wave ridden straight to the shore leaves no print and no word why | Wanted: a ride counts from 3 s and 25 m on, and a day without one gives no print (beach-and-print.md rule 5) |
| L5 | S4 | The title's name is cut by the edge after the phone is turned | **Repaired**, aa6c660 |
| L6 | S4 | Captions repeat "A wave breaks ..." all the time | **Repaired**, 92f8ebc. About 90 an hour in "Just watch", 270 before |

## Third round

> Four AI testers on the joined build 9ec05d6, which has been live since 97c44d0: one watched what the eye does, one looked at pictures, one read the words and went the ways to the fires, one played it as a newcomer. A sceptic then tried to refute them. Reports: `playtests/2026-12-31-{eye-3,pictures-3,words-ways-3,newcomer-3}.md`.
> Result: 0 S1, 0 S2; "this build may be released, and it is better than the live one". Of 20 earlier findings about pictures 16 were gone and 4 better, of 17 about words and ways 14 gone and 3 better. What was left is below. Each repair was made in a copy of its own, and a second AI then tried to break it with seeds, places and windows the first had not used.

| Severity | Finding | Outcome |
|---|---|---|
| S3, new | Upright with the calm lens the eye hangs above her at Barn Door, for up to 14 s | **Repaired**, ca32ceb. The longest time 2.2 s (before all these repairs 2.0) |
| S3, new | Past the tip of Gull Sand one sees the sky through the sea | **Repaired**, 69e9809, 6c7c2c3. Points of sky in 36 pictures from chosen and unchosen sides: 507 before, 2 now |
| S3, new | In the deep tube of the giants the way out leaves the picture for 2 to 5 s | **Better**, 4700a5a (decision 82). Riding low, hands off, high or close to the curl it is never away for longer than 0.5 s. Left: upright, when she climbs the wall out of the tube, up to 5 s. The cause was deeper than thought: every point of a wave is also thrown along the wave, by metres on a giant, and neither the eye nor the measure knew it. The times hidden told in the second round are therefore too small; decision 82 has them measured anew |
| S3 | The eye sinks behind white water for a moment | **Left**. Three ways were tried, each hid her more on giants. Much rarer than before the second round. For a few pictures the eye can also dip under the drawn lumps, with sky below the foam: in 23 minutes of scripted riding 6 moments, 0.4 s in all, on a lying screen, and 18 moments, 1.2 s, on an upright one. A higher guard over the foam made 21 of these 24, the best of six ways 17, with 0.5 s in all instead of 1.6 (on other rides 11 of 16, with 0.6 s instead of 0.9): too little for a new rule |
| S3 | Upright she is cut by the edge of the picture | **Left**: 0.04 s a minute on giants, 0.2 to 0.4 on ordinary waves |
| S3 | One sitting surfer in four hears nothing while swells pass | **Repaired**, 25dd144. A new hint after 40 s, where a wave is within reach. Of 143 who sat 15 still hear nothing; for 12 of them no swell passed |
| S3 | Rock beside a beach turns her away with short thumb drags | **Left**: 29 of 30 land (26 before). At Palm Cay, 50 to 70 degrees to one side of straight in, whoever leans at the sand all the time is led round the island: 13 of 18 were not ashore after a minute. The cure would take the steering out of the player's hand |
| S4, new | The calm lens makes twice as many quick moves as before | **Repaired**, 43f7638. 1.0 and 0.7 a minute on giants, lying and upright (1.8 and 1.2 before) |
| S4, new | The water's edge is a stair of dots that stand still on the screen | **Repaired**, 0503c39 |
| S4 | "Save this print" has a contrast of 4.2 : 1 at noon, 4.5 is promised | **Repaired**, 3cd98cd. 4.9 to 5.1 |
| S4 | Foam on rock is out of focus from less than 5 m | **Repaired**, 4a2d478 |
| S4 | The line about the keys is cut in low windows, captions lie over a hint in narrow ones, a hint is cut for a moment after the window was turned | **Repaired**, 5a3c33e, b829583. Nothing cut or covered in 25 window sizes and 36 turnings |
| S4 | Some words are gone too soon to read | **Repaired** where they were still true, df4596e, and for the names of places, 12e3d27: 4 of 5 stood too short, 1 of 11 now. What goes early now has become untrue, and its first sentence could be read |
| S4 | Words come close to the board at 400 x 225 | **Better**, b829583: in windows that small they stand at the top |
| S4 | At Long Head, upright, a wave or the rock covers letters of the title | Not sure: seen once, not repeated |
| S4, found on fd492ba | A hint, and the rider of "Just watch", can point through an island: the straight way to the next wave crosses land from 6 of 1,500 random places. North of Long Head a bot that follows pushed against the cliff for 150 s | **Repaired**, 1912368. The search for the next wave leaves out what lies behind land and takes the next best; "Just watch" also turns away from shallow ground. 0 of 2,940 places, and none of 126 starts beside beaches and islands went over land (6 before) |
| S4, new | Under water, during a fall, a dark wedge with stair edges or a straight-cut end of the lip stands in the foam for a moment | **Repaired**, 5c10c68. Two holes cut into the sheet on purpose, seen from the wrong side: the fingers of the lip's edge, now cut only for an eye in the air, and the threads in which the sheet parts before the lens, which now run out to points, also only for an eye under water: in the air that hid more of her. In one fall at each of seven reefs the edge had such a hole in seven (up to 1.7% of the picture) and the parting a cut end in six; now in none. Before and after: `production/qa/evidence/water-under-fall.jpg` |
| refuted | A wave turns the board away from the fire; "The next one comes from there" against the picture; "Here comes a wave" in foam, and without a direction; words about a wave on flat water; the moon where the sun went down; an empty sky after landing; the straight piece of a fallen lip | Wanted, or known and decided: decisions 16, 54, 74, 75, 78, 81, and N5, N6, N8 above |

Found while joining: the repair of the hole asked the next point of the screen where the water ends. A graphics card reads a picture between two cells in 256 steps only, and with that imitated the edge broke into flickering blocks for an eye 1.3 m above the water. It asks the picture of the shore itself now (6c7c2c3), and the blocks are gone in the same pictures. No real graphics card was there to look at it.

## Audit of the release

> Six AI auditors held every story, every document and every promise of the README, the changelog and the brief against the build fd492ba; a sceptic for each lane tried to refute what they found. 87 findings: 0 S1, 0 S2, 3 S3, 16 S4, and 68 places where a paper was behind the game. The sceptics refuted none as a whole and narrowed a dozen. The flicker was found a little later, while the check for it was being read. Repairs were made in four copies, and a second AI then tried to break each with other places and seeds.

| Severity | Finding | Outcome |
|---|---|---|
| **S2, in every build up to fd492ba** | White foam flickers right before the lens: in every bright tube that was tried more than three times a second over 27 to 39% of the picture with the lively lens (16 to 21% with the calm one; limit 25), 29% beside high white water, 67% for a moment when a tube comes down on her | **Repaired**, bd0b255, 0b293d4, decisions 85 and 86. Now 4 to 12% lying, 3 to 14% upright, once 22% there with restless hands on white water. The check had missed it: its scene called "tube" was never in one. It refuses a scene now that does not show what it is meant to |
| S3 | Hands off, a rip does not carry her out: 10 of 64 starts reach its end | **Repaired**, 611e31f: 126 of 128, and 80 of 80 with the second AI's starts. Price: who taps left and right near a rip and never gets low waits 46 s for a wave instead of 40 |
| S3 | A later visit can begin on a giant | **Repaired**, ed2a620: 0 of 297 and 0 of 160 (10 and 17 before) |
| S3 | "Just watch" rides over the sand of a beach and through an island | **Repaired**, 614967b: 0 of 126 and 0 of 84 starts (6 and 16 before) |
| S4 | A phone draws up to 50,000 triangles where 40,000 are allowed | **Repaired**, 1815672, 0de457a, 4902481: 34,600 upright, 38,700 on its side; once in 1,400 pictures 40,400 |
| S4 | "How to ride" gives a key for the grab that flips her, and leaves out two flip keys; the shelf promises a print for every day | **Repaired**, 11c6234 |
| S4 | A shared link shows no picture; without JavaScript the first page waits for ever; publishing did not open the folder it publishes; `npm run dev` served another port than the tools open; too old Node versions were allowed; tools nobody used | **Repaired**, 503ebfc to 242c7a3 |
| S4 | For a few pictures the eye dips under the drawn lumps of the foam | **Left**, see the third round |
| papers | 68 numbers and sentences behind the game: stories, design papers, traceability, security and speed reports, brief | **Corrected**, 358665b to eeb94f0 and with the repairs |
| open, the owner's word | The game has no licence of its own, so nobody else may use its code. Messages of the owner are quoted in the papers and commits carry links to the working sessions: both are public | Written down. Quotes can be reworded on request |

## The release candidate

> Five AI testers went through the frozen c41649e, the build meant to be 2.1.0: one ran the smoke test, one searched for flicker, one played two whole visits, one took the evidence pictures, one repeated old findings. Reports: `smoke-release-1.md`, `playtests/2027-01-01-visit.md`.

| Severity | Finding | Outcome |
|---|---|---|
| **S1, in every build up to c41649e** | White water still flashes more than three times a second over 27 to 62% of the picture (limit 25), in places the check did not know: restless hands at Kettle, Button, The Shoulder, Keyhole and Organ Pipes, and in the tubes and under the lips of Old Mountain, The Attic, Cathedral and Thunderhead, there worst with the calm lens. 24 of 66 films. The repair of decision 85 was true for the scenes it was measured on and for no others | **Repaired** by rule and no longer place by place, a943c6a and c4af9a2, decisions 88 and 89: the finished picture passes a brake. The same films and 76 more on the finished game, 142 in all, 40 of them of scenes never filmed before, counted in four ways: none over the limit, 4.3% at most |
| S2 | The bar we name, WCAG 2.3.1, also asks about small parts of the picture; nobody had counted those. In a part a third as wide and high, the first brake still left 76% flashing in the worst scene | **Repaired**, c4af9a2: 23% at most in the 142 films, counted by the probe from now on |
| S3, **open** | Read by the letter, WCAG counts the flashes that come **together** over a quarter of a small part, wherever in it they are. Counted so, the live game up to c41649e flashed up to 9 times a second in the whole picture and 10 in a small part | **Better, not gone.** The whole picture: 2 a second at most in 142 films (3 are allowed). A small part: 4 instead of 3 in 8 of the 142, for less than a second, in the tube or hard beside white water at Organ Pipes, Glass House, Barn Door and Thunderhead. A brake that is always on did not cure it and made a quiet ride at Glass House worse, so it stays as it is. Nobody who is sensitive to flashing light should trust this game on our word |
| S2, in the live builds of PR 14 and 15 | At many landings the sky is full of blurred blocks for 0.7 s, ghosts of hut and hill that the brake holds back, over up to 54% of the picture (found by the last player, on 2a2e1d0) | **Repaired**, decision 93: the brake rests while the beach leads the eye, and the quick look up is soft like the pan of a camera |
| S3, in the live builds of PR 14 and 15 | The brake shows as grey, misty squares in jumps, in the dark wall of a tube and after falls (found by the same player) | **Repaired**, decision 93: its cells are laid over the picture smoothly. What is left is a soft mist where much flickers, and no edges |
| S3 | A milky patch beside the sun's path on the quiet evening sea: the work of the first brake, seen by its maker | **Repaired**, c4af9a2: it does nothing until an eighth of the picture is restless |
| S3 | Landing from a jump inside the curl, she is moved up onto the top of the lip within one picture, up to 12 m on a giant | **Repaired**, 90941eb: she comes down on the water nearest to her. Landings that moved her over 0.6 m: 30 of 219 before, 1 of 265 now, by 0.7 m |
| S3 | Steered toward the beach within 1.5 s after a wave, the board turns away from the sand | **Repaired**, c2c23f3: 35 of 36 tries from 80 to 150 m off came ashore, 0 before. Price: of 390 starts by hands that did not want to land 22 ended on the sand, 18 before |
| S3 | The light stands behind her for a whole ride, sunset and tube included | **Repaired**, 350a855: with "Just watch" 0 of 159 rides, 8 before. With hands that lean at random it is still so in 14 of 185 |
| S3 | Captions run out of the picture on a touch screen held sideways | **Repaired**, 9419ab7: none cut in 20 windows, 74 of 216 kinds of window before |
| S3 | When a tube comes down on her, three or four see-through copies of her stand in the picture | **Repaired**, d32b52f, decision 91: only blurred light lingers, she stands there once. Price: with the calm lens the whole picture is out of focus for about 0.13 s |
| S3 | White water from the side cuts the drawn board into pieces | **Repaired**, a9f63e6: whole in every picture of the tester's film, and no fins show. Green water still cuts small pieces from the deck in about 9% of the samples, 10.6% before |
| S4 | A reload in the middle of a ride loses that ride, so a day can end without its print | **Repaired**, d78eee2 |
| S4 | Words "Large": the line under a chosen setting runs through the sentence below it | **Repaired**, 887e33d. It did so with ordinary words in some windows too |
| S4 | "The sun stands still now" stays 1.5 s into the next wave | **Repaired**, 26bf34f |
| S4 | On very small windows the title's small line lay on the board, and the words under the print hung over the rim of their button (found by the repairer) | **Repaired**, 3b4f1f8, a83f15c |
| S4 | At Long Sand by night the frame for the nets looks empty | **Repaired**, cb63add: the threads answer to the moon and the fire |
| S4 | In giant tubes a flat blue-grey sheet fills the picture for one or two pictures | **Repaired**, d32b52f: the lingering begins with the first picture of the sheet |
| S4 | A thin dark line on the horizon after coming up from a fall | **Repaired**, e041e59: gone at all four of the seven scenes that showed it |
| S4 | The low sun is lemon yellow instead of amber | **Better, not gone**, eaa87fc and ff9119a, decision 90: light gold that melts into the amber around it, hue 42 to 50 where it was 50 to 60. The glints of its path are still a little lemon, and brighter than the disc |
| S4 | The falling lip of Cathedral: hard dashes beside smooth streaks | **Repaired**, 391ef2c: one waterfall, also at Grandfather and Thunderhead. For moments it can be one plain white wall |
| S4 | Foam near the lens in the tube looks woven | **Repaired**, 311a2a4: streaks one way only |
| S4 | Pale smudges on the dark foot of a far giant | **Repaired**, 66c7be7: mist comes only from water that has broken. One or two faint hazes can still stand before the wall of Cathedral |
| S4 | After a fall pale steps hang in the water beside the foam for half a second, the work of the brake (found by the examiner of the evidence pictures on 2a2e1d0) | **Repaired**, decision 92: under water the brake only dims, it lifts nothing |
| S3 | In the mouth of a tube the edge of the lip looks torn, white and lilac scraps with a notch at the top, and at the left the falling sheet fades before it lands. Three blind judges out of three preferred the old game's tube for it on dad538e; on 30 December they had preferred the new one (found by the fifth comparison, which the new game won by 16 of 21) | **Repaired**, decision 94: the lip closes round the sun with one thin edge and lands in white water, and rings of light run into the mouth. Three fresh judges out of three now prefer the new tube (sixth comparison, 19 of 21, on 1f7eb1c) |
| S4 | The lighthouse's beam has a ruler-straight edge over the sea at night (the player on 2a2e1d0), and the moon a brown dot in its middle (the examiner) | **Repaired**: the beam was cut off in the middle along its whole length, now it is a soft cone; the moon has dark seas of its own |
| S4 | Going up over the lip out of a tube, she is out of the picture for a quarter of a second, under the thrown sheet. Leaving a tube round its wall, the picture is out of focus for 0.35 to 0.5 s | **Left.** The first was so before; the second is the price of decision 91 |
| S4 | The edge of high white water stands in five or six straight steps beside Barn Door, for 2 s, at picture quality 2 (the setting for weaker machines); seen once | **Left** |
| S4 | After a reload on a big wave to the right, the wave stands before the W of the name on the title | **Left.** The name can be read |
| S4 | From far away the falling lip of a giant turns white in hard blotches with a straight edge; once a dark oval patch stood in it | **Left.** Calmer than the dashes before 391ef2c |
| S4 | Small things in single pictures: spray behind the tail as a brown smudge with upright strokes, flat flakes of foam close to the eye, red shorts that cut into the hem of the shirt when she is very low, no ring on the water round buoy and sitting board | **Left.** None stops anybody; each was seen in one or a few of 52 pictures |
| S3, in the live builds from PR 14 to 16 | After "One more wave" grey mist lies on the calm dark water beside her for about a second, over up to a third of the picture, and a pale tail hangs beside the moon (the tester of dad538e) | **Repaired**, decision 93, last part: in the tester's two scenes the brake no longer changes anything |
| S4 | Coming out of a tube a soft dark ghost can stand above her for a moment, and a pale patch in the sky: the brake at work (the same tester, one scene) | **Left.** The price of no flashing; the squares are gone |
| S4 | In the first quick look up after "One more wave" sun or moon is a pale disc under its own blurred streak for 0.15 s | **Left.** The pan of decision 93 |

## The new tube (1f7eb1c, 2 January 2027)

Three judges, a tester of the whole build (pass with warnings, in all three windows) and a tester of the tube in motion looked at the build with the new tube before it went live; all are AI agents. What they found:

| Severity | Finding | Outcome |
|---|---|---|
| S3 | Climbing to the lip inside the tube she and her board sink into the drawn roof for 0.3 s, in 4 of 9 climbs | **Repaired**: where the sheet begins to be drawn further on goes up before her and always past the nose of her board. In nine climbs filmed again, one of them on a giant, she lies whole on the water until the lip hits her; a test runs the sums of the shader |
| S3 | When she turns back in the tube the whole pattern of rings, threads and white water is another from one picture to the next (3 of 3 films) | **Repaired**: the way along the wave is summed up by itself now and has no sign to change; a test holds it |
| S3 | The rings on the floor of the tube have hard corners, like folded paper, for a second or two after going in | **Repaired**: the floor keeps the shape the sea gives it, and only the sheet is drawn further on. The rings bow |
| S3, **in the live build too** | On a giant a white hill rises out of smooth water beside her for a third of a second before the sheet comes down | **Repaired**: on a giant the white water comes up where the sheet hits, when it is nearly down |
| S3, **in the live build too** | Grey scratches on the dark wall of the wave, and her track as a flat cream band with a torn edge: named by all three judges, who chose the new game all the same | **Repaired**, decision 95: a clean wall with a few fine threads, and a track of churned water that opens into lace |
| S4 | At the landing the white patch goes out and a new bank swells up; at Organ Pipes it stands in open water before the lip is down | **Repaired**: the patch becomes the bank while the sheet does the last fifth of its fall. At Organ Pipes the heap still comes about 0.1 s too early |
| S4 | A torn loop with stair steps hangs at the free edge of the lip for 0.3 s when she goes over it on the way out | **Repaired**: one clean line. A notch of a few pixels is left at one place |
| S4 | Just after going in some threads in the sheet bend back like hooks, and a dashed line runs over the foam for 0.15 s | **Left.** The dashed line was not seen again. A dotted dark line across the sheet stands in three pictures of one film (The Shoulder); its cause was not found |
| S4, in the live build too | On the way out a pale grey cloud stands on the dark wall for about a second, where the sun's path was (upright): the brake at work | **Left.** The price of no flashing |
| S3 | A slit of sky opens along the lip, with a loose strip below it: for 0.6 s when a wave closes over her, for up to 0.15 s when she leaves a tube over the lip or the tube ends | **Repaired** at the second attempt. What was cut off the sheet for the fringe of an eye inside, and to hide the torn loop, let the sky through while the eye goes in or out. Now the sheet is whole until the eye is well in. Eight scenes filmed, by day, evening and night, lying and upright: one clean edge; a test holds it |
| S3, in the live build too | When much of the picture flickers on the way into a tube or up to the lip, the brake lays grey cotton wool over wall and sky for about a second, and her red trunks fade | **Left.** It is the price of no flashing |
| S4 | On a giant's wall a few hard white strokes stand alone like scratches; in the evening the lower wall is almost one smooth colour | **Left.** In the vote on foam the judges chose this wall over the older one |
| S4 | At Glass House at noon a bright line with a kink stands in the roof for half a second; pale threads bend like hooks where the sheet falls; small teeth at the lower edge of the white apron | **Left**, small and short |
| S4 | At night the spray that hangs where the sheet lands looks like a grey cloud in the mouth of the tube | **Left.** It is the haze of the landing, drawn as by day |
| S4, in the live build too | At night the brake lays brown patches over the blue wall of a giant's tube for half a second at a time; in the upright window grey mist lies on the dark water when she turns from the sun's path, for 0.8 to 2.4 s; a dark gap of a few pixels at the foot of the lip | **Left.** The price of no flashing, and too small to see |
| S4 | The judges' smaller wishes: a gentle wave on the title, a soft wave under the jump at night, flat white water at the landing in the tube | **Left.** Each judge chose at least one of these pictures all the same |

Not checked by anybody in this round: a real phone or tablet, a real graphics card, Safari, a whole ride in Firefox, sound by ear, a person who is sensitive to flashing light.
