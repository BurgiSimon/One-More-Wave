# Accessibility requirements

> Status: Committed. **Tier: Standard**, plus reduced motion, screen reader menu and captions from the tier above. External bar: WCAG 2.2 AA for menu and words, 2.3.1 for flashes.

Why this tier: two verbs, no timer and no failure already remove most barriers. What is left is holding a key, moving pictures, words over a changing sky, and sounds that carry news.

## Features
Every one is on by default or found under "Comfort", "Sound" or "How to ride", and kept in `omw.settings`. Tests run in a browser through `window.game` with `?manual=1` unless they say "by hand".

| # | feature | what is built | tested by |
|---|---|---|---|
| 1 | Reduced motion | "Lens: Calm", preset from `prefers-reduced-motion`. No roll of the horizon, one field of view (44° lying, 62° upright), no drops on the lens, lens turns at 40 degrees a second at most, looks to the sky become 0.5 s dissolves, words only fade | 60 s bot ride: roll 0, field of view constant, fastest lens turn 40 degrees a second or less; no CSS transform moves |
| 2 | No flashing | Never more than 3 flashes in a second over a quarter of the picture, nor over a quarter of any part of it a third as wide and a third as high (what WCAG calls ten degrees of sight). Lighthouse beam 8 s a turn or slower; fire flickers 12% at most; no lightning. After a dive, and while the eye goes through a wall of the wave, the light of the old picture lingers as a blur, half gone after 0.04 s, with the calm lens after 0.1 s. White water that flies past close to the eye is drawn long and soft, the way the eye goes, and only half as strong where it is not solid. And whatever is drawn, the finished picture passes a **brake** (`src/gfx/brake.ts`, numbers in `data/lens.json`): it follows how bright each place is, on square cells, 32 on the shorter side; where that swings too often, and more than an eighth of the picture does so, the picture follows only what goes beyond a little play, for a second or so; one change, however great, passes untouched, and so does what sparkles in a small part of the picture, the sun on the water or the moon. While the eye is under water it only dims and lifts nothing, so that no old foam hangs in the deep after a fall. It works in every setting and cannot be switched off | By rule: `tests/unit/gfx/brake.test.ts` runs the brake's own text on swings of 0.12 to 0.6 of the light, 3.5 to 10 a second, at 30, 60 and 120 pictures: none shows more than 3 flashes in a second. In the game: 32 x 18 cells, the same moved by half a cell, 24 x 14 and 18 x 32, the worst of the four; count pairs of opposite luminance changes of 0.1 or more where the darker is under 0.8 (`tools/probe/flash.mjs all`, 30 pictures a second, falls at three reefs and three hours, tubes of two ordinary reefs and three giants, each at least 4 s under the roof, rides right beside high white water, and restless hands; once more with `--size=144x312` for an upright phone). `--brake=off` shows the picture without the brake. Last count, 2 January 2027, on the build with the new tube (1f7eb1c): 102 films of restless, climbing and diving hands, 25 falls, landings on the beach and the way back from it, both lenses, lying and upright: 2.6% of the picture at most, 20% of a small part at most (the limit is 25%). Without the brake 24 of the first 66 were over it, at 27 to 62%. The 33 hardest counted once more after the last repairs to foam, track and tube: 2.4% of the picture and 21.2% of a small part at most; by the letter 5 of them show 4 flashes in a small part, and none over 2 in the whole picture. **Not fully reached**: counted by the letter, as flashes that come together anywhere in a quarter of a small part, 12 of the 102 show 4 or 5 in a second instead of 3, for less than a second; the whole picture never does, 2 at most |
| 3 | Contrast over any sky | Shade and ink rule in `interaction-patterns.md`. Sentences 4.5:1, names from 24 px 3:1, focus ring and button edge 3:1 | screenshots of each pattern at 24 hours of the light, over sky, foam and dark water: words against the brightest and darkest 5% behind them |
| 4 | One hand | Left hand: A D S, W and S to flip, W A S D and Space in the menu. Right hand: arrows, Enter, P for the menu. Mouse alone. One thumb: drag and pull down. Pad: either half, in the menu too: a stick or the d-pad moves, a shoulder or trigger presses | five scripted runs, each with one half only: steer, tube, air, menu, beach, print |
| 5 | Hold becomes a press | "Low: Press": first press gets low, next stands up, also in the air and on every low key; Down and S flip only once she stands, Up, W and the stick at any time. A fall, the menu or a pad that goes stands her up | the tube run with no low press longer than 100 ms; low is off after a fall and after the menu |
| 6 | Key repeat | Play ignores `event.repeat` and a second press of the same key within 40 ms; nothing needs more than 2 presses a second. In the menu a held Enter answers once, a held direction 8 times a second | 10 s of repeats at 30 Hz: low changes once. A bot limited to 2 presses a second does every move |
| 7 | Changing keys | In "How to ride": Lean left, Lean right, Low; "As they were". Her keys do their own job in the menu too: left, right, and low presses. On a pad every button but Start and Select is low, so nothing needs changing | set J, L, K; ride; hints say the new names; reload keeps them |
| 8 | Lean strength | "Soft" 0.75, "Even" 1, "Quick" 1.2 times the turn, at every speed, standing and low | same input, turn rate in that proportion, 5% |
| 9 | Screen reader | Menu, title, print and shelf are real HTML with names, roles and values; hints, names and captions are `role="status"`; canvas is `role="img"`, "A surfer on an open sea"; the print's text is "Print of the day: Gull Island, from gold into night." | aria snapshot of each screen; by hand once with NVDA and VoiceOver: start, hold the light, sound, save a print |
| 10 | Keyboard and pad only | Everything reachable in the listed order, ring always visible, no trap but the open panel | Tab through every screen, compare with the listed order; same with a scripted pad |
| 11 | Volume split | "All", "Surf", "Music", 0 to 100 in tens; heard volume = value squared; M for all | set each to 0, measure: 60 dB down or more after 0.1 s, no click, the others unchanged (`tools/listen.mjs hush silence`) |
| 12 | Captions | "Captions: On" (default off) for the sounds in the table below | place each source at eight bearings: right words within 0.5 s |
| 13 | One ear | "All" stays balanced when the system plays mono; no news is only in left or right (captions say where) | sum to mono: no bus loses more than 3 dB |
| 14 | Size of words | "Large" 1.3 times; browser zoom to 200%; nothing under 14 px, the words on the print included, down to 288 px of its width upright and a picture 360 px high lying | 320 x 640, 844 x 390 and 1920 x 1080 with both: nothing cut, nothing overlaps; hints with captions from 400 x 225 on (`tests/integration/words.spec.ts`) |
| 15 | Touch targets | 44 x 44 px at least, 8 px apart; a row of the menu over its whole width, 48 px; "Back" and the cross under the thumb on an upright phone | bounding boxes of all controls at 320 x 640 |
| 16 | Colour is never alone | Chosen value: underline. A reef: at every hour the white water of its breaks, twice as bright as the sea beside it; by day also pale, rippled water, lighter than the deep under a low sun too; until 18:30 birds; at gold a lip lit from behind (`gdd/sea-and-places.md`, rule 8). Rip: at least a fifth darker, smooth, a broken line of foam on both edges, a bell at its end. Print: order and margin words tell the hour | screenshots with simulated protanopia, deuteranopia, tritanopia, and in grey: testers point at reef, rip and chosen value |
| 17 | Time to read | No word needs an answer in time; hints stay 5 s or longer while what they speak of lasts, and never shorter than reading takes (0.8 s + 0.25 s a word, 240 words a minute), but for a way to turn that is no longer right: that goes once "Turn left" could be read, and is told again; all can be heard again, and "How to ride" keeps what the hands do in writing | log of hint times |
| 18 | Stop anywhere | Menu opens in play, air, tube, fall and on the beach; hidden tab stops all | open in each state, 100 steps, state unchanged (`tests/unit/game/stop.test.ts`) |

**Not kept or not known yet** (measured 2026-12-31, software renderer, 30 pictures a second):
- **Row 9, by hand.** Nobody has listened with NVDA or VoiceOver yet.
- **Row 16, by people.** The pictures in grey and with simulated colour blindness were looked at, but not by testers.

## Sounds that carry news
| sound | what it tells | seen as well | caption |
|---|---|---|---|
| bell buoy | a rip comes out here, a reef is beside it | the buoy, 2.4 m tall, rocking | "Bell to the left" |
| wave breaking outside the picture, within 150 m, while no wave carries her | a ride is there | spray over the back of the line | "A wave breaks behind you" |
| terns or pelicans | reef or fish | birds over the spot | "Birds ahead" |
| whale | look | blow, 5 m | "Whale to the right" |
| dolphins | company | fins | "Dolphins to the left" |
| lip about to throw | get low | the lip glows and feathers | "The lip is throwing" |
| fire | a beach | smoke by day, light by night | "A fire ahead" |

Any new sound that changes what a player would do gets a row here first.

## Not included
No slower time and no steering help: nothing is lost by missing a wave. No description of the sea itself for blind players beyond hints and captions. No colour filter: row 16 makes it needless.

## When
Rows 1, 5, 6, 10, 18: with the first playable slice. All others: before the screens are called done. What has a unit or browser test runs on every build. Rows 2, 3, 11 and 13 are measured with the tools, by hand, whenever the picture or the sound changes and before every release; row 4 was ridden once by script. One red row stops the release.
