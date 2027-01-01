# Riding

> Status: Approved (autonomous). Speeds, load, trim, turns, tube, launches and pops were run as a model on the real `src/sea` surface; sitting for 10 minutes from 15 places; open water and giants (rules 8 and 15, after the owner played it) by bots in the real sea. Foam, floater, falls, tricks and devices are first guesses.

## Overview
One board on one moving surface, two inputs: **lean** (-1..1, + turns the board to its own right) and **low** (held or not). Gravity drives; water resists little along the board, much across it, so speed is slope. Standing up is worth the load you stand up into.

## Player Fantasy
The water and I agree, and it gives back what I put in.
Hands off it is already lovely; done well, it sings.

## Detailed Rules
`V` speed over the water, m/s. `s` metres behind the crest, at rest: trough -11, middle -3.5, lip 0.5. `d` metres ahead of the curl. `L` load in g. `S` smoothstep. "To the wave" is up the face. On a wave of size over 1 every `s` and `d` in these rules is counted in the metres of a wave of size 1 (rule 15).

**1. Step.** 120 Hz, drawn in between. The board owns a resting place. `w` = how the surface there moves; `u = v - w`, laid onto the surface, takes the forces and moves the resting place. She leaves the water only by rules 7, 8, 10.

**2. Hands off** (|lean| < 0.08 for 0.1 s) she keeps a height on any face, higher when the curl is near (Formula 4). On the flat she runs straight, until rule 14.

**3. The load rule.** Low charges in 0.35 s; letting go adds speed (Formula 3). On open water she shoves herself along instead (rule 8). Shown at once: body up in 0.16 s, rail spray, a rising note, all scaled by the speed won.

**4. Moves**

| move | hands | result |
|---|---|---|
| bottom turn | low, lean to the wave below `s` -6, let go climbing | L 2.4 to 2.8, +2.5 to 5.5 m/s, at the lip 1.4 to 1.7 s after the turn starts |
| pump | the same, small, every 2 to 3 s | L 1.6 to 2, +1 m/s on average |
| off the lip | lean away above `s` -2.2, nose up | turn rate x 1.7, spray |
| cutback | low, lean away | faces the curl in 1.1 s, speed kept; needs `d` 12 |
| floater | at the lip, `d` < 3, too slow to launch | slides on the broken crest (`s` 2.5) up to 1.4 s, drag x 0.5, drops in as a landing |
| over the back | climb past `s` 4 elsewhere | the wave leaves without her |

**5. Tube.** Covered: `d` -1 to -14, hollow 0.45 or more, `s` -9.5 to 1. *Relaxed:* low and still on a breaking face is the stall: drag x 2.4 until covered, then drag trims itself to hold `d` -4.5 while the section stays hollow; standing up lets her out in 1 to 2.5 s. *Skilled:* any lean ends that help; high is fast and out, low is slow and deep. Behind `d` -10.5 the blast pushes 3 m/s²; behind -14.5 it falls in. *The end:* when the hollow part fades below 0.9 of its widest, the same blast breathes her out; low and still is never punished.

**6. Out of place.** *Ahead* (`d` > 14): hands off sinks to slower water and the curl hurries; past 34 it is only a hill. *Foam* (`d` < -14 or whiteness > 0.5, not in a tube): shoved beachward at 4 m/s, `V` 8 at most; hands off it rolls under her within 4 s, leaning to the beach rides it. Never a fall. *Out to sea through it* (nose more than 17° out): standing, she rides over it at 5.5 m/s, 3 m/s² more than its slope takes. Low at any moment while it is on her, she ducks it (`duck`): 0.9 of her speed stays, and for 0.8 s it neither shoves nor brakes her, 7.5 m/s at least; held low, as long as it lasts. No bore holds her longer than about 5 s.

**7. Lip launch.** At `s` 0.5, nose 9° up, climbing 6 m/s or more against the wave, not leaning away: 1.0 to 1.7 s of air (Formula 6), down on the face at `s` -4.

**8. Open water** (`open` in `data/ride.json`). It should be quick to get to the next wave, and pleasant.
- *Glide:* hands off never slower than 8.5 m/s, faster than the swell (7), so no wave slips away under her. Within 40 m of rock it sinks to 5.5, and within 26 m she turns along the shore.
- *Push:* low, then up, shoves her forward like a skater, further out of a turn (Formula 3b). Her legs need 1.4 s to be fresh: a calm rhythm of 1.4 to 1.6 s is the best there is and holds 12.7 to 13.2 m/s straight ahead, up to 15.4 out of full turns from side to side; a push every 0.8 s gives 12.1, every 0.3 s 8.5. A push on tired legs makes no sound, so the ear learns the rhythm.
- *Onto a wave:* in the first 3 s on one its hollow foot banks her round toward the open side, 2.2 rad/s at most, unless she leans the other way, or is low with her nose out to sea: then she goes through or over it. Low with the nose toward the beach is somebody who pushes just as the wave arrives: it turns her all the same, until she is 34° (`bankLow`) from her line, so a push never loses a wave.
- *After a wave* (`round`): the next one comes from the open sea, nearly always from behind her. Hands off, 1.5 s after a wave has let go of her, the board comes round, 0.8 rad/s at most, to where the next one will stand up (`sea-and-places.md`, Formula 2): she sees it come. The first lean ends that, and a way she has chosen herself is never turned until the next ride. Whoever has turned toward a beach with a fire is on her way home, and nothing turns her there (`beach-and-print.md`, rule 1). A wave that is there in under 5 s is not looked for: open water lies between two rides.
- *Behind a crest* (`along`): no board catches a wave from behind, she only follows it. So an ordinary wave draws whoever is up to 50 m behind its crest, or glides where it is just standing up, to its standing part and over onto its front: it banks her round, 1.8 rad/s at most, lets her run up to 6 m/s faster and its water takes her along at 6 m/s more. Only from 5 s after the last ride, or at once if it is the wave that has just let go of her. Leaning away ends it, and whoever has turned more than 130° off it keeps her way. No giant does this (rule 15).
- *Swell:* hands off on a front slope `V` 8.5 to 9.5, about 6 along the line; it takes along only who goes its way. Rising over a swell at `V` 7 or more, letting go within 8 m of its top pops her: 0.6 to 1.3 s.

**9. Air.** Lean spins toward `8 * lean` rad/s, following at 7/s. Low grabs, spin x 1.25. Up or Down: one full flip, back or forward, in 0.75 s, only with 0.8 s left; it finishes itself. In the last 0.3 s she turns up to 50° toward nose or tail first.
**Landing** never fells. `e` degrees off keeps `1 - 0.4 * S(30, 90, e)` of `V`, 15 at most; over 60° halves lean for 0.5 s. Touchdown sets `L* = 1 + 0.28 * impact` for 0.35 s: low, let go, surge.

**10. The soft fall.** Only: falling lip on her head (hollow 0.45 or more, edge within 0.45 m; under the roof only when she climbs into it, `s` above -1.2), tube falling in, the roof (below), rock above 6 m/s. Heading out to sea with low held she ducks any lip, `V` x 0.7, and stays safe until she is through or lets go. Rock is a wall, on the water and in the air: she is set beside it, never into it.
*The roof* (`roof`): no board holds on water that leans over it. From 20° past upright (`n.y` under -0.35) she slides down the wall, 20 m/s² per unit of size, her nose turning down with it, back into the tube, and rides on. Only steering on up works against that: after 0.6 s of it the board drops off and she falls softly; 1 s is the end for everybody. Riding high in the tube is never punished, and from under the roof nobody is thrown over the top.

| s | |
|---|---|
| 0 | hands off, body rolls, lens 0.4 m under, green, sound muffled |
| 1.6, 2.2 | the hat comes up; she rises under it |
| 3.0 | on the board, `V` 6.5, nose as before but clear of rock; input since 2.6 counts |

**11. Rock, sand, what floats, rips.** From 4 m off rock pushes out, up to 12 m/s²; a fall puts her 10 m off. *Sand never fells her* (`soft`; `sandOf` in `src/world/terrain.ts` says what is sand, to the painter and to the board): from 11 m off it takes the speed she runs at it with, 5 per second, and turns her along the shore, 2.5 rad/s at most, the way she leans; she stays 3 m off and glides on. Nose off the shore she is free. A jetty is wood and does the same. Only the beach with the fire ends the day: `beach-and-print.md`. *Buoys and boats* (`float`) push her aside from 5 m before them, 8 m/s at most, so that she slips past at 0.5 m from their side with her speed: no fall, no halt. The buoy tips and rings, the boat rocks. Sitting, she makes room. A rip is water moving 3.5 m/s along its path (`sea-and-places.md`, rule 5), 24 m wide, 6 m soft edges; while her nose is within 60° of the path her floor speed is 9.5 instead of 5.5 (Formula 1, `ripFloor`). Whoever has steered into it, leans no more and has not got low for 10 s (`ripAfter`) belongs to it: no wave takes or turns her there. A lean gives her back at once, and getting low asks for the next wave as anywhere else. Somebody a wave has just let go is not held: she comes round to the next one (rule 8).

**12. Devices** (keys and thresholds: `../ux/interaction-patterns.md`). Low sinks at 9/s, rises at 14/s.

| | lean target | follows |
|---|---|---|
| keys | ±1 | 12/s, back 14/s |
| mouse | way from rest / 16% of picture width; rest creeps to the hand, 0.6/s, while \|lean\| < 0.25, and at any lean once the mouse has not moved for 8 s | 18/s |
| thumb | (px - 6) / 64; past full the origin follows | 18/s |
| pad | `x^1.5` past the dead zone | 20/s |

Pull-down lets go at 24 px, triggers at 0.2. In the air a new press of Up, W, Down, S, or stick up/down past 0.6 flips, and Down and S are not low; touch has no flip. With "Low: Press" a low key pressed while she is low stands her up first, in the air too; standing, Down and S flip, and Up, W and the stick do at any time. Comfort "Lean": Soft turns x 0.75, Quick x 1.2, at every speed, standing and low.

**13. Boards** (turn, drag, spin): Egg 1, 1, 1. Fish 1.12, 1.06, 1.15. Log 0.8, 0.85, 0.7.

**14. Sitting** (`sit` in `data/ride.json`). It begins after 20 s without input, 3 s after `carried` ended, never in a tube, on a lip or ducking; a ride goes to its end first. Input is a lean of 0.08 or more, low, a flip or any press; low left on by the setting "Press" is none, its change is one. Seconds in which a rip carries her (rule 11) do not count: hands off, it takes her all the way out.
- *Out:* no wave takes her any more. `V` stays until 10 s after the ride (a breath costs no speed), then sinks to 0 at 0.8 m/s² along her nose. No trim, floor, slope or foam pushes her; a rip lets go of her as she slows. Below 1 m/s she sits astride (art bible, pose 13), blended in 0.6 s; glide framing.
- *There:* swell lifts her where she is, and white water too: her height follows the top of the water at 4 m/s plus four times what is missing, per second, 8 at most, so a crest that spills over her covers her for a third of a second. Only a lip that throws (hollow 0.45) goes over her as in the duck of rule 10, at 2.5 m/s plus half of what is missing. She stays over her resting place. No wave moves her, fells her or counts as `pulled`.
- *Off:* within 12 m of rock and in water under 2.4 m deep her way toward it is braked and she drifts away, fully at 6 m and at 1.2 m deep, by 0.5 m/s.
- *Up:* any input, at once: on her feet in 0.6 s, 3 m/s² to 8.5, up the back of a swell too. The hands steer from the first moment. The input that wakes her aims at nothing: a beach takes her only after a lean of 0.2 on her feet. Nor has she a way of her own any more: the board comes round to the next wave (rule 8) as it does hands off, so that one push is enough to be carried ("Hints", **wake**).

The ghost never sits.

**15. Giants.** A wave of size 1 is 5 to 6 m high, the biggest 4 times that (`sea-and-places.md`, "Heights"). It has the shape of a small one, so its rules are those of a small one, read in its own measure: `r = s / big`, `near = d / big`. What stays the same for the hands: where to stand, when it throws, how low holds her in the tube. What changes: `V` 12.4 to 13.9 on average and 19 to 23 at most, because water resists by `big^-0.5` of what it does; turns are as wide as `V` makes them, so a turn from trough to lip takes 3 to 4 s instead of 1.5; the curl waits over `big` times the distance. Only a curl of at least 0.6 of the giant's own size counts as hers. The foot of a giant does not bank her round as that of an ordinary wave does, its back does not draw her, and the board does not come round to one (rule 8): nobody is put on one, whoever wants it turns onto it. Nor does its back keep her (`back`): it is steep and long enough to carry a board along for a quarter of a minute, so whoever is 8 to 60 m behind the crest of a wave of size 1.5 or more and has come no 3 m nearer to it for 2 s is let go, out to sea, at 6 m/s more.

**16. The ghost** rides behind the title and for "Just watch". Between two rides it steers for the best wave within 45 s, as rule 8 would, with no land on the straight way, but keeps away from the last 12 reefs it rode; where none but those are near it takes the one that is longest ago, so nobody watches the same place for minutes. It is never sent to a giant, though one may cross its way. Ground less than 1 m under the water 15 or 30 m ahead turns it to the side where there is less of it, until the way is free; off the sand it is kept like everybody who does not land (`beach-and-print.md`, rule 1).

## Formulas
1. **Water.** Along: `dV/dt = gravity along - k V² + surge`, `k = mix(0.009, 0.022, S(0.15, 0.6, amp) * S(-13, -8, s)) * stall`. Sideways speed dies at 10/s, 97% of it returns along the board. Below the glide speed (8.5 on open water, 5.5 on a face or near rock): +1.6 m/s², after sitting +3. The drag of the face ends 5 to 11 m behind the crest: `k` x `S(11, 5, s)`. In a rip, nose within 60° of its way and no curl within 45 m on her side of the crest (for whoever belongs to it, rule 11, at any curl): below 9.5, +3.2 m/s²; hands off, the nose follows the rip (`ripFloor`, `ripPush`).
2. **Turn.** `rate = lean * comfort * min(2.8, g A / max(V, 5))`, `comfort` 0.75, 1 or 1.2 (rule 12), `A = mix(1.4, 2.3, low)`, followed at 14/s. Radius `V² / (g A)`: at 12 m/s 10.5 m, low 6.4 m.
3. **Load.** `L = hypot(water's push out of the surface, its push across the board) / g`, smoothed at 20/s. `L*` = largest in 0.2 s (`amp` < 0.3: 1 s). `won = min(5.5, 3.6 * charge * H * (L* - 1))` over 0.28 s, `H = S(2°, 8°, steepest slope in 0.4 s)`. L* 1.7: 2.5; 2.5: 5.4.
   **3b. Push** on open water: `W = 30 * charge * legs^1.5 * (1 + 0.5 * clamp(L* - 1, 0, 1.2))`, `won = open * (sqrt(V² + 2 W) - V)`, `open = 1 - S(0.2, 0.4, amp) * S(-18, -13, s) * S(12, 7, s)`; the greater of 3 and 3b counts. `legs` 0..1 is 0 after a push and full again in 1.4 s. The same work every time, so it is worth most when she is slow and needs no top speed: straight ahead +3.0 at 8.5 m/s, +2.3 at 12, +2.0 at 14.
4. **Trim** (hands off, `hold` in `data/ride.json`). Height wanted: `s* = g * mix(-2.4, -5.8, S(4, 18, d))`; low or covered `-4.7 g`; on a giant, unless she is low, `+ 0.9 * (size - 1)` with the size it has just then, less when covered; open swell -1. `g = mix(1, max(amp, 0.35), S(1, 2.1, phase))`: a small breaking wave is narrower. Steepness `q = max(cover, S(1, 1.7, phase))`: the nearer the curl, the faster the water climbs. `climb = clamp(1.6 (s* - s) - mix(0.2, 1, q) ds/dt, ±3.5)`; the nose goes to `asin(clamp((flow - climb) / V, -0.34, 0.95))` under the line (at least 46° when `V` < 6.5), `flow` = how fast the water climbs under her, turning at most `1 + 3q` rad/s. Example: covered at `V` 13, water climbing 6 m/s: nose 27° down, and she stays within 0.1 m of her height. Zone: `s` -16 to 4, and up to 9 over the crest while the nose is no more than 20° over the line and the curl is not past her; open swell -14 to 6, `V` > 6.
5. **The curl waits.** `e = d - 8` (stalling or covered: `d + 4.5`). Curl speed x `1 + clamp(0.02 * (e - 6), 0, 0.15)` for `e` > 0, else `1 + clamp(0.05 * e, -0.15, 0)`: so hands off she rides 5 to 13 m ahead of it, where the picture has room for the sun; within 5 m the eye must step out over the beach side.
   Low, |lean| < 0.25, breaking face: `stall = 1 + 1.4 p`, `p = 1` for `d` > 2, else `clamp((d + 4.5) / 3, -0.65, 1)`; otherwise 1.
6. **Launch.** `vy = min(7.2, 3.2 + 0.45 * (climbing speed - 6))`, `T = (vy + sqrt(vy² + 2g * 2.2 amp)) / g`; 95% of the speed along stays; across, what reaches the face at `T`. Only where the wave breaks (`phase` > .6 or a curl within 34 m); a swell or a far shoulder is ridden over. **Pop:** `vy = max(0, vy) + charge * min(5, 1.5 + 10 * (L* - 1))`.

## Edge Cases
- Two curls meet over her: the foam rule.
- Input while a wave goes over her as she sits: speed at once, the surface again behind the wave.
- Low held for ever: a slow, safe rider, no surge.
- Landing on foam or behind the crest: a normal landing.
- Frame over 100 ms: 12 steps, the rest dropped.
- Focus or touch lost: lean 0, low off, no surge.

## Dependencies
Needs sea (surface, `d`, hollow, amp, whiteness), rock distance, rips, input; from reefs, hollow sections at 9.5 to 12 m/s. Gives lens, body, foam, sound, clock, print: `V`, heading, `s`, `d`, side, `L`, charge, `rail = clamp01(push across / 2.3 g)`, cover, foam, air time left, spin, flip, grab, sitting 0..1 (sitting, she reports open water); events surge, offLip, launch, pop, land, tubeIn, tubeOut, floater, duck, flip, fall, hat, up.

## Tuning Knobs
| name | value | safe range | what it does |
|---|---|---|---|
| `kFace` | 0.022 | 0.018 to 0.026 | speed on the face |
| `kFlat` | 0.009 | 0.007 to 0.013 | length of a glide |
| `turnStand`, `turnLow` | 1.4, 2.3 g | 1.1 to 1.7, 1.9 to 2.7 | tightness |
| `surge` | 3.6 | 2.8 to 4.2 | worth of good timing |
| `loadMemory` | 0.2 s | 0.12 to 0.3 | forgiveness |
| `stall` | 2.4 | 1.8 to 2.6 | time to be covered |
| `ripFloor` | 9.5 m/s | 8 to 10.5 | way back out |
| `ripAfter` | 10 s | 10 to 20 | how long getting low means the next wave and not the rip: with 4 one push brought a wave in 14 of 128 cases beside a reef instead of 77 |
| `launchNear` | 34 m | 30 to 40 | more: a shoulder far from the curl throws her out of a rip |
| `sit.after`, `sit.breath`, `sit.slow` | 20 s, 10 s, 0.8 m/s² | 15 to 40, 5 to 15, 0.6 to 1.2 | when quiet hands mean rest; how long the speed of a ride stays; how the board runs out |
| `kind` | 0.15 | 0.1 to 0.15 | how much the curl waits |
| `kBig` | 0.5 | 0.35 to 0.6 | speed on a giant: less and she cannot keep ahead of it |
| `open.cruise` | 8.5 m/s | 7.5 to 9 | glide; under 7 the swell overtakes her |
| `open.stroke` | 30 m²/s² | 22 to 36 | worth of a push; over 36 hardly helps |
| `open.carve` | 0.5 | 0.3 to 0.7 | more for a push out of a turn |
| `open.rest` | 1.4 s | 1.3 to 1.6 | the rhythm: under 1.3 haste wins (with 0.9 a push every 0.8 s made 15.5 m/s) |
| `open.bank`, `open.bankFor` | 2.2 rad/s, 3 s | 1.4 to 2.5, 2 to 4 | how surely she gets onto a wave she meets |
| `round.turn`, `round.wait` | 0.8 rad/s, 1.5 s | 0.5 to 1.2, 1 to 3 | how the board comes round after a wave; 0: hands off she follows its back |
| `round.calm`, `along.after` | 5 s, 5 s | 4 to 8 | open water between two rides; less feels like being chased |
| `along.behind`, `along.near` | 50 m, 130 m | 24 to 52, 80 to 150 | from how far behind a crest, and how far from its curl, a wave draws her |
| `along.bank`, `along.most`, `along.suck` | 1.8 rad/s, 6 m/s, 6 m/s | 1.4 to 2.2, 4 to 7, 0 to 7 | how surely it takes her over |
| `along.away` | 130° | 100 to 150 | turned further off a wave than this she keeps her way |
| `duck.speed`, `duck.keep` | 7.5 m/s, 0.9 | 6 to 9, 0.8 to 0.95 | how fast she comes out under white water, and what it costs |
| `roof.hold`, `roof.most` | 0.6 s, 1 s | 0.4 to 0.9, 0.8 to 1.4 | how long she may steer up the leaning wall; how long anybody hangs there |
| `roof.slide` | 20 m/s² | 14 to 26 | how fast she slides back into the tube when she lets go |
| `soft.reach`, `soft.turn` | 11 m, 2.5 rad/s | 8 to 16, 2 to 3 | from where sand turns her; under 8 m a full speed runs onto it first |
| `float.ahead`, `float.fast` | 5 m, 8 m/s | 3 to 7, 6 to 10 | how early and how briskly a buoy pushes her aside |
| `back.after`, `back.pull` | 2 s, 6 m/s | 1.5 to 4, 4 to 7 | when the back of a giant lets her go, and how fast |
| `open.shy` | 26 m | 20 to 35 | where hands off turns along the shore |
| `hold.tube` | -4.7 m | -5.2 to -4 | her line in the tube: higher is steeper and less calm |
| `hold.calm`, `hold.firm` | 1, 3 | 0.6 to 1, 2 to 3 | less: she swings up and down the wall |

## Acceptance Criteria
1. No input, curls 8 to 12 m/s, line reaching her at `d` 4 to 35: riding within 3 s, `d` 3 to 18 after 15 s (close to 12 m/s from `d` 4 to 8: 1 to 2.5), no fall.
2. Low and still from `d` 8, curls 9.5 to 12: covered in 4 s, then `d` -6 to -3 to the section's end.
3. Bottom turn bot: lip in 1.2 to 1.8 s, `won` 2.5 or more. A push on the flat out of a turn: 1.5 to 4.5.
4. Small pumps average 0.7 m/s or more over hands off.
5. Flat: 12 to 9 m/s takes 2.8 to 4.2 s, then 8.5 holds.
6. Open swell: hands off for the first 20 s never under 8, whatever the direction, except within 40 m of rock or where a wave stands up under her or its foam catches her (down to 4.6). On flat water a push every 1.6 s averages 12 to 13.5 m/s, one every 0.3 s at least 2 less.
7. 500 launches, random lean: all land standing, 0.9 to 1.8 s of air.
8. Key to first drawn turn 50 ms; 63% of full rate in 170 ms.
9. Random hands, 10 min: 6 falls or fewer; no hands: none. Fall to steering 3.0 s ± 0.05.
    Rock: steering at any island, on the water or in a leap, she is never inside it; above 6 m/s it is a fall, and she comes up outside.
10. 30, 50, 60, 144 Hz give the same track within 1.5 m after 8 s; board within 3 cm of the drawn water, 10 cm at the coarsest picture on a phone.
11. No input for 10 min from every start of the game (first visit, three beaches): one ride (on a few edges a second one of under 4 s), none later than 3 s after it, `V` 0 within 90 s, then the hour bit for bit the same, no fall, never on sand. The same sitting on a reef; then a lean: 8 m/s within 3.5 s. Hands off in each rip, 8 starts from rest: 95% out at its end, 55 s at most.
12. **Getting onto a wave.** A bot that sees 0.25 s late, 120 places on open water, time until the clock counts a ride. Pushing: middle 14 s at most, 95 of 100 within 23 s, 90% at the first try. Only steering: middle 18 s at most. (Before rule 8: 23 s, 41 s, 77%; 24 s.) **Not reached**: 95 of 100 take 24 to 27 s, in five sets of 180 to 720 places; the middle is 11 to 13 s, 94% at the first try, only steering 14 s in the middle.
11. No input for 10 min from every start of the game (first visit, three beaches): one ride (on a few edges a second one of under 4 s), none later than 3 s after it, `V` 0 within 90 s, then the hour bit for bit the same, no fall, never on sand. The same sitting on a reef; then a lean: 8 m/s within 3.5 s. Hands off in each rip, 16 starts from rest 15 m into it, and 16 gliding 45 or 55° beside its way: 95% out at its end, 55 s at most; a wave that stands where she starts, or meets her at the bend beside Gull Island, can still take her out of it (1 in 16 in two of the eight).
12. **Getting onto a wave.** A bot that sees 0.25 s late, 120 places on open water, time until the clock counts a ride. Pushing: middle 14 s at most, 95 of 100 within 23 s, 90% at the first try. Only steering: middle 18 s at most. (Before rule 8: 23 s, 41 s, 77%; 24 s.)
13. Giants: the ghost rides each of the five to its end, no fall; hands off she stays on each for 29 s or more; pictures and ride stay smooth (no jump of the water over 3 cm between two pictures beyond its own speed).
14. **From wave to wave.** `node tools/probe/next.mjs` plays on from 240 ends of real rides, six seas. The stranger, who steers at whatever breaks in the picture: next ride after 23 s at most in the middle, 90 of 100 within 65 s; without the hints 24 and 81 s. The bot of 12: 10 s, 95 of 100 within 25 s. Hands off after each ride: 15 s in the middle; whoever has met none in 20 s sits (rule 14). Never onto a giant; another wave under 5 s after the last at most 1 in 50. (Before `round` and `along`: 36 s, 134 s; the bot the same; more than half of the others sat. Wanted and not reached: 90 of 100 within 45 s, none over 90 s.)
15. Hands off after a ride she looks toward the next wave (within 20°) after 7 s, never turning faster than 0.85 rad/s; after one lean she keeps her way within 6° for 8 s. Within 30 m behind a standing crest: on its front in 9 s. No giant draws her.
16. The ghost, 1500 s from the usual start, six seas (`node tools/probe/tour.mjs`): 10 reefs or more in each, 25 or more in all six together, never more than 5 rides in a row on the same one or two; next wave after 20 s in the middle, 90 of 100 within 40 s. "Just watch" begun 30 to 200 m off any beach or island, 14 times each: never over land.
17. Space held for the 1.5 s in which a wave arrives, nose anywhere at the beach: she is on its face 7 s later, as with hands off. One push at any second of a glide loses no wave (`node tools/probe/push.mjs`).
