# Accessibility requirements

> Status: Committed. **Tier: Standard**, plus reduced motion, screen reader menu and captions from the tier above. External bar: WCAG 2.2 AA for menu and words, 2.3.1 for flashes.

Why this tier: two verbs, no timer and no failure already remove most barriers. What is left is holding a key, moving pictures, words over a changing sky, and sounds that carry news.

## Features
Every one is on by default or found under "Comfort", "Sound" or "How to ride", and kept in `omw.settings`. Tests run in a browser through `window.game` with `?manual=1` unless they say "by hand".

| # | feature | what is built | tested by |
|---|---|---|---|
| 1 | Reduced motion | "Lens: Calm", preset from `prefers-reduced-motion`. No roll of the horizon, one field of view (44° lying, 62° upright), no drops on the lens, lens turns at 40 degrees a second at most, looks to the sky become 0.5 s dissolves, words only fade | 60 s bot ride: roll 0, field of view constant, fastest lens turn 40 degrees a second or less; no CSS transform moves |
| 2 | No flashing | Never more than 3 flashes in a second over a quarter of the picture. Lighthouse beam 8 s a turn or slower; fire flickers 12% at most; no lightning | 20 s at 60 frames of tube, fall, night wake, lighthouse, fire on a 32 x 18 grid: count pairs of opposite luminance changes of 0.1 or more where the darker is under 0.8 |
| 3 | Contrast over any sky | Shade and ink rule in `interaction-patterns.md`. Sentences 4.5:1, names from 24 px 3:1, focus ring and button edge 3:1 | screenshots of each pattern at 24 hours of the light, over sky, foam and dark water: words against the brightest and darkest 5% behind them |
| 4 | One hand | Left hand: A D S. Right hand: arrows. Mouse alone. One thumb: drag and pull down. Pad: either half | five scripted runs, each with one half only: steer, tube, air, menu, beach, print |
| 5 | Hold becomes a press | "Low: Press": first press gets low, next stands up, also in the air. A fall or the menu stands up | the tube run with no low press longer than 100 ms; low is off after a fall and after the menu |
| 6 | Key repeat | Play ignores `event.repeat` and a second press of the same key within 40 ms; nothing needs more than 2 presses a second | 10 s of repeats at 30 Hz: low changes once. A bot limited to 2 presses a second does every move |
| 7 | Changing keys | In "How to ride": Lean left, Lean right, Low; "As they were". On a pad every button is low, so nothing needs changing | set J, L, K; ride; hints say the new names; reload keeps them |
| 8 | Lean strength | "Soft" 0.75, "Even" 1, "Quick" 1.2 times the input | same input, turn rate in that proportion, 5% |
| 9 | Screen reader | Menu, title, print and shelf are real HTML with names, roles and values; hints, names and captions are `role="status"`; canvas is `role="img"`, "A surfer on an open sea"; the print's text is "Print of the day: Gull Island, from gold into night." | aria snapshot of each screen; by hand once with NVDA and VoiceOver: start, hold the light, sound, save a print |
| 10 | Keyboard and pad only | Everything reachable in the listed order, ring always visible, no trap but the open panel | Tab through every screen, compare with the listed order; same with a scripted pad |
| 11 | Volume split | "All", "Surf", "Music", 0 to 100 in tens; heard volume = value squared; M for all | set each to 0, measure that bus: silent within 0.1 s, the others unchanged |
| 12 | Captions | "Captions: On" (default off) for the sounds in the table below | place each source at eight bearings: right words within 0.5 s |
| 13 | One ear | "All" stays balanced when the system plays mono; no news is only in left or right (captions say where) | sum to mono: no bus loses more than 3 dB |
| 14 | Size of words | "Large" 1.3 times; browser zoom to 200% | 320 x 640, 844 x 390 and 1920 x 1080 with both: nothing cut, nothing overlaps |
| 15 | Touch targets | 44 x 44 px at least, 8 px apart; a row of the menu over its whole width, 48 px; "Back" and the cross under the thumb on an upright phone | bounding boxes of all controls at 320 x 640 |
| 16 | Colour is never alone | Chosen value: underline. Shallow water: pale and rippled, lighter than the deep at noon and under a low sun, with birds. Rip: at least a fifth darker, smooth, a broken line of foam on both edges. Print: order and margin words tell the hour | screenshots with simulated protanopia, deuteranopia, tritanopia, and in grey: testers point at reef, rip and chosen value |
| 17 | Time to read | No word needs an answer in time; hints stay 5 s or longer while what they speak of lasts, and never shorter than reading takes (0.8 s + 0.25 s a word, 240 words a minute); all can be heard again, and "How to ride" keeps what the hands do in writing | log of hint times |
| 18 | Stop anywhere | Menu opens in play, air, tube, fall and on the beach; hidden tab stops all | open in each state, 100 steps, state unchanged |

## Sounds that carry news
| sound | what it tells | seen as well | caption |
|---|---|---|---|
| bell buoy | a rip comes out here, a reef is beside it | the buoy, 2.4 m tall, rocking | "Bell to the left" |
| wave breaking outside the picture, within 150 m | a ride is there | spray over the back of the line | "A wave breaks behind you" |
| terns or pelicans | reef or fish | birds over the spot | "Birds ahead" |
| whale | look | blow, 5 m | "Whale to the right" |
| dolphins | company | fins | "Dolphins to the left" |
| lip about to throw | get low | the lip glows and feathers | "The lip is throwing" |
| fire | a beach | smoke by day, light by night | "A fire ahead" |

Any new sound that changes what a player would do gets a row here first.

## Not included
No slower time and no steering help: nothing is lost by missing a wave. No description of the sea itself for blind players beyond hints and captions. No colour filter: row 16 makes it needless.

## When
Rows 1, 5, 6, 10, 18: with the first playable slice. All others: before the screens are called done. Rows 1 to 6 and 9 to 15 run on every build; one red row stops the release.
