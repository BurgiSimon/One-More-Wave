# Regression test A: findings QA-01 to QA-17 again

Tester: an AI tester (regression-a), playing by pictures and key presses; it can find faults, it cannot say whether the game feels good

- Build: the frozen page of commit 5ade692. Date: 2026-12-31. Window 640x360 and 390x844.
- **Browser** means keys or touches on the frozen build, with pictures. **Headless** means the same source run in Node with a simulated hand, next to the old build d89b367. Headless numbers say how often something happens, not how it looks.
- Pictures: `qa/proof/v-regression-a-<nr>.png`. The pictures and logs lay in a temporary folder and are not in the repository.

## Result

Gone 9, better 8, same 0, worse 0.

| ID | Now | What I did and saw |
|---|---|---|
| QA-01 | better | Browser, seed 7, hands off: lens at most 55° off her course (151° before). Headless, hands off, 8 x 150 s: at most 60°, never over 90°. Rest, headless only: with a wild hand on a wave the lens is over 90° off for 14.8 s of about 1 495 s, old build 5.8 s |
| QA-02 | better | Headless, wild hand, 1 200 s: middle of her body outside the picture 0.13 s upright, 0.22 s lying (8.62 and 1.83 s before). Browser, seed 11 upright: always in the picture. Seed 3, t 20.3: hidden behind the lip for about 0.3 s (2) |
| QA-03 | better | Headless, from 60 ends of rides, pumping now and then: a ride within 25 s in 87 %, none within 50 s in 2 % (68 and 17 % before). Without pumping, following the hint from random places: none within 50 s in 47 % (70 % before). Browser, seed 11: next ride after 12 s. Browser, seed 12 off Gull Sand, no pumping: three hints followed, no ride in 79 s (8) |
| QA-04 | gone | Browser, seed 12, t 65: "See the smoke? Ride onto the sand when you are done for today.", smoke in the picture (9). Seed 21 after sunset: "The sun is down. Done for today? A fire waits to your left." Headless: sunset words in 8 of 8 days, sand words in 3 of 8, old build none |
| QA-05 | gone | Seed 21: dark lane between two broken foam lines, seen at noon, in the evening and at night (4, 5, 7). Pale water over a reef not measured |
| QA-06 | gone | Seed 21, Low on Press: the second press in the air stands her up at once, with Down and with S |
| QA-07 | gone | Headless, 16 directions to Palm Cay: 0 falls, 12 before. Browser, seed 7: three shores, no fall |
| QA-08 | gone | Sound page: W and S change the row, A and D the value |
| QA-09 | better | Browser, seeds 7 and 12, straight out through white water: 32 pictures close behind the crest, she is visible in all, lumps are round (15, 17). Headless: water between eye and chest up to 1.15 s in one piece, 1.70 s before |
| QA-10 | better | Standing, KeyD held in the tube: soft fall (3). With Space held too: no fall in 2 browser and 18 headless tries, head down 0.7 to 0.95 s, then out through the lip (1) |
| QA-11 | gone | Browser, seed 7, no pumping: 143 m out after 32 s, 559 m after 96 s. Headless, 8 starts: 150 m after 25 to 71 s |
| QA-12 | better | Clean at seed 7 t 10 to 12 and 17.5 to 21, seed 11 t 19 to 22, Just watch t 17 to 20 (13). Left: a white slab with a straight edge (2, 16) |
| QA-13 | better | Headless, 15 games: 3 % of hint time wrong, 15 % before. Left: the tube hint on open water (7, 10) |
| QA-14 | gone | Dusk, seed 7, Gull Sand: light name on dark sky, clear of the mark's corner, gone after the island left (11). Headless: 0 s over the corner, 16 s before. Not tried: a name across the moon |
| QA-15 | better | Words stand low beside her. The first letters still touch the tail of the board at times (6, 16, 17) |
| QA-16 | gone | Seed 11, lying and upright: the mark is there as long as "Need a moment?" stands (12, 18). Both times the hand line said "Escape"; the touch wording did not come up in 155 s of thumb play |
| QA-17 | gone | Enter held: one change, twice tried. Space held: one change |

## New or left over

1. **S3, tube hint without a tube.** Seed 21, hour 22, over the back of the first wave at about t 15: "It is about to throw. Stay low, stay close." begins between 23 and 28 m behind the crest; in another run it stood for about 4 s on open water (7, 10).
2. **S3, straight seam on a wave.** Seed 11, Just watch, t 212 to 216: the warm light on the face of a big wave ends at a hard straight line. Seen in two runs (14, 19).
3. **S3, white slab at the lip.** Seed 7, hour 12, t 40.6, and seed 3, t 20.3 (16, 2).
4. **S3, no soft fall with Space held on the roof of the tube** (QA-10), and the picture loses her for about 0.3 s (1, 2).
5. **S3, the hint for the next wave** still often leads to nothing for somebody who only turns and never pumps (QA-03).
6. **S3, headless only:** lens far off her course with a wild hand on a wave (QA-01). Not seen in a picture.
7. **S4, words touch the board's tail** (QA-15).

## Not tested

- QA-01: the second scene (seed 7, Gull Sand, after a giant). QA-02: the scenes at Gull Sand and seed 23.
- QA-12: seed 12 t 122.6, seed 3 t 210, seed 7 t 224: they hang on the first tester's hand. No fall of a giant seen up close.
- Sound, a real phone, a pad, frames per second.
