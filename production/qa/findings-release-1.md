# Findings of release 1, and what became of them

> Found on the frozen build d89b367 by five AI testers and a performance analyst, sorted by a QA lead, and each S2 and S3 tried again by a sceptic: all of them held. Reports: `playtests/2026-12-30-*.md`, `performance-release-1.md`.
> 0 S1, 7 S2, 21 S3, 7 S4. S1: cannot play on. S2: a promise of the game is broken or most players stumble. S3: visible, stops nobody. S4: polish.

| Id | Severity | Finding | Outcome |
|---|---|---|---|
| QA-01 | S2 | After a wave lets go, the picture swings round and shows her from the front, up to 151 degrees off her course | **Repaired**, 3aadd66. Hands off she keeps the picture behind her (151° before, 57° at most now). Whoever spins wildly can still see her from the front for a moment |
| QA-02 | S2 | The picture loses her on jumps, pick-ups and steep drops, worst with the phone upright | **Repaired**, 3aadd66. Out of the picture 0.00 s a minute, lying and upright, 30 minutes of the ghost and 24 of clumsy hands |
| QA-03 | S2 | "One is standing up ahead of you" does not lead to a wave: about half of those who follow it meet none within 50 s | **Better**, fe69530. The board turns to the next wave, waves draw her in from behind, the hint says which way to face and is renewed. Search of a rider who does not know the sea: middle 36 to 20 s, 90 of 100 from 134 to 59 s |
| QA-04 | S2 | Nothing tells a new player that landing on a beach ends the day | **Repaired**, 4c954ba. The sand is spoken of 0.6 to 1.2 s after a fire is seen for the first time, and once more after sunset with the direction |
| QA-05 | S2 | The hint names a dark lane and pale water that cannot be seen | **open** |
| QA-06 | S2 | With "Low: Press", a second press on Down or S in the air does not stand her up | **open** |
| QA-07 | S2 | Palm Cay looks like sand all round, but nearly all of its shore throws her off like rock | **open** |
| QA-08 | S3 | Left hand alone cannot move a slider in the menu | **open** |
| QA-09 | S3 | Foam hills and wave backs stand between the lens and her, with facets like folded paper | **Better**, 3aadd66 and e6f8c54. The eye looks over white water; lumps are round and as large as the mesh can carry. Water before her 0.1 to 0.2 s a minute |
| QA-10 | S3 | Steering up into the thrown lip, she rides upside down on the ceiling for about 3 s instead of the soft fall | **open** |
| QA-11 | S3 | Heading straight out to sea without pumping, she is held in the white water of big breaks for minutes | **open** |
| QA-12 | S3 | Lip, splash and the falls of giants break into flat sheets, straight cuts and holes | **open** |
| QA-13 | S3 | Hints come late, stay when their moment is over, or speak at the wrong one | **Repaired**, 4c954ba. Hints fade when their moment is over: wrong 26% of the time before, 6% now, none begins wrong |
| QA-14 | S3 | Place names stay after the place has left the picture, lie under the menu mark, and can be dark on dark | **Repaired**, 4c954ba |
| QA-15 | S3 | With keys, hints and captions lie over her and the board | **Repaired**, 4c954ba. Words over her 65% of the time before, 1% now |
| QA-16 | S3 | "Touch the top right corner" is shown while the mark in that corner is hidden | **Repaired**, 4c954ba |
| QA-17 | S3 | Holding Enter on a menu row flips the setting about 30 times a second and saves each one | **open** |
| QA-18 | S3 | On phones, menu rows react only on their words, Back is far from the thumb, and pages lying down do not show that they go on | **Repaired**, 4c954ba |
| QA-19 | S3 | The lens goes into or behind rock | **Repaired**, 3aadd66. The eye goes round rock; it still touched it for 0.4 s in 12 minutes of running into islands |
| QA-20 | S3 | After a fall beside land, the picture dives and shows the island as a hollow slab with sky below | **open** |
| QA-21 | S3 | She sails through buoys and moored boats | **open** |
| QA-22 | S3 | The drawn water cuts through the board and, at take-off, through her body | **open** |
| QA-23 | S3 | Seen from behind, the crest carries a hard dark stripe | **Repaired**, e6f8c54 |
| QA-24 | S3 | Water's edge: a flat white collar round rocks, and a cut-out bowl with foam spikes on beaches | **open** |
| QA-25 | S3 | In small or lying windows the buttons under the print cover her and the fire | **open** |
| QA-26 | S3 | JavaScript takes 7.0 ms a picture on a wave; the budget is 5 | **open** |
| QA-27 | S3 | 2.1 to 2.2 MB of garbage a picture; the budget is 200 KB, and the project's own probe reports 172 KB | **open** |
| QA-28 | S3 | The speed governor lowers the picture for nothing on 30 and 50 Hz screens and reacts late in tubes | **open** |
| QA-29 | S4 | "Surf" and "Music" at 0 take 0.25 to 0.5 s to fall silent; 0.1 s is promised | **open** |
| QA-30 | S4 | Lean "Quick" has almost no effect while she is low | **open** |
| QA-31 | S4 | Turning the phone during a ride gives an orange picture, and steering returns only after lifting the thumb | **Repaired**, 3aadd66 (picture) and 4c954ba (thumb) |
| QA-32 | S4 | Small words and missing answers in the menu, title and print | **open** |
| QA-33 | S4 | Small faults on boats, huts, lighthouse, rider and pelican | **open** |
| QA-34 | S4 | Small faults on far waves and behind giants | **open** |
| QA-35 | S4 | Smaller speed items | **open** |

## What nobody tested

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
