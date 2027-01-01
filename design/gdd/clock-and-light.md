# Clock and light

> Status: Approved (autonomous). Paces were run for whole days of 35 s rides, the bearing for full changes of side. Colours: `../art/art-bible.md`, section 4.

## Overview
The hour is one number that moves only while a breaking wave carries her. Sun, moon, stars, colours, clouds, lamps, animals and music all read it. No other clock exists: not the wall clock, not play time.

## Player Fantasy
Evening waits for me; I spend it one wave at a time.
Each wave lets me go in a light I have not seen.

## Detailed Rules
**1. Pulled** is true while all of these hold:

| | |
|---|---|
| the wave | the line at her place has a break, power 0.35 or more, `amp` 0.35 or more |
| the place | -15 to 34 m ahead of the curl, `s` -13 to 6 (trough to just behind the lip) |
| the motion | ground speed toward the beach, mean of 0.5 s, 3.5 m/s or more; once carried, up to 2.5 s without it (a turn off the top goes out to sea for a moment) |
| or | in the air from such a wave, or while carried |

Tube, floater and cutback count. Open swell, deep foam, rips, sand, falls and sitting (`riding.md`, rule 14) do not.

**2. Carried** is what others count as a ride: on after 0.5 s of pulled, off after 1.5 s without it, off at once by a fall or sand. It works the same with the light held.

**3. Easing.** `E` climbs from 0 to 1 in 2 s of pulled and sinks to 0 in 3 s without (Formula 1). Nothing else starts or stops the light. When `E` reaches 0 everything in rule 9 stands still; water, wind and birds go on.

**4. Pace, heights.** Pace in minutes of the day per second; straight between rows, round midnight. Heights in degrees, monotone curve through the rows. They are the columns `pace`, `sunUp`, `moonUp` of `data/light.json`.

| hour | 0 | 4.5 | 5.8 | 7.5 | 9.5 | 12 | 15 | 17 | 18.4 | 19.2 | 20.2 | 22 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| pace | 5.6 | 1.5 | 1 | 2.2 | 5 | 8 | 4.6 | 0.75 | 0.7 | 1 | 1.7 | 5 |
| sun | -50 | -9 | 1 | 14 | 38 | 64 | 36 | 10 | 1 | -4 | -10 | -28 |
| moon | 13 | 5 | -6 | -20 | -35 | -45 | -30 | -18 | -10 | -3 | 5 | 11 |

The first evening begins at 17:09. Rides of 35 s end at 17:35, 18:01, 18:26, 18:54, 19:30, 20:24, 22:33: four with the sun, two of afterglow, dark in the seventh. Noon is two rides. A whole day is 18.

**5. One bearing.** Sun and moon stand at the same bearing `b`, degrees from straight toward the beach, + toward +x. Its rest is `b = 76 m`: `m` = +1 on a curl that runs to +x, -1 to -x. So the disc is 14° off the line she rides, on the beach side: in the open mouth of the tube both ways, at heights up to 8° from the lens 4.2 m behind her, higher when she sits near the mouth. Above that the light comes through the ceiling.

**6. Choosing the side.** `m` is read 1 s after pulled begins, from the way the curl she is with runs, not from her nose; a cutback changes nothing. The end of a reef that breaks one way only lies still: whoever begins there and goes along with the end that runs is on a ride that way. It is read again only after she has gone along (2 m/s or more) for 3 s with a curl that runs to the other side and has not been back with the first: so a wrong reading is put right, and a second reef that takes her on gets its light. If `m` is new, `b` swings through 0 (over the beach, never over the open sea), only as fast as `E` allows (Formula 2): 14°/s with the disc outside the picture, 4°/s inside. A full change: disc slides in at the picture's edge after 11 s, at rest after 17 s. A ride too short leaves it where it got to.

**7. Hold this light** (menu, Off or On) is the only control over the light. On: `E` sinks to 0 and stays. Hour and bearing both stand. Carried still works. Off: the next pull goes on from there.

**8.** Cut: choosing an hour in the menu. A light that is free there is none to ride for. Only tests and tools set the hour (`pickHour`); the old light blends into the new in 1.2 s, in the calm lens in 0.5 s.

**9. What answers the hour**

| what | when |
|---|---|
| colours, stars, glowing water | art table, all the time |
| key light, shadows | from bearing `b`, height max(sun, moon, 4) |
| clouds | drift 6° an hour of the day, toward -x |
| lighthouse, boat lamps | stars above 0.1 (19.1 to 5.3); 2 s to full |
| hut windows | each at its own sun height, -1 to -6 |
| fires | always; smoke column by day, from sun 2, full at 8 |
| pelicans | 5.5 to 19.2, then gone |
| terns | 6 to 18.5 |
| whales | 5 to 8 and 16.5 to 20.5; when stars are above .3 heard, not seen: a breath every 55 to 120 s, a song every 60 to 130 s |
| dolphins | all hours, 2 to 5 of them, every 70 to 130 s |
| music part | from 4.5 dawn, 7.5 morning, 11 noon, 14 afternoon, 16.5 gold, 19 dusk, 20.5 night (charts: sound bible, section 5) |

Animals that leave finish their flight; none appears or goes in the picture. A new part begins in open water on the next bar line, during a ride after a group of four bars whose last is Em9 (sound bible, "New part").

**10. Whose light.** Title: ghost rides, `E` is 0, light of the saved hour. "Just watch": the ghost moves the light by the same rules. Sand and print: nothing changes, "One more wave" goes on from the same hour.

**11. Keeping.** Hour and `b` in `omw.day`: every 10 s while `E` > 0, when `E` reaches 0, when the tab hides. Hold in `omw.settings`. First visit: 17.15 (17:09; the sun then stands inside the O of the title), `b` = 76.

**12. Calm** (Comfort "Lens", preset by `prefers-reduced-motion`): `E` 3 s in, 4 s out; swing 8 and 2°/s, a full change 26 s; clouds 2° an hour; stars do not twinkle.

## Formulas
1. `e += dt / 2` while pulled and not held, else `e -= dt / 3`, kept in 0..1. `E = e² (3 - 2e)`. `hour += pace(hour) / 60 * E * dt`, modulo 24, `dt` at most 0.1. A ride of T seconds spends about T + 0.5. At 17.5: 0.73 min/s, 26 minutes and 2.5° of sun, one disc, per ride.
2. `out` = degrees from the disc to the picture's nearest edge, 0 inside. `rate = min(mix(4, 14, S(0, 10, out)), 0.8 * |76 m - b| + 0.3)`; `b` moves to `76 m` by `rate * E * dt`.
3. Direction to the light at height `h`: `(sin b cos h, sin h, -cos b cos h)`.

## Edge Cases
- Pulled for under 1 s: side not read, light hardly stirs.
- A new curl in one ride (two reefs meet): the side is read again after 3 s with it (rule 6). Past the middle of a young wave for less than that, or over an end that lies still: nothing changes.
- `E` still sinking when the next wave takes her: `e` climbs from where it is.
- Sun and moon both under 4°: the key light stays at 4°, only colours change.
- Hidden tab, open menu: no time passes.
- Broken saved hour: 17.15.
- Someone rides foam or circles to push the clock: rule 1 fails; no gain to be had.

## Dependencies
Needs riding (place, ground speed, air, fall), sea (break, power, `amp`, `d`), lens (picture edges), settings, storage. Gives `hour`, `E`, `carried`, `b`, sun and moon heights to sky, water, solids, animals, lamps, music, print, hints. Asks reefs: first hollow stretch 12 s or more after the tip (10 s on Organ Pipes and Glass House), size 0.9 or more, so the disc arrives before the lip and fits the mouth.

## Tuning Knobs
| name | value | safe range | what it does |
|---|---|---|---|
| `pace` rows | rule 4 | x 0.7 to 1.4 | rides per day |
| `easeIn`, `easeOut` | 2, 3 s | 1 to 3, 2 to 5 | softness of start and stop |
| `offLine` | 14° | 8 to 20 | disc in the tube's mouth |
| `swingOut` | 14°/s | 8 to 18 | how soon the sun is there |
| `swingIn` | 4°/s | 1.5 to 4 | how visibly it slides |
| `again`, `along` | 3 s, 2 m/s | 2 to 5, 1 to 4 | how soon a wrong side is put right (2, 3 and 4 s: the same rides, none of them disturbed) |
| `aheadMax` | 34 m | 25 to 45 | when the shoulder still counts |
| `climb` | 2.5 s | 1.5 to 3 | how long a turn off the top may last without stopping the sun |

## Acceptance Criteria
1. Rides of 35 s from 17:09: 18:26 after three, 19:30 after five, 20:24 after six, each ± 5 min; stars 0.5 or more after six. Back at 17:09 after 17 to 19.
2. Ten minutes of sitting, gliding, pumping open swell, foam, rip and beach: hour, bearing and clouds are bit for bit the same.
3. Each of the first two rides lowers the disc by 2.2° or more.
4. No sky colour steps by more than 1/255 a frame at 60 fps; the light turns 14°/s at most.
5. After a change of side the disc enters the picture 10 to 14 s after pulled begins and rests within 18 s (measured: 16:9 11.2 and 16.8, 19.5:9 10.8 and 17.8, upright 13.4 and 14.0).
6. Gold, reef size 0.9 or more, covered at `d` -4.5: disc visible in the mouth on a right and on a left.
7. Hold on: hour still within 3 s, through 5 more rides. `carried` unchanged by it.
8. Reload at any moment: at most 10 s of light lost; bearing kept.
9. Cut with rule 8.
10. Nobody can make `E` > 0 without a breaking wave: random hands on a sea without reefs, 20 min, `E` = 0.
11. No ride has the light behind it because its side was read wrong, and the side changes only with the ride. Counted over 545 rides of 8 s and more (`tools/probe/side.mjs`, 12 seeds, 12 min each): with the ghost and with hands that only push the light was behind her for most of none of 360 (read once a ride: 10, up to a minute long); with hands that lean at random for most of 14 of 185 (17), rides too short for a light that comes into the picture after 11 s, or through the foam and along the end that lies still. In 18 the side changed later than second 2, once each, where another curl took her on the other way.
